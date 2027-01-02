import { randomUUID } from 'node:crypto'
import { hostname, platform } from 'node:os'
import { BridgeStore } from './store.js'
import { lanAddresses } from './network.js'
import { qrSvg, renderPairingPage } from './pairing-page.js'
import { normalizeRemoteConfig, RemoteConfigError } from './remote.js'
import { ApprovalBroker, UploadSessions } from './interactions.js'
import {
  createTranscript,
  ingestEvent,
  ingestStreamFrame,
  publicSession,
  readSnapshot,
  transcriptPublic,
} from './normalize.js'

export const BRIDGE_VERSION = '0.5.0'

const JSON_LIMIT = 1024 * 1024
// An opening snapshot budgets every committed assistant message, including
// reasoning-only and tool-call-only steps. A long agent run can therefore fill
// the whole window without retaining any human-visible dialog. Walk older
// history pages until the phone also has enough real conversation to show.
const DIALOG_TARGET = 28
const HISTORY_PAGE_SIZE = 360
const HISTORY_MAX_PAGES = 12
const HISTORY_BUDGET_MS = 4500

function oldestRecordSeq(records) {
  let oldest = null
  for (const record of records || []) {
    const seq = Number(record?.event?.seq ?? record?.seq)
    if (Number.isFinite(seq) && (oldest === null || seq < oldest)) oldest = seq
  }
  return oldest
}

function visibleDialogCount(messages) {
  return messages.reduce((count, message) => count + (message.role === 'user' || message.role === 'assistant' ? 1 : 0), 0)
}

function pageDialogEstimate(records) {
  let count = 0
  for (const record of records || []) {
    const event = record?.event || record
    const data = event?.data
    if (!data) continue
    if (event.type === 'user/message' && data.source?.kind === 'user') count += 1
    else if (event.type === 'assistant/message') {
      const content = data.message?.content
      if (typeof content === 'string' ? content.trim() : Array.isArray(content) && content.some((block) => block?.type === 'text' && String(block.text || '').trim())) count += 1
    }
  }
  return count
}

function sendJson(res, status, body) {
  if (res.headersSent) return
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(text),
  })
  res.end(text)
}

function sendHtml(res, status, html) {
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'",
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
  })
  res.end(html)
}

function sendEmpty(res, status) {
  res.writeHead(status, { 'cache-control': 'no-store' })
  res.end()
}

function bearer(req) {
  const match = /^Bearer\s+([A-Za-z0-9_-]+)$/i.exec(req.headers.authorization || '')
  return match?.[1] || ''
}

function errorInfo(error) {
  const rawCode = String(error?.code ?? error?.name ?? 'BRIDGE_ERROR')
  // Remote facades may use a namespaced code for a missing Session. Normalize
  // every spelling before it crosses the bridge: the phone uses NOT_FOUND to
  // decide whether a follow failure is terminal or still worth retrying.
  const missingSession = /not[\s_.:/-]*found/i.test(rawCode)
  const code = missingSession ? 'NOT_FOUND' : rawCode
  let message = error?.message ?? String(error)
  // DSH remote errors can carry JSON detail; keep the returned message readable.
  if (typeof message !== 'string') message = 'The desktop reported an unexpected error.'
  if (missingSession) message = '找不到这个会话，它可能尚未同步完成，或已被移除。'
  if (message.length > 600) message = `${message.slice(0, 599)}…`
  return { code: code.slice(0, 100), message }
}

function statusFor(error) {
  if (Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599) return error.status
  const text = `${error?.code || ''} ${error?.message || ''}`
  if (/TOO_LARGE/.test(error?.code || '')) return 413
  if (/NOT_FOUND|not[ -]?found|does not exist/i.test(text)) return 404
  if (/invalid|INVALID|VALIDATION/i.test(text)) return 400
  if (/busy|conflict|CONFLICT/i.test(text)) return 409
  if (/unavailable|UNAVAILABLE/i.test(text)) return 503
  return 500
}

