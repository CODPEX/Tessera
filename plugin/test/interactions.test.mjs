import test from 'node:test'
import assert from 'node:assert/strict'
import { ApprovalBroker, UploadSessions } from '../lib/interactions.js'

test('approval is claimed only while a phone follows the session', async () => {
  let watching = false
  const sent = []
  const broker = new ApprovalBroker({ hasSubscriber: () => watching, send: (...args) => sent.push(args) })
  const delegated = await broker.request({ agent: { id: 'session-a' }, toolName: 'pwsh' }, async () => 'desktop')
  assert.equal(delegated, 'desktop')
  watching = true
  const result = broker.request({ agent: { id: 'session-a' }, toolName: 'pwsh', reason: '需要访问工作区外的目录。' }, async () => 'desktop')
  assert.equal(sent[0][1], 'approval.requested')
  assert.equal(sent[0][2].reason, '需要访问工作区外的目录。')
  assert.equal(broker.list('session-a').length, 1)
  assert.equal(broker.list('session-a')[0].reason, '需要访问工作区外的目录。')
  assert.equal(broker.respond(sent[0][2].id, 'allow-always'), false)
  assert.equal(broker.respond(sent[0][2].id, 'allowed-once'), true)
  assert.equal(await result, 'allowed-once')
  assert.equal(broker.respond(sent[0][2].id, 'rejected'), false)
  assert.equal(sent.at(-1)[2].outcome, 'allowed-once')
})

test('approval withdraws on closing the last stream, abort and timeout', async () => {
  let watching = true
  const sent = []
  const broker = new ApprovalBroker({ hasSubscriber: () => watching, send: (...args) => sent.push(args), timeoutMs: 25 })
  const first = broker.request({ agent: { id: 's1' }, toolName: 'write' }, async () => 'desktop')
  watching = false
  broker.disconnected('s1')
  assert.equal(await first, 'cancelled')
  watching = true
  const abort = new AbortController()
  const second = broker.request({ agent: { id: 's1' }, toolName: 'edit', signal: abort.signal }, async () => 'desktop')
  abort.abort()
  assert.equal(await second, 'cancelled')
  const third = broker.request({ agent: { id: 's1' }, toolName: 'edit' }, async () => 'desktop')
  assert.equal(await third, 'cancelled')
  assert.equal(broker.pending.size, 0)
})

test('uploads are owner bound, ordered and completed as a stream', async () => {
  const received = []
  const sessions = new UploadSessions({ finalize: {
    image: async ({ data, mediaType, name }) => {
      for await (const chunk of data) received.push(Buffer.from(chunk))
      return { receiptId: 'receipt-image-1', image: { bytes: 5, width: 2, height: 1, mediaType, name } }
    },
    file: async ({ data }) => { for await (const chunk of data) received.push(Buffer.from(chunk)); return { receiptId: 'receipt-file-1', file: { bytes: 5 } } },
  } })
  const started = sessions.create('phone-a', 'session-a', { name: '../photo.png', kind: 'image', mediaType: 'image/png', size: 5 })
  assert.equal(started.chunkSize, 384 * 1024)
  assert.throws(() => sessions.append('phone-b', started.id, 0, Buffer.from('hello').toString('base64')), /上传已失效/)
  sessions.append('phone-a', started.id, 0, Buffer.from('hell').toString('base64'))
  assert.throws(() => sessions.append('phone-a', started.id, 0, Buffer.from('o').toString('base64')), /顺序无效/)
  assert.throws(() => sessions.append('phone-a', started.id, 1, Buffer.from('oo').toString('base64')), /超出/)
  sessions.append('phone-a', started.id, 1, Buffer.from('o').toString('base64'))
  const completed = await sessions.complete('phone-a', started.id)
  assert.equal(completed.receiptId, 'receipt-image-1')
  assert.throws(() => sessions.create('phone-a', 'session-a', { name: 'bad.exe', kind: 'image', mediaType: 'application/octet-stream', size: 1 }), /仅支持 PNG/)
  assert.equal(Buffer.concat(received).toString(), 'hello')
})

test('a completed image upload returns its receipt and normalized dimensions', async () => {
  const sessions = new UploadSessions({ finalize: {
    image: async ({ data }) => { for await (const _ of data) {} return { receiptId: 'receipt-1234', image: { bytes: 4, width: 3, height: 2 } } },
    file: async () => { throw new Error('not used') },
  } })
  const started = sessions.create('owner', 'session-z', { name: 'shot.png', kind: 'image', mediaType: 'image/png', size: 4 })
  sessions.append('owner', started.id, 0, Buffer.from('test').toString('base64'))
  const result = await sessions.complete('owner', started.id)
  assert.deepEqual(result, { receiptId: 'receipt-1234', kind: 'image', name: 'shot.png', mediaType: 'image/png', bytes: 4, width: 3, height: 2 })
  assert.equal(sessions.pending.size, 0)
})
