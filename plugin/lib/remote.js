import { spawn } from 'node:child_process'

/** Public labels are part of the wire contract shared with the phone UI. */
export const REMOTE_MODES = Object.freeze({
  off: '未启用外网访问',
  external: '外部 HTTPS 入口',
  'cloudflare-quick': 'Cloudflare 快速隧道',
  'cloudflare-token': 'Cloudflare 命名隧道',
})

const MODE_ALIASES = new Map([
  ['off', 'off'], ['none', 'off'], ['disabled', 'off'],
  ['external', 'external'], ['https', 'external'], ['reverse-proxy', 'external'], ['frp', 'external'], ['oray', 'external'],
  ['cloudflare-quick', 'cloudflare-quick'], ['quick', 'cloudflare-quick'], ['trycloudflare', 'cloudflare-quick'],
  ['cloudflare-token', 'cloudflare-token'], ['token', 'cloudflare-token'], ['named', 'cloudflare-token'],
])
const PROTOCOLS = new Set(['auto', 'http2', 'quic'])
const QUICK_URL = /https:\/\/([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\.trycloudflare\.com/ig
const RESERVED_QUICK_HOSTS = new Set(['api', 'www', 'developers', 'dash', 'cloudflare', 'blog'])
const REGISTERED = /Registered tunnel connection|Connection\s+\S+\s+registered/i
const ANSI = /\x1b\[[0-?]*[ -\/]*[@-~]/g

export class RemoteConfigError extends Error {
  constructor(message) {
    super(message)
    this.name = 'RemoteConfigError'
  }
}

/**
 * Normalize a public bridge base URL. Public traffic must be encrypted; the
 * origin is expanded to the same /tessera base that a LAN invitation uses.
 */
export function normalizePublicUrl(input) {
  const raw = String(input ?? '').trim()
  if (!raw) return ''
  let url
  try { url = new URL(raw) } catch { throw new RemoteConfigError('公网访问地址不是有效的 URL。') }
  if (url.protocol !== 'https:') throw new RemoteConfigError('公网访问地址必须使用 HTTPS。')
  if (url.username || url.password) throw new RemoteConfigError('公网访问地址不能包含用户名或密码。')
  if (url.search || url.hash) throw new RemoteConfigError('公网访问地址不能包含查询参数或锚点。')
  let path = url.pathname.replace(/\/+$/, '')
  if (!path) path = '/tessera'
  if (path !== '/tessera') throw new RemoteConfigError('公网访问地址的路径应为 /tessera。')
  return `${url.origin}${path}`
}

export function extractQuickTunnelUrl(text) {
  QUICK_URL.lastIndex = 0
  const input = String(text ?? '')
  let match
  while ((match = QUICK_URL.exec(input))) {
    const label = match[1].toLowerCase()
    if (label.length >= 3 && !RESERVED_QUICK_HOSTS.has(label)) return normalizePublicUrl(match[0])
  }
  return ''
}

/**
 * Resolve deployment options. TESSERA_* environment variables are convenient
 * for FRP/Oray and keep a Cloudflare connector token out of YAML on disk.
 */
export function normalizeRemoteConfig(rawConfig = {}, env = process.env, { binary } = {}) {
  let raw = rawConfig
  if (typeof raw === 'string') raw = { mode: raw }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) raw = {}
  let requested = String(raw.mode || env.TESSERA_REMOTE_MODE || 'off').trim().toLowerCase()
  let mode = MODE_ALIASES.get(requested)
  if (!mode) throw new RemoteConfigError('未知的外网访问模式，请使用 cloudflare-quick、cloudflare-token 或 external。')
  const token = String(raw.token || env.TESSERA_CLOUDFLARE_TOKEN || env.TESSERA_TUNNEL_TOKEN || '').trim()
  const configuredUrl = String(raw.publicUrl || env.TESSERA_PUBLIC_URL || '').trim()
  if (mode === 'off' && configuredUrl) mode = 'external'
  if (mode === 'off' && token) mode = 'cloudflare-token'
  if (mode === 'external' && !configuredUrl) throw new RemoteConfigError('external 模式需要配置 publicUrl（或 TESSERA_PUBLIC_URL）。')
  if (mode === 'cloudflare-token' && !token) throw new RemoteConfigError('cloudflare-token 模式需要隧道令牌（建议用 TESSERA_CLOUDFLARE_TOKEN 提供）。')
  if (mode === 'cloudflare-token' && !configuredUrl) throw new RemoteConfigError('cloudflare-token 模式需要配置该隧道的公网主机名 publicUrl。')
  const publicUrl = mode === 'cloudflare-quick' ? '' : normalizePublicUrl(configuredUrl)
  const protocol = String(raw.protocol || 'http2').trim().toLowerCase()
  if (!PROTOCOLS.has(protocol)) throw new RemoteConfigError('protocol 只能是 auto、http2 或 quic。')
  const startTimeoutMs = Number(raw.startTimeoutMs ?? 45_000)
  if (!Number.isFinite(startTimeoutMs) || startTimeoutMs < 100 || startTimeoutMs > 180_000) throw new RemoteConfigError('startTimeoutMs 应在 100–180000 之间。')
  const maxRestarts = Number(raw.maxRestarts ?? 3)
  if (!Number.isInteger(maxRestarts) || maxRestarts < 0 || maxRestarts > 10) throw new RemoteConfigError('maxRestarts 应为 0–10 的整数。')
  const resolvedBinary = String(raw.cloudflaredPath || env.TESSERA_CLOUDFLARED_PATH || binary || 'cloudflared').trim()
  if (!resolvedBinary) throw new RemoteConfigError('cloudflared 可执行文件路径不能为空。')
  return {
    mode,
    label: REMOTE_MODES[mode],
    managed: mode.startsWith('cloudflare-'),
    publicUrl: publicUrl || null,
    token,
    protocol,
    binary: resolvedBinary,
    port: 0,
    startTimeoutMs,
    maxRestarts,
  }
}

function cleanLine(line) {
  return String(line ?? '').replace(ANSI, '').replace(/[\r\n]+/g, ' ').trim().slice(0, 500)
}

function wait(ms) {
  return new Promise((resolve) => { const timer = setTimeout(resolve, ms); timer.unref?.() })
}

/**
 * Owns an optional public entry point for the existing authenticated bridge.
 * It never exposes DSH directly: every public request still lands on this
 * small bridge, with its pairing-code and per-device bearer-token checks.
 */
export class RemoteAccess {
  constructor({ port, config = {}, env = process.env, binary, spawnImpl = spawn, logger = console } = {}) {
    this.port = Number(port) || 0
    this.rawConfig = config
    this.env = env
    this.binary = binary
    this.spawnImpl = spawnImpl
    this.logger = logger
    this.child = null
    this.options = null
    this.mode = 'off'
    this.state = 'off'
    this.publicUrl = null
    this.error = null
    this.onlineSince = null
    this.stopping = false
    this.restartTimer = null
    this.restartAttempts = 0
    this.nextRetryAt = null
    this.startTimer = null
    this.disposed = false
    this.lastStderr = ''
    this._onLine = (line) => this.ingestLine(line)
  }

  /** Safe, serializable projection. Never includes a token or child environment. */
  status() {
    return {
      mode: this.mode,
      label: REMOTE_MODES[this.mode] || REMOTE_MODES.off,
      state: this.state,
      active: this.state === 'online' && Boolean(this.publicUrl),
      publicUrl: this.state === 'online' ? this.publicUrl : null,
      managed: Boolean(this.options?.managed),
      onlineSince: this.state === 'online' ? this.onlineSince : null,
      error: this.state === 'error' ? this.error : null,
      // Retry metadata is public and deliberately contains no process details.
      // The phone can explain that recovery is already under way instead of
      // inviting the user to tap "retry" repeatedly.
      retrying: Boolean(this.restartTimer),
      retryAttempt: this.restartAttempts,
      retryLimit: this.options?.managed ? (this.options.maxRestarts || 0) : 0,
      nextRetryAt: this.restartTimer ? this.nextRetryAt : null,
    }
  }

  start() {
    if (this.disposed) return
    this.stopping = false
    try {
      this.options = normalizeRemoteConfig(this.rawConfig, this.env, { binary: this.binary })
    } catch (error) {
      this.state = 'error'
      this.error = error instanceof RemoteConfigError ? error.message : '外网访问配置无效。'
      const requested = String(typeof this.rawConfig === 'string' ? this.rawConfig : this.rawConfig?.mode || this.env?.TESSERA_REMOTE_MODE || 'off').trim().toLowerCase()
      this.mode = MODE_ALIASES.get(requested) || 'off'
      this.logger.error?.(`[tessera] remote access disabled: ${this.error}`)
      return
    }
    this.mode = this.options.mode
    this.error = null
    this.onlineSince = null
    this.nextRetryAt = null
    if (this.mode === 'off') { this.state = 'off'; return }
    if (this.mode === 'external') {
      this.publicUrl = this.options.publicUrl
      this.state = 'online'
      this.onlineSince = Date.now()
      this.logger.info?.(`[tessera] public HTTPS entry advertised: ${this.publicUrl}`)
      return
    }
    this.spawnTunnel()
  }

  /**
   * Apply a new desktop-side configuration without rebuilding the bridge. The
   * manager is intentionally reusable after stop(): only dispose() retires it
   * for the lifetime of the plugin.
   */
  async reconfigure(rawConfig) {
    this.clearStartTimer()
    if (this.restartTimer) clearTimeout(this.restartTimer)
    this.restartTimer = null
    this.nextRetryAt = null
    this.stopping = true
    const child = this.child
    this.child = null
    if (child && !child.killed) {
      try { child.kill('SIGTERM') } catch { /* already gone */ }
    }
    if (child) {
      await Promise.race([
        new Promise((resolve) => child.once?.('exit', resolve)),
        wait(750),
      ])
    }
    this.disposed = false
    this.stopping = false
    this.rawConfig = rawConfig || { mode: 'off' }
    this.options = null
    this.mode = 'off'
    this.state = 'off'
    this.publicUrl = null
    this.onlineSince = null
    this.error = null
    this.restartAttempts = 0
    this.lastStderr = ''
    this.start()
    return this.status()
  }

  spawnTunnel() {
    if (this.stopping || this.disposed || !this.options) return
    this.nextRetryAt = null
    this.state = 'starting'
    this.error = null
    this.publicUrl = this.mode === 'cloudflare-token' ? this.options.publicUrl : null
    const { mode, protocol, token, binary } = this.options
    const args = ['tunnel', '--no-autoupdate']
    if (protocol !== 'auto') args.push('--protocol', protocol)
    if (mode === 'cloudflare-quick') {
      args.push('--url', `http://127.0.0.1:${this.port}`)
    } else {
      // Passing the token through the environment avoids putting the secret in
      // the process argument list. Never log the child's environment.
      args.push('run')
    }
    const childEnv = { ...this.env }
    if (mode === 'cloudflare-token') childEnv.TUNNEL_TOKEN = token
    else delete childEnv.TUNNEL_TOKEN
    let child
    try {
      child = this.spawnImpl(binary, args, { env: childEnv, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], shell: false })
    } catch (error) {
      this.handleFailure(error?.code === 'ENOENT' ? '未找到 cloudflared，请安装它，或在插件配置中设置 cloudflaredPath。' : '无法启动公网隧道进程。')
      return
    }
    this.child = child
    let buffered = ''
    const consume = (chunk) => {
      buffered += String(chunk)
      const lines = buffered.split(/\r?\n/)
      buffered = lines.pop() || ''
      if (buffered.length > 16_384) buffered = buffered.slice(-4096)
      for (const line of lines) this.ingestLine(line)
    }
    child.stdout?.on?.('data', consume)
    child.stderr?.on?.('data', (chunk) => { consume(chunk); this.lastStderr = cleanLine(`${this.lastStderr} ${chunk}`).slice(-320) })
    child.on?.('error', (error) => {
      if (this.child !== child) return
      this.child = null
      this.clearStartTimer()
      this.handleFailure(error?.code === 'ENOENT' ? '未找到 cloudflared，请安装它，或在插件配置中设置 cloudflaredPath。' : '无法启动公网隧道进程，请检查可执行文件权限。')
    })
    child.on?.('exit', (code, signal) => {
      if (this.child !== child) return
      this.child = null
      this.clearStartTimer()
      if (this.stopping || this.disposed) return
      if (mode === 'cloudflare-quick' && /\b429\b|too many requests|rate.?limit/i.test(this.lastStderr || '')) {
        this.handleFailure('Cloudflare 快速隧道申请被限流（429），请稍后重试，或改用命名隧道 / 自有 HTTPS 入口。')
      } else {
        this.handleFailure(`公网隧道进程已退出（${signal || code}）。请查看电脑端 DSH 日志。`)
      }
    })
    this.startTimer = setTimeout(() => {
      if (this.child !== child || this.state === 'online') return
      this.handleFailure(mode === 'cloudflare-quick'
        ? 'Cloudflare 隧道在限定时间内未就绪，请检查电脑网络后重试。'
        : 'Cloudflare 尚未确认隧道连接，请检查令牌、公网主机名与网络。')
    }, this.options.startTimeoutMs)
    this.startTimer.unref?.()
  }

  ingestLine(raw) {
    const line = cleanLine(raw)
    if (!line || this.stopping || this.disposed) return
    if (this.options?.token && line.includes(this.options.token)) return
    if (/^\+{10,}/.test(line) || /^ERR\b|level=error|error occurred/i.test(line)) {
      // Cloudflared puts diagnostics on stderr. Keep logging concise and local;
      // status() exposes only a stable, sanitized error message to the phone.
      this.logger.warn?.(`[tessera] tunnel: ${line.slice(0, 240)}`)
    }
    if (this.mode === 'cloudflare-quick') {
      const url = extractQuickTunnelUrl(line)
      if (url) {
        this.publicUrl = url
        if (this.state !== 'online') {
          this.state = 'online'
          this.error = null
          this.onlineSince = Date.now()
          this.restartAttempts = 0
          this.clearStartTimer()
          this.logger.info?.(`[tessera] Cloudflare quick tunnel ready: ${url}`)
        }
      }
    } else if (this.mode === 'cloudflare-token') {
      if (REGISTERED.test(line) && !this.child?.killed) {
        if (this.state !== 'online') {
          this.state = 'online'
          this.error = null
          this.onlineSince = Date.now()
          this.restartAttempts = 0
          this.clearStartTimer()
          this.logger.info?.(`[tessera] Cloudflare named tunnel ready: ${this.publicUrl}`)
        }
      }
    }
  }

  handleFailure(message) {
    this.clearStartTimer()
    const stale = this.child
    this.child = null
    if (stale && !stale.killed) {
      try { stale.kill('SIGTERM') } catch { /* already gone */ }
    }
    this.state = 'error'
    this.error = message
    this.logger.error?.(`[tessera] remote access error: ${message}`)
    if (!this.stopping && !this.disposed && this.options && this.restartAttempts < this.options.maxRestarts) {
      const attempt = this.restartAttempts
      this.restartAttempts += 1
      const delay = Math.min(30_000, 1200 * 2 ** attempt)
      if (this.restartTimer) clearTimeout(this.restartTimer)
      this.nextRetryAt = Date.now() + delay
      this.restartTimer = setTimeout(() => {
        this.restartTimer = null
        this.nextRetryAt = null
        if (!this.stopping && !this.disposed) this.spawnTunnel()
      }, delay)
      this.restartTimer.unref?.()
    }
  }

  /**
   * Reset the retry budget and reconnect a managed tunnel on demand. This is
   * intentionally unavailable to `external` mode, whose lifecycle belongs to
   * the operator's Oray/FRP/reverse-proxy service rather than this process.
   */
  async restart() {
    if (this.disposed || !this.options?.managed) return false
    this.stopping = true
    this.clearStartTimer()
    if (this.restartTimer) clearTimeout(this.restartTimer)
    this.restartTimer = null
    this.nextRetryAt = null
    const child = this.child
    this.child = null
    if (child && !child.killed) {
      try { child.kill('SIGTERM') } catch { /* already gone */ }
    }
    if (child) {
      await Promise.race([
        new Promise((resolve) => child.once?.('exit', resolve)),
        wait(750),
      ])
    }
    if (this.disposed) return false
    this.stopping = false
    this.restartAttempts = 0
    this.nextRetryAt = null
    this.publicUrl = null
    this.onlineSince = null
    this.error = null
    this.spawnTunnel()
    return true
  }

  clearStartTimer() {
    if (this.startTimer) clearTimeout(this.startTimer)
    this.startTimer = null
  }

  async stop() {
    this.stopping = true
    this.disposed = true
    this.clearStartTimer()
    if (this.restartTimer) clearTimeout(this.restartTimer)
    this.restartTimer = null
    this.nextRetryAt = null
    const child = this.child
    this.child = null
    if (child && !child.killed) {
      try { child.kill('SIGTERM') } catch { /* already gone */ }
    }
    this.state = 'off'
    this.publicUrl = null
    this.onlineSince = null
    if (child) {
      await Promise.race([
        new Promise((resolve) => child.once?.('exit', resolve)),
        wait(750),
      ])
    }
  }
}
