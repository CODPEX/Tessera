import { randomUUID } from 'node:crypto'

/**
 * One-shot human approvals for a phone that is actively following a Session.
 * When no phone is watching, the official desktop answerer keeps ownership.
 * Nothing here grants a persistent rule: an answer resolves exactly one request.
 */
export class ApprovalBroker {
  constructor({ hasSubscriber, send, timeoutMs = 5 * 60_000 }) {
    this.hasSubscriber = hasSubscriber
    this.send = send
    this.timeoutMs = timeoutMs
    this.pending = new Map()
  }

  request(req, next) {
    const sessionId = String(req?.agent?.id || '')
    if (!sessionId || !this.hasSubscriber(sessionId)) return next()
    if (req?.signal?.aborted) return Promise.resolve('cancelled')
    const id = `approval-${randomUUID()}`
    return new Promise((resolve) => {
      const settle = (outcome) => {
        const current = this.pending.get(id)
        if (!current || current.closed) return false
        current.closed = true
        clearTimeout(current.timer)
        current.signal?.removeEventListener('abort', current.onAbort)
        this.pending.delete(id)
        this.send(sessionId, 'approval.resolved', { id, outcome })
        resolve(outcome)
        return true
      }
      const onAbort = () => settle('cancelled')
      const entry = {
        id, sessionId, closed: false, settle, onAbort,
        signal: req.signal,
        timer: setTimeout(() => settle('cancelled'), this.timeoutMs),
      }
      this.pending.set(id, entry)
      req.signal?.addEventListener('abort', onAbort, { once: true })
      entry.view = publicApproval(req, id, sessionId)
      this.send(sessionId, 'approval.requested', entry.view)
      // The phone may have disconnected between the subscriber check and send.
      if (!this.hasSubscriber(sessionId)) settle('cancelled')
    })
  }

  /** Only two explicit human answers are accepted. Everything else fails closed. */
  respond(id, decision) {
    if (decision !== 'allowed-once' && decision !== 'rejected') return false
    return this.pending.get(String(id))?.settle(decision) || false
  }

  list(sessionId) {
    return Array.from(this.pending.values())
      .filter((entry) => !entry.closed && entry.sessionId === sessionId)
      .map((entry) => entry.view)
  }

  /** A closed SSE stream withdraws this phone's pending questions, unless another remains. */
  disconnected(sessionId) {
    if (this.hasSubscriber(sessionId)) return
    for (const entry of Array.from(this.pending.values())) {
      if (entry.sessionId === sessionId) entry.settle('cancelled')
    }
  }

  dispose() {
    for (const entry of Array.from(this.pending.values())) entry.settle('cancelled')
  }
}

function bounded(value, max) {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined
}

function publicApproval(req, id, sessionId) {
  // These are presentation fields only. Tool arguments and secrets never cross this boundary.
  const entry = { id, sessionId, toolName: bounded(req?.toolName, 100) || 'tool', createdAt: Date.now() }
  entry.reason = bounded(req?.reason, 1200)
  entry.callId = bounded(req?.callId, 200)
  if (req?.displayReason && typeof req.displayReason === 'object') {
    entry.displayReason = Object.fromEntries(Object.entries(req.displayReason)
      .filter(([locale, text]) => locale.length <= 24 && typeof text === 'string')
      .map(([locale, text]) => [locale, text.slice(0, 1200)]))
  }
  return entry
}

/**
 * Resumable, authenticated upload staging. Bytes are assembled on the desktop;
 * only a completed upload is handed to DSH's own attachment service.
 */
export class UploadSessions {
  constructor({ finalize, maxBytes = 256 * 1024 * 1024, ttlMs = 10 * 60_000 }) {
    this.finalize = finalize
    this.maxBytes = maxBytes
    this.ttlMs = ttlMs
    this.pending = new Map()
  }

