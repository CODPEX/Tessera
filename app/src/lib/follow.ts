import type { ApprovalPrompt, ChatMessage, FollowEvent, MessageAttachment, SessionSelection, Transcript } from '../types'

function normalizeSelection(raw: unknown): SessionSelection | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  if (typeof value.provider !== 'string' || typeof value.model !== 'string') return null
  return {
    provider: value.provider,
    model: value.model,
    ...(typeof value.reasoningEffort === 'string' ? { reasoningEffort: value.reasoningEffort } : {}),
  }
}

function normalizeAttachment(raw: unknown): MessageAttachment | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  if ((value.type !== 'image' && value.type !== 'file') || typeof value.name !== 'string') return null
  return {
    type: value.type, name: value.name,
    ...(typeof value.mediaType === 'string' ? { mediaType: value.mediaType } : {}),
    ...(typeof value.bytes === 'number' ? { bytes: value.bytes } : {}),
    ...(typeof value.attachmentId === 'string' ? { attachmentId: value.attachmentId } : {}),
    ...(typeof value.width === 'number' ? { width: value.width } : {}),
    ...(typeof value.height === 'number' ? { height: value.height } : {}),
  }
}

function normalizeApproval(raw: unknown): ApprovalPrompt | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  if (typeof value.id !== 'string' || typeof value.toolName !== 'string') return null
  return {
    id: value.id,
    sessionId: typeof value.sessionId === 'string' ? value.sessionId : '',
    toolName: value.toolName,
    createdAt: typeof value.createdAt === 'number' ? value.createdAt : Date.now(),
    ...(typeof value.reason === 'string' ? { reason: value.reason } : {}),
    ...(typeof value.callId === 'string' ? { callId: value.callId } : {}),
    ...(value.displayReason && typeof value.displayReason === 'object'
      ? { displayReason: Object.fromEntries(Object.entries(value.displayReason).filter((entry): entry is [string, string] => typeof entry[1] === 'string')) }
      : {}),
  }
}

function normalizeMessage(raw: unknown): ChatMessage | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  if (typeof value.id !== 'string' || typeof value.role !== 'string') return null
  if (!['user', 'assistant', 'tool'].includes(value.role)) return null
  return {
    id: value.id,
    role: value.role as ChatMessage['role'],
    text: typeof value.text === 'string' ? value.text : undefined,
    at: typeof value.at === 'number' ? value.at : undefined,
    seq: typeof value.seq === 'number' ? value.seq : undefined,
    streaming: Boolean(value.streaming),
    thinking: Boolean(value.thinking),
    name: typeof value.name === 'string' ? value.name : undefined,
    hint: typeof value.hint === 'string' ? value.hint : undefined,
    status: value.status === 'running' || value.status === 'done' || value.status === 'error' ? value.status : undefined,
    finishedAt: typeof value.finishedAt === 'number' ? value.finishedAt : undefined,
    attachments: Array.isArray(value.attachments)
      ? value.attachments.map(normalizeAttachment).filter((item): item is MessageAttachment => Boolean(item))
      : undefined,
  }
}

function normalizeSnapshot(data: Record<string, unknown>, previous: Transcript): Transcript {
  const messages = Array.isArray(data.messages)
    ? data.messages.map(normalizeMessage).filter((item): item is ChatMessage => Boolean(item))
    : []
  return {
    sessionId: typeof data.sessionId === 'string' ? data.sessionId : previous.sessionId,
    title: typeof data.title === 'string' ? data.title : previous.title,
    cwd: typeof data.cwd === 'string' ? data.cwd : previous.cwd,
    workspace: typeof data.workspace === 'string' ? data.workspace : previous.workspace,
    model: typeof data.model === 'string' ? data.model : previous.model,
    selection: normalizeSelection(data.selection) || (Array.isArray(data.approvals) && data.selection === undefined ? previous.selection || null : null),
    messages,
    running: Boolean(data.running),
    hasMore: Boolean(data.hasMore),
    approvals: Array.isArray(data.approvals)
      ? data.approvals.map(normalizeApproval).filter((item): item is ApprovalPrompt => Boolean(item))
      : previous.approvals || [],
  }
}

