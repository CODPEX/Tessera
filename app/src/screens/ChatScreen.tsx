import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { SmoothCapsule } from '@claralight-design/smooth-capsule'
import type { ChatMessage, Connection, FollowEvent, ModelCatalog, SessionSelection, SessionSummary, Transcript } from '../types'
import { cancelTurn, getModels, getSpeechCatalog, renameSession, respondApproval, selectSessionModel, sendPrompt, startFollow, stopFollow, toTesseraError, transcribeRecording, uploadAttachment, type TesseraError } from '../lib/api'
import { reduceFollow } from '../lib/follow'
import { copyText } from '../lib/native'
import { cn } from '../lib/utils'
import { LogoMark } from '../components/Brand'
import { Icon, type IconName } from '../components/Icon'
import { Markdown } from '../components/Markdown'
import { AccentTitle, CapsuleButton, CapsulePill, IconButton, Orb, Sheet, Spinner, StatusDot } from '../components/ui'
import { ApprovalDialog, ModelPickerSheet, MoreFloatingMenu, prettyTool } from '../components/ChatExtras'
import { bytesToBase64, VoiceError, VoiceRecorder } from '../lib/recorder'
import { bi, useTr } from '../lib/i18n'

interface ChatScreenProps {
  connection: Connection
  session: SessionSummary
  onBack: () => void
  onSessionPatch: (id: string, patch: Partial<SessionSummary>) => void
  onForkSession: (atSeq?: number) => Promise<string>
  onSessionExpired: () => void
  onToast: (text: string, tone?: 'default' | 'success' | 'error') => void
}

type StreamState = 'connecting' | 'live' | 'reconnecting' | 'offline'

interface PendingFile {
  id: string
  file: File
  kind: 'image' | 'file'
  name: string
  previewUrl?: string
  progress: number
  status: 'ready' | 'uploading' | 'uploaded' | 'failed'
  receiptId?: string
}

