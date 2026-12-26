import { useState } from 'react'
import type { BridgeInfo, Connection, ThemePreference } from '../types'
import { copyText } from '../lib/native'
import { cn, hostName, normalizeBase } from '../lib/utils'
import { LogoMark } from '../components/Brand'
import { Icon } from '../components/Icon'
import { CapsuleButton, IconButton, Sheet, Spinner } from '../components/ui'

const THEMES: Array<{ value: ThemePreference; label: string; caption: string }> = [
  { value: 'system', label: '跟随系统', caption: '随设备外观切换' },
  { value: 'light', label: '浅色', caption: '明亮、清晰' },
  { value: 'dark', label: '深色', caption: '低光、专注' },
]

interface SettingsScreenProps {
  connection: Connection
  info: BridgeInfo | null
  theme: ThemePreference
  onTheme: (theme: ThemePreference) => void
  onRefresh: () => Promise<void>
  onGuide: () => void
  onDisconnect: () => Promise<void>
  onToast: (text: string, tone?: 'default' | 'success' | 'error') => void
}

export function SettingsScreen({
  connection,
  info,
  theme,
  onTheme,
  onRefresh,
  onGuide,
  onDisconnect,
  onToast,
}: SettingsScreenProps) {
  const [scrolled, setScrolled] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [disconnectOpen, setDisconnectOpen] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)

  const host = info?.host
  const hostDisplay = hostName(host?.name || connection.deviceName || '') || '你的桌面'
  const address = normalizeBase(connection.base).replace(/^https?:\/\//, '')

  const sync = async () => {
    if (syncing) return
    setSyncing(true)
    try {
      await onRefresh()
      onToast('已与桌面同步', 'success')
    } catch (error) {
      onToast(error instanceof Error ? error.message : '同步失败，请稍后再试', 'error')
    } finally {
      setSyncing(false)
    }
  }

  const copyAddress = async () => {
    const ok = await copyText(normalizeBase(connection.base))
    onToast(ok ? '电脑地址已复制' : '复制失败，请稍后再试', ok ? 'success' : 'error')
  }

  const confirmDisconnect = async () => {
    if (disconnecting) return
    setDisconnecting(true)
    try {
      await onDisconnect()
    } catch (error) {
      onToast(error instanceof Error ? error.message : '断开连接时遇到问题', 'error')
    } finally {
      setDisconnecting(false)
    }
  }

  return (
    <div className={cn('page device-page settings-page', scrolled && 'is-scrolled')}>
      <header className="app-top astro-top">
        <span className="astro-top__title">设置</span>
        <IconButton icon="info" label="打开连接指南" size="sm" onClick={onGuide} />
      </header>

      <div className="device-scroll settings-scroll" onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 8)}>
        <section className="device-hero settings-hero">
          <div className="eyebrow"><span className="eyebrow__dot" />PREFERENCES</div>
          <h1>外观与<span className="serif">连接</span></h1>
          <p>选择显示主题，重新同步桌面状态，<br />或管理这台手机的连接。</p>
        </section>

        <section className="device-section settings-section">
          <div className="section-head section-head--compact">
            <div>
              <div className="eyebrow">APPEARANCE</div>
              <h2>外观</h2>
            </div>
            <span className="section-head__aside"><Icon name="palette" size={14} />实时生效</span>
          </div>
          <div className="theme-grid" role="group" aria-label="主题">
            {THEMES.map((item) => (
              <button key={item.value} type="button" className={cn('theme-option', theme === item.value && 'is-selected')} onClick={() => onTheme(item.value)} aria-pressed={theme === item.value}>
                <span className={cn('theme-preview', `theme-preview--${item.value}`)} aria-hidden="true">
                  <span className="theme-preview__orb" />
                  <span className="theme-preview__nav"><i /><i /><i /></span>
                  <span className="theme-preview__card" />
                  {item.value === 'system' && <span className="theme-preview__split" />}
                  {theme === item.value && <span className="theme-preview__check"><Icon name="check" size={12} /></span>}
                </span>
                <span className="theme-option__label">{item.label}</span>
                <span className="theme-option__caption">{item.caption}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="device-section settings-section">
          <div className="section-head section-head--compact">
            <div>
              <div className="eyebrow">CONNECTION</div>
              <h2>连接</h2>
            </div>
          </div>
          <div className="settings-list glass">
            <button type="button" className="settings-row" onClick={() => void copyAddress()}>
              <span className="settings-row__icon settings-row__icon--violet"><Icon name="monitor" size={18} /></span>
              <span className="settings-row__text"><strong>{hostDisplay}</strong><small>当前入口 · {address} · 点击复制</small></span>
              <Icon name="copy" size={16} />
            </button>
            <div className="settings-list__divider" />
            <button type="button" className="settings-row" onClick={() => void sync()} disabled={syncing}>
              <span className="settings-row__icon settings-row__icon--violet"><Icon name="refresh" size={18} /></span>
              <span className="settings-row__text"><strong>重新同步</strong><small>刷新会话列表、电脑与入口状态</small></span>
              {syncing ? <Spinner className="spinner--sm" /> : <Icon name="chevron-right" size={16} />}
            </button>
            <div className="settings-list__divider" />
            <button type="button" className="settings-row" onClick={onGuide}>
              <span className="settings-row__icon settings-row__icon--violet"><Icon name="sparkles" size={18} /></span>
              <span className="settings-row__text"><strong>查看连接指南</strong><small>回顾如何在电脑上开启 Tessera，以及如何访问</small></span>
              <Icon name="chevron-right" size={16} />
            </button>
          </div>
          <div className="privacy-note">
            <Icon name="shield" size={16} />
            <p>连接令牌只保存在这台手机上，每条已授权设备都使用独立令牌。不再使用某台设备时，可以在「设备」中单独移除它。</p>
          </div>
        </section>

        <section className="device-section settings-section settings-section--danger">
          <div className="section-head section-head--compact">
            <div>
              <div className="eyebrow">THIS DEVICE</div>
              <h2>这台手机</h2>
            </div>
          </div>
          <div className="settings-list glass">
            <button type="button" className="settings-row settings-row--danger" onClick={() => setDisconnectOpen(true)}>
              <span className="settings-row__icon settings-row__icon--rose"><Icon name="logout" size={18} /></span>
              <span className="settings-row__text"><strong>断开并忘记这台电脑</strong><small>撤销当前设备的访问令牌，返回配对页</small></span>
              <Icon name="chevron-right" size={16} />
            </button>
          </div>
          <div className="settings-signoff">
            <LogoMark size={22} />
            <span>Tessera <i>织光</i></span>
            <small>设置只保存在本机</small>
          </div>
        </section>
      </div>

      <Sheet open={disconnectOpen} title="要断开这台电脑吗？" eyebrow="DISCONNECT" onClose={() => !disconnecting && setDisconnectOpen(false)}>
        <div className="confirm-visual"><LogoMark size={44} /><span className="confirm-visual__slash" /></div>
        <p className="sheet-lead sheet-lead--center">Tessera 会撤销当前设备的访问令牌并清除本机保存的连接信息。电脑上正在运行的任务不会受到影响。</p>
        <div className="sheet-actions">
          <CapsuleButton variant="soft" size="lg" block onClick={() => setDisconnectOpen(false)} disabled={disconnecting}>保持连接</CapsuleButton>
          <CapsuleButton variant="danger" size="lg" block icon="logout" onClick={() => void confirmDisconnect()} busy={disconnecting}>断开并返回</CapsuleButton>
        </div>
      </Sheet>
    </div>
  )
}