async function readJson(req, limit = JSON_LIMIT) {
  return await new Promise((resolve, reject) => {
    const chunks = []
    let bytes = 0
    req.on('data', (chunk) => {
      bytes += chunk.length
      if (bytes > limit) {
        reject(Object.assign(new Error('Request body is too large'), { code: 'BODY_TOO_LARGE' }))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (!chunks.length) return resolve({})
      try {
        const value = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected an object')
        resolve(value)
      } catch {
        reject(Object.assign(new Error('Request body must be valid JSON'), { code: 'INVALID_JSON' }))
      }
    })
    req.on('error', reject)
  })
}

export class TesseraServer {
  constructor(controller, { port = 8704, stateDir, webServer, workspaceRegistry, modelController, fileUploads, speechController } = {}) {
    this.controller = controller
    this.workspaceRegistry = workspaceRegistry
    this.modelController = modelController
    this.fileUploads = fileUploads
    this.speechController = speechController
    this.port = Number(port) || 8704
    // The pairing code and status oracle live on a separate, loopback-only
    // listener. The public/LAN bridge below never discloses either of them.
    this.pairingPort = this.port + 1
    this.webServer = webServer
    this.remote = null
    this.store = new BridgeStore(stateDir)
    this.connections = new Set()
    this.approvals = new ApprovalBroker({
      hasSubscriber: (sessionId) => this.hasSubscriber(sessionId),
      send: (sessionId, type, data) => this.broadcastSession(sessionId, type, data),
    })
    this.uploads = new UploadSessions({
      finalize: {
        file: (input) => this.fileUploads.uploadStream(input),
        image: (input) => this.fileUploads.uploadImageStream(input),
      },
    })
    this.heartbeat = setInterval(() => {
      for (const connection of this.connections) {
        try { connection.res.write(': keep-alive\n\n') } catch { /* closed below */ }
      }
    }, 15_000)
    this.heartbeat.unref?.()
  }

  dispose() {
    clearInterval(this.heartbeat)
    this.approvals.dispose()
    this.uploads.dispose()
    for (const connection of this.connections) connection.abort.abort()
    this.connections.clear()
  }

  /** Claim approval questions only while a phone is present; otherwise desktop keeps them. */
  interceptApprovals(ctx) {
    if (typeof ctx?.on !== 'function') return () => {}
    return ctx.on('approval/request', (request, next) => this.approvals.request(request, next), { prepend: true })
  }

  hasSubscriber(sessionId) {
    for (const connection of this.connections) {
      if (connection.sessionId === sessionId && !connection.res.writableEnded && !connection.res.destroyed) return true
    }
    return false
  }

  broadcastSession(sessionId, type, data) {
    for (const connection of this.connections) {
      if (connection.sessionId !== sessionId) continue
      try {
        if (!connection.res.writableEnded && !connection.res.destroyed) {
          connection.res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`)
        }
      } catch { /* the close handler withdraws unanswered approvals */ }
    }
  }

  setRemoteAccess(remote) {
    this.remote = remote
  }

  setPairingPort(port) {
    const value = Number(port)
    if (Number.isInteger(value) && value > 0 && value <= 65535) this.pairingPort = value
  }

  remoteStatus() {
    return this.remote?.status?.() || {
      mode: 'off', label: '未启用外网访问', state: 'off', active: false,
      publicUrl: null, managed: false, onlineSince: null, error: null,
    }
  }

  hostInfo() {
    return {
      name: hostname(),
      platform: platform(),
      port: this.port,
      bridgeVersion: BRIDGE_VERSION,
    }
  }

  /**
   * Read DSH's durable workspace registry. The phone must see real workspace
   * records (id + path + title), not a list inferred from session folders.
   */
  async workspaceSnapshot() {
    const registry = this.workspaceRegistry
    if (!registry || typeof registry.list !== 'function') return []
    let entries = []
    try {
      entries = registry.list() || []
    } catch {
      return []
    }
    const rows = await Promise.all(Array.from(entries, async (workspace) => {
      if (!workspace || typeof workspace !== 'object') return null
      let state = 'ok'
      try {
        if (typeof workspace.status === 'function') state = await workspace.status()
      } catch {
        state = 'missing-dir'
      }
      const path = typeof workspace.path === 'string' ? workspace.path : ''
      return {
        id: String(workspace.id || ''),
        title: String(workspace.title || path.replace(/[\\/]+$/, '').split(/[\\/]/).at(-1) || '未命名工作区'),
        path,
        available: state !== 'missing-dir',
        createdAt: String(workspace.createdAt || ''),
        updatedAt: String(workspace.updatedAt || ''),
        sessionCount: Array.isArray(workspace.sessionIds) ? workspace.sessionIds.length : 0,
        sessionIds: Array.from(workspace.sessionIds || [], String),
      }
    }))
    return rows.filter((row) => row && row.id)
  }

  async overview() {
    const result = await this.controller.list({}, AbortSignal.timeout(12_000))
    const items = Array.isArray(result?.items) ? result.items : []
    const workspaces = await this.workspaceSnapshot()
    const bySession = new Map()
    // sessionIds on each registry entry are already filtered to visible DSH
    // sessions by the official service. A session can belong to one workspace.
    for (const workspace of workspaces) {
      for (const sessionId of workspace.sessionIds) bySession.set(sessionId, workspace)
    }
    const sessions = items.map((item) => {
      const base = publicSession(item)
      const workspace = bySession.get(String(base.id))
      if (!workspace) return { ...base, workspaceId: null }
      return {
        ...base,
        workspaceId: workspace.id,
        workspace: workspace.title,
        cwd: workspace.path || base.cwd,
      }
    })
    return {
      sessions,
      workspaces: workspaces.map(({ sessionIds: _sessionIds, ...workspace }) => workspace),
      activeCount: sessions.filter((s) => s.running && !s.parentSessionId).length,
      totalCount: sessions.filter((s) => !s.blank && !s.parentSessionId).length,
    }
  }

  auth(req, res) {
    const device = this.store.authenticate(bearer(req))
    if (!device) {
      sendJson(res, 401, { ok: false, error: 'UNAUTHORIZED', message: '配对已失效，请在电脑上重新生成配对码。' })
      return null
    }
    return device
  }

  async handle(req, res, url) {
    res.setHeader('access-control-allow-origin', '*')
    res.setHeader('access-control-allow-headers', 'authorization, content-type')
    res.setHeader('access-control-allow-methods', 'GET, POST, PATCH, DELETE, OPTIONS')
    res.setHeader('x-content-type-options', 'nosniff')
    if (req.method === 'OPTIONS') return sendEmpty(res, 204)

    const full = url.pathname
    const path = full.replace(/^\/tessera(?=\/|$)/, '').replace(/^\/api\/tessera(?=\/|$)/, '') || '/'
    const method = req.method || 'GET'

    try {
      // Never put the live pairing code (or a code-checking oracle) on the
      // listener that tunnels expose. The desktop-local admin listener serves
      // these routes on 127.0.0.1 only; POST /api/pair remains available here.
      if (method === 'GET' && (path === '/' || path === '/pair' || path === '/api/pair/status')) {
        return sendJson(res, 403, {
          ok: false,
          error: 'PAIRING_LOCAL_ONLY',
          message: `为保护配对码，请在电脑本机打开 http://127.0.0.1:${this.pairingPort}/tessera 查看配对码或邀请链接，再在 Tessera App 中完成配对。`,
        })
      }
      if (method === 'GET' && path === '/favicon.ico') return sendEmpty(res, 204)
      if (method === 'GET' && path === '/api/health') {
        return sendJson(res, 200, { ok: true, service: 'tessera-bridge', version: BRIDGE_VERSION, remote: this.remoteStatus() })
      }
      if (method === 'POST' && path === '/api/pair') return await this.pair(req, res)

      const device = this.auth(req, res)
      if (!device) return

      if (method === 'GET' && path === '/api/info') {
        return sendJson(res, 200, {
          ok: true,
          host: { ...this.hostInfo(), addresses: lanAddresses(), remote: this.remoteStatus() },
          device: this.store.listDevices().find((d) => d.id === device.id) || { id: device.id, name: device.name },
          capabilities: {
            streaming: true, steer: true, cancel: true, rename: true, create: true,
            fork: typeof this.controller?.fork === 'function',
            search: typeof this.controller?.search === 'function',
            models: Boolean(this.modelController), reasoning: Boolean(this.modelController),
            approvals: true, uploads: Boolean(this.fileUploads), speech: Boolean(this.speechController),
            remoteConfig: true,
          },
        })
      }
      if (method === 'GET' && path === '/api/models') return await this.models(res)
      if (method === 'GET' && path === '/api/speech/catalog') return await this.speechCatalog(res)
      if (method === 'POST' && path === '/api/speech/transcribe') return await this.transcribe(req, res)
      if (method === 'POST' && path === '/api/sessions') return await this.createSession(req, res)
      const modelMatch = /^\/api\/sessions\/([^/]+)\/model$/.exec(path)
      if (method === 'POST' && modelMatch) return await this.selectModel(decodeURIComponent(modelMatch[1]), req, res)
      const uploadStart = /^\/api\/sessions\/([^/]+)\/uploads$/.exec(path)
      if (method === 'POST' && uploadStart) return await this.startUpload(decodeURIComponent(uploadStart[1]), req, res, device)
      const uploadChunk = /^\/api\/uploads\/([^/]+)$/.exec(path)
      if (method === 'PUT' && uploadChunk) return await this.appendUpload(decodeURIComponent(uploadChunk[1]), req, res, device)
      const uploadComplete = /^\/api\/uploads\/([^/]+)\/complete$/.exec(path)
      if (method === 'POST' && uploadComplete) return await this.completeUpload(decodeURIComponent(uploadComplete[1]), req, res, device)
      if (method === 'DELETE' && uploadChunk) {
        await readJson(req)
        this.uploads.cancel(device.id, decodeURIComponent(uploadChunk[1]))
        return sendJson(res, 200, { ok: true })
      }
      const approvalMatch = /^\/api\/approvals\/([^/]+)\/respond$/.exec(path)
      if (method === 'POST' && approvalMatch) return await this.respondApproval(decodeURIComponent(approvalMatch[1]), req, res)
      if (method === 'GET' && path === '/api/overview') {
        return sendJson(res, 200, { ok: true, ...(await this.overview()), host: { ...this.hostInfo(), remote: this.remoteStatus() } })
      }
      if (method === 'GET' && path === '/api/sessions/search') return await this.searchSessions(res, url)
      if (method === 'POST' && path === '/api/remote/restart') {
        if (!this.remote?.options?.managed) {
          return sendJson(res, 409, {
            ok: false,
            error: 'REMOTE_NOT_MANAGED',
            message: '当前入口由外部服务管理，请在你的 FRP、花生壳或反向代理中检查隧道。',
          })
        }
        await this.remote.restart()
        return sendJson(res, 200, { ok: true, remote: this.remoteStatus() })
      }
      if (method === 'GET' && path === '/api/remote/config') {
        return sendJson(res, 200, { ok: true, config: this.remotePanelConfig(), remote: this.remoteStatus() })
      }
      if (method === 'POST' && path === '/api/remote/config') {
        const body = await readJson(req, 64 * 1024)
        const remote = await this.saveRemoteConfig(body)
        return sendJson(res, 200, { ok: true, remote, config: this.remotePanelConfig() })
      }
      if (method === 'GET' && path === '/api/devices') {
        return sendJson(res, 200, { ok: true, devices: this.store.listDevices(), currentDeviceId: device.id })
      }
      const deviceMatch = /^\/api\/devices\/([^/]+)$/.exec(path)
      if (method === 'DELETE' && deviceMatch) {
        const id = decodeURIComponent(deviceMatch[1])
        if (!this.store.revoke(id)) return sendJson(res, 404, { ok: false, error: 'NOT_FOUND', message: '设备不存在' })
        for (const connection of this.connections) {
          if (connection.deviceId === id) connection.abort.abort()
        }
        return sendJson(res, 200, { ok: true, revokedCurrent: id === device.id })
      }
      const followMatch = /^\/api\/sessions\/([^/]+)\/follow$/.exec(path)
      if (method === 'GET' && followMatch) {
        return await this.follow(decodeURIComponent(followMatch[1]), req, res, device, url)
      }
      const promptMatch = /^\/api\/sessions\/([^/]+)\/prompt$/.exec(path)
      if (method === 'POST' && promptMatch) return await this.prompt(decodeURIComponent(promptMatch[1]), req, res)
      const cancelMatch = /^\/api\/sessions\/([^/]+)\/cancel$/.exec(path)
      if (method === 'POST' && cancelMatch) return await this.cancel(decodeURIComponent(cancelMatch[1]), req, res)
      const forkMatch = /^\/api\/sessions\/([^/]+)\/fork$/.exec(path)
      if (method === 'POST' && forkMatch) return await this.forkSession(decodeURIComponent(forkMatch[1]), req, res)
      const sessionMatch = /^\/api\/sessions\/([^/]+)$/.exec(path)
      if (sessionMatch && method === 'PATCH') return await this.rename(decodeURIComponent(sessionMatch[1]), req, res)
      if (sessionMatch && method === 'GET') return await this.readSession(decodeURIComponent(sessionMatch[1]), req, res)

      return sendJson(res, 404, { ok: false, error: 'NOT_FOUND', message: '接口不存在' })
    } catch (error) {
      if (!res.headersSent) {
        sendJson(res, statusFor(error), { ok: false, error: errorInfo(error).code, message: errorInfo(error).message })
      } else {
        try { res.end() } catch { /* disconnected */ }
      }
    }
  }

  // Only mount this handler on an HTTP server bound to 127.0.0.1 / ::1.
  // It is the sole place that renders the pairing code or answers code checks.
  async handlePairing(req, res, url) {
    res.setHeader('x-content-type-options', 'nosniff')
    res.setHeader('referrer-policy', 'no-referrer')
    const full = url.pathname
    const path = full.replace(/^\/tessera(?=\/|$)/, '') || '/'
    if (path.startsWith('/api/admin/')) return await this.handleAdmin(req, res, url, path)
    if (req.method !== 'GET') return sendJson(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED', message: '配对页仅支持读取。' })
    if (path === '/' || path === '/pair') return this.pairPage(res)
    if (path === '/api/pair/status') {
      return sendJson(res, 200, { ok: true, ...this.store.pairingStatus(url.searchParams.get('code')), remote: this.remoteStatus() })
    }
    if (path === '/favicon.ico') return sendEmpty(res, 204)
    return sendJson(res, 404, { ok: false, error: 'NOT_FOUND', message: '配对页接口不存在。' })
  }

  /** Loopback-only control plane for the DSH-embedded panel and pairing page. */
  async handleAdmin(req, res, url, path) {
    const method = req.method || 'GET'
    if (method === 'GET' && path === '/api/admin/panel') {
      return sendJson(res, 200, { ok: true, ...this.adminSnapshot() })
    }
    if (method === 'POST' && path === '/api/admin/pairing/rotate') {
      const pairing = this.store.rotatePairing()
      return sendJson(res, 200, { ok: true, pairing: { code: pairing.code, expiresAt: pairing.expiresAt } })
    }
    if (method === 'POST' && path === '/api/admin/remote') {
      const body = await readJson(req, 64 * 1024)
      const remote = await this.saveRemoteConfig(body)
      return sendJson(res, 200, { ok: true, remote, config: this.remotePanelConfig() })
    }
    if (method === 'POST' && path === '/api/admin/remote/restart') {
      if (!this.remote?.options?.managed) {
        return sendJson(res, 409, { ok: false, error: 'REMOTE_NOT_MANAGED', message: '当前入口由外部服务管理。' })
      }
      await this.remote.restart()
      return sendJson(res, 200, { ok: true, remote: this.remoteStatus() })
    }
    const deviceMatch = /^\/api\/admin\/devices\/([^/]+)$/.exec(path)
    if (deviceMatch && method === 'DELETE') {
      const id = decodeURIComponent(deviceMatch[1])
      if (!this.store.revoke(id)) return sendJson(res, 404, { ok: false, error: 'NOT_FOUND', message: '设备不存在。' })
      for (const connection of this.connections) {
        if (connection.deviceId === id) connection.abort.abort()
      }
      return sendJson(res, 200, { ok: true })
    }
    return sendJson(res, 404, { ok: false, error: 'NOT_FOUND', message: '管理接口不存在。' })
  }

  adminSnapshot() {
    this.store.revokeExpiredPairing()
    const pairing = this.store.ensurePairing()
    const addresses = lanAddresses()
    const remote = this.remoteStatus()
    const candidates = []
    if (remote.active && remote.publicUrl) {
      let label = remote.publicUrl
      try { label = new URL(remote.publicUrl).host } catch { /* use raw URL */ }
      candidates.push({ kind: 'public', label: `公网 · ${label}`, base: remote.publicUrl })
    }
    for (const address of addresses) {
      candidates.push({
        kind: 'lan',
        label: `局域网 · ${address.address}:${this.port}`,
        base: `http://${address.address}:${this.port}/tessera`,
      })
    }
    const invites = candidates.map((candidate) => ({
      ...candidate,
      qr: qrSvg(`tessera://pair?url=${encodeURIComponent(candidate.base)}&code=${pairing.code}`),
    }))
    return {
      host: { ...this.hostInfo(), addresses },
      pairing: { code: pairing.code, expiresAt: pairing.expiresAt, ttlSeconds: 300 },
      invites,
      remote,
      config: this.remotePanelConfig(),
      devices: this.store.listDevices(),
      panelPort: this.pairingPort,
    }
  }

  remotePanelConfig() {
    const options = this.remote?.options || {}
    return {
      mode: options.mode || this.remote?.mode || 'off',
      publicUrl: options.publicUrl || '',
      protocol: options.protocol || 'http2',
      hasToken: Boolean(options.token),
      managed: Boolean(options.managed),
    }
  }

  async saveRemoteConfig(input) {
    const previous = this.store.remoteConfig() || {}
    const raw = input && typeof input === 'object' ? input : {}
    const merged = {
      ...previous,
      mode: typeof raw.mode === 'string' ? raw.mode : previous.mode || 'off',
      ...(typeof raw.publicUrl === 'string' ? { publicUrl: raw.publicUrl.trim() } : {}),
      ...(typeof raw.protocol === 'string' ? { protocol: raw.protocol.trim().toLowerCase() } : {}),
    }
    // The token field is write-only. Leaving it empty while editing other
    // options keeps the previously stored token on this private desktop file.
    if (typeof raw.token === 'string' && raw.token.trim()) merged.token = raw.token.trim()
    if (merged.mode !== 'cloudflare-token') delete merged.token
    try {
      const normalized = normalizeRemoteConfig(merged, process.env, { binary: this.remote?.binary })
      this.store.setRemoteConfig({
        mode: normalized.mode,
        publicUrl: normalized.publicUrl || '',
        ...(normalized.token ? { token: normalized.token } : {}),
        protocol: normalized.protocol,
      })
      if (!this.remote) {
        const status = this.remoteStatus()
        return status
      }
      return await this.remote.reconfigure(merged)
    } catch (error) {
      if (error instanceof RemoteConfigError) {
        throw Object.assign(error, { code: 'INVALID_REMOTE_CONFIG', status: 400 })
      }
      throw error
    }
  }

  pairPage(res) {
    this.store.revokeExpiredPairing()
    const pairing = this.store.ensurePairing()
    sendHtml(res, 200, renderPairingPage({
      code: pairing.code,
      expiresAt: pairing.expiresAt,
      addresses: lanAddresses(),
      port: this.port,
      remote: this.remoteStatus(),
    }))
  }

  async pair(req, res) {
    const body = await readJson(req, 16 * 1024)
    const result = this.store.pair({
      code: body.code,
      deviceName: body.deviceName,
      platform: body.platform,
      installationId: body.installationId,
    })
    if (!result.ok) {
      const status = result.error === 'INVALID_CODE' ? 400 : result.error === 'TOO_MANY_ATTEMPTS' ? 429 : 410
      return sendJson(res, status, {
        ok: false,
        error: result.error,
        ...(result.retryAfter ? { retryAfter: result.retryAfter } : {}),
        message: result.error === 'INVALID_CODE'
          ? '配对码不正确，请核对电脑上的八位配对码。'
          : result.error === 'TOO_MANY_ATTEMPTS'
            ? '尝试次数过多，请稍后再试。'
            : result.error === 'CODE_ALREADY_USED'
              ? '这个配对码已经使用过了，请刷新电脑上的配对页。'
              : '配对码已过期，请刷新电脑上的配对页。',
      })
    }
    return sendJson(res, 200, { ok: true, token: result.token, device: result.device, host: { ...this.hostInfo(), remote: this.remoteStatus() } })
  }

  async models(res) {
    if (!this.modelController) return sendJson(res, 409, { ok: false, error: 'MODELS_UNAVAILABLE', message: '电脑端 DSH 未提供模型目录。' })
    const catalog = await this.modelController.catalog()
    const groups = (catalog?.groups || []).map((group) => ({
      id: String(group.id || ''), name: String(group.name || group.id || ''),
      models: (group.models || []).map((model) => ({
        id: String(model.id || ''), name: String(model.name || model.id || ''),
        ...(model.description ? { description: String(model.description).slice(0, 500) } : {}),
        ...(model.badge ? { badge: String(model.badge?.label || model.badge?.text || model.badge?.name || '').slice(0, 40) } : {}),
        ...(model.reasoning ? { reasoning: {
          efforts: (model.reasoning.efforts || []).map((effort) => ({
            id: String(effort.id || ''), name: String(effort.name || effort.id || ''),
            ...(effort.description ? { description: String(effort.description).slice(0, 500) } : {}),
          })).filter((effort) => effort.id),
          ...(model.reasoning.defaultEffort ? { defaultEffort: String(model.reasoning.defaultEffort) } : {}),
        } } : {}),
      })).filter((model) => model.id),
    })).filter((group) => group.id && group.models.length)
    return sendJson(res, 200, { ok: true, catalog: { default: catalog?.default || null, groups } })
  }

  async selectModel(sessionId, req, res) {
    if (!this.modelController) return sendJson(res, 409, { ok: false, error: 'MODELS_UNAVAILABLE', message: '电脑端 DSH 未提供模型选择服务。' })
    const body = await readJson(req, 16 * 1024)
    const provider = typeof body.provider === 'string' ? body.provider.trim() : ''
    const model = typeof body.model === 'string' ? body.model.trim() : ''
    if (!provider || !model || provider.length > 160 || model.length > 240) {
      return sendJson(res, 400, { ok: false, error: 'INVALID_MODEL', message: '请选择一个可用的模型。' })
    }
    const selection = { provider, model }
    if (typeof body.reasoningEffort === 'string' && body.reasoningEffort.trim()) selection.reasoningEffort = body.reasoningEffort.trim().slice(0, 80)
    const result = await this.controller.selectModel({ sessionId, ...selection }, AbortSignal.timeout(16_000))
    const selected = result?.selected || selection
    this.broadcastSession(sessionId, 'model.changed', { selection: selected })
    return sendJson(res, 200, { ok: true, selection: selected })
  }

  async startUpload(sessionId, req, res, device) {
    if (!this.fileUploads) return sendJson(res, 409, { ok: false, error: 'UPLOADS_UNAVAILABLE', message: '电脑端 DSH 未提供附件服务。' })
    const body = await readJson(req, 16 * 1024)
    const upload = this.uploads.create(device.id, sessionId, body)
    return sendJson(res, 200, { ok: true, ...upload })
  }

  async appendUpload(id, req, res, device) {
    const body = await readJson(req, 700 * 1024)
    const result = this.uploads.append(device.id, id, Number(body.index), typeof body.data === 'string' ? body.data : '')
    return sendJson(res, 200, { ok: true, ...result })
  }

  async completeUpload(id, req, res, device) {
    await readJson(req, 4096)
    const upload = await this.uploads.complete(device.id, id)
    return sendJson(res, 200, { ok: true, upload })
  }

  async respondApproval(id, req, res) {
    const body = await readJson(req, 4096)
    const decision = typeof body.decision === 'string' ? body.decision : ''
    if (decision !== 'allowed-once' && decision !== 'rejected') {
      return sendJson(res, 400, { ok: false, error: 'INVALID_DECISION', message: '审批决定无效。' })
    }
    if (!this.approvals.respond(id, decision)) {
      return sendJson(res, 404, { ok: false, error: 'APPROVAL_CLOSED', message: '这次审批已经结束，无需重复操作。' })
    }
    return sendJson(res, 200, { ok: true, decision })
  }

  async speechCatalog(res) {
    if (!this.speechController) return sendJson(res, 200, { ok: true, speech: null })
    const catalog = await this.speechController.catalog()
    return sendJson(res, 200, { ok: true, speech: catalog })
  }

  async transcribe(req, res) {
    if (!this.speechController) return sendJson(res, 409, { ok: false, error: 'SPEECH_UNAVAILABLE', message: '电脑端未启用 DSH 语音识别服务。' })
    const body = await readJson(req, 8 * 1024 * 1024)
    const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64 : ''
    if (!audioBase64 || audioBase64.length > 8 * 1024 * 1024) {
      return sendJson(res, 400, { ok: false, error: 'SPEECH_INVALID_AUDIO', message: '录音为空或过长，请缩短后重试。' })
    }
    const request = { audioBase64 }
    if (typeof body.providerId === 'string' && body.providerId.trim()) request.providerId = body.providerId.trim().slice(0, 120)
    if (typeof body.language === 'string' && body.language.trim()) request.language = body.language.trim().slice(0, 24)
    const result = await this.speechController.transcribe(request, AbortSignal.timeout(110_000))
    return sendJson(res, 200, { ok: true, text: String(result?.text || ''), audioSeconds: Number(result?.audioSeconds) || 0, inferenceSeconds: Number(result?.inferenceSeconds) || 0 })
  }

  async createSession(req, res) {
    const body = await readJson(req)
    const request = {}
    if (typeof body.cwd === 'string' && body.cwd.trim()) request.cwd = body.cwd.trim()
    if (typeof body.agentPreset === 'string' && body.agentPreset.trim()) request.agentPreset = body.agentPreset.trim()
    if (body.cwd && body.workspaceId) {
      return sendJson(res, 400, { ok: false, error: 'INVALID_REQUEST', message: 'cwd 与 workspaceId 只能提供一个。' })
    }
    let selectedWorkspace = null
    if (body.workspaceId) {
      const workspaces = await this.workspaceSnapshot()
      selectedWorkspace = workspaces.find((workspace) => workspace.id === String(body.workspaceId)) || null
      if (!selectedWorkspace) {
        return sendJson(res, 404, { ok: false, error: 'WORKSPACE_NOT_FOUND', message: '这个工作区已不存在，请重新选择。' })
      }
      if (!selectedWorkspace.available) {
        return sendJson(res, 409, { ok: false, error: 'WORKSPACE_MISSING', message: '这个工作区的文件夹已不在电脑上，请重新选择。' })
      }
      request.workspaceId = selectedWorkspace.id
    }
    const created = await this.controller.create(request)
    if (!created?.sessionId) {
      return sendJson(res, 500, { ok: false, error: 'CREATE_FAILED', message: '电脑没有返回新会话。' })
    }
    if (typeof body.title === 'string' && body.title.trim()) {
      try {
        await this.controller.rename({ sessionId: created.sessionId, title: body.title.trim().slice(0, 90) })
      } catch { /* title can be set with the first prompt instead */ }
    }
    return sendJson(res, 200, {
      ok: true,
      session: {
        id: created.sessionId,
        title: typeof body.title === 'string' ? body.title.trim().slice(0, 90) : '',
        cwd: selectedWorkspace?.path || request.cwd || '',
        running: false,
        workspaceId: selectedWorkspace?.id || null,
        workspace: selectedWorkspace?.title || (request.cwd ? request.cwd.replace(/[\\/]+$/, '').split(/[\\/]/).at(-1) : '默认工作区'),
      },
    })
  }

  async prompt(sessionId, req, res) {
    const body = await readJson(req)
    const text = typeof body.text === 'string' ? body.text.trim() : ''
    const attachments = Array.isArray(body.attachments) ? body.attachments : []
    if (attachments.length > 20) return sendJson(res, 400, { ok: false, error: 'TOO_MANY_ATTACHMENTS', message: '单条消息最多添加 20 个附件。' })
    const receipts = attachments.map((item) => typeof item?.receiptId === 'string' ? item.receiptId : '')
    if (receipts.some((id) => !/^[A-Za-z0-9_-]{8,160}$/.test(id))) {
      return sendJson(res, 400, { ok: false, error: 'INVALID_ATTACHMENT', message: '附件凭证无效，请重新选择文件。' })
    }
    if (!text && receipts.length === 0) return sendJson(res, 400, { ok: false, error: 'EMPTY_PROMPT', message: '写点什么，或添加附件再交给 DSH。' })
    if (text.length > 32_000) return sendJson(res, 400, { ok: false, error: 'PROMPT_TOO_LONG', message: '单条消息不能超过 32,000 个字符。' })
    const requestId = typeof body.requestId === 'string' && /^[A-Za-z0-9-]{8,80}$/.test(body.requestId)
      ? body.requestId
      : randomUUID()
    await this.controller.prompt({
      requestId,
      sessionId,
      mode: body.mode === 'steer' ? 'steer' : 'queue',
      content: [...(text ? [{ type: 'text', text }] : []), ...receipts.map((receiptId) => ({ type: 'file', receiptId }))],
      clientTimeZone: typeof body.timeZone === 'string' ? body.timeZone : 'Asia/Shanghai',
    }, AbortSignal.timeout(20_000))
    return sendJson(res, 200, { ok: true, accepted: true, requestId })
  }

  async cancel(sessionId, req, res) {
    await readJson(req)
    await this.controller.cancel({ sessionId })
    return sendJson(res, 200, { ok: true, cancelled: true })
  }

  async forkSession(sessionId, req, res) {
    if (typeof this.controller.fork !== 'function') {
      return sendJson(res, 409, { ok: false, error: 'FORK_UNAVAILABLE', message: '当前 DSH 版本不支持会话分支。' })
    }
    const body = await readJson(req, 4096)
    let atSeq
    if (body.atSeq !== undefined) {
      if (!Number.isSafeInteger(body.atSeq) || body.atSeq < 0) {
        return sendJson(res, 400, { ok: false, error: 'INVALID_SEQ', message: '分支位置无效。' })
      }
      atSeq = body.atSeq
    }
    const result = await this.controller.fork({ sessionId, ...(atSeq === undefined ? {} : { atSeq }) })
    const childId = typeof result?.sessionId === 'string' ? result.sessionId : ''
    if (!childId) return sendJson(res, 500, { ok: false, error: 'FORK_FAILED', message: '电脑没有返回新的分支会话。' })
    return sendJson(res, 200, { ok: true, sessionId: childId })
  }

  async searchSessions(res, url) {
    const query = String(url.searchParams.get('query') || '').replace(/\0/g, '').trim().slice(0, 500)
    if (!query) return sendJson(res, 400, { ok: false, error: 'EMPTY_QUERY', message: '请输入要搜索的内容。' })
    if (typeof this.controller.search !== 'function') {
      return sendJson(res, 409, { ok: false, error: 'SEARCH_UNAVAILABLE', message: '当前 DSH 版本不支持会话搜索。' })
    }
    const result = await this.controller.search({ query }, AbortSignal.timeout(12_000))
    const items = (Array.isArray(result?.items) ? result.items : [])
      .filter((item) => item && typeof item.sessionId === 'string' && item.sessionId)
      .map((item) => ({ sessionId: item.sessionId, snippet: typeof item.snippet === 'string' ? item.snippet : '' }))
    return sendJson(res, 200, { ok: true, items, hasMore: Boolean(result?.hasMore) })
  }

  async rename(sessionId, req, res) {
    const body = await readJson(req, 16 * 1024)
    const title = typeof body.title === 'string' ? body.title.trim() : ''
    if (!title || title.length > 90) return sendJson(res, 400, { ok: false, error: 'INVALID_TITLE', message: '标题应为 1–90 个字符。' })
    const result = await this.controller.rename({ sessionId, title })
    return sendJson(res, 200, { ok: true, title: result?.title || title })
  }

  async readSession(sessionId, req, res) {
    const abort = new AbortController()
    // Ask the Session controller directly. The paginated overview is eventually
    // consistent and can lag behind a just-created Session; treating a missing
    // overview row as proof of a missing Session broke the first prompt.
    const transcript = createTranscript({ id: sessionId })
    const timer = setTimeout(() => abort.abort(), 15_000)
    try {
      for await (const frame of this.controller.follow({
        address: { kind: 'session', sessionId },
        maxMessages: 360,
        activate: false,
      }, abort.signal)) {
        if (frame.type === 'snapshot') {
          await this.hydrateSnapshot(sessionId, transcript, frame)
          abort.abort()
          break
        }
      }
    } catch (error) {
      if (error?.name !== 'AbortError') throw error
    } finally {
      clearTimeout(timer)
    }
    return sendJson(res, 200, { ok: true, session: transcriptPublic(transcript) })
  }

  /**
   * Read the opening snapshot, then walk older pages if tool-loop messages
   * crowded the actual dialog out of its bounded message window.
   */
  async hydrateSnapshot(sessionId, transcript, frame) {
    readSnapshot(transcript, frame)
    const olderPages = []
    let visible = visibleDialogCount(transcript.messages)
    let oldest = oldestRecordSeq(frame.records)
    let hasMore = Boolean(frame.hasMore)
    const startedAt = Date.now()
    let pages = 0
    try {
      while (visible < DIALOG_TARGET && hasMore && pages < HISTORY_MAX_PAGES
        && oldest !== null && oldest > 0 && Date.now() - startedAt < HISTORY_BUDGET_MS) {
        const page = await this.controller.page({
          address: { kind: 'session', sessionId },
          beforeSeq: oldest,
          maxMessages: HISTORY_PAGE_SIZE,
        }, AbortSignal.timeout(Math.max(250, HISTORY_BUDGET_MS - (Date.now() - startedAt))))
        const records = Array.isArray(page?.records) ? page.records : []
        pages += 1
        if (records.length === 0) break
        olderPages.push(records)
        visible += pageDialogEstimate(records)
        const nextOldest = oldestRecordSeq(records)
        if (nextOldest === null || nextOldest >= oldest) break
        oldest = nextOldest
        hasMore = Boolean(page.hasMore)
      }
    } catch (error) {
      // Paging is an enhancement; a slow or unavailable history store must
      // never turn a usable live snapshot into a failed connection.
      console.warn(`[tessera] older history unavailable: ${errorInfo(error).message}`)
    }
    if (olderPages.length === 0) return
    // Ingest oldest-first so seq ordering, titles and the per-kind quotas all
    // settle on the newest dialog and tools after the snapshot is re-applied.
    const rebuilt = createTranscript({
      id: transcript.sessionId,
      title: transcript.title,
      cwd: transcript.cwd,
      workspace: transcript.workspace,
      model: transcript.model,
      running: transcript.running,
    })
    for (const records of olderPages.reverse()) {
      for (const record of records) ingestEvent(rebuilt, record)
    }
    readSnapshot(rebuilt, { ...frame, __running: transcript.running })
    Object.assign(transcript, rebuilt)
  }

  async follow(sessionId, req, res, device, url) {
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
      'access-control-allow-origin': '*',
    })
    res.flushHeaders?.()
    const abort = new AbortController()
    const connection = { res, abort, deviceId: device.id, sessionId }
    this.connections.add(connection)
    const writable = () => !res.writableEnded && !res.destroyed
    const send = (type, data) => {
      if (!writable()) return
      res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`)
    }
    const stop = () => {
      if (!abort.signal.aborted) abort.abort()
      this.connections.delete(connection)
    }
    res.on('close', stop)
    req.on('aborted', stop)
    try {
      // The follow stream itself is the source of truth for Session existence
      // and metadata. Do not gate it on the paginated overview: a new Session
      // can be accepted and running before that listing catches up.
      const transcript = createTranscript({ id: sessionId })
      let initialized = false
      const streamRequest = {
        address: { kind: 'session', sessionId },
        assistantStream: true,
        maxMessages: 360,
        // Opening the app should attach to running agents so their events keep flowing.
        activate: url.searchParams.get('activate') !== '0',
      }
      for await (const frame of this.controller.follow(streamRequest, abort.signal)) {
        if (!writable()) break
        if (!initialized) {
          if (frame.type === 'snapshot') {
            await this.hydrateSnapshot(sessionId, transcript, frame)
            send('snapshot', { ...transcriptPublic(transcript), approvals: this.approvals.list(sessionId), cursor: frame.cursor ?? transcript.lastSeq })
            initialized = true
            continue
          }
          initialized = true
        }
        if (frame.type === 'event') {
          const ops = ingestEvent(transcript, frame)
          for (const op of ops) send(op.type, op)
        } else if (frame.type === 'assistant-stream') {
          const ops = ingestStreamFrame(transcript, frame.frame)
          for (const op of ops) send(op.type, op)
        }
      }
      if (writable()) {
        send('ended', { reason: 'stream-closed' })
        res.end()
      }
    } catch (error) {
      if (!abort.signal.aborted && writable()) {
        const info = errorInfo(error)
        send('failed', info)
        res.end()
      }
    } finally {
      this.connections.delete(connection)
      this.approvals.disconnected(sessionId)
    }
  }
}
