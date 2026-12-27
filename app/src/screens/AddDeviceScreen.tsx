import type { Connection } from '../types'
import { AccentTitle, IconButton } from '../components/ui'
import { Icon } from '../components/Icon'
import { useLanguage, useTr } from '../lib/i18n'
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
  const t = useTr()
  const { language } = useLanguage()
  return (
    <div className="page add-device-page">
      <header className="app-top astro-top add-device-top">
        <div className="add-device-top__lead">
          <IconButton icon="arrow-left" label={t('返回当前设备', 'Back to current device')} size="sm" onClick={onCancel} />
          <span className="astro-top__title">{t('添加设备', 'Add device')}</span>
        </div>
        <span className="eyebrow">NEW DESKTOP</span>
      </header>
      <div className="add-device-scroll">
        <section className="add-device-intro">
          <div className="eyebrow"><span className="add-device-intro__dot" />PAIR ANOTHER DESKTOP</div>
          <h1><AccentTitle text={t('再连接一台桌面。', 'Connect another desktop.')} accent={t('桌面。', 'desktop.')} /></h1>
          <p>{t('在另一台电脑的 DSH 设置或侧栏底部打开「Tessera 手机桥接」，把地址和八位配对码带到这里。配对成功后，手机可以立即切换过去。', 'Open Tessera Mobile Bridge in DSH Settings or at the bottom of the sidebar on another computer, then scan its QR code or enter the address and pairing code here. The phone can switch to it immediately after pairing.')}</p>
        </section>
        <div className="oobe-pair add-device-form">
          <PairingScreen embedded language={language} onConnected={onConnected} notify={notify} />
        </div>
        <p className="add-device-note"><Icon name="shield" size={14} />{t('每台电脑都有独立的访问令牌，现有设备不会被替换或断开。', 'Every computer has its own access token. Existing devices are never replaced or disconnected.')}</p>
      </div>
    </div>
  )
}
