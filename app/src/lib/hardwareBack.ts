import { useEffect, useRef } from 'react'
import { isTauri } from './api'

type BackHandler = () => boolean

interface BackEntry {
  id: number
  priority: number
  handler: BackHandler
}

declare global {
  interface Window {
    TesseraHost?: {
      setDarkTheme?: (dark: boolean) => void
      exitApp?: () => void
      getSafeTop?: () => number
      getSafeBottom?: () => number
    }
  }
}

const entries: BackEntry[] = []
let nextId = 0
let listening = false

function dispatchHardwareBack() {
  // Sheets sit above screens, and a guide can sit above the app shell.
  // Newest handler wins inside the same priority tier.
  const ordered = [...entries].sort((a, b) => b.priority - a.priority || b.id - a.id)
  for (const entry of ordered) {
    try {
      if (entry.handler()) return
    } catch {
      /* A transient screen must not strand the Android back button. */
    }
  }
  window.TesseraHost?.exitApp?.()
}

function ensureNativeListener() {
  if (listening || typeof window === 'undefined') return
  listening = true
  window.addEventListener('tessera:hardware-back', dispatchHardwareBack)
}

/** Route Android's back button through in-app navigation before leaving Tessera. */
export function useHardwareBack(
  handler: BackHandler,
  { enabled = true, priority = 0 }: { enabled?: boolean; priority?: number } = {},
) {
  const handlerRef = useRef(handler)
  handlerRef.current = handler
  useEffect(() => {
    if (!enabled || !isTauri) return
    ensureNativeListener()
    const entry: BackEntry = { id: ++nextId, priority, handler: () => handlerRef.current() }
    entries.push(entry)
    return () => {
      const index = entries.indexOf(entry)
      if (index >= 0) entries.splice(index, 1)
    }
  }, [enabled, priority])
}

/** Keep the CSS safe-area fallbacks in sync with Android's real insets. */
export function syncNativeInsets(top?: number, bottom?: number) {
  if (typeof document === 'undefined') return
  const host = window.TesseraHost
  const resolvedTop = top ?? Number(host?.getSafeTop?.() ?? 0)
  const resolvedBottom = bottom ?? Number(host?.getSafeBottom?.() ?? 0)
  const style = document.documentElement.style
  style.setProperty('--safe-top', `${Math.max(0, resolvedTop)}px`)
  style.setProperty('--safe-bottom', `${Math.max(0, resolvedBottom)}px`)
}

export function listenForInsetChanges() {
  window.addEventListener('resize', () => syncNativeInsets())
  window.addEventListener('tessera:insets-changed', (event) => {
    const detail = (event as CustomEvent<{ top?: number; bottom?: number }>).detail
    if (detail) syncNativeInsets(Number(detail.top ?? 0), Number(detail.bottom ?? 0))
  })
}
