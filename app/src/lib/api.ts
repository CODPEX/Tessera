import { Channel, invoke } from '@tauri-apps/api/core'
import type {
  BridgeInfo,
  Connection,
  Device,
  FollowEvent,
  Overview,
  PairResponse,
  RemoteAccessConfig,
  RemoteAccessInput,
  RemoteAccessStatus,
  ModelCatalog,
  SessionSelection,
  SessionSearchHit,
  SessionSummary,
  Transcript,
} from '../types'
import { demoRequest, demoStartFollow, demoStopFollow, resetDemoTitle } from './demo'
import { normalizeBase } from './utils'
import { bi } from './i18n'

export const STORAGE_KEY = 'tessera.connection.v1'
export const CONNECTIONS_KEY = 'tessera.connections.v1'
export const THEME_KEY = 'tessera.theme.v1'

export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
export const isDemo = import.meta.env.VITE_DEMO === '1' && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('demo')

export class TesseraError extends Error {
  code: string
  status?: number
  retryAfter?: number

  constructor(code: string, message: string, status?: number, retryAfter?: number) {
    super(message)
    this.name = 'TesseraError'
    this.code = code
    this.status = status
    this.retryAfter = retryAfter
  }
}

const FRIENDLY_ERRORS: Record<string, string> = {
  BRIDGE_UNREACHABLE: '无法连接到这台电脑。请确认电脑端 DSH 与网络（或公网隧道）正在运行，并检查系统时间是否准确。',
  NETWORK_ERROR: '网络连接中断了，请稍后再试。',
  UNAUTHORIZED: '这台手机与电脑的连接已失效，请重新配对。',
  NOT_FOUND: '没有找到这个会话，它可能已经被移除。',
  INVALID_CODE: '配对码不正确，请核对电脑上的八位配对码。',
  TOO_MANY_ATTEMPTS: '尝试次数过多，请稍后再试。',
  CODE_ALREADY_USED: '这个配对码已经用过了，请在电脑上刷新配对页。',
  CODE_EXPIRED: '配对码已过期，请在电脑上刷新配对页。',
  EMPTY_PROMPT: '写点什么，再交给 DSH 吧。',
  PROMPT_TOO_LONG: '单条消息不能超过 32,000 个字符。',
  INVALID_TITLE: '标题应为 1–90 个字符。',
  INVALID_URL: '桥接地址需要以 http:// 或 https:// 开头。',
  REMOTE_NOT_MANAGED: '当前入口由外部服务管理，请在你的 FRP、花生壳或反向代理中检查隧道。',
  MODELS_UNAVAILABLE: '电脑端暂未提供模型目录，请确认 DSH 已启用模型设置。',
  INVALID_MODEL: '这个模型当前不可用，请重新选择。',
  TOO_MANY_ATTACHMENTS: '单条消息最多添加 20 个附件。',
  INVALID_ATTACHMENT: '附件凭证已失效，请重新选择文件。',
  UPLOADS_UNAVAILABLE: '电脑端暂未提供附件服务。',
  UPLOAD_TOO_LARGE: '文件太大，请选择更小的文件。',
  UNSUPPORTED_IMAGE: '仅支持 PNG、JPG、WebP 或 GIF 图片。',
  SPEECH_UNAVAILABLE: '电脑端未启用 DSH 语音识别服务。',
  SPEECH_INVALID_AUDIO: '录音为空或过长，请缩短后重试。',
  'speech/invalid-audio': '录音格式无效或过长，请重新录制。',
  'speech/transcription-failed': '语音识别没有成功，请重试或改用键盘输入。',
  APPROVAL_CLOSED: '这次审批已经结束，无需重复操作。',
  INVALID_DECISION: '审批决定无效。',
}
const FRIENDLY_ERRORS_EN: Record<string, string> = {
  BRIDGE_UNREACHABLE: 'Could not reach this computer. Make sure DSH, the network or tunnel, and the system clock are healthy.',
  NETWORK_ERROR: 'The network connection was interrupted. Try again shortly.',
  UNAUTHORIZED: 'This phone’s connection expired. Pair again.',
  NOT_FOUND: 'That chat was not found and may have been removed.',
  INVALID_CODE: 'The pairing code is incorrect. Check the eight-character code on your computer.',
  TOO_MANY_ATTEMPTS: 'Too many attempts. Try again shortly.',
  CODE_ALREADY_USED: 'This pairing code was already used. Refresh pairing on your computer.',
  CODE_EXPIRED: 'The pairing code expired. Refresh pairing on your computer.',
  EMPTY_PROMPT: 'Write something before sending it to DSH.',
  PROMPT_TOO_LONG: 'A message cannot exceed 32,000 characters.',
  INVALID_TITLE: 'The title must contain 1–90 characters.',
  INVALID_URL: 'The bridge address must begin with http:// or https://.',
  REMOTE_NOT_MANAGED: 'This entry is managed outside Tessera. Check your FRP, proxy, or tunnel service.',
  MODELS_UNAVAILABLE: 'The desktop did not provide a model catalog. Make sure model settings are enabled in DSH.',
  INVALID_MODEL: 'This model is unavailable. Choose another.',
  TOO_MANY_ATTACHMENTS: 'A message can include up to 20 attachments.',
  INVALID_ATTACHMENT: 'Attachment credentials expired. Choose the file again.',
  UPLOADS_UNAVAILABLE: 'The desktop did not provide an upload service.',
  UPLOAD_TOO_LARGE: 'That file is too large. Choose a smaller one.',
  UNSUPPORTED_IMAGE: 'Only PNG, JPG, WebP, or GIF images are supported.',
  SPEECH_UNAVAILABLE: 'DSH speech recognition is not enabled on the desktop.',
  SPEECH_INVALID_AUDIO: 'The recording is empty or too long. Shorten it and try again.',
  'speech/invalid-audio': 'The audio format is invalid or too long. Record again.',
  'speech/transcription-failed': 'Speech recognition failed. Try again or use the keyboard.',
  APPROVAL_CLOSED: 'This approval has already ended.',
  INVALID_DECISION: 'The approval decision is invalid.',
}

