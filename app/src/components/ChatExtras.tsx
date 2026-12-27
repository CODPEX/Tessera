import type { ReactNode } from 'react'
import type { ApprovalPrompt, CatalogModel, ModelCatalog, SessionSelection } from '../types'
import { Icon, type IconName } from './Icon'
import { AccentTitle, Sheet, Spinner } from './ui'
import { useTr } from '../lib/i18n'

const TOOL_NAMES: Record<string, string> = {
  pwsh: '终端命令', bash: '终端命令', read: '读取文件', write: '写入文件', edit: '编辑文件',
  web_search: '网络检索', web_fetch: '读取网页', read_page: '读取网页', tool: '工具调用',
}
const TOOL_NAMES_EN: Record<string, string> = {
  pwsh: 'Terminal command', bash: 'Terminal command', read: 'Read file', write: 'Write file', edit: 'Edit file',
  web_search: 'Web search', web_fetch: 'Read webpage', read_page: 'Read webpage', tool: 'Tool call',
}

export function prettyTool(tool: string, en = false) {
  return (en ? TOOL_NAMES_EN[tool] : TOOL_NAMES[tool]) || tool.replace(/[_-]+/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase())
}

function selectedModel(catalog: ModelCatalog | null, selection: SessionSelection | null) {
  if (!catalog || !selection) return null
  return catalog.groups.find((group) => group.id === selection.provider)?.models.find((model) => model.id === selection.model) || null
}

export function ModelPickerSheet({ open, catalog, selection, loading, error, busy, onClose, onSelect, onRetry }: {
  open: boolean
  catalog: ModelCatalog | null
  selection: SessionSelection | null
  loading: boolean
  error: string
  busy: boolean
  onClose: () => void
  onSelect: (selection: SessionSelection) => void
  onRetry: () => void
}) {
  const t = useTr()
  const current = selectedModel(catalog, selection)
  const chooseModel = (group: { id: string; name: string }, model: CatalogModel) => {
    if (busy || !open) return
    onSelect({ provider: group.id, model: model.id, ...(model.reasoning?.defaultEffort ? { reasoningEffort: model.reasoning.defaultEffort } : {}) })
  }
  return (
    <Sheet open={open} title={t('模型与推理', 'Model and reasoning')} eyebrow="DSH · MODEL ROUTING" onClose={() => !busy && onClose()}>
      <div className="model-sheet__lead">
        <span className="model-sheet__orb"><Icon name="cpu" size={20} /></span>
        <p>{t('由电脑上的 DSH 实时提供可用模型。你的选择会应用到当前会话，并同步为桌面默认。', 'Available models come live from DSH on your computer. Your choice applies to this chat and becomes the desktop default.')}</p>
      </div>
      {loading && !catalog && <div className="model-sheet__state"><Spinner /><span>{t('正在读取模型目录…', 'Loading models…')}</span></div>}
      {error && !catalog && <div className="model-sheet__state model-sheet__state--error"><Icon name="alert" size={18} /><span>{error}</span><button type="button" onClick={onRetry}>{t('重试', 'Retry')}</button></div>}
      {catalog && (
        <div className="model-catalog">
          {catalog.groups.map((group) => (
            <section key={group.id} className="model-group">
              <div className="model-group__label"><span>{group.name}</span><i /></div>
              <div className="model-group__items">
                {group.models.map((model) => {
                  const active = selection?.provider === group.id && selection?.model === model.id
                  return (
                    <button key={model.id} type="button" className={`model-row${active ? ' is-active' : ''}`} disabled={busy} onClick={() => chooseModel(group, model)} aria-pressed={active}>
                      <span className="model-row__mark"><Icon name="sparkle" size={16} /></span>
                      <span className="model-row__copy">
                        <span className="model-row__name">{model.name}{model.badge && <em>{model.badge}</em>}</span>
                        {model.description && <small>{model.description}</small>}
                        <code>{model.id}</code>
                      </span>
                      <span className="model-row__check">{busy && active ? <Spinner className="spinner--xs" /> : active ? <Icon name="check" size={15} /> : null}</span>
                    </button>
                  )
                })}
              </div>
            </section>
          ))}
          {current?.reasoning && (
            <section className="reasoning-block">
              <div className="model-group__label"><span>{t('推理强度', 'Reasoning effort')}</span><i /></div>
              <div className="effort-grid">
                {current.reasoning.efforts.map((effort) => {
                  const active = selection?.reasoningEffort === effort.id
                  return (
                    <button key={effort.id} type="button" className={`effort-card${active ? ' is-active' : ''}`} disabled={busy}
                      onClick={() => onSelect({ provider: selection!.provider, model: selection!.model, reasoningEffort: effort.id })} aria-pressed={active}>
                      <span className="effort-card__bars" aria-hidden="true">{[1, 2, 3].map((n) => <i key={n} style={{ opacity: n <= Math.max(1, current.reasoning!.efforts.findIndex((item) => item.id === effort.id) + 1) ? 1 : 0.22 }} />)}</span>
                      <strong>{effort.name}</strong>
                      {effort.description && <small>{effort.description}</small>}
                      {active && <span className="effort-card__tick"><Icon name="check" size={10} /></span>}
                    </button>
                  )
                })}
              </div>
              <p className="reasoning-note"><Icon name="info" size={12} />{t('思考更久通常能得到更严谨的回答，简单任务选轻量模式响应更快。', 'More reasoning can produce a more careful answer; lighter modes respond faster to simple tasks.')}</p>
            </section>
          )}
          {current && !current.reasoning && <div className="reasoning-none"><Icon name="info" size={14} />{t('当前模型不提供可调节的推理强度。', 'This model does not expose adjustable reasoning effort.')}</div>}
        </div>
      )}
    </Sheet>
  )
}

