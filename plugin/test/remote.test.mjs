import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { PassThrough } from 'node:stream'
import { join } from 'node:path'
import test from 'node:test'
import { extractQuickTunnelUrl, normalizePublicUrl, normalizeRemoteConfig, RemoteAccess } from '../lib/remote.js'
import { BRIDGE_VERSION, TesseraServer } from '../lib/server.js'

const quietLogger = { info() {}, warn() {}, error() {} }
const tick = () => new Promise((resolve) => setImmediate(resolve))

function fakeChild() {
  const child = new EventEmitter()
  child.stdout = new PassThrough()
  child.stderr = new PassThrough()
  child.killed = false
  child.kill = (signal) => {
    child.killed = true
    child.killSignal = signal
    queueMicrotask(() => child.emit('exit', 0, signal))
    return true
  }
  return child
}

test('normalizes HTTPS bridge bases and rejects insecure or ambiguous public URLs', () => {
  assert.equal(normalizePublicUrl('https://phone.example.com'), 'https://phone.example.com/tessera')
  assert.equal(normalizePublicUrl('https://phone.example.com/tessera/'), 'https://phone.example.com/tessera')
  assert.equal(normalizePublicUrl(''), '')
  assert.throws(() => normalizePublicUrl('http://phone.example.com'), /HTTPS/)
  assert.throws(() => normalizePublicUrl('https://user:pass@phone.example.com'), /用户名或密码/)
  assert.throws(() => normalizePublicUrl('https://phone.example.com/tessera?token=leak'), /查询参数/)
  assert.throws(() => normalizePublicUrl('https://phone.example.com/other'), /\/tessera/)
  assert.equal(extractQuickTunnelUrl('\x1b[32mhttps://calm-river-42.trycloudflare.com\x1b[0m'), 'https://calm-river-42.trycloudflare.com/tessera')
  assert.equal(extractQuickTunnelUrl('https://api.trycloudflare.com/not-a-tunnel'), '')
})

test('resolves quick, named and external deployment options', () => {
  const off = normalizeRemoteConfig({}, {})
  assert.equal(off.mode, 'off')
  assert.equal(off.managed, false)
  const quick = normalizeRemoteConfig({ mode: 'quick', protocol: 'quic', cloudflaredPath: 'C:/bin/cloudflared.exe' }, {}, { binary: 'bundled' })
  assert.equal(quick.mode, 'cloudflare-quick')
  assert.equal(quick.managed, true)
  assert.equal(quick.protocol, 'quic')
  assert.equal(quick.binary, 'C:/bin/cloudflared.exe')
  const external = normalizeRemoteConfig({}, { TESSERA_PUBLIC_URL: 'https://phone.example.com' })
  assert.equal(external.mode, 'external')
  assert.equal(external.publicUrl, 'https://phone.example.com/tessera')
  const named = normalizeRemoteConfig({ mode: 'cloudflare-token', publicUrl: 'https://desk.example.com/' }, { TESSERA_CLOUDFLARE_TOKEN: 'not-a-real-token' })
  assert.equal(named.mode, 'cloudflare-token')
  assert.equal(named.token, 'not-a-real-token')
  assert.throws(() => normalizeRemoteConfig({ mode: 'cloudflare-token' }, {}), /令牌/)
  assert.throws(() => normalizeRemoteConfig({ mode: 'cloudflare-token', publicUrl: 'https://desk.example.com' }, {}), /令牌/)
  assert.throws(() => normalizeRemoteConfig({ mode: 'cloudflare-token' }, { TESSERA_CLOUDFLARE_TOKEN: 't' }), /publicUrl/)
  assert.throws(() => normalizeRemoteConfig({ mode: 'external' }, {}), /publicUrl/)
  assert.throws(() => normalizeRemoteConfig({ mode: 'oray', publicUrl: 'http://desk.example.com' }, {}), /HTTPS/)
  assert.throws(() => normalizeRemoteConfig({ mode: 'something-else' }, {}), /未知/)
  assert.throws(() => normalizeRemoteConfig({ protocol: 'udp' }, {}), /protocol/)
})

