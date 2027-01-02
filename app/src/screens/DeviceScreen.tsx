import { useCallback, useEffect, useState } from 'react'
import type { BridgeInfo, Connection, Device, RemoteAccessConfig, RemoteAccessInput } from '../types'
import { getRemoteConfig, listDevices, restartRemote, revokeDevice, saveRemoteConfig } from '../lib/api'
import { copyText } from '../lib/native'
import { useLanguage, useTr } from '../lib/i18n'
import { cn, hostName, normalizeBase, platformLabel, relativeTime } from '../lib/utils'
import { Icon } from '../components/Icon'
import { AccentTitle, CapsuleButton, CapsulePill, IconButton, Sheet, Spinner } from '../components/ui'

interface DeviceScreenProps {
  connection: Connection
  info: BridgeInfo | null
  online?: boolean
  latencyMs?: number | null
  onRefresh: () => Promise<void>
  onSwitchBase: (base: string) => Promise<void>
  onToast: (text: string, tone?: 'default' | 'success' | 'error') => void
}

const TUNNEL_MODES: Array<{ id: RemoteAccessConfig['mode']; zh: string; en: string; zhCopy: string; enCopy: string }> = [
  { id: 'off', zh: '关闭公网入口', en: 'Off', zhCopy: '只保留同一 Wi-Fi 下的局域网连接。', enCopy: 'Keep LAN access on trusted Wi-Fi only.' },
  { id: 'cloudflare-quick', zh: '快速隧道', en: 'Quick tunnel', zhCopy: '免账号临时 HTTPS 地址，重启后可能变化。', enCopy: 'Temporary HTTPS URL without an account; it may change.' },
  { id: 'cloudflare-token', zh: '命名隧道', en: 'Named tunnel', zhCopy: '固定域名，适合长期外出访问。', enCopy: 'Stable domain for reliable remote access.' },
  { id: 'external', zh: '自有 HTTPS', en: 'Custom HTTPS', zhCopy: '填写 FRP、ZeroNews 或反代地址。', enCopy: 'Use FRP, ZeroNews, or your reverse proxy.' },
]

