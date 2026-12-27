import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { SmoothCapsule } from '@claralight-design/smooth-capsule'
import { checkHealth, isDemo, pairDevice, toTesseraError } from '../lib/api'
import { readClipboardInvitation } from '../lib/native'
import { cn, normalizeBase, normalizeCode, parseInvitation } from '../lib/utils'
import type { Connection } from '../types'
import type { OobeLanguage } from '../legal'
import { Brand, LogoMark } from '../components/Brand'
import { Icon } from '../components/Icon'
import { QrScanner } from '../components/QrScanner'
import { AccentTitle, CapsuleButton, Orb, Sheet } from '../components/ui'

interface PairingScreenProps {
  onConnected: (connection: Connection) => void
  notify: (text: string, tone?: 'default' | 'success' | 'error') => void
  /** Renders only the pairing form, for the guided first-run flow. */
  embedded?: boolean
  language?: OobeLanguage
}

function detectDevice() {
  if (isDemo) return { name: 'Xiaomi 15 Pro', platform: 'android' }
  const ua = navigator.userAgent
  const android = ua.match(/Android[^;]*;\s*([^;)]+?)(?:\s+Build\/|\))/i)?.[1]?.trim()
  const iphone = /iPhone/i.test(ua)
  return {
    name: android && android.length < 32 ? android : iphone ? 'iPhone' : '我的 Tessera 手机',
    platform: /Android/i.test(ua) ? 'android' : iphone ? 'ios' : /Windows/i.test(ua) ? 'windows' : 'web',
  }
}

