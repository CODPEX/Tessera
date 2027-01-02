import type {
  BridgeInfo,
  ChatMessage,
  Device,
  FollowEvent,
  HostInfo,
  Overview,
  PairResponse,
  RemoteAccessConfig,
  SessionSummary,
  Transcript,
  Workspace,
} from '../types'

const now = Date.now()
const MIN = 60_000
const HOUR = 3_600_000

const host: HostInfo = {
  name: 'Nebula Studio',
  platform: 'win32',
  port: 8787,
    bridgeVersion: '0.5.0',
  addresses: [{ name: 'Wi-Fi', address: '192.168.1.42' }],
  remote: {
    mode: 'cloudflare-quick',
    label: 'Cloudflare 快速隧道',
    state: 'online',
    active: true,
    publicUrl: 'https://mist-river-7c2.trycloudflare.com/tessera',
    managed: true,
    onlineSince: now - 8 * MIN,
    error: null,
  },
}

let demoRemoteConfig: RemoteAccessConfig = {
  mode: 'cloudflare-quick',
  publicUrl: '',
  protocol: 'http2',
  hasToken: false,
  managed: true,
}

const device: Device = {
  id: 'demo-phone',
  name: 'Xiaomi 15 Pro',
  platform: 'Android 16',
  createdAt: now - 12 * 24 * HOUR,
  lastSeenAt: now,
  current: true,
}

// Mirrors the shape of DSH's workspaceRegistry records. Demo workspaces are
// deliberately independent of sessions so an empty real directory can be
// picked before its first conversation exists.
const workspaces: Workspace[] = [
  { id: 'ws-projects', title: 'Projects', path: 'E:\\Projects', available: true, createdAt: '2026-11-13T02:40:08.562Z', updatedAt: '2026-12-26T03:26:22.660Z', sessionCount: 0 },
  { id: 'ws-tessera', title: 'Tessera', path: 'E:\\Projects\\Tessera', available: true, createdAt: '2026-12-26T08:30:00.000Z', updatedAt: '2026-12-26T12:58:00.000Z', sessionCount: 0 },
  { id: 'ws-notes', title: '学习笔记', path: 'E:\\Documents\\Notes', available: true, createdAt: '2026-12-20T09:10:00.000Z', updatedAt: '2026-12-25T14:22:00.000Z', sessionCount: 0 },
  { id: 'ws-old', title: '旧项目归档', path: 'E:\\Archive\\legacy', available: false, createdAt: '2026-02-02T08:00:00.000Z', updatedAt: '2026-10-01T09:00:00.000Z', sessionCount: 0 },
]

const sessions: SessionSummary[] = [
  {
    id: 'demo-retry',
    title: '重构支付模块的重试策略',
    cwd: 'E:\\Projects\\Atlas\\packages\\payments',
    workspace: 'Projects',
    workspaceId: 'ws-projects',
    running: true,
    blank: false,
    available: true,
    model: 'deepseek-flash',
    updatedAt: now - 2 * MIN,
    parentSessionId: null,
  },
  {
    id: 'demo-motion',
    title: '设计系统的动效规范',
    cwd: 'E:\\Projects\\Halcyon\\design-system',
    workspace: 'Projects',
    workspaceId: 'ws-projects',
    running: true,
    blank: false,
    available: true,
    model: 'deepseek-flash',
    updatedAt: now - 24 * MIN,
    parentSessionId: null,
  },
  {
    id: 'demo-nas',
    title: '整理 NAS 自动备份脚本',
    cwd: 'E:\\Projects\\homelab\\scripts',
    workspace: 'Projects',
    workspaceId: 'ws-projects',
    running: false,
    blank: false,
    available: true,
    model: 'deepseek-reasoner',
    updatedAt: now - 2 * HOUR,
    parentSessionId: null,
  },
  {
    id: 'demo-safari',
    title: '修复登录页在 Safari 的布局',
    cwd: 'E:\\Projects\\Aperture\\web',
    workspace: 'Projects',
    workspaceId: 'ws-projects',
    running: false,
    blank: false,
    available: true,
    model: 'deepseek-flash',
    updatedAt: now - 6 * HOUR,
    parentSessionId: null,
  },
  {
    id: 'demo-report',
    title: '给周报生成一份可视化图表',
    cwd: 'E:\\Projects\\weekly',
    workspace: 'Tessera',
    workspaceId: 'ws-tessera',
    running: false,
    blank: false,
    available: true,
    model: 'deepseek-flash',
    updatedAt: now - 25 * HOUR,
    parentSessionId: null,
  },
  {
    id: 'demo-readme',
    title: '补全 CLI 的 README 示例',
    cwd: 'E:\\Projects\\tidepool',
    workspace: 'Tessera',
    workspaceId: 'ws-tessera',
    running: false,
    blank: true,
    available: true,
    model: 'deepseek-flash',
    updatedAt: now - 3 * 24 * HOUR,
    parentSessionId: null,
  },
]

