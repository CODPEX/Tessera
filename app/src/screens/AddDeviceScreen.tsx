import type { Connection } from '../types'
import { IconButton } from '../components/ui'
import { Icon } from '../components/Icon'
import { PairingScreen } from './PairingScreen'

/** Pair another desktop without disturbing the ones already saved. */
export function AddDeviceScreen({
  onConnected,
  onCancel,
  notify,
}: {
  onConnected: (connection: Connection) => void
  onCancel: () => void
  notify: (text: string, tone?: 'default' | 'success' | 'error') => void
}) {
  return (
    <div className="page add-device-page">
      <header className="app-top astro-top add-device-top">
        <div className="add-device-top__lead">
          <IconButton icon="arrow-left" label="返回当前设备" size="sm" onClick={onCancel} />
          <span className="astro-top__title">添加设备</span>
        </div>
        <span className="eyebrow">NEW DESKTOP</span>
      </header>
      <div className="add-device-scroll">
        <section className="add-device-intro">
          <div className="eyebrow"><span className="add-device-intro__dot" />PAIR ANOTHER DESKTOP</div>
          <h1>再连接一台<span className="text-gradient">桌面。</span></h1>
          <p>在另一台电脑上打开 DSH 的 Tessera 配对页，把地址和八位配对码带到这里。配对成功后，手机会自动切换过去。</p>
        </section>
        <div className="oobe-pair add-device-form">
          <PairingScreen embedded onConnected={onConnected} notify={notify} />
        </div>
        <p className="add-device-note"><Icon name="shield" size={14} />每台电脑都有独立的访问令牌，现有设备不会被替换或断开。</p>
      </div>
    </div>
  )
}