export function ApprovalDialog({ approval, busy, error, onDecision }: {
  approval: ApprovalPrompt
  busy: boolean
  error: string
  onDecision: (decision: 'allowed-once' | 'rejected') => void
}) {
  const t = useTr()
  const localized = approval.displayReason?.['zh-CN'] || approval.displayReason?.zh || approval.displayReason?.en
  const reason = localized || approval.reason
  return (
    <div className="approval-layer" role="alertdialog" aria-modal="true" aria-labelledby="approval-title" aria-describedby="approval-reason">
      <div className="approval-layer__wash" aria-hidden="true" />
      <section className="approval-card">
        <div className="approval-card__ambient" aria-hidden="true"><span /><span /></div>
        <div className="approval-card__top">
          <span className="approval-card__shield"><Icon name="shield-alert" size={28} /></span>
          <div>
            <div className="eyebrow">ONE-TIME APPROVAL</div>
            <h2 id="approval-title"><AccentTitle text={t('需要你的批准', 'Approval needed')} accent={t('批准', 'needed')} /></h2>
          </div>
          <span className="approval-card__live"><i />{t('等待决定', 'Waiting')}</span>
        </div>
        <p className="approval-card__lead">{t('DSH 在电脑上遇到一项敏感操作，正在等你确认后继续。', 'DSH reached a sensitive operation on your computer and is waiting for your decision.')}</p>
        <div className="approval-tool">
          <span className="approval-tool__icon"><Icon name="terminal" size={19} /></span>
          <div><small>{t('请求使用的工具', 'Requested tool')}</small><strong>{prettyTool(approval.toolName, t('中文', 'English') === 'English')}</strong><code>{approval.toolName}</code></div>
        </div>
        <div id="approval-reason" className="approval-reason">
          <small>{t('为什么需要批准', 'Why approval is needed')}</small>
          <p>{reason || t('这个操作可能访问工作区以外的资源，或对你的电脑产生更改。', 'This operation may access resources outside the workspace or change your computer.')}</p>
        </div>
        <div className="approval-card__notice"><Icon name="shield" size={15} /><span><strong>{t('只允许这一次。', 'Allowed once only.')}</strong>{t('不会自动记住或批准后续操作。', 'Future operations will not be approved automatically.')}</span></div>
        {error && <div className="approval-card__error" role="alert"><Icon name="alert" size={13} />{error}</div>}
        <div className="approval-actions">
          <button type="button" className="approval-btn approval-btn--deny" disabled={busy} onClick={() => onDecision('rejected')}><Icon name="close" size={16} />{t('拒绝', 'Deny')}</button>
          <button type="button" className="approval-btn approval-btn--allow" disabled={busy} onClick={() => onDecision('allowed-once')}>{busy ? <Spinner className="spinner--xs" /> : <Icon name="check" size={17} />}{t('仅此次允许', 'Allow once')}</button>
        </div>
        <div className="approval-card__foot"><Icon name="lock" size={11} />{t('决定通过加密连接传回你的电脑', 'Your decision is sent back over the encrypted connection')}</div>
      </section>
    </div>
  )
}