test('external HTTPS mode is immediately advertised without spawning a process', async () => {
  let spawned = 0
  const remote = new RemoteAccess({
    port: 8787, env: {}, config: { mode: 'external', publicUrl: 'https://desk.example.com' }, logger: quietLogger,
    spawnImpl: () => { spawned += 1; throw new Error('should not spawn') },
  })
  remote.start()
  assert.equal(spawned, 0)
  assert.deepEqual(
    { mode: remote.status().mode, state: remote.status().state, active: remote.status().active, url: remote.status().publicUrl },
    { mode: 'external', state: 'online', active: true, url: 'https://desk.example.com/tessera' },
  )
  await remote.stop()
  assert.equal(remote.status().active, false)
  assert.equal(remote.status().state, 'off')
})

test('quick tunnel discovers its HTTPS endpoint and cleans up its child', async () => {
  const child = fakeChild()
  let invocation
  const remote = new RemoteAccess({
    port: 8787, env: {}, config: { mode: 'cloudflare-quick', protocol: 'quic', startTimeoutMs: 1_000, maxRestarts: 0 }, logger: quietLogger,
    spawnImpl: (bin, args, options) => { invocation = { bin, args, options }; return child },
  })
  remote.start()
  assert.equal(remote.status().state, 'starting')
  assert.equal(remote.status().publicUrl, null)
  assert.equal(invocation.bin, 'cloudflared')
  assert.deepEqual(invocation.args, ['tunnel', '--no-autoupdate', '--protocol', 'quic', '--url', 'http://127.0.0.1:8787'])
  assert.equal(invocation.options.shell, false)
  assert.equal(invocation.options.stdio[0], 'ignore')
  child.stderr.write('\x1b[36mINF Visit https://calm-river-42.trycloudflare.com to view\x1b[0m\n')
  await tick()
  assert.equal(remote.status().state, 'online')
  assert.equal(remote.status().active, true)
  assert.equal(remote.status().publicUrl, 'https://calm-river-42.trycloudflare.com/tessera')
  assert.equal(remote.status().managed, true)
  await remote.stop()
  assert.equal(child.killed, true)
  assert.equal(child.killSignal, 'SIGTERM')
  assert.equal(remote.status().state, 'off')
})

test('named tunnel waits for registration and never exposes the token in its arguments or status', async () => {
  const child = fakeChild()
  const secret = 'super-secret-tunnel-token'
  let invocation
  const remote = new RemoteAccess({
    port: 8787, env: { PATH: 'pretend-path', TESSERA_CLOUDFLARE_TOKEN: secret },
    config: { mode: 'cloudflare-token', publicUrl: 'https://desk.example.com', startTimeoutMs: 1_000, maxRestarts: 0 }, logger: quietLogger,
    spawnImpl: (bin, args, options) => { invocation = { bin, args, options }; return child },
  })
  remote.start()
  assert.equal(remote.status().state, 'starting')
  assert.equal(remote.status().active, false)
  assert.equal(remote.status().publicUrl, null)
  assert.deepEqual(invocation.args, ['tunnel', '--no-autoupdate', '--protocol', 'http2', 'run'])
  assert.ok(!invocation.args.join(' ').includes(secret))
  assert.equal(invocation.options.env.TUNNEL_TOKEN, secret)
  assert.equal(invocation.options.env.PATH, 'pretend-path')
  assert.ok(!JSON.stringify(remote.status()).includes(secret))
  child.stderr.write('Registered tunnel connection connIndex=0 location=somewhere\n')
  await tick()
  assert.equal(remote.status().state, 'online')
  assert.equal(remote.status().active, true)
  assert.equal(remote.status().publicUrl, 'https://desk.example.com/tessera')
  assert.ok(!JSON.stringify(remote.status()).includes(secret))
  await remote.stop()
})

test('quick tunnel surfaces Cloudflare 429 as an actionable rate-limit error', async () => {
  const child = fakeChild()
  const remote = new RemoteAccess({
    port: 8787, env: {}, config: { mode: 'cloudflare-quick', startTimeoutMs: 1_000, maxRestarts: 0 }, logger: quietLogger,
    spawnImpl: () => child,
  })
  remote.start()
  child.stderr.write('failed to request quick Tunnel: Post "https://api.trycloudflare.com/tunnel": quick tunnel provisioning failed with status 429\n')
  await tick()
  child.emit('exit', 1, null)
  await tick()
  assert.equal(remote.status().state, 'error')
  assert.equal(remote.status().active, false)
  assert.match(remote.status().error, /429/)
  assert.match(remote.status().error, /限流/)
  await remote.stop()
})

