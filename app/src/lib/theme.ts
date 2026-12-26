import { useEffect, useState } from 'react'
import type { ThemePreference } from '../types'
import { THEME_KEY } from './api'
import { setSystemBar } from './native'

function readPreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_KEY)
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored
  } catch {
    /* private mode */
  }
  const query = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('theme') : null
  if (query === 'light' || query === 'dark') return query
  return 'system'
}

function resolve(preference: ThemePreference): 'light' | 'dark' {
  const query = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('theme') : null
  if (query === 'light' || query === 'dark') return query
  if (preference === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  return preference
}

export function useTheme() {
  const [preference, setPreferenceState] = useState<ThemePreference>(readPreference)
  const [resolved, setResolved] = useState<'light' | 'dark'>(() => resolve(preference))

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => setResolved(resolve(preference))
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [preference])

  useEffect(() => {
    document.documentElement.dataset.theme = resolved
    document.documentElement.style.colorScheme = resolved
    const meta = document.querySelector('meta[name="theme-color"]')
    meta?.setAttribute('content', resolved === 'dark' ? '#09090b' : '#f3f3f5')
    void setSystemBar(resolved)
  }, [resolved])

  const setPreference = (value: ThemePreference) => {
    setPreferenceState(value)
    try {
      localStorage.setItem(THEME_KEY, value)
    } catch {
      /* ignore */
    }
  }

  return { preference, resolved, setPreference }
}
