import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { SmoothCapsule } from '@claralight-design/smooth-capsule'
import type { HostInfo, Overview, SessionSummary } from '../types'
import { cn, filterSessions, hostName, platformLabel, relativeTime, sessionAccent } from '../lib/utils'
import { Icon, type IconName } from '../components/Icon'
import { CapsuleButton, CapsulePill, IconButton, Segmented, Sheet, Spinner } from '../components/ui'

interface HomeScreenProps {
  overview: Overview | null
  host?: HostInfo
  hostNameText?: string
  loading: boolean
  refreshing: boolean
  error: string
  newChatSignal: number
  onRefresh: () => void
  onOpenSession: (session: SessionSummary) => void
  onStartSession: (prompt: string, workspaceId?: string) => Promise<void>
  onOpenDevice: () => void
  onToast: (text: string, tone?: 'default' | 'success' | 'error') => void
}

type SessionFilter = 'all' | 'active' | 'idle'

const SUGGESTIONS: Array<{ text: string; icon: IconName }> = [
  { text: '帮我梳理这个项目的架构', icon: 'layers' },
  { text: '修复一个棘手的 Bug', icon: 'tool' },
  { text: '把今天的想法整理成文档', icon: 'file' },
]

function dateLine() {
  try {
    return new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(new Date())
  } catch {
    return ''
  }
}

function LiveBars() {
  return <span className="live-bars" aria-hidden="true"><i /><i /><i /><i /></span>
}

