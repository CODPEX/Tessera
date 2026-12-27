import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'
import { AccentTitle } from './ui'
import { useHardwareBack } from '../lib/hardwareBack'
import type { OobeLanguage } from '../legal'

type ScannerPhase = 'starting' | 'scanning' | 'connecting' | 'denied' | 'unavailable' | 'error'

interface QrScannerProps {
  open: boolean
  onClose: () => void
  /** Fallback link that deliberately leaves the scanner. */
  onManual?: () => void
  /** Return true when the code is a valid Tessera invitation. */
  onDetect: (value: string) => boolean
  connecting?: boolean
  connectError?: string
  connectTarget?: string
  onRetryConnect?: () => void
  onRescan?: () => void
  language?: OobeLanguage
}

interface CameraFailure {
  phase: ScannerPhase
  title: string
  detail: string
}

function describeCameraFailure(error: unknown, en = false): CameraFailure {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return {
      phase: 'denied',
      title: en ? 'Camera permission required' : '需要相机权限',
      detail: en ? 'Allow camera access for Tessera in system settings, then try again, or enter the code manually.' : '请在系统设置中允许 Tessera 使用相机，再回来重试；也可以直接手动输入。',
    }
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'NotReadableError') {
    return {
      phase: 'unavailable',
      title: en ? 'Camera unavailable' : '暂时无法使用相机',
      detail: en ? 'No camera was found or another app is using it. Close the other camera app and try again.' : '没有检测到可用摄像头，或镜头正被其他应用占用。关闭其他相机应用后可以重试。',
    }
  }
  return {
    phase: 'error',
    title: en ? 'Camera did not start' : '相机没有启动',
    detail: en ? 'Try again later, or enter the address and eight-character code from the desktop panel.' : '请稍后重试，或直接手动输入电脑面板上的地址与八位配对码。',
  }
}

function hostLabel(value: string | undefined, en: boolean) {
  if (!value) return en ? 'your computer' : '你的电脑'
  try { return new URL(value).host || value } catch { return value }
}

/** Local-only QR reader. A valid Tessera code is handed to the caller, which
 * immediately performs health-check and pairing without another confirmation. */
