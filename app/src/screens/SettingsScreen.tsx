import { useState } from 'react'
import type { BridgeInfo, Connection, ThemePreference } from '../types'
import { APP_VERSION, BRIDGE_PROTOCOL, BRIDGE_VERSION } from '../lib/appMeta'
import { useLanguage, useTr, type UiLanguage } from '../lib/i18n'
import { copyText } from '../lib/native'
import { cn, hostName, normalizeBase } from '../lib/utils'
import { LogoMark } from '../components/Brand'
import { Icon } from '../components/Icon'
import { AccentTitle, CapsuleButton, Sheet, Spinner } from '../components/ui'

const THEMES: Array<{ value: ThemePreference; label: Record<UiLanguage, string>; caption: Record<UiLanguage, string>; icon: 'palette' | 'sun' | 'moon' }> = [
  { value: 'system', label: { zh: '跟随系统', en: 'System' }, caption: { zh: '随设备外观自动切换', en: 'Matches this device automatically' }, icon: 'palette' },
  { value: 'light', label: { zh: '浅色', en: 'Light' }, caption: { zh: '明亮、清晰，适合日间', en: 'Bright and clear for daytime' }, icon: 'sun' },
  { value: 'dark', label: { zh: '深色', en: 'Dark' }, caption: { zh: '低光、专注，适合夜间', en: 'Calm and focused for low light' }, icon: 'moon' },
]

interface SettingsScreenProps {
  connection: Connection
  info: BridgeInfo | null
  online?: boolean
  checking?: boolean
  latencyMs?: number | null
  theme: ThemePreference
  onTheme: (theme: ThemePreference) => void
  onRefresh: () => Promise<void>
  onOpenDevice: () => void
  onDisconnect: () => Promise<void>
  onToast: (text: string, tone?: 'default' | 'success' | 'error') => void
}

