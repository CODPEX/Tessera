import { useEffect, useLayoutEffect, useRef, useState, type UIEvent } from 'react'
import gsap from 'gsap'
import type { BridgeInfo, Connection, ToastTone } from '../types'
import { LogoMark } from '../components/Brand'
import { Icon } from '../components/Icon'
import { AccentTitle } from '../components/ui'
import { useHardwareBack } from '../lib/hardwareBack'
import { LEGAL_DOCUMENTS, LEGAL_REVISION, type OobeLanguage } from '../legal'
import { useLanguage } from '../lib/i18n'
import { PairingScreen } from './PairingScreen'

interface OnboardingProps {
  existingConnection?: Connection | null
  existingInfo?: BridgeInfo | null
  onPaired: (connection: Connection) => void
  onFinish: (connection: Connection | null) => void
  onExit: () => void
  notify: (text: string, tone?: ToastTone) => void
}

type Stage = 'language' | 'privacy' | 'terms' | 'license' | 'welcome' | 'prepare' | 'connect' | 'ready'
type IntroPhase = 'visible' | 'leaving' | 'done'

const LANGUAGE_KEY = 'tessera.oobe.language.v1'
const CONSENT_KEY = 'tessera.oobe.consent.v1'
const CONSENT_VERSION = '2026-12-27'

