import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { BridgeStore, hashToken } from '../lib/store.js'
import { createTranscript, ingestEvent, transcriptPublic } from '../lib/normalize.js'
import { TesseraServer } from '../lib/server.js'

function withStore(run) {
  const dir = mkdtempSync(join(tmpdir(), 'tessera-store-'))
  try { run(new BridgeStore(dir)) } finally { rmSync(dir, { recursive: true, force: true }) }
}

test('pairing is one-time, case-insensitive and rate-limited', () => withStore((store) => {
  const first = store.pair({ code: 'ANYTHING' })
  assert.equal(first.ok, false)
  const entry = store.ensurePairing()
  assert.equal(store.pairingStatus().matches, false)
  assert.equal(store.pairingStatus(entry.code.toLowerCase()).matches, true)
  assert.equal(store.pairingStatus('NOPE').matches, false)
  assert.equal(store.pair({ code: entry.code.slice(0, 4) }).error, 'INVALID_CODE')
  const success = store.pair({ code: entry.code.toLowerCase(), deviceName: 'Test phone', installationId: 'unit-1' })
  assert.equal(success.ok, true)
  assert.equal(store.pair({ code: entry.code, deviceName: 'Second phone' }).error, 'CODE_ALREADY_USED')
  assert.equal(store.authenticate(success.token).id, success.device.id)
  assert.equal(store.pairingStatus(entry.code).matches, false)
  store.state.devices.push({ id: 'broken', tokenHash: 'not-a-digest' })
  assert.equal(store.authenticate('short'), null)
  assert.equal(store.authenticate(success.token).id, success.device.id)
  assert.equal(store.revoke(success.device.id), true)
  assert.equal(store.authenticate(success.token), null)
  assert.equal(store.revoke('missing'), false)
}))

test('rate limiter temporarily locks a pairing code after repeated misses', () => withStore((store) => {
  const entry = store.ensurePairing()
  for (let i = 0; i < 6; i += 1) assert.equal(store.pair({ code: 'WRONGCOD' }).error, 'INVALID_CODE')
  const locked = store.pair({ code: entry.code })
  assert.equal(locked.error, 'TOO_MANY_ATTEMPTS')
  assert.ok(locked.retryAfter > 0)
}))

test('tool activity cannot evict user and assistant dialog', () => {
  const transcript = createTranscript({ id: 'unit' })
  let seq = 0
  const ingest = (type, data) => ingestEvent(transcript, { type, seq: ++seq, time: 1000 + seq, data })
  for (let i = 0; i < 260; i += 1) {
    ingest(i % 2 === 0 ? 'user/message' : 'assistant/message', i % 2 === 0
      ? { source: { kind: 'user' }, content: [{ type: 'text', text: `question ${i}` }] }
      : { message: { content: [{ type: 'text', text: `answer ${i}` }] } })
  }
  let ops = []
  for (let i = 0; i < 65; i += 1) ops = ingest('tool/call', { callId: `call-${i}`, name: 'read', arguments: { file_path: `file-${i}.ts` } })
  const user = transcript.messages.filter((message) => message.role === 'user')
  const assistant = transcript.messages.filter((message) => message.role === 'assistant')
  const tool = transcript.messages.filter((message) => message.role === 'tool')
  assert.equal(user.length, 120)
  assert.equal(assistant.length, 120)
  assert.equal(tool.length, 40)
  assert.equal(user[0].text, 'question 20')
  assert.equal(tool[0].hint, '读取 file-25.ts')
  assert.equal(tool.at(-1).hint, '读取 file-64.ts')
  assert.ok(ops.some((op) => op.type === 'message.remove' && op.id === 't-call-24'))
  assert.equal(transcript.hasMore, true)
  ingest('request/context', { model: 'deepseek-flash' })
  assert.equal(transcriptPublic(transcript).model, 'deepseek-flash')
})

test('opening snapshot walks older pages when a tool-only turn fills its window', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tessera-hydrate-'))
  let requestedBefore = null
  const controller = {
    page: async (request) => {
      requestedBefore = request.beforeSeq
      return {
        hasMore: false,
        records: [
          { seq: 1, type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: '请修复重试逻辑' }] } },
          { seq: 2, type: 'assistant/message', data: { message: { content: [{ type: 'reasoning', text: '先读文件' }, { type: 'tool-call', id: 'c0', name: 'read', arguments: '{}' }] } } },
        ],
      }
    },
  }
  const server = new TesseraServer(controller, { stateDir: dir })
  try {
    const transcript = createTranscript({ id: 'live', title: '重构重试策略', model: 'deepseek-flash', running: true })
    const records = Array.from({ length: 6 }, (_, index) => ({
      seq: 100 + index,
      type: 'tool/call',
      data: { callId: `c${index + 1}`, name: 'read', arguments: { file_path: `file-${index}.ts` } },
    }))
    await server.hydrateSnapshot('live', transcript, { records, hasMore: true, __running: true })
    assert.equal(requestedBefore, 100)
    assert.equal(transcript.messages.filter((message) => message.role === 'user')[0].text, '请修复重试逻辑')
    assert.equal(transcript.messages.filter((message) => message.role === 'assistant').length, 0)
    assert.equal(transcript.messages.filter((message) => message.role === 'tool').length, 6)
    assert.equal(transcript.model, 'deepseek-flash')
    assert.equal(transcript.running, true)
    assert.equal(transcript.title, '重构重试策略')
  } finally {
    server.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
})

