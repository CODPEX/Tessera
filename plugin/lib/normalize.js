/**
 * Turns DSH's durable session events into a small, phone-friendly transcript.
 * Reasoning blocks and raw tool output deliberately never leave the host.
 */

const MAX_TEXT = 48_000
const MAX_DIALOG = 240
const MAX_TOOLS = 40

export function clip(value, max = 120) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

export function projectValue(summary, keys) {
  const values = summary?.projections?.values
  if (!values || typeof values !== 'object') return undefined
  for (const key of keys) {
    if (values[key] !== undefined && values[key] !== null) return values[key]
  }
  return undefined
}

export function sessionTitle(summary) {
  const value = projectValue(summary, ['title', 'sessionTitle', 'name'])
  if (typeof value === 'string' && value.trim()) return clip(value, 90)
  if (value && typeof value === 'object' && typeof value.title === 'string') return clip(value.title, 90)
  return ''
}

export function sessionModel(summary) {
  const value = projectValue(summary, ['model', 'selectedModel', 'modelSelection'])
  if (typeof value === 'string') return value.slice(0, 48)
  if (value && typeof value === 'object') {
    const name = value.model ?? value.name ?? value.id
    if (typeof name === 'string') return name.slice(0, 48)
  }
  const selected = summary?.selectedModel
  if (selected && typeof selected === 'object' && typeof selected.model === 'string') return selected.model.slice(0, 48)
  return ''
}

export function sessionSelection(summary) {
  const value = projectValue(summary, ['modelSelection', 'selectedModel', 'model'])
  if (!value || typeof value !== 'object') return null
  if (typeof value.provider !== 'string' || typeof value.model !== 'string') return null
  return {
    provider: value.provider.slice(0, 160),
    model: value.model.slice(0, 240),
    ...(typeof value.reasoningEffort === 'string' ? { reasoningEffort: value.reasoningEffort.slice(0, 80) } : {}),
  }
}

function attachmentMetadata(content) {
  if (!Array.isArray(content)) return []
  const result = []
  for (const block of content) {
    if (!block || (block.type !== 'image' && block.type !== 'file')) continue
    const attachment = block.attachment && typeof block.attachment === 'object' ? block.attachment : block
    const item = {
      type: block.type,
      name: clip(attachment.name || block.name || (block.type === 'image' ? '图片' : '文件'), 120),
      ...(typeof attachment.attachmentId === 'string' ? { attachmentId: attachment.attachmentId.slice(0, 160) } : {}),
      ...(typeof attachment.bytes === 'number' ? { bytes: attachment.bytes } : {}),
      ...(typeof attachment.mediaType === 'string' ? { mediaType: attachment.mediaType.slice(0, 60) } : {}),
      ...(typeof attachment.width === 'number' ? { width: attachment.width } : {}),
      ...(typeof attachment.height === 'number' ? { height: attachment.height } : {}),
    }
    result.push(item)
  }
  return result.slice(0, 24)
}

export function workspaceOf(cwd) {
  if (!cwd || typeof cwd !== 'string') return '工作区'
  const parts = cwd.replace(/[\\/]+$/, '').split(/[\\/]/)
  return parts.at(-1) || cwd
}

export function publicSession(summary) {
  return {
    id: summary.sessionId,
    title: sessionTitle(summary),
    cwd: summary.cwd || '',
    workspace: workspaceOf(summary.cwd),
    running: Boolean(summary.running),
    blank: Boolean(summary.blank),
    available: Boolean(summary.agentAvailable),
    model: sessionModel(summary),
    updatedAt: Number(summary.updatedAt) || 0,
    parentSessionId: summary.parentSessionId || null,
  }
}

/** Accept either bare wire events or wrapped SessionHistoryRecord entries. */
export function unwrapEvent(record) {
  if (!record || typeof record !== 'object') return null
  if (record.type === 'event' && record.event && typeof record.event === 'object') return record.event
  if (typeof record.seq === 'number' && typeof record.type === 'string' && record.type !== 'assistant-stream') return record
  if (record.event && typeof record.event.type === 'string') return record.event
  return null
}

