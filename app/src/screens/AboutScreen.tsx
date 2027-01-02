import { useState } from 'react'
import type { BridgeInfo, Connection } from '../types'
import { APP_VERSION, BRIDGE_PROTOCOL, BRIDGE_VERSION } from '../lib/appMeta'
import { copyText } from '../lib/native'
import { useTr } from '../lib/i18n'
import { cn, hostName, platformLabel } from '../lib/utils'
import { LogoMark } from '../components/Brand'
import { Icon } from '../components/Icon'
import { AccentTitle, IconButton } from '../components/ui'

interface AboutScreenProps {
  connection: Connection
  info: BridgeInfo | null
  online?: boolean
  latencyMs?: number | null
  onToast: (text: string, tone?: 'default' | 'success' | 'error') => void
}

const CAPABILITIES = [
  { icon: 'message' as const, zh: '会话同步', en: 'Session sync', zhText: '查看电脑上的 DSH 会话，发送消息并实时跟随回复。', enText: 'Browse DSH sessions, send messages, and follow replies in real time.' },
  { icon: 'wave' as const, zh: '实时引导', en: 'Live steering', zhText: '在任务进行中插话引导，也可以随时停止当前执行。', enText: 'Guide a running task or stop the current turn at any time.' },
  { icon: 'folder' as const, zh: '工作区选择', en: 'Workspace picker', zhText: '新建会话时，直接选用电脑端已注册的 DSH 工作区。', enText: 'Choose a registered DSH workspace when starting a session.' },
  { icon: 'globe' as const, zh: '远程连接', en: 'Remote access', zhText: '同一 Wi-Fi 下直连，或经 HTTPS 隧道从移动网络访问。', enText: 'Connect on trusted Wi-Fi or through an HTTPS tunnel from anywhere.' },
]

export function AboutScreen({ connection, info, online = true, latencyMs = null, onToast }: AboutScreenProps) {
  const t = useTr()
  const [scrolled, setScrolled] = useState(false)
  const host = info?.host
  const hostDisplay = hostName(host?.name || connection.hostName || '') || t('这台电脑', 'This computer')
  const bridgeVersion = host?.bridgeVersion || BRIDGE_VERSION
  const platform = host?.platform ? platformLabel(host.platform, true) : '桌面端'
  const isRemote = /^https:/i.test(connection.base)
  const mode = isRemote ? t('HTTPS 远程入口', 'HTTPS remote entry') : t('局域网直连', 'LAN direct')

  const copyDiagnostics = async () => {
    const diagnostic = t('', '') === '' ? (t('中文', 'English') === '中文' ? [
      `Tessera ${APP_VERSION}`,
      `桌面端 Tessera Bridge ${bridgeVersion}`,
      `桌面系统 ${host?.platform || 'unknown'}`,
      `连接方式 ${mode}`,
      `设备 ${connection.deviceName || 'Android'}`,
    ] : [
      `Tessera ${APP_VERSION}`,
      `Desktop Tessera Bridge ${bridgeVersion}`,
      `Desktop platform ${host?.platform || 'unknown'}`,
      `Connection ${mode}`,
      `Device ${connection.deviceName || 'Android'}`,
    ]).join('\n') : ''
    const ok = await copyText(diagnostic)
    onToast(ok ? t('诊断信息已复制，不包含访问令牌', 'Diagnostics copied without access tokens') : t('复制失败，请稍后再试', 'Copy failed. Try again shortly.'), ok ? 'success' : 'error')
  }

  return (
    <div className={cn('page device-page about-page', scrolled && 'is-scrolled')}>
      <header className="app-top astro-top">
        <span className="astro-top__title">{t('关于', 'About')}</span>
        <IconButton icon="copy" label={t('复制诊断信息', 'Copy diagnostics')} size="sm" onClick={() => void copyDiagnostics()} />
      </header>

      <div className="device-scroll about-scroll" onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 8)}>
        <section className="about-hero">
          <div className="about-hero__mark" aria-hidden="true"><LogoMark size={42} /></div>
          <div className="eyebrow"><span className="eyebrow__dot" />ABOUT TESSERA</div>
          <h1><AccentTitle text={t('Tessera织光', 'Tessera')} accent={t('织光', 'Tessera')} /></h1>
          <p>{t('在手机上，继续电脑里的 DSH 会话。', 'Continue your DSH sessions from your phone.')}</p>
        </section>

        <section className="about-identity glass" aria-label="当前连接">
          <div className="about-identity__top">
            <div>
              <small>{t('已连接的桌面', 'Connected desktop')}</small>
              <strong>{hostDisplay}</strong>
            </div>
            <span className={cn('about-identity__status', !online && 'is-offline')}><i />{online ? t(`在线${latencyMs != null ? ` · ${latencyMs} ms` : ''}`, `Online${latencyMs != null ? ` · ${latencyMs} ms` : ''}`) : t('离线', 'Offline')}</span>
          </div>
          <div className="about-identity__facts">
            <div><small>{t('手机端', 'Phone')}</small><strong>v{APP_VERSION}</strong></div>
            <div><small>{t('桌面端', 'Desktop')}</small><strong>v{bridgeVersion}</strong></div>
            <div><small>{t('运行平台', 'Platform')}</small><strong>{platform}</strong></div>
          </div>
          <div className="about-identity__mode">
            <span><Icon name={isRemote ? 'globe' : 'wifi'} size={14} />{mode}</span>
            <span>{t('协议', 'Protocol')} {BRIDGE_PROTOCOL}</span>
          </div>
        </section>

        <section className="device-section about-section">
          <div className="section-head section-head--compact">
            <div>
              <div className="eyebrow">WHAT IT DOES</div>
              <h2><AccentTitle text={t('能做什么', 'What it does')} accent={t('什么', 'does')} /></h2>
            </div>
          </div>
          <div className="about-features glass">
            {CAPABILITIES.map((item, index) => (
              <div key={item.zh} className="about-feature">
                <span className="about-feature__icon"><Icon name={item.icon} size={19} /></span>
                <span className="about-feature__text"><strong>{t(item.zh, item.en)}</strong><small>{t(item.zhText, item.enText)}</small></span>
                {index < CAPABILITIES.length - 1 && <span className="about-feature__rule" aria-hidden="true" />}
              </div>
            ))}
          </div>
        </section>

        <section className="device-section about-section">
          <footer className="about-signoff">
            <span>Tessera <i>织光</i></span>
            <small>Version {APP_VERSION} · Bridge {BRIDGE_PROTOCOL}</small>
          </footer>
        </section>
      </div>
    </div>
  )
}