class SseResponse extends EventEmitter {
  constructor() {
    super()
    this.status = 0
    this.chunks = []
    this.writableEnded = false
    this.destroyed = false
  }
  writeHead(status) { this.status = status; return this }
  flushHeaders() {}
  write(chunk) { this.chunks.push(String(chunk)); return true }
  end(chunk) {
    if (chunk !== undefined) this.chunks.push(String(chunk))
    this.writableEnded = true
    return this
  }
}

function sseEvents(response) {
  return response.chunks.join('').split('\n\n').filter(Boolean).map((block) => {
    const lines = block.split('\n')
    const event = lines.find((line) => line.startsWith('event: '))?.slice(7)
    const data = JSON.parse(lines.find((line) => line.startsWith('data: '))?.slice(6) || '{}')
    return { event, data }
  })
}

function freshSessionController() {
  const sessionId = 'fresh-session'
  const now = Date.now()
  return {
    calls: 0,
    async list() { throw new Error('the overview must not gate a fresh follow') },
    async *follow(request) {
      this.calls += 1
      assert.deepEqual(request.address, { kind: 'session', sessionId })
      yield {
        type: 'snapshot',
        header: { version: 1, id: sessionId, createdAt: now, cwd: 'C:\\Projects\\Tessera', isSeeded: false },
        cursor: 4,
        records: [
          { type: 'event', event: { type: 'turn/start', seq: 2, time: now, data: {} } },
          { type: 'event', event: { type: 'user/message', seq: 3, time: now, data: { source: { kind: 'user' }, content: [{ type: 'text', text: '你好' }] } } },
        ],
        hasMore: false,
        projections: { asOfSeq: 4, values: { title: '你好', modelSelection: { provider: 'deepseek', model: 'deepseek-chat' } } },
        assistantStream: {
          revision: 1,
          activeAttempt: { attemptId: 'attempt-1', startedAfterSeq: 4, turn: 1, step: 1, nextIndex: 1, stream: [{ type: 'text-chunks', texts: ['你好，'] }] },
        },
      }
      yield { type: 'event', event: { type: 'assistant/message', seq: 5, time: now + 1, data: { message: { content: [{ type: 'text', text: '你好，我是 Tessera。' }] } } } }
    },
  }
}

