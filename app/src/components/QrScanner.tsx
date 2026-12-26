import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'
import { useHardwareBack } from '../lib/hardwareBack'

type ScannerPhase = 'starting' | 'scanning' | 'denied' | 'unavailable' | 'error'

interface QrScannerProps {
  open: boolean
  onClose: () => void
  /** When provided, the fallback link jumps straight to manual entry. */
  onManual?: () => void
  /** Return true to accept the scan and close the camera. */
  onDetect: (value: string) => boolean
}

interface CameraFailure {
  phase: ScannerPhase
  title: string
  detail: string
}

function describeCameraFailure(error: unknown): CameraFailure {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return {
      phase: 'denied',
      title: '需要相机权限',
      detail: '请在系统设置中允许 Tessera 使用相机，再回来重试。也可以改用手动输入。',
    }
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'NotReadableError') {
    return {
      phase: 'unavailable',
      title: '暂时无法使用相机',
      detail: '没有检测到可用的摄像头，或相机正被其他应用占用。请关闭其他相机应用后重试。',
    }
  }
  return {
    phase: 'error',
    title: '相机没有启动',
    detail: '请稍后重试，或直接使用手动输入。电脑上的配对二维码不会过期太快，重新打开配对页即可刷新。',
  }
}

/**
 * A local-only QR reader over the rear camera. It deliberately does not upload
 * frames: jsQR decodes each downscaled frame in memory and pairing still
 * requires the user to confirm the connection.
 */
export function QrScanner({ open, onClose, onManual, onDetect }: QrScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const onDetectRef = useRef(onDetect)
  onDetectRef.current = onDetect
  const [attempt, setAttempt] = useState(0)
  const [phase, setPhase] = useState<ScannerPhase>('starting')
  const [failure, setFailure] = useState<CameraFailure | null>(null)
  const [scanError, setScanError] = useState('')

  useHardwareBack(() => {
    onClose()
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
      // attemptBoth also reads light-on-dark codes shown on some monitors.
      const result = jsQR(pixels, width, height, { inversionAttempts: 'attemptBoth' })
      const value = result?.data?.trim()
      if (!value || (value === lastRejected && now < retryAfter)) return
      if (onDetectRef.current(value)) {
        ready = false
        cancelAnimationFrame(frame)
        stopTracks()
        onClose()
        return
      }
      lastRejected = value
      retryAfter = now + 1600
      setScanError('这不是有效的 Tessera 配对二维码，请对准电脑 DSH 配对页上的二维码。')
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
        const info = describeCameraFailure(error)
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

  return createPortal(
    <div className="qr-scanner" role="dialog" aria-modal="true" aria-label="扫描 Tessera 配对二维码">
      <div className="qr-scanner__aura" aria-hidden="true" />
      <div className="qr-scanner__inner">
        <header className="qr-scanner__top">
          <button type="button" className="qr-scanner__back" onClick={onClose} aria-label="关闭扫码">
            <Icon name="arrow-left" size={20} />
          </button>
          <span className="qr-scanner__brand"><i />TESSERA <em>·</em> 扫码连接</span>
          <span className="qr-scanner__local"><Icon name="shield" size={13} />本地解析</span>
        </header>

        <section className="qr-scanner__copy">
          <div className="eyebrow">SCAN TO CONNECT</div>
          <h2>对准电脑上的二维码<span>。</span></h2>
          <p>在电脑 DSH 中打开 Tessera 配对页，让二维码完整出现在取景框里。</p>
        </section>

        <div className={`qr-scanner__viewport is-${phase}`}>
          <video ref={videoRef} className="qr-scanner__video" muted playsInline autoPlay aria-label="相机实时画面" />
          <div className="qr-scanner__shade" aria-hidden="true" />
          <div className="qr-scanner__reticle" aria-hidden="true">
            <i className="qr-scanner__corner qr-scanner__corner--tl" />
            <i className="qr-scanner__corner qr-scanner__corner--tr" />
            <i className="qr-scanner__corner qr-scanner__corner--bl" />
            <i className="qr-scanner__corner qr-scanner__corner--br" />
            {phase === 'scanning' && <span className="qr-scanner__beam" />}
            {phase === 'starting' && (
              <span className="qr-scanner__starting"><span className="spinner spinner--sm" />正在唤醒相机…</span>
            )}
            {failed && failure && (
              <div className="qr-scanner__failure" role="alert">
                <span className="qr-scanner__failure-icon"><Icon name={phase === 'denied' ? 'lock' : 'alert'} size={23} /></span>
                <h3>{failure.title}</h3>
                <p>{failure.detail}</p>
                <button type="button" className="qr-scanner__retry" onClick={() => setAttempt((value) => value + 1)}>
                  <Icon name="refresh" size={15} />重新尝试
                </button>
              </div>
            )}
          </div>
          <div className="qr-scanner__status" role="status" aria-live="polite">
            <span className={`qr-scanner__status-dot is-${phase}`} />
            {phase === 'scanning' ? '正在识别二维码' : phase === 'starting' ? '正在启动相机' : '可改用手动输入'}
          </div>
        </div>

        <div className={`qr-scanner__notice${scanError ? ' is-error' : ''}`} role={scanError ? 'alert' : undefined}>
          <span className="qr-scanner__notice-icon"><Icon name={scanError ? 'alert' : phase === 'scanning' ? 'qr' : 'info'} size={17} /></span>
          <p>{scanError || (failed ? '相机不可用时，仍可在配对页手动输入地址和八位配对码。' : '识别成功后会自动填入电脑地址与配对码，由你确认后再连接。')}</p>
        </div>

        <button type="button" className="qr-scanner__manual" onClick={onManual ?? onClose}>
          改用手动输入<Icon name="arrow-right" size={14} />
        </button>
        <div className="qr-scanner__privacy"><Icon name="lock" size={11} />画面仅在本机解析，不会保存或上传</div>
      </div>
    </div>,
    document.body,
  )
}