export function SettingsScreen({ connection, info, online = true, checking = false, latencyMs = null, theme, onTheme, onRefresh, onOpenDevice, onDisconnect, onToast }: SettingsScreenProps) {
  const t = useTr()
  const { language, setLanguage } = useLanguage()
  const [scrolled, setScrolled] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [disconnectOpen, setDisconnectOpen] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)

  const host = info?.host
  const hostDisplay = hostName(host?.name || connection.hostName || '') || t('你的桌面', 'Your desktop')
  const address = normalizeBase(connection.base).replace(/^https?:\/\//, '')
  const currentTheme = THEMES.find((item) => item.value === theme) || THEMES[0]
  const bridgeVersion = host?.bridgeVersion || BRIDGE_VERSION
  const isRemote = /^https:/i.test(connection.base)
  const entryMode = isRemote ? t('HTTPS 公网入口', 'HTTPS public entry') : t('局域网直连', 'LAN direct')
  const bridgeStatus = checking ? t('检测中', 'Checking') : !online ? t('离线', 'Offline') : t(`在线${latencyMs != null ? ` · ${latencyMs} ms` : ''}`, `Online${latencyMs != null ? ` · ${latencyMs} ms` : ''}`)

  const sync = async () => {
    if (syncing) return
    setSyncing(true)
    try {
      await onRefresh()
      onToast(t('已与桌面同步', 'Synced with your desktop'), 'success')
    } catch (error) {
      onToast(error instanceof Error ? error.message : t('同步失败，请稍后再试', 'Sync failed. Try again shortly.'), 'error')
    } finally {
      setSyncing(false)
    }
  }

  const copyAddress = async () => {
    const ok = await copyText(normalizeBase(connection.base))
    onToast(ok ? t('电脑地址已复制', 'Computer address copied') : t('复制失败，请稍后再试', 'Copy failed. Try again shortly.'), ok ? 'success' : 'error')
  }

  const confirmDisconnect = async () => {
    if (disconnecting) return
    setDisconnecting(true)
    try {
      await onDisconnect()
    } catch (error) {
      onToast(error instanceof Error ? error.message : t('断开连接时遇到问题', 'Could not disconnect'), 'error')
    } finally {
      setDisconnecting(false)
    }
  }

  const copyDiagnostics = async () => {
    const diagnostic = language === 'en'
      ? [`Tessera ${APP_VERSION}`, `Settings · Theme ${currentTheme.label.en}`, `Connection ${entryMode}`, `Desktop Tessera Bridge ${bridgeVersion}`, `Desktop ${hostDisplay}`, `Entry ${address || 'unknown'}`]
      : [`Tessera ${APP_VERSION}`, `设置页 · 主题 ${currentTheme.label.zh}`, `连接方式 ${entryMode}`, `桌面端 Tessera Bridge ${bridgeVersion}`, `桌面 ${hostDisplay}`, `入口 ${address || '未知'}`]
    const ok = await copyText(diagnostic.join('\n'))
    onToast(ok ? t('诊断信息已复制，不包含访问令牌', 'Diagnostics copied without access tokens') : t('复制失败，请稍后再试', 'Copy failed. Try again shortly.'), ok ? 'success' : 'error')
  }

  return (
    <div className={cn('page device-page settings-page', scrolled && 'is-scrolled')} lang={language === 'en' ? 'en' : 'zh-CN'}>
      <header className="app-top astro-top">
        <span className="astro-top__title">{t('设置', 'Settings')}</span>
      </header>

      <div className="device-scroll settings-scroll" onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 8)}>
        <section className="device-hero settings-hero">
          <div className="eyebrow"><span className="eyebrow__dot" />PREFERENCES</div>
          <h1><AccentTitle text={t('外观与连接', 'Appearance and connection')} accent={t('连接', 'connection')} /></h1>
          <p>{t('调整显示主题，管理桌面入口，', 'Tune appearance, manage desktop access,')}<br />{t('以及这台手机的连接与授权。', 'and control this phone’s connection and permissions.')}</p>
        </section>

        <section className="device-section settings-section">
          <div className="section-head section-head--compact">
            <div>
              <div className="eyebrow">APPEARANCE</div>
              <h2><AccentTitle text={t('外观', 'Appearance')} accent={t('外观', 'Appearance')} /></h2>
            </div>
            <span className="section-head__aside"><Icon name="palette" size={14} />{t('实时生效', 'Live')}</span>
          </div>
          <div className="settings-theme-card glass">
            <div className="settings-theme-options" role="group" aria-label={t('主题', 'Theme')}>
              {THEMES.map((item) => (
                <button key={item.value} type="button" className={cn('settings-theme-option', theme === item.value && 'is-selected')} onClick={() => onTheme(item.value)} aria-pressed={theme === item.value}>
                  <span className="settings-theme-option__icon"><Icon name={item.icon} size={17} /></span>
                  <span>{item.label[language]}</span>
                </button>
              ))}
            </div>
            <div className="settings-theme-status">
              <span><strong>{currentTheme.label[language]}</strong><small>{currentTheme.caption[language]}</small></span>
              <em><i />{t('实时生效', 'Live')}</em>
            </div>
          </div>
        </section>

        <section className="device-section settings-section">
          <div className="section-head section-head--compact">
            <div>
              <div className="eyebrow">LANGUAGE</div>
              <h2><AccentTitle text={t('语言', 'Language')} accent={t('语言', 'Language')} /></h2>
            </div>
          </div>
          <div className="settings-language-card glass">
            <div className="settings-language-card__head">
              <span className="settings-row__icon settings-row__icon--violet"><Icon name="globe" size={18} /></span>
              <span><strong>{t('应用语言', 'App language')}</strong><small>{t('切换后，整个应用立即使用所选语言。', 'The entire app switches immediately.')}</small></span>
            </div>
            <label className="select-control select-control--large settings-language-control">
              <select value={language} onChange={(event) => setLanguage(event.target.value as UiLanguage)} aria-label={t('选择应用语言', 'Choose app language')}>
                <option value="zh">简体中文</option>
                <option value="en">English</option>
              </select>
              <span className="select-control__arrow" aria-hidden="true"><Icon name="chevron-down" size={17} /></span>
            </label>
          </div>
        </section>

        <section className="device-section settings-section">
          <div className="section-head section-head--compact">
            <div>
              <div className="eyebrow">CONNECTION</div>
              <h2><AccentTitle text={t('连接', 'Connection')} accent={t('连接', 'Connection')} /></h2>
            </div>
          </div>
          <div className="settings-list glass">
            <button type="button" className="settings-row" onClick={() => void copyAddress()}>
              <span className="settings-row__icon settings-row__icon--violet"><Icon name="monitor" size={18} /></span>
              <span className="settings-row__text"><strong>{hostDisplay}</strong><small>{bridgeStatus} · {address} · {t('点击复制', 'Tap to copy')}</small></span>
              <Icon name="copy" size={16} />
            </button>
            <div className="settings-list__divider" />
            <button type="button" className="settings-row" onClick={() => void sync()} disabled={syncing}>
              <span className="settings-row__icon settings-row__icon--violet"><Icon name="refresh" size={18} /></span>
              <span className="settings-row__text"><strong>{t('重新同步', 'Sync again')}</strong><small>{t('刷新会话列表、电脑与入口状态', 'Refresh sessions, desktop, and entry status')}</small></span>
              {syncing ? <Spinner className="spinner--sm" /> : <Icon name="chevron-right" size={16} />}
            </button>
            <div className="settings-list__divider" />
            <button type="button" className="settings-row" onClick={onOpenDevice}>
              <span className="settings-row__icon settings-row__icon--violet"><Icon name="globe" size={18} /></span>
              <span className="settings-row__text"><strong>{t('设备与公网入口', 'Devices and public entry')}</strong><small>{t('管理授权设备、内网穿透和远程入口', 'Manage trusted devices, tunnels, and remote access')}</small></span>
              <Icon name="chevron-right" size={16} />
            </button>
          </div>
          <div className="privacy-note">
            <Icon name="shield" size={16} />
            <p>{t('连接令牌只保存在这台手机上，每条已授权设备都使用独立令牌。不再使用某台设备时，可以在「设备」中单独移除它。', 'Access tokens stay on this phone, and every trusted device has its own token. Remove unused devices from Devices.')}</p>
          </div>
        </section>

        <section className="device-section settings-section">
          <div className="section-head section-head--compact">
            <div>
              <div className="eyebrow">APP &amp; DIAGNOSTICS</div>
              <h2><AccentTitle text={t('应用信息', 'App info')} accent={t('信息', 'info')} /></h2>
            </div>
          </div>
          <div className="settings-list glass">
            <div className="settings-row settings-row--static">
              <span className="settings-row__icon settings-row__icon--violet"><Icon name="phone" size={18} /></span>
              <span className="settings-row__text"><strong>Tessera v{APP_VERSION}</strong><small>{t('桌面端', 'Desktop')} Bridge {bridgeVersion} · {t('协议', 'Protocol')} {BRIDGE_PROTOCOL}</small></span>
              <span className="settings-version-tag">{isRemote ? 'HTTPS' : 'LOCAL'}</span>
            </div>
            <div className="settings-list__divider" />
            <button type="button" className="settings-row" onClick={() => void copyDiagnostics()}>
              <span className="settings-row__icon settings-row__icon--violet"><Icon name="copy" size={18} /></span>
              <span className="settings-row__text"><strong>{t('复制诊断信息', 'Copy diagnostics')}</strong><small>{t('复制版本、主题与入口状态，不包含访问令牌', 'Copy versions, theme, and entry status without tokens')}</small></span>
              <Icon name="copy" size={16} />
            </button>
          </div>
          <div className="privacy-note">
            <Icon name="info" size={16} />
            <p>{t('Tessera 以 GPL-3.0-only 发布。当前设置与连接凭据只保存在本机。', 'Tessera is released under GPL-3.0-only. Settings and credentials stay on this device.')}</p>
          </div>
        </section>

        <section className="device-section settings-section settings-section--danger">
          <div className="section-head section-head--compact">
            <div>
              <div className="eyebrow">THIS DEVICE</div>
              <h2><AccentTitle text={t('这台手机', 'This phone')} accent={t('手机', 'phone')} /></h2>
            </div>
          </div>
          <div className="settings-list glass">
            <button type="button" className="settings-row settings-row--danger" onClick={() => setDisconnectOpen(true)}>
              <span className="settings-row__icon settings-row__icon--rose"><Icon name="logout" size={18} /></span>
              <span className="settings-row__text"><strong>{t('断开并忘记这台电脑', 'Disconnect and forget this computer')}</strong><small>{t('撤销当前设备的访问令牌，返回配对页', 'Revoke this device’s token and return to pairing')}</small></span>
              <Icon name="chevron-right" size={16} />
            </button>
          </div>
          <div className="settings-signoff">
            <LogoMark size={22} />
            <span>Tessera <i>{t('织光', 'Tessera')}</i></span>
            <small>{t('设置只保存在本机', 'Settings stay on this device')}</small>
          </div>
        </section>
      </div>

      <Sheet open={disconnectOpen} title={t('要断开这台电脑吗？', 'Disconnect this computer?')} eyebrow="DISCONNECT" onClose={() => !disconnecting && setDisconnectOpen(false)}>
        <div className="confirm-visual"><LogoMark size={44} /><span className="confirm-visual__slash" /></div>
        <p className="sheet-lead sheet-lead--center">{t('Tessera 会撤销当前设备的访问令牌并清除本机保存的连接信息。电脑上正在运行的任务不会受到影响。', 'Tessera will revoke this device token and clear the saved connection on this phone. Tasks already running on your computer are unaffected.')}</p>
        <div className="sheet-actions">
          <CapsuleButton variant="soft" size="lg" block onClick={() => setDisconnectOpen(false)} disabled={disconnecting}>{t('保持连接', 'Stay connected')}</CapsuleButton>
          <CapsuleButton variant="danger" size="lg" block icon="logout" onClick={() => void confirmDisconnect()} busy={disconnecting}>{t('断开并返回', 'Disconnect')}</CapsuleButton>
        </div>
      </Sheet>
    </div>
  )
}