export function HomeScreen({
  overview,
  host,
  hostNameText,
  loading,
  refreshing,
  error,
  newChatSignal,
  onRefresh,
  onOpenSession,
  onStartSession,
  onOpenDevice,
  onToast,
}: HomeScreenProps) {
  const [prompt, setPrompt] = useState('')
  const [workspaceId, setWorkspaceId] = useState('')
  const [filter, setFilter] = useState<SessionFilter>('all')
  const [starting, setStarting] = useState(false)
  const [workspaceOpen, setWorkspaceOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const sessions = overview?.sessions || []

  const workspaces = overview?.workspaces || []
  const selectedWorkspace = workspaces.find((item) => item.id === workspaceId)
  const visible = useMemo(() => filterSessions(sessions, filter).slice().sort((a, b) => b.updatedAt - a.updatedAt), [sessions, filter])
  const counts = useMemo(() => ({
    all: sessions.filter((s) => !s.blank || s.id).length,
    active: sessions.filter((s) => s.running).length,
    idle: sessions.filter((s) => !s.running).length,
  }), [sessions])

  const resize = () => {
    const el = textarea.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 88), 184)}px`
  }

  useEffect(() => {
    if (newChatSignal > 0) {
      textarea.current?.focus({ preventScroll: false })
    }
  }, [newChatSignal])

  useEffect(() => {
    if (workspaceId && !workspaces.some((item) => item.id === workspaceId && item.available)) setWorkspaceId('')
  }, [workspaceId, workspaces])

  const submit = async () => {
    const text = prompt.trim()
    if (!text || starting) return
    setStarting(true)
    try {
      await onStartSession(text, selectedWorkspace?.id)
      setPrompt('')
      requestAnimationFrame(resize)
    } catch (rawError) {
      const message = rawError instanceof Error ? rawError.message : '新会话创建失败，请稍后再试。'
      onToast(message, 'error')
    } finally {
      setStarting(false)
    }
  }

  const onComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void submit()
    }
  }

  const chooseSuggestion = (text: string) => {
    setPrompt(text)
    requestAnimationFrame(() => {
      resize()
      textarea.current?.focus()
    })
  }

  const hostDisplay = hostNameText || hostName(host?.name || '') || '你的桌面'
  const active = counts.active

  return (
    <div className={scrolled ? 'page home-page is-scrolled' : 'page home-page'}>
      <header className="app-top astro-top">
        <span className="astro-top__title">会话</span>
        <div className="app-top__right">
          <IconButton icon="settings" label="打开设备与设置" size="sm" onClick={onOpenDevice} className="top-settings" />
        </div>
      </header>

      <div className="home-scroll" onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 8)}>
        <section className="home-hero">
          <div className="home-hero__date"><span className="home-hero__line" />{dateLine()}</div>
          <h1>继续手里的工作。</h1>
          <p className="home-hero__sub">从最近会话接着做，或者在下方开始一个新任务。</p>
        </section>

        <section className="composer-card glass" aria-label="开始新会话">
          <div className="composer-card__glow" aria-hidden="true" />
          <div className="composer-card__top">
            <CapsulePill tone="violet" icon="plus">新会话</CapsulePill>
            <button type="button" className="workspace-button" onClick={() => setWorkspaceOpen(true)}>
              <span className="workspace-button__icon"><Icon name="folder" size={14} /></span>
              <span className="workspace-button__name">{selectedWorkspace?.title || '默认工作区'}</span>
              <Icon name="chevron-down" size={14} />
            </button>
          </div>
          <textarea
            ref={textarea}
            className="composer-card__input"
            value={prompt}
            onChange={(event) => { setPrompt(event.target.value); resize() }}
            onKeyDown={onComposerKeyDown}
            rows={2}
            placeholder="输入任务或问题…"
            aria-label="新会话内容"
            maxLength={32000}
          />
          <div className="composer-card__foot">
            <div className="composer-card__hint">
              <span className="command-key">↵</span><span>发送</span>
              <span className="command-key command-key--shift">⇧</span><span>换行</span>
            </div>
            <SmoothCapsule className={cn('composer-send', (!prompt.trim() || starting) && 'is-disabled')} capHeight={48} blur={12} tint="transparent" highlight>
              <button type="button" className="composer-send__btn" onClick={() => void submit()} disabled={!prompt.trim() || starting} aria-label="发送并开始新会话">
                {starting ? <span className="spinner spinner--sm" /> : <Icon name="arrow-up" size={21} strokeWidth={2.1} />}
              </button>
            </SmoothCapsule>
          </div>
        </section>

        <div className="suggestions" aria-label="灵感建议">
          {SUGGESTIONS.map((item) => (
            <SmoothCapsule key={item.text} className="suggestion" capHeight={34} blur={12} tint="var(--pill-tint)">
              <button type="button" className="suggestion__btn" onClick={() => chooseSuggestion(item.text)}>
                <Icon name={item.icon} size={13} />{item.text}
              </button>
            </SmoothCapsule>
          ))}
        </div>

        <section className="desk-ribbon glass" aria-label="桌面状态">
          <div className="desk-ribbon__icon"><Icon name="monitor" size={22} /></div>
          <div className="desk-ribbon__main">
            <div className="desk-ribbon__eyebrow">CONNECTED DESKTOP</div>
            <div className="desk-ribbon__name">{hostDisplay}<span className="desk-ribbon__dot" /></div>
          </div>
          <div className="desk-ribbon__meta">
            <span className="desk-ribbon__platform"><Icon name="wifi" size={12} />{platformLabel(host?.platform, true)}</span>
            <span className="desk-ribbon__activity">{active > 0 ? `${active} 个任务进行中` : '一切安静如常'}</span>
          </div>
          <div className="desk-ribbon__wave" aria-hidden="true"><i /><i /><i /><i /><i /></div>
        </section>

        <section className="sessions-section">
          <div className="section-head">
            <div>
              <div className="eyebrow">YOUR THREADS</div>
              <h2>最近会话 <span className="section-head__count">{counts.all}</span></h2>
            </div>
            <IconButton icon="refresh" label="刷新会话" size="sm" onClick={onRefresh} disabled={refreshing} className={refreshing ? 'is-spinning' : ''} />
          </div>

          <Segmented<SessionFilter>
            value={filter}
            onChange={setFilter}
            className="session-filter"
            options={[
              { value: 'all', label: `全部 ${counts.all}` },
              { value: 'active', label: `进行中 ${counts.active}` },
              { value: 'idle', label: `空闲 ${counts.idle}` },
            ]}
          />

          {error && !overview && (
            <div className="state-card glass">
              <div className="state-card__icon state-card__icon--error"><Icon name="wifi" size={25} /></div>
              <h3>暂时没有连上桌面</h3>
              <p>{error}</p>
              <CapsuleButton variant="soft" size="sm" icon="refresh" onClick={onRefresh} busy={refreshing}>再试一次</CapsuleButton>
            </div>
          )}

          {loading && !overview && (
            <div className="session-list" aria-label="加载会话中">
              {[0, 1, 2].map((index) => (
                <div key={index} className="session-card session-card--skeleton glass">
                  <div className="skeleton skeleton--short" />
                  <div className="skeleton skeleton--title" />
                  <div className="skeleton skeleton--line" />
                </div>
              ))}
            </div>
          )}

          {overview && !error && visible.length === 0 && (
            <div className="state-card glass">
              <div className="state-card__icon"><Icon name="message" size={25} /></div>
              <h3>{filter === 'active' ? '没有正在进行的任务' : filter === 'idle' ? '没有空闲的会话' : '还没有会话'}</h3>
              <p>{filter === 'all' ? '在上方输入任务，开始第一段会话。' : '换一个筛选条件查看其它会话。'}</p>
              {filter !== 'all' && <CapsuleButton variant="soft" size="sm" onClick={() => setFilter('all')}>查看全部会话</CapsuleButton>}
            </div>
          )}

          {error && overview && (
            <div className="inline-alert" role="status"><Icon name="alert" size={15} /><span>{error}</span><button type="button" onClick={onRefresh}>重试</button></div>
          )}

          <div className="session-list">
            {visible.map((session, index) => (
              <button
                key={session.id}
                type="button"
                className={cn('session-card glass', `accent-${sessionAccent(session.id)}`, session.running && 'is-running')}
                style={{ '--stagger': `${Math.min(index, 6) * 45}ms` } as CSSProperties}
                onClick={() => onOpenSession(session)}
              >
                <span className="session-card__aura" aria-hidden="true" />
                <span className="session-card__top">
                  <span className="session-card__workspace">
                    <span className={cn('session-card__tile', `tile-${sessionAccent(session.id)}`)}><Icon name="folder" size={15} /></span>
                    <span className="session-card__workspace-name">{session.workspace || '工作区'}</span>
                    <span className="session-card__dot">·</span>
                    <span className="session-card__time">{relativeTime(session.updatedAt)}</span>
                  </span>
                  {session.running ? (
                    <span className="session-state session-state--running"><LiveBars /><span>正在工作</span></span>
                  ) : (
                    <span className="session-state session-state--idle"><span className="session-state__check"><Icon name="check" size={10} /></span>已完成</span>
                  )}
                </span>
                <span className="session-card__middle">
                  <span className="session-card__title">{session.title || '未命名会话'}</span>
                  <span className="session-card__arrow"><Icon name="arrow-right" size={17} /></span>
                </span>
                <span className="session-card__bottom">
                  <span className="session-card__model"><span className="model-glyph"><Icon name="sparkle" size={11} /></span>{session.model ? session.model.split('/').at(-1) : 'DeepSeek Harness'}</span>
                  {session.parentSessionId && <span className="session-card__child"><Icon name="layers" size={11} />子会话</span>}
                  {!session.available && <span className="session-card__child">暂不可用</span>}
                </span>
              </button>
            ))}
          </div>
        </section>

        <footer className="home-foot">
          <span className="home-foot__line" />
          <span>DESKTOP SESSIONS · ON YOUR PHONE</span>
          <span className="home-foot__line" />
        </footer>
      </div>

      <Sheet open={workspaceOpen} title="选择工作区" eyebrow="WORKSPACE" onClose={() => setWorkspaceOpen(false)}>
        <p className="sheet-lead">从 DSH 已注册的工作区中选择。新会话会直接使用该工作区的目录和上下文。</p>
        <div className="workspace-list">
          <button type="button" className={cn('workspace-option', !selectedWorkspace && 'is-selected')} onClick={() => { setWorkspaceId(''); setWorkspaceOpen(false) }}>
            <span className="workspace-option__icon"><Icon name="sparkles" size={18} /></span>
            <span className="workspace-option__text"><strong>默认工作区</strong><small>由 DSH 按当前配置自动选择</small></span>
            {!selectedWorkspace && <span className="workspace-option__check"><Icon name="check" size={14} /></span>}
          </button>
          {workspaces.map((item, index) => (
            <button
              key={item.id}
              type="button"
              className={cn('workspace-option', workspaceId === item.id && 'is-selected', !item.available && 'is-unavailable')}
              disabled={!item.available}
              onClick={() => { setWorkspaceId(item.id); setWorkspaceOpen(false) }}
            >
              <span className={cn('workspace-option__icon', `accent-${index % 5}`)}><Icon name={item.available ? 'folder' : 'alert'} size={18} /></span>
              <span className="workspace-option__text">
                <strong>{item.title}</strong>
                <small>{item.path}</small>
              </span>
              {!item.available
                ? <span className="workspace-option__tag">不可用</span>
                : workspaceId === item.id
                  ? <span className="workspace-option__check"><Icon name="check" size={14} /></span>
                  : <span className="workspace-option__count">{item.sessionCount}</span>}
            </button>
          ))}
        </div>
        {!workspaces.length && <div className="how-note"><Icon name="info" size={16} /><p>DSH 里还没有已注册的工作区。请在电脑上的 DSH 中添加项目，然后刷新此页。</p></div>}
      </Sheet>
    </div>
  )
}