export function DeviceScreen({ connection, info, online = true, latencyMs = null, onRefresh, onSwitchBase, onToast }: DeviceScreenProps) {
  const t = useTr()
  const { language } = useLanguage()
  const [devices, setDevices] = useState<Device[]>([])
  const [currentDeviceId, setCurrentDeviceId] = useState('')
  const [devicesLoading, setDevicesLoading] = useState(true)
  const [devicesError, setDevicesError] = useState('')
  const [syncing, setSyncing] = useState(false)
  const [revokeTarget, setRevokeTarget] = useState<Device | null>(null)
  const [revoking, setRevoking] = useState(false)
  const [restartingRemote, setRestartingRemote] = useState(false)
  const [switchingEntry, setSwitchingEntry] = useState<'remote' | 'lan' | ''>('')
  const [scrolled, setScrolled] = useState(false)
  const [remoteConfigOpen, setRemoteConfigOpen] = useState(false)
  const [remoteConfigLoading, setRemoteConfigLoading] = useState(false)
  const [remoteConfigSaving, setRemoteConfigSaving] = useState(false)
  const [remoteConfigError, setRemoteConfigError] = useState('')
  const [remoteMode, setRemoteMode] = useState<RemoteAccessConfig['mode']>('off')
  const [remotePublicUrl, setRemotePublicUrl] = useState('')
  const [remoteProtocol, setRemoteProtocol] = useState<RemoteAccessConfig['protocol']>('http2')
  const [remoteToken, setRemoteToken] = useState('')
  const [remoteHasToken, setRemoteHasToken] = useState(false)

  const loadDevices = useCallback(async () => {
    setDevicesError('')
    try {
      const result = await listDevices(connection)
      setDevices(result.devices)
      setCurrentDeviceId(result.currentDeviceId)
    } catch (rawError) {
      setDevicesError(rawError instanceof Error ? rawError.message : t('无法读取已授权设备。', 'Could not load trusted devices.'))
    } finally {
      setDevicesLoading(false)
    }
  }, [connection])

  useEffect(() => {
    setDevicesLoading(true)
    void loadDevices()
  }, [loadDevices])

  const host = info?.host
  const remote = host?.remote
  const hostDisplay = hostName(host?.name || connection.hostName || '') || t('你的桌面', 'Your desktop')
  const address = normalizeBase(connection.base).replace(/^https?:\/\//, '')
  const currentId = currentDeviceId || info?.device?.id || ''
  const remoteUrl = remote?.active && remote.publicUrl ? normalizeBase(remote.publicUrl) : ''
  const usingRemote = Boolean(remoteUrl && normalizeBase(connection.base) === remoteUrl)
  const lanFallback = usingRemote && host?.addresses?.[0]?.address
    ? normalizeBase(`http://${host.addresses[0].address}:${host.port || 8787}/tessera`)
    : ''
  const remoteRetrying = remote?.state === 'error' && Boolean(remote.retrying)

  const sync = async () => {
    if (syncing) return
    setSyncing(true)
    try {
      await onRefresh()
      await loadDevices()
      onToast(t('已与桌面同步', 'Synced with desktop'), 'success')
    } catch (error) {
      onToast(error instanceof Error ? error.message : t('同步失败，请稍后再试', 'Sync failed. Try again shortly.'), 'error')
    } finally {
      setSyncing(false)
    }
  }

  // While the desktop is provisioning a tunnel or a scheduled retry is pending,
  // follow its status so the phone updates without manual refreshes.
  useEffect(() => {
    if (!remote || !(remote.state === 'starting' || (remote.state === 'error' && remote.retrying))) return undefined
    const timer = window.setInterval(() => {
      void onRefresh().catch(() => undefined)
    }, 3000)
    return () => window.clearInterval(timer)
  }, [remote?.state, remote?.retrying, onRefresh])

  const copyAddress = async () => {
    const ok = await copyText(normalizeBase(connection.base))
    onToast(ok ? t('电脑地址已复制', 'Computer address copied') : t('复制失败，请稍后再试', 'Copy failed. Try again shortly.'), ok ? 'success' : 'error')
  }

  const copyRemote = async () => {
    if (!remote?.publicUrl) return
    const ok = await copyText(remote.publicUrl)
    onToast(ok ? t('公网加密入口已复制', 'Public HTTPS entry copied') : t('复制失败，请稍后再试', 'Copy failed. Try again shortly.'), ok ? 'success' : 'error')
  }

  const retryRemote = async () => {
    if (restartingRemote) return
    setRestartingRemote(true)
    try {
      await restartRemote(connection)
      await onRefresh()
      onToast(t('正在重新建立加密隧道…', 'Restarting the secure tunnel…'), 'success')
    } catch (error) {
      onToast(error instanceof Error ? error.message : t('无法重新启动隧道，请稍后再试', 'Could not restart the tunnel. Try again shortly.'), 'error')
    } finally {
      setRestartingRemote(false)
    }
  }

  const switchEntry = async (which: 'remote' | 'lan') => {
    const target = which === 'remote' ? remoteUrl : lanFallback
    if (!target || switchingEntry) return
    setSwitchingEntry(which)
    try {
      await onSwitchBase(target)
      onToast(which === 'remote' ? t('已切换到公网入口，现在可以使用移动网络', 'Switched to the public entry. Mobile data is ready.') : t('已切回局域网入口', 'Switched back to the LAN entry'), 'success')
    } catch (error) {
      onToast(error instanceof Error ? error.message : t('入口暂时不可用，请稍后再试', 'This entry is temporarily unavailable.'), 'error')
    } finally {
      setSwitchingEntry('')
    }
  }

  const confirmRevoke = async () => {
    if (!revokeTarget || revoking) return
    setRevoking(true)
    try {
      await revokeDevice(connection, revokeTarget.id)
      setDevices((items) => items.filter((item) => item.id !== revokeTarget.id))
      onToast(t(`已撤销「${revokeTarget.name}」的访问权限`, `Revoked access for “${revokeTarget.name}”`), 'success')
      setRevokeTarget(null)
    } catch (error) {
      onToast(error instanceof Error ? error.message : t('撤销失败，请稍后再试', 'Revoke failed. Try again shortly.'), 'error')
    } finally {
      setRevoking(false)
    }
  }

  const openTunnelConfig = async () => {
    setRemoteConfigOpen(true)
    setRemoteConfigLoading(true)
    setRemoteConfigError('')
    setRemoteToken('')
    try {
      const result = await getRemoteConfig(connection)
      setRemoteMode(result.config.mode)
      setRemotePublicUrl(result.config.publicUrl || '')
      setRemoteProtocol(result.config.protocol || 'http2')
      setRemoteHasToken(Boolean(result.config.hasToken))
    } catch (error) {
      const fallback = remote?.mode
      if (fallback === 'off' || fallback === 'external' || fallback === 'cloudflare-quick' || fallback === 'cloudflare-token') setRemoteMode(fallback)
      setRemoteConfigError(error instanceof Error ? error.message : t('无法读取电脑端隧道配置。', 'Could not read tunnel settings from the desktop.'))
    } finally {
      setRemoteConfigLoading(false)
    }
  }

  const applyTunnelConfig = async () => {
    if (remoteConfigSaving) return
    setRemoteConfigError('')
    if (remoteMode === 'external' && !/^https:\/\//i.test(remotePublicUrl.trim())) {
      setRemoteConfigError(t('自有入口必须是 HTTPS 地址。', 'A custom entry must use HTTPS.'))
      return
    }
    if (remoteMode === 'cloudflare-token' && !remotePublicUrl.trim()) {
      setRemoteConfigError(t('命名隧道需要固定公网地址。', 'A named tunnel needs a stable public URL.'))
      return
    }
    if (remoteMode === 'cloudflare-token' && !remoteToken.trim() && !remoteHasToken) {
      setRemoteConfigError(t('请输入 Cloudflare 隧道令牌。', 'Enter the Cloudflare tunnel token.'))
      return
    }
    const input: RemoteAccessInput = {
      mode: remoteMode,
      protocol: remoteProtocol,
      ...(remoteMode === 'external' || remoteMode === 'cloudflare-token' ? { publicUrl: remotePublicUrl.trim() } : {}),
      ...(remoteMode === 'cloudflare-token' && remoteToken.trim() ? { token: remoteToken.trim() } : {}),
    }
    setRemoteConfigSaving(true)
    try {
      await saveRemoteConfig(connection, input)
      setRemoteConfigOpen(false)
      setRemoteToken('')
      await onRefresh()
      onToast(remoteMode === 'off' ? t('已关闭公网入口', 'Public entry disabled') : t('公网入口配置已应用', 'Public entry settings applied'), 'success')
    } catch (error) {
      setRemoteConfigError(error instanceof Error ? error.message : t('保存隧道配置失败。', 'Could not save tunnel settings.'))
    } finally {
      setRemoteConfigSaving(false)
    }
  }

  return (
    <div className={scrolled ? 'page device-page is-scrolled' : 'page device-page'} lang={language === 'en' ? 'en' : 'zh-CN'}>
      <header className="app-top astro-top">
        <span className="astro-top__title">{t('设备', 'Devices')}</span>
        <IconButton icon="refresh" label={t('同步设备状态', 'Sync device status')} size="sm" onClick={() => void sync()} disabled={syncing} className={syncing ? 'is-spinning' : ''} />
      </header>

      <div className="device-scroll" onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 8)}>
        <section className="device-hero">
          <div className="eyebrow"><span className="eyebrow__dot" />DEVICES &amp; ACCESS</div>
          <h1><AccentTitle text={t('你的设备', 'Your devices')} accent={t('设备', 'devices')} /></h1>
          <p>{t('管理这台电脑的连接方式，', 'Manage how this computer is reached,')}<br />{t('以及可以访问它的手机与平板。', 'and which phones and tablets can access it.')}</p>
        </section>

        <section className="desk-card glass" aria-label={t('当前桌面', 'Current desktop')}>
          <div className="desk-card__aurora" aria-hidden="true" />
          <div className="desk-card__top">
            <div className="desk-card__icon">
              <span className="desk-card__icon-ring" />
              <Icon name="monitor" size={32} strokeWidth={1.45} />
            </div>
            <div className="desk-card__identity">
              <div className={cn('desk-card__online', !online && 'is-offline')}>
                <span className={cn('status-dot', online ? 'status-dot--live' : 'status-dot--idle')} />
                {online ? t(`在线${latencyMs != null ? ` · ${latencyMs} ms` : ''}`, `Online${latencyMs != null ? ` · ${latencyMs} ms` : ''}`) : t('离线 · 等待重连', 'Offline · Waiting to reconnect')}
              </div>
              <h2><AccentTitle text={hostDisplay} accent={hostDisplay} /></h2>
              <p>{platformLabel(host?.platform, true)}<span>·</span>{host?.bridgeVersion ? `Tessera Bridge ${host.bridgeVersion}` : t('DSH 远程桥接', 'DSH remote bridge')}</p>
            </div>
            <div className="desk-card__signal" aria-hidden="true"><i /><i /><i /><i /></div>
          </div>
          <button type="button" className="desk-card__address" onClick={() => void copyAddress()}>
            <span className="desk-card__address-icon"><Icon name="link" size={16} /></span>
            <span className="desk-card__address-text"><small>{t('桥接地址', 'BRIDGE ADDRESS')}</small><strong>{address || t('尚未获取', 'Unavailable')}</strong></span>
            <span className="desk-card__copy"><Icon name="copy" size={15} />{t('复制', 'Copy')}</span>
          </button>
          {!!host?.addresses?.length && (
            <div className="desk-card__lan">
              <Icon name="wifi" size={13} />
              <span>{t('局域网地址', 'LAN address')}</span>
              <div>{host.addresses.slice(0, 2).map((item) => <code key={item.address}>{item.address}</code>)}</div>
            </div>
          )}
        </section>

        {remote && (
          <section className={cn('remote-card glass', `remote-card--${remote.state}`)} aria-label={t('外网访问', 'Remote access')} aria-live="polite">
            <div className="remote-card__head">
              <div className="remote-card__icon"><Icon name={remote.mode === 'external' ? 'shield' : 'globe'} size={21} /></div>
              <div className="remote-card__identity">
                <div className="remote-card__eyebrow">
                  REMOTE ACCESS
                  <span className="remote-card__state"><i />{
                    remote.state === 'online' ? t('隧道在线', 'Tunnel online') : remote.state === 'starting' ? t('正在建立', 'Starting') : remote.state === 'error' ? (remoteRetrying ? t('自动重试中', 'Retrying') : t('连接异常', 'Connection issue')) : t('未开启', 'Off')
                  }</span>
                </div>
                <h2><AccentTitle text={remote.mode === 'off' ? t('外网访问', 'Remote access') : remote.label} accent={remote.mode === 'off' ? t('访问', 'access') : undefined} /></h2>
              </div>
              {remote.active && remote.publicUrl && (
                <button type="button" className="remote-card__copy" onClick={() => void copyRemote()}><Icon name="copy" size={13} />{t('复制', 'Copy')}</button>
              )}
            </div>

            {remote.state === 'online' && remote.active && remote.publicUrl && (
              <>
                <button type="button" className="remote-card__url" onClick={() => void copyRemote()} title={t('复制公网加密入口', 'Copy public HTTPS entry')}>
                  <span className="remote-card__protocol">HTTPS</span>
                  <span className="remote-card__host">{remote.publicUrl.replace(/^https:\/\//i, '')}</span>
                </button>
                <p className="remote-card__hint">
                  {remote.mode === 'cloudflare-quick' && t('Cloudflare 临时隧道 · 无需账号；电脑重启后地址会变化，请重新扫码配对。', 'Cloudflare quick tunnel · No account required. The address may change after a desktop restart; pair again from the new QR code.')}
                  {remote.mode === 'cloudflare-token' && t('Cloudflare 命名隧道 · 固定 HTTPS 域名，外出时也能继续电脑上的会话。', 'Cloudflare named tunnel · Stable HTTPS domain for continuing desktop sessions remotely.')}
                  {remote.mode === 'external' && t('外部 HTTPS 入口 · 由你的反向代理、花生壳或 FRP 服务提供。', 'Custom HTTPS entry · Provided by your reverse proxy, FRP, or another HTTPS gateway.')}
                </p>
                <div className="remote-card__actions">
                  {usingRemote ? (
                    <>
                      <span className="remote-card__current"><Icon name="check" size={14} />{t('当前正通过公网入口连接', 'Connected through the public entry')}</span>
                      {lanFallback && (
                        <button type="button" className="remote-card__use remote-card__use--quiet" onClick={() => void switchEntry('lan')} disabled={Boolean(switchingEntry)}>
                          {switchingEntry === 'lan' ? <Spinner className="spinner--sm" /> : <Icon name="wifi" size={14} />}
                          {switchingEntry === 'lan' ? t('正在切回…', 'Switching back…') : t('切回局域网', 'Use LAN')}
                        </button>
                      )}
                    </>
                  ) : (
                    <button type="button" className="remote-card__use" onClick={() => void switchEntry('remote')} disabled={Boolean(switchingEntry)}>
                      {switchingEntry === 'remote' ? <Spinner className="spinner--sm" /> : <Icon name="globe" size={15} />}
                      {switchingEntry === 'remote' ? t('正在切换入口…', 'Switching entry…') : t('使用公网入口连接', 'Connect through public entry')}
                      {!switchingEntry && <Icon name="arrow-right" size={15} />}
                    </button>
                  )}
                </div>
              </>
            )}

            {remote.state === 'starting' && (
              <div className="remote-card__message">
                <Spinner className="spinner--sm" />
                <span><strong>{t('正在建立加密隧道…', 'Starting the secure tunnel…')}</strong><br />{t('Cloudflare 正在分配地址，通常只需要十几秒。', 'Cloudflare is assigning an address. This usually takes a few seconds.')}</span>
              </div>
            )}

            {remote.state === 'error' && (
              <>
                <div className="remote-card__message remote-card__message--error">
                  <Icon name="alert" size={16} />
                  <span>
                    {remote.error || t('外网入口暂时不可用，请稍后再试。', 'The public entry is temporarily unavailable. Try again shortly.')}
                    {remoteRetrying && remote.retryLimit ? <><br /><span className="remote-card__retry-note">{t(`电脑端正在自动重试（第 ${remote.retryAttempt || 1} / ${remote.retryLimit} 次），页面会自动更新。`, `The desktop is retrying automatically (${remote.retryAttempt || 1} / ${remote.retryLimit}). This page updates automatically.`)}</span></> : null}
                  </span>
                </div>
                {remote.managed && (
                  <button type="button" className="remote-card__retry" onClick={() => void retryRemote()} disabled={restartingRemote || remoteRetrying}>
                    {restartingRemote ? <Spinner className="spinner--sm" /> : <Icon name="refresh" size={15} />}
                    {restartingRemote ? t('正在重新连接…', 'Reconnecting…') : remoteRetrying ? t('等待自动重试', 'Waiting to retry') : t('重新建立加密隧道', 'Restart secure tunnel')}
                  </button>
                )}
              </>
            )}

            {remote.state === 'off' && (
              <div className="remote-card__message">
                <Icon name="info" size={16} />
                <span>{t('外网访问未开启。可在这里直接设置 Cloudflare 隧道、自有 HTTPS 反向代理或 FRP，也可以从电脑端 DSH 面板配置。', 'Remote access is off. Configure a Cloudflare tunnel, custom HTTPS proxy, or FRP here or from the DSH desktop panel.')}</span>
              </div>
            )}

            <div className="remote-card__actions remote-card__actions--configure">
              <button type="button" className="remote-card__configure" onClick={() => void openTunnelConfig()}>
                <Icon name="sliders" size={15} />{t('设置内网穿透', 'Configure tunnel')}
                <Icon name="chevron-right" size={15} />
              </button>
            </div>
          </section>
        )}

        <section className="device-section">
          <div className="section-head section-head--compact">
            <div>
              <div className="eyebrow">TRUSTED DEVICES</div>
              <h2><AccentTitle text={t('已授权设备', 'Trusted devices')} accent={t('设备', 'devices')} /> <span className="section-head__count">{devices.length || (devicesLoading ? '…' : 1)}</span></h2>
            </div>
            <CapsulePill tone="neutral" icon="shield">{devices.length || 1} / 8</CapsulePill>
          </div>
          <p className="section-lead">{t('以下设备可使用各自的令牌访问这台电脑。不再使用的设备，请及时移除。', 'These devices can access this computer with their own token. Remove any device you no longer use.')}</p>

          {devicesError && (
            <div className="inline-alert" role="status"><Icon name="alert" size={15} /><span>{devicesError}</span><button type="button" onClick={() => void loadDevices()}>{t('重试', 'Retry')}</button></div>
          )}

          <div className="device-list">
            {devicesLoading && !devices.length && [0, 1].map((index) => (
              <div key={index} className="authorized-device glass"><div className="skeleton skeleton--avatar" /><div className="authorized-device__skeleton"><div className="skeleton skeleton--title" /><div className="skeleton skeleton--short" /></div></div>
            ))}
            {devices.map((device) => {
              const current = device.id === currentId
              return (
                <div key={device.id} className={cn('authorized-device glass', current && 'is-current')}>
                  <div className={cn('authorized-device__icon', current ? 'authorized-device__icon--current' : 'authorized-device__icon--other')}>
                    {/pad|tablet/i.test(device.name) ? <Icon name="layers" size={21} /> : <Icon name="phone" size={21} />}
                    {current && <span className="authorized-device__status" />}
                  </div>
                  <div className="authorized-device__info">
                    <div className="authorized-device__name">{device.name}{current && <CapsulePill tone="violet" className="authorized-device__pill">{t('此设备', 'This device')}</CapsulePill>}</div>
                    <div className="authorized-device__meta">{platformLabel(device.platform)}<span>·</span>{current ? t('本机设备', 'This phone') : device.lastSeenAt ? t(`${relativeTime(device.lastSeenAt)}活跃`, `Active ${relativeTime(device.lastSeenAt, 'en')}`) : t('历史设备', 'Previous device')}</div>
                  </div>
                  {!current && (
                    <IconButton icon="trash" label={t(`移除 ${device.name}`, `Remove ${device.name}`)} size="sm" tone="danger" className="authorized-device__remove" onClick={() => setRevokeTarget(device)} />
                  )}
                </div>
              )
            })}
            {!devicesLoading && !devicesError && devices.length === 0 && (
              <div className="state-card state-card--small glass"><div className="state-card__icon"><Icon name="phone" size={22} /></div><h3>{t('只有这台设备', 'Only this device')}</h3><p>{t('当前授权的设备列表暂时为空，你仍然可以正常使用 Tessera。', 'The trusted-device list is empty for now. You can still use Tessera normally.')}</p></div>
            )}
          </div>
          <div className="privacy-note device-privacy">
            <Icon name="shield" size={16} />
            <p>{t('连接令牌只保存在这台手机上，会话仍在你的 DSH 桌面。开启公网入口后，流量会经对应的隧道或反向代理服务加密转发。', 'Access tokens stay on this phone and sessions remain on your DSH desktop. Public traffic is encrypted by the selected tunnel or reverse proxy.')}</p>
          </div>
        </section>
      </div>

      <Sheet open={Boolean(revokeTarget)} title={t('移除这台设备？', 'Remove this device?')} eyebrow="REVOKE ACCESS" onClose={() => !revoking && setRevokeTarget(null)}>
        <div className="confirm-visual confirm-visual--warning"><Icon name="phone" size={28} /><span className="confirm-visual__slash" /></div>
        <p className="sheet-lead sheet-lead--center">{t('移除后，', 'After removal, ')}「{revokeTarget?.name}」{t('将立即失去对', ' will immediately lose access to ')}<strong>{hostDisplay}</strong>{t('的访问权限，需要重新配对才能再次连接。', ' and must pair again before reconnecting.')}</p>
        <div className="sheet-actions">
          <CapsuleButton variant="soft" size="lg" block onClick={() => setRevokeTarget(null)} disabled={revoking}>{t('先保留', 'Keep')}</CapsuleButton>
          <CapsuleButton variant="danger" size="lg" block icon="trash" onClick={() => void confirmRevoke()} busy={revoking}>{t('移除设备', 'Remove device')}</CapsuleButton>
        </div>
      </Sheet>

      <Sheet open={remoteConfigOpen} title={t('内网穿透与公网入口', 'Tunnels and public entry')} eyebrow="HTTPS TUNNEL" onClose={() => !remoteConfigSaving && setRemoteConfigOpen(false)}>
        <p className="sheet-lead">{t('直接从手机配置电脑的 HTTPS 入口。离开同一 Wi-Fi 后仍可回到这台电脑上的 DSH。', 'Configure the desktop HTTPS entry from this phone and keep reaching DSH when away from Wi-Fi.')}</p>
        {remoteConfigLoading ? (
          <div className="tunnel-config-loading"><Spinner className="spinner--sm" /><span>{t('正在读取电脑端配置…', 'Loading desktop settings…')}</span></div>
        ) : (
          <>
            <div className="tunnel-config-modes" role="group" aria-label={t('公网访问模式', 'Public access mode')}>
              {TUNNEL_MODES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={cn('tunnel-config-mode', remoteMode === item.id && 'is-active')}
                  aria-pressed={remoteMode === item.id}
                  onClick={() => { setRemoteMode(item.id); setRemoteConfigError('') }}
                >
                  <strong>{t(item.zh, item.en)}</strong><small>{t(item.zhCopy, item.enCopy)}</small>
                </button>
              ))}
            </div>
            {(remoteMode === 'cloudflare-token' || remoteMode === 'external') && (
              <label className="tunnel-config-field">
                <span>{remoteMode === 'external' ? t('HTTPS 公网地址', 'Public HTTPS URL') : t('固定公网地址', 'Stable public URL')}</span>
                <input value={remotePublicUrl} onChange={(event) => { setRemotePublicUrl(event.target.value); setRemoteConfigError('') }} placeholder="https://dsh.example.com/tessera" inputMode="url" autoCapitalize="none" autoCorrect="off" />
              </label>
            )}
            {remoteMode === 'cloudflare-token' && (
              <label className="tunnel-config-field">
                <span>{t('Cloudflare 隧道令牌', 'Cloudflare tunnel token')}</span>
                <input type="password" value={remoteToken} onChange={(event) => { setRemoteToken(event.target.value); setRemoteConfigError('') }} placeholder={remoteHasToken ? t('已保存，留空保持不变', 'Saved — leave blank to keep it') : t('粘贴隧道令牌', 'Paste tunnel token')} autoComplete="off" />
              </label>
            )}
            {(remoteMode === 'cloudflare-quick' || remoteMode === 'cloudflare-token') && (
              <label className="tunnel-config-field">
                <span>{t('隧道协议', 'Tunnel protocol')}</span>
                <div className="select-control">
                  <select value={remoteProtocol} onChange={(event) => setRemoteProtocol(event.target.value as RemoteAccessConfig['protocol'])}>
                    <option value="http2">{t('HTTP/2（推荐）', 'HTTP/2 (recommended)')}</option><option value="auto">{t('自动选择', 'Automatic')}</option><option value="quic">QUIC</option>
                  </select>
                  <span className="select-control__arrow" aria-hidden="true"><Icon name="chevron-down" size={16} /></span>
                </div>
              </label>
            )}
            <p className="tunnel-config-note">
              {remoteMode === 'off' && t('关闭后仍可通过局域网或当前已保存的入口访问。', 'LAN and previously saved entries remain available when this is off.')}
              {remoteMode === 'cloudflare-quick' && t('配置保存在电脑端并立即启动 cloudflared，临时地址变化后请重新扫码。', 'The desktop saves this and starts cloudflared immediately. Pair again if the temporary URL changes.')}
              {remoteMode === 'cloudflare-token' && t('令牌只保存到电脑本机私有配置，不会回传到手机或日志。', 'The token is stored only in private desktop settings and is never returned to the phone or logs.')}
              {remoteMode === 'external' && t('Tessera 只登记 HTTPS 地址；FRP、ZeroNews 或反代需要转发到电脑的 8787 端口。', 'Tessera only records the HTTPS URL. FRP, ZeroNews, or your proxy must forward to port 8787 on the desktop.')}
            </p>
            {remoteConfigError && <div className="form-error is-visible" role="alert"><Icon name="alert" size={15} /><span>{remoteConfigError}</span></div>}
            <div className="sheet-actions">
              <CapsuleButton variant="soft" size="lg" block onClick={() => setRemoteConfigOpen(false)} disabled={remoteConfigSaving}>{t('取消', 'Cancel')}</CapsuleButton>
              <CapsuleButton variant="primary" size="lg" block icon="check" onClick={() => void applyTunnelConfig()} busy={remoteConfigSaving}>{t('保存并应用', 'Save and apply')}</CapsuleButton>
            </div>
          </>
        )}
      </Sheet>
    </div>
  )
}