const messages: Record<string, ChatMessage[]> = {
  'demo-retry': [
    {
      id: 'm1',
      role: 'user',
      text: '帮我看一下 `payments/retry.ts`。现在的重试逻辑在高峰期会把下游打满，能不能重构一下，同时补上对应的测试？',
      at: now - 9 * MIN,
    },
    {
      id: 'm2',
      role: 'assistant',
      text: '我先读一下重试策略和它的调用方，确认当前的行为边界。',
      at: now - 8 * MIN,
    },
    {
      id: 'm3',
      role: 'tool',
      name: '读取文件',
      hint: 'packages/payments/src/retry.ts',
      status: 'done',
      at: now - 8 * MIN,
    },
    {
      id: 'm4',
      role: 'tool',
      name: '读取文件',
      hint: 'packages/payments/src/retry.test.ts',
      status: 'done',
      at: now - 7 * MIN,
    },
    {
      id: 'm5',
      role: 'assistant',
      text: '看完了。问题出在 **固定间隔重试 + 无抖动**：上游一旦抖动，所有请求会在同一时刻再次涌入。\n\n我准备做三处调整：\n\n1. 使用 **指数退避**，为每次尝试增加 `250ms` 的基础延迟。\n2. 加入 **全抖动（full jitter）**，避免重试风暴同步发生。\n3. 尊重 `Retry-After`，并用 `AbortSignal` 支持取消。\n\n```ts\nexport async function withRetry<T>(\n  task: (signal: AbortSignal) => Promise<T>,\n  options: RetryOptions = {},\n): Promise<T> {\n  const { attempts = 4, baseDelay = 250 } = options\n\n  for (let attempt = 0; attempt < attempts; attempt++) {\n    try {\n      return await task(signal)\n    } catch (error) {\n      if (attempt === attempts - 1) throw error\n      const ceiling = baseDelay * 2 ** attempt\n      await sleep(Math.random() * ceiling)\n    }\n  }\n  throw new Error(\"unreachable\")\n}\n```\n\n核心改动已经完成，我正在补测试并运行验证。',
      streaming: true,
      at: now - 6 * MIN,
    },
    {
      id: 'm6',
      role: 'tool',
      name: '运行测试',
      hint: 'npm test -- payments/retry',
      status: 'running',
      at: now - 1 * MIN,
    },
  ],
  'demo-motion': [
    {
      id: 'd1',
      role: 'user',
      text: '帮我把设计系统里动效的时长和缓动整理成一页规范，最好有使用示例。',
      at: now - 35 * MIN,
    },
    {
      id: 'd2',
      role: 'assistant',
      text: '我先整理现有 token，再补上不同场景下的推荐用法。\n\n## 动效的三个层级\n\n- **即时反馈** `120ms`：按钮、开关等小范围状态变化。\n- **空间转换** `240ms`：面板、卡片与页面层级切换。\n- **叙事强调** `420ms`：首屏入场与关键空状态。\n\n缓动优先采用 `cubic-bezier(0.22, 1, 0.36, 1)`，让界面有轻盈的收束感；离场时则使用更短的时长，避免拖沓。',
      at: now - 28 * MIN,
    },
  ],
  'demo-nas': [
    {
      id: 'n1',
      role: 'user',
      text: '写一个自动备份脚本，每周日凌晨打包项目目录，保留最近四周。',
      at: now - 3 * HOUR,
    },
    {
      id: 'n2',
      role: 'assistant',
      text: '已经为你生成备份脚本和对应的 systemd timer 配置，并验证了保留策略的边界情况。\n\n```bash\n#!/usr/bin/env bash\nset -euo pipefail\n\nSTAMP=$(date +%Y%m%d)\nARCHIVE="/volume1/backups/projects-${STAMP}.tar.zst"\n\ntar --zstd -cf "$ARCHIVE" /volume1/projects\nfind /volume1/backups -name "projects-*.tar.zst" -mtime +28 -delete\n```\n\n需要我接着把它部署到 NAS 上吗？',
      at: now - 2 * HOUR,
    },
  ],
}

