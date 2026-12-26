import type { CSSProperties, ReactNode } from 'react'

export type IconName =
  | 'arrow-left' | 'arrow-right' | 'arrow-up' | 'chevron-down' | 'chevron-right'
  | 'sparkle' | 'sparkles' | 'bolt' | 'plus' | 'close' | 'check' | 'copy' | 'send' | 'stop'
  | 'refresh' | 'trash' | 'link' | 'qr' | 'clipboard' | 'monitor' | 'phone'
  | 'wifi' | 'signal' | 'devices' | 'settings' | 'sliders' | 'moon' | 'sun'
  | 'shield' | 'logout' | 'edit' | 'more' | 'terminal' | 'file' | 'search'
  | 'globe' | 'task' | 'tool' | 'eye' | 'eye-off' | 'lock' | 'info' | 'alert'
  | 'folder' | 'clock' | 'palette' | 'external' | 'message' | 'code' | 'layers'
  | 'wave' | 'power' | 'cpu' | 'brain' | 'mic' | 'image' | 'video' | 'paperclip' | 'shield-alert'

const p: Record<IconName, ReactNode> = {
  'arrow-left': <><path d="M19 12H5"/><path d="m11 18-6-6 6-6"/></>,
  'arrow-right': <><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></>,
  'arrow-up': <><path d="M12 19V5"/><path d="m6 11 6-6 6 6"/></>,
  'chevron-down': <path d="m6 9 6 6 6-6"/>,
  'chevron-right': <path d="m9 6 6 6-6 6"/>,
  sparkle: <><path d="M12 3c.6 5.1 3.3 7.8 8.4 8.4-5.1.6-7.8 3.3-8.4 8.4-.6-5.1-3.3-7.8-8.4-8.4C8.7 10.8 11.4 8.1 12 3Z"/><path d="M19 16c.2 1.7 1.1 2.6 2.8 2.8-1.7.2-2.6 1.1-2.8 2.8-.2-1.7-1.1-2.6-2.8-2.8 1.7-.2 2.6-1.1 2.8-2.8Z"/></>,
  sparkles: <><path d="M10 3c.5 4 2.6 6.1 6.6 6.6-4 .5-6.1 2.6-6.6 6.6-.5-4-2.6-6.1-6.6-6.6C7.4 9.1 9.5 7 10 3Z"/><path d="M18 14c.25 2 1.3 3.05 3.3 3.3-2 .25-3.05 1.3-3.3 3.3-.25-2-1.3-3.05-3.3-3.3 2-.25 3.05-1.3 3.3-3.3Z"/></>,
  bolt: <path d="M13.2 2.8 4.4 13.4c-.3.4 0 .9.5.9h5.3l-1.4 6.8c-.1.6.6.9 1 .4l8.8-10.6c.3-.4 0-.9-.5-.9h-5.3l1.4-6.8c.1-.6-.6-.9-1-.4Z"/>,
  plus: <><path d="M12 5v14"/><path d="M5 12h14"/></>,
  close: <><path d="m6 6 12 12"/><path d="M18 6 6 18"/></>,
  check: <path d="m5 12.5 4.5 4.5L19 6.5"/>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></>,
  send: <><path d="M21 3 10.5 13.5"/><path d="m21 3-6.5 18-4-8-8-4L21 3Z"/></>,
  stop: <rect x="6" y="6" width="12" height="12" rx="3" fill="currentColor" stroke="none"/>,
  refresh: <><path d="M20 11a8 8 0 0 0-13.8-4.6L3 9"/><path d="M3 4v5h5"/><path d="M4 13a8 8 0 0 0 13.8 4.6L21 15"/><path d="M21 20v-5h-5"/></>,
  trash: <><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="m6 7 1 13h10l1-13"/><path d="M10 11v5M14 11v5"/></>,
  link: <><path d="M10 13a5 5 0 0 0 7.1.1l3-3a5 5 0 0 0-7.1-7.1l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.1-.1l-3 3A5 5 0 0 0 11 21l1.7-1.7"/></>,
  qr: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3h-3zM20 14v.01M14 20v.01M20 20v.01M20 17h.01M17 20h.01"/></>,
  clipboard: <><rect x="5" y="5" width="14" height="16" rx="3"/><path d="M9 5V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1"/><path d="m9 12 2 2 4-4"/></>,
  monitor: <><rect x="2.5" y="4" width="19" height="13" rx="2.5"/><path d="M8 21h8M12 17v4"/></>,
  phone: <><rect x="6.5" y="2" width="11" height="20" rx="3"/><path d="M10.5 18h3"/></>,
  wifi: <><path d="M2.5 9a14 14 0 0 1 19 0"/><path d="M5.5 12.5a9.3 9.3 0 0 1 13 0"/><path d="M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.2" r=".8" fill="currentColor" stroke="none"/></>,
  signal: <><path d="M5 20v-4M10 20V11M15 20V7M20 20V3"/></>,
  devices: <><rect x="2" y="4" width="15" height="11" rx="2"/><path d="M7 20h5M9.5 15v5"/><rect x="16" y="9" width="6" height="11" rx="2"/><path d="M18.5 17.5h1"/></>,
  settings: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/></>,
  sliders: <><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="var(--bg, #111321)"/><circle cx="15" cy="12" r="2" fill="var(--bg, #111321)"/><circle cx="8" cy="18" r="2" fill="var(--bg, #111321)"/></>,
  moon: <path d="M20.5 14.2A8.6 8.6 0 0 1 9.8 3.5a.5.5 0 0 0-.6-.6A9.4 9.4 0 1 0 21.1 14.8a.5.5 0 0 0-.6.6"/>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></>,
  shield: <><path d="M12 22s8-3.8 8-10V5l-8-3-8 3v7c0 6.2 8 10 8 10Z"/><path d="m8.5 12 2.3 2.3 4.7-5"/></>,
  logout: <><path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5"/><path d="M14 8l4 4-4 4M18 12H8"/></>,
  edit: <><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4L16.5 3.5Z"/></>,
  more: <><circle cx="5" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.3" fill="currentColor" stroke="none"/></>,
  terminal: <><path d="m4 17 6-6-6-6"/><path d="M12 19h8"/></>,
  file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></>,
  search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
  globe: <><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 4.5 6 4.5 9S15 18 12 21c-3-3-4.5-6-4.5-9S9 6 12 3Z"/></>,
  task: <><rect x="4" y="4" width="16" height="16" rx="4"/><path d="m8 12 2.5 2.5L16 9"/></>,
  tool: <><path d="M14.7 6.3a4 4 0 0 0 5 5l-8.8 8.8a2.1 2.1 0 0 1-3-3l8.8-8.8"/><path d="M14.7 6.3a4 4 0 0 1 5-3.3l-3 3 1.3 1.3 3-3a4 4 0 0 1-3.3 5"/></>,
  eye: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></>,
  'eye-off': <><path d="M3 3l18 18M10.6 5.1C11.1 5 11.5 5 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.2 6.3A16 16 0 0 0 2 12s3.6 7 10 7a10 10 0 0 0 4.1-.9"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></>,
  lock: <><rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><path d="M12 14v3"/></>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/></>,
  alert: <><path d="M10.3 3.7 2.6 17a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.7a2 2 0 0 0-3.4 0Z"/><path d="M12 9v5M12 17v.01"/></>,
  folder: <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></>,
  palette: <><path d="M12 3a9 9 0 0 0 0 18h1.5a2 2 0 0 0 1.8-2.8 1.9 1.9 0 0 1 1.7-2.7H19a2.5 2.5 0 0 0 2.5-2.5C21.5 7.3 17.2 3 12 3Z"/><circle cx="7.5" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="9.5" cy="7.5" r="1" fill="currentColor" stroke="none"/><circle cx="14" cy="6.8" r="1" fill="currentColor" stroke="none"/><circle cx="17.5" cy="9.5" r="1" fill="currentColor" stroke="none"/></>,
  external: <><path d="M14 4h6v6M20 4l-9 9"/><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/></>,
  message: <path d="M20 15a3 3 0 0 1-3 3H8l-5 3 1.2-4A3 3 0 0 1 3 14V7a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3v8Z"/>,
  code: <><path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/></>,
  layers: <><path d="m12 2 10 5-10 5L2 7l10-5Z"/><path d="m2 12 10 5 10-5M2 17l10 5 10-5"/></>,
  wave: <><path d="M2 12c2-5 4-5 6 0s4 5 6 0 4-5 6 0"/><path d="M2 18h20" opacity=".4"/></>,
  power: <><path d="M12 2v10"/><path d="M6.3 6.3a8 8 0 1 0 11.4 0"/></>,
  cpu: <><rect x="6" y="6" width="12" height="12" rx="3"/><path d="M9.5 9.5h5v5h-5zM9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/></>,
  brain: <><path d="M9.5 4.5A3 3 0 0 0 6.7 9a3.2 3.2 0 0 0 .1 5.6 3 3 0 0 0 5.4 2.1V5.8a2.5 2.5 0 0 0-2.7-1.3Z"/><path d="M14.5 4.5A3 3 0 0 1 17.3 9a3.2 3.2 0 0 1-.1 5.6 3 3 0 0 1-5.4 2.1V5.8a2.5 2.5 0 0 1 2.7-1.3ZM9.3 9.3a2 2 0 0 1 2.9.2M14.7 9.3a2 2 0 0 0-2.9.2M9.5 15.2a2 2 0 0 0 2.7-1.4M14.5 15.2a2 2 0 0 1-2.7-1.4"/></>,
  mic: <><rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5M8.5 21.5h7"/></>,
  image: <><rect x="3" y="3.5" width="18" height="17" rx="3.5"/><circle cx="8.5" cy="9" r="1.5"/><path d="m4 17 5-4.5 4 3.5 3.2-2.5L20 17"/></>,
  video: <><rect x="2.5" y="5" width="13" height="14" rx="3.5"/><path d="m15.5 10.5 6-3v9l-6-3"/></>,
  paperclip: <path d="m20.5 11.5-8.7 8.7a5.5 5.5 0 0 1-7.8-7.8l9.1-9.1a3.7 3.7 0 0 1 5.2 5.2l-9 9.1a1.9 1.9 0 0 1-2.7-2.7l8.4-8.4"/>,
  'shield-alert': <><path d="M12 22s8-3.8 8-10V5l-8-3-8 3v7c0 6.2 8 10 8 10Z"/><path d="M12 7.5v5.2M12 16v.01"/></>,
}

export function Icon({ name, size = 20, strokeWidth = 1.75, className, style }: { name: IconName; size?: number; strokeWidth?: number; className?: string; style?: CSSProperties }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className ? `icon ${className}` : 'icon'} style={style}>
      {p[name]}
    </svg>
  )
}