test('missing connector and invalid config become readable status errors without throwing', async () => {
  const child = fakeChild()
  const remote = new RemoteAccess({
    port: 8787, env: {}, config: { mode: 'cloudflare-quick', startTimeoutMs: 1_000, maxRestarts: 0 }, logger: quietLogger,
    spawnImpl: () => child,
  })
  remote.start()
  child.emit('error', Object.assign(new Error('spawn cloudflared ENOENT'), { code: 'ENOENT' }))
  await tick()
  assert.equal(remote.status().state, 'error')
  assert.equal(remote.status().active, false)
  assert.match(remote.status().error, /cloudflared/)
  await remote.stop()
  const invalid = new RemoteAccess({ port: 8787, env: {}, config: { mode: 'external', publicUrl: 'http://insecure.example.com' }, logger: quietLogger })
  invalid.start()
  assert.equal(invalid.status().state, 'error')
  assert.match(invalid.status().error, /HTTPS/)
  await invalid.stop()
})

test('a managed tunnel can be restarted after exhausting its automatic retries', async () => {
  const children = [fakeChild(), fakeChild()]
  let spawns = 0
  const remote = new RemoteAccess({
    port: 8787, env: {}, config: { mode: 'cloudflare-quick', startTimeoutMs: 1_000, maxRestarts: 0 }, logger: quietLogger,
    spawnImpl: () => children[spawns++],
  })
  remote.start()
  children[0].stderr.write('https://first-calm-river-42.trycloudflare.com\n')
  await tick()
  assert.equal(remote.status().state, 'online')
  assert.equal(await remote.restart(), true)
  assert.equal(children[0].killed, true)
  assert.equal(spawns, 2)
  assert.equal(remote.status().state, 'starting')
  children[1].stderr.write('https://second-tidy-meadow-84.trycloudflare.com\n')
  await tick()
  assert.equal(remote.status().state, 'online')
  assert.equal(remote.status().publicUrl, 'https://second-tidy-meadow-84.trycloudflare.com/tessera')
  await remote.stop()
})

test('reconfigure swaps transport modes in place and disposes the old child', async () => {
  const children = [fakeChild(), fakeChild()]
  let spawns = 0
  const remote = new RemoteAccess({
    port: 8787, env: {}, config: { mode: 'cloudflare-quick', startTimeoutMs: 1_000, maxRestarts: 0 }, logger: quietLogger,
    spawnImpl: () => children[spawns++],
  })
  remote.start()
  children[0].stderr.write('https://first-calm-river-42.trycloudflare.com\n')
  await tick()
  assert.equal(remote.status().active, true)
  const quick = await remote.reconfigure({ mode: 'cloudflare-quick', startTimeoutMs: 1_000, maxRestarts: 0 })
  assert.equal(children[0].killed, true)
  assert.equal(quick.mode, 'cloudflare-quick')
  assert.equal(spawns, 2)
  children[1].stderr.write('https://second-tidy-meadow-84.trycloudflare.com\n')
  await tick()
  const external = await remote.reconfigure({ mode: 'external', publicUrl: 'https://desk.example.com' })
  assert.equal(children[1].killed, true)
  assert.equal(external.mode, 'external')
  assert.equal(external.active, true)
  assert.equal(external.publicUrl, 'https://desk.example.com/tessera')
  await remote.stop()
})

test('reports a scheduled automatic retry without exposing process details', async () => {
  const child = fakeChild()
  const remote = new RemoteAccess({
    port: 8787, env: {}, config: { mode: 'cloudflare-quick', startTimeoutMs: 1_000, maxRestarts: 1 }, logger: quietLogger,
    spawnImpl: () => child,
  })
  remote.start()
  assert.equal(remote.status().retrying, false)
  assert.equal(remote.status().retryLimit, 1)
  child.emit('error', Object.assign(new Error('spawn cloudflared ENOENT'), { code: 'ENOENT' }))
  await tick()
  const status = remote.status()
  assert.equal(status.state, 'error')
  assert.equal(status.retrying, true)
  assert.equal(status.retryAttempt, 1)
  assert.equal(status.retryLimit, 1)
  assert.equal(typeof status.nextRetryAt, 'number')
  assert.ok(status.nextRetryAt > Date.now())
  assert.ok(!Object.keys(status).some((key) => /token|child|spawn|stderr/i.test(key)))
  await remote.stop()
  assert.equal(remote.status().retrying, false)
  assert.equal(remote.status().nextRetryAt, null)
})

