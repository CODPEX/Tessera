import { useCallback, useEffect, useState } from 'react'
import type { BridgeInfo, Connection, Device } from '../types'
import { listDevices, restartRemote, revokeDevice } from '../lib/api'
import { copyText } from '../lib/native'
import { cn, hostName, normalizeBase, platformLabel, relativeTime } from '../lib/utils'
import { Icon } from '../components/Icon'
import { CapsuleButton, CapsulePill, IconButton, Sheet, Spinner } from '../components/ui'

interface DeviceScreenProps {
  connection: Connection
  info: BridgeInfo | null
  onRefresh: () => Promise<void>
  onSwitchBase: (base: string) => Promise<void>
  onToast: (text: string, tone?: 'default' | 'success' | 'error') => void
}

export function DeviceScreen({ connection, info, onRefresh, onSwitchBase, onToast }: DeviceScreenProps) {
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

  const loadDevices = useCallback(async () => {
    setDevicesError('')
    try {
      const result = await listDevices(connection)
      setDevices(result.devices)
      setCurrentDeviceId(result.currentDeviceId)
    } catch (rawError) {
      setDevicesError(rawError instanceof Error ? rawError.message : '无法读取已授权设备。')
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
  const hostDisplay = hostName(host?.name || connection.deviceName || '') || '你的桌面'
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
      onToast('已与桌面同步', 'success')
    } catch (error) {
      onToast(error instanceof Error ? error.message : '同步失败，请稍后再试', 'error')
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
    onToast(ok ? '电脑地址已复制' : '复制失败，请稍后再试', ok ? 'success' : 'error')
  }

  const copyRemote = async () => {
    if (!remote?.publicUrl) return
    const ok = await copyText(remote.publicUrl)
    onToast(ok ? '公网加密入口已复制' : '复制失败，请稍后再试', ok ? 'success' : 'error')
  }

  const retryRemote = async () => {
    if (restartingRemote) return
    setRestartingRemote(true)
    try {
      await restartRemote(connection)
      await onRefresh()
      onToast('正在重新建立加密隧道…', 'success')
    } catch (error) {
      onToast(error instanceof Error ? error.message : '无法重新启动隧道，请稍后再试', 'error')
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
      onToast(which === 'remote' ? '已切换到公网入口，现在可以使用移动网络' : '已切回局域网入口', 'success')
    } catch (error) {
      onToast(error instanceof Error ? error.message : '入口暂时不可用，请稍后再试', 'error')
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
      onToast(`已撤销「${revokeTarget.name}」的访问权限`, 'success')
      setRevokeTarget(null)
    } catch (error) {
      onToast(error instanceof Error ? error.message : '撤销失败，请稍后再试', 'error')
    } finally {
      setRevoking(false)
    }
  }

  return (
    <div className={scrolled ? 'page device-page is-scrolled' : 'page device-page'}>
      <header className="app-top astro-top">
        <span className="astro-top__title">设备</span>
        <IconButton icon="refresh" label="同步设备状态" size="sm" onClick={() => void sync()} disabled={syncing} className={syncing ? 'is-spinning' : ''} />
      </header>

      <div className="device-scroll" onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 8)}>
        <section className="device-hero">
          <div className="eyebrow"><span className="eyebrow__dot" />DEVICES &amp; ACCESS</div>
          <h1>你的<span className="serif">设备</span></h1>
          <p>管理这台电脑的连接方式，<br />以及可以访问它的手机与平板。</p>
        </section>

        <section className="desk-card glass" aria-label="当前桌面">
          <div className="desk-card__aurora" aria-hidden="true" />
          <div className="desk-card__top">
            <div className="desk-card__icon">
              <span className="desk-card__icon-ring" />
              <Icon name="monitor" size={32} strokeWidth={1.45} />
            </div>
            <div className="desk-card__identity">
              <div className="desk-card__online"><span className="status-dot status-dot--live" />在线 · 桥接正常</div>
              <h2>{hostDisplay}</h2>
              <p>{platformLabel(host?.platform, true)}<span>·</span>{host?.bridgeVersion ? `Tessera Bridge ${host.bridgeVersion}` : 'DSH 远程桥接'}</p>
            </div>
            <div className="desk-card__signal" aria-hidden="true"><i /><i /><i /><i /></div>
          </div>
          <button type="button" className="desk-card__address" onClick={() => void copyAddress()}>
            <span className="desk-card__address-icon"><Icon name="link" size={16} /></span>
            <span className="desk-card__address-text"><small>BRIDGE ADDRESS</small><strong>{address || '尚未获取'}</strong></span>
            <span className="desk-card__copy"><Icon name="copy" size={15} />复制</span>
          </button>
          {!!host?.addresses?.length && (
            <div className="desk-card__lan">
              <Icon name="wifi" size={13} />
              <span>局域网地址</span>
              <div>{host.addresses.slice(0, 2).map((item) => <code key={item.address}>{item.address}</code>)}</div>
            </div>
          )}
        </section>

        {remote && (
          <section className={cn('remote-card glass', `remote-card--${remote.state}`)} aria-label="外网访问" aria-live="polite">
            <div className="remote-card__head">
              <div className="remote-card__icon"><Icon name={remote.mode === 'external' ? 'shield' : 'globe'} size={21} /></div>
              <div className="remote-card__identity">
                <div className="remote-card__eyebrow">
                  REMOTE ACCESS
                  <span className="remote-card__state"><i />{
                    remote.state === 'online' ? '隧道在线' : remote.state === 'starting' ? '正在建立' : remote.state === 'error' ? (remoteRetrying ? '自动重试中' : '连接异常') : '未开启'
                  }</span>
                </div>
                <h2>{remote.mode === 'off' ? '外网访问' : remote.label}</h2>
              </div>
              {remote.active && remote.publicUrl && (
                <button type="button" className="remote-card__copy" onClick={() => void copyRemote()}><Icon name="copy" size={13} />复制</button>
              )}
            </div>

            {remote.state === 'online' && remote.active && remote.publicUrl && (
              <>
                <button type="button" className="remote-card__url" onClick={() => void copyRemote()} title="复制公网加密入口">
                  <span className="remote-card__protocol">HTTPS</span>
                  <span className="remote-card__host">{remote.publicUrl.replace(/^https:\/\//i, '')}</span>
                </button>
                <p className="remote-card__hint">
                  {remote.mode === 'cloudflare-quick' && 'Cloudflare 临时隧道 · 无需账号；电脑重启后地址会变化，请重新扫码配对。'}
                  {remote.mode === 'cloudflare-token' && 'Cloudflare 命名隧道 · 固定 HTTPS 域名，外出时也能继续电脑上的会话。'}
                  {remote.mode === 'external' && '外部 HTTPS 入口 · 由你的反向代理、花生壳或 FRP 服务提供。'}
                </p>
                <div className="remote-card__actions">
                  {usingRemote ? (
                    <>
                      <span className="remote-card__current"><Icon name="check" size={14} />当前正通过公网入口连接</span>
                      {lanFallback && (
                        <button type="button" className="remote-card__use remote-card__use--quiet" onClick={() => void switchEntry('lan')} disabled={Boolean(switchingEntry)}>
                          {switchingEntry === 'lan' ? <Spinner className="spinner--sm" /> : <Icon name="wifi" size={14} />}
                          {switchingEntry === 'lan' ? '正在切回…' : '切回局域网'}
                        </button>
                      )}
                    </>
                  ) : (
                    <button type="button" className="remote-card__use" onClick={() => void switchEntry('remote')} disabled={Boolean(switchingEntry)}>
                      {switchingEntry === 'remote' ? <Spinner className="spinner--sm" /> : <Icon name="globe" size={15} />}
                      {switchingEntry === 'remote' ? '正在切换入口…' : '使用公网入口连接'}
                      {!switchingEntry && <Icon name="arrow-right" size={15} />}
                    </button>
                  )}
                </div>
              </>
            )}

            {remote.state === 'starting' && (
              <div className="remote-card__message">
                <Spinner className="spinner--sm" />
                <span><strong>正在建立加密隧道…</strong><br />Cloudflare 正在分配地址，通常只需要十几秒。</span>
              </div>
            )}

            {remote.state === 'error' && (
              <>
                <div className="remote-card__message remote-card__message--error">
                  <Icon name="alert" size={16} />
                  <span>
                    {remote.error || '外网入口暂时不可用，请稍后再试。'}
                    {remoteRetrying && remote.retryLimit ? <><br /><span className="remote-card__retry-note">电脑端正在自动重试（第 {remote.retryAttempt || 1} / {remote.retryLimit} 次），页面会自动更新。</span></> : null}
                  </span>
                </div>
                {remote.managed && (
                  <button type="button" className="remote-card__retry" onClick={() => void retryRemote()} disabled={restartingRemote || remoteRetrying}>
                    {restartingRemote ? <Spinner className="spinner--sm" /> : <Icon name="refresh" size={15} />}
                    {restartingRemote ? '正在重新连接…' : remoteRetrying ? '等待自动重试' : '重新建立加密隧道'}
                  </button>
                )}
              </>
            )}

            {remote.state === 'off' && (
              <div className="remote-card__message">
                <Icon name="info" size={16} />
                <span>外网访问未开启。在电脑端 DSH 的 Tessera 插件中启用 Cloudflare 隧道，或填写你的 HTTPS 反向代理地址后，这里会出现公网加密入口。</span>
              </div>
            )}
          </section>
        )}

        <section className="device-section">
          <div className="section-head section-head--compact">
            <div>
              <div className="eyebrow">TRUSTED DEVICES</div>
              <h2>已授权设备 <span className="section-head__count">{devices.length || (devicesLoading ? '…' : 1)}</span></h2>
            </div>
            <CapsulePill tone="neutral" icon="shield">{devices.length || 1} / 8</CapsulePill>
          </div>
          <p className="section-lead">以下设备可使用各自的令牌访问这台电脑。不再使用的设备，请及时移除。</p>

          {devicesError && (
            <div className="inline-alert" role="status"><Icon name="alert" size={15} /><span>{devicesError}</span><button type="button" onClick={() => void loadDevices()}>重试</button></div>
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
                    <div className="authorized-device__name">{device.name}{current && <CapsulePill tone="violet" className="authorized-device__pill">此设备</CapsulePill>}</div>
                    <div className="authorized-device__meta">{platformLabel(device.platform)}<span>·</span>{current ? '当前在线' : device.lastSeenAt ? `${relativeTime(device.lastSeenAt)}活跃` : '历史设备'}</div>
                  </div>
                  {!current && (
                    <IconButton icon="trash" label={`移除 ${device.name}`} size="sm" tone="danger" className="authorized-device__remove" onClick={() => setRevokeTarget(device)} />
                  )}
                </div>
              )
            })}
            {!devicesLoading && !devicesError && devices.length === 0 && (
              <div className="state-card state-card--small glass"><div className="state-card__icon"><Icon name="phone" size={22} /></div><h3>只有这台设备</h3><p>当前授权的设备列表暂时为空，你仍然可以正常使用 Tessera。</p></div>
            )}
          </div>
          <div className="privacy-note device-privacy">
            <Icon name="shield" size={16} />
            <p>连接令牌只保存在这台手机上，会话仍在你的 DSH 桌面。开启公网入口后，流量会经对应的隧道或反向代理服务加密转发。</p>
          </div>
        </section>
      </div>

      <Sheet open={Boolean(revokeTarget)} title="移除这台设备？" eyebrow="REVOKE ACCESS" onClose={() => !revoking && setRevokeTarget(null)}>
        <div className="confirm-visual confirm-visual--warning"><Icon name="phone" size={28} /><span className="confirm-visual__slash" /></div>
        <p className="sheet-lead sheet-lead--center">移除后，「{revokeTarget?.name}」将立即失去对 <strong>{hostDisplay}</strong> 的访问权限，需要重新配对才能再次连接。</p>
        <div className="sheet-actions">
          <CapsuleButton variant="soft" size="lg" block onClick={() => setRevokeTarget(null)} disabled={revoking}>先保留</CapsuleButton>
          <CapsuleButton variant="danger" size="lg" block icon="trash" onClick={() => void confirmRevoke()} busy={revoking}>移除设备</CapsuleButton>
        </div>
      </Sheet>
    </div>
  )
}