function friendlyError(code: string) {
  return bi(FRIENDLY_ERRORS[code] || '', FRIENDLY_ERRORS_EN[code] || FRIENDLY_ERRORS[code] || '')
}

export function toTesseraError(raw: unknown): TesseraError {
  if (raw instanceof TesseraError) return raw
  let value: Record<string, unknown> | null = null
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') value = parsed as Record<string, unknown>
    } catch {
      value = { message: raw }
    }
  } else if (raw && typeof raw === 'object') {
    value = raw as Record<string, unknown>
  }
  const code = String(value?.code || value?.error || 'UNKNOWN')
  const message = friendlyError(code)
    || (typeof value?.message === 'string' && value.message ? value.message : '')
    || bi('遇到了一点问题，请稍后再试。', 'Something went wrong. Try again shortly.')
  const status = typeof value?.status === 'number' ? value.status : undefined
  const retryAfter = typeof value?.retryAfter === 'number' ? value.retryAfter : undefined
  return new TesseraError(code, code === 'BRIDGE_UNREACHABLE' ? friendlyError(code) : message, status, retryAfter)
}

function normalizeStoredConnection(raw: unknown): Connection | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  if (typeof value.base !== 'string' || typeof value.token !== 'string' || value.token.length <= 8) return null
  const base = normalizeBase(value.base)
  if (!/^https?:\/\//i.test(base)) return null
  const text = (field: unknown, max: number) => typeof field === 'string' && field.trim() ? field.trim().slice(0, max) : undefined
  const addedAt = typeof value.addedAt === 'number' && Number.isFinite(value.addedAt) && value.addedAt > 0 ? value.addedAt : undefined
  return {
    base,
    token: value.token,
    ...(text(value.deviceName, 80) ? { deviceName: text(value.deviceName, 80) } : {}),
    ...(text(value.deviceId, 160) ? { deviceId: text(value.deviceId, 160) } : {}),
    ...(text(value.hostName, 80) ? { hostName: text(value.hostName, 80) } : {}),
    ...(text(value.platform, 40) ? { platform: text(value.platform, 40) } : {}),
    ...(addedAt ? { addedAt } : {}),
  }
}

