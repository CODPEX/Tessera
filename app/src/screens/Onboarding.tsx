import { useState } from 'react'
import type { BridgeInfo, Connection, ToastTone } from '../types'
import { LogoMark } from '../components/Brand'
import { Icon } from '../components/Icon'
import { useHardwareBack } from '../lib/hardwareBack'
import { PairingScreen } from './PairingScreen'

interface OnboardingProps {
  /** Present when the user reopens the guide from Settings. */
  existingConnection?: Connection | null
  existingInfo?: BridgeInfo | null
  onPaired: (connection: Connection) => void
  onFinish: (connection: Connection | null) => void
  onExit: () => void
  notify: (text: string, tone?: ToastTone) => void
}

const STEPS = ['欢迎', '准备', '连接', '就绪']

const CHECKS = [
  {
    icon: 'monitor' as const,
    title: '电脑上的 DSH 正在运行',
    copy: '保持电脑端 DSH 开启，并确认手机与电脑网络互通。',
  },
  {
    icon: 'layers' as const,
    title: '已启用 Tessera Bridge',
    copy: '在 DSH 的插件管理中启用 Tessera Bridge，配对页会显示二维码。',
  },
  {
    icon: 'globe' as const,
    title: '选择一种连接方式',
    copy: '同一 Wi-Fi 下可直接扫码；不在同一网络时，请先在电脑端开启公网入口。',
  },
]

