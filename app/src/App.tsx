import { useCallback, useEffect, useRef, useState } from 'react'
import {
  activateConnection,
  clearConnection,
  connectionKey,
  createSession,
  forkSession,
  getBridgeInfo,
  getOverview,
  listSavedConnections,
  loadConnection,
  rememberConnectionMetadata,
  removeSavedConnection,
  revokeDevice,
  sameConnection,
  saveConnection,
  searchSessions,
  sendPrompt,
  toTesseraError,
} from './lib/api'
import { useTheme } from './lib/theme'
import { useHardwareBack } from './lib/hardwareBack'
import { normalizeBase } from './lib/utils'
import { useTr } from './lib/i18n'
import type { BridgeInfo, Connection, Overview, SessionSummary, ToastMessage, ToastTone } from './types'
import { BottomNav, type AppTab } from './components/BottomNav'
import { DeviceSwitcher } from './components/DeviceSwitcher'
import { ToastViewport } from './components/ui'
import { AddDeviceScreen } from './screens/AddDeviceScreen'
import { HomeScreen } from './screens/HomeScreen'
import { DeviceScreen } from './screens/DeviceScreen'
import { ChatScreen } from './screens/ChatScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { AboutScreen } from './screens/AboutScreen'
import { Onboarding } from './screens/Onboarding'

const ONBOARDING_KEY = 'tessera.onboarding.v1'
type BridgeState = 'checking' | 'online' | 'offline'

function shouldShowWelcome() {
  if (loadConnection()) return false
  try {
    return window.localStorage.getItem(ONBOARDING_KEY) !== 'done'
  } catch {
    return true
  }
}

