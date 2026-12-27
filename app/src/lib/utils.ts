import type { SessionSummary } from '../types'

export function cn(...names: Array<string | false | null | undefined>): string {
  return names.filter(Boolean).join(' ')
}

export function normalizeBase(raw: string): string {
  let value = raw.trim()
  if (!value) return ''
  if (!/^https?:\/\//i.test(value)) value = `http://${value}`
  return value.replace(/\/+$/, '')
}

export interface ParsedInvitation {
  base: string
  code: string
  host?: string
}

/** Accepts the tessera:// deep link or a pasted bridge base + pairing code. */
export function parseInvitation(raw: string): ParsedInvitation | null {
  const value = raw.trim()
  if (!value) return null
  try {
    if (/^tessera:\/\//i.test(value)) {
      const parsed = new URL(value)
      const base = normalizeBase(parsed.searchParams.get('url') || '')
      const code = (parsed.searchParams.get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
      if (/^https?:\/\//.test(base) && code.length === 8) return { base, code }
    }
  } catch {
    return null
  }
  return null
}

export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
}

export function splitCode(code: string): string {
  return code.length > 4 ? `${code.slice(0, 4)} ${code.slice(4)}` : code
}

export function relativeTime(ms: number, language: 'zh' | 'en' = 'zh'): string {
  const en = language === 'en'
  if (!ms) return en ? 'Just now' : '刚刚'
  const delta = Math.max(0, Date.now() - ms)
  const minute = 60_000
  const hour = 3_600_000
  const day = 86_400_000
  if (delta < minute) return en ? 'Just now' : '刚刚'
  if (delta < hour) return en ? `${Math.floor(delta / minute)}m ago` : `${Math.floor(delta / minute)} 分钟前`
  if (delta < day) return en ? `${Math.floor(delta / hour)}h ago` : `${Math.floor(delta / hour)} 小时前`
  if (delta < day * 2) return en ? 'Yesterday' : '昨天'
  if (delta < day * 7) return en ? `${Math.floor(delta / day)}d ago` : `${Math.floor(delta / day)} 天前`
  const d = new Date(ms)
  return en ? new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(d) : `${d.getMonth() + 1} 月 ${d.getDate()} 日`
}

export function clockTime(ms?: number): string {
  if (!ms) return ''
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function greeting(date = new Date()): string {
  const hour = date.getHours()
  if (hour < 5) return '夜深了'
  if (hour < 11) return '早上好'
  if (hour < 13) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

export function firstLines(text: string, max = 28): string {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length > max ? `${line.slice(0, max - 1)}…` : line || '新的对话'
}

export function humanizeModel(model?: string): string {
  if (!model) return 'DSH'
  const clean = model.split('/').at(-1) || model
  return clean.length > 26 ? `${clean.slice(0, 25)}…` : clean
}

export function platformLabel(platform?: string, host = false): string {
  const p = (platform || '').toLowerCase()
  if (p.includes('win')) return 'Windows'
  if (p.includes('darwin') || p.includes('mac')) return 'macOS'
  if (p.includes('linux') || p.includes('ubuntu')) return 'Linux'
  if (p.includes('android')) return 'Android'
  if (p.includes('ios')) return 'iOS'
  return host ? 'Desktop' : 'Mobile'
}

export function filterSessions(sessions: SessionSummary[], filter: 'all' | 'active' | 'idle'): SessionSummary[] {
  if (filter === 'active') return sessions.filter((s) => s.running)
  if (filter === 'idle') return sessions.filter((s) => !s.running)
  return sessions
}

export function clampTextarea(el: HTMLTextAreaElement | null, max = 168) {
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, max)}px`
}

export function debounce<T extends (...args: never[]) => void>(fn: T, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const wrapped = (...args: Parameters<T>) => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => fn(...args), ms)
  }
  wrapped.cancel = () => timer && clearTimeout(timer)
  return wrapped
}

export function initials(name: string): string {
  const clean = name.trim()
  if (!clean) return 'T'
  return /^[a-z]/i.test(clean) ? clean.slice(0, 1).toUpperCase() : clean.slice(0, 1)
}

export function hostName(name: string): string {
  return name.replace(/\.local$/i, '') || '你的桌面'
}

export function sessionAccent(id: string): number {
  let n = 0
  for (const char of id) n = (n * 31 + char.charCodeAt(0)) >>> 0
  return n % 4
}