export function Onboarding({
  existingConnection = null,
  existingInfo = null,
  onPaired,
  onFinish,
  onExit,
  notify,
}: OnboardingProps) {
  const replay = Boolean(existingConnection)
  const [step, setStep] = useState(0)
  const [paired, setPaired] = useState<Connection | null>(null)
  const linked = paired ?? existingConnection
  const hostName = paired
    ? new URL(paired.base).host
    : existingInfo?.host?.name || '你的桌面'

  const goBack = () => setStep((value) => Math.max(0, value - 1))

  useHardwareBack(() => {
    if (step > 0) {
      goBack()
      return true
    }
    if (replay) {
      onExit()
      return true
    }
    return false
  }, { priority: 40 })

  return (
    <div className={`oobe oobe--quiet${replay ? ' oobe--replay' : ''}`} role="main">
      <header className="oobe-top">
        <div className="oobe-top__left">
          {step > 0 && (
            <button type="button" className="oobe-back" onClick={goBack} aria-label="上一步">
              <Icon name="arrow-left" size={18} />
            </button>
          )}
          <LogoMark size={28} />
          <span className="oobe-wordmark">Tessera</span>
        </div>
        <button
          type="button"
          className="oobe-skip"
          onClick={() => {
            if (replay) onExit()
            else if (linked) onFinish(linked)
            else setStep(2)
          }}
        >
          {replay ? '返回' : linked ? '进入 Tessera' : '跳过引导'}
        </button>
      </header>

      <div className="oobe-progress" aria-label={`引导进度：${STEPS[step]}，第 ${step + 1} / ${STEPS.length} 步`}>
        {STEPS.map((label, index) => (
          <span
            key={label}
            className={`oobe-progress__segment${index === step ? ' is-current' : ''}${index < step ? ' is-done' : ''}`}
          />
        ))}
      </div>

      <div className="oobe-body" key={step}>
        {step === 0 && (
          <section className="oobe-step oobe-step--welcome">
            <div className="oobe-welcome-art" aria-hidden="true">
              <div className="oobe-welcome-art__device">
                <span className="oobe-welcome-art__icon"><Icon name="monitor" size={22} /></span>
                <span className="oobe-welcome-art__label"><small>电脑端</small><strong>DeepSeek Harness</strong></span>
                <span className="oobe-welcome-art__status" />
              </div>
              <div className="oobe-welcome-art__link"><span /><i><Icon name="shield" size={12} /></i><span /></div>
              <div className="oobe-welcome-art__device">
                <span className="oobe-welcome-art__icon oobe-welcome-art__icon--brand"><LogoMark size={34} /></span>
                <span className="oobe-welcome-art__label"><small>手机端</small><strong>Tessera</strong></span>
                <span className="oobe-welcome-art__ready">待连接</span>
              </div>
            </div>

            <div className="oobe-kicker">欢迎使用 Tessera</div>
            <h1 className="oobe-display">电脑上的会话，<br />手机上继续。</h1>
            <p className="oobe-lead">把手机与运行 DSH 的电脑配对，就能随时查看会话、回复消息和跟进任务。</p>
            <div className="oobe-highlights" aria-label="使用说明">
              <span><Icon name="message" size={14} />继续已有会话</span>
              <span><Icon name="wave" size={14} />进度实时同步</span>
              <span><Icon name="shield" size={14} />敏感操作需确认</span>
            </div>

            <div className="oobe-actions">
              <button type="button" className="oobe-primary" onClick={() => setStep(1)}>
                <span>{replay ? '查看连接步骤' : '开始设置'}</span><Icon name="arrow-right" size={18} />
              </button>
              <p className="oobe-footnote">不需要注册账号。连接凭据只保存在这台手机上。</p>
            </div>
          </section>
        )}

        {step === 1 && (
          <section className="oobe-step oobe-step--prepare">
            <div className="oobe-kicker">连接前准备</div>
            <h1 className="oobe-heading">开始前，请确认。</h1>
            <p className="oobe-lead">Tessera 不创建额外账号，项目与工作区仍留在电脑上。完成以下三项即可连接。</p>

            <ol className="oobe-checklist">
              {CHECKS.map((item, index) => (
                <li key={item.title} className="oobe-check glass">
                  <span className="oobe-check__index">0{index + 1}</span>
                  <span className="oobe-check__icon"><Icon name={item.icon} size={19} /></span>
                  <div>
                    <strong>{item.title}</strong>
                    <p>{item.copy}</p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="oobe-callout">
              <Icon name="info" size={17} />
              <p><strong>没有找到「Tessera 配对」？</strong>请先在 DSH 的插件管理中启用 Tessera Bridge。首次安装步骤见项目 README。</p>
            </div>

            <div className="oobe-actions oobe-actions--row">
              <button type="button" className="oobe-secondary" onClick={goBack}>上一步</button>
              <button type="button" className="oobe-primary" onClick={() => setStep(2)}>
                <span>去连接电脑</span><Icon name="arrow-right" size={18} />
              </button>
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="oobe-step oobe-step--connect">
            <div className="oobe-kicker">连接电脑</div>
            <h1 className="oobe-heading oobe-heading--compact">连接你的电脑。</h1>
            <p className="oobe-lead oobe-lead--compact">{replay ? '查看这台手机当前连接的电脑与地址。' : '用手机扫描电脑配对页上的二维码。没有相机或扫码不便时，也可以手动输入。'}</p>

            {replay && linked ? (
              <div className="oobe-linked glass">
                <span className="oobe-emblem"><LogoMark size={42} /></span>
                <div>
                  <span className="oobe-linked__status"><i />当前连接</span>
                  <h2>{hostName}</h2>
                  <p>{linked.base}</p>
                </div>
                <Icon name="check" size={20} />
              </div>
            ) : (
              <div className="oobe-pair">
                <PairingScreen
                  embedded
                  notify={notify}
                  onConnected={(next) => {
                    onPaired(next)
                    setPaired(next)
                    setStep(3)
                  }}
                />
              </div>
            )}

            {replay && (
              <div className="oobe-actions oobe-actions--row">
                <button type="button" className="oobe-secondary" onClick={goBack}>上一步</button>
                <button type="button" className="oobe-primary" onClick={() => setStep(3)}>
                  <span>下一步</span><Icon name="arrow-right" size={19} />
                </button>
              </div>
            )}
          </section>
        )}

        {step === 3 && (
          <section className="oobe-step oobe-step--ready">
            <div className="oobe-ready-mark" aria-hidden="true"><span className="oobe-ready-mark__check"><Icon name="check" size={28} strokeWidth={2.1} /></span></div>
            <div className="oobe-kicker">{paired ? '设置完成' : '连接正常'}</div>
            <h1 className="oobe-heading oobe-heading--center">{paired ? '已连接到你的电脑。' : '可以继续使用了。'}</h1>
            <p className="oobe-lead oobe-lead--center">
              {paired
                ? `${hostName} 已与这台手机配对。现在可以查看电脑上的会话，继续之前的工作。`
                : `这台手机仍与 ${hostName} 保持连接，可以继续查看会话或管理设备。`}
            </p>

            <div className="oobe-ready-card glass">
              <span className="oobe-ready-card__icon"><Icon name="devices" size={22} /></span>
              <div className="oobe-ready-card__copy">
                <span>已连接桌面</span>
                <strong>{hostName}</strong>
              </div>
              <span className="oobe-ready-card__badge"><i />在线</span>
            </div>

            <div className="oobe-ready-notes">
              <span><Icon name="lock" size={14} />访问令牌只保存在这台手机上</span>
              <span><Icon name="folder" size={14} />会话与工作区仍由你的电脑管理</span>
            </div>

            <div className="oobe-actions">
              <button
                type="button"
                className="oobe-primary"
                onClick={() => onFinish(linked ?? null)}
              >
                <span>进入 Tessera</span><Icon name="arrow-right" size={18} />
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
