import { TesseraServer } from './server.js'
import { RemoteAccess } from './remote.js'
import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'tessera-bridge'
export const inject = ['sessionController']

export function apply(ctx, config = {}) {
  const controller = ctx.sessionController
  const port = Number(config.listenPort) || 8787
  const host = typeof config.listenHost === 'string' ? config.listenHost : '0.0.0.0'
  const configuredPairingPort = Number(config.pairingPort)
  const fallbackPairingPort = port < 65535 ? port + 1 : port - 1
  const pairingPort = Number.isInteger(configuredPairingPort) && configuredPairingPort > 0 && configuredPairingPort <= 65535 && configuredPairingPort !== port
    ? configuredPairingPort
    : fallbackPairingPort
  // The workspace registry is optional so the bridge still loads on older DSH
  // builds. When present it is the source of truth for the desktop's real
  // workspaces, including directories created from DSH itself that do not yet
  // own a visible conversation.
  const workspaceRegistry = typeof ctx.get === 'function' ? ctx.get('workspaceRegistry') : undefined
  const optional = (name) => typeof ctx.get === 'function' ? ctx.get(name) : ctx[name]
  const server = new TesseraServer(controller, {
    port, workspaceRegistry,
    modelController: optional('modelController'),
    fileUploads: optional('fileUploads'),
    speechController: optional('speechController'),
  })
  const stopApprovalBridge = server.interceptApprovals(ctx)
  server.setPairingPort(pairingPort)
  const bundled = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared')
  const remote = new RemoteAccess({
    port,
    config: config.remoteAccess || server.store.remoteConfig() || {},
    binary: existsSync(bundled) ? bundled : undefined,
  })
  server.setRemoteAccess(remote)
  remote.start()
  // A dedicated LAN listener gives the phone a small, auditable surface. DSH's
  // own GUI listener stays loopback-only and keeps its original authentication.
  const http = createServer((req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`)
    server.handle(req, res, url).catch((error) => {
      if (!res.headersSent) {
        res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({ ok: false, error: 'BRIDGE_ERROR', message: String(error?.message || error).slice(0, 500) }))
      } else {
        try { res.end() } catch { /* socket already closed */ }
      }
    })
  })
  http.on('clientError', (error, socket) => {
    try { socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n') } catch { /* closed */ }
  })
  http.on('error', (error) => {
    console.error(`[tessera] LAN bridge could not listen on ${host}:${port}: ${error?.message || error}`)
  })
  http.listen(port, host, () => {
    console.log(`[tessera] LAN bridge ready on http://${host}:${port}`)
  })
  // This listener is reachable from this computer only. Tunnels and reverse
  // proxies forward to `port`, never to this admin port, so the live pairing
  // code cannot leak through a public hostname even if proxy headers are lost.
  const pairingHttp = createServer((req, res) => {
    let url
    try {
      url = new URL(req.url || '/', 'http://127.0.0.1')
      server.handlePairing(req, res, url).catch((error) => {
        if (!res.headersSent) {
          res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' })
          res.end(JSON.stringify({ ok: false, error: 'PAIRING_ERROR', message: String(error?.message || error).slice(0, 500) }))
        } else {
          try { res.end() } catch { /* socket already closed */ }
        }
      })
    } catch {
      if (!res.headersSent) {
        res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({ ok: false, error: 'BAD_REQUEST', message: '请求地址无效。' }))
      }
    }
  })
  pairingHttp.on('clientError', (error, socket) => {
    try { socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n') } catch { /* closed */ }
  })
  pairingHttp.on('error', (error) => {
    console.error(`[tessera] Loopback pairing page could not listen on 127.0.0.1:${pairingPort}: ${error?.message || error}`)
  })
  pairingHttp.listen(pairingPort, '127.0.0.1', () => {
    console.log(`[tessera] Pairing page (this computer only): http://127.0.0.1:${pairingPort}/tessera`)
  })
  // The desktop UI lives inside DSH. Its client module talks to this
  // authenticated, same-origin route instead of reaching across to the LAN
  // listener or exposing the live pairing code through a tunnel.
  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], (webCtx) => {
      const route = {
        kind: 'prefix',
        path: '/api/tessera',
        auth: 'required',
        handler: async (req, res) => {
          try {
            const url = new URL(req.url || '/', 'http://127.0.0.1')
            const suffix = url.pathname.replace(/^\/api\/tessera(?=\/|$)/, '') || '/panel'
            if (!/^\/(?:panel|pairing\/rotate|remote(?:\/restart)?|devices\/[^/]+)$/.test(suffix)) {
              res.writeHead(404, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
              res.end(JSON.stringify({ ok: false, error: 'NOT_FOUND', message: '管理接口不存在。' }))
              return
            }
            await server.handleAdmin(req, res, url, `/api/admin${suffix}`)
          } catch (error) {
            if (!res.headersSent) {
              const status = Number.isInteger(error?.status) ? error.status : 500
              res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
              res.end(JSON.stringify({
                ok: false,
                error: String(error?.code || 'ADMIN_ERROR').slice(0, 80),
                message: String(error?.message || error).slice(0, 500),
              }))
            } else {
              try { res.end() } catch { /* response already closed */ }
            }
          }
        },
      }
      webCtx.effect(() => webCtx.webServer.register(route), 'tessera: DSH-embedded administration API')
    })
  }
  ctx.effect(() => () => {
    void remote.stop()
    stopApprovalBridge?.()
    server.dispose()
    http.closeAllConnections?.()
    http.close()
    pairingHttp.closeAllConnections?.()
    pairingHttp.close()
  }, 'tessera: close LAN listener and paired streams')
}
