import { cn } from '../lib/utils'
import { Icon } from './Icon'
import { useTr } from '../lib/i18n'

export type AppTab = 'home' | 'device' | 'settings' | 'about'

const TABS: { id: AppTab; zh: string; en: string; icon: 'message' | 'devices' | 'settings' | 'info' }[] = [
  { id: 'home', zh: '会话', en: 'Chats', icon: 'message' },
  { id: 'device', zh: '设备', en: 'Devices', icon: 'devices' },
  { id: 'settings', zh: '设置', en: 'Settings', icon: 'settings' },
  { id: 'about', zh: '关于', en: 'About', icon: 'info' },
]

/**
 * The floating console at the foot of every screen: a quiet live-status pill
 * for the desktop, one round utility action, then four flat, typographic tabs.
 * Its proportions keep a compact floating navigation rhythm.
 */
export function BottomNav({
  tab,
  onTab,
  onDeskPill,
  activeCount,
  hostName,
  online = true,
  checking = false,
  latencyMs = null,
  onRefresh,
  refreshing = false,
}: {
  tab: AppTab
  onTab: (tab: AppTab) => void
  onDeskPill?: () => void
  activeCount: number
  hostName?: string
  online?: boolean
  checking?: boolean
  latencyMs?: number | null
  onRefresh?: () => void
  refreshing?: boolean
}) {
  const t = useTr()
  const deskName = hostName?.trim() || t('我的桌面', 'My desktop')
  const statusText = checking ? t('检测中', 'Checking') : !online ? t('离线', 'Offline') : t('在线', 'Online')
  const statusDetail = !checking && online && latencyMs != null ? ` · ${latencyMs} ms` : ''
  return (
    <div className="bottom-nav-wrap astro-dock">
      <div className="astro-dock__status">
        <button
          type="button"
          className="astro-desk-pill"
          onClick={() => (onDeskPill ? onDeskPill() : onTab('device'))}
          aria-label={t(`${deskName}，${statusText}${statusDetail}，切换设备`, `${deskName}, ${statusText}${statusDetail}, switch device`)}
        >
          <span className={cn('astro-desk-pill__dot', online && activeCount > 0 && 'is-working', !online && !checking && 'is-offline', checking && 'is-checking')} aria-hidden="true" />
          <span className="astro-desk-pill__name">{deskName}</span>
          {checking ? (
            <span className="astro-desk-pill__live">{t('检测中', 'Checking')}</span>
          ) : !online ? (
            <span className="astro-desk-pill__live astro-desk-pill__live--offline">{t('离线', 'Offline')}</span>
          ) : activeCount > 0 ? (
            <span className="astro-desk-pill__count" aria-hidden="true">
              <span className="astro-desk-pill__meter"><i /><i /><i /></span>
              {activeCount}
            </span>
          ) : (
            <span className="astro-desk-pill__live">{t('在线', 'Online')}</span>
          )}
          {!checking && online && latencyMs != null && <span className="astro-desk-pill__latency">{latencyMs} ms</span>}
          <Icon name="chevron-right" size={15} />
        </button>
        <button
          type="button"
          className={cn('astro-dock__round', refreshing && 'is-refreshing')}
          onClick={onRefresh}
          disabled={!onRefresh || refreshing}
          aria-label={t('刷新电脑状态', 'Refresh desktop status')}
        >
          <Icon name="refresh" size={20} />
        </button>
      </div>

      <nav className="astro-tabs" aria-label={t('主导航', 'Main navigation')}>
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={cn('astro-tab', tab === item.id && 'is-active')}
            onClick={() => onTab(item.id)}
            aria-current={tab === item.id ? 'page' : undefined}
          >
            <span className="astro-tab__icon">
              <Icon name={item.icon} size={22} strokeWidth={1.55} />
              {item.id === 'home' && activeCount > 0 && <span className="astro-tab__badge">{activeCount}</span>}
            </span>
            <span>{t(item.zh, item.en)}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