const COPY = {
  zh: {
    steps: ['语言', '隐私', '服务协议', '开源许可', '欢迎', '准备', '连接', '就绪'],
    languageKicker: '欢迎使用 Tessera',
    languageTitle: '选择你的语言。',
    languageAccent: '语言。',
    languageLead: 'Tessera 会使用你选择的语言显示设置流程。',
    zhName: '简体中文',
    zhSub: '使用简体中文继续',
    enName: 'English',
    enSub: 'Continue in English',
    languageFootnote: '稍后仍然可以重新打开引导并切换语言。',
    startSetup: '开始设置',
    viewSteps: '查看连接步骤',
    next: '下一步',
    privacyKicker: '第 1 步 · 隐私保护',
    privacyTitle: '阅读用户隐私协议。',
    privacyAccent: '隐私协议。',
    privacyLead: '了解 Tessera 在本机保存什么、何时使用相机与麦克风，以及数据留在哪里。',
    agreePrivacy: '同意隐私协议并继续',
    backToPrivacy: '返回隐私协议',
    publisher: '发布方：CODPEX',
    termsKicker: '第 2 步 · 用户协议',
    termsTitle: '阅读用户服务协议。',
    termsAccent: '服务协议。',
    termsLead: '请向下阅读完整内容。阅读到末尾后即可同意并继续。',
    scrollHint: '向下滚动阅读完整协议',
    scrolledHint: '已阅读到协议末尾',
    agreeTerms: '同意并继续',
    agreedTerms: '已同意，继续',
    backToLanguage: '更换语言',
    licenseKicker: '第 3 步 · 开源许可',
    licenseTitle: '阅读 GPL 3.0 许可协议。',
    licenseAccent: '许可协议。',
    licenseLead: 'Tessera 依据 GNU GPL v3.0 授权。请阅读到末尾后同意。',
    agreeLicense: '同意 GPL 3.0 并继续',
    backToTerms: '返回用户协议',
    skip: '跳过引导',
    enter: '进入 Tessera',
    back: '返回',
    introTagline: '织光 · 连接你的桌面',
    welcomeKicker: '欢迎使用 Tessera',
    welcomeTitle: '电脑上的会话，手机上继续。',
    welcomeAccent: '继续。',
    welcomeLead: '把手机与运行 DSH 的电脑配对，就能随时查看会话、回复消息和跟进任务。',
    welcomeFootnote: '不需要注册账号。连接凭据只保存在这台手机上。',
    highlights: ['继续已有会话', '进度实时同步', '敏感操作需确认'],
    prepareKicker: '连接前准备',
    prepareTitle: '开始前，请确认。',
    prepareAccent: '确认。',
    prepareLead: 'Tessera 不创建额外账号，项目与工作区仍留在电脑上。完成以下三项即可连接。',
    checks: [
      ['电脑上的 DSH 正在运行', '保持电脑端 DSH 开启，并确认手机与电脑网络互通。'],
      ['已启用 Tessera Bridge', '在 DSH 侧栏打开 Tessera 手机桥接，配对码与网络设置都在同一个小面板里。'],
      ['选择一种连接方式', '同一 Wi-Fi 下可直接扫码；不在同一网络时，可在 DSH 或手机设备页设置 HTTPS 隧道。'],
    ],
    prepareNoteTitle: '侧栏还没有 Tessera 图标？',
    prepareNote: '请先在 DSH 的插件管理中启用 Tessera Bridge，然后在设置或左侧栏底部的「Tessera 手机桥接」中完成配对。',
    prev: '上一步',
    nextPrepare: '去连接电脑',
    connectKicker: '连接电脑',
    connectTitle: '连接你的电脑。',
    connectAccent: '电脑。',
    connectLead: '用手机扫描 DSH 侧栏 Tessera 面板里的二维码。没有相机或扫码不便时，也可以手动输入。',
    connectReplayLead: '查看这台手机当前连接的电脑与地址。',
    readyDone: '设置完成',
    readyOnline: '连接正常',
    readyPaired: '已连接到你的电脑。',
    readyPairedAccent: '电脑。',
    readyAgain: '可以继续使用了。',
    readyAgainAccent: '使用了。',
    readyLeadPaired: '已与这台手机配对。现在可以查看电脑上的会话，继续之前的工作。',
    readyLeadOnline: '仍与这台手机保持连接，可以继续查看会话或管理设备。',
    connectedDesktop: '已连接桌面',
    online: '在线',
    tokenLocal: '访问令牌只保存在这台手机上',
    workOnDesktop: '会话与工作区仍由你的电脑管理',
    finish: '进入 Tessera',
    current: '当前连接',
  },
  en: {
    steps: ['Language', 'Privacy', 'Terms', 'License', 'Welcome', 'Prepare', 'Connect', 'Ready'],
    languageKicker: 'Welcome to Tessera',
    languageTitle: 'Choose your language.',
    languageAccent: 'language.',
    languageLead: 'Tessera will use this language for the setup flow.',
    zhName: '简体中文',
    zhSub: '使用简体中文继续',
    enName: 'English',
    enSub: 'Continue in English',
    languageFootnote: 'You can reopen this guide later and change the language.',
    startSetup: 'Start setup',
    viewSteps: 'Review connection steps',
    next: 'Next',
    privacyKicker: 'Step 1 · Privacy',
    privacyTitle: 'Read the User Privacy Agreement.',
    privacyAccent: 'Privacy Agreement.',
    privacyLead: 'See what Tessera keeps on this phone, when camera or microphone access is used, and where data stays.',
    agreePrivacy: 'Agree & continue',
    backToPrivacy: 'Back',
    publisher: 'Publisher: CODPEX',
    termsKicker: 'Step 2 · Terms of Service',
    termsTitle: 'Read the User Service Agreement.',
    termsAccent: 'Service Agreement.',
    termsLead: 'Scroll through the full document. Agreement unlocks at the end.',
    scrollHint: 'Scroll down to read the full agreement',
    scrolledHint: 'You reached the end of the agreement',
    agreeTerms: 'Agree & continue',
    agreedTerms: 'Agreed · Continue',
    backToLanguage: 'Change language',
    licenseKicker: 'Step 3 · Open-source license',
    licenseTitle: 'Read the GPL 3.0 license.',
    licenseAccent: 'GPL 3.0 license.',
    licenseLead: 'Tessera is licensed under GNU GPL v3.0. Read to the end before agreeing.',
    agreeLicense: 'Agree & continue',
    backToTerms: 'Back',
    skip: 'Skip setup',
    enter: 'Open Tessera',
    back: 'Back',
    introTagline: 'Tessera · Your desktop within reach',
    welcomeKicker: 'Welcome to Tessera',
    welcomeTitle: 'Your desktop sessions, continued on your phone.',
    welcomeAccent: 'on your phone.',
    welcomeLead: 'Pair your phone with the computer running DSH to view sessions, reply, and follow tasks from anywhere.',
    welcomeFootnote: 'No account required. Connection credentials stay on this phone.',
    highlights: ['Continue sessions', 'Live progress', 'Approve sensitive tools'],
    prepareKicker: 'Before connecting',
    prepareTitle: 'Check these first.',
    prepareAccent: 'these first.',
    prepareLead: 'Tessera creates no extra account. Projects and workspaces remain on your computer.',
    checks: [
      ['DSH is running on your computer', 'Keep DSH open and make sure your phone and computer can reach each other.'],
      ['Tessera Bridge is enabled', 'Open Tessera Mobile Bridge in the DSH sidebar. Pairing and network settings live there.'],
      ['Choose a connection path', 'Scan on trusted Wi-Fi, or configure an HTTPS tunnel in DSH or the phone Device page when away.'],
    ],
    prepareNoteTitle: 'No Tessera icon in the sidebar?',
    prepareNote: 'Enable Tessera Bridge in DSH plugin settings, then open Tessera Mobile Bridge from Settings or the bottom of the sidebar.',
    prev: 'Back',
    nextPrepare: 'Connect computer',
    connectKicker: 'Connect computer',
    connectTitle: 'Connect your computer.',
    connectAccent: 'computer.',
    connectLead: 'Scan the QR code in the Tessera panel in the DSH sidebar, or enter the address and code manually.',
    connectReplayLead: 'Review the computer and address currently connected to this phone.',
    readyDone: 'Setup complete',
    readyOnline: 'Connection ready',
    readyPaired: 'Your computer is connected.',
    readyPairedAccent: 'connected.',
    readyAgain: 'You can continue using Tessera.',
    readyAgainAccent: 'using Tessera.',
    readyLeadPaired: 'is paired with this phone. You can now view sessions on your computer and continue working.',
    readyLeadOnline: 'is still connected to this phone. You can continue viewing sessions or manage devices.',
    connectedDesktop: 'Connected desktop',
    online: 'Online',
    tokenLocal: 'Access token is stored only on this phone',
    workOnDesktop: 'Sessions and workspaces remain on your computer',
    finish: 'Open Tessera',
    current: 'Current connection',
  },
} as const