test('public bridge hides pairing secrets; loopback admin advertises the public entry', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tessera-remote-bridge-'))
  const server = new TesseraServer({}, { port: 0, stateDir: dir })
  const remote = new RemoteAccess({ port: 0, env: {}, config: { mode: 'external', publicUrl: 'https://desk.example.com' }, logger: quietLogger })
  remote.start()
  server.setRemoteAccess(remote)
  const listener = createServer((req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`)
    server.handle(req, res, url).catch((error) => { res.writeHead(500); res.end(String(error)) })
  })
  await new Promise((resolve, reject) => { listener.once('error', reject); listener.listen(0, '127.0.0.1', resolve) })
  const base = `http://127.0.0.1:${listener.address().port}`
  const pairingListener = createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1')
    server.handlePairing(req, res, url).catch((error) => { res.writeHead(500); res.end(String(error)) })
  })
  await new Promise((resolve, reject) => { pairingListener.once('error', reject); pairingListener.listen(0, '127.0.0.1', resolve) })
  const adminBase = `http://127.0.0.1:${pairingListener.address().port}`
  try {
    const health = await (await fetch(`${base}/api/health`)).json()
    assert.equal(health.remote.active, true)
    assert.equal(health.version, BRIDGE_VERSION)
    assert.equal(health.version, '0.4.0')
    assert.equal(health.remote.publicUrl, 'https://desk.example.com/tessera')
    const pairing = server.store.ensurePairing()
    const publicPage = await fetch(`${base}/tessera`, { headers: { host: 'desk.example.com' } })
    assert.equal(publicPage.status, 403)
    assert.equal((await publicPage.json()).error, 'PAIRING_LOCAL_ONLY')
    assert.ok(!(await (await fetch(`${base}/?code=leak`)).text()).includes(pairing.code))
    const publicOracle = await fetch(`${base}/api/pair/status?code=${pairing.code}`)
    assert.equal(publicOracle.status, 403)
    assert.ok(!(await publicOracle.text()).includes(pairing.code))
    const status = await (await fetch(`${adminBase}/api/pair/status?code=${pairing.code}`)).json()
    assert.equal(status.active, true)
    assert.equal(status.remote.publicUrl, 'https://desk.example.com/tessera')
    const html = await (await fetch(`${adminBase}/tessera`)).text()
    assert.ok(html.includes('https://desk.example.com/tessera'))
    assert.ok(html.includes('公网入口在线'))
    assert.ok(!html.includes('仅限本地网络'))
    assert.ok(html.includes(pairing.code))
    assert.equal((await fetch(`${adminBase}/api/health`)).status, 404)
    const paired = await (await fetch(`${base}/api/pair`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: pairing.code, deviceName: 'Remote test phone' }) })).json()
    assert.equal(paired.ok, true)
    assert.equal(paired.host.remote.active, true)
    const info = await (await fetch(`${base}/api/info`, { headers: { authorization: `Bearer ${paired.token}` } })).json()
    assert.equal(info.host.remote.publicUrl, 'https://desk.example.com/tessera')
    assert.ok(Array.isArray(info.host.addresses))
    const refused = await fetch(`${base}/api/remote/restart`, { method: 'POST', headers: { authorization: `Bearer ${paired.token}` } })
    assert.equal(refused.status, 409)
    assert.equal((await refused.json()).error, 'REMOTE_NOT_MANAGED')
  } finally {
    await remote.stop()
    server.dispose()
    listener.closeAllConnections?.()
    await new Promise((resolve) => listener.close(resolve))
    pairingListener.closeAllConnections?.()
    await new Promise((resolve) => pairingListener.close(resolve))
    rmSync(dir, { recursive: true, force: true })
  }
})