export default function App() {
  const t = useTr()
  const theme = useTheme()
  const [connection, setConnection] = useState<Connection | null>(() => loadConnection())
  const [devices, setDevices] = useState<Connection[]>(() => listSavedConnections())
  const [firstRun, setFirstRun] = useState(shouldShowWelcome)
  const [info, setInfo] = useState<BridgeInfo | null>(null)
  const [overview, setOverview] = useState<Overview | null>(null)
  const [loading, setLoading] = useState(Boolean(connection))
  const [bridgeState, setBridgeState] = useState<BridgeState>(() => (loadConnection() ? 'checking' : 'offline'))
  const [latencyMs, setLatencyMs] = useState<number | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<AppTab>('home')
  const [selectedSession, setSelectedSession] = useState<SessionSummary | null>(null)
  const [newChatSignal, setNewChatSignal] = useState(0)
  const [deviceSwitcherOpen, setDeviceSwitcherOpen] = useState(false)
  const [addingDevice, setAddingDevice] = useState(false)
  const [switchingKey, setSwitchingKey] = useState<string | null>(null)
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const toastId = useRef(0)
  const toastTimers = useRef(new Map<number, number>())
  const preloaded = useRef<{ connection: Connection; info: BridgeInfo; overview: Overview } | null>(null)

  const dismissToast = useCallback((id: number) => {
    setToasts((items) => items.filter((item) => item.id !== id))
    const timer = toastTimers.current.get(id)
    if (timer) window.clearTimeout(timer)
    toastTimers.current.delete(id)
  }, [])

  const notify = useCallback((text: string, tone: ToastTone = 'default') => {
    const id = ++toastId.current
    setToasts((items) => [...items.slice(-2), { id, text, tone }])
    const timer = window.setTimeout(() => {
      setToasts((items) => items.filter((item) => item.id !== id))
      toastTimers.current.delete(id)
    }, tone === 'error' ? 4600 : 3200)
    toastTimers.current.set(id, timer)
  }, [])

  useEffect(() => {
    const timers = toastTimers.current
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer)
      timers.clear()
    }
  }, [])

  const resetToPairing = useCallback((message?: string, tone: ToastTone = 'default', switchedNote?: (nextName: string) => string) => {
    // Forget this registration only. Other desktops stay available and the
    // next one, when present, takes over immediately without showing setup.
    const next = connection ? removeSavedConnection(connection) : null
    preloaded.current = null
    setDevices(listSavedConnections())
    setInfo(null)
    setOverview(null)
    setBridgeState(next ? 'checking' : 'offline')
    setLatencyMs(null)
    setError('')
    setRefreshing(false)
    setSelectedSession(null)
    setTab('home')
    setFirstRun(false)
    setDeviceSwitcherOpen(false)
    setAddingDevice(false)
    setSwitchingKey(null)
    if (next) {
      setConnection(next)
      setLoading(true)
      notify(switchedNote?.(next.hostName || t('下一台已保存的桌面', 'the next saved desktop')) || `${message ? `${message} ` : ''}${t(`已切换到 ${next.hostName || '下一台已保存的桌面'}。`, `Switched to ${next.hostName || 'the next saved desktop'}.`)}`, tone)
    } else {
      clearConnection()
      setConnection(null)
      setLoading(false)
      if (message) notify(message, tone)
    }
  }, [connection, notify])

  useEffect(() => {
    if (!connection) {
      setInfo(null)
      setOverview(null)
      setError('')
      setLoading(false)
      setBridgeState('offline')
      setLatencyMs(null)
      return undefined
    }
    let disposed = false
    const cached = preloaded.current
    preloaded.current = null
    if (cached && sameConnection(cached.connection, connection) && normalizeBase(cached.connection.base) === normalizeBase(connection.base)) {
      setInfo(cached.info)
      setOverview(cached.overview)
      setError('')
      setLoading(false)
      setBridgeState('online')
      return undefined
    }
    setLoading(true)
    setError('')
    setBridgeState('checking')
    void (async () => {
      const infoStarted = performance.now()
      const timedInfo = getBridgeInfo(connection).then((value) => ({
        value,
        latencyMs: Math.max(1, Math.round(performance.now() - infoStarted)),
      }))
      const results = await Promise.allSettled([timedInfo, getOverview(connection)])
      if (disposed) return
      const [infoResult, overviewResult] = results
      const rejected = results.find((result): result is PromiseRejectedResult => result.status === 'rejected')
      if (rejected) {
        const authError = results.find((result) => result.status === 'rejected' && toTesseraError(result.reason).code === 'UNAUTHORIZED')
        if (authError) {
          resetToPairing(t('这台手机与电脑的连接已失效，请重新配对。', 'This phone’s connection has expired. Pair again.'), 'error', (name) => t(`与上一台电脑的连接已失效，已自动切换到 ${name}。`, `The previous desktop connection expired. Switched to ${name}.`))
          return
        }
      }
      if (infoResult.status === 'fulfilled') {
        const nextInfo = infoResult.value.value
        setLatencyMs(infoResult.value.latencyMs)
        setInfo(nextInfo)
        if (nextInfo?.device?.id || nextInfo?.host?.name) {
          try {
            rememberConnectionMetadata(connection, {
              hostName: nextInfo.host?.name,
              platform: nextInfo.host?.platform,
              deviceId: nextInfo.device?.id,
            })
            setDevices(listSavedConnections())
          } catch {
            /* The live session works even if the display-name cache cannot be saved. */
          }
        }
      }
      if (overviewResult.status === 'fulfilled') {
        setOverview(overviewResult.value)
        setError('')
      } else {
        setError(toTesseraError(overviewResult.reason).message)
      }
      setBridgeState(infoResult.status === 'fulfilled' || overviewResult.status === 'fulfilled' ? 'online' : 'offline')
      setLoading(false)
    })()
    return () => {
      disposed = true
    }
  }, [connection, resetToPairing])

  const refreshOverview = useCallback(async () => {
    if (!connection) return
    setRefreshing(true)
    try {
      const infoStarted = performance.now()
      const timedInfo = getBridgeInfo(connection).then((value) => ({
        value,
        latencyMs: Math.max(1, Math.round(performance.now() - infoStarted)),
      }))
      const [overviewResult, infoResult] = await Promise.allSettled([getOverview(connection), timedInfo])
      if (infoResult.status === 'fulfilled') {
        setInfo(infoResult.value.value)
        setLatencyMs(infoResult.value.latencyMs)
      }
      const unauthorized = [overviewResult, infoResult]
        .find((result) => result.status === 'rejected' && toTesseraError(result.reason).code === 'UNAUTHORIZED')
      if (unauthorized && unauthorized.status === 'rejected') {
        resetToPairing()
        throw toTesseraError(unauthorized.reason)
      }
      setBridgeState(overviewResult.status === 'fulfilled' || infoResult.status === 'fulfilled' ? 'online' : 'offline')
      if (overviewResult.status === 'rejected') {
        throw toTesseraError(overviewResult.reason)
      }
      setOverview(overviewResult.value)
      setError('')
    } finally {
      setRefreshing(false)
    }
  }, [connection, resetToPairing])

  const refreshFromHome = useCallback(async () => {
    try {
      await refreshOverview()
    } catch (rawError) {
      notify(rawError instanceof Error ? rawError.message : t('刷新失败，请稍后再试', 'Refresh failed. Try again shortly.'), 'error')
    }
  }, [notify, refreshOverview])

  const onConnected = useCallback((next: Connection) => {
    const stored = saveConnection(next)
    preloaded.current = null
    setDevices(listSavedConnections())
    setInfo(null)
    setOverview(null)
    setBridgeState('checking')
    setLatencyMs(null)
    setLoading(true)
    setRefreshing(false)
    setError('')
    setSwitchingKey(null)
    setAddingDevice(false)
    setDeviceSwitcherOpen(false)
    setSelectedSession(null)
    setTab('home')
    setConnection(stored)
    setFirstRun(false)
    notify(t(`已连接到 ${stored.hostName || stored.deviceName || '你的桌面'}`, `Connected to ${stored.hostName || stored.deviceName || 'your desktop'}`), 'success')
  }, [notify])

  // Inside the first-run story the connection is saved early, but the guide
  // stays open so the person can see the "ready" confirmation before entering.
  const onOnboardingPaired = useCallback((next: Connection) => {
    const stored = saveConnection(next)
    setDevices(listSavedConnections())
    setError('')
    setConnection(stored)
  }, [])

  const finishWelcome = useCallback(() => {
    try {
      window.localStorage.setItem(ONBOARDING_KEY, 'done')
    } catch {
      /* A locked-down webview may deny storage; welcome is then shown again. */
    }
    setFirstRun(false)
  }, [])

  const handleSessionPatch = useCallback((id: string, patch: Partial<SessionSummary>) => {
    setOverview((previous) => {
      if (!previous) return previous
      const sessions = previous.sessions.map((item) => (item.id === id ? { ...item, ...patch } : item))
      return { ...previous, sessions, activeCount: sessions.filter((item) => item.running && !item.parentSessionId).length }
    })
    setSelectedSession((previous) => (previous && previous.id === id ? { ...previous, ...patch } : previous))
  }, [])

  const handleOpenSession = useCallback((session: SessionSummary) => {
    setSelectedSession(session)
    setTab('home')
  }, [])

  const handleBackFromChat = useCallback(() => {
    setSelectedSession(null)
    void refreshOverview().catch(() => {
      /* error state and toast are handled by the caller-facing flow */
    })
  }, [refreshOverview])

  useHardwareBack(() => {
    if (addingDevice) {
      setAddingDevice(false)
      return true
    }
    if (selectedSession) {
      handleBackFromChat()
      return true
    }
    if (tab !== 'home') {
      setTab('home')
      return true
    }
    return false
  })

  const handleStartSession = async (prompt: string, workspaceId?: string) => {
    if (!connection) throw new Error(t('请先连接你的电脑。', 'Connect your computer first.'))
    try {
      const title = prompt.replace(/\s+/g, ' ').trim().slice(0, 36)
      const { session } = await createSession(connection, { workspaceId: workspaceId || undefined, title })
      try {
        await sendPrompt(connection, session.id, prompt, 'queue')
      } catch (rawError) {
        void refreshOverview().catch(() => {})
        throw rawError
      }
      const optimistic: SessionSummary = {
        ...session,
        title: title || session.title,
      workspace: session.workspace !== '工作区' ? session.workspace : t('工作区', 'Workspace'),
        blank: false,
        running: true,
        updatedAt: Date.now(),
      }
      setOverview((previous) => previous ? {
        ...previous,
        sessions: [optimistic, ...previous.sessions.filter((item) => item.id !== optimistic.id)],
        totalCount: previous.totalCount + 1,
        activeCount: previous.activeCount + 1,
      } : previous)
      setSelectedSession(optimistic)
    } catch (rawError) {
      const err = toTesseraError(rawError)
      if (err.code === 'UNAUTHORIZED') {
        resetToPairing()
      }
      throw err
    }
  }

  const handleSearchSessions = useCallback(async (query: string) => {
    if (!connection) return { items: [], hasMore: false }
    try {
      return await searchSessions(connection, query)
    } catch (rawError) {
      const err = toTesseraError(rawError)
      if (err.code === 'UNAUTHORIZED') resetToPairing()
      throw err
    }
  }, [connection, resetToPairing])

  const handleForkSession = useCallback(async (atSeq?: number) => {
    if (!connection || !selectedSession) throw new Error(t('当前没有可分支的会话。', 'There is no session to fork.'))
    try {
      const childId = await forkSession(connection, selectedSession.id, atSeq)
      let child: SessionSummary | null = null
      let nextOverview: Overview | null = null
      for (let attempt = 0; attempt < 4 && !child; attempt += 1) {
        if (attempt > 0) await new Promise((resolve) => window.setTimeout(resolve, 260))
        try {
          nextOverview = await getOverview(connection)
          child = nextOverview.sessions.find((item) => item.id === childId) || null
        } catch { /* the fork already exists; fall back to a local row */ }
      }
      if (nextOverview) setOverview(nextOverview)
      const nextSession: SessionSummary = child || {
        ...selectedSession,
        id: childId,
      title: t(`${selectedSession.title || '会话'}（分支）`, `${selectedSession.title || 'Session'} (fork)`),
        parentSessionId: selectedSession.id,
        running: false,
        updatedAt: Date.now(),
      }
      if (!child) {
        setOverview((previous) => previous ? {
          ...previous,
          sessions: [nextSession, ...previous.sessions.filter((item) => item.id !== childId)],
          totalCount: previous.totalCount + 1,
        } : previous)
      }
      setSelectedSession(nextSession)
      return childId
    } catch (rawError) {
      const err = toTesseraError(rawError)
      if (err.code === 'UNAUTHORIZED') resetToPairing()
      throw err
    }
  }, [connection, resetToPairing, selectedSession])

  const handleDisconnect = async () => {
    if (!connection) return
    const deviceId = info?.device?.id
    let unreachable = false
    if (deviceId) {
      try {
        await revokeDevice(connection, deviceId)
      } catch (rawError) {
        const err = toTesseraError(rawError)
        if (err.code !== 'UNAUTHORIZED') unreachable = true
      }
    }
    if (unreachable) {
      resetToPairing(t('已清除本机连接。电脑暂时不可达，访问令牌未能在线撤销。', 'Local connection cleared. The desktop was unreachable, so its token could not be revoked online.'), 'default')
      return
    }
    resetToPairing(deviceId ? t('已断开连接，并撤销当前设备的访问令牌。', 'Disconnected and revoked this device’s token.') : t('已清除本机保存的连接。', 'Cleared the saved connection from this phone.'), 'success')
  }

  const handleExpired = useCallback(() => {
    resetToPairing(t('连接已失效，请在电脑上重新生成配对码。', 'The connection expired. Generate a new pairing code on your computer.'), 'error')
  }, [resetToPairing])

  // Keep the bearer token, but move the transport to another entrance that
  // belongs to the same bridge (public HTTPS ↔ private LAN). We verify both
  // APIs with the existing token before replacing the stored address, so a
  // typo, a dead tunnel or a different server can never become the active one.
  const handleSwitchBase = useCallback(async (nextBase: string) => {
    if (!connection) throw new Error(t('当前没有可用的连接。', 'No active connection is available.'))
    const normalized = normalizeBase(nextBase)
    if (normalized === normalizeBase(connection.base)) return
    const candidate: Connection = { ...connection, base: normalized }
    const [nextInfo, nextOverview] = await Promise.all([getBridgeInfo(candidate), getOverview(candidate)])
    const stored = saveConnection({
      ...candidate,
      deviceId: nextInfo.device?.id || candidate.deviceId,
      hostName: nextInfo.host?.name || candidate.hostName,
      platform: nextInfo.host?.platform || candidate.platform,
    })
    preloaded.current = { connection: stored, info: nextInfo, overview: nextOverview }
    setDevices(listSavedConnections())
    setInfo(nextInfo)
    setOverview(nextOverview)
    setConnection(stored)
    setError('')
  }, [connection])

  // Validate the target with its own stored token before changing anything.
  // A sleeping desktop or an expired token therefore never disturbs the
  // currently working connection.
  const handleSwitchDevice = useCallback(async (target: Connection) => {
    if (!connection || switchingKey) return
    if (sameConnection(target, connection) && normalizeBase(target.base) === normalizeBase(connection.base)) {
      setDeviceSwitcherOpen(false)
      if (bridgeState !== 'online') {
        try {
          await refreshOverview()
          notify(t(`已重新连接到 ${info?.host?.name || target.hostName || '这台电脑'}`, `Reconnected to ${info?.host?.name || target.hostName || 'this computer'}`), 'success')
        } catch (rawError) {
          notify(rawError instanceof Error ? rawError.message : t('电脑仍然离线', 'The computer is still offline'), 'error')
        }
      } else {
        notify(t(`${info?.host?.name || target.hostName || '这台电脑'} 已在使用中`, `${info?.host?.name || target.hostName || 'This computer'} is already active`), 'default')
      }
      return
    }
    const key = connectionKey(target)
    setSwitchingKey(key)
    try {
      const started = performance.now()
      const [nextInfo, nextOverview] = await Promise.all([getBridgeInfo(target), getOverview(target)])
      const stored = saveConnection({
        ...target,
        deviceId: nextInfo.device?.id || target.deviceId,
        hostName: nextInfo.host?.name || target.hostName,
        platform: nextInfo.host?.platform || target.platform,
      })
      const active = activateConnection(stored)
      preloaded.current = { connection: active, info: nextInfo, overview: nextOverview }
      setDevices(listSavedConnections())
      setInfo(nextInfo)
      setOverview(nextOverview)
      setBridgeState('online')
      setLatencyMs(Math.max(1, Math.round(performance.now() - started)))
      setError('')
      setLoading(false)
      setRefreshing(false)
      setSelectedSession(null)
      setTab('home')
      setConnection(active)
      setSwitchingKey(null)
      setDeviceSwitcherOpen(false)
    notify(t(`已切换到 ${nextInfo.host?.name || stored.hostName || '另一台桌面'}`, `Switched to ${nextInfo.host?.name || stored.hostName || 'another desktop'}`), 'success')
    } catch (rawError) {
      setSwitchingKey(null)
      const err = toTesseraError(rawError)
    notify(t(`未能切换到这台电脑：${err.message}`, `Could not switch to this computer: ${err.message}`), 'error')
    }
  }, [bridgeState, connection, info?.host?.name, notify, refreshOverview, switchingKey, t])

  const startNewChat = useCallback(() => {
    setSelectedSession(null)
    setTab('home')
    setNewChatSignal((value) => value + 1)
  }, [])

  const activeCount = bridgeState === 'online' ? overview?.sessions.filter((item) => item.running && !item.parentSessionId).length ?? 0 : 0
  const host = info?.host || overview?.host

  return (
    <>
      {firstRun || !connection ? (
        <Onboarding
          onPaired={onOnboardingPaired}
          onFinish={finishWelcome}
          onExit={finishWelcome}
          notify={notify}
        />
      ) : addingDevice && connection ? (
        <AddDeviceScreen
          onConnected={onConnected}
          onCancel={() => setAddingDevice(false)}
          notify={notify}
        />
      ) : selectedSession ? (
        <ChatScreen
          key={selectedSession.id}
          connection={connection}
          session={selectedSession}
          onBack={handleBackFromChat}
          onSessionPatch={handleSessionPatch}
          onForkSession={handleForkSession}
          onSessionExpired={handleExpired}
          onToast={notify}
        />
      ) : (
        <div className="app-shell">
          <div className="app-shell__stage" key={tab}>
            {tab === 'home' ? (
              <HomeScreen
                overview={overview}
                host={host}
                loading={loading}
                refreshing={refreshing}
                error={error}
                newChatSignal={newChatSignal}
                onRefresh={() => void refreshFromHome()}
                onOpenSession={handleOpenSession}
                onStartSession={handleStartSession}
                onSearchSessions={handleSearchSessions}
                onOpenDevice={() => setTab('device')}
                onToast={notify}
              />
            ) : tab === 'device' ? (
              <DeviceScreen
                connection={connection}
                info={info}
                online={bridgeState === 'online'}
                latencyMs={latencyMs}
                onRefresh={refreshOverview}
                onSwitchBase={handleSwitchBase}
                onToast={notify}
              />
            ) : tab === 'settings' ? (
              <SettingsScreen
                connection={connection}
                info={info}
                online={bridgeState === 'online'}
                checking={bridgeState === 'checking'}
                latencyMs={latencyMs}
                theme={theme.preference}
                onTheme={theme.setPreference}
                onRefresh={refreshOverview}
                onOpenDevice={() => setTab('device')}
                onDisconnect={handleDisconnect}
                onToast={notify}
              />
            ) : (
              <AboutScreen
                connection={connection}
                info={info}
                online={bridgeState === 'online'}
                latencyMs={latencyMs}
                onToast={notify}
              />
            )}
          </div>
          <BottomNav
            tab={tab}
            onTab={setTab}
            onDeskPill={() => setDeviceSwitcherOpen(true)}
            activeCount={activeCount}
            hostName={host?.name || connection?.hostName}
            online={bridgeState === 'online'}
            checking={bridgeState === 'checking'}
            latencyMs={latencyMs}
            onRefresh={() => void refreshFromHome()}
            refreshing={refreshing}
          />
        </div>
      )}
      <DeviceSwitcher
        open={deviceSwitcherOpen && Boolean(connection)}
        devices={devices}
        active={connection}
        info={info}
        online={bridgeState === 'online'}
        latencyMs={latencyMs}
        switchingKey={switchingKey}
        onClose={() => { if (!switchingKey) setDeviceSwitcherOpen(false) }}
        onSwitch={(target) => void handleSwitchDevice(target)}
        onAdd={() => {
          setDeviceSwitcherOpen(false)
          setAddingDevice(true)
        }}
        onManage={() => {
          setDeviceSwitcherOpen(false)
          setTab('device')
        }}
      />
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </>
  )
}
