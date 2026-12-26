/** Microphone capture → 16 kHz mono PCM16 WAV for DSH's speech controller. */

export class VoiceError extends Error {
  code: 'permission' | 'missing' | 'unsupported' | 'empty' | 'interrupted' | 'too-long'
  constructor(code: VoiceError['code']) { super(code); this.code = code }
}

export function encodeWave(samples: Float32Array): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2)
  const view = new DataView(bytes.buffer)
  const text = (at: number, value: string) => { for (let i = 0; i < value.length; i++) bytes[at + i] = value.charCodeAt(i) }
  text(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); text(8, 'WAVE'); text(12, 'fmt ')
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, 16000, true); view.setUint32(28, 32000, true)
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); text(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i += 1) {
    const value = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(44 + i * 2, Math.round(value * (value < 0 ? 32768 : 32767)), true)
  }
  return bytes
}

export function bytesToBase64(bytes: Uint8Array): string {
  let text = ''
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(text)
}

export class VoiceRecorder {
  private stream?: MediaStream
  private recorder?: MediaRecorder
  private context?: AudioContext
  private analyser?: AnalyserNode
  private chunks: Blob[] = []
  private samples?: Float32Array<ArrayBuffer>

  async start() {
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) throw new VoiceError('unsupported')
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false })
    } catch (error) {
      const name = error instanceof DOMException ? error.name : ''
      throw new VoiceError(name === 'NotAllowedError' || name === 'SecurityError' ? 'permission' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'missing' : 'unsupported')
    }
    try {
      this.context = new AudioContext()
      this.analyser = this.context.createAnalyser()
      this.samples = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4))
      this.context.createMediaStreamSource(this.stream).connect(this.analyser)
      this.recorder = new MediaRecorder(this.stream)
      this.recorder.ondataavailable = (event) => { if (event.data.size > 0) this.chunks.push(event.data) }
      this.recorder.start(120)
    } catch (error) {
      await this.cancel()
      throw error instanceof VoiceError ? error : new VoiceError('unsupported')
    }
  }

  level(): number {
    if (!this.analyser || !this.samples) return 0
    this.analyser.getFloatTimeDomainData(this.samples)
    let sum = 0
    for (const sample of this.samples) sum += sample * sample
    return Math.min(1, Math.sqrt(sum / this.samples.length) * 9)
  }

  async stop(maxSeconds = 120): Promise<Uint8Array> {
    const recorder = this.recorder
    const context = this.context
    if (!recorder || !context || recorder.state !== 'recording') { await this.cancel(); throw new VoiceError('empty') }
    try {
      await new Promise<void>((resolve) => { recorder.onstop = () => resolve(); recorder.stop() })
      this.stream?.getTracks().forEach((track) => track.stop())
      const blob = new Blob(this.chunks, { type: recorder.mimeType })
      if (!blob.size) throw new VoiceError('empty')
      const decoded = await context.decodeAudioData(await blob.arrayBuffer())
      const target = Math.max(1, Math.floor(Math.min(decoded.duration, maxSeconds) * 16000))
      const offline = new OfflineAudioContext(1, target, 16000)
      const source = offline.createBufferSource()
      source.buffer = decoded
      source.connect(offline.destination)
      source.start()
      const rendered = await offline.startRendering()
      return encodeWave(rendered.getChannelData(0))
    } finally {
      await this.release()
    }
  }

  async cancel() {
    await this.release()
  }

  private async release() {
    const recorder = this.recorder
    this.recorder = undefined
    try { if (recorder && recorder.state !== 'inactive') recorder.stop() } catch { /* already stopped */ }
    this.stream?.getTracks().forEach((track) => track.stop())
    this.stream = undefined
    const context = this.context
    this.context = undefined
    this.analyser = undefined
    this.chunks = []
    try { if (context && context.state !== 'closed') await context.close() } catch { /* closed */ }
  }
}