function transcriptFor(id: string): Transcript {
  const session = sessions.find((s) => s.id === id) || sessions[0]
  return {
    sessionId: session.id,
    title: session.title,
    cwd: session.cwd,
    workspace: session.workspace,
    model: session.model,
    messages: structuredClone(messages[session.id] || []).map((message, index) => ({ ...message, seq: message.seq ?? index + 1 })),
    running: session.running,
    hasMore: false,
  }
}

function ok<T>(data: T): T {
  return data
}

let streamCounter = 0
const demoStreams = new Map<string, ReturnType<typeof setTimeout>[]>()

function demoPeer(base?: string): HostInfo {
  if (base?.includes('studio-halcyon.example')) {
    return { ...host, name: 'Halcyon Atelier', platform: 'macOS 15', port: 443 }
  }
  if (base?.includes('10.0.0.18')) {
    return { ...host, name: 'Northstar Lab', platform: 'Ubuntu 24.04', port: 8787 }
  }
  return host
}

function demoPeerDevice(base?: string): Device {
  if (base?.includes('studio-halcyon.example')) return { ...device, id: 'demo-phone-halcyon', name: 'Xiaomi 15 Pro' }
  if (base?.includes('10.0.0.18')) return { ...device, id: 'demo-phone-northstar', name: 'Xiaomi 15 Pro' }
  return device
}

