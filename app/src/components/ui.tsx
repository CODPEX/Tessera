import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { SmoothCapsule } from '@claralight-design/smooth-capsule'
import { cn } from '../lib/utils'
import { useHardwareBack } from '../lib/hardwareBack'
import type { ToastMessage } from '../types'
import { bi } from '../lib/i18n'
import { Icon, type IconName } from './Icon'

function accentTail(text: string) {
  const match = text.match(/^(.*?)([\p{Script=Han}]{2}|[A-Za-z0-9][\w.-]*)([。！？.!?]?)$/u)
  return match ? { lead: match[1], accent: `${match[2]}${match[3] || ''}` } : { lead: text, accent: '' }
}

/** Large headings use a colored final word while preserving a single shared rule. */
export function AccentTitle({ text, accent }: { text: string; accent?: string }) {
  const parts = accent ? { lead: text.slice(0, Math.max(0, text.length - accent.length)), accent } : accentTail(text)
  const joined = parts.lead.length > 0
  return <span className="title-text">{parts.lead}{parts.accent && <span className={joined ? 'title-accent title-accent--joined' : 'title-accent'}>{parts.accent}</span>}</span>
}

type CapsuleVariant = 'primary' | 'soft' | 'glass' | 'ghost' | 'danger' | 'ink' | 'active'
type CapsuleSize = 'sm' | 'md' | 'lg' | 'xl'

interface CapsuleButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  children?: ReactNode
  icon?: IconName
  iconAfter?: IconName
  variant?: CapsuleVariant
  size?: CapsuleSize
  block?: boolean
  busy?: boolean
}

export function CapsuleButton({
  children,
  icon,
  iconAfter,
  variant = 'soft',
  size = 'md',
  block = false,
  busy = false,
  className,
  disabled,
  ...rest
}: CapsuleButtonProps) {
  const height = { sm: 36, md: 46, lg: 54, xl: 60 }[size]
  return (
    <SmoothCapsule
      className={cn('cap', `cap--${variant}`, `cap--${size}`, block && 'cap--block', className)}
      capHeight={height}
      blur={variant === 'primary' ? 10 : 20}
      tint="var(--cap-tint)"
      highlight={variant === 'primary' || variant === 'active' || variant === 'glass'}
    >
      <button className="cap__btn" type="button" disabled={disabled || busy} {...rest}>
        {busy ? <span className="spinner spinner--sm" /> : icon ? <Icon name={icon} size={size === 'sm' ? 15 : 18} /> : null}
        {children != null && <span className="cap__label">{children}</span>}
        {iconAfter && <Icon name={iconAfter} size={size === 'sm' ? 15 : 17} />}
      </button>
    </SmoothCapsule>
  )
}

export function CapsulePill({ children, className, tone = 'neutral', icon }: { children: ReactNode; className?: string; tone?: 'neutral' | 'live' | 'violet' | 'success' | 'danger'; icon?: IconName }) {
  return (
    <SmoothCapsule className={cn('pill', `pill--${tone}`, className)} capHeight={28} blur={14} tint="var(--pill-tint)">
      {icon && <Icon name={icon} size={13} />}
      <span>{children}</span>
    </SmoothCapsule>
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
}: {
  value: T
  options: Array<{ value: T; label: string; icon?: IconName }>
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <SmoothCapsule className={cn('segmented', className)} capHeight={40} blur={18} tint="var(--pill-tint)">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={cn('segmented__item', value === option.value && 'is-active')}
          onClick={() => onChange(option.value)}
          aria-pressed={value === option.value}
        >
          {option.icon && <Icon name={option.icon} size={14} />}
          {option.label}
        </button>
      ))}
    </SmoothCapsule>
  )
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName
  label: string
  size?: 'sm' | 'md' | 'lg'
  tone?: 'plain' | 'glass' | 'ink' | 'danger'
}

export function IconButton({ icon, label, size = 'md', tone = 'glass', className, ...rest }: IconButtonProps) {
  return (
    <button type="button" className={cn('icon-btn', `icon-btn--${size}`, `icon-btn--${tone}`, className)} aria-label={label} title={label} {...rest}>
      <Icon name={icon} size={size === 'sm' ? 17 : 20} />
    </button>
  )
}

export function Spinner({ className }: { className?: string }) {
  return <span className={cn('spinner', className)} aria-label={bi('加载中', 'Loading')} />
}

export function Sheet({
  open,
  title,
  eyebrow,
  onClose,
  children,
}: {
  open: boolean
  title: string
  eyebrow?: string
  onClose: () => void
  children: ReactNode
}) {
  useHardwareBack(() => {
    onClose()
    return true
  }, { enabled: open, priority: 60 })
  useEffect(() => {
    if (!open) return
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, onClose])
  if (!open) return null
  // Dialogs belong to the viewport, not to the animated screen that opened
  // them. Rendering inline would inherit its stacking context and let the
  // floating dock paint over the sheet on real devices.
  return createPortal(
    <div className="sheet-layer">
      <button type="button" className="sheet-backdrop" aria-label={bi('关闭弹窗', 'Close dialog')} onClick={onClose} />
      <section className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet__handle" aria-hidden="true" />
        <header className="sheet__header">
          <div>
            {eyebrow && <div className="eyebrow">{eyebrow}</div>}
            <h2><AccentTitle text={title} /></h2>
          </div>
          <IconButton icon="close" label={bi('关闭', 'Close')} size="sm" onClick={onClose} />
        </header>
        <div className="sheet__body">{children}</div>
      </section>
    </div>,
    document.body,
  )
}

export function ToastViewport({ toasts, onDismiss }: { toasts: ToastMessage[]; onDismiss: (id: number) => void }) {
  return createPortal(
    <div className="toast-viewport" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <button key={toast.id} type="button" className={cn('toast', toast.tone && `toast--${toast.tone}`)} onClick={() => onDismiss(toast.id)}>
          <span className="toast__dot" />
          <span>{toast.text}</span>
          <Icon name="close" size={14} />
        </button>
      ))}
    </div>,
    document.body,
  )
}

export function StatusDot({ tone = 'live' }: { tone?: 'live' | 'idle' | 'danger' }) {
  return <span className={cn('status-dot', `status-dot--${tone}`)} aria-hidden="true" />
}

export function Orb({ className }: { className?: string }) {
  return (
    <div className={cn('orb', className)} aria-hidden="true">
      <span className="orb__ring orb__ring--one" />
      <span className="orb__ring orb__ring--two" />
      <span className="orb__core" />
      <span className="orb__glint" />
    </div>
  )
}
