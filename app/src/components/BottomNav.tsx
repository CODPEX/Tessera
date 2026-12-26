import { cn } from '../lib/utils'
import { Icon } from './Icon'

export type AppTab = 'home' | 'device' | 'settings' | 'about'

const TABS: { id: AppTab; label: string; icon: 'message' | 'devices' | 'settings' | 'info' }[] = [
  { id: 'home', label: '会话', icon: 'message' },
  { id: 'device', label: '设备', icon: 'devices' },
  { id: 'settings', label: '设置', icon: 'settings' },
  { id: 'about', label: '关于', icon: 'info' },
]

/**
 * The floating console at the foot of every screen: a quiet live-status pill
 * for the desktop, one round utility action, then four flat, typographic tabs.
 * Its proportions keep a compact floating navigation rhythm.
 */
export function BottomNav({
  tab,
  onTab,
  activeCount,
  hostName,
  onRefresh,
  refreshing = false,
}: {
  tab: AppTab
  onTab: (tab: AppTab) => void
  activeCount: number
  hostName?: string
  onRefresh?: () => void
  refreshing?: boolean
}) {
  const deskName = hostName?.trim() || '我的桌面'
  return (
    <div className="bottom-nav-wrap astro-dock">
      <div className="astro-dock__status">
        <button
          type="button"
          className="astro-desk-pill"
          onClick={() => onTab('device')}
          aria-label={`${deskName}，${activeCount > 0 ? `${activeCount} 个任务进行中` : '已连接'}，查看设备`}
        >
          <span className={cn('astro-desk-pill__dot', activeCount > 0 && 'is-working')} aria-hidden="true" />
          <span className="astro-desk-pill__name">{deskName}</span>
          {activeCount > 0 ? (
            <span className="astro-desk-pill__count" aria-hidden="true">
              <span className="astro-desk-pill__meter"><i /><i /><i /></span>
              {activeCount}
            </span>
          ) : (
            <span className="astro-desk-pill__live">在线</span>
          )}
          <Icon name="chevron-right" size={15} />
        </button>
        <button
          type="button"
          className={cn('astro-dock__round', refreshing && 'is-refreshing')}
          onClick={onRefresh}
          disabled={!onRefresh || refreshing}
          aria-label="刷新电脑状态"
        >
          <Icon name="refresh" size={20} />
        </button>
      </div>

      <nav className="astro-tabs" aria-label="主导航">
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
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