export async function demoRequest<T>(path: string, method: string, body?: unknown, base?: string): Promise<T> {
  await new Promise((resolve) => setTimeout(resolve, 180))
  const peer = demoPeer(base)
  // The real bridge answers this before pairing so the client can distinguish
  // a Tessera endpoint from any other reachable LAN/HTTPS server.
  if (path === '/api/health' && method === 'GET') {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('pairOffline')) {
      throw Object.assign(new Error('模拟网络连接中断'), { code: 'BRIDGE_UNREACHABLE' })
    }
    return { ok: true, service: 'tessera-bridge', version: '0.5.0' } as T
  }
  if (path === '/api/remote/restart' && method === 'POST' && host.remote) {
    return ok({ ok: true, remote: host.remote }) as T
  }
  if (path === '/api/remote/config' && method === 'GET') {
    return ok({ ok: true, config: demoRemoteConfig, remote: host.remote }) as T
  }
  if (path === '/api/remote/config' && method === 'POST') {
    const input = (body || {}) as { mode?: typeof demoRemoteConfig.mode; publicUrl?: string; protocol?: typeof demoRemoteConfig.protocol; token?: string }
    const mode = input.mode || 'off'
    demoRemoteConfig = {
      mode,
      publicUrl: input.publicUrl || '',
      protocol: input.protocol === 'quic' || input.protocol === 'auto' ? input.protocol : 'http2',
      hasToken: Boolean(input.token) || (mode === 'cloudflare-token' && demoRemoteConfig.hasToken),
      managed: mode === 'cloudflare-quick' || mode === 'cloudflare-token',
    }
    const labels = {
      off: '未启用外网访问',
      'cloudflare-quick': 'Cloudflare 快速隧道',
      'cloudflare-token': 'Cloudflare 命名隧道',
      external: '外部 HTTPS 入口',
    }
    host.remote = {
      mode,
      label: labels[mode],
      state: mode === 'off' ? 'off' : mode === 'external' ? 'online' : 'starting',
      active: mode === 'external',
      publicUrl: mode === 'external' ? input.publicUrl || null : mode === 'off' ? null : host.remote?.publicUrl || null,
      managed: demoRemoteConfig.managed,
      onlineSince: mode === 'external' ? Date.now() : null,
      error: null,
    }
    return ok({ ok: true, config: demoRemoteConfig, remote: host.remote }) as T
  }
  if (path === '/api/overview' && method === 'GET') {
    const registry = workspaces.map((workspace) => ({
      ...workspace,
      sessionCount: sessions.filter((session) => session.workspaceId === workspace.id).length,
    }))
    return ok<Overview>({
      ok: true,
      sessions,
      workspaces: registry,
      activeCount: sessions.filter((s) => s.running).length,
      totalCount: sessions.length,
      host: peer,
    }) as T
  }
  if (path === '/api/info') {
    return ok<BridgeInfo>({
      ok: true,
      host: peer,
      device: demoPeerDevice(base),
      capabilities: { send: true, interrupt: true, follow: true, rename: true, create: true },
    }) as T
  }
  if (path === '/api/devices') {
    return ok({
      ok: true,
      devices: [
        { ...device, current: true },
        { id: 'demo-tablet', name: 'Xiaomi Pad 7', platform: 'Android 15', createdAt: now - 9 * 24 * HOUR, lastSeenAt: now - 2 * 24 * HOUR, current: false },
        { id: 'demo-old', name: 'Pixel 8', platform: 'Android 15', createdAt: now - 38 * 24 * HOUR, lastSeenAt: now - 21 * 24 * HOUR, current: false },
      ],
      currentDeviceId: 'demo-phone',
    }) as T
  }
  if (path === '/api/pair' && method === 'POST') {
    return ok<PairResponse>({ ok: true, token: 'demo-token', device, host }) as T
  }
  if (path === '/api/sessions' && method === 'POST') {
    const input = (body || {}) as { prompt?: string; text?: string; workspaceId?: string }
    const prompt = String(input.prompt || input.text || '')
    const selected = workspaces.find((workspace) => workspace.id === input.workspaceId)
    if (input.workspaceId && !selected) throw new Error('这个工作区已不存在，请重新选择。')
    if (selected && !selected.available) throw new Error('这个工作区的文件夹已不在电脑上，请重新选择。')
    const created: SessionSummary = {
      id: `demo-new-${Date.now()}`,
      title: prompt.slice(0, 28) || '新的对话',
      cwd: selected?.path || 'E:\\Projects',
      workspace: selected?.title || 'Projects',
      workspaceId: selected?.id || null,
      running: true,
      blank: false,
      available: true,
      model: 'deepseek-flash',
      updatedAt: Date.now(),
      parentSessionId: null,
    }
    sessions.unshift(created)
    messages[created.id] = [
      { id: `${created.id}-u`, role: 'user', text: prompt, at: Date.now() },
      { id: `${created.id}-a`, role: 'assistant', text: '收到，我先看一下相关文件。', at: Date.now(), streaming: true },
    ]
    return ok({ ok: true, session: { ...created, id: created.id, sessionId: created.id } }) as T
  }
  const promptMatch = path.match(/^\/api\/sessions\/([^/]+)\/prompt$/)
  if (promptMatch && method === 'POST') {
    const id = decodeURIComponent(promptMatch[1])
    const text = String((body as { text?: string })?.text || '')
    if (!messages[id]) messages[id] = []
    messages[id].push({ id: `u-${Date.now()}`, role: 'user', text, at: Date.now() })
    return ok({ ok: true, accepted: true, mode: (body as { mode?: string })?.mode || 'queue' }) as T
  }
  const cancelMatch = path.match(/^\/api\/sessions\/([^/]+)\/cancel$/)
  if (cancelMatch && method === 'POST') {
    const s = sessions.find((x) => x.id === decodeURIComponent(cancelMatch[1]))
    if (s) s.running = false
    return ok({ ok: true, cancelled: true }) as T
  }
  if (path.startsWith('/api/sessions/search') && method === 'GET') {
    const query = decodeURIComponent(new URLSearchParams(path.split('?')[1] || '').get('query') || '').trim().toLowerCase()
    const items = sessions
      .filter((session) => `${session.title} ${session.workspace}`.toLowerCase().includes(query))
      .slice(0, 12)
      .map((session) => ({ sessionId: session.id, snippet: session.title }))
    return ok({ ok: true, items, hasMore: false }) as T
  }
  const forkMatch = path.match(/^\/api\/sessions\/([^/]+)\/fork$/)
  if (forkMatch && method === 'POST') {
    const parent = sessions.find((session) => session.id === decodeURIComponent(forkMatch[1]))
    if (!parent) return ok({ ok: true, sessionId: 'demo-fork-missing' }) as T
    const created: SessionSummary = {
      ...parent,
      id: `demo-fork-${Date.now()}`,
      title: `${parent.title}（分支）`,
      parentSessionId: parent.id,
      running: false,
      updatedAt: Date.now(),
    }
    sessions.unshift(created)
    messages[created.id] = (messages[parent.id] || []).map((message, index) => ({ ...message, id: `${created.id}-${index}` }))
    return ok({ ok: true, sessionId: created.id }) as T
  }
  const renameMatch = path.match(/^\/api\/sessions\/([^/]+)$/)
  if (renameMatch && method === 'PATCH') {
    const s = sessions.find((x) => x.id === decodeURIComponent(renameMatch[1]))
    if (s) s.title = String((body as { title?: string })?.title || s.title)
    return ok({ ok: true }) as T
  }
  if (path.startsWith('/api/sessions/')) {
    const id = decodeURIComponent(path.split('/')[3] || 'demo-retry')
    return ok({ ok: true, session: transcriptFor(id) }) as T
  }
  return ok({ ok: true }) as T
}