function sizeLabel(bytes?: number) {
  if (!bytes) return ''
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`
}

const TOOL_LABELS: Record<string, string> = {
  read: '读取文件', write: '写入文件', edit: '编辑文件', pwsh: '终端命令', grep: '搜索代码',
  glob: '查找文件', web_search: '网络检索', web_fetch: '阅读网页', read_page: '阅读网页',
  todo_write: '整理任务', skill: '调用技能',
}

function clock(at?: number) {
  if (!at) return ''
  try {
    return new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(at))
  } catch {
    return ''
  }
}

function toolLabel(message: ChatMessage) {
  if (!message.name) return bi('工具调用', 'Tool call')
  if (bi('中文', 'English') === 'English') return prettyTool(message.name, true)
  return TOOL_LABELS[message.name] || message.name
}

function toolIcon(message: ChatMessage): IconName {
  if (message.name === 'pwsh') return 'terminal'
  if (message.name === 'web_search' || message.name === 'web_fetch' || message.name === 'read_page') return 'globe'
  if (message.name === 'grep' || message.name === 'glob') return 'search'
  if (message.name === 'todo_write') return 'task'
  return 'tool'
}

function ThinkingDots() {
  return <span className="thinking-dots" aria-hidden="true"><i /><i /><i /></span>
}

function ToolRow({ message }: { message: ChatMessage }) {
  const t = useTr()
  return (
    <div className={cn('tool-row', `tool-row--${message.status || 'running'}`)}>
      <div className="tool-row__rail"><span className="tool-row__line tool-row__line--top" /><span className="tool-row__icon"><Icon name={toolIcon(message)} size={15} /></span><span className="tool-row__line tool-row__line--bottom" /></div>
      <div className="tool-row__card">
        <div className="tool-row__copy">
          <span className="tool-row__name">{toolLabel(message)}</span>
          {message.hint && <span className="tool-row__hint">{message.hint}</span>}
        </div>
        <span className="tool-row__status">
          {message.status === 'done' ? <><Icon name="check" size={13} /><span>{t('完成', 'Done')}</span></> : message.status === 'error' ? <><Icon name="alert" size={13} /><span>{t('出错', 'Error')}</span></> : <><Spinner className="spinner--xs" /><span>{t('执行中', 'Running')}</span></>}
        </span>
      </div>
    </div>
  )
}

/** A long agent turn can contain dozens of tool calls. Keep them together as
 *  one quiet progress card; the detailed trail stays one tap away. */
function ToolGroup({ messages }: { messages: ChatMessage[] }) {
  const t = useTr()
  const [open, setOpen] = useState(false)
  const active = messages.some((message) => message.status === 'running')
  const errors = messages.filter((message) => message.status === 'error').length
  const latest = [...messages].reverse().find((message) => message.status === 'running') || messages[messages.length - 1]
  const label = active
    ? t(`正在执行 ${messages.length} 项操作`, `Running ${messages.length} ${messages.length === 1 ? 'action' : 'actions'}`)
    : errors > 0
      ? t(`已完成 ${messages.length} 项操作 · ${errors} 项出错`, `${messages.length} actions finished · ${errors} failed`)
      : t(`已完成 ${messages.length} 项操作`, `${messages.length} ${messages.length === 1 ? 'action' : 'actions'} finished`)
  return (
    <div className={cn('tool-group', open && 'is-open', active && 'is-active')}>
      <button type="button" className="tool-group__summary" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <span className="tool-group__icon"><Icon name={active ? toolIcon(latest) : 'layers'} size={17} /></span>
        <span className="tool-group__copy">
          <span className="tool-group__title">{label}</span>
          <span className="tool-group__hint">{active ? t('智能体正在电脑上处理，点按查看进度', 'The agent is working on your computer. Tap to view progress.') : t('点按查看完整操作记录', 'Tap to view the full action log')}{latest?.hint ? ` · ${latest.hint}` : ''}</span>
        </span>
        <span className="tool-group__trail">
          {active ? <Spinner className="spinner--xs" /> : <span className="tool-group__check"><Icon name="check" size={12} /></span>}
          <Icon name="chevron-down" size={16} />
        </span>
      </button>
      {open && (
        <div className="tool-group__items">
          {messages.map((message) => <ToolRow key={message.id} message={message} />)}
        </div>
      )}
    </div>
  )
}

function dateDividerLabel() {
  try {
    const en = bi('中文', 'English') === 'English'
    return `${en ? 'Today' : '今天'} · ${new Intl.DateTimeFormat(en ? 'en' : 'zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(new Date())}`
  } catch {
    return bi('今天', 'Today')
  }
}

export function ChatScreen({ connection, session, onBack, onSessionPatch, onForkSession, onSessionExpired, onToast }: ChatScreenProps) {
  const t = useTr()
  const [transcript, setTranscript] = useState<Transcript>({
    sessionId: session.id,
    title: session.title,
    cwd: session.cwd,
    workspace: session.workspace,
    model: session.model,
    selection: null,
    messages: [],
    running: session.running,
    hasMore: false,
    approvals: [],
  })
  const [streamState, setStreamState] = useState<StreamState>('connecting')
  const [loading, setLoading] = useState(true)
  const [streamError, setStreamError] = useState('')
  const [fatal, setFatal] = useState(false)
  const [retryTick, setRetryTick] = useState(0)
  const retries = useRef(0)

  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [mode, setMode] = useState<'queue' | 'steer'>('queue')
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([])
  const [attachmentsError, setAttachmentsError] = useState('')
  const [modelCatalog, setModelCatalog] = useState<ModelCatalog | null>(null)
  const [modelsOpen, setModelsOpen] = useState(false)
  const [modelsLoading, setModelsLoading] = useState(false)
  const [modelsError, setModelsError] = useState('')
  const [modelBusy, setModelBusy] = useState(false)
  const [recording, setRecording] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const [transcribing, setTranscribing] = useState(false)
  const [voiceError, setVoiceError] = useState('')
  const [approvalBusy, setApprovalBusy] = useState(false)
  const [approvalError, setApprovalError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const fileKind = useRef<'image' | 'video'>('image')
  const recorder = useRef<VoiceRecorder | null>(null)
  const recordingStarted = useRef(0)
  const previews = useRef(new Set<string>())

  const [moreOpen, setMoreOpen] = useState(false)
  const [renameOpen, setRenameOpen] = useState(false)
  const [renameValue, setRenameValue] = useState('')
  const [renameError, setRenameError] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [stopOpen, setStopOpen] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [forkOpen, setForkOpen] = useState(false)
  const [forkSeq, setForkSeq] = useState<number | undefined>(undefined)
  const [forking, setForking] = useState(false)
  const [forkError, setForkError] = useState('')

  const [atBottom, setAtBottom] = useState(true)
  const [headerElevated, setHeaderElevated] = useState(false)
  const bottomRef = useRef(true)
  const scroller = useRef<HTMLDivElement>(null)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const transcriptRef = useRef(transcript)
  transcriptRef.current = transcript
  const sessionId = session.id
  const base = connection.base
  const token = connection.token
  const expireRef = useRef(onSessionExpired)
  expireRef.current = onSessionExpired
  const patchRef = useRef(onSessionPatch)
  patchRef.current = onSessionPatch

  const loadModels = async () => {
    setModelsLoading(true)
    setModelsError('')
    try {
      const catalog = await getModels(connection)
      setModelCatalog(catalog)
      return catalog
    } catch (rawError) {
      setModelsError(toTesseraError(rawError).message)
      return null
    } finally {
      setModelsLoading(false)
    }
  }

  useEffect(() => {
    void loadModels()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, base, token])

  // Opening from a long, scrolled session list must always anchor the chat
  // navigation bar at the top of the viewport.
  useEffect(() => {
    window.scrollTo(0, 0)
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
  }, [])

  useEffect(() => () => {
    for (const url of previews.current) URL.revokeObjectURL(url)
    previews.current.clear()
    void recorder.current?.cancel()
  }, [])

  useEffect(() => {
    if (!recording) return undefined
    const timer = window.setInterval(() => setRecordingSeconds(Math.floor((Date.now() - recordingStarted.current) / 1000)), 250)
    return () => window.clearInterval(timer)
  }, [recording])

  const approvals = transcript.approvals || []
  const waitingApproval = approvals[0]
  useEffect(() => {
    setApprovalError('')
    setApprovalBusy(false)
    if (waitingApproval) {
      setMoreOpen(false)
      setModelsOpen(false)
    }
  }, [waitingApproval?.id])

  useEffect(() => {
    let disposed = false
    let streamId = ''
    let timer: number | undefined

    const recoverMissingSession = (err: TesseraError) => {
      // A Session controller may reject follow for a few moments while a just-
      // created Session is being attached. Keep the optimistic bubble on screen
      // and give the opening snapshot a short, bounded grace period. A Session
      // that is genuinely gone still ends in a useful, retryable error state.
      if (retries.current < 4) {
        setStreamError(err.message)
        scheduleReconnect()
        return
      }
      setFatal(true)
      setStreamState('offline')
      setStreamError(err.message)
      setLoading(false)
    }

    const handle = (event: FollowEvent) => {
      if (disposed) return
      if (event.event === 'failed') {
        const err = toTesseraError({ code: event.data.code, message: event.data.message })
        if (err.code === 'UNAUTHORIZED') {
          setFatal(true)
          setStreamState('offline')
          setStreamError(err.message)
          window.setTimeout(() => expireRef.current(), 1400)
          return
        }
        if (err.code === 'NOT_FOUND') {
          recoverMissingSession(err)
          return
        }
        setStreamError(err.message)
        scheduleReconnect()
        return
      }
      if (event.event === 'ended') {
        scheduleReconnect()
        return
      }
      if (event.event === 'snapshot') {
        retries.current = 0
        setLoading(false)
        setStreamState('live')
        setStreamError('')
        setFatal(false)
        const snapshot = reduceFollow(transcriptRef.current, event)
        transcriptRef.current = snapshot
        setTranscript(snapshot)
        setLoading(false)
        patchRef.current(sessionId, {
          title: snapshot.title || session.title,
          running: snapshot.running,
          model: snapshot.model || session.model,
          workspace: snapshot.workspace || session.workspace,
          cwd: snapshot.cwd || session.cwd,
        })
        requestAnimationFrame(() => {
          if (bottomRef.current) {
            const el = scroller.current
            if (el) el.scrollTop = el.scrollHeight
          }
        })
        return
      }
      setTranscript((previous) => {
        const next = reduceFollow(previous, event)
        transcriptRef.current = next
        return next
      })
      if (event.event === 'running') {
        patchRef.current(sessionId, { running: Boolean(event.data.running), updatedAt: Date.now() })
      }
      if (event.event === 'title' && typeof event.data.title === 'string') {
        patchRef.current(sessionId, { title: event.data.title })
      }
      if (event.event === 'message' || event.event === 'tool.update') {
        patchRef.current(sessionId, { updatedAt: Date.now() })
      }
    }

    const scheduleReconnect = () => {
      if (disposed) return
      if (retries.current >= 4) {
        setStreamState('offline')
      setStreamError((prev) => prev || t('实时连接中断了，请检查网络后重试。', 'The live connection was interrupted. Check your network and try again.'))
        return
      }
      retries.current += 1
      setStreamState('reconnecting')
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        if (!disposed) setRetryTick((tick) => tick + 1)
      }, Math.min(1000 * retries.current, 4000))
    }

    const connect = async () => {
      setStreamState(retries.current > 0 ? 'reconnecting' : 'connecting')
      try {
        streamId = await startFollow(connection, sessionId, true, handle)
        if (disposed) {
          if (streamId) void stopFollow(streamId)
        }
      } catch (rawError) {
        if (disposed) return
        const err = toTesseraError(rawError)
        setStreamError(err.message)
        if (err.code === 'UNAUTHORIZED') {
          setFatal(true)
          setStreamState('offline')
          window.setTimeout(() => expireRef.current(), 1400)
          return
        }
        if (err.code === 'NOT_FOUND') {
          recoverMissingSession(err)
          return
        }
        setLoading(false)
        scheduleReconnect()
      }
    }

    void connect()
    return () => {
      disposed = true
      window.clearTimeout(timer)
      if (streamId) void stopFollow(streamId)
    }
    // The stream lifecycle is keyed by the session and the explicit retry tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, base, token, retryTick])

  const running = transcript.running && !fatal
  const messages = transcript.messages
  const last = messages[messages.length - 1]
  const lastTextLength = last?.text?.length || 0
  const title = transcript.title || session.title || t('新的会话', 'New chat')
  const modelName = transcript.model ? transcript.model.split('/').at(-1) || transcript.model : ''
  const workspace = transcript.workspace || session.workspace || t('工作区', 'Workspace')
  const activeSelection = transcript.selection || modelCatalog?.default || null
  const activeModel = modelCatalog?.groups.find((group) => group.id === activeSelection?.provider)?.models.find((model) => model.id === activeSelection?.model)
  const modelDisplayName = (id: string) => modelCatalog?.groups.flatMap((group) => group.models).find((model) => model.id === id)?.name || id.split('/').at(-1) || id
  const effortName = activeModel?.reasoning?.efforts.find((effort) => effort.id === activeSelection?.reasoningEffort)?.name
    || (activeSelection?.reasoningEffort ? activeSelection.reasoningEffort : '')
  const canSubmit = Boolean(input.trim() || pendingFiles.length) && !sending && !fatal

  useEffect(() => {
    if (bottomRef.current) {
      const frame = requestAnimationFrame(() => {
        const el = scroller.current
        if (el) el.scrollTop = el.scrollHeight
      })
      return () => cancelAnimationFrame(frame)
    }
    return undefined
  }, [messages.length, lastTextLength, running])

  const handleScroll = () => {
    const el = scroller.current
    if (!el) return
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 96
    bottomRef.current = nearBottom
    setAtBottom(nearBottom)
    setHeaderElevated(el.scrollTop > 12)
  }

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    const el = scroller.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior })
    bottomRef.current = true
    setAtBottom(true)
  }

  useEffect(() => {
    const keepComposerContextVisible = () => {
      requestAnimationFrame(() => {
        const el = scroller.current
        if (el && bottomRef.current) el.scrollTop = el.scrollHeight
      })
    }
    window.addEventListener('tessera:viewport-changed', keepComposerContextVisible)
    window.visualViewport?.addEventListener('resize', keepComposerContextVisible)
    return () => {
      window.removeEventListener('tessera:viewport-changed', keepComposerContextVisible)
      window.visualViewport?.removeEventListener('resize', keepComposerContextVisible)
    }
  }, [])

  const resize = () => {
    const el = textarea.current
    if (!el) return
    el.style.height = 'auto'
    const nextHeight = Math.min(Math.max(el.scrollHeight, 22), 124)
    el.style.height = `${nextHeight}px`
    if (bottomRef.current) requestAnimationFrame(() => scrollToBottom('auto'))
  }

  const manualRetry = () => {
    retries.current = 0
    setFatal(false)
    setLoading(transcriptRef.current.messages.length === 0)
    setStreamError('')
    setStreamState('reconnecting')
    setRetryTick((tick) => tick + 1)
  }

  const submit = async () => {
    const text = input.trim()
    if ((!text && pendingFiles.length === 0) || sending || fatal) return
    setSending(true)
    setSendError('')
    const optimisticId = `local-${Date.now()}`
    const outgoing = pendingFiles.slice()
    try {
      const receipts: Array<{ receiptId: string }> = []
      for (const item of outgoing) {
        if (item.receiptId) {
          receipts.push({ receiptId: item.receiptId })
          continue
        }
        setPendingFiles((previous) => previous.map((entry) => entry.id === item.id ? { ...entry, status: 'uploading', progress: 0 } : entry))
        try {
          const uploaded = await uploadAttachment(connection, sessionId, item.file, {
            name: item.name, kind: item.kind, mediaType: item.kind === 'image' ? item.file.type : undefined,
            onProgress: (progress) => setPendingFiles((previous) => previous.map((entry) => entry.id === item.id ? { ...entry, progress } : entry)),
          })
          receipts.push({ receiptId: uploaded.receiptId })
          setPendingFiles((previous) => previous.map((entry) => entry.id === item.id ? { ...entry, status: 'uploaded', progress: 1, receiptId: uploaded.receiptId } : entry))
        } catch (uploadError) {
          setPendingFiles((previous) => previous.map((entry) => entry.id === item.id ? { ...entry, status: 'failed' } : entry))
          throw uploadError
        }
      }
      await sendPrompt(connection, sessionId, text, running ? mode : 'queue', receipts)
      setInput('')
      for (const item of outgoing) if (item.previewUrl) previews.current.delete(item.previewUrl)
      setPendingFiles([])
      setAttachmentsError('')
      requestAnimationFrame(() => {
        resize()
        textarea.current?.focus()
      })
      // In case the follow stream is between reconnects, show the message immediately.
      setTranscript((previous) => {
        if (previous.messages.some((message) => message.role === 'user' && (message.text || '') === text && (message.at || 0) > Date.now() - 6000)) return previous
        return { ...previous, messages: [...previous.messages, {
          id: optimisticId, role: 'user', text, at: Date.now(),
          ...(outgoing.length ? { attachments: outgoing.map((item) => ({ type: item.kind, name: item.name, ...(item.kind === 'image' ? { mediaType: item.file.type } : {}), bytes: item.file.size })) } : {}),
        }] }
      })
      bottomRef.current = true
      setAtBottom(true)
    } catch (rawError) {
      const err = toTesseraError(rawError)
      setSendError(err.message)
    } finally {
      setSending(false)
    }
  }

  const chooseFiles = (kind: 'image' | 'video') => {
    setAttachmentsError('')
    fileKind.current = kind
    if (fileInput.current) {
      fileInput.current.accept = kind === 'image' ? 'image/png,image/jpeg,image/webp,image/gif' : 'video/*'
      fileInput.current.value = ''
      fileInput.current.click()
    }
  }

  const addFiles = (files: FileList | null) => {
    if (!files) return
    const kind = fileKind.current
    const imageTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
    const accepted: PendingFile[] = []
    let rejected = ''
    const existingBytes = pendingFiles.reduce((sum, item) => sum + item.file.size, 0)
    let bytes = existingBytes
    for (const file of Array.from(files)) {
      if (pendingFiles.length + accepted.length >= 20) { rejected = t('单条消息最多添加 20 个附件。', 'A message can include up to 20 attachments.'); break }
      if (kind === 'image' && !imageTypes.includes(file.type)) { rejected = t('仅支持 PNG、JPG、WebP 或 GIF 图片。', 'Only PNG, JPG, WebP, or GIF images are supported.'); continue }
      if (kind === 'video' && !file.type.startsWith('video/')) { rejected = t('请选择视频文件。', 'Choose a video file.'); continue }
      if (file.size <= 0) { rejected = t('空文件不能上传。', 'Empty files cannot be uploaded.'); continue }
      if (bytes + file.size > 256 * 1024 * 1024) { rejected = t('附件总大小不能超过 256 MB。', 'Attachments cannot exceed 256 MB in total.'); break }
      bytes += file.size
      const previewUrl = kind === 'image' ? URL.createObjectURL(file) : undefined
      if (previewUrl) previews.current.add(previewUrl)
      accepted.push({ id: `file-${Date.now()}-${Math.random().toString(36).slice(2)}`, file, kind: kind === 'image' ? 'image' : 'file', name: file.name || (kind === 'image' ? t('图片', 'Image') : t('视频', 'Video')), progress: 0, status: 'ready', previewUrl })
    }
    if (accepted.length) setPendingFiles((previous) => [...previous, ...accepted])
    if (rejected) setAttachmentsError(rejected)
  }

  const removePendingFile = (id: string) => {
    setPendingFiles((previous) => previous.filter((item) => {
      if (item.id !== id) return true
      if (item.previewUrl) { URL.revokeObjectURL(item.previewUrl); previews.current.delete(item.previewUrl) }
      return false
    }))
  }

  const clearPendingFiles = () => {
    for (const url of previews.current) URL.revokeObjectURL(url)
    previews.current.clear()
    setPendingFiles([])
    setAttachmentsError('')
  }

  const toggleRecording = async () => {
    setVoiceError('')
    if (transcribing) return
    if (recording) {
      const active = recorder.current
      recorder.current = null
      setRecording(false)
      if (!active) return
      setTranscribing(true)
      try {
        const wav = await active.stop()
        const result = await transcribeRecording(connection, bytesToBase64(wav), 'zh')
        const text = result.text.trim()
        if (text) {
          setInput((previous) => previous.trim() ? `${previous.trimEnd()} ${text}` : text)
      onToast(t('语音已转成文字，确认后发送', 'Voice transcribed. Review it before sending.'), 'success')
          requestAnimationFrame(() => { resize(); textarea.current?.focus() })
        } else {
      setVoiceError(t('没有听清，再说一次试试。', 'Did not catch that. Try speaking again.'))
        }
      } catch (rawError) {
        const code = rawError instanceof VoiceError ? rawError.code : ''
      setVoiceError(code === 'permission' ? t('需要麦克风权限才能语音输入，请在系统设置中允许。', 'Microphone permission is required for voice input. Allow it in system settings.') : code === 'empty' ? t('录音太短了，再按住多说一会儿。', 'The recording was too short. Hold longer and speak again.') : toTesseraError(rawError).message)
      } finally {
        setTranscribing(false)
      }
      return
    }
    try {
      const catalog = await getSpeechCatalog(connection)
      if (!catalog || !catalog.providers?.length) {
      setVoiceError(t('电脑端 DSH 还没有启用语音识别服务，仍可用键盘输入。', 'Speech recognition is not enabled in DSH yet. You can still type.'))
        return
      }
      const next = new VoiceRecorder()
      await next.start()
      recorder.current = next
      recordingStarted.current = Date.now()
      setRecordingSeconds(0)
      setRecording(true)
    } catch (rawError) {
      if (rawError instanceof VoiceError) {
      setVoiceError(rawError.code === 'permission' ? t('需要麦克风权限才能语音输入，请在系统设置中允许。', 'Microphone permission is required for voice input. Allow it in system settings.') : rawError.code === 'missing' ? t('没有找到可用的麦克风。', 'No available microphone was found.') : t('当前设备无法录音，请改用键盘输入。', 'This device cannot record audio. Please use the keyboard.'))
      } else {
        setVoiceError(toTesseraError(rawError).message)
      }
    }
  }

  const cancelRecording = async () => {
    const active = recorder.current
    recorder.current = null
    setRecording(false)
    await active?.cancel()
  }

  const chooseModel = async (selection: SessionSelection) => {
    if (modelBusy) return
    setModelBusy(true)
    setModelsError('')
    const changedModel = selection.model !== activeSelection?.model || selection.provider !== activeSelection?.provider
    try {
      const selected = await selectSessionModel(connection, sessionId, selection)
      setTranscript((previous) => ({ ...previous, selection: selected, model: selected.model }))
      onSessionPatch(sessionId, { model: selected.model })
      onToast(changedModel ? t(`已切换到 ${modelDisplayName(selected.model)}`, `Switched to ${modelDisplayName(selected.model)}`) : t('推理强度已更新', 'Reasoning effort updated'), 'success')
    } catch (rawError) {
      setModelsError(toTesseraError(rawError).message)
    } finally {
      setModelBusy(false)
    }
  }

  const answerApproval = async (decision: 'allowed-once' | 'rejected') => {
    if (!waitingApproval || approvalBusy) return
    setApprovalBusy(true)
    setApprovalError('')
    try {
      await respondApproval(connection, waitingApproval.id, decision)
      setTranscript((previous) => ({ ...previous, approvals: (previous.approvals || []).filter((item) => item.id !== waitingApproval.id) }))
      onToast(decision === 'allowed-once' ? t(`已允许本次${prettyTool(waitingApproval.toolName)}操作`, `Allowed this ${prettyTool(waitingApproval.toolName, true)} call`) : t('已拒绝这次敏感操作', 'Sensitive action denied'), 'success')
    } catch (rawError) {
      const err = toTesseraError(rawError)
      if (err.code === 'APPROVAL_CLOSED') {
        setTranscript((previous) => ({ ...previous, approvals: (previous.approvals || []).filter((item) => item.id !== waitingApproval.id) }))
      onToast(t('这次审批已结束', 'This approval has ended'), 'default')
      } else {
        setApprovalError(err.message)
      }
    } finally {
      setApprovalBusy(false)
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void submit()
    }
  }

  const openRename = () => {
    setMoreOpen(false)
    setRenameValue(title)
    setRenameError('')
    setRenameOpen(true)
  }

  const openFork = (seq?: number) => {
    setMoreOpen(false)
    setForkSeq(seq)
    setForkError('')
    setForkOpen(true)
  }

  const confirmFork = async () => {
    if (forking) return
    setForking(true)
    setForkError('')
    try {
      await onForkSession(forkSeq)
      setForkOpen(false)
      onToast(t('已从所选位置创建独立分支', 'Created an independent fork from this point'), 'success')
    } catch (rawError) {
      const err = toTesseraError(rawError)
      setForkError(err.message)
      if (err.code === 'UNAUTHORIZED') onSessionExpired()
    } finally {
      setForking(false)
    }
  }

  const confirmRename = async () => {
    const next = renameValue.trim()
    if (!next) {
      setRenameError(t('标题不能为空。', 'The title cannot be empty.'))
      return
    }
    if (next.length > 90) {
      setRenameError(t('标题不能超过 90 个字符。', 'The title cannot exceed 90 characters.'))
      return
    }
    setRenaming(true)
    setRenameError('')
    try {
      await renameSession(connection, sessionId, next)
      setTranscript((previous) => ({ ...previous, title: next }))
      onSessionPatch(sessionId, { title: next })
      setRenameOpen(false)
      onToast(t('会话已重命名', 'Chat renamed'), 'success')
    } catch (rawError) {
      const err = toTesseraError(rawError)
      setRenameError(err.message)
      if (err.code === 'UNAUTHORIZED') onSessionExpired()
    } finally {
      setRenaming(false)
    }
  }

  const confirmStop = async () => {
    if (stopping) return
    setStopping(true)
    try {
      await cancelTurn(connection, sessionId)
      setStopOpen(false)
      setTranscript((previous) => ({
        ...previous,
        running: false,
        messages: previous.messages.filter((message) => message.id !== 'live'),
      }))
      onSessionPatch(sessionId, { running: false, updatedAt: Date.now() })
      onToast(t('已请求停止当前任务', 'Requested to stop the current task'), 'success')
    } catch (rawError) {
      const err = toTesseraError(rawError)
      onToast(err.message, 'error')
      if (err.code === 'UNAUTHORIZED') onSessionExpired()
    } finally {
      setStopping(false)
    }
  }

  const copyConversation = async () => {
    const plain = messages
      .filter((message) => message.role !== 'tool' && message.text)
      .map((message) => `${message.role === 'user' ? t('你', 'You') : 'Tessera'}\n${message.text}`)
      .join('\n\n')
    if (!plain) return
    const ok = await copyText(plain)
    setMoreOpen(false)
      onToast(ok ? t('对话内容已复制', 'Conversation copied') : t('复制失败，请稍后再试', 'Copy failed. Try again shortly.'), ok ? 'success' : 'error')
  }

  const copyMessage = async (message: ChatMessage) => {
    const ok = await copyText(message.text || '')
      onToast(ok ? t('回应已复制', 'Response copied') : t('复制失败，请稍后再试', 'Copy failed. Try again shortly.'), ok ? 'success' : 'error')
  }

  const contextLine = useMemo(() => [workspace, modelName].filter(Boolean).join(' · '), [workspace, modelName])
  return (
    <div className={headerElevated ? 'page chat-page is-scrolled' : 'page chat-page'}>
      <div className="chat-ambient" aria-hidden="true"><span /><span /><span /></div>

      <header className="chat-header glass">
            <IconButton icon="arrow-left" label={t('返回会话列表', 'Back to chats')} tone="plain" onClick={onBack} />
        <div className="chat-header__title">
          <div className="chat-header__name">{title}</div>
          <div className="chat-header__meta">
          {running && <><StatusDot /><span className="chat-header__working">{t('正在工作', 'Working')}</span><span>·</span></>}
            <span>{contextLine || 'DeepSeek Harness'}</span>
          </div>
        </div>
          {!fatal && <IconButton icon="edit" label={t('重命名会话', 'Rename chat')} tone="plain" size="sm" onClick={openRename} />}
          <IconButton icon="more" label={t('更多会话操作', 'More chat actions')} tone="plain" onClick={() => setMoreOpen(true)} />
      </header>

      {streamState === 'reconnecting' && (
          <div className="chat-banner chat-banner--soft" role="status"><Spinner className="spinner--xs" /><span>{t('连接有些波动，正在重新同步…', 'Connection is unstable. Resyncing…')}</span></div>
      )}
      {streamState === 'offline' && streamError && (
        <div className="chat-banner chat-banner--error" role="alert">
          <Icon name="wifi" size={15} /><span>{streamError}</span>
          {(!fatal || messages.length > 0) && <button type="button" onClick={manualRetry}>{t('重试', 'Retry')}</button>}
        </div>
      )}
      {running && streamState === 'live' && (
        <div className="chat-livebar">
          <span className="chat-livebar__inner"><span className="live-bars"><i /><i /><i /><i /></span>{t('智能体正在电脑上为你工作，你可以随时', 'The agent is working on your computer. You can ')}<span>{t('插话引导', 'steer it')}</span>{t('', ' at any time.')}</span>
        </div>
      )}

      <div className="chat-body">
        <div className="chat-scroller" ref={scroller} onScroll={handleScroll}>
          <div className="chat-messages">
            {messages.length > 0 && (
              <div className="chat-day"><span />{dateDividerLabel()}<span /></div>
            )}
          {transcript.hasMore && <div className="chat-earlier"><CapsulePill icon="clock">{t('仅显示最近的消息', 'Showing recent messages only')}</CapsulePill></div>}

            {loading && messages.length === 0 && (
            <div className="chat-loading" aria-label={t('正在载入会话', 'Loading chat')}>
                <div className="chat-loading__head"><LogoMark size={34} /><div><div className="skeleton skeleton--short" /><div className="skeleton skeleton--line" /></div></div>
                <div className="chat-loading__bubble skeleton" />
                <div className="chat-loading__bubble chat-loading__bubble--wide skeleton" />
            <div className="chat-loading__note"><Spinner className="spinner--xs" />{t('正在与 DSH 同步对话…', 'Syncing conversation with DSH…')}</div>
              </div>
            )}

            {!loading && messages.length === 0 && !running && (
              fatal ? (
                <div className="chat-empty chat-empty--fatal">
                  <div className="chat-retry-art"><span /><Icon name="refresh" size={24} /></div>
                  <div className="eyebrow">CONNECTION INTERRUPTED</div>
            <h2><AccentTitle text={t('暂时没能打开这个会话。', 'Could not open this chat.')} accent={t('会话。', 'chat.')} /></h2>
            <p>{t('它可能还在电脑上同步，或已被移除。', 'It may still be syncing on your computer or may have been removed.')}<br />{t('稍等片刻，再同步一次试试。', 'Wait a moment and try syncing again.')}</p>
                  <div className="chat-empty__retry">
            <CapsuleButton variant="primary" size="md" icon="refresh" onClick={manualRetry}>{t('重新同步会话', 'Sync chat again')}</CapsuleButton>
                  </div>
                </div>
              ) : (
                <div className="chat-empty">
                  <div className="chat-empty__visual"><Orb /><span className="chat-empty__halo" /></div>
                  <div className="eyebrow">A FRESH CANVAS</div>
            <h2><AccentTitle text={t('这一刻，只差一个想法。', 'One idea is all it takes.')} accent={t('一个想法。', 'idea.')} /></h2>
            <p>{t('在下方写下你的问题或任务，', 'Write a question or task below,')}<br />{t('电脑上的 DSH 会立刻开始为你工作。', 'and DSH on your computer will get to work.')}</p>
                  <div className="chat-empty__context"><span><Icon name="folder" size={13} />{workspace}</span>{modelName && <span><Icon name="sparkle" size={13} />{modelName}</span>}</div>
                </div>
              )
            )}

            {messages.map((message, index) => {
              if (message.role === 'user') {
                return (
                  <article key={message.id} className="msg msg--user">
                    <div className="msg__bubble msg__bubble--user">
                      {message.attachments && message.attachments.length > 0 && (
                        <div className="msg__files">
                          {message.attachments.map((file, fileIndex) => (
                            <div key={`${file.name}-${fileIndex}`} className="msg__file">
                              <span><Icon name={file.type === 'image' ? 'image' : 'video'} size={15} /></span>
            <div><strong>{file.name}</strong><small>{file.type === 'image' ? t('图片', 'Image') : t('视频 / 文件', 'Video / file')}{file.bytes ? ` · ${sizeLabel(file.bytes)}` : ''}</small></div>
                            </div>
                          ))}
                        </div>
                      )}
                      {message.text && <Markdown text={message.text} />}
                    </div>
                    <div className="msg__meta msg__meta--user">
              {clock(message.at)}<span>·</span>{t('你', 'You')}
              {typeof message.seq === 'number' && <button type="button" className="msg__branch" onClick={() => openFork(message.seq)}><Icon name="layers" size={12} />{t('从这里分支', 'Fork from here')}</button>}
                    </div>
                  </article>
                )
              }
              if (message.role === 'tool') {
                if (index > 0 && messages[index - 1].role === 'tool') return null
                let end = index + 1
                while (end < messages.length && messages[end].role === 'tool') end += 1
                if (end - index === 1) return <ToolRow key={message.id} message={message} />
                return <ToolGroup key={`tools-${message.id}`} messages={messages.slice(index, end)} />
              }

              const isLive = message.id === 'live'
              const isThinking = isLive && (!message.text || message.thinking)
              const statusLabel = message.phase === 'acting' ? t('正在调用工具', 'Calling tools') : message.thinking ? t('正在思考', 'Thinking') : t('正在生成回应', 'Responding')
              const toolPending = running && !isLive && index === messages.length - 1 && message.streaming
              return (
                <article key={message.id} className={cn('msg msg--assistant', isLive && 'is-live')}>
                  <div className="msg__author">
                    <span className="msg__avatar"><LogoMark size={26} /></span>
                    <span className="msg__author-name">Tessera</span>
                    <span className="msg__author-time">{clock(message.at)}</span>
                {isLive && <span className="msg__live-tag"><span className="status-dot status-dot--live" />{t('实时', 'Live')}</span>}
                  </div>
                  {message.text ? (
                    <>
                      <div className="msg__bubble msg__bubble--assistant">
                        <Markdown text={message.text} streaming={isLive && Boolean(message.streaming)} />
                      </div>
                      {isLive && Boolean(message.streaming) && (
                        <div className="msg__generating"><ThinkingDots /><span>{statusLabel}</span></div>
                      )}
                      {!isLive && message.text && (
                        <div className="msg__actions">
                  <button type="button" className="msg__copy" onClick={() => void copyMessage(message)}><Icon name="copy" size={13} />{t('复制', 'Copy')}</button>
                  {typeof message.seq === 'number' && <button type="button" className="msg__copy" onClick={() => openFork(message.seq)}><Icon name="layers" size={13} />{t('从这里分支', 'Fork from here')}</button>}
                        </div>
                      )}
                    </>
                  ) : isThinking ? (
                    <div className="msg__thinking">
                      <span className="msg__thinking-orb"><span /></span>
                      <span className="msg__thinking-text">{statusLabel}</span>
                      <ThinkingDots />
                    </div>
                  ) : (
                <div className="msg__generating"><ThinkingDots /><span>{toolPending ? t('正在整理想法', 'Organizing thoughts') : t('正在准备回应', 'Preparing a response')}</span></div>
                  )}
                </article>
              )
            })}

            {running && !messages.some((message) => message.id === 'live') && !messages.some((message) => message.role === 'tool' && message.status === 'running') && !loading && (
              <div className="msg msg--assistant msg--waiting">
                <div className="msg__author"><span className="msg__avatar"><LogoMark size={26} /></span><span className="msg__author-name">Tessera</span></div>
                <div className="msg__thinking"><span className="msg__thinking-orb"><span /></span><span className="msg__thinking-text">{t('正在思考下一步', 'Thinking through the next step')}</span><ThinkingDots /></div>
              </div>
            )}

            <div className="chat-end-pad" />
          </div>
        </div>

              <button type="button" className={cn('scroll-bottom', !atBottom && messages.length > 0 && 'is-visible')} aria-label={t('回到最新消息', 'Jump to latest message')} onClick={() => scrollToBottom('smooth')}>
          <Icon name="arrow-up" size={18} />
          {running && <span className="scroll-bottom__dot" />}
        </button>
      </div>

      <div className="chat-composer-wrap">
        <MoreFloatingMenu
          open={moreOpen}
          running={running}
          hasCopy={messages.some((message) => message.role !== 'tool' && Boolean(message.text))}
          hasAttachments={pendingFiles.length > 0}
            context={<><span><Icon name="folder" size={12} />{workspace}</span><span><Icon name="cpu" size={12} />{activeSelection ? modelDisplayName(activeSelection.model) : t('默认模型', 'Default model')}</span></>}
          onClose={() => setMoreOpen(false)}
          onAction={(action) => {
            if (action === 'rename') openRename()
            else if (action === 'fork') openFork()
            else if (action === 'resync') { setMoreOpen(false); manualRetry() }
            else if (action === 'copy') void copyConversation()
            else if (action === 'stop') { setMoreOpen(false); setStopOpen(true) }
            else { clearPendingFiles(); setMoreOpen(false) }
          }}
        />
        {(attachmentsError || voiceError) && (
          <div className="composer-error" role="alert">
            <Icon name="alert" size={14} /><span>{attachmentsError || voiceError}</span>
            <button type="button" aria-label={t('关闭提示', 'Dismiss')} onClick={() => { setAttachmentsError(''); setVoiceError('') }}><Icon name="close" size={12} /></button>
          </div>
        )}
            {sendError && <div className="composer-error" role="alert"><Icon name="alert" size={14} /><span>{sendError}</span><button type="button" onClick={() => setSendError('')} aria-label={t('关闭提示', 'Dismiss')}><Icon name="close" size={12} /></button></div>}
        <div className="chat-composer glass">
          {(recording || transcribing) && (
            <div className={`voice-strip${recording ? ' is-recording' : ''}`} role="status">
              <button type="button" className="voice-strip__cancel" aria-label={t('取消录音', 'Cancel recording')} disabled={transcribing} onClick={() => void cancelRecording()}><Icon name="close" size={14} /></button>
              <span className="voice-orb">{recording ? <><i /><i /><i /><i /><i /></> : <Spinner className="spinner--xs" />}</span>
              <div className="voice-strip__copy">
              <strong>{transcribing ? t('正在识别语音…', 'Transcribing…') : t('正在聆听', 'Listening')}</strong>
              <small>{transcribing ? t('正在交给你电脑上的 DSH 转写', 'Sending audio to DSH for transcription') : `${String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:${String(recordingSeconds % 60).padStart(2, '0')} · ${t('点按麦克风完成', 'Tap the microphone when done')}`}</small>
              </div>
              {recording && <button type="button" className="voice-strip__done" onClick={() => void toggleRecording()}>{t('完成', 'Done')}</button>}
            </div>
          )}
          {pendingFiles.length > 0 && (
            <div className="composer-files" aria-label={t('待发送附件', 'Pending attachments')}>
              {pendingFiles.map((item) => (
                <div key={item.id} className={`composer-file${item.status === 'failed' ? ' is-failed' : ''}${item.kind === 'image' ? ' is-image' : ''}`}>
                  {item.kind === 'image' && item.previewUrl ? <img src={item.previewUrl} alt="" /> : <span className="composer-file__glyph"><Icon name={item.kind === 'image' ? 'image' : 'video'} size={20} /></span>}
                  {item.status === 'uploading' && <span className="composer-file__progress" style={{ width: `${Math.round(item.progress * 100)}%` }} />}
                  <div className="composer-file__badge"><Icon name={item.status === 'uploading' ? 'arrow-up' : item.status === 'uploaded' ? 'check' : item.status === 'failed' ? 'alert' : item.kind === 'image' ? 'image' : 'video'} size={11} /><span>{item.name}</span></div>
                <button type="button" aria-label={t(`移除 ${item.name}`, `Remove ${item.name}`)} disabled={sending || item.status === 'uploading'} onClick={() => removePendingFile(item.id)}><Icon name="close" size={11} /></button>
                </div>
              ))}
            </div>
          )}
          <textarea
            ref={textarea}
            className="chat-composer__input"
            value={input}
            onChange={(event) => { setInput(event.target.value); setSendError(''); resize() }}
            onKeyDown={onKeyDown}
            rows={1}
              placeholder={fatal ? t('连接已中断，请返回后重试', 'Connection lost. Go back and try again.') : running ? (mode === 'steer' ? t('插话引导，让它调整方向…', 'Steer the agent and redirect the work…') : t('再发一条，排进当前任务队列…', 'Add another message to the queue…')) : t('继续这个会话…', 'Continue this chat…')}
              aria-label={t('发送消息给 DSH', 'Send a message to DSH')}
            disabled={fatal || recording}
            maxLength={32000}
          />
              <div className="composer-tools" aria-label={t('输入工具', 'Message tools')}>
            <div className="composer-tools__left">
                <button type="button" className="composer-tool" aria-label={t('添加图片', 'Add image')} title={t('添加图片', 'Add image')} disabled={fatal || sending || recording} onClick={() => chooseFiles('image')}><Icon name="image" size={18} /></button>
                <button type="button" className="composer-tool" aria-label={t('添加视频', 'Add video')} title={t('添加视频', 'Add video')} disabled={fatal || sending || recording} onClick={() => chooseFiles('video')}><Icon name="video" size={18} /></button>
                <button type="button" className={cn('composer-tool composer-tool--mic', recording && 'is-recording')} aria-label={recording ? t('完成录音', 'Finish recording') : t('语音输入', 'Voice input')} aria-pressed={recording} title={recording ? t('完成录音', 'Finish recording') : t('语音输入', 'Voice input')} disabled={fatal || sending || transcribing} onClick={() => void toggleRecording()}>{transcribing ? <Spinner className="spinner--xs" /> : <Icon name="mic" size={18} />}{recording && <span className="composer-tool__pulse" />}</button>
                <button type="button" className={cn('composer-tool', moreOpen && 'is-active')} aria-label={t('更多 DSH 能力', 'More DSH actions')} aria-haspopup="dialog" aria-expanded={moreOpen} title={t('更多', 'More')} onClick={() => { setMoreOpen((value) => !value); setModelsOpen(false) }}><Icon name="sliders" size={18} /></button>
            </div>
            <div className="composer-tools__right">
                <button type="button" className="composer-pill composer-pill--model" disabled={fatal} title={t('选择模型', 'Choose model')} onClick={() => { setModelsOpen(true); setMoreOpen(false); if (!modelCatalog && !modelsLoading) void loadModels() }}>
                  <Icon name="cpu" size={13} /><span>{activeSelection ? modelDisplayName(activeSelection.model) : t('选择模型', 'Choose model')}</span><Icon name="chevron-down" size={11} />
              </button>
                <button type="button" className="composer-pill composer-pill--effort" disabled={fatal} title={t('推理强度', 'Reasoning effort')} onClick={() => { setModelsOpen(true); setMoreOpen(false); if (!modelCatalog && !modelsLoading) void loadModels() }}>
                  <Icon name="brain" size={14} /><span>{effortName || (modelCatalog && activeModel && !activeModel.reasoning ? t('固定', 'Fixed') : activeSelection?.reasoningEffort || t('推理', 'Reasoning'))}</span>
              </button>
            </div>
          </div>
          <input ref={fileInput} className="composer-file-input" type="file" multiple tabIndex={-1} aria-hidden="true" onChange={(event) => { addFiles(event.target.files); event.target.value = '' }} />
          <div className="chat-composer__foot">
            {running && !fatal ? (
              <CapsuleButton
                size="sm"
                variant={mode === 'steer' ? 'active' : 'ghost'}
                icon={mode === 'steer' ? 'bolt' : 'layers'}
                className="mode-chip"
                onClick={() => setMode((current) => (current === 'queue' ? 'steer' : 'queue'))}
            title={mode === 'steer' ? t('当前：插话引导。点击切换为排队发送。', 'Current: steer. Tap to switch to queue.') : t('当前：排队发送。点击切换为插话引导。', 'Current: queue. Tap to switch to steer.')}
            aria-label={mode === 'steer' ? t('发送方式：插话引导，点击切换', 'Send mode: steer. Tap to switch.') : t('发送方式：排队发送，点击切换', 'Send mode: queue. Tap to switch.')}
              >
              {mode === 'steer' ? t('插话引导', 'Steer') : t('排队发送', 'Queue')}
              </CapsuleButton>
            ) : (
              null
            )}
            <div className="chat-composer__actions">
              {running && !fatal && (
              <button type="button" className="chat-stop" aria-label={t('停止当前任务', 'Stop current task')} onClick={() => setStopOpen(true)}><Icon name="stop" size={13} /></button>
              )}
              <SmoothCapsule className={cn('chat-send', !canSubmit && 'is-disabled')} capHeight={44} blur={12} tint="transparent" highlight>
              <button type="button" className="chat-send__btn" onClick={() => void submit()} disabled={!canSubmit} aria-label={t('发送消息', 'Send message')}>
                  {sending ? <span className="spinner spinner--sm" /> : <Icon name="arrow-up" size={19} strokeWidth={2.1} />}
                </button>
              </SmoothCapsule>
            </div>
          </div>
        </div>
        <div className="chat-composer__sign"><Icon name="lock" size={10} /><span>{t('由你的 DSH 桌面处理 · 内容留在本地', 'Processed by your DSH desktop · Content stays local')}</span></div>
      </div>

      <ModelPickerSheet
        open={modelsOpen}
        catalog={modelCatalog}
        selection={activeSelection}
        loading={modelsLoading}
        error={modelsError}
        busy={modelBusy}
        onClose={() => setModelsOpen(false)}
        onSelect={(selection) => void chooseModel(selection)}
        onRetry={() => void loadModels()}
      />

      {waitingApproval && <ApprovalDialog approval={waitingApproval} busy={approvalBusy} error={approvalError} onDecision={(decision) => void answerApproval(decision)} />}

        <Sheet open={renameOpen} title={t('重命名会话', 'Rename chat')} eyebrow="SESSION TITLE" onClose={() => !renaming && setRenameOpen(false)}>
          <label className="rename-label" htmlFor="rename-title">{t('会话标题', 'Chat title')}</label>
        <div className={cn('rename-input', renameError && 'has-error')}>
          <input
            id="rename-title"
            value={renameValue}
            onChange={(event) => { setRenameValue(event.target.value); setRenameError('') }}
            maxLength={90}
            autoFocus
            placeholder={t('给这段对话起个名字', 'Name this conversation')}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void confirmRename() } }}
          />
          <span>{renameValue.length}/90</span>
        </div>
        {renameError && <div className="form-error is-visible" role="alert"><Icon name="alert" size={15} /><span>{renameError}</span></div>}
        <div className="sheet-actions">
            <CapsuleButton variant="soft" size="lg" block onClick={() => setRenameOpen(false)} disabled={renaming}>{t('取消', 'Cancel')}</CapsuleButton>
            <CapsuleButton variant="primary" size="lg" block icon="check" onClick={() => void confirmRename()} busy={renaming}>{t('保存标题', 'Save title')}</CapsuleButton>
        </div>
      </Sheet>

        <Sheet open={forkOpen} title={t('创建分支会话', 'Fork conversation')} eyebrow="FORK CONVERSATION" onClose={() => !forking && setForkOpen(false)}>
        <div className="fork-visual"><span><Icon name="layers" size={24} /></span></div>
        <p className="sheet-lead sheet-lead--center">
          {forkSeq === undefined
            ? t('分支会保留当前会话已经完成的上下文，原会话不受影响；之后两条会话可以各自继续。', 'The fork keeps the context completed so far. The original stays unchanged, and both chats can continue independently.')
            : t('分支会保留到这里为止的全部上下文，并成为一条独立会话；原会话不会改变。', 'The fork keeps all context up to this point and becomes an independent chat. The original stays unchanged.')}
        </p>
        <div className="fork-context">
          <span><Icon name="folder" size={13} />{workspace}</span>
              <span><Icon name="message" size={13} />{forkSeq === undefined ? t('最新完整进度', 'Latest complete state') : t(`消息位置 #${forkSeq}`, `Message #${forkSeq}`)}</span>
        </div>
        {forkError && <div className="form-error is-visible" role="alert"><Icon name="alert" size={15} /><span>{forkError}</span></div>}
        <div className="sheet-actions">
            <CapsuleButton variant="soft" size="lg" block onClick={() => setForkOpen(false)} disabled={forking}>{t('取消', 'Cancel')}</CapsuleButton>
            <CapsuleButton variant="primary" size="lg" block icon="layers" onClick={() => void confirmFork()} busy={forking}>{t('创建分支', 'Create fork')}</CapsuleButton>
        </div>
      </Sheet>

        <Sheet open={stopOpen} title={t('停止当前任务？', 'Stop the current task?')} eyebrow="STOP RUNNING TASK" onClose={() => !stopping && setStopOpen(false)}>
        <div className="confirm-visual confirm-visual--stop"><span className="confirm-visual__pulse" /><Icon name="stop" size={30} /></div>
          <p className="sheet-lead sheet-lead--center">{t('DSH 会尽快停止正在进行的思考与工具调用。已经完成的内容会保留在这段对话里，你可以稍后继续。', 'DSH will stop the current reasoning and tool calls as soon as possible. Completed work remains in this conversation so you can continue later.')}</p>
        <div className="sheet-actions">
            <CapsuleButton variant="soft" size="lg" block onClick={() => setStopOpen(false)} disabled={stopping}>{t('继续运行', 'Keep running')}</CapsuleButton>
            <CapsuleButton variant="danger" size="lg" block icon="stop" onClick={() => void confirmStop()} busy={stopping}>{t('停止任务', 'Stop task')}</CapsuleButton>
        </div>
      </Sheet>
    </div>
  )
}