function demoConnection(): Connection {
  return {
    base: 'http://192.168.1.42:8787/tessera',
    token: 'demo-token',
    deviceName: 'Xiaomi 15 Pro',
    deviceId: 'demo-phone',
    hostName: 'Nebula Studio',
    platform: 'Windows',
  }
}

export function loadConnection(): Connection | null {
  if (isDemo) return new URLSearchParams(window.location.search).get('screen') === 'pair' ? null : demoConnection()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return normalizeStoredConnection(JSON.parse(raw))
    // An interrupted upgrade may have written the list before the active
    // pointer. Recover its first usable entry instead of showing onboarding.
    return listSavedConnections()[0] ?? null
  } catch {
    /* corrupted private storage is treated as disconnected */
  }
  return null
}

function readStoredConnections(): Connection[] {
  try {
    const raw = localStorage.getItem(CONNECTIONS_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const seen = new Set<string>()
    return parsed.map(normalizeStoredConnection).filter((item): item is Connection => {
      if (!item) return false
      const key = `${item.deviceId || item.token}\n${item.base}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  } catch {
    return []
  }
}

function writeStoredConnections(items: Connection[]) {
  if (items.length) localStorage.setItem(CONNECTIONS_KEY, JSON.stringify(items))
  else localStorage.removeItem(CONNECTIONS_KEY)
}

function writeActiveConnection(connection: Connection | null) {
  if (connection) localStorage.setItem(STORAGE_KEY, JSON.stringify(connection))
  else localStorage.removeItem(STORAGE_KEY)
}

/** Same phone registration — survives a changed LAN / public base address. */
export function sameConnection(a: Connection, b: Connection): boolean {
  if (a.token === b.token) return true
  if (a.deviceId && b.deviceId) {
    return a.deviceId === b.deviceId && normalizeBase(a.base) === normalizeBase(b.base)
  }
  return normalizeBase(a.base) === normalizeBase(b.base)
}

/** Stable, token-free key suitable for React lists and DOM attributes. */
export function connectionKey(connection: Connection): string {
  const base = normalizeBase(connection.base)
  if (connection.deviceId) return `${base}::${connection.deviceId}`
  let hash = 2166136261
  for (const char of connection.token) {
    hash ^= char.charCodeAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return `${base.replace(/[^a-z0-9]/gi, '-')}-${(hash >>> 0).toString(36)}`
}

export function listSavedConnections(): Connection[] {
  if (isDemo) {
    const active = loadConnection()
    return active ? [
      active,
      {
        base: 'https://studio-halcyon.example/tessera',
        token: 'demo-token-halcyon',
        deviceName: 'Xiaomi 15 Pro',
        deviceId: 'demo-phone-halcyon',
        hostName: 'Halcyon Atelier',
        platform: 'macOS 15',
      },
      {
        base: 'http://10.0.0.18:8787/tessera',
        token: 'demo-token-northstar',
        deviceName: 'Xiaomi 15 Pro',
        deviceId: 'demo-phone-northstar',
        hostName: 'Northstar Lab',
        platform: 'Ubuntu 24.04',
      },
    ] : []
  }
  try {
    const items = readStoredConnections()
    const active = (() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY)
        return raw ? normalizeStoredConnection(JSON.parse(raw)) : null
      } catch {
        return null
      }
    })()
    if (active) {
      const index = items.findIndex((item) => sameConnection(item, active))
      if (index >= 0) items[index] = { ...items[index], ...active, addedAt: items[index].addedAt || active.addedAt }
      else items.unshift(active)
    }
    return items
  } catch {
    return []
  }
}

export function saveConnection(connection: Connection): Connection {
  const normalized = normalizeStoredConnection({ ...connection, addedAt: connection.addedAt || Date.now() })
  if (!normalized) throw new Error('连接信息无效，请重新配对。')
  if (isDemo) return normalized
  const items = listSavedConnections()
  const index = items.findIndex((item) => sameConnection(item, normalized))
  let stored: Connection
  if (index >= 0) {
    const previous = items[index]
    // Refresh credentials and the current transport, while preserving cache
    // fields if a legacy entry did not send them again.
    stored = {
      ...previous,
      ...normalized,
      addedAt: previous.addedAt || normalized.addedAt,
    }
    items[index] = stored
  } else {
    stored = normalized
    items.unshift(stored)
  }
  writeStoredConnections(items)
  writeActiveConnection(stored)
  return stored
}

/** Make an already-saved desktop active without dropping any other records. */
export function activateConnection(connection: Connection): Connection {
  if (isDemo) return connection
  const items = listSavedConnections()
  const index = items.findIndex((item) => sameConnection(item, connection))
  const active = index >= 0 ? { ...items[index], ...connection } : connection
  if (index < 0) items.unshift(active)
  else items[index] = active
  writeStoredConnections(items)
  writeActiveConnection(active)
  return active
}

/** Remove only this registration; return the next saved desktop, if any. */
export function removeSavedConnection(connection: Connection): Connection | null {
  if (isDemo) return null
  const remaining = listSavedConnections().filter((item) => !sameConnection(item, connection))
  writeStoredConnections(remaining)
  const next = remaining[0] ?? null
  writeActiveConnection(next)
  return next
}

/** Cache desktop identity learned during an authorised API call. */
export function rememberConnectionMetadata(connection: Connection, patch: Pick<Connection, 'hostName' | 'platform' | 'deviceId'>): Connection {
  const cleaned = normalizeStoredConnection({ ...connection, ...patch }) || connection
  if (isDemo) return cleaned
  try {
    const items = listSavedConnections()
    const index = items.findIndex((item) => item.token === connection.token || (item.deviceId && item.deviceId === cleaned.deviceId))
    if (index >= 0) {
      const previous = items[index]
      if (previous.hostName === cleaned.hostName && previous.platform === cleaned.platform && previous.deviceId === cleaned.deviceId && previous.addedAt) return previous
      items[index] = { ...previous, ...cleaned, addedAt: previous.addedAt || cleaned.addedAt }
      writeStoredConnections(items)
    }
    const rawActive = localStorage.getItem(STORAGE_KEY)
    const active = rawActive ? normalizeStoredConnection(JSON.parse(rawActive)) : null
    if (active && (active.token === cleaned.token || active.base === cleaned.base)) {
      const merged = { ...active, ...cleaned, addedAt: active.addedAt || cleaned.addedAt }
      writeActiveConnection(merged)
      return merged
    }
  } catch {
    /* Metadata is only a display cache; active credentials stay untouched. */
  }
  return cleaned
}

export function clearConnection() {
  if (isDemo) return
  localStorage.removeItem(STORAGE_KEY)
}

async function browserRequest<T>(method: string, url: string, token?: string, body?: unknown): Promise<T> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 28_000)
  try {
    let response: Response
    try {
      response = await fetch(url, {
        method,
        cache: 'no-store',
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      })
    } catch (error) {
      if (controller.signal.aborted) throw new TesseraError('NETWORK_ERROR', bi('电脑响应得有点慢，请稍后再试。', 'The desktop is responding slowly. Try again shortly.'))
      throw new TesseraError('BRIDGE_UNREACHABLE', friendlyError('BRIDGE_UNREACHABLE'))
    }
    let data: unknown = null
    try {
      data = await response.json()
    } catch {
      /* an empty or non-JSON response is handled below */
    }
    if (!response.ok) {
      const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
      const code = String(record.error || record.code || 'HTTP_ERROR')
      const message = friendlyError(code) || String(record.message || bi(`电脑返回了 ${response.status}`, `The desktop returned ${response.status}`))
      throw new TesseraError(code, message, response.status, typeof record.retryAfter === 'number' ? record.retryAfter : undefined)
    }
    return data as T
  } finally {
    clearTimeout(timeout)
  }
}

export async function request<T>(
  base: string,
  path: string,
  token?: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const method = options.method || 'GET'
  if (isDemo) return demoRequest<T>(path, method, options.body, base)
  if (isTauri) {
    try {
      return await invoke<T>('bridge_request', {
        method,
        url: `${normalizeBase(base)}${path}`,
        token: token ?? null,
        body: options.body ?? null,
      })
    } catch (error) {
      throw toTesseraError(error)
    }
  }
  return browserRequest<T>(method, `${normalizeBase(base)}${path}`, token, options.body)
}

export async function checkHealth(base: string): Promise<{ ok: true; service: string; version: string }> {
  const value = await request<{ ok?: boolean; service?: string; version?: string }>(normalizeBase(base), '/api/health')
  if (!value?.ok || value.service !== 'tessera-bridge') {
    throw new TesseraError('NOT_TESSERA', '这个地址可以访问，但它不是 Tessera 桥接服务。请检查地址与端口。')
  }
  return value as { ok: true; service: string; version: string }
}

export async function pairDevice(base: string, code: string, deviceName: string, platform: string): Promise<PairResponse> {
  let installationId = ''
  try {
    installationId = localStorage.getItem('tessera.install.v1') || ''
    if (!installationId) {
      installationId = crypto.randomUUID()
      localStorage.setItem('tessera.install.v1', installationId)
    }
  } catch {
    installationId = ''
  }
  return request<PairResponse>(base, '/api/pair', undefined, {
    method: 'POST',
    body: { code, deviceName, platform, ...(installationId ? { installationId } : {}) },
  })
}

export async function getBridgeInfo(conn: Connection): Promise<BridgeInfo> {
  return request<BridgeInfo>(conn.base, '/api/info', conn.token)
}

export async function getOverview(conn: Connection): Promise<Overview> {
  return request<Overview>(conn.base, '/api/overview', conn.token)
}

export async function searchSessions(conn: Connection, query: string): Promise<{ items: SessionSearchHit[]; hasMore: boolean }> {
  const result = await request<{ ok: true; items?: SessionSearchHit[]; hasMore?: boolean }>(
    conn.base,
    `/api/sessions/search?query=${encodeURIComponent(query)}`,
    conn.token,
  )
  return { items: Array.isArray(result.items) ? result.items : [], hasMore: Boolean(result.hasMore) }
}

export async function restartRemote(conn: Connection): Promise<RemoteAccessStatus> {
  const result = await request<{ ok: true; remote: RemoteAccessStatus }>(conn.base, '/api/remote/restart', conn.token, { method: 'POST' })
  return result.remote
}

export async function getRemoteConfig(conn: Connection): Promise<{ config: RemoteAccessConfig; remote: RemoteAccessStatus }> {
  const result = await request<{ ok: true; config: RemoteAccessConfig; remote: RemoteAccessStatus }>(
    conn.base,
    '/api/remote/config',
    conn.token,
  )
  return { config: result.config, remote: result.remote }
}

export async function saveRemoteConfig(conn: Connection, input: RemoteAccessInput): Promise<{ config: RemoteAccessConfig; remote: RemoteAccessStatus }> {
  const result = await request<{ ok: true; config: RemoteAccessConfig; remote: RemoteAccessStatus }>(
    conn.base,
    '/api/remote/config',
    conn.token,
    { method: 'POST', body: input },
  )
  return { config: result.config, remote: result.remote }
}

export async function getTranscript(conn: Connection, sessionId: string): Promise<Transcript> {
  const result = await request<{ ok: true; session: Transcript }>(conn.base, `/api/sessions/${encodeURIComponent(sessionId)}`, conn.token)
  return result.session
}

export async function createSession(conn: Connection, options: { workspaceId?: string; cwd?: string; title?: string } = {}): Promise<{ session: SessionSummary; id: string }> {
  const result = await request<{ ok: true; session: Partial<SessionSummary> & { id?: string; sessionId?: string } }>(
    conn.base,
    '/api/sessions',
    conn.token,
    { method: 'POST', body: options },
  )
  const partial = result.session || {}
  const id = partial.id || partial.sessionId || ''
  if (!id) throw new TesseraError('CREATE_FAILED', '电脑没有返回新会话。')
  const session: SessionSummary = {
    id,
    title: partial.title || '新的对话',
    cwd: partial.cwd || options.cwd || '',
    workspace: partial.workspace || '工作区',
    workspaceId: partial.workspaceId ?? options.workspaceId ?? null,
    running: false,
    blank: true,
    available: true,
    model: partial.model || '',
    updatedAt: Date.now(),
    parentSessionId: null,
  }
  return { session, id }
}

export async function sendPrompt(conn: Connection, sessionId: string, text: string, mode: 'queue' | 'steer' = 'queue', attachments: Array<{ receiptId: string }> = []) {
  const requestId = crypto.randomUUID()
  return request<{ ok: true; accepted: boolean; requestId: string }>(
    conn.base,
    `/api/sessions/${encodeURIComponent(sessionId)}/prompt`,
    conn.token,
    {
      method: 'POST',
      body: {
        text,
        attachments,
        mode,
        requestId,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Shanghai',
      },
    },
  )
}

const DEMO_MODELS: ModelCatalog = {
  default: { provider: 'deepseek', model: 'deepseek-v4', reasoningEffort: 'high' },
  groups: [
    { id: 'deepseek', name: 'DeepSeek', models: [
      { id: 'deepseek-v4', name: 'DeepSeek V4', description: '日常编码、写作与长上下文任务', reasoning: { defaultEffort: 'high', efforts: [
        { id: 'low', name: '轻量', description: '更快响应，适合简单问答' },
        { id: 'medium', name: '均衡', description: '速度与思考深度兼顾' },
        { id: 'high', name: '深度', description: '更充分的推理，适合复杂工程任务' },
      ] } },
      { id: 'deepseek-reasoner', name: 'DeepSeek Reasoner', description: '面向多步骤推理与复杂问题', reasoning: { defaultEffort: 'high', efforts: [
        { id: 'medium', name: '均衡' }, { id: 'high', name: '深度' },
      ] } },
      { id: 'deepseek-chat', name: 'DeepSeek Chat', description: '轻快对话与灵感共创' },
    ] },
    { id: 'studio', name: 'Studio Models', models: [
      { id: 'studio-coder', name: 'Studio Coder', badge: 'LOCAL', description: '局域网内的代码专精模型', reasoning: { defaultEffort: 'medium', efforts: [
        { id: 'low', name: '轻量' }, { id: 'medium', name: '均衡' },
      ] } },
    ] },
  ],
}

export async function getModels(conn: Connection): Promise<ModelCatalog> {
  if (isDemo) return DEMO_MODELS
  const result = await request<{ ok: true; catalog: ModelCatalog }>(conn.base, '/api/models', conn.token)
  return result.catalog
}

export async function selectSessionModel(conn: Connection, sessionId: string, selection: SessionSelection): Promise<SessionSelection> {
  if (isDemo) return selection
  const result = await request<{ ok: true; selection: SessionSelection }>(conn.base, `/api/sessions/${encodeURIComponent(sessionId)}/model`, conn.token, {
    method: 'POST', body: selection,
  })
  return result.selection
}

export async function respondApproval(conn: Connection, id: string, decision: 'allowed-once' | 'rejected') {
  if (isDemo) return { ok: true as const, decision }
  return request<{ ok: true; decision: 'allowed-once' | 'rejected' }>(conn.base, `/api/approvals/${encodeURIComponent(id)}/respond`, conn.token, {
    method: 'POST', body: { decision },
  })
}

export interface SpeechCatalog {
  providers: Array<{ id: string; name: string; location: 'host-local' | 'cloud'; languages: string[]; preparation?: { phase?: string; reason?: string } }>
  selection?: { mode: 'auto' | 'explicit'; providerId: string; language: string }
  maxAudioBytes?: number
  maxDurationSeconds?: number
}

export async function getSpeechCatalog(conn: Connection): Promise<SpeechCatalog | null> {
  if (isDemo) return { providers: [{ id: 'demo-local', name: '本地实验语音', location: 'host-local', languages: ['auto', 'zh', 'en'] }], maxAudioBytes: 4 * 1024 * 1024, maxDurationSeconds: 120 }
  const result = await request<{ ok: true; speech: SpeechCatalog | null }>(conn.base, '/api/speech/catalog', conn.token)
  return result.speech
}

export async function transcribeRecording(conn: Connection, audioBase64: string, language?: string) {
  if (isDemo) {
    await new Promise((resolve) => window.setTimeout(resolve, 900))
    if (audioBase64.length < 200) throw new TesseraError('SPEECH_EMPTY', '没有听清，再说一次试试。')
    return { text: '帮我检查这个项目的登录流程，并补上遗漏的边界测试。', audioSeconds: 4.2, inferenceSeconds: 0.8 }
  }
  return request<{ ok: true; text: string; audioSeconds: number; inferenceSeconds: number }>(conn.base, '/api/speech/transcribe', conn.token, {
    method: 'POST', body: { audioBase64, ...(language ? { language } : {}) },
  })
}

function readDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new TesseraError('UPLOAD_READ_FAILED', '无法读取这个文件，请重新选择。'))
    reader.onload = () => resolve(String(reader.result || ''))
    reader.readAsDataURL(blob)
  })
}

let demoUploadCounter = 0

/** Streams one attachment in bounded JSON chunks; memory stays bounded by the chunk size. */
export async function uploadAttachment(
  conn: Connection,
  sessionId: string,
  file: Blob,
  options: { name: string; kind: 'image' | 'file'; mediaType?: string; signal?: AbortSignal; onProgress?: (fraction: number) => void },
): Promise<{ receiptId: string; kind: 'image' | 'file'; name: string; bytes: number }> {
  if (isDemo) {
    for (let step = 1; step <= 5; step += 1) {
      if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
      await new Promise((resolve) => window.setTimeout(resolve, 110))
      options.onProgress?.(step / 5)
    }
    return { receiptId: `demo-receipt-${Date.now()}-${++demoUploadCounter}`, kind: options.kind, name: options.name, bytes: file.size }
  }
  if (file.size <= 0) throw new TesseraError('INVALID_UPLOAD', '这个文件是空的，请重新选择。')
  const started = await request<{ ok: true; id: string; chunkSize: number }>(conn.base, `/api/sessions/${encodeURIComponent(sessionId)}/uploads`, conn.token, {
    method: 'POST', body: { name: options.name, kind: options.kind, mediaType: options.mediaType, size: file.size },
  })
  try {
    let offset = 0
    let index = 0
    while (offset < file.size) {
      if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
      const end = Math.min(file.size, offset + started.chunkSize)
      const url = await readDataUrl(file.slice(offset, end))
      const data = url.slice(url.indexOf(',') + 1)
      await request(conn.base, `/api/uploads/${encodeURIComponent(started.id)}`, conn.token, { method: 'PUT', body: { index, data } })
      offset = end
      index += 1
      options.onProgress?.(offset / file.size)
    }
    if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const result = await request<{ ok: true; upload: { receiptId: string; kind: 'image' | 'file'; name: string; bytes: number } }>(
      conn.base, `/api/uploads/${encodeURIComponent(started.id)}/complete`, conn.token, { method: 'POST', body: {} },
    )
    return result.upload
  } catch (error) {
    void request(conn.base, `/api/uploads/${encodeURIComponent(started.id)}`, conn.token, { method: 'DELETE', body: {} }).catch(() => undefined)
    throw error
  }
}

export async function cancelTurn(conn: Connection, sessionId: string) {
  return request<{ ok: true; cancelled: boolean }>(conn.base, `/api/sessions/${encodeURIComponent(sessionId)}/cancel`, conn.token, {
    method: 'POST',
    body: {},
  })
}

export async function renameSession(conn: Connection, sessionId: string, title: string) {
  if (isDemo) resetDemoTitle(sessionId, title)
  return request<{ ok: true; title: string }>(conn.base, `/api/sessions/${encodeURIComponent(sessionId)}`, conn.token, {
    method: 'PATCH',
    body: { title },
  })
}

export async function forkSession(conn: Connection, sessionId: string, atSeq?: number) {
  const result = await request<{ ok: true; sessionId: string }>(
    conn.base,
    `/api/sessions/${encodeURIComponent(sessionId)}/fork`,
    conn.token,
    { method: 'POST', body: atSeq === undefined ? {} : { atSeq } },
  )
  if (!result.sessionId) throw new TesseraError('FORK_FAILED', '电脑没有返回新的分支会话。')
  return result.sessionId
}

export async function listDevices(conn: Connection): Promise<{ devices: Device[]; currentDeviceId: string }> {
  const result = await request<{ ok: true; devices: Device[]; currentDeviceId?: string }>(conn.base, '/api/devices', conn.token)
  return { devices: result.devices || [], currentDeviceId: result.currentDeviceId || '' }
}

export async function revokeDevice(conn: Connection, deviceId: string): Promise<{ revokedCurrent: boolean }> {
  const result = await request<{ ok: true; revokedCurrent?: boolean }>(conn.base, `/api/devices/${encodeURIComponent(deviceId)}`, conn.token, { method: 'DELETE' })
  return { revokedCurrent: Boolean(result.revokedCurrent) }
}

function followUrl(conn: Connection, sessionId: string, activate: boolean) {
  return `${normalizeBase(conn.base)}/api/sessions/${encodeURIComponent(sessionId)}/follow?activate=${activate ? '1' : '0'}`
}

const browserStreams = new Map<string, AbortController>()
let browserStreamCounter = 0

async function browserStartFollow(conn: Connection, sessionId: string, activate: boolean, onEvent: (event: FollowEvent) => void): Promise<string> {
  const id = `sse-${++browserStreamCounter}`
  const controller = new AbortController()
  browserStreams.set(id, controller)
  try {
    const response = await fetch(followUrl(conn, sessionId, activate), {
      headers: { Accept: 'text/event-stream', Authorization: `Bearer ${conn.token}` },
      cache: 'no-store',
      signal: controller.signal,
    })
    if (!response.ok || !response.body) {
      let detail: Record<string, unknown> = {}
      try {
        detail = await response.json()
      } catch {
        /* ignore */
      }
      onEvent({ event: 'failed', data: { code: detail.error || 'STREAM_FAILED', message: detail.message || '实时连接建立失败。' } })
      browserStreams.delete(id)
      return id
    }
    void (async () => {
      const reader = response.body!.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      try {
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
          let boundary = buffer.indexOf('\n\n')
          while (boundary >= 0) {
            dispatchSseBlock(buffer.slice(0, boundary), onEvent)
            buffer = buffer.slice(boundary + 2)
            boundary = buffer.indexOf('\n\n')
          }
        }
        if (buffer.trim()) dispatchSseBlock(buffer, onEvent)
      } catch (error) {
        if (!controller.signal.aborted) {
          onEvent({ event: 'failed', data: { code: 'NETWORK_ERROR', message: FRIENDLY_ERRORS.NETWORK_ERROR } })
        }
      } finally {
        browserStreams.delete(id)
      }
    })()
  } catch {
    browserStreams.delete(id)
    if (!controller.signal.aborted) {
      onEvent({ event: 'failed', data: { code: 'BRIDGE_UNREACHABLE', message: FRIENDLY_ERRORS.BRIDGE_UNREACHABLE } })
    }
  }
  return id
}

export function dispatchSseBlock(block: string, onEvent: (event: FollowEvent) => void) {
  let eventName = 'message'
  const dataLines: string[] = []
  for (const line of block.split('\n')) {
    if (line.startsWith(':')) continue
    if (line.startsWith('event:')) eventName = line.slice(6).trim()
    else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart())
  }
  if (!dataLines.length) return
  try {
    const data = JSON.parse(dataLines.join('\n')) as Record<string, unknown>
    onEvent({ event: eventName, data })
  } catch {
    /* ignore malformed keep-alive frames */
  }
}

export async function startFollow(
  conn: Connection,
  sessionId: string,
  activate: boolean,
  onEvent: (event: FollowEvent) => void,
): Promise<string> {
  if (isDemo) return demoStartFollow(sessionId, onEvent)
  if (isTauri) {
    const channel = new Channel<FollowEvent>()
    channel.onmessage = onEvent
    try {
      return await invoke<string>('start_follow', {
        base: normalizeBase(conn.base),
        token: conn.token,
        sessionId,
        activate,
        onEvent: channel,
      })
    } catch (error) {
      throw toTesseraError(error)
    }
  }
  return browserStartFollow(conn, sessionId, activate, onEvent)
}

export async function stopFollow(streamId: string) {
  if (!streamId) return
  if (isDemo) {
    demoStopFollow(streamId)
    return
  }
  if (isTauri) {
    try {
      await invoke('stop_follow', { streamId })
    } catch {
      /* stream already closed */
    }
    return
  }
  browserStreams.get(streamId)?.abort()
  browserStreams.delete(streamId)
}