export async function demoStartFollow(sessionId: string, onEvent: (event: FollowEvent) => void): Promise<string> {
  const id = `demo-stream-${++streamCounter}`
  const timers: ReturnType<typeof setTimeout>[] = []
  onEvent({ event: 'snapshot', data: { ...transcriptFor(sessionId) } })
  // Interaction preview: /?demo&approvalDemo shows a pending one-shot request.
  // It is never part of the production bridge; the real event arrives over SSE.
  if (new URLSearchParams(window.location.search).has('approvalDemo')) {
    timers.push(setTimeout(() => {
      onEvent({
        event: 'approval.requested',
        data: {
          id: 'approval-demo-terminal', sessionId, toolName: 'pwsh',
          createdAt: Date.now(), callId: 'demo-call-42',
          reason: '需要在这个工作区外的目录运行脚本，以检查项目的安装流程。',
          displayReason: {
            en: 'Run a script outside this workspace to verify the project setup.',
            'zh-CN': '需要在这个工作区外的目录运行脚本，以检查项目的安装流程。',
          },
        },
      })
    }, 650))
  }

  if (sessionId === 'demo-retry') {
    timers.push(
      setTimeout(() => {
        onEvent({
          event: 'tool',
          data: {
            id: 'm6',
            name: '运行测试',
            hint: 'npm test -- payments/retry',
            status: 'done',
            output: '18 passed · 0 failed',
          },
        })
      }, 1600),
    )
  }
  demoStreams.set(id, timers)
  return id
}

export function demoStopFollow(id: string) {
  for (const timer of demoStreams.get(id) || []) clearTimeout(timer)
  demoStreams.delete(id)
}

export function resetDemoTitle(id: string, title: string) {
  const s = sessions.find((x) => x.id === id)
  if (s) s.title = title
}

export const demoHost = host