test('follow and read attach directly to a just-created Session, even when the overview does not list it yet', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tessera-fresh-'))
  const controller = freshSessionController()
  const server = new TesseraServer(controller, { stateDir: dir })
  try {
    const sse = new SseResponse()
    await server.follow('fresh-session', new EventEmitter(), sse, { id: 'phone' }, new URL('http://phone.local/follow?activate=1'))
    assert.equal(sse.status, 200)
    const events = sseEvents(sse)
    const snapshot = events.find((item) => item.event === 'snapshot')?.data
    assert.equal(snapshot.sessionId, 'fresh-session')
    assert.equal(snapshot.title, '你好')
    assert.equal(snapshot.model, 'deepseek-chat')
    assert.equal(snapshot.workspace, 'Tessera')
    assert.equal(snapshot.running, true)
    assert.equal(snapshot.messages.find((message) => message.id === 'live')?.text, '你好，')
    assert.equal(snapshot.messages.find((message) => message.role === 'user')?.text, '你好')
    const final = events.filter((item) => item.event === 'message').at(-1)?.data.message
    assert.equal(final.text, '你好，我是 Tessera。')
    assert.equal(events.some((item) => item.event === 'failed'), false)

    const plain = new SseResponse()
    await server.readSession('fresh-session', new EventEmitter(), plain)
    const result = JSON.parse(plain.chunks.join(''))
    assert.equal(result.ok, true)
    assert.equal(result.session.title, '你好')
    assert.equal(result.session.messages.find((message) => message.role === 'user')?.text, '你好')
    assert.equal(controller.calls, 2)
  } finally {
    server.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a real missing-Session rejection is normalized to NOT_FOUND and keeps its meaning', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tessera-gone-'))
  const controller = {
    async list() { throw new Error('overview unavailable') },
    async *follow() {
      throw Object.assign(new Error('Session "gone" not found'), { code: 'session/not-found' })
    },
  }
  const server = new TesseraServer(controller, { stateDir: dir })
  try {
    const sse = new SseResponse()
    await server.follow('gone', new EventEmitter(), sse, { id: 'phone' }, new URL('http://phone.local/follow'))
    const failed = sseEvents(sse).find((item) => item.event === 'failed')?.data
    assert.equal(failed.code, 'NOT_FOUND')
    assert.match(failed.message, /会话/)
  } finally {
    server.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('overview reads DSH workspaceRegistry records instead of inferring folders from sessions', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tessera-workspaces-'))
  const registry = {
    list: () => [
      { id: 'ws-projects', title: 'Projects', path: 'E:\\Projects', createdAt: '2026-11-13T02:40:08.562Z', updatedAt: '2026-12-26T03:26:22.660Z', sessionIds: ['s1', 's2'], status: async () => 'ok' },
      { id: 'ws-empty', title: '新项目', path: 'E:\\New Project', createdAt: '2026-12-25T00:00:00.000Z', updatedAt: '2026-12-26T00:00:00.000Z', sessionIds: [], status: async () => 'ok' },
      { id: 'ws-gone', title: '旧目录', path: 'E:\\Gone', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', sessionIds: [], status: async () => 'missing-dir' },
    ],
  }
  const controller = {
    list: async () => ({ items: [
      { sessionId: 's1', title: '真实工作区里的会话', cwd: '', workspace: 'wrong', running: false, updatedAt: 100 },
      { sessionId: 's2', title: '内部创建的项目', cwd: 'E:\\Projects', workspace: 'Projects', running: true, updatedAt: 200 },
      { sessionId: 's3', title: '历史遗留目录', cwd: 'C:\\Old', workspace: 'Old', running: false, updatedAt: 50 },
    ] }),
  }
  const server = new TesseraServer(controller, { stateDir: dir, workspaceRegistry: registry })
  try {
    const overview = await server.overview()
    assert.deepEqual(overview.workspaces.map((item) => item.id), ['ws-projects', 'ws-empty', 'ws-gone'])
    assert.deepEqual(overview.workspaces.map((item) => item.sessionCount), [2, 0, 0])
    assert.equal(overview.workspaces[0].path, 'E:\\Projects')
    assert.equal(overview.workspaces[0].available, true)
    assert.equal(overview.workspaces[2].available, false)
    const s1 = overview.sessions.find((item) => item.id === 's1')
    assert.equal(s1.workspaceId, 'ws-projects')
    assert.equal(s1.workspace, 'Projects')
    assert.equal(s1.cwd, 'E:\\Projects')
    const legacy = overview.sessions.find((item) => item.id === 's3')
    assert.equal(legacy.workspaceId, null)
    assert.equal(legacy.workspace, 'Old')
  } finally {
    server.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('createSession passes a real workspaceId and rejects unavailable workspaces', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tessera-create-ws-'))
  const calls = []
  const controller = {
    list: async () => ({ items: [] }),
    create: async (request) => { calls.push(request); return { sessionId: 'created-1' } },
    rename: async () => {},
  }
  const registry = { list: () => [
    { id: 'ws-projects', title: 'Projects', path: 'E:\\Projects', sessionIds: [], status: async () => 'ok' },
    { id: 'ws-gone', title: '旧目录', path: 'E:\\Gone', sessionIds: [], status: async () => 'missing-dir' },
  ] }
  const server = new TesseraServer(controller, { stateDir: dir, workspaceRegistry: registry })
  try {
    const okRes = new SseResponse()
    await server.createSession({ method: 'POST', on: (event, handler) => { if (event === 'data') handler(Buffer.from(JSON.stringify({ workspaceId: 'ws-projects', title: '新任务' }))); if (event === 'end') handler() } }, okRes)
    assert.equal(okRes.status, 200)
    const payload = JSON.parse(okRes.chunks.join(''))
    assert.equal(payload.session.workspaceId, 'ws-projects')
    assert.equal(payload.session.workspace, 'Projects')
    assert.equal(payload.session.cwd, 'E:\\Projects')
    assert.deepEqual(calls[0], { workspaceId: 'ws-projects' })

    const goneRes = new SseResponse()
    await server.createSession({ method: 'POST', on: (event, handler) => { if (event === 'data') handler(Buffer.from(JSON.stringify({ workspaceId: 'ws-gone' }))); if (event === 'end') handler() } }, goneRes)
    assert.equal(goneRes.status, 409)
    assert.equal(JSON.parse(goneRes.chunks.join('')).error, 'WORKSPACE_MISSING')
    assert.equal(calls.length, 1)

    const missingRes = new SseResponse()
    await server.createSession({ method: 'POST', on: (event, handler) => { if (event === 'data') handler(Buffer.from(JSON.stringify({ workspaceId: 'not-real' }))); if (event === 'end') handler() } }, missingRes)
    assert.equal(missingRes.status, 404)
    assert.equal(JSON.parse(missingRes.chunks.join('')).error, 'WORKSPACE_NOT_FOUND')
    assert.equal(calls.length, 1)
  } finally {
    server.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
})

function jsonBody(value) {
  return { on(event, handler) {
    if (event === 'data') handler(Buffer.from(JSON.stringify(value)))
    if (event === 'end') handler()
  } }
}

test('session search and fork proxy the public DSH controller contract', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tessera-search-fork-'))
  const calls = []
  const controller = {
    async search(request) {
      calls.push(['search', request])
      return { items: [{ sessionId: 's1', snippet: '找到的重试逻辑' }, { sessionId: '', snippet: 'bad' }], hasMore: true }
    },
    async fork(request) {
      calls.push(['fork', request])
      return { sessionId: 'child-1' }
    },
  }
  const server = new TesseraServer(controller, { stateDir: dir })
  try {
    const searchRes = new SseResponse()
    await server.searchSessions(searchRes, new URL('http://127.0.0.1/api/sessions/search?query=%20%E9%87%8D%E8%AF%95%20'))
    assert.equal(searchRes.status, 200)
    const search = JSON.parse(searchRes.chunks.join(''))
    assert.deepEqual(search.items, [{ sessionId: 's1', snippet: '找到的重试逻辑' }])
    assert.equal(search.hasMore, true)
    assert.deepEqual(calls[0], ['search', { query: '重试' }])

    const forkRes = new SseResponse()
    await server.forkSession('s1', jsonBody({ atSeq: 42 }), forkRes)
    assert.equal(forkRes.status, 200)
    assert.deepEqual(JSON.parse(forkRes.chunks.join('')), { ok: true, sessionId: 'child-1' })
    assert.deepEqual(calls[1], ['fork', { sessionId: 's1', atSeq: 42 }])

    const invalidRes = new SseResponse()
    await server.forkSession('s1', jsonBody({ atSeq: -1 }), invalidRes)
    assert.equal(invalidRes.status, 400)
    assert.equal(calls.length, 2)
  } finally {
    server.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('admin snapshot provides QR invites without exposing tunnel secrets', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tessera-admin-'))
  const server = new TesseraServer({}, { port: 8787, stateDir: dir })
  const secret = 'unit-test-secret'
  const remote = {
    binary: 'cloudflared',
    options: { mode: 'cloudflare-token', publicUrl: 'https://desk.example.com/tessera', protocol: 'quic', token: secret, managed: true },
    status: () => ({ mode: 'cloudflare-token', label: 'Cloudflare 命名隧道', state: 'online', active: true, publicUrl: 'https://desk.example.com/tessera', managed: true, onlineSince: 1, error: null }),
    reconfigure: async () => remote.status(),
  }
  server.setRemoteAccess(remote)
  try {
    const snapshot = server.adminSnapshot()
    assert.equal(snapshot.pairing.code.length, 8)
    assert.ok(snapshot.invites.length >= 1)
    assert.ok(snapshot.invites.every((invite) => invite.qr.startsWith('<svg')))
    assert.equal(snapshot.remote.publicUrl, 'https://desk.example.com/tessera')
    assert.equal(snapshot.config.hasToken, true)
    assert.equal(snapshot.config.mode, 'cloudflare-token')
    assert.ok(!JSON.stringify(snapshot).includes(secret))
  } finally {
    server.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('desktop tunnel settings persist and retain a write-only token', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tessera-config-'))
  const calls = []
  const server = new TesseraServer({}, { stateDir: dir })
  const remote = {
    binary: 'cloudflared',
    options: {},
    status: () => ({ mode: 'cloudflare-token', label: 'Cloudflare 命名隧道', state: 'starting', active: false, publicUrl: null, managed: true, onlineSince: null, error: null }),
    reconfigure: async (config) => { calls.push(config); return remote.status() },
  }
  server.setRemoteAccess(remote)
  try {
    await server.saveRemoteConfig({ mode: 'cloudflare-token', publicUrl: 'https://desk.example.com/tessera', token: 'secret-token', protocol: 'quic' })
    await server.saveRemoteConfig({ mode: 'cloudflare-token', publicUrl: 'https://desk.example.com/tessera', protocol: 'http2' })
    assert.equal(calls.length, 2)
    assert.equal(calls[0].token, 'secret-token')
    assert.equal(calls[1].token, 'secret-token')
    assert.equal(server.store.remoteConfig().token, 'secret-token')
    await assert.rejects(server.saveRemoteConfig({ mode: 'external', publicUrl: 'http://insecure.example.com' }), /HTTPS/)
  } finally {
    server.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
})