export function MoreFloatingMenu({ open, running, hasCopy, hasAttachments, context, onClose, onAction }: {
  open: boolean
  running: boolean
  hasCopy: boolean
  hasAttachments: boolean
  context: ReactNode
  onClose: () => void
  onAction: (action: 'rename' | 'fork' | 'resync' | 'copy' | 'stop' | 'clear') => void
}) {
  const t = useTr()
  if (!open) return null
  const items: Array<{ id: 'rename' | 'fork' | 'resync' | 'copy' | 'stop' | 'clear'; icon: IconName; title: string; hint: string; danger?: boolean; disabled?: boolean }> = [
    { id: 'rename', icon: 'edit', title: t('重命名会话', 'Rename chat'), hint: t('给这段对话换个名字', 'Give this conversation a new name') },
    { id: 'fork', icon: 'layers', title: t('从当前进度分支', 'Fork from here'), hint: t('沿完整上下文开始一条独立会话', 'Start a separate chat with the full context') },
    { id: 'resync', icon: 'refresh', title: t('重新同步', 'Sync again'), hint: t('刷新消息与实时连接', 'Refresh messages and the live connection') },
    { id: 'copy', icon: 'copy', title: t('复制对话文本', 'Copy conversation text'), hint: t('把上下文带到别处', 'Take the context somewhere else'), disabled: !hasCopy },
    ...(hasAttachments ? [{ id: 'clear' as const, icon: 'trash' as IconName, title: t('清空待发送附件', 'Clear pending attachments'), hint: t('仅移除尚未发送的文件', 'Remove files that have not been sent') }] : []),
    ...(running ? [{ id: 'stop' as const, icon: 'stop' as IconName, title: t('停止当前任务', 'Stop current task'), hint: t('让 DSH 停止执行', 'Ask DSH to stop'), danger: true }] : []),
  ]
  return (
    <>
      <button type="button" className="composer-dismiss" aria-label={t('关闭更多选项', 'Close more options')} onClick={onClose} />
      <section className="composer-popover" role="dialog" aria-label={t('更多 DSH 操作', 'More DSH actions')}>
        <header className="composer-popover__head">
          <span className="composer-popover__glyph"><Icon name="sparkles" size={18} /></span>
          <div><small>DSH · MORE</small><strong>{t('更多能力', 'More actions')}</strong></div>
          <button type="button" className="composer-popover__close" aria-label={t('关闭', 'Close')} onClick={onClose}><Icon name="close" size={15} /></button>
        </header>
        <div className="composer-popover__context">{context}</div>
        <div className="composer-popover__items">
          {items.map((item) => (
            <button key={item.id} type="button" className={`composer-popover__item${item.danger ? ' is-danger' : ''}`} disabled={item.disabled} onClick={() => onAction(item.id)}>
              <span><Icon name={item.icon} size={17} /></span>
              <div><strong>{item.title}</strong><small>{item.hint}</small></div>
              <Icon name="chevron-right" size={15} />
            </button>
          ))}
        </div>
        <footer className="composer-popover__foot"><Icon name="shield" size={12} />{t('敏感操作由你逐次批准 · 不保存长期授权', 'Sensitive actions require approval each time · No permanent grants')}</footer>
      </section>
    </>
  )
}
