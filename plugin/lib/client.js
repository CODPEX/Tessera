// DSH desktop client entry. This file is intentionally plain JavaScript: DSH
// loads it through its ModuleLoader without a build step.
window.__ModuleLoader__.load({
  id: 'dsh-tessera-bridge',
  factory(require) {
    const { createElement: h, Fragment, useCallback, useEffect, useState } = require('react')
    const EN = typeof navigator !== 'undefined' && String(navigator.language || '').toLowerCase().startsWith('en')
    const L = (zh, en) => (EN ? en : zh)
    const LOCALE = EN ? 'en' : 'zh-CN'

    const STYLE_ID = 'dsh-tessera-bridge/client.css'
    const CSS = `
.tessera-root{display:flex;flex-direction:column;gap:14px;width:100%;max-width:820px;color:var(--dsw-alias-label-primary,var(--foreground,#1f2937));font-family:var(--dsw-font-family,system-ui,sans-serif)}
.tessera-hero{display:flex;align-items:center;justify-content:space-between;gap:18px;padding:20px;border:.5px solid var(--dsw-alias-settings-card-stroke,rgba(127,127,127,.25));border-radius:20px;background:linear-gradient(145deg,color-mix(in srgb,var(--dsw-alias-state-business-primary,#5b5ce2) 12%,var(--dsw-alias-settings-card-fill,#fff)),var(--dsw-alias-settings-card-fill,#fff))}
.tessera-kicker{font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--dsw-alias-state-business-primary,#5b5ce2)}
.tessera-hero h2,.tessera-sectionTitle,.tessera-empty h3{font-family:"Alimama ShuHeiTi",var(--dsw-font-family,system-ui,sans-serif);letter-spacing:-.025em}
.tessera-hero h2{margin:5px 0 4px;font-size:25px;line-height:1.2}
.tessera-hero p,.tessera-note{margin:0;color:var(--dsw-alias-label-tertiary,#6b7280);font-size:12px;line-height:1.55}
.tessera-live{display:inline-flex;align-items:center;gap:7px;flex:none;padding:7px 11px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#22a06b) 12%,transparent);color:var(--dsw-alias-state-success-primary,#17845a);font-size:12px;font-weight:650}
.tessera-live i,.tessera-remoteState i{width:7px;height:7px;border-radius:50%;background:currentColor}
.tessera-tabs{display:flex;gap:4px;padding:4px;border-radius:13px;background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.08))}
.tessera-tab{flex:1;min-height:38px;border:0;border-radius:10px;background:transparent;color:var(--dsw-alias-label-secondary,#4b5563);font:inherit;font-size:13px;font-weight:600;cursor:pointer}
.tessera-tab[aria-selected="true"]{background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#111827);box-shadow:0 1px 4px rgba(0,0,0,.12)}
.tessera-card{border:.5px solid var(--dsw-alias-settings-card-stroke,rgba(127,127,127,.25));border-radius:18px;background:var(--dsw-alias-settings-card-fill,#fff);padding:16px}
.tessera-sectionHead{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
.tessera-sectionTitle{margin:0;font-size:18px;line-height:1.25}
.tessera-row{display:flex;align-items:center;justify-content:space-between;gap:14px}
.tessera-pairGrid{display:grid;grid-template-columns:minmax(180px,250px) minmax(0,1fr);gap:20px;align-items:center}
.tessera-qr{width:100%;aspect-ratio:1;padding:9px;border-radius:18px;background:#fff;box-shadow:0 12px 34px -22px rgba(0,0,0,.45)}
.tessera-qr svg{display:block;width:100%;height:100%}
.tessera-code{margin:4px 0 6px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:clamp(25px,4vw,34px);font-weight:750;letter-spacing:.12em;color:var(--dsw-alias-label-primary,#111827)}
.tessera-expiry{display:inline-flex;align-items:center;gap:6px;margin-bottom:14px;color:var(--dsw-alias-label-tertiary,#6b7280);font-size:12px}
.tessera-invites{display:flex;flex-wrap:wrap;gap:7px;margin:12px 0}
.tessera-chip{min-height:32px;padding:5px 10px;border:.5px solid var(--dsw-alias-border-l3,rgba(127,127,127,.3));border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary,#4b5563);font:inherit;font-size:11.5px;cursor:pointer}
.tessera-chip[aria-pressed="true"]{border-color:transparent;background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#5b5ce2) 13%,transparent);color:var(--dsw-alias-state-business-primary,#5b5ce2);font-weight:650}
.tessera-address{display:block;width:100%;min-height:44px;padding:9px 11px;border:.5px solid var(--dsw-alias-border-l3,rgba(127,127,127,.25));border-radius:11px;background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.05));color:var(--dsw-alias-label-primary,#111827);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;text-align:left;word-break:break-all;cursor:pointer}
.tessera-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.tessera-btn{min-height:38px;padding:7px 13px;border:.5px solid var(--dsw-alias-border-l3,rgba(127,127,127,.3));border-radius:11px;background:transparent;color:var(--dsw-alias-label-primary,#111827);font:inherit;font-size:13px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:7px}
.tessera-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.08))}
.tessera-btn:disabled{opacity:.45;cursor:default}
.tessera-btn--primary{border-color:transparent;background:var(--dsw-alias-state-business-primary,#5b5ce2);color:var(--dsw-alias-bg-layer-1,#fff)}
.tessera-btn--danger{color:var(--dsw-alias-state-error-primary,#d14343)}
.tessera-deviceList{display:flex;flex-direction:column;gap:7px}
.tessera-device{display:flex;align-items:center;gap:11px;padding:10px 11px;border-radius:12px;background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.055))}
.tessera-deviceIcon{display:grid;place-items:center;flex:0 0 34px;width:34px;height:34px;border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#5b5ce2) 11%,transparent);color:var(--dsw-alias-state-business-primary,#5b5ce2)}
.tessera-deviceCopy{min-width:0;flex:1}.tessera-deviceCopy strong{display:block;font-size:13px}.tessera-deviceCopy small{display:block;margin-top:2px;color:var(--dsw-alias-label-tertiary,#6b7280);font-size:11px}
.tessera-modeGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.tessera-mode{min-height:72px;padding:12px;border:.5px solid var(--dsw-alias-border-l3,rgba(127,127,127,.26));border-radius:14px;background:transparent;color:var(--dsw-alias-label-primary,#111827);text-align:left;cursor:pointer}
.tessera-mode strong{display:block;font-size:13px}.tessera-mode small{display:block;margin-top:3px;color:var(--dsw-alias-label-tertiary,#6b7280);font-size:11px;line-height:1.45}
.tessera-mode[aria-pressed="true"]{border-color:var(--dsw-alias-state-business-primary,#5b5ce2);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#5b5ce2) 9%,transparent)}
.tessera-field{display:flex;flex-direction:column;gap:6px;margin-top:12px}.tessera-field label{font-size:12px;font-weight:650}.tessera-field input,.tessera-field select{box-sizing:border-box;width:100%;min-height:42px;padding:8px 10px;border:.5px solid var(--dsw-alias-border-l3,rgba(127,127,127,.3));border-radius:11px;background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#111827);font:inherit;font-size:13px}
.tessera-remoteState{display:flex;align-items:center;gap:8px;padding:11px 12px;border-radius:12px;background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.06));font-size:12px;line-height:1.45}
.tessera-remoteState[data-state="online"]{color:var(--dsw-alias-state-success-primary,#17845a);background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#22a06b) 10%,transparent)}
.tessera-remoteState[data-state="error"]{color:var(--dsw-alias-state-error-primary,#d14343);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#d14343) 10%,transparent)}
.tessera-message{margin:0;padding:9px 11px;border-radius:11px;font-size:12px;line-height:1.5;background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#22a06b) 10%,transparent);color:var(--dsw-alias-state-success-primary,#17845a)}
.tessera-message[data-tone="error"]{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#d14343) 10%,transparent);color:var(--dsw-alias-state-error-primary,#d14343)}
.tessera-empty{padding:28px 8px;text-align:center}.tessera-empty h3{margin:0 0 6px;font-size:20px}.tessera-empty p{margin:0;color:var(--dsw-alias-label-tertiary,#6b7280);font-size:12px}
.tessera-foot{flex:none;width:30px;height:30px;margin:0 2px;padding:0;border:0;border-radius:9px;background:transparent;color:var(--dsw-alias-label-secondary,#5b6472);display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.tessera-foot:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));color:var(--dsw-alias-label-primary,#111827)}
.tessera-foot.isWide{width:38px;height:38px;border-radius:11px}
.tessera-overlay{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(0,0,0,.44)}
.tessera-dialog{box-sizing:border-box;width:min(860px,100%);max-height:min(90vh,920px);overflow:auto;padding:8px;border:.5px solid var(--dsw-alias-settings-card-stroke,rgba(127,127,127,.3));border-radius:20px;background:var(--dsw-alias-bg-layer-1,#f8f8fa);box-shadow:0 22px 70px rgba(0,0,0,.34)}
.tessera-dialogBar{position:sticky;top:0;z-index:1;display:flex;align-items:center;justify-content:space-between;padding:4px 5px 10px;background:var(--dsw-alias-bg-layer-1,#f8f8fa)}
.tessera-dialogBar strong{font-size:14px}.tessera-close{width:38px;height:38px;border:0;border-radius:11px;background:transparent;color:var(--dsw-alias-label-secondary,#5b6472);font-size:20px;cursor:pointer}.tessera-close:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1))}
.tessera-skeleton{min-height:120px;border-radius:18px;background:linear-gradient(100deg,var(--dsw-alias-bg-layer-2,#eceef2) 20%,var(--dsw-alias-bg-layer-1,#f8f8fa) 40%,var(--dsw-alias-bg-layer-2,#eceef2) 60%);background-size:220% 100%;animation:tessera-shimmer 1.4s linear infinite}
@keyframes tessera-shimmer{to{background-position:-220% 0}}
/* Final visual pass: quieter blue glass, stronger grouping and polished controls. */
.tessera-root{gap:12px;max-width:760px}
.tessera-hero{padding:20px 21px;border-radius:18px;border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#2f72ea) 18%,var(--dsw-alias-settings-card-stroke,rgba(127,127,127,.25)));background:linear-gradient(145deg,color-mix(in srgb,var(--dsw-alias-state-business-primary,#2f72ea) 15%,var(--dsw-alias-settings-card-fill,#fff)),color-mix(in srgb,var(--dsw-alias-settings-card-fill,#fff) 94%,transparent));box-shadow:0 18px 44px -34px color-mix(in srgb,var(--dsw-alias-state-business-primary,#2f72ea) 55%,transparent),inset 0 1px 0 rgba(255,255,255,.18)}
.tessera-hero h2{font-size:27px;letter-spacing:-.03em}.tessera-hero p{line-height:1.65}
.tessera-live{padding:7px 12px;border:.5px solid color-mix(in srgb,var(--dsw-alias-state-success-primary,#22a06b) 22%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#22a06b) 10%,var(--dsw-alias-settings-card-fill,#fff))}
.tessera-tabs{padding:3px;border:.5px solid var(--dsw-alias-settings-card-stroke,rgba(127,127,127,.2));border-radius:14px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2,rgba(127,127,127,.08)) 88%,transparent)}
.tessera-tab{min-height:42px;border-radius:11px;transition:background .18s ease,color .18s ease,box-shadow .18s ease,transform .16s ease}.tessera-tab:active{transform:scale(.985)}
.tessera-card{padding:17px;border-radius:17px;background:color-mix(in srgb,var(--dsw-alias-settings-card-fill,#fff) 94%,transparent);box-shadow:0 18px 46px -38px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.12)}
.tessera-sectionHead{align-items:flex-start;margin-bottom:15px}.tessera-sectionTitle{font-size:19px}.tessera-note{margin-top:4px;line-height:1.68}
.tessera-qr{padding:11px;border:.5px solid var(--dsw-alias-settings-card-stroke,rgba(127,127,127,.2));border-radius:20px;box-shadow:0 20px 50px -32px rgba(0,0,0,.45)}
.tessera-code{letter-spacing:.11em}.tessera-address,.tessera-field input,.tessera-field select{border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2,rgba(127,127,127,.06)) 84%,var(--dsw-alias-bg-layer-1,#fff));box-shadow:inset 0 1px 0 rgba(255,255,255,.08);transition:border-color .18s ease,box-shadow .18s ease,background .18s ease}
.tessera-address:hover,.tessera-field input:hover,.tessera-field select:hover{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#2f72ea) 34%,var(--dsw-alias-border-l3,rgba(127,127,127,.3)))}
.tessera-field input:focus-visible,.tessera-field select:focus-visible{outline:none;border-color:var(--dsw-alias-state-business-primary,#2f72ea);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-business-primary,#2f72ea) 17%,transparent)}
.tessera-field select{appearance:none;-webkit-appearance:none;padding-right:36px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 11px center}
.tessera-btn{min-height:40px;border-radius:12px;transition:transform .16s ease,background .18s ease,border-color .18s ease}.tessera-btn:active:not(:disabled){transform:scale(.975)}.tessera-btn--primary{background:linear-gradient(145deg,color-mix(in srgb,var(--dsw-alias-state-business-primary,#2f72ea) 88%,#8fc8ff),var(--dsw-alias-state-business-primary,#2f72ea))}
.tessera-device{padding:11px 12px;border:.5px solid transparent;border-radius:13px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2,rgba(127,127,127,.06)) 88%,transparent)}.tessera-deviceIcon{border-radius:11px}
.tessera-mode{min-height:78px;border-radius:15px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2,rgba(127,127,127,.04)) 45%,transparent);transition:border-color .18s ease,background .18s ease,transform .16s ease}.tessera-mode:hover{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#2f72ea) 34%,var(--dsw-alias-border-l3,rgba(127,127,127,.26)))}.tessera-mode:active{transform:scale(.985)}.tessera-mode[aria-pressed="true"]{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#2f72ea) 70%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#2f72ea) 10%,transparent);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary,#2f72ea) 18%,transparent) inset}
.tessera-remoteState{border:.5px solid var(--dsw-alias-settings-card-stroke,rgba(127,127,127,.2));border-radius:13px}.tessera-overlay{background:rgba(8,12,24,.5);backdrop-filter:blur(12px)}.tessera-dialog{border-radius:22px;box-shadow:0 28px 90px rgba(0,0,0,.42)}
@media(max-width:620px){.tessera-pairGrid{grid-template-columns:1fr}.tessera-qr{max-width:240px;margin:auto}.tessera-modeGrid{grid-template-columns:1fr}.tessera-hero{align-items:flex-start}.tessera-hero h2{font-size:22px}}
`
    if (typeof document !== 'undefined' && !document.querySelector(`style[data-plugin-css="${STYLE_ID}"]`)) {
      const tag = document.createElement('style')
      tag.dataset.pluginCss = STYLE_ID
      tag.textContent = CSS
      document.head.appendChild(tag)
    }

    function icon(kind, size = 18) {
      const paths = {
        phone: 'M7 2.8h10A1.2 1.2 0 0 1 18.2 4v16a1.2 1.2 0 0 1-1.2 1.2H7A1.2 1.2 0 0 1 5.8 20V4A1.2 1.2 0 0 1 7 2.8Zm3 15.8h4M9.5 6.2h5',
        copy: 'M8 8h10v10H8zM6 16H4V4h12v2',
        refresh: 'M20 7v5h-5M4 17v-5h5M6.1 8.2A7 7 0 0 1 18.7 8L20 12M4 12l1.3 4A7 7 0 0 0 17.9 15.8',
        shield: 'M12 3 4.8 6v5.4c0 4.4 3 7.9 7.2 9.6 4.2-1.7 7.2-5.2 7.2-9.6V6L12 3Zm-2.6 8.7 1.9 1.9 3.6-4',
        globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 0c2.4 2.3 3.6 5.3 3.6 9s-1.2 6.7-3.6 9m0-18C9.6 5.3 8.4 8.3 8.4 12s1.2 6.7 3.6 9M3.4 12h17.2',
        close: 'm6 6 12 12M18 6 6 18',
        devices: 'M4 5h11v10H4zM8 19h3M9.5 15v4M18 8h2v11h-6v-3',
      }
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' }, h('path', { d: paths[kind] || paths.phone }))
    }

    async function requestJson(path, options = {}) {
      const response = await fetch(path, {
        method: options.method || 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: options.body ? { 'content-type': 'application/json' } : undefined,
        body: options.body ? JSON.stringify(options.body) : undefined,
      })
      let data = null
      try { data = await response.json() } catch { /* non-JSON response */ }
      if (!response.ok) throw new Error(data?.message || L(`请求失败（${response.status}）`, `Request failed (${response.status})`))
      return data
    }

    function formatDuration(ms) {
      const total = Math.max(0, Math.ceil(ms / 1000))
      return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
    }

    function groupCode(code) {
      return `${String(code || '').slice(0, 4)}  ${String(code || '').slice(4)}`
    }

    const MODE_OPTIONS = [
      ['off', L('仅局域网', 'LAN only'), L('同一 Wi-Fi 下直接连接，不开放公网入口。', 'Connect directly on trusted Wi-Fi with no public entry.')],
      ['cloudflare-quick', L('快速隧道', 'Quick tunnel'), L('无需账号临时生成 HTTPS 地址，重启后会变化。', 'Temporary HTTPS URL without an account; it may change after a restart.')],
      ['cloudflare-token', L('命名隧道', 'Named tunnel'), L('固定域名与令牌，适合长期远程访问。', 'Stable domain and token for dependable remote access.')],
      ['external', L('自有 HTTPS', 'Custom HTTPS'), L('填写 FRP、ZeroNews 或反向代理的公开地址。', 'Use the public URL from FRP, ZeroNews, or your reverse proxy.')],
    ]

    function TesseraPanel() {
      const [snapshot, setSnapshot] = useState(null)
      const [loading, setLoading] = useState(true)
      const [error, setError] = useState('')
      const [tab, setTab] = useState('pair')
      const [inviteIndex, setInviteIndex] = useState(0)
      const [now, setNow] = useState(Date.now())
      const [busy, setBusy] = useState('')
      const [message, setMessage] = useState(null)
      const [mode, setMode] = useState('off')
      const [publicUrl, setPublicUrl] = useState('')
      const [protocol, setProtocol] = useState('http2')
      const [token, setToken] = useState('')

      const applySnapshot = useCallback((next) => {
        setSnapshot(next)
        setInviteIndex((current) => Math.min(current, Math.max(0, (next?.invites?.length || 1) - 1)))
        setMode(next?.config?.mode || 'off')
        setPublicUrl(next?.config?.publicUrl || '')
        setProtocol(next?.config?.protocol || 'http2')
      }, [])

      const load = useCallback(async (quiet = false) => {
        if (!quiet) setLoading(true)
        try {
          const next = await requestJson('/api/tessera/panel')
          applySnapshot(next)
          setError('')
        } catch (cause) {
          if (!quiet) setError(cause instanceof Error ? cause.message : L('无法读取 Tessera 状态', 'Could not load Tessera status'))
        } finally {
          if (!quiet) setLoading(false)
        }
      }, [applySnapshot])

      useEffect(() => { void load() }, [load])
      useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 1000)
        return () => window.clearInterval(timer)
      }, [])
      useEffect(() => {
        const timer = window.setInterval(() => { void load(true) }, 4000)
        return () => window.clearInterval(timer)
      }, [load])

      const notify = (text, tone = 'ok') => setMessage({ text, tone })

      async function rotatePairing() {
        if (busy) return
        setBusy('pairing')
        try {
          await requestJson('/api/tessera/pairing/rotate', { method: 'POST', body: {} })
          await load(true)
          notify(L('已生成新的八位配对码', 'Generated a new eight-character pairing code'))
        } catch (cause) { notify(cause instanceof Error ? cause.message : L('刷新配对码失败', 'Could not refresh the pairing code'), 'error') }
        finally { setBusy('') }
      }

      async function copyAddress(value) {
        try {
          await navigator.clipboard.writeText(value)
          notify(L('配对地址已复制', 'Pairing address copied'))
        } catch { notify(L('复制失败，请手动选择地址', 'Copy failed. Select the address manually.'), 'error') }
      }

      async function revokeDevice(device) {
        if (!window.confirm(L(`撤销「${device.name}」的访问权限？该设备需要重新配对。`, `Revoke access for “${device.name}”? It will need to pair again.`))) return
        setBusy(`device:${device.id}`)
        try {
          await requestJson(`/api/tessera/devices/${encodeURIComponent(device.id)}`, { method: 'DELETE' })
          await load(true)
          notify(L(`已撤销 ${device.name}`, `Revoked ${device.name}`))
        } catch (cause) { notify(cause instanceof Error ? cause.message : L('撤销设备失败', 'Could not revoke the device'), 'error') }
        finally { setBusy('') }
      }

      async function saveRemote() {
        if (busy) return
        setBusy('remote')
        setMessage(null)
        try {
          const body = { mode, protocol }
          if (mode === 'cloudflare-token' || mode === 'external') body.publicUrl = publicUrl
          if (mode === 'cloudflare-token' && token.trim()) body.token = token.trim()
          await requestJson('/api/tessera/remote', { method: 'POST', body })
          setToken('')
          await load(true)
          notify(mode === 'off' ? L('已关闭公网入口，继续保留局域网连接', 'Public entry disabled; LAN access remains available') : L('配置已保存，正在应用新的访问入口', 'Settings saved; applying the new entry'))
        } catch (cause) { notify(cause instanceof Error ? cause.message : L('保存公网入口失败', 'Could not save public-access settings'), 'error') }
        finally { setBusy('') }
      }

      async function restartRemote() {
        if (busy) return
        setBusy('restart')
        try {
          await requestJson('/api/tessera/remote/restart', { method: 'POST', body: {} })
          await load(true)
          notify(L('已重新启动受管隧道', 'Restarted the managed tunnel'))
        } catch (cause) { notify(cause instanceof Error ? cause.message : L('重启隧道失败', 'Could not restart the tunnel'), 'error') }
        finally { setBusy('') }
      }

      if (loading && !snapshot) return h('div', { className: 'tessera-root' }, h('div', { className: 'tessera-skeleton' }), h('div', { className: 'tessera-skeleton' }))
      if (error && !snapshot) return h('div', { className: 'tessera-root' }, h('div', { className: 'tessera-card tessera-empty' }, h('h3', {}, L('暂时读不到 Tessera 状态', 'Tessera status is unavailable')), h('p', {}, error), h('div', { className: 'tessera-actions' }, h('button', { className: 'tessera-btn tessera-btn--primary', onClick: () => void load() }, L('重试', 'Retry')))))

      const invites = snapshot?.invites || []
      const activeInvite = invites[inviteIndex] || invites[0] || null
      const pairing = snapshot?.pairing
      const remote = snapshot?.remote || { mode: 'off', state: 'off', label: L('未启用外网访问', 'Remote access is off') }
      const remaining = pairing ? Math.max(0, pairing.expiresAt - now) : 0
      const pairedDevices = snapshot?.devices || []

      const pairView = h(Fragment, null,
        h('section', { className: 'tessera-card' },
          h('div', { className: 'tessera-sectionHead' },
            h('div', {}, h('h3', { className: 'tessera-sectionTitle' }, L('配对你的手机', 'Pair your phone')), h('p', { className: 'tessera-note' }, L('在 Tessera App 中扫描二维码，或填写下面的地址与配对码。', 'Scan the QR code in Tessera or enter the address and code below.'))),
            h('button', { className: 'tessera-btn', disabled: Boolean(busy), onClick: () => void rotatePairing() }, icon('refresh', 15), busy === 'pairing' ? L('刷新中…', 'Refreshing…') : L('刷新配对码', 'New code'))),
          activeInvite ? h('div', { className: 'tessera-pairGrid' },
            h('div', { className: 'tessera-qr', dangerouslySetInnerHTML: { __html: activeInvite.qr } }),
            h('div', null,
              h('div', { className: 'tessera-kicker' }, 'ONE-TIME PAIRING CODE'),
              h('div', { className: 'tessera-code', 'aria-label': L(`配对码 ${pairing?.code || ''}`, `Pairing code ${pairing?.code || ''}`) }, groupCode(pairing?.code)),
              h('div', { className: 'tessera-expiry' }, icon('shield', 13), remaining > 0 ? L(`${formatDuration(remaining)} 后失效 · 成功使用一次即失效`, `Expires in ${formatDuration(remaining)} · Single use`) : L('配对码已过期，请刷新', 'Pairing code expired. Refresh it.')),
              invites.length > 1 ? h('div', { className: 'tessera-invites', role: 'group', 'aria-label': L('选择配对地址', 'Choose pairing address') }, invites.map((item, index) => h('button', { key: item.base, type: 'button', className: 'tessera-chip', 'aria-pressed': index === inviteIndex ? 'true' : 'false', onClick: () => setInviteIndex(index) }, item.label))) : null,
              h('button', { type: 'button', className: 'tessera-address', title: L('复制配对地址', 'Copy pairing address'), onClick: () => void copyAddress(activeInvite.base) }, activeInvite.base),
              h('div', { className: 'tessera-actions' }, h('button', { className: 'tessera-btn tessera-btn--primary', onClick: () => void copyAddress(activeInvite.base) }, icon('copy', 15), L('复制配对地址', 'Copy pairing address'))),
            )
          ) : h('div', { className: 'tessera-empty' }, h('h3', {}, L('没有可用的网络地址', 'No network address available')), h('p', {}, L('请确认电脑已经连接 Wi-Fi 或以太网，然后刷新。', 'Connect this computer to Wi-Fi or Ethernet, then refresh.')))
        ),
        h('section', { className: 'tessera-card' },
          h('div', { className: 'tessera-sectionHead' }, h('div', {}, h('h3', { className: 'tessera-sectionTitle' }, L(`已配对设备 ${pairedDevices.length}`, `Paired devices ${pairedDevices.length}`)), h('p', { className: 'tessera-note' }, L('每台设备使用独立令牌，可以随时单独撤销。', 'Every device has its own token and can be revoked independently.')))),
          pairedDevices.length ? h('div', { className: 'tessera-deviceList' }, pairedDevices.map((device) => h('div', { className: 'tessera-device', key: device.id },
            h('span', { className: 'tessera-deviceIcon' }, icon(device.platform === 'ios' || device.platform === 'android' ? 'phone' : 'devices', 17)),
            h('div', { className: 'tessera-deviceCopy' }, h('strong', {}, device.name), h('small', {}, `${device.platform || 'mobile'} · ${L('最近活跃', 'Last active')} ${device.lastSeenAt ? new Date(device.lastSeenAt).toLocaleString(LOCALE) : L('未知', 'Unknown')}`)),
            h('button', { className: 'tessera-btn tessera-btn--danger', disabled: Boolean(busy), onClick: () => void revokeDevice(device) }, L('撤销', 'Revoke'))
          ))) : h('div', { className: 'tessera-empty' }, h('h3', {}, L('还没有配对设备', 'No paired devices yet')), h('p', {}, L('扫描上方二维码后，手机会出现在这里。', 'A phone appears here after scanning the QR code above.')))
        )
      )

      const networkView = h(Fragment, null,
        h('section', { className: 'tessera-card' },
          h('div', { className: 'tessera-sectionHead' }, h('div', {}, h('h3', { className: 'tessera-sectionTitle' }, L('公网访问与内网穿透', 'Remote access and tunnels')), h('p', { className: 'tessera-note' }, L('离开同一个 Wi-Fi 时，选择一条 HTTPS 入口回到这台电脑。', 'Choose an HTTPS entry for reaching this computer away from Wi-Fi.')))),
          h('div', { className: 'tessera-remoteState', 'data-state': remote.state === 'online' ? 'online' : remote.state === 'error' ? 'error' : 'neutral' }, h('i'), h('span', {}, remote.active ? L(`${remote.label} 已在线 · ${remote.publicUrl || ''}`, `${remote.label} online · ${remote.publicUrl || ''}`) : remote.state === 'starting' ? L(`${remote.label} 正在建立安全通道…`, `Starting ${remote.label}…`) : remote.state === 'error' ? (remote.error || L('公网入口暂不可用，局域网仍然就绪', 'Public entry unavailable; LAN is still ready')) : L(`${remote.label} · 局域网仍可使用`, `${remote.label} · LAN remains available`))),
          remote.retrying ? h('p', { className: 'tessera-note', style: { marginTop: '8px' } }, L(`正在自动重试（${remote.retryAttempt || 1}/${remote.retryLimit || 1}）`, `Retrying automatically (${remote.retryAttempt || 1}/${remote.retryLimit || 1})`)) : null,
          h('div', { className: 'tessera-modeGrid', style: { marginTop: '14px' } }, MODE_OPTIONS.map(([id, title, copy]) => h('button', { key: id, type: 'button', className: 'tessera-mode', 'aria-pressed': mode === id ? 'true' : 'false', onClick: () => setMode(id) }, h('strong', {}, title), h('small', {}, copy)))),
          (mode === 'cloudflare-token' || mode === 'external') ? h('div', { className: 'tessera-field' }, h('label', { htmlFor: 'tessera-public-url' }, mode === 'external' ? L('HTTPS 公网地址', 'Public HTTPS URL') : L('固定公网地址', 'Stable public URL')), h('input', { id: 'tessera-public-url', type: 'url', value: publicUrl, placeholder: 'https://dsh.example.com/tessera', onChange: (event) => setPublicUrl(event.target.value) })) : null,
          mode === 'cloudflare-token' ? h('div', { className: 'tessera-field' }, h('label', { htmlFor: 'tessera-token' }, L('Cloudflare 隧道令牌', 'Cloudflare tunnel token')), h('input', { id: 'tessera-token', type: 'password', value: token, autoComplete: 'off', placeholder: snapshot?.config?.hasToken ? L('已安全保存，留空则保持不变', 'Saved securely — leave blank to keep it') : L('粘贴隧道令牌', 'Paste tunnel token'), onChange: (event) => setToken(event.target.value) }), h('p', { className: 'tessera-note' }, L('令牌只保存在电脑本机的私有配置文件中，不会显示在状态接口或日志里。', 'The token stays in a private local config and is never returned to status APIs or logs.'))) : null,
          (mode === 'cloudflare-quick' || mode === 'cloudflare-token') ? h('div', { className: 'tessera-field' }, h('label', { htmlFor: 'tessera-protocol' }, L('隧道传输协议', 'Tunnel transport')), h('select', { id: 'tessera-protocol', value: protocol, onChange: (event) => setProtocol(event.target.value) }, h('option', { value: 'http2' }, L('HTTP/2（推荐）', 'HTTP/2 (recommended)')), h('option', { value: 'auto' }, L('自动选择', 'Automatic')), h('option', { value: 'quic' }, 'QUIC'))) : null,
          mode === 'external' ? h('p', { className: 'tessera-note', style: { marginTop: '10px' } }, L('Tessera 只登记入口并验证 HTTPS 地址。请在你的 FRP、ZeroNews 或反向代理中把该地址转发到本机 8787 端口。', 'Tessera only records and validates the HTTPS URL. Forward it to port 8787 on this computer through FRP, ZeroNews, or your proxy.')) : null,
          mode === 'cloudflare-quick' ? h('p', { className: 'tessera-note', style: { marginTop: '10px' } }, L('快速隧道由随插件提供的 cloudflared 启动，无需 Cloudflare 账号；临时地址变化后，重新扫码即可使用新入口。', 'The bundled cloudflared starts a quick tunnel without a Cloudflare account. If the temporary URL changes, scan the new QR code.')) : null,
          h('div', { className: 'tessera-actions' }, h('button', { className: 'tessera-btn tessera-btn--primary', disabled: Boolean(busy), onClick: () => void saveRemote() }, busy === 'remote' ? L('正在应用…', 'Applying…') : L('保存并应用', 'Save and apply')), remote.managed ? h('button', { className: 'tessera-btn', disabled: Boolean(busy), onClick: () => void restartRemote() }, icon('refresh', 15), busy === 'restart' ? L('重启中…', 'Restarting…') : L('重启隧道', 'Restart tunnel')) : null)
        )
      )

      return h('div', { className: 'tessera-root' },
        h('section', { className: 'tessera-hero' },
          h('div', {}, h('div', { className: 'tessera-kicker' }, 'TESSERA MOBILE BRIDGE'), h('h2', {}, L('把桌面，握在手里。', 'Your desktop, within reach.')), h('p', {}, `${snapshot?.host?.name || L('这台电脑', 'This computer')} · Bridge ${snapshot?.host?.bridgeVersion || '0.5.0'} · ${L('局域网端口', 'LAN port')} ${snapshot?.host?.port || 8787}`)),
          h('span', { className: 'tessera-live' }, h('i'), L('Tessera 已就绪', 'Tessera ready'))
        ),
        message ? h('p', { className: 'tessera-message', 'data-tone': message.tone, role: 'status' }, message.text) : null,
        h('div', { className: 'tessera-tabs', role: 'tablist' }, h('button', { type: 'button', role: 'tab', className: 'tessera-tab', 'aria-selected': tab === 'pair' ? 'true' : 'false', onClick: () => setTab('pair') }, L('配对与设备', 'Pair and devices')), h('button', { type: 'button', role: 'tab', className: 'tessera-tab', 'aria-selected': tab === 'network' ? 'true' : 'false', onClick: () => setTab('network') }, L('公网与隧道', 'Public access'))),
        tab === 'pair' ? pairView : networkView
      )
    }

    function TesseraSidebarEntry({ wide }) {
      const [open, setOpen] = useState(false)
      const button = h('button', { type: 'button', className: `tessera-foot${wide ? ' isWide' : ''}`, title: L('Tessera 手机桥接', 'Tessera Mobile Bridge'), 'aria-label': L('打开 Tessera 手机桥接', 'Open Tessera Mobile Bridge'), onClick: () => setOpen(true) }, icon('phone', wide ? 18 : 17))
      if (!open) return button
      return h(Fragment, null, button, h('div', { className: 'tessera-overlay', role: 'presentation', onMouseDown: (event) => { if (event.target === event.currentTarget) setOpen(false) } },
        h('section', { className: 'tessera-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': L('Tessera 手机桥接', 'Tessera Mobile Bridge') },
          h('div', { className: 'tessera-dialogBar' }, h('strong', {}, L('Tessera 手机桥接', 'Tessera Mobile Bridge')), h('button', { type: 'button', className: 'tessera-close', 'aria-label': L('关闭 Tessera 面板', 'Close Tessera panel'), onClick: () => setOpen(false) }, '×')),
          h(TesseraPanel)
        )
      ))
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'tessera',
          order: 18,
          label: () => L('Tessera 手机桥接', 'Tessera Mobile Bridge'),
        }, TesseraPanel))
        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action',
          id: 'tessera-web',
          order: 9,
          label: () => L('Tessera 手机桥接', 'Tessera Mobile Bridge'),
        }, TesseraSidebarEntry))
      },
    }
  },
})