  create(ownerId, sessionId, input) {
    const name = cleanName(input?.name)
    const kind = input?.kind === 'image' ? 'image' : 'file'
    const size = Number(input?.size)
    if (!name || !sessionId || !Number.isSafeInteger(size) || size <= 0) throw uploadError('INVALID_UPLOAD', '请选择有效文件。')
    if (size > this.maxBytes) throw uploadError('UPLOAD_TOO_LARGE', `单个文件不能超过 ${Math.round(this.maxBytes / 1024 / 1024)} MB。`)
    const mediaType = kind === 'image' ? String(input?.mediaType || '') : ''
    if (kind === 'image' && !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(mediaType)) {
      throw uploadError('UNSUPPORTED_IMAGE', '仅支持 PNG、JPG、WebP 或 GIF 图片。')
    }
    const id = `upload-${randomUUID()}`
    this.pending.set(id, {
      id, ownerId, sessionId, name, kind, mediaType, size, chunks: [], received: 0,
      inserted: Date.now(), expiresAt: Date.now() + this.ttlMs, busy: false,
    })
    return { id, chunkSize: 384 * 1024 }
  }

  append(ownerId, id, index, data) {
    this.sweep()
    const upload = this.owned(ownerId, id)
    const bytes = Buffer.from(data || '', 'base64')
    if (index !== upload.chunks.length) throw uploadError('UPLOAD_CHUNK_ORDER', '上传分片顺序无效。')
    if (!bytes.length || bytes.length > 384 * 1024 || upload.received + bytes.length > upload.size) {
      throw uploadError('INVALID_UPLOAD_CHUNK', '上传分片无效或超出文件大小。')
    }
    upload.chunks.push(bytes)
    upload.received += bytes.length
    return { received: upload.received, nextIndex: upload.chunks.length }
  }

  async complete(ownerId, id) {
    const upload = this.owned(ownerId, id)
    if (upload.busy) throw uploadError('UPLOAD_BUSY', '文件正在处理中。')
    if (upload.received !== upload.size) throw uploadError('UPLOAD_INCOMPLETE', '文件还未上传完整。')
    upload.busy = true
    const signal = AbortSignal.timeout(120_000)
    async function* chunks() {
      for (const chunk of upload.chunks) {
        signal.throwIfAborted()
        yield chunk
      }
    }
    try {
      const result = upload.kind === 'image'
        ? await this.finalize.image({ sessionId: upload.sessionId, name: upload.name, mediaType: upload.mediaType, data: chunks(), signal })
        : await this.finalize.file({ sessionId: upload.sessionId, name: upload.name, data: chunks(), signal })
      const stored = result?.image || result?.file || {}
      return {
        receiptId: String(result?.receiptId || ''),
        kind: upload.kind, name: upload.name,
        ...(upload.mediaType ? { mediaType: upload.mediaType } : {}),
        bytes: Number(stored.bytes) || upload.size,
        ...(stored.width ? { width: stored.width } : {}),
        ...(stored.height ? { height: stored.height } : {}),
      }
    } finally {
      this.pending.delete(id)
    }
  }

  cancel(ownerId, id) {
    this.owned(ownerId, id)
    this.pending.delete(id)
  }

  owned(ownerId, id) {
    const upload = this.pending.get(String(id))
    if (!upload || upload.ownerId !== ownerId) throw uploadError('UPLOAD_NOT_FOUND', '上传已失效，请重新选择文件。')
    return upload
  }

  sweep() {
    const now = Date.now()
    for (const [id, upload] of this.pending) {
      if (!upload.busy && upload.expiresAt <= now) this.pending.delete(id)
    }
  }

  dispose() {
    this.pending.clear()
  }
}

function cleanName(value) {
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u001f\u007f]/g, '').split(/[\\/]/).at(-1).trim().slice(0, 180)
    : ''
}

function uploadError(code, message) {
  return Object.assign(new Error(message), { code, status: code === 'UPLOAD_NOT_FOUND' ? 404 : 400 })
}