function readConsent() {
  try {
    const value = JSON.parse(window.localStorage.getItem(CONSENT_KEY) || 'null')
    return value?.version === CONSENT_VERSION && value?.privacy === true && value?.terms === true && value?.gpl === true
  } catch {
    return false
  }
}

function initialLanguage(): OobeLanguage {
  try {
    return window.localStorage.getItem(LANGUAGE_KEY) === 'en' ? 'en' : 'zh'
  } catch {
    return 'zh'
  }
}

function reduceMotion() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false }
}

export function Onboarding({
  existingConnection = null,
  existingInfo = null,
  onPaired,
  onFinish,
  onExit,
  notify,
}: OnboardingProps) {
  const replay = Boolean(existingConnection)
  const { setLanguage: setGlobalLanguage } = useLanguage()
  const consented = useRef(readConsent()).current
  const [language, setLanguage] = useState<OobeLanguage>(initialLanguage)
  const [stage, setStage] = useState<Stage>(replay ? 'welcome' : 'language')
  const [paired, setPaired] = useState<Connection | null>(null)
  const [privacyAtEnd, setPrivacyAtEnd] = useState(false)
  const [termsAtEnd, setTermsAtEnd] = useState(false)
  const [gplAtEnd, setGplAtEnd] = useState(false)
  const [privacyAgreed, setPrivacyAgreed] = useState(false)
  const [termsAgreed, setTermsAgreed] = useState(false)
  const [gplAgreed, setGplAgreed] = useState(false)
  const [selectedLanguage, setSelectedLanguage] = useState<OobeLanguage | null>(null)
  const [introPhase, setIntroPhase] = useState<IntroPhase>(() => (replay || reduceMotion() ? 'done' : 'visible'))
  const bodyRef = useRef<HTMLDivElement>(null)
  const introRef = useRef<HTMLDivElement>(null)
  const documentRef = useRef<HTMLDivElement>(null)
  const linked = paired ?? existingConnection
  const hostName = paired ? new URL(paired.base).host : existingInfo?.host?.name || (language === 'zh' ? '你的桌面' : 'Your desktop')
  const t = COPY[language]

  const progressIndex = (() => {
    if (stage === 'language') return 0
    if (stage === 'privacy') return 1
    if (stage === 'terms') return 2
    if (stage === 'license') return 3
    if (stage === 'welcome') return 4
    if (stage === 'prepare') return 5
    if (stage === 'connect') return 6
    return 7
  })()

  useEffect(() => {
    if (introPhase !== 'visible' || !introRef.current) return undefined
    const context = gsap.context(() => {
      const timeline = gsap.timeline({
        defaults: { ease: 'power3.out' },
        onComplete: () => setIntroPhase('leaving'),
      })
      timeline
        .fromTo('.oobe-intro__halo', { opacity: 0, scale: 0.68 }, { opacity: 1, scale: 1, duration: 0.62 })
        .fromTo('.oobe-intro__mark', { opacity: 0, scale: 0.62, y: 18, rotation: -5 }, { opacity: 1, scale: 1, y: 0, rotation: 0, duration: 0.72, ease: 'back.out(1.55)' }, 0.04)
        .fromTo('.oobe-intro__word', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.42 }, 0.2)
        .fromTo('.oobe-intro__tagline', { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.36 }, 0.3)
        .fromTo('.oobe-intro__progress i', { scaleX: 0 }, { scaleX: 1, duration: 0.72, ease: 'power2.inOut' }, 0.22)
        .to({}, { duration: 0.22 })
    }, introRef)
    return () => context.revert()
  }, [introPhase])

  useEffect(() => {
    if (introPhase !== 'leaving' || !introRef.current) return undefined
    const tween = gsap.to(introRef.current, {
      opacity: 0,
      scale: 1.035,
      duration: 0.28,
      ease: 'power2.in',
      onComplete: () => setIntroPhase('done'),
    })
    return () => { tween.kill() }
  }, [introPhase])

  useEffect(() => {
    if (!bodyRef.current || reduceMotion()) return undefined
    const context = gsap.context(() => {
      gsap.fromTo(bodyRef.current, { opacity: 0, y: 16, scale: 0.988 }, {
        opacity: 1, y: 0, scale: 1, duration: 0.46, ease: 'power3.out',
      })
      gsap.fromTo(bodyRef.current?.querySelectorAll('[data-oobe-animate]') || [], { opacity: 0, y: 10 }, {
        opacity: 1, y: 0, duration: 0.36, stagger: 0.055, delay: 0.06, ease: 'power2.out',
      })
    }, bodyRef)
    return () => context.revert()
  }, [stage, language])

  useLayoutEffect(() => {
    if (stage !== 'privacy' && stage !== 'terms' && stage !== 'license') return undefined
    const el = documentRef.current
    if (!el) return undefined
    // Each legal document starts at its own first line. React reuses the
    // scroll container between stages, so carrying the previous document's
    // scroll position would unlock the next agreement immediately. Reset in
    // a layout effect so no rendered frame can observe the old position.
    el.scrollTop = 0
    const atEnd = el.scrollHeight <= el.clientHeight + 6
    if (stage === 'privacy') setPrivacyAtEnd(atEnd)
    else if (stage === 'terms') setTermsAtEnd(atEnd)
    else setGplAtEnd(atEnd)
    return undefined
  }, [stage, language])

  const saveLanguage = (next: OobeLanguage) => {
    setLanguage(next)
    setGlobalLanguage(next)
    try { window.localStorage.setItem(LANGUAGE_KEY, next) } catch { /* optional */ }
  }

  const selectLanguage = (next: OobeLanguage) => {
    if (selectedLanguage) return
    if (next !== language) {
      setPrivacyAgreed(false)
      setTermsAgreed(false)
      setGplAgreed(false)
      setPrivacyAtEnd(false)
      setTermsAtEnd(false)
      setGplAtEnd(false)
    }
    saveLanguage(next)
  }

  const continueFromLanguage = () => {
    if (selectedLanguage) return
    setSelectedLanguage(language)
    const delay = reduceMotion() ? 0 : 180
    window.setTimeout(() => {
      setSelectedLanguage(null)
      setStage(consented ? 'welcome' : 'privacy')
    }, delay)
  }

  const goBack = () => {
    if (introPhase !== 'done') return
    if (stage === 'privacy') setStage('language')
    else if (stage === 'terms') setStage('privacy')
    else if (stage === 'license') setStage('terms')
    else if (stage === 'welcome') setStage(consented ? 'language' : 'license')
    else if (stage === 'prepare') setStage('welcome')
    else if (stage === 'connect') setStage('prepare')
    else if (stage === 'ready') setStage('connect')
  }

  useHardwareBack(() => {
    if (introPhase !== 'done') return true
    if (stage === 'language') {
      if (replay) onExit()
      return true
    }
    goBack()
    return true
  }, { priority: 40 })

  const agreeTerms = () => {
    if (!termsAtEnd) return
    setTermsAgreed(true)
    setGplAtEnd(false)
    setStage('license')
  }

  const agreePrivacy = () => {
    if (!privacyAtEnd) return
    setPrivacyAgreed(true)
    setTermsAtEnd(false)
    setStage('terms')
  }

  const agreeLicense = () => {
    if (!gplAtEnd) return
    setGplAgreed(true)
    try {
      window.localStorage.setItem(CONSENT_KEY, JSON.stringify({
        version: CONSENT_VERSION,
        privacy: true,
        terms: true,
        gpl: true,
        language,
        agreedAt: Date.now(),
      }))
    } catch { /* consent still applies for this session */ }
    setStage('welcome')
  }

  const scrollDocument = (kind: 'privacy' | 'terms' | 'license') => (event: UIEvent<HTMLDivElement>) => {
    const el = event.currentTarget
    const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 24
    if (kind === 'privacy') setPrivacyAtEnd(atEnd)
    else if (kind === 'terms') setTermsAtEnd(atEnd)
    else setGplAtEnd(atEnd)
  }

  const introClass = introPhase === 'visible' ? ' oobe--intro' : introPhase === 'leaving' ? ' oobe--intro-leaving' : ''
  const showSkip = !['language', 'privacy', 'terms', 'license'].includes(stage)
  const legalStage = stage === 'privacy' || stage === 'terms' || stage === 'license'
  const legalAtEnd = stage === 'privacy' ? privacyAtEnd : stage === 'terms' ? termsAtEnd : gplAtEnd
  const legalAgreed = stage === 'privacy' ? privacyAgreed : stage === 'terms' ? termsAgreed : gplAgreed
  const legalKicker = stage === 'privacy' ? t.privacyKicker : stage === 'terms' ? t.termsKicker : t.licenseKicker
  const legalTitle = stage === 'privacy' ? t.privacyTitle : stage === 'terms' ? t.termsTitle : t.licenseTitle
  const legalAccent = stage === 'privacy' ? t.privacyAccent : stage === 'terms' ? t.termsAccent : t.licenseAccent
  const legalLead = stage === 'privacy' ? t.privacyLead : stage === 'terms' ? t.termsLead : t.licenseLead
  const legalAgreeLabel = stage === 'privacy' ? t.agreePrivacy : stage === 'terms' ? t.agreeTerms : t.agreeLicense
  const legalBackLabel = stage === 'privacy' ? t.backToLanguage : stage === 'terms' ? t.backToPrivacy : t.backToTerms
  const legalContent = stage === 'privacy'
    ? LEGAL_DOCUMENTS.privacy[language]
    : stage === 'terms' ? LEGAL_DOCUMENTS.terms[language] : LEGAL_DOCUMENTS.gpl[language]
  const legalBackStage: Stage = stage === 'privacy' ? 'language' : stage === 'terms' ? 'privacy' : 'terms'

  return (
    <div lang={language === 'en' ? 'en' : 'zh-CN'} className={'oobe oobe--quiet' + (language === 'en' ? ' oobe--en' : '') + (replay ? ' oobe--replay' : '') + introClass} role="main">
      {introPhase !== 'done' && (
        <div ref={introRef} className={'oobe-intro oobe-intro--gsap' + (introPhase === 'leaving' ? ' is-leaving' : '')} aria-hidden="true">
          <span className="oobe-intro__halo" />
          <span className="oobe-intro__mark"><LogoMark size={76} /></span>
          <strong className="oobe-intro__word">Tessera</strong>
          <span className="oobe-intro__tagline">{t.introTagline}</span>
          <span className="oobe-intro__progress"><i /></span>
        </div>
      )}
      <header className="oobe-top">
        <div className="oobe-top__left">
          {stage !== 'language' && (
            <button type="button" className="oobe-back" onClick={goBack} aria-label={t.back}>
              <Icon name="arrow-left" size={18} />
            </button>
          )}
          <LogoMark size={28} />
          <span className="oobe-wordmark">Tessera</span>
        </div>
        {showSkip ? (
          <button
            type="button"
            className="oobe-skip"
            onClick={() => {
              if (replay) onExit()
              else if (linked) onFinish(linked)
              else setStage('connect')
            }}
          >
            {replay ? t.back : linked ? t.enter : t.skip}
          </button>
        ) : <span className="oobe-skip oobe-skip--placeholder" />}
      </header>

      <div className="oobe-progress" aria-label={t.steps[progressIndex]}>
        {t.steps.map((label, index) => (
          <span
            key={label}
            className={'oobe-progress__segment' + (index === progressIndex ? ' is-current' : '') + (index < progressIndex ? ' is-done' : '')}
          />
        ))}
      </div>

      <div className="oobe-body" ref={bodyRef} key={stage}>
        {stage === 'language' && (
          <section className="oobe-step oobe-step--language">
            <div className="oobe-kicker" data-oobe-animate>{t.languageKicker}</div>
            <h1 className="oobe-display" data-oobe-animate>
              <AccentTitle text={t.languageTitle} accent={t.languageAccent} />
            </h1>
            <p className="oobe-lead" data-oobe-animate>{t.languageLead}</p>
            <div className="oobe-language-globe" data-oobe-animate aria-hidden="true">
              <span><Icon name="globe" size={76} strokeWidth={1.15} /></span>
            </div>
            <label className="oobe-language-select" data-oobe-animate>
              <span>{language === 'zh' ? '选择语言' : 'Select language'}</span>
              <div className="select-control select-control--large">
                <select
                  value={language}
                  disabled={Boolean(selectedLanguage)}
                  onChange={(event) => selectLanguage(event.target.value as OobeLanguage)}
                  aria-label={language === 'zh' ? '选择语言' : 'Select language'}
                >
                  <option value="zh">简体中文</option>
                  <option value="en">English</option>
                </select>
                <span className="select-control__arrow" aria-hidden="true"><Icon name="chevron-down" size={17} /></span>
              </div>
            </label>
            <div className="oobe-language-choice-note" data-oobe-animate>
              <span>{language === 'zh' ? '中文' : 'English'}</span>
              <p>{language === 'zh' ? t.zhSub : t.enSub}</p>
            </div>
            <div className="oobe-actions oobe-actions--language" data-oobe-animate>
              <button type="button" className="oobe-primary" onClick={continueFromLanguage} disabled={Boolean(selectedLanguage)}>
                <span>{t.next}</span><Icon name="arrow-right" size={18} />
              </button>
            </div>
            <p className="oobe-footnote" data-oobe-animate>{t.languageFootnote}</p>
          </section>
        )}

        {legalStage && (
          <section className={'oobe-step oobe-legal oobe-step--' + stage}>
            <div className="oobe-kicker" data-oobe-animate>{legalKicker}</div>
            <h1 className="oobe-heading oobe-heading--compact" data-oobe-animate>
              <AccentTitle text={legalTitle} accent={legalAccent} />
            </h1>
            <div className="oobe-legal__meta" data-oobe-animate>
              <strong>CODPEX</strong><span>{LEGAL_REVISION[language]}</span>
            </div>
            <p className="oobe-lead oobe-lead--compact" data-oobe-animate>{legalLead}</p>
            <div
              ref={documentRef}
              className="oobe-legal__document"
              tabIndex={0}
              onScroll={scrollDocument(stage)}
              aria-label={legalTitle}
              data-oobe-animate
            >
              <pre>{legalContent}</pre>
            </div>
            <div className={'oobe-legal__read' + (legalAtEnd ? ' is-ready' : '')} role="status">
              <Icon name={legalAtEnd ? 'check' : 'info'} size={14} />
              {legalAtEnd ? t.scrolledHint : t.scrollHint}
            </div>
            <div className="oobe-legal__actions">
              <button
                type="button"
                className="oobe-secondary"
                onClick={() => setStage(legalBackStage)}
              >
                <Icon name="arrow-left" size={15} />{legalBackLabel}
              </button>
              <button
                type="button"
                className="oobe-primary"
                disabled={!legalAtEnd}
                onClick={stage === 'privacy' ? agreePrivacy : stage === 'terms' ? agreeTerms : agreeLicense}
              >
                <span>{legalAgreed ? t.agreedTerms : legalAgreeLabel}</span><Icon name={stage === 'license' ? 'check' : 'arrow-right'} size={17} />
              </button>
            </div>
          </section>
        )}

        {stage === 'welcome' && (
          <section className="oobe-step oobe-step--welcome">
            <div className="oobe-kicker" data-oobe-animate>{t.welcomeKicker}</div>
            <h1 className="oobe-display" data-oobe-animate>
              {language === 'zh'
                ? <><span>电脑上的会话，<br />手机上</span><AccentTitle text={t.welcomeAccent} accent={t.welcomeAccent} /></>
                : <AccentTitle text={t.welcomeTitle} accent={t.welcomeAccent} />}
            </h1>
            <p className="oobe-lead" data-oobe-animate>{t.welcomeLead}</p>
            <div className="oobe-welcome-art" aria-hidden="true" data-oobe-animate>
              <div className="oobe-welcome-art__device">
                <span className="oobe-welcome-art__icon"><Icon name="monitor" size={22} /></span>
                <span className="oobe-welcome-art__label"><small>{language === 'zh' ? '电脑端' : 'Computer'}</small><strong>DeepSeek Harness</strong></span>
                <span className="oobe-welcome-art__status" />
              </div>
              <div className="oobe-welcome-art__link"><span /><i><Icon name="shield" size={12} /></i><span /></div>
              <div className="oobe-welcome-art__device">
                <span className="oobe-welcome-art__icon oobe-welcome-art__icon--brand"><LogoMark size={34} /></span>
                <span className="oobe-welcome-art__label"><small>{language === 'zh' ? '手机端' : 'Phone'}</small><strong>Tessera</strong></span>
                <span className="oobe-welcome-art__ready">{language === 'zh' ? '待连接' : 'Ready'}</span>
              </div>
            </div>
            <div className="oobe-highlights" data-oobe-animate>
              {t.highlights.map((item, index) => (
                <span key={item}><Icon name={(['message', 'wave', 'shield'] as const)[index]} size={14} />{item}</span>
              ))}
            </div>
            <div className="oobe-actions" data-oobe-animate>
              <button type="button" className="oobe-primary" onClick={() => setStage('prepare')}>
                <span>{replay ? t.viewSteps : t.startSetup}</span><Icon name="arrow-right" size={18} />
              </button>
              <p className="oobe-footnote">{t.welcomeFootnote}</p>
            </div>
          </section>
        )}

        {stage === 'prepare' && (
          <section className="oobe-step oobe-step--prepare">
            <div className="oobe-kicker" data-oobe-animate>{t.prepareKicker}</div>
            <h1 className="oobe-heading" data-oobe-animate><AccentTitle text={t.prepareTitle} accent={t.prepareAccent} /></h1>
            <p className="oobe-lead" data-oobe-animate>{t.prepareLead}</p>
            <ol className="oobe-checklist">
              {t.checks.map(([title, copy], index) => (
                <li key={title} className="oobe-check glass" data-oobe-animate>
                  <span className="oobe-check__index">0{index + 1}</span>
                  <span className="oobe-check__icon"><Icon name={(['monitor', 'layers', 'globe'] as const)[index]} size={19} /></span>
                  <div><strong>{title}</strong><p>{copy}</p></div>
                </li>
              ))}
            </ol>
            <div className="oobe-callout" data-oobe-animate>
              <Icon name="info" size={17} />
              <p><strong>{t.prepareNoteTitle}</strong>{t.prepareNote}</p>
            </div>
            <div className="oobe-actions oobe-actions--row" data-oobe-animate>
              <button type="button" className="oobe-secondary" onClick={goBack}>{t.prev}</button>
              <button type="button" className="oobe-primary" onClick={() => setStage('connect')}>
                <span>{t.nextPrepare}</span><Icon name="arrow-right" size={18} />
              </button>
            </div>
          </section>
        )}

        {stage === 'connect' && (
          <section className="oobe-step oobe-step--connect">
            <div className="oobe-kicker" data-oobe-animate>{t.connectKicker}</div>
            <h1 className="oobe-heading oobe-heading--compact" data-oobe-animate><AccentTitle text={t.connectTitle} accent={t.connectAccent} /></h1>
            <p className="oobe-lead oobe-lead--compact" data-oobe-animate>{replay ? t.connectReplayLead : t.connectLead}</p>
            {replay && linked ? (
              <div className="oobe-linked glass" data-oobe-animate>
                <span className="oobe-emblem"><LogoMark size={42} /></span>
                <div>
                  <span className="oobe-linked__status"><i />{t.current}</span>
                  <h2><AccentTitle text={hostName} accent={hostName} /></h2>
                  <p>{linked.base}</p>
                </div>
                <Icon name="check" size={20} />
              </div>
            ) : (
              <div className="oobe-pair" data-oobe-animate>
                <PairingScreen
                  embedded
                  language={language}
                  notify={notify}
                  onConnected={(next) => { onPaired(next); setPaired(next); setStage('ready') }}
                />
              </div>
            )}
            {replay && (
              <div className="oobe-actions oobe-actions--row" data-oobe-animate>
                <button type="button" className="oobe-secondary" onClick={goBack}>{t.prev}</button>
                <button type="button" className="oobe-primary" onClick={() => setStage('ready')}>
                  <span>{t.next}</span><Icon name="arrow-right" size={19} />
                </button>
              </div>
            )}
          </section>
        )}

        {stage === 'ready' && (
          <section className="oobe-step oobe-step--ready">
            <div className="oobe-kicker" data-oobe-animate>{paired ? t.readyDone : t.readyOnline}</div>
            <h1 className="oobe-heading oobe-heading--center" data-oobe-animate>
              <AccentTitle text={paired ? t.readyPaired : t.readyAgain} accent={paired ? t.readyPairedAccent : t.readyAgainAccent} />
            </h1>
            <p className="oobe-lead oobe-lead--center" data-oobe-animate>
              {hostName + ' ' + (paired ? t.readyLeadPaired : t.readyLeadOnline)}
            </p>
            <div className="oobe-ready-mark" aria-hidden="true" data-oobe-animate>
              <span className="oobe-ready-mark__check"><Icon name="check" size={28} strokeWidth={2.1} /></span>
            </div>
            <div className="oobe-ready-card glass" data-oobe-animate>
              <span className="oobe-ready-card__icon"><Icon name="devices" size={22} /></span>
              <div className="oobe-ready-card__copy"><span>{t.connectedDesktop}</span><strong>{hostName}</strong></div>
              <span className="oobe-ready-card__badge"><i />{t.online}</span>
            </div>
            <div className="oobe-ready-notes" data-oobe-animate>
              <span><Icon name="lock" size={14} />{t.tokenLocal}</span>
              <span><Icon name="folder" size={14} />{t.workOnDesktop}</span>
            </div>
            <div className="oobe-actions" data-oobe-animate>
              <button type="button" className="oobe-primary" onClick={() => onFinish(linked ?? null)}>
                <span>{t.finish}</span><Icon name="arrow-right" size={18} />
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