export function QrScanner({
  open,
  onClose,
  onManual,
  onDetect,
  connecting = false,
  connectError = '',
  connectTarget = '',
  onRetryConnect,
  onRescan,
  language = 'zh',
}: QrScannerProps) {
  const en = language === 'en'
  const videoRef = useRef<HTMLVideoElement>(null)
  const onDetectRef = useRef(onDetect)
  onDetectRef.current = onDetect
  const [attempt, setAttempt] = useState(0)
  const [phase, setPhase] = useState<ScannerPhase>('starting')
  const [failure, setFailure] = useState<CameraFailure | null>(null)
  const [scanError, setScanError] = useState('')
  const isConnecting = connecting || (phase === 'connecting' && !connectError)

  useHardwareBack(() => {
    if (!isConnecting) onClose()
    return true
  }, { enabled: open, priority: 80 })

  useEffect(() => {
    if (!open) return
    setPhase('starting')
    setFailure(null)
    setScanError('')
    setAttempt((value) => value + 1)
  }, [open])

  useEffect(() => {
    if (!open || attempt === 0) return
    let cancelled = false
    let stream: MediaStream | null = null
    let frame = 0
    let lastScan = 0
    let ready = false
    let lastRejected = ''
    let retryAfter = 0
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { willReadFrequently: true })
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const stopTracks = () => {
      stream?.getTracks().forEach((track) => track.stop())
      stream = null
      if (videoRef.current) videoRef.current.srcObject = null
    }

    const scan = (now: number, jsQR: typeof import('jsqr').default) => {
      if (!ready || cancelled) return
      frame = requestAnimationFrame((next) => scan(next, jsQR))
      if (now - lastScan < 110 || !context) return
      lastScan = now
      const video = videoRef.current
      if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return
      const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight))
      const width = Math.max(1, Math.round(video.videoWidth * scale))
      const height = Math.max(1, Math.round(video.videoHeight * scale))
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      context.drawImage(video, 0, 0, width, height)
      let pixels: Uint8ClampedArray
      try {
        pixels = context.getImageData(0, 0, width, height).data
      } catch {
        return
      }
      const result = jsQR(pixels, width, height, { inversionAttempts: 'attemptBoth' })
      const value = result?.data?.trim()
      if (!value || (value === lastRejected && now < retryAfter)) return
      if (onDetectRef.current(value)) {
        ready = false
        cancelAnimationFrame(frame)
        stopTracks()
        setScanError('')
        setPhase('connecting')
        return
      }
      lastRejected = value
      retryAfter = now + 1600
      setScanError(en ? 'No valid Tessera invitation yet. Aim at the pairing QR code in the DSH sidebar.' : '还没有识别到有效的 Tessera 邀请，请对准电脑 DSH 侧栏中的配对二维码。')
    }

    const boot = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new DOMException('Camera API unavailable', 'NotFoundError')
        }
        const { default: jsQR } = await import('jsqr')
        if (cancelled) return
        const media = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
        })
        if (cancelled) {
          media.getTracks().forEach((track) => track.stop())
          return
        }
        stream = media
        const video = videoRef.current
        if (!video) throw new DOMException('Video surface missing', 'NotReadableError')
        video.srcObject = media
        await video.play()
        if (cancelled) return
        ready = true
        setPhase('scanning')
        frame = requestAnimationFrame((now) => scan(now, jsQR))
      } catch (error) {
        if (cancelled) return
        stopTracks()
        const info = describeCameraFailure(error, en)
        setFailure(info)
        setPhase(info.phase)
      }
    }
    void boot()

    return () => {
      cancelled = true
      ready = false
      cancelAnimationFrame(frame)
      stopTracks()
      document.body.style.overflow = previousOverflow
    }
  }, [open, attempt])

  if (!open) return null
  const failed = phase === 'denied' || phase === 'unavailable' || phase === 'error'
  const showConnection = isConnecting || Boolean(connectError)
  const statusText = phase === 'scanning' ? (en ? 'Reading QR code' : '正在识别二维码') : phase === 'starting' ? (en ? 'Starting camera' : '正在启动相机') : (en ? 'Camera unavailable' : '相机暂不可用')

  const restartCamera = () => {
    setScanError('')
    setFailure(null)
    setPhase('starting')
    onRescan?.()
    setAttempt((value) => value + 1)
  }

  return createPortal(
    <div lang={en ? 'en' : 'zh-CN'} className={'qr-scanner' + (en ? ' qr-scanner--en' : '')} role="dialog" aria-modal="true" aria-label={en ? 'Scan Tessera pairing QR code' : '扫描 Tessera 配对二维码'}>
      <div className="qr-scanner__inner">
        <header className="qr-scanner__top">
          <button type="button" className="qr-scanner__back" onClick={onClose} disabled={isConnecting} aria-label={en ? 'Close scanner' : '关闭扫码'}>
            <Icon name="arrow-left" size={20} />
          </button>
          <div className="qr-scanner__heading">
            <strong>{en ? 'Scan to connect' : '扫码连接'}</strong>
            <span><Icon name="shield" size={11} />{en ? 'Decoded only on this phone' : '画面仅在本机解析'}</span>
          </div>
          <span className="qr-scanner__local"><i />{en ? 'Secure pairing' : '安全配对'}</span>
        </header>

        <section className="qr-scanner__camera">
          <video ref={videoRef} className="qr-scanner__video" muted playsInline autoPlay aria-label={en ? 'Live camera preview' : '相机实时画面'} />
          <div className="qr-scanner__veil" aria-hidden="true" />

          {showConnection ? (
            <div className={'qr-scanner__connection' + (connectError ? ' is-error' : '')} role={connectError ? 'alert' : 'status'}>
              <span className="qr-scanner__connectionIcon">
                {connectError ? <Icon name="alert" size={27} /> : <span className="qr-scanner__pairingSpinner"><i /><i /><i /></span>}
              </span>
              <div className="qr-scanner__eyebrow">{connectError ? 'CONNECTION INTERRUPTED' : 'PAIRING IN PROGRESS'}</div>
              <h2><AccentTitle text={connectError ? (en ? 'Connection failed' : '连接没有完成') : (en ? 'Connecting to computer' : '正在连接电脑')} accent={connectError ? (en ? 'failed' : '完成') : (en ? 'computer' : '电脑')} /></h2>
              <p>{connectError || ((en ? 'Verifying ' : '正在验证 ') + hostLabel(connectTarget, en) + (en ? ' and completing one-time pairing.' : ' 并完成一次性配对，请稍候。'))}</p>
              {connectError && (
                <div className="qr-scanner__connectionActions">
                  <button type="button" className="qr-scanner__primary" onClick={onRetryConnect ?? restartCamera}>
                    <Icon name="refresh" size={16} />{en ? 'Retry connection' : '重试连接'}
                  </button>
                  <button type="button" className="qr-scanner__secondary" onClick={restartCamera}>
                    <Icon name="qr" size={16} />{en ? 'Scan again' : '重新扫码'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="qr-scanner__frame" aria-hidden="true">
                <i className="qr-scanner__corner qr-scanner__corner--tl" />
                <i className="qr-scanner__corner qr-scanner__corner--tr" />
                <i className="qr-scanner__corner qr-scanner__corner--bl" />
                <i className="qr-scanner__corner qr-scanner__corner--br" />
                {phase === 'scanning' && <span className="qr-scanner__beam" />}
              </div>
              {phase === 'starting' && <span className="qr-scanner__starting"><span className="spinner spinner--sm" />{en ? 'Starting camera…' : '正在启动相机…'}</span>}
              {failed && failure && (
                <div className="qr-scanner__failure" role="alert">
                  <span className="qr-scanner__failureIcon"><Icon name={phase === 'denied' ? 'lock' : 'alert'} size={25} /></span>
                  <h2><AccentTitle text={failure.title} /></h2>
                  <p>{failure.detail}</p>
                  <button type="button" className="qr-scanner__primary" onClick={restartCamera}>
                    <Icon name="refresh" size={16} />{en ? 'Try again' : '重新尝试'}
                  </button>
                </div>
              )}
              <div className="qr-scanner__status" role="status" aria-live="polite">
                <span className={'qr-scanner__statusDot is-' + phase} />{statusText}
              </div>
            </>
          )}
        </section>

        <section className={'qr-scanner__sheet' + (scanError || connectError ? ' is-error' : '')}>
          {connectError ? (
            <>
              <div className="qr-scanner__sheetHead">
                <div><span>{en ? 'Network or pairing code changed' : '网络或配对码发生了变化'}</span><h2><AccentTitle text={en ? 'Check connection and retry' : '检查连接后重试'} accent={en ? 'retry' : '重试'} /></h2></div>
              </div>
              <p className="qr-scanner__lead">{en ? 'Make sure the phone and computer can reach each other and that the HTTPS tunnel is still online. Scan again if the one-time code expired or was already used.' : '确认手机与电脑网络互通，并检查电脑端隧道是否仍在线。一次性二维码过期或已使用时，请重新扫码。'}</p>
            </>
          ) : (
            <>
              <div className="qr-scanner__sheetHead">
                <div><span>SCAN TO CONNECT</span><h2><AccentTitle text={isConnecting ? (en ? 'Establishing secure connection' : '正在建立安全连接') : (en ? 'Align QR code to connect' : '对准二维码，自动连接')} accent={en ? 'connection' : '连接'} /></h2></div>
                <em>{isConnecting ? (en ? 'Connecting' : '连接中') : (en ? 'Auto pair' : '自动配对')}</em>
              </div>
              <p className="qr-scanner__lead">
                {isConnecting ? (en ? 'No extra confirmation is needed. Tessera will continue automatically.' : '识别成功后无需再次确认，完成后会自动进入设备。') : (en ? 'Place the QR code from Tessera Mobile Bridge in the DSH sidebar fully inside the frame. A valid code connects automatically.' : '把电脑 DSH 侧栏「Tessera 手机桥接」中的二维码完整放进取景框。识别成功后会直接连接。')}
              </p>
              {!isConnecting && (
                <div className={'qr-scanner__notice' + (scanError ? ' is-error' : '')} role={scanError ? 'alert' : 'status'}>
                  <span><Icon name={scanError ? 'alert' : 'sparkles'} size={16} /></span>
                  <p>{scanError || (failed ? (en ? 'You can still enter the address and code manually, or retry camera access.' : '相机不可用时仍可手动输入，或重新尝试授权。') : (en ? 'QR codes are decoded locally. Pairing continues automatically.' : '二维码只在本机解析。配对成功后自动继续下一步。'))}</p>
                </div>
              )}
            </>
          )}

          {!isConnecting && (
            <div className="qr-scanner__sheetActions">
              {failed && (
                <button type="button" className="qr-scanner__secondary" onClick={restartCamera}>
                  <Icon name="refresh" size={16} />{en ? 'Retry camera' : '重新尝试相机'}
                </button>
              )}
              <button type="button" className="qr-scanner__secondary" onClick={onManual ?? onClose}>
                <Icon name="edit" size={16} />{en ? 'Enter manually' : '改用手动输入'}
              </button>
            </div>
          )}
        </section>
      </div>
    </div>,
    document.body,
  )
}
