export type ThemePreference = 'system' | 'light' | 'dark'

export interface Connection {
  base: string
  token: string
  deviceName?: string
  /** Stable identity of this phone's registration on the desktop bridge. */
  deviceId?: string
  /** Desktop display name, cached for instant rendering in the device switcher. */
  hostName?: string
  /** Desktop platform reported by the bridge. */
  platform?: string
  /** First time this desktop was saved on this phone. */
  addedAt?: number
}

export interface HostAddress {
  name: string
  address: string
}

export interface RemoteAccessStatus {
  mode: 'off' | 'external' | 'cloudflare-quick' | 'cloudflare-token'
  label: string
  state: 'off' | 'starting' | 'online' | 'error'
  active: boolean
  publicUrl: string | null
  managed: boolean
  onlineSince: number | null
  error: string | null
  /** Managed tunnel recovery state, safe to display on the phone. */
  retrying?: boolean
  retryAttempt?: number
  retryLimit?: number
  nextRetryAt?: number | null
}

export interface RemoteAccessConfig {
  mode: 'off' | 'cloudflare-quick' | 'cloudflare-token' | 'external'
  publicUrl: string
  protocol: 'auto' | 'http2' | 'quic'
  hasToken: boolean
  managed: boolean
}

export interface RemoteAccessInput {
  mode: RemoteAccessConfig['mode']
  publicUrl?: string
  token?: string
  protocol?: RemoteAccessConfig['protocol']
}

export interface HostInfo {
  name: string
  platform: string
  port: number
  bridgeVersion: string
  addresses?: HostAddress[]
  remote?: RemoteAccessStatus
}

export interface Device {
  id: string
  name: string
  platform?: string
  createdAt?: number
  lastSeenAt?: number
  current?: boolean
}

export interface SessionSummary {
  id: string
  title: string
  cwd: string
  workspace: string
  workspaceId?: string | null
  running: boolean
  blank: boolean
  available: boolean
  model: string
  updatedAt: number
  parentSessionId: string | null
}

export interface SessionSearchHit {
  sessionId: string
  snippet: string
}

export type MessageRole = 'user' | 'assistant' | 'tool'

export interface MessageAttachment {
  type: 'image' | 'file'
  name: string
  mediaType?: string
  bytes?: number
  attachmentId?: string
  width?: number
  height?: number
}

export interface ChatMessage {
  id: string
  role: MessageRole
  text?: string
  at?: number
  seq?: number
  streaming?: boolean
  thinking?: boolean
  phase?: 'thinking' | 'writing' | 'acting'
  name?: string
  hint?: string
  status?: 'running' | 'done' | 'error'
  finishedAt?: number
  attachments?: MessageAttachment[]
}

export interface SessionSelection {
  provider: string
  model: string
  reasoningEffort?: string
}

export interface ReasoningEffort { id: string; name: string; description?: string }
export interface CatalogModel { id: string; name: string; description?: string; badge?: string; reasoning?: { efforts: ReasoningEffort[]; defaultEffort?: string } }
export interface ModelGroup { id: string; name: string; models: CatalogModel[] }
export interface ModelCatalog { default: SessionSelection | null; groups: ModelGroup[] }

export interface ApprovalPrompt {
  id: string
  sessionId: string
  toolName: string
  reason?: string
  callId?: string
  displayReason?: Record<string, string>
  createdAt: number
}

export interface Transcript {
  sessionId: string
  title: string
  cwd: string
  workspace: string
  model: string
  selection?: SessionSelection | null
  messages: ChatMessage[]
  running: boolean
  hasMore: boolean
  approvals?: ApprovalPrompt[]
}

export interface BridgeInfo {
  ok: true
  host: HostInfo
  device: Device
  capabilities: Record<string, boolean>
}

export interface Overview {
  ok: true
  sessions: SessionSummary[]
  workspaces?: Workspace[]
  activeCount: number
  totalCount: number
  host: HostInfo
}

/** A durable workspace record from DSH's workspace registry. */
export interface Workspace {
  id: string
  title: string
  path: string
  available: boolean
  createdAt: string
  updatedAt: string
  sessionCount: number
}

export interface PairResponse {
  ok: true
  token: string
  device: Device
  host: HostInfo
}

export interface FollowEvent {
  event: string
  data: Record<string, unknown>
}

export type ToastTone = 'default' | 'success' | 'error'

export interface ToastMessage {
  id: number
  text: string
  tone?: ToastTone
}
