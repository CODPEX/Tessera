import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { SmoothCapsule } from '@claralight-design/smooth-capsule'
import type { HostInfo, Overview, SessionSearchHit, SessionSummary } from '../types'
import { cn, filterSessions, hostName, platformLabel, relativeTime, sessionAccent } from '../lib/utils'
import { useLanguage, useTr, type UiLanguage } from '../lib/i18n'
import { Icon, type IconName } from '../components/Icon'
import { AccentTitle, CapsuleButton, CapsulePill, IconButton, Segmented, Sheet, Spinner } from '../components/ui'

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
  onSearchSessions: (query: string) => Promise<{ items: SessionSearchHit[]; hasMore: boolean }>
  onOpenDevice: () => void
  onToast: (text: string, tone?: 'default' | 'success' | 'error') => void
}

type SessionFilter = 'all' | 'active' | 'idle'

const SUGGESTIONS: Array<{ zh: string; en: string; icon: IconName }> = [
  { zh: '帮我梳理这个项目的架构', en: 'Map this project’s architecture', icon: 'layers' },
  { zh: '修复一个棘手的 Bug', en: 'Fix a tricky bug', icon: 'tool' },
  { zh: '把今天的想法整理成文档', en: 'Turn today’s notes into a document', icon: 'file' },
]