export function PairingScreen({ onConnected, notify, embedded = false, language = 'zh' }: PairingScreenProps) {
  const en = language === 'en'
  const [base, setBase] = useState(() => {
    if (isDemo) return 'http://192.168.1.42:8787/tessera'
    try {
      return localStorage.getItem('tessera.lastBase') || ''
    } catch {
      return ''
    }
  })
  const [code, setCode] = useState(isDemo ? '7K2M9QXA' : '')
  const [busy, setBusy] = useState(false)
  const [pasting, setPasting] = useState(false)
  const [error, setError] = useState('')
  const [helpOpen, setHelpOpen] = useState(false)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [scannedInvitation, setScannedInvitation] = useState<{ base: string; code: string } | null>(null)
  const [connectError, setConnectError] = useState('')
  const [manualEntry, setManualEntry] = useState(!embedded)
  const [focused, setFocused] = useState<'base' | 'code' | null>(null)
  const codeInput = useRef<HTMLInputElement>(null)
  const pairAttempt = useRef(0)
  const device = useMemo(detectDevice, [])
  const codeChars = code.padEnd(8, ' ').slice(0, 8).split('')

  const absorbInvitation = (raw: string): boolean => {
    const invitation = parseInvitation(raw)
    if (!invitation) return false
    setBase(invitation.base)
    setCode(invitation.code)
    setError('')
    setFocused(null)
    return true
  }

  useEffect(() => {
    if (!scannerOpen || !busy) return undefined
    const interrupted = () => {
      pairAttempt.current += 1
      setBusy(false)
      setConnectError(en ? 'The connection was interrupted. Restore Wi-Fi or mobile data, confirm the desktop tunnel is online, then try again.' : '网络连接中断了。请恢复 Wi-Fi 或移动网络，确认电脑端隧道仍在线，然后重试。')
    }
    window.addEventListener('offline', interrupted)
    return () => window.removeEventListener('offline', interrupted)
  }, [scannerOpen, busy])

  const smartPaste = async () => {
    setPasting(true)
    const raw = await readClipboardInvitation()
    setPasting(false)
    if (!raw.trim()) {
      notify(en ? 'Clipboard is empty. Copy the pairing invitation first.' : '剪贴板是空的，先复制电脑上的配对邀请吧', 'default')
      return
    }
    if (absorbInvitation(raw)) {
      notify(en ? 'Tessera invitation recognized and filled in.' : '已识别 Tessera 邀请，正在填入电脑地址与配对码', 'success')
      return
    }
    const pure = normalizeCode(raw.trim())
    if (pure.length === 8 && !/\s/.test(raw.trim().slice(0, 9)) && /^[A-Za-z0-9\s-]+$/.test(raw.trim())) {
      setCode(pure)
      setError('')
      notify(en ? 'Eight-character pairing code pasted.' : '已粘贴八位配对码', 'success')
      return
    }
    notify(en ? 'No pairing invitation found. Try pasting just the code.' : '没有识别到配对邀请，试试把配对码粘贴到输入框', 'error')
  }

  const connectPairing = async (rawBase: string, rawCode: string, source: 'manual' | 'scan') => {
    const attempt = ++pairAttempt.current
    setBusy(true)
    setError('')
    if (source === 'scan') setConnectError('')
    try {
      const url = normalizeBase(rawBase)
      await checkHealth(url)
      const result = await pairDevice(url, rawCode, device.name, device.platform)
      if (attempt !== pairAttempt.current) return
      try {
        localStorage.setItem('tessera.lastBase', url)
      } catch {
        /* private storage is optional */
      }
      onConnected({
        base: url,
        token: result.token,
        deviceName: result.device?.name || device.name,
        deviceId: result.device?.id,
        hostName: result.host?.name,
        platform: result.host?.platform,
      })
    } catch (rawError) {
      if (attempt !== pairAttempt.current) return
      const err = toTesseraError(rawError)
      const networkInterrupted = ['BRIDGE_UNREACHABLE', 'NETWORK_ERROR'].includes(err.code) || /连接|网络|超时|中断|无法连接/.test(err.message)
      const message = networkInterrupted
        ? (en ? 'The connection was interrupted. Check that the phone and computer can reach each other, or that the HTTPS tunnel is online, then try again.' : '连接中断了。请确认手机与电脑仍在同一网络，或电脑端公网隧道已恢复在线，然后重试。')
        : err.message
      if (source === 'scan') setConnectError(message)
      else setError(message)
    } finally {
      if (attempt === pairAttempt.current) setBusy(false)
    }
  }

  const acceptScan = (raw: string): boolean => {
    const invitation = parseInvitation(raw)
    if (!invitation) return false
    setBase(invitation.base)
    setCode(invitation.code)
    setError('')
    setFocused(null)
    setScannedInvitation(invitation)
    setConnectError('')
    setScannerOpen(true)
    void connectPairing(invitation.base, invitation.code, 'scan')
    return true
  }

  const submit = async (event?: FormEvent) => {
    event?.preventDefault()
    if (busy) return
    setError('')
    const url = normalizeBase(base)
    if (!url) {
      setError(en ? 'Enter the address shown in the desktop pairing panel.' : '请填写电脑配对页上显示的地址。')
      setFocused('base')
      return
    }
    if (!/^https?:\/\/[^\s/?#]+/i.test(url)) {
      setError(en ? 'That address is not valid. Paste the full address from the desktop panel.' : '电脑地址的格式好像不太对，请粘贴电脑配对页上的完整地址。')
      setFocused('base')
      return
    }
    if (code.length !== 8) {
      setError(en ? 'The pairing code must contain eight characters.' : '配对码有八位字符，请对照电脑上的配对页检查一下。')
      setFocused('code')
      codeInput.current?.focus()
      return
    }
    await connectPairing(url, code, 'manual')
  }

  return (
    <main className={embedded ? 'pair-page pair-page--embedded' : 'pair-page'}>
      {!embedded && (
        <>
          <div className="pair-aurora" aria-hidden="true">
            <span className="pair-aurora__one" />
            <span className="pair-aurora__two" />
            <span className="pair-aurora__three" />
          </div>
          <div className="pair-grain" aria-hidden="true" />

          <header className="pair-top">
            <Brand />
            <div className="pair-top__badge">
              <span className="pair-top__pulse" />
              DSH 远程终端
            </div>
          </header>

          <section className="pair-hero">
            <div className="pair-hero__copy">
              <div className="eyebrow pair-hero__eyebrow"><span />在手机上继续电脑里的 DSH 会话</div>
              <h1>把灵感，<br />握在<span className="title-accent">掌心</span>。</h1>
              <p>在手机上，继续电脑里的每一次创造。<br className="pair-hero__br" />你的 DSH 智能体，随时在线。</p>
            </div>
            <div className="pair-stage" aria-hidden="true">
              <div className="pair-stage__orbit pair-stage__orbit--outer" />
              <div className="pair-stage__orbit pair-stage__orbit--inner" />
              <Orb />
              <div className="pair-stage__chip pair-stage__chip--top">
                <span className="pair-stage__chip-icon"><Icon name="bolt" size={13} /></span>
                实时流式
              </div>
              <div className="pair-stage__chip pair-stage__chip--bottom">
                <span className="pair-stage__chip-icon pair-stage__chip-icon--phone"><Icon name="phone" size={13} /></span>
                掌心掌控
              </div>
              <div className="pair-stage__node pair-stage__node--one" />
              <div className="pair-stage__node pair-stage__node--two" />
            </div>
          </section>
        </>
      )}

      <form className={cn('pair-card glass', embedded && 'pair-card--oobe', embedded && !manualEntry && 'pair-card--scan-first')} onSubmit={submit} noValidate>
        <div className="pair-card__glow" aria-hidden="true" />
        {embedded && !manualEntry ? (
          <div className="oobe-scan">
            <div className="oobe-scan__visual" aria-hidden="true">
              <span className="oobe-scan__corner oobe-scan__corner--tl" />
              <span className="oobe-scan__corner oobe-scan__corner--tr" />
              <span className="oobe-scan__corner oobe-scan__corner--bl" />
              <span className="oobe-scan__corner oobe-scan__corner--br" />
              <span className="oobe-scan__tile"><Icon name="qr" size={42} strokeWidth={1.55} /></span>
            </div>
            <div className="oobe-scan__copy">
              <h2><AccentTitle text={en ? 'Scan the desktop QR code' : '扫描电脑上的二维码'} accent={en ? 'QR code' : '二维码'} /></h2>
              <p>{en ? 'Open Tessera Mobile Bridge in DSH Settings or at the bottom of the sidebar, then place the full QR code inside the frame.' : '在电脑上打开 DSH 设置或左侧栏底部的「Tessera 手机桥接」，将二维码完整放入取景框。'}</p>
            </div>
            <button type="button" className="oobe-primary oobe-primary--scan" onClick={() => setScannerOpen(true)}>
              <Icon name="qr" size={19} /><span>{en ? 'Scan to pair' : '扫码配对'}</span><Icon name="arrow-right" size={18} />
            </button>
            <p className="oobe-scan__privacy"><Icon name="shield" size={13} />{en ? 'Decoded on this phone. Frames are never uploaded or saved.' : '二维码仅在本机解析，不上传或保存画面'}</p>
            <button type="button" className="oobe-scan__manual" onClick={() => setManualEntry(true)}>
              {en ? 'Enter address and code manually' : '手动输入地址与配对码'}<Icon name="arrow-right" size={13} />
            </button>
          </div>
        ) : (
          <>
            {embedded ? (
              <div className="oobe-manual-bar">
                <button type="button" className="oobe-manual-bar__back" onClick={() => { setManualEntry(false); setError('') }}>
                  <Icon name="arrow-left" size={15} />{en ? 'Back to scanner' : '返回扫码'}
                </button>
                <button type="button" className="oobe-manual-bar__paste" onClick={smartPaste} disabled={pasting}>
                  {pasting ? <span className="spinner spinner--xs" /> : <Icon name="clipboard" size={14} />}{en ? 'Paste invitation' : '粘贴邀请'}
                </button>
              </div>
            ) : (
              <div className="pair-card__head">
                <div>
                  <div className="eyebrow">PAIR YOUR DESKTOP</div>
                  <h2><AccentTitle text={en ? 'Connect your computer' : '连接你的电脑'} accent={en ? 'computer' : '电脑'} /></h2>
                </div>
                <button type="button" className="pair-card__paste" onClick={smartPaste} disabled={pasting}>
                  {pasting ? <span className="spinner spinner--xs" /> : <Icon name="clipboard" size={15} />}
                  {en ? 'Smart paste' : '智能粘贴'}
                </button>
              </div>
            )}

            {!embedded && (
              <>
                <button type="button" className="pair-scan" onClick={() => setScannerOpen(true)}>
                  <span className="pair-scan__icon"><Icon name="qr" size={19} /></span>
                  <span className="pair-scan__copy">
                    <strong>{en ? 'Scan to add a computer' : '扫码添加电脑'}</strong>
                    <small>{en ? 'Scan the QR code in the DSH sidebar Tessera panel' : '扫描 DSH 侧栏 Tessera 面板里的二维码，自动填写'}</small>
                  </span>
                  <span className="pair-scan__arrow"><Icon name="arrow-right" size={16} /></span>
                </button>
                <div className="pair-manual"><span />{en ? 'or enter manually' : '或手动输入'}<span /></div>
              </>
            )}

        {(!embedded || manualEntry) && <><div className="pair-field">
          <label htmlFor="bridge-base">{en ? 'Computer address' : '电脑地址'} <span>LAN / HTTPS</span></label>
          <div className={cn('pair-input', focused === 'base' && 'is-focused', error && !base && 'has-error')}>
            <Icon name="globe" size={18} />
            <input
              id="bridge-base"
              value={base}
              onChange={(event) => {
                const value = event.target.value
                if (!absorbInvitation(value)) setBase(value)
                setError('')
              }}
              onFocus={() => setFocused('base')}
              onBlur={() => setFocused(null)}
              placeholder={en ? 'LAN or HTTPS public address' : '输入局域网地址或 HTTPS 公网地址'}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              inputMode="url"
              enterKeyHint="next"
            />
            {base && (
              <button type="button" className="pair-input__clear" onClick={() => { setBase(''); setError('') }} aria-label={en ? 'Clear computer address' : '清空电脑地址'}>
                <Icon name="close" size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="pair-field">
          <div className="pair-field__label">
            <label htmlFor="pair-code">{en ? 'Eight-character code' : '八位配对码'} <span>Pairing code</span></label>
            <span className="pair-field__live"><span className="status-dot status-dot--live" />{en ? 'First connection only' : '仅用于首次连接'}</span>
          </div>
          <div
            className={cn('code-field', focused === 'code' && 'is-focused')}
            role="group"
            aria-label={en ? 'Eight-character pairing code' : '八位配对码'}
            onClick={() => codeInput.current?.focus()}
          >
            {codeChars.map((char, index) => (
              <span
                key={index}
                className={cn('code-cell', char.trim() && 'is-filled', index === code.length && focused === 'code' && 'is-cursor', index === 4 && 'code-cell--gap')}
              >
                {char.trim()}
              </span>
            ))}
            <input
              ref={codeInput}
              id="pair-code"
              className="code-field__input"
              value={code}
              onChange={(event) => {
                if (absorbInvitation(event.target.value)) return
                setCode(normalizeCode(event.target.value))
                setError('')
                setFocused('code')
              }}
              onFocus={() => setFocused('code')}
              onBlur={() => setFocused(null)}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="one-time-code"
              enterKeyHint="go"
              inputMode="text"
            />
          </div>
          <p className="pair-field__hint">{en ? 'Open Tessera Mobile Bridge in the DSH sidebar to find both values.' : '打开电脑 DSH 侧栏的 Tessera 手机桥接，即可找到这两项信息。'}</p>
        </div>

        <div className={cn('form-error', error && 'is-visible')} role="alert">
          <Icon name="alert" size={15} />
          <span>{error || ' '}</span>
        </div>

        <CapsuleButton type="submit" variant="primary" size="xl" block busy={busy} iconAfter="arrow-right" className="pair-submit">
          {busy ? (en ? 'Connecting…' : '正在与电脑握手…') : (en ? 'Connect' : '开启连接')}
        </CapsuleButton></>}

        {!embedded && <div className="pair-card__foot">
          <span><Icon name="lock" size={12} />{en ? 'Token stays on this device' : '连接令牌仅保存在此设备'}</span>
          <button type="button" onClick={() => setHelpOpen(true)}>{en ? 'How to connect?' : '如何连接？'}<Icon name="arrow-right" size={12} /></button>
        </div>}
          </>
        )}
      </form>

      {!embedded && (
        <footer className="pair-footer">
          <div className="pair-footer__features">
            <SmoothCapsule className="pair-footer__pill" capHeight={30} blur={12} tint="var(--pill-tint)"><Icon name="globe" size={13} />局域网 / 公网</SmoothCapsule>
            <SmoothCapsule className="pair-footer__pill" capHeight={30} blur={12} tint="var(--pill-tint)"><Icon name="wave" size={13} />实时流式回应</SmoothCapsule>
            <SmoothCapsule className="pair-footer__pill" capHeight={30} blur={12} tint="var(--pill-tint)"><Icon name="shield" size={13} />设备令牌认证</SmoothCapsule>
          </div>
          <div className="pair-footer__sign"><LogoMark size={16} /><span>Tessera <i>·</i> 织光，把桌面带到掌心</span></div>
        </footer>
      )}

      <Sheet open={helpOpen} title="三步，让灵感随行" eyebrow="QUICK START" onClose={() => setHelpOpen(false)}>
        <ol className="how-list">
          <li>
            <span className="how-list__num">01</span>
            <div><h3>在电脑上启用 Tessera 插件</h3><p>打开 DSH，在插件里启用 Tessera Bridge，然后点击设置或左侧栏底部的「Tessera 手机桥接」。</p></div>
          </li>
          <li>
            <span className="how-list__num">02</span>
            <div><h3>扫描电脑上的配对二维码</h3><p>点击「扫码添加电脑」，把电脑配对页上的二维码放进取景框。公网 HTTPS 入口在线时，电脑会优先展示它，外出也能扫码连接。</p></div>
          </li>
          <li>
            <span className="how-list__num">03</span>
            <div><h3>确认连接，或手动填写</h3><p>扫码后会自动填入地址与八位配对码，确认后点击「开启连接」。也可以手动输入，或用「智能粘贴」识别复制好的 <code>tessera://</code> 邀请；同一 Wi-Fi 下无需开启公网入口。</p></div>
          </li>
        </ol>
        <div className="how-note"><Icon name="info" size={17} /><p>Cloudflare 隧道开启后，电脑配对页会自动显示公网 HTTPS 地址与新的二维码，手机用 Wi-Fi 或移动数据都能配对。配对码几分钟后会自动刷新，过期后重新扫码即可。</p></div>
        <CapsuleButton variant="primary" size="lg" block icon="check" onClick={() => setHelpOpen(false)}>明白了</CapsuleButton>
      </Sheet>
      <QrScanner
        open={scannerOpen}
        connecting={busy && Boolean(scannedInvitation)}
        connectError={connectError}
        connectTarget={scannedInvitation?.base}
        onClose={() => {
          if (busy) return
          setScannerOpen(false)
          setScannedInvitation(null)
          setConnectError('')
        }}
        onRetryConnect={() => {
          if (scannedInvitation) void connectPairing(scannedInvitation.base, scannedInvitation.code, 'scan')
        }}
        onRescan={() => {
          pairAttempt.current += 1
          setScannedInvitation(null)
          setConnectError('')
          setBusy(false)
        }}
        onManual={() => {
          pairAttempt.current += 1
          setScannerOpen(false)
          setBusy(false)
          setScannedInvitation(null)
          setConnectError('')
          setManualEntry(true)
        }}
        onDetect={acceptScan}
        language={language}
      />
    </main>
  )
}
