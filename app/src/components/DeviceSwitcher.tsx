import { connectionKey } from '../lib/api'
import { cn, platformLabel } from '../lib/utils'
import { useTr } from '../lib/i18n'
import type { BridgeInfo, Connection } from '../types'
import { Icon } from './Icon'
import { CapsuleButton, Sheet, Spinner } from './ui'

function endpointLabel(base: string) {
  try {
    const url = new URL(base)
    return `${url.host}${url.pathname.replace(/\/+$/, '') || ''}`
  } catch {
    return base.replace(/^https?:\/\//, '')
  }
}

function isPrivateEndpoint(base: string) {
  try {
    const host = new URL(base).hostname
    return host === 'localhost' || host === '127.0.0.1' || host === '::1'
      || /^10\./.test(host) || /^192\.168\./.test(host)
      || /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  } catch {
    return true
  }
}

/**
 * A one-tap desktop switcher. Every saved desktop is its own bridge identity
 * and token; changing rows never means exposing one desktop's session to
 * another. The active host is enriched with live bridge metadata.
 */
export function DeviceSwitcher({
  open,
  devices,
  active,
  info,
  online = true,
  checking = false,
  latencyMs = null,
  switchingKey,
  onClose,
  onSwitch,
  onAdd,
  onManage,
}: {
  open: boolean
  devices: Connection[]
  active: Connection | null
  info: BridgeInfo | null
  online?: boolean
  checking?: boolean
  latencyMs?: number | null
  switchingKey: string | null
  onClose: () => void
  onSwitch: (target: Connection) => void
  onAdd: () => void
  onManage: () => void
}) {
  const t = useTr()
  const activeKey = active ? connectionKey(active) : ''
  const activeStatus = checking ? t('检测中', 'Checking') : !online ? t('当前离线', 'Offline') : latencyMs != null ? t(`在线 · ${latencyMs} ms`, `Online · ${latencyMs} ms`) : t('在线', 'Online')
  const titleOf = (device: Connection, index: number) => {
    if (active && connectionKey(device) === activeKey) return info?.host?.name?.trim() || device.hostName?.trim() || t('我的桌面', 'My desktop')
    return device.hostName?.trim() || t(`已配对的桌面 ${String(index + 1).padStart(2, '0')}`, `Paired desktop ${String(index + 1).padStart(2, '0')}`)
  }

  return (
    <Sheet open={open} title={t('切换设备', 'Switch device')} eyebrow="YOUR DESKTOPS" onClose={onClose}>
      <div className="device-switcher__intro">
        <p>{t('轻触一台电脑，立即接续它的会话。', 'Tap a computer to continue its sessions.')}<br />{t('各台桌面的工作区与连接凭据彼此独立。', 'Workspaces and credentials stay separate for every desktop.')}</p>
        <span className="device-switcher__tally">{devices.length}<small> {t('台已保存', 'saved')}</small></span>
      </div>

      <div className="device-switcher__list" role="list" aria-label={t('已保存的桌面', 'Saved desktops')}>
        {devices.map((device, index) => {
          const key = connectionKey(device)
          const current = Boolean(active) && key === activeKey
          const busy = switchingKey === key
          const name = titleOf(device, index)
          const platform = current ? (info?.host?.platform || device.platform) : device.platform
          const privateEndpoint = isPrivateEndpoint(device.base)
          return (
            <button
              key={key}
              type="button"
              role="listitem"
              className={cn('device-switcher__row', current && 'is-active', current && !online && !checking && 'is-offline', busy && 'is-switching')}
              disabled={Boolean(switchingKey)}
              aria-current={current ? 'true' : undefined}
              aria-label={current ? t(`${name}，${activeStatus}`, `${name}, ${activeStatus}`) : t(`切换到 ${name}`, `Switch to ${name}`)}
              onClick={() => onSwitch(device)}
            >
              <span className="device-switcher__icon" aria-hidden="true">
                <Icon name="monitor" size={21} strokeWidth={1.55} />
                {current && <i />}
              </span>
              <span className="device-switcher__text">
                <span className="device-switcher__name">
                  <strong>{name}</strong>
                  {current && <em className={cn(!online && !checking && 'is-offline')}>{activeStatus}</em>}
                </span>
                <small className="device-switcher__endpoint">
                  <Icon name={privateEndpoint ? 'wifi' : 'globe'} size={11} />
                  <span>{endpointLabel(device.base)}</span>
                </small>
                {platform && <small className="device-switcher__platform">{platformLabel(platform, true)}{current && info?.host?.bridgeVersion ? ` · Bridge ${info.host.bridgeVersion}` : ''}</small>}
              </span>
              <span className="device-switcher__trailing" aria-hidden="true">
                {busy ? <Spinner className="spinner--sm" /> : current ? (
                  <span className="device-switcher__check"><Icon name="check" size={14} strokeWidth={2} /></span>
                ) : (
                  <span className="device-switcher__go">{t('切换', 'Switch')} <Icon name="chevron-right" size={13} /></span>
                )}
              </span>
            </button>
          )
        })}
      </div>

      <CapsuleButton block icon="plus" variant="soft" className="device-switcher__add" onClick={onAdd} disabled={Boolean(switchingKey)}>
        {t('添加另一台电脑', 'Add another computer')}
      </CapsuleButton>
      <button type="button" className="device-switcher__manage" onClick={onManage}>
        <span><Icon name="sliders" size={14} />{t('管理当前桌面的连接与授权', 'Manage this desktop’s connection and access')}</span>
        <Icon name="chevron-right" size={14} />
      </button>
    </Sheet>
  )
}
