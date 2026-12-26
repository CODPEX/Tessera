import { useState } from 'react'
import type { BridgeInfo, Connection } from '../types'
import { APP_VERSION, BRIDGE_PROTOCOL } from '../lib/appMeta'
import { copyText } from '../lib/native'
import { cn, hostName, platformLabel } from '../lib/utils'
import { LogoMark } from '../components/Brand'
import { Icon } from '../components/Icon'
import { IconButton } from '../components/ui'

interface AboutScreenProps {
  connection: Connection
  info: BridgeInfo | null
  onGuide: () => void
  onToast: (text: string, tone?: 'default' | 'success' | 'error') => void
}

const CAPABILITIES = [
  { icon: 'message' as const, title: '会话同步', text: '查看电脑上的 DSH 会话，发送消息并实时跟随回复。' },
  { icon: 'wave' as const, title: '实时引导', text: '在任务进行中插话引导，也可以随时停止当前执行。' },
  { icon: 'folder' as const, title: '工作区选择', text: '新建会话时，直接选用电脑端已注册的 DSH 工作区。' },
  { icon: 'globe' as const, title: '远程连接', text: '同一 Wi-Fi 下直连，或经 HTTPS 隧道从移动网络访问。' },
]

export function AboutScreen({ connection, info, onGuide, onToast }: AboutScreenProps) {
  const [scrolled, setScrolled] = useState(false)
  const host = info?.host
  const hostDisplay = hostName(host?.name || connection.deviceName || '') || '这台电脑'
  const bridgeVersion = host?.bridgeVersion || BRIDGE_PROTOCOL
  const platform = host?.platform ? platformLabel(host.platform, true) : '桌面端'
  const isRemote = /^https:/i.test(connection.base)
  const mode = isRemote ? 'HTTPS 远程入口' : '局域网直连'

  const copyDiagnostics = async () => {
    const diagnostic = [
      `Tessera ${APP_VERSION}`,
      `桌面端 Tessera Bridge ${bridgeVersion}`,
      `桌面系统 ${host?.platform || 'unknown'}`,
      `连接方式 ${mode}`,
      `设备 ${connection.deviceName || 'Android'}`,
    ].join('\n')
    const ok = await copyText(diagnostic)
    onToast(ok ? '诊断信息已复制，不包含访问令牌' : '复制失败，请稍后再试', ok ? 'success' : 'error')
  }

  return (
    <div className={cn('page device-page about-page', scrolled && 'is-scrolled')}>
      <header className="app-top astro-top">
        <span className="astro-top__title">关于</span>
        <IconButton icon="copy" label="复制诊断信息" size="sm" onClick={() => void copyDiagnostics()} />
      </header>

      <div className="device-scroll about-scroll" onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 8)}>
        <section className="about-hero">
          <div className="about-hero__mark" aria-hidden="true"><LogoMark size={42} /></div>
          <div className="eyebrow"><span className="eyebrow__dot" />ABOUT TESSERA</div>
          <h1>Tessera<span className="about-hero__cjk">织光</span></h1>
          <p>在手机上，继续电脑里的 DSH 会话。</p>
        </section>

        <section className="about-identity glass" aria-label="当前连接">
          <div className="about-identity__top">
            <div>
              <small>已连接的桌面</small>
              <strong>{hostDisplay}</strong>
            </div>
            <span className="about-identity__status"><i />在线</span>
          </div>
          <div className="about-identity__facts">
            <div><small>手机端</small><strong>v{APP_VERSION}</strong></div>
            <div><small>桌面端</small><strong>v{bridgeVersion}</strong></div>
            <div><small>运行平台</small><strong>{platform}</strong></div>
          </div>
          <div className="about-identity__mode">
            <span><Icon name={isRemote ? 'globe' : 'wifi'} size={14} />{mode}</span>
            <span>协议 {BRIDGE_PROTOCOL}</span>
          </div>
        </section>

        <section className="device-section about-section">
          <div className="section-head section-head--compact">
            <div>
              <div className="eyebrow">WHAT IT DOES</div>
              <h2>能做<span className="serif">什么</span></h2>
            </div>
          </div>
          <div className="about-features glass">
            {CAPABILITIES.map((item, index) => (
              <div key={item.title} className="about-feature">
                <span className="about-feature__icon"><Icon name={item.icon} size={19} /></span>
                <span className="about-feature__text"><strong>{item.title}</strong><small>{item.text}</small></span>
                {index < CAPABILITIES.length - 1 && <span className="about-feature__rule" aria-hidden="true" />}
              </div>
            ))}
          </div>
        </section>

        <section className="device-section about-section">
          <div className="section-head section-head--compact">
            <div>
              <div className="eyebrow">CRAFT &amp; PRIVACY</div>
              <h2>设计与<span className="serif">隐私</span></h2>
            </div>
          </div>
          <div className="about-craft glass">
            <div className="about-craft__row">
              <span>界面字体</span>
              <p><strong>OPPO Sans 4.0</strong> · 正文与控件</p>
            </div>
            <div className="about-craft__row">
              <span>展示大字</span>
              <p><strong>阿里妈妈数黑体</strong> · 标题与品牌字</p>
            </div>
            <div className="about-craft__row">
              <span>形体与动效</span>
              <p>以 Smooth Capsule 的连续曲率塑造导航与控件，信息层级、留白与动效均由 Tessera 自有 CSS 设计。</p>
            </div>
            <div className="about-craft__row">
              <span>运行方式</span>
              <p>Tauri 2 · React · 桌面桥接插件 Tessera Bridge for DSH</p>
            </div>
          </div>
          <div className="about-privacy glass">
            <span className="about-privacy__icon"><Icon name="shield" size={20} /></span>
            <div>
              <strong>内容留在你的电脑</strong>
              <p>会话、工作区与模型调用都在 DSH 桌面完成。手机只保存本设备的连接令牌，公网访问仍需通过设备令牌认证。</p>
            </div>
          </div>
        </section>

        <section className="device-section about-section">
          <button type="button" className="about-guide glass" onClick={onGuide}>
            <span className="about-guide__icon"><Icon name="sparkles" size={19} /></span>
            <span><strong>查看连接指南</strong><small>从电脑端开启插件，到手机配对访问</small></span>
            <Icon name="arrow-right" size={17} />
          </button>
          <footer className="about-signoff">
            <span>Tessera <i>织光</i></span>
            <small>Version {APP_VERSION} · Bridge {BRIDGE_PROTOCOL}</small>
          </footer>
        </section>
      </div>
    </div>
  )
}
