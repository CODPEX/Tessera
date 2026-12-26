import { isTauri } from './api'

export async function copyText(text: string): Promise<boolean> {
  try {
    if (isTauri) {
      const { writeText } = await import('@tauri-apps/plugin-clipboard-manager')
      await writeText(text)
      return true
    }
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export async function readText(): Promise<string> {
  try {
    if (isTauri) {
      const { readText: read } = await import('@tauri-apps/plugin-clipboard-manager')
      return await read()
    }
    return await navigator.clipboard.readText()
  } catch {
    return ''
  }
}

export async function openExternal(url: string) {
  try {
    if (isTauri) {
      const { openUrl } = await import('@tauri-apps/plugin-opener')
      await openUrl(url)
    } else {
      window.open(url, '_blank', 'noopener,noreferrer')
    }
  } catch {
    /* unsupported links fail quietly */
  }
}

export async function setSystemBar(theme: 'light' | 'dark') {
  if (!isTauri) return
  // On Android the local bridge drives the real window appearance. Keeping
  // this synchronous also changes the bars in the same frame as the CSS theme.
  if (window.TesseraHost?.setDarkTheme) {
    window.TesseraHost.setDarkTheme(theme === 'dark')
    return
  }
  try {
    const { invoke } = await import('@tauri-apps/api/core')
    await invoke('set_system_bar', { theme })
  } catch {
    /* older builds may not expose this command */
  }
}

export async function readClipboardInvitation(): Promise<string> {
  const value = await readText()
  return value
}