function dateLine(language: UiLanguage) {
  try {
    return new Intl.DateTimeFormat(language === 'en' ? 'en' : 'zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(new Date())
  } catch {
    return ''
  }
}

function greetingLine(language: UiLanguage) {
  const hour = new Date().getHours()
  if (language === 'en') {
    if (hour < 6) return 'Still up'
    if (hour < 12) return 'Good morning'
    if (hour < 18) return 'Good afternoon'
    return 'Good evening'
  }
  if (hour < 6) return '夜深了'
  if (hour < 9) return '早上好'
  if (hour < 12) return '上午好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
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
  onSearchSessions,
  onOpenDevice,
  onToast,
}: HomeScreenProps) {
  const t = useTr()
  const { language } = useLanguage()
  const [prompt, setPrompt] = useState('')
  const [workspaceId, setWorkspaceId] = useState('')
  const [filter, setFilter] = useState<SessionFilter>('all')
  const [starting, setStarting] = useState(false)
  const [workspaceOpen, setWorkspaceOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [query, setQuery] = useState('')
  const [remoteHits, setRemoteHits] = useState<SessionSearchHit[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const textarea = useRef<HTMLTextAreaElement>(null)
  const sessions = overview?.sessions || []

  const workspaces = overview?.workspaces || []
  const selectedWorkspace = workspaces.find((item) => item.id === workspaceId)
  const normalizedQuery = query.trim().toLowerCase()
  const visible = useMemo(() => {
    const filtered = filterSessions(sessions, filter).slice().sort((a, b) => b.updatedAt - a.updatedAt)
    if (!normalizedQuery) return filtered
    const local = sessions.filter((session) => [session.title, session.workspace, session.model, session.cwd]
      .some((value) => String(value || '').toLowerCase().includes(normalizedQuery)))
    const remote = remoteHits.map((hit) => sessions.find((session) => session.id === hit.sessionId)).filter((item): item is SessionSummary => Boolean(item))
    return Array.from(new Map([...local, ...remote].map((session) => [session.id, session])).values())
      .sort((a, b) => b.updatedAt - a.updatedAt)
  }, [sessions, filter, normalizedQuery, remoteHits])
  const snippets = useMemo(() => Object.fromEntries(remoteHits.map((hit) => [hit.sessionId, hit.snippet])), [remoteHits])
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

  useEffect(() => {
    const term = query.trim()
    setRemoteHits([])
    setSearchError('')
    if (term.length < 2) {
      setSearching(false)
      return undefined
    }
    let cancelled = false
    setSearching(true)
    const timer = window.setTimeout(() => {
      void onSearchSessions(term).then((result) => {
        if (cancelled) return
        setRemoteHits(result.items)
      }).catch((rawError) => {
        if (!cancelled) setSearchError(rawError instanceof Error ? rawError.message : t('搜索暂时不可用', 'Search is temporarily unavailable'))
      }).finally(() => {
        if (!cancelled) setSearching(false)
      })
    }, 280)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [query, onSearchSessions])

  const submit = async () => {
    const text = prompt.trim()
    if (!text || starting) return
    setStarting(true)
    try {
      await onStartSession(text, selectedWorkspace?.id)
      setPrompt('')
      requestAnimationFrame(resize)
    } catch (rawError) {
      const message = rawError instanceof Error ? rawError.message : t('新会话创建失败，请稍后再试。', 'Could not start a new session. Try again shortly.')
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

  const hostDisplay = hostNameText || hostName(host?.name || '') || t('你的桌面', 'Your desktop')
  const active = counts.active

  return (
    <div className={scrolled ? 'page home-page is-scrolled' : 'page home-page'} lang={language === 'en' ? 'en' : 'zh-CN'}>
      <header className="app-top astro-top">
        <span className="astro-top__title">{t('会话', 'Chats')}</span>
        <div className="app-top__right">
          <IconButton icon="settings" label={t('打开设备与设置', 'Open devices and settings')} size="sm" onClick={onOpenDevice} className="top-settings" />
        </div>
      </header>

      <div className="home-scroll" onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 8)}>
        <section className="home-hero">
          <div className="home-hero__date"><span className="home-hero__line" />{dateLine(language)}</div>
          <h1><AccentTitle text={language === 'en' ? `${greetingLine(language)}. Pick up where you left off.` : `${greetingLine(language)}，继续手里的工作。`} accent={language === 'en' ? 'left off.' : '工作。'} /></h1>
          <p className="home-hero__sub">{t('从最近会话接着做，或者在下方开始一个新任务。', 'Continue a recent session, or start a new task below.')}</p>
        </section>

        <section className="composer-card glass" aria-label={t('开始新会话', 'Start a new session')}>
          <div className="composer-card__glow" aria-hidden="true" />
          <div className="composer-card__top">
            <CapsulePill tone="violet" icon="plus">{t('新会话', 'New session')}</CapsulePill>
            <button type="button" className="workspace-button" onClick={() => setWorkspaceOpen(true)}>
              <span className="workspace-button__icon"><Icon name="folder" size={14} /></span>
              <span className="workspace-button__name">{selectedWorkspace?.title || t('默认工作区', 'Default workspace')}</span>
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
            placeholder={t('输入任务或问题…', 'Describe a task or ask a question…')}
            aria-label={t('新会话内容', 'New session prompt')}
            maxLength={32000}
          />
          <div className="composer-card__foot">
            <SmoothCapsule className={cn('composer-send', (!prompt.trim() || starting) && 'is-disabled')} capHeight={48} blur={12} tint="transparent" highlight>
              <button type="button" className="composer-send__btn" onClick={() => void submit()} disabled={!prompt.trim() || starting} aria-label={t('发送并开始新会话', 'Send and start a new session')}>
                {starting ? <span className="spinner spinner--sm" /> : <Icon name="arrow-up" size={21} strokeWidth={2.1} />}
              </button>
            </SmoothCapsule>
          </div>
        </section>

        <div className="suggestions" aria-label={t('灵感建议', 'Suggestions')}>
          {SUGGESTIONS.map((item) => (
            <SmoothCapsule key={item.zh} className="suggestion" capHeight={34} blur={12} tint="var(--pill-tint)">
              <button type="button" className="suggestion__btn" onClick={() => chooseSuggestion(t(item.zh, item.en))}>
                <Icon name={item.icon} size={13} />{t(item.zh, item.en)}
              </button>
            </SmoothCapsule>
          ))}
        </div>

        <section className="desk-ribbon glass" aria-label={t('桌面状态', 'Desktop status')}>
          <div className="desk-ribbon__icon"><Icon name="monitor" size={22} /></div>
          <div className="desk-ribbon__main">
            <div className="desk-ribbon__eyebrow">CONNECTED DESKTOP</div>
            <div className="desk-ribbon__name">{hostDisplay}<span className="desk-ribbon__dot" /></div>
          </div>
          <div className="desk-ribbon__meta">
            <span className="desk-ribbon__platform"><Icon name="wifi" size={12} />{platformLabel(host?.platform, true)}</span>
            <span className="desk-ribbon__activity">{active > 0 ? t(`${active} 个任务进行中`, `${active} active ${active === 1 ? 'task' : 'tasks'}`) : t('一切安静如常', 'All quiet')}</span>
          </div>
          <div className="desk-ribbon__wave" aria-hidden="true"><i /><i /><i /><i /><i /></div>
        </section>

        <section className="sessions-section">
          <div className="section-head">
            <div>
              <div className="eyebrow">YOUR THREADS</div>
              <h2><AccentTitle text={normalizedQuery ? t('搜索结果', 'Search results') : t('最近会话', 'Recent chats')} accent={normalizedQuery ? t('结果', 'results') : t('会话', 'chats')} /> <span className="section-head__count">{normalizedQuery ? visible.length : counts.all}</span></h2>
            </div>
            <IconButton icon="refresh" label={t('刷新会话', 'Refresh chats')} size="sm" onClick={onRefresh} disabled={refreshing} className={refreshing ? 'is-spinning' : ''} />
          </div>

          <label className="session-search">
            <span className="session-search__icon"><Icon name="search" size={17} /></span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('搜索标题、工作区或对话内容', 'Search titles, workspaces, or messages')}
              aria-label={t('搜索会话', 'Search chats')}
              enterKeyHint="search"
            />
            {searching ? <span className="session-search__spinner"><Spinner className="spinner--xs" /></span> : query && (
              <button type="button" className="session-search__clear" aria-label={t('清除搜索', 'Clear search')} onClick={() => setQuery('')}>
                <Icon name="close" size={14} />
              </button>
            )}
          </label>
          {searchError && <div className="session-search__note" role="status"><Icon name="info" size={13} /><span>{t(`仅显示本地匹配：${searchError}`, `Showing local matches only: ${searchError}`)}</span></div>}

          <Segmented<SessionFilter>
            value={filter}
            onChange={setFilter}
            className="session-filter"
            options={[
              { value: 'all', label: t(`全部 ${counts.all}`, `All ${counts.all}`) },
              { value: 'active', label: t(`进行中 ${counts.active}`, `Active ${counts.active}`) },
              { value: 'idle', label: t(`空闲 ${counts.idle}`, `Idle ${counts.idle}`) },
            ]}
          />

          {error && !overview && (
            <div className="state-card glass">
              <div className="state-card__icon state-card__icon--error"><Icon name="wifi" size={25} /></div>
              <h3>{t('暂时没有连上桌面', 'Desktop is not connected')}</h3>
              <p>{error}</p>
              <CapsuleButton variant="soft" size="sm" icon="refresh" onClick={onRefresh} busy={refreshing}>{t('再试一次', 'Try again')}</CapsuleButton>
            </div>
          )}

          {loading && !overview && (
            <div className="session-list" aria-label={t('加载会话中', 'Loading chats')}>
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
              <h3>{normalizedQuery ? t('没有找到匹配的会话', 'No matching chats') : filter === 'active' ? t('没有正在进行的任务', 'No active tasks') : filter === 'idle' ? t('没有空闲的会话', 'No idle chats') : t('还没有会话', 'No chats yet')}</h3>
              <p>{normalizedQuery ? t('换一个关键词，或清除搜索查看全部会话。', 'Try another keyword, or clear the search to see every chat.') : filter === 'all' ? t('在上方输入任务，开始第一段会话。', 'Describe a task above to start your first chat.') : t('换一个筛选条件查看其它会话。', 'Choose another filter to see more chats.')}</p>
              {normalizedQuery ? <CapsuleButton variant="soft" size="sm" onClick={() => setQuery('')}>{t('清除搜索', 'Clear search')}</CapsuleButton> : filter !== 'all' && <CapsuleButton variant="soft" size="sm" onClick={() => setFilter('all')}>{t('查看全部会话', 'View all chats')}</CapsuleButton>}
            </div>
          )}

          {error && overview && (
            <div className="inline-alert" role="status"><Icon name="alert" size={15} /><span>{error}</span><button type="button" onClick={onRefresh}>{t('重试', 'Retry')}</button></div>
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
                    <span className="session-card__workspace-name">{session.workspace || t('工作区', 'Workspace')}</span>
                    <span className="session-card__dot">·</span>
                    <span className="session-card__time">{relativeTime(session.updatedAt, language)}</span>
                  </span>
                  {session.running ? (
                    <span className="session-state session-state--running"><LiveBars /><span>{t('正在工作', 'Working')}</span></span>
                  ) : (
                    <span className="session-state session-state--idle"><span className="session-state__check"><Icon name="check" size={10} /></span>{t('已完成', 'Done')}</span>
                  )}
                </span>
                <span className="session-card__middle">
                  <span className="session-card__title">{session.title || t('未命名会话', 'Untitled chat')}</span>
                  <span className="session-card__arrow"><Icon name="arrow-right" size={17} /></span>
                </span>
                {normalizedQuery && snippets[session.id] && <span className="session-card__snippet">{snippets[session.id]}</span>}
                <span className="session-card__bottom">
                  <span className="session-card__model"><span className="model-glyph"><Icon name="sparkle" size={11} /></span>{session.model ? session.model.split('/').at(-1) : 'DeepSeek Harness'}</span>
                  {session.parentSessionId && <span className="session-card__child"><Icon name="layers" size={11} />{t('子会话', 'Child chat')}</span>}
                  {!session.available && <span className="session-card__child">{t('暂不可用', 'Unavailable')}</span>}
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

      <Sheet open={workspaceOpen} title={t('选择工作区', 'Choose workspace')} eyebrow="WORKSPACE" onClose={() => setWorkspaceOpen(false)}>
        <p className="sheet-lead">{t('从 DSH 已注册的工作区中选择。新会话会直接使用该工作区的目录和上下文。', 'Choose a workspace registered in DSH. The new chat uses its directory and context.')}</p>
        <div className="workspace-list">
          <button type="button" className={cn('workspace-option', !selectedWorkspace && 'is-selected')} onClick={() => { setWorkspaceId(''); setWorkspaceOpen(false) }}>
            <span className="workspace-option__icon"><Icon name="sparkles" size={18} /></span>
            <span className="workspace-option__text"><strong>{t('默认工作区', 'Default workspace')}</strong><small>{t('由 DSH 按当前配置自动选择', 'Chosen automatically by DSH')}</small></span>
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
                ? <span className="workspace-option__tag">{t('不可用', 'Unavailable')}</span>
                : workspaceId === item.id
                  ? <span className="workspace-option__check"><Icon name="check" size={14} /></span>
                  : <span className="workspace-option__count">{item.sessionCount}</span>}
            </button>
          ))}
        </div>
        {!workspaces.length && <div className="how-note"><Icon name="info" size={16} /><p>{t('DSH 里还没有已注册的工作区。请在电脑上的 DSH 中添加项目，然后刷新此页。', 'No registered workspaces yet. Add a project in DSH on your computer, then refresh this page.')}</p></div>}
      </Sheet>
    </div>
  )
}
