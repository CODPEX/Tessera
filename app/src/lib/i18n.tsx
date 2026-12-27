import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type UiLanguage = 'zh' | 'en'

export const LANGUAGE_KEY = 'tessera.oobe.language.v1'

function initialLanguage(): UiLanguage {
  try {
    const stored = window.localStorage.getItem(LANGUAGE_KEY)
    if (stored === 'en' || stored === 'zh') return stored
    return navigator.language.toLowerCase().startsWith('en') ? 'en' : 'zh'
  } catch {
    return 'zh'
  }
}

interface LanguageContextValue {
  language: UiLanguage
  setLanguage: (language: UiLanguage) => void
}

const LanguageContext = createContext<LanguageContextValue>({ language: 'zh', setLanguage: () => undefined })

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<UiLanguage>(initialLanguage)

  const setLanguage = useCallback((next: UiLanguage) => {
    setLanguageState(next)
    try { window.localStorage.setItem(LANGUAGE_KEY, next) } catch { /* optional storage */ }
  }, [])

  useEffect(() => {
    document.documentElement.lang = language === 'en' ? 'en' : 'zh-CN'
  }, [language])

  const value = useMemo(() => ({ language, setLanguage }), [language, setLanguage])
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  return useContext(LanguageContext)
}

export function useTr() {
  const { language } = useLanguage()
  return useCallback((zh: string, en: string) => (language === 'en' ? en : zh), [language])
}

export function currentLanguage(): UiLanguage {
  try {
    const stored = window.localStorage.getItem(LANGUAGE_KEY)
    if (stored === 'en' || stored === 'zh') return stored
  } catch { /* optional storage */ }
  return 'zh'
}

export function bi(zh: string, en: string) {
  return currentLanguage() === 'en' ? en : zh
}
