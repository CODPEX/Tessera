export function LogoMark({ size = 40, className = '' }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={`logo-mark ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id="tile-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fffaff" />
          <stop offset=".48" stopColor="#e5d7ff" />
          <stop offset="1" stopColor="#ffb6d9" />
        </linearGradient>
        <linearGradient id="shell-grad" x1=".08" y1="0" x2=".92" y2="1">
          <stop offset="0" stopColor="#2c2460" />
          <stop offset=".48" stopColor="#191633" />
          <stop offset="1" stopColor="#0b0b1c" />
        </linearGradient>
        <linearGradient id="rim-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f3edff" />
          <stop offset=".52" stopColor="#cfc2ff" />
          <stop offset="1" stopColor="#efbfe0" />
        </linearGradient>
      </defs>
      <rect x="1.7" y="1.7" width="44.6" height="44.6" rx="11.5" fill="url(#shell-grad)" />
      <rect x="2.5" y="2.5" width="43" height="43" rx="10.7" fill="none" stroke="url(#rim-grad)" strokeWidth="1.05" />
      <rect x="11.8" y="12.3" width="24.4" height="8" rx="4" fill="url(#tile-grad)" />
      <rect x="19.45" y="21.35" width="9.1" height="14.3" rx="4.55" fill="url(#tile-grad)" opacity=".88" />
    </svg>
  )
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? 'brand brand--compact' : 'brand'}>
      <LogoMark size={compact ? 28 : 36} />
      <span className="brand__word">Tessera</span>
      {!compact && <span className="brand__cn">织光</span>}
    </div>
  )
}