/** Apply a Tessera follow-stream operation to the local transcript. */
export function reduceFollow(state: Transcript, event: FollowEvent): Transcript {
  const data = event.data
  switch (event.event) {
    case 'snapshot':
      return normalizeSnapshot(data, state)
    case 'message': {
      const message = normalizeMessage(data.message)
      if (!message) return state
      const index = state.messages.findIndex((item) => item.id === message.id)
      if (index >= 0) {
        const messages = state.messages.slice()
        messages[index] = { ...messages[index], ...message }
        return { ...state, messages }
      }
      return { ...state, messages: [...state.messages, message] }
    }
    case 'title':
      return typeof data.title === 'string' ? { ...state, title: data.title } : state
    case 'model.changed': {
      const selection = normalizeSelection(data.selection)
      return selection ? { ...state, selection, model: selection.model } : state
    }
    case 'approval.requested': {
      const approval = normalizeApproval(data)
      if (!approval) return state
      const approvals = (state.approvals || []).filter((item) => item.id !== approval.id)
      return { ...state, approvals: [...approvals, approval] }
    }
    case 'approval.resolved': {
      const id = typeof data.id === 'string' ? data.id : ''
      return id ? { ...state, approvals: (state.approvals || []).filter((item) => item.id !== id) } : state
    }
    case 'message.remove': {
      const id = typeof data.id === 'string' ? data.id : ''
      return id ? { ...state, messages: state.messages.filter((message) => message.id !== id) } : state
    }
    case 'running':
      return {
        ...state,
        running: Boolean(data.running),
        messages: data.running
          ? state.messages
          : state.messages
              .filter((message) => message.id !== 'live')
              .map((message) => (message.role === 'tool' && message.status === 'running' ? { ...message, status: 'done' as const } : message)),
      }
    case 'tool.update': {
      const id = typeof data.id === 'string' ? data.id : ''
      if (!id) return state
      const messages = state.messages.map((message) =>
        message.id === id
          ? {
              ...message,
              status: data.status === 'error' ? ('error' as const) : ('done' as const),
              finishedAt: typeof data.finishedAt === 'number' ? data.finishedAt : message.finishedAt,
            }
          : message,
      )
      return { ...state, messages }
    }
    case 'stream.start': {
      const source = data.message && typeof data.message === 'object' ? (data.message as Record<string, unknown>) : {}
      const started = normalizeMessage({ ...source, id: 'live', role: 'assistant' }) || { id: 'live', role: 'assistant' as const, text: '', at: Date.now(), streaming: true, thinking: true }
      started.streaming = true
      return { ...state, messages: [...state.messages.filter((message) => message.id !== 'live'), started] }
    }
    case 'stream.delta': {
      const delta = typeof data.delta === 'string' ? data.delta : ''
      const hasLive = state.messages.some((message) => message.id === 'live')
      if (!hasLive) {
        return {
          ...state,
          messages: [...state.messages, { id: 'live', role: 'assistant', text: delta, at: Date.now(), streaming: true, thinking: false }],
        }
      }
      return {
        ...state,
        messages: state.messages.map((message) =>
          message.id === 'live' ? { ...message, text: `${message.text || ''}${delta}`, streaming: true, thinking: false } : message,
        ),
      }
    }
    case 'stream.status': {
      const phase = data.phase === 'thinking' || data.phase === 'acting' || data.phase === 'writing' ? data.phase : 'thinking'
      return {
        ...state,
        messages: state.messages.map((message) =>
          message.id === 'live' ? { ...message, phase, thinking: phase === 'thinking' } : message,
        ),
      }
    }
    case 'stream.remove':
      return { ...state, messages: state.messages.filter((message) => message.id !== 'live') }
    default:
      return state
  }
}