function blocksToText(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .filter((block) => block && block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('')
}

function toolHint(name, rawArguments) {
  let args = {}
  try {
    args = typeof rawArguments === 'string' ? JSON.parse(rawArguments) : (rawArguments || {})
  } catch {
    args = {}
  }
  if (!args || typeof args !== 'object') args = {}
  switch (name) {
    case 'read':
      return args.file_path ? `读取 ${clip(String(args.file_path).split(/[\\/]/).pop(), 48)}` : '读取文件'
    case 'write':
      return args.file_path ? `写入 ${clip(String(args.file_path).split(/[\\/]/).pop(), 48)}` : '写入文件'
    case 'edit':
      return args.file_path ? `编辑 ${clip(String(args.file_path).split(/[\\/]/).pop(), 48)}` : '编辑文件'
    case 'pwsh':
      return clip(args.description || args.command || '运行终端命令', 72)
    case 'grep':
      return `搜索 ${clip(args.pattern || '代码内容', 48)}`
    case 'glob':
      return `查找 ${clip(args.pattern || '文件', 48)}`
    case 'web_search':
      return `检索 ${clip(Array.isArray(args.queries) ? args.queries.join(' · ') : args.query || '网络资料', 64)}`
    case 'web_fetch':
    case 'read_page':
      return `阅读 ${clip(args.url || '网页', 64)}`
    case 'todo_write':
      return '整理任务清单'
    case 'skill':
      return `调用技能 ${clip(args.name || '', 36)}`.trim()
    default:
      return clip(name || '工具调用', 72)
  }
}

function safeToolName(name) {
  return String(name || 'tool').replace(/[^a-zA-Z0-9_.:-]/g, '').slice(0, 48) || 'tool'
}

export function createTranscript(meta = {}) {
  return {
    sessionId: meta.id || '',
    title: meta.title || '',
    cwd: meta.cwd || '',
    workspace: meta.workspace || workspaceOf(meta.cwd),
    model: meta.model || '',
    selection: meta.selection || null,
    messages: [],
    running: Boolean(meta.running),
    lastSeq: 0,
    live: null,
    hasMore: false,
  }
}

export function transcriptPublic(transcript) {
  return {
    sessionId: transcript.sessionId,
    title: transcript.title,
    cwd: transcript.cwd,
    workspace: transcript.workspace,
    model: transcript.model,
    selection: transcript.selection || null,
    messages: transcript.live ? [...transcript.messages, transcript.live] : transcript.messages,
    running: transcript.running,
    hasMore: transcript.hasMore,
  }
}

function pushMessage(transcript, message) {
  transcript.messages.push(message)
  // Tool activity is the noisiest part of a long agent turn. Give it its own
  // small window so hundreds of tool calls can never evict the actual dialog.
  const limit = message.role === 'tool' ? MAX_TOOLS : MAX_DIALOG
  const sameKind = (item) => (item.role === 'tool') === (message.role === 'tool')
  let count = transcript.messages.filter(sameKind).length
  const removed = []
  while (count > limit) {
    const index = transcript.messages.findIndex(sameKind)
    if (index < 0) break
    removed.push(...transcript.messages.splice(index, 1).map((item) => item.id))
    count -= 1
    transcript.hasMore = true
  }
  return removed
}

/** Apply one durable event. Returns the transcript (mutated) and display ops to broadcast. */
export function ingestEvent(transcript, rawEvent) {
  const event = unwrapEvent(rawEvent)
  if (!event) return []
  const seq = Number(event.seq ?? transcript.lastSeq + 1)
  if (seq <= transcript.lastSeq) return []
  transcript.lastSeq = seq
  const ops = []
  const data = event.data || {}
  const at = Number(event.time) || Date.now()
  if (event.type === 'request/context') {
    if (typeof data.model === 'string' && data.model.trim()) transcript.model = data.model.slice(0, 80)
    if (typeof data.provider === 'string' && typeof data.model === 'string') {
      transcript.selection = {
        provider: data.provider.slice(0, 160), model: data.model.slice(0, 240),
        ...(typeof data.reasoningEffort === 'string' ? { reasoningEffort: data.reasoningEffort.slice(0, 80) } : {}),
      }
    }
    return ops
  }
  switch (event.type) {
    case 'user/message': {
      if (data.source?.kind !== 'user') break
      const text = blocksToText(data.content).slice(0, MAX_TEXT)
      const attachments = attachmentMetadata(data.content)
      if (!text.trim() && attachments.length === 0) break
      const message = {
        id: `u-${seq}`,
        role: 'user',
        text,
        ...(attachments.length ? { attachments } : {}),
        at,
        seq,
        clientRequestId: data.source?.rpcId || null,
      }
      ops.push({ type: 'message', message })
      for (const id of pushMessage(transcript, message)) ops.push({ type: 'message.remove', id })
      if (!transcript.title) {
        transcript.title = clip(text || attachments[0]?.name || '带附件的消息', 36)
        ops.push({ type: 'title', title: transcript.title })
      }
      break
    }
    case 'assistant/message': {
      const text = blocksToText(data.message?.content).slice(0, MAX_TEXT)
      // A committed assistant turn supersedes any process-local live text.
      transcript.live = null
      ops.push({ type: 'stream.remove' })
      if (!text.trim()) break
      const message = { id: `a-${seq}`, role: 'assistant', text, at, seq }
      ops.push({ type: 'message', message })
      for (const id of pushMessage(transcript, message)) ops.push({ type: 'message.remove', id })
      break
    }
    case 'session/title': {
      if (typeof data.title === 'string' && data.title.trim()) {
        transcript.title = clip(data.title, 90)
        ops.push({ type: 'title', title: transcript.title })
      }
      break
    }
    case 'turn/start': {
      if (!transcript.running) {
        transcript.running = true
        ops.push({ type: 'running', running: true })
      }
      break
    }
    case 'turn/end': {
      transcript.running = false
      transcript.live = null
      ops.push({ type: 'stream.remove' })
      ops.push({ type: 'running', running: false })
      break
    }
    case 'tool/call': {
      const callId = String(data.callId || `seq-${seq}`)
      const message = {
        id: `t-${callId}`,
        role: 'tool',
        name: safeToolName(data.name),
        hint: toolHint(data.name, data.arguments),
        status: 'running',
        at,
        seq,
      }
      ops.push({ type: 'message', message })
      for (const id of pushMessage(transcript, message)) ops.push({ type: 'message.remove', id })
      break
    }
    case 'tool/result': {
      const callId = data.message?.toolCallId || data.message?.source?.callId || data.callId
      if (!callId) break
      const id = `t-${callId}`
      const existing = transcript.messages.find((m) => m.id === id)
      const resultText = blocksToText(data.message?.content) || ''
      const failed = data.meta?.isError === true
        || data.meta?.ok === false
        || data.meta?.error != null
        || /^\s*(Error:|\[exit code: [1-9])/.test(resultText)
      if (existing) {
        existing.status = failed ? 'error' : 'done'
        existing.finishedAt = at
        ops.push({ type: 'tool.update', id, status: existing.status, finishedAt: at })
      }
      break
    }
    default:
      break
  }
  return ops
}

/** Read a compact live stream baseline (text only; reasoning is ignored). */
export function liveTextFromBaseline(records) {
  if (!Array.isArray(records)) return ''
  let text = ''
  for (const record of records) {
    if (!record || typeof record !== 'object') continue
    if (record.type === 'text-chunks' && Array.isArray(record.texts)) text += record.texts.join('')
    else if (record.type === 'chunk' && record.chunk?.type === 'text-delta') text += record.chunk.text || ''
  }
  return text.slice(0, MAX_TEXT)
}

/** Apply a process-local assistant frame to the transcript. */
export function ingestStreamFrame(transcript, frame) {
  if (!frame || typeof frame !== 'object') return []
  const ops = []
  if (frame.type === 'start') {
    transcript.live = { id: 'live', role: 'assistant', text: '', at: Date.now(), streaming: true, thinking: true }
    ops.push({ type: 'stream.start', message: transcript.live })
    return ops
  }
  if (frame.type === 'end') {
    transcript.live = null
    ops.push({ type: 'stream.remove' })
    return ops
  }
  if (frame.type !== 'chunk' || !transcript.live) return []
  const chunk = frame.chunk
  if (!chunk || typeof chunk !== 'object') return []
  if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
    const wasThinking = transcript.live.thinking
    transcript.live.thinking = false
    transcript.live.text = (transcript.live.text + chunk.text).slice(0, MAX_TEXT)
    ops.push({ type: 'stream.delta', id: 'live', delta: chunk.text })
    if (wasThinking) ops.push({ type: 'stream.status', id: 'live', phase: 'writing' })
  } else if (chunk.type === 'reasoning-delta' && transcript.live.thinking === false) {
    // A new reasoning section before more text: show the generic thinking state only.
    transcript.live.thinking = true
    ops.push({ type: 'stream.status', id: 'live', phase: 'thinking' })
  } else if (chunk.type === 'tool-call-delta') {
    transcript.live.thinking = true
    ops.push({ type: 'stream.status', id: 'live', phase: 'acting' })
  }
  return ops
}

/** Read a follow opening snapshot / its cached live attempt. */
export function readSnapshot(transcript, frame) {
  // A follow snapshot is authoritative on its own. Newly-created Sessions are
  // not always present in the paginated overview yet, so never depend on a
  // preceding list() call for the metadata carried by the snapshot itself.
  const header = frame?.header && typeof frame.header === 'object' ? frame.header : null
  if (header && typeof header.cwd === 'string' && header.cwd && !transcript.cwd) {
    transcript.cwd = header.cwd
    transcript.workspace = workspaceOf(header.cwd)
  }
  const projectionSummary = { projections: frame?.projections }
  const projectedTitle = sessionTitle(projectionSummary)
  if (projectedTitle && !transcript.title) transcript.title = projectedTitle
  const projectedModel = sessionModel(projectionSummary)
  if (projectedModel && !transcript.model) transcript.model = projectedModel
  const projectedSelection = sessionSelection(projectionSummary)
  if (projectedSelection) transcript.selection = projectedSelection
  const records = Array.isArray(frame.records) ? frame.records : []
  for (const record of records) ingestEvent(transcript, record)
  transcript.hasMore = Boolean(frame.hasMore)
  const attempt = frame.assistantStream?.activeAttempt
  if (attempt) {
    const text = liveTextFromBaseline(attempt.stream)
    transcript.live = {
      id: 'live',
      role: 'assistant',
      text,
      at: Number(attempt.startedAt) || Date.now(),
      streaming: true,
      thinking: text.length === 0,
    }
    // An active process-local attempt is authoritative even before its next
    // durable turn event arrives (or when the opening window starts after it).
    transcript.running = true
  } else {
    transcript.live = null
  }
  // Snapshot records can be sparse. Callers that already hold a fresh summary
  // may pass its running bit; it must not mask a live attempt in this frame.
  if (typeof frame.__running === 'boolean') transcript.running = frame.__running || Boolean(attempt)
}
