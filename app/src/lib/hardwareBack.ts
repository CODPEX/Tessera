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
      getKeyboardHeight?: () => number
    }
  }
}

const entries: BackEntry[] = []
let nextId = 0
let listening = false
let safeTopPx = 0
let safeBottomPx = 0
let keyboardHeightPx = 0
let viewportBaseHeight = 0
let viewportBaseWidth = 0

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

/** Keep safe areas and the visible viewport in sync with Android IME insets. */
export function syncNativeInsets(top?: number, bottom?: number, keyboard?: number) {
  if (typeof document === 'undefined') return
  const host = window.TesseraHost
  safeTopPx = Math.max(0, top ?? Number(host?.getSafeTop?.() ?? safeTopPx))
  safeBottomPx = Math.max(0, bottom ?? Number(host?.getSafeBottom?.() ?? safeBottomPx))
  keyboardHeightPx = Math.max(0, keyboard ?? Number(host?.getKeyboardHeight?.() ?? keyboardHeightPx))
  const style = document.documentElement.style
  style.setProperty('--safe-top', `${safeTopPx}px`)
  style.setProperty('--safe-bottom', `${safeBottomPx}px`)

  const layoutHeight = Math.max(1, window.innerHeight)
  const visualHeight = Math.max(1, window.visualViewport?.height ?? layoutHeight)
  const width = Math.max(1, window.innerWidth)
  const active = document.activeElement
  const editing = active instanceof HTMLElement && active.matches('input, textarea, [contenteditable="true"]')
  const nativeImeAvailable = typeof host?.getKeyboardHeight === 'function'
  const layoutShrank = viewportBaseHeight > 0 && layoutHeight < viewportBaseHeight - 4
  const visualShrank = viewportBaseHeight > 0 && visualHeight < viewportBaseHeight - 4
  const mayHoldKeyboard = keyboardHeightPx > 0 || (editing && (nativeImeAvailable || Boolean(window.visualViewport)))
  // Capture a new baseline on first load, rotation, and browser chrome changes.
  // Do not capture while an IME is holding the viewport smaller.
  if (!viewportBaseHeight || width !== viewportBaseWidth || (!layoutShrank && !visualShrank && !mayHoldKeyboard)) {
    viewportBaseHeight = Math.max(layoutHeight, visualHeight)
    viewportBaseWidth = width
  }

  let visibleHeight = visualHeight
  // Some edge-to-edge WebViews report IME only through WindowInsets and leave
  // both layout and visual viewport at the pre-keyboard height. In that case
  // derive the visible area from the native keyboard height instead.
  if (keyboardHeightPx > 0 && visualHeight >= viewportBaseHeight - 4) {
    visibleHeight = Math.max(240, viewportBaseHeight - keyboardHeightPx)
  }
  if (layoutHeight < visibleHeight) visibleHeight = layoutHeight

  const reducedBy = Math.max(0, viewportBaseHeight - visibleHeight)
  const keyboardOpen = keyboardHeightPx > 80 || reducedBy > 80
  const root = document.documentElement
  root.classList.toggle('keyboard-open', keyboardOpen)
  style.setProperty('--app-height', `${Math.round(visibleHeight)}px`)
  style.setProperty('--keyboard-inset', `${Math.round(Math.max(keyboardHeightPx, reducedBy))}px`)
  style.setProperty('--composer-safe-bottom', `${keyboardOpen ? 0 : safeBottomPx}px`)

  window.dispatchEvent(new CustomEvent('tessera:viewport-changed', {
    detail: { height: visibleHeight, keyboard: keyboardHeightPx, open: keyboardOpen },
  }))
}

export function listenForInsetChanges() {
  window.addEventListener('resize', () => syncNativeInsets())
  window.visualViewport?.addEventListener('resize', () => syncNativeInsets())
  window.visualViewport?.addEventListener('scroll', () => syncNativeInsets())
  window.addEventListener('tessera:insets-changed', (event) => {
    const detail = (event as CustomEvent<{ top?: number; bottom?: number; keyboard?: number }>).detail
    if (detail) syncNativeInsets(Number(detail.top ?? 0), Number(detail.bottom ?? 0), Number(detail.keyboard ?? 0))
  })
}
