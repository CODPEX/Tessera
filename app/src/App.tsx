import { useCallback, useEffect, useRef, useState } from 'react'
import {
  activateConnection,
  clearConnection,
  connectionKey,
  createSession,
  getBridgeInfo,
  getOverview,
  listSavedConnections,
  loadConnection,
  rememberConnectionMetadata,
  removeSavedConnection,
  revokeDevice,
  sameConnection,
  saveConnection,
  sendPrompt,
  toTesseraError,
} from './lib/api'
import { useTheme } from './lib/theme'
import { useHardwareBack } from './lib/hardwareBack'
import { normalizeBase } from './lib/utils'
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

function shouldShowWelcome() {
  if (loadConnection()) return false
  try {
    return window.localStorage.getItem(ONBOARDING_KEY) !== 'done'
  } catch {
    return true
  }
}

export default function App() {
  const theme = useTheme()
  const [connection, setConnection] = useState<Connection | null>(() => loadConnection())
  const [devices, setDevices] = useState<Connection[]>(() => listSavedConnections())
  const [firstRun, setFirstRun] = useState(shouldShowWelcome)
  const [info, setInfo] = useState<BridgeInfo | null>(null)
  const [overview, setOverview] = useState<Overview | null>(null)
  const [loading, setLoading] = useState(Boolean(connection))
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<AppTab>('home')
  const [selectedSession, setSelectedSession] = useState<SessionSummary | null>(null)
  const [newChatSignal, setNewChatSignal] = useState(0)
  const [guideOpen, setGuideOpen] = useState(false)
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
    setError('')
    setRefreshing(false)
    setSelectedSession(null)
    setTab('home')
    setGuideOpen(false)
    setFirstRun(false)
    setDeviceSwitcherOpen(false)
    setAddingDevice(false)
    setSwitchingKey(null)
    if (next) {
      setConnection(next)
      setLoading(true)
      notify(switchedNote?.(next.hostName || '下一台已保存的桌面') || `${message ? `${message} ` : ''}已切换到 ${next.hostName || '下一台已保存的桌面'}。`, tone)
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
      return undefined
    }
    setLoading(true)
    setError('')
    void (async () => {
      const results = await Promise.allSettled([getBridgeInfo(connection), getOverview(connection)])
      if (disposed) return
      const [infoResult, overviewResult] = results
      const rejected = results.find((result): result is PromiseRejectedResult => result.status === 'rejected')
      if (rejected) {
        const authError = results.find((result) => result.status === 'rejected' && toTesseraError(result.reason).code === 'UNAUTHORIZED')
        if (authError) {
          resetToPairing('这台手机与电脑的连接已失效，请重新配对。', 'error', (name) => `与上一台电脑的连接已失效，已自动切换到 ${name}。`)
          return
        }
      }
      if (infoResult.status === 'fulfilled') {
        const nextInfo = infoResult.value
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
      const [overviewResult, infoResult] = await Promise.allSettled([getOverview(connection), getBridgeInfo(connection)])
      if (infoResult.status === 'fulfilled') setInfo(infoResult.value)
      if (overviewResult.status === 'rejected') {
        const err = toTesseraError(overviewResult.reason)
        if (err.code === 'UNAUTHORIZED') {
          resetToPairing()
          throw err
        }
        throw err
      }
      if (infoResult.status === 'rejected') {
        const err = toTesseraError(infoResult.reason)
        if (err.code === 'UNAUTHORIZED') {
          resetToPairing()
          throw err
        }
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
      notify(rawError instanceof Error ? rawError.message : '刷新失败，请稍后再试', 'error')
    }
  }, [notify, refreshOverview])

  const onConnected = useCallback((next: Connection) => {
    const stored = saveConnection(next)
    preloaded.current = null
    setDevices(listSavedConnections())
    setInfo(null)
    setOverview(null)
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
    setGuideOpen(false)
    notify(`已连接到 ${stored.hostName || stored.deviceName || '你的桌面'}`, 'success')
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
    if (!connection) throw new Error('请先连接你的电脑。')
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
        workspace: session.workspace !== '工作区' ? session.workspace : '工作区',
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
      resetToPairing('已清除本机连接。电脑暂时不可达，访问令牌未能在线撤销。', 'default')
      return
    }
    resetToPairing(deviceId ? '已断开连接，并撤销当前设备的访问令牌。' : '已清除本机保存的连接。', 'success')
  }

  const handleExpired = useCallback(() => {
    resetToPairing('连接已失效，请在电脑上重新生成配对码。', 'error')
  }, [resetToPairing])

  // Keep the bearer token, but move the transport to another entrance that
  // belongs to the same bridge (public HTTPS ↔ private LAN). We verify both
  // APIs with the existing token before replacing the stored address, so a
  // typo, a dead tunnel or a different server can never become the active one.
  const handleSwitchBase = useCallback(async (nextBase: string) => {
    if (!connection) throw new Error('当前没有可用的连接。')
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
      notify(`${info?.host?.name || target.hostName || '这台电脑'} 已在使用中`, 'default')
      return
    }
    const key = connectionKey(target)
    setSwitchingKey(key)
    try {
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
      setError('')
      setLoading(false)
      setRefreshing(false)
      setSelectedSession(null)
      setGuideOpen(false)
      setTab('home')
      setConnection(active)
      setSwitchingKey(null)
      setDeviceSwitcherOpen(false)
      notify(`已切换到 ${nextInfo.host?.name || stored.hostName || '另一台桌面'}`, 'success')
    } catch (rawError) {
      setSwitchingKey(null)
      const err = toTesseraError(rawError)
      notify(`未能切换到这台电脑：${err.message}`, 'error')
    }
  }, [connection, info?.host?.name, notify, switchingKey])

  const startNewChat = useCallback(() => {
    setSelectedSession(null)
    setTab('home')
    setNewChatSignal((value) => value + 1)
  }, [])

  const activeCount = overview?.sessions.filter((item) => item.running && !item.parentSessionId).length ?? 0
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
          connection={connection}
          session={selectedSession}
          onBack={handleBackFromChat}
          onSessionPatch={handleSessionPatch}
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
                onOpenDevice={() => setTab('device')}
                onToast={notify}
              />
            ) : tab === 'device' ? (
              <DeviceScreen
                connection={connection}
                info={info}
                onRefresh={refreshOverview}
                onSwitchBase={handleSwitchBase}
                onToast={notify}
              />
            ) : tab === 'settings' ? (
              <SettingsScreen
                connection={connection}
                info={info}
                theme={theme.preference}
                onTheme={theme.setPreference}
                onRefresh={refreshOverview}
                onGuide={() => setGuideOpen(true)}
                onDisconnect={handleDisconnect}
                onToast={notify}
              />
            ) : (
              <AboutScreen
                connection={connection}
                info={info}
                onGuide={() => setGuideOpen(true)}
                onToast={notify}
              />
            )}
          </div>
          <BottomNav
            tab={tab}
            onTab={(next) => {
              if (next === 'device') {
                setDeviceSwitcherOpen(true)
                return
              }
              setTab(next)
            }}
            activeCount={activeCount}
            hostName={host?.name}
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
      {guideOpen && connection && (
        <Onboarding
          existingConnection={connection}
          existingInfo={info}
          onPaired={onOnboardingPaired}
          onFinish={() => setGuideOpen(false)}
          onExit={() => setGuideOpen(false)}
          notify={notify}
        />
      )}
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </>
  )
}
