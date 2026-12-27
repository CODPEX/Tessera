import qrcode from 'qrcode-generator'

export function qrSvg(text) {
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  const count = qr.getModuleCount()
  const quiet = 3
  const size = count + quiet * 2
  let path = ''
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (qr.isDark(row, col)) {
        // Tiny inset keeps the modules crisp while giving them a softer edge.
        path += `M${col + quiet + 0.06} ${row + quiet + 0.06}h0.88v0.88h-0.88z`
      }
    }
  }
  return `<svg class="qr" viewBox="0 0 ${size} ${size}" role="img" aria-label="Tessera 配对二维码" xmlns="http://www.w3.org/2000/svg"><rect width="${size}" height="${size}" fill="#ffffff" rx="1"/><path d="${path}" fill="#0c0c0f"/></svg>`
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

function remoteBadge(remote) {
  if (remote?.active) return { text: `${remote.label} · 公网入口在线`, tone: 'active' }
  if (remote?.state === 'starting') return { text: `${remote.label} · 正在建立安全通道`, tone: 'starting' }
  if (remote?.state === 'error') return { text: '公网入口暂不可用 · 局域网仍然就绪', tone: 'error' }
  return { text: '仅局域网可用 · 在 DSH 中可启用 HTTPS 公网入口', tone: 'local' }
}

const CSS = `
:root{--bg:#09090b;--card:#111114;--ink:#f5f5f7;--muted:#9b9ba5;--dim:#6e6e79;--line:rgba(255,255,255,.085);--blue:#7aa2ff;--green:#74d6a5;--amber:#ffc777}
*{box-sizing:border-box}html{color-scheme:dark}body{margin:0;min-height:100vh;overflow-x:hidden;color:var(--ink);background:var(--bg);font-family:"OPPO Sans 4.0","Segoe UI Variable Display","Segoe UI","PingFang SC","Microsoft YaHei UI",sans-serif;-webkit-font-smoothing:antialiased}
body:before{content:"";position:fixed;inset:0;z-index:-2;pointer-events:none;background:radial-gradient(900px 560px at 10% -8%,rgba(122,75,220,.42),transparent 67%),radial-gradient(1000px 600px at 96% 0%,rgba(52,92,222,.36),transparent 64%),radial-gradient(760px 520px at 55% 29%,rgba(31,35,79,.37),transparent 75%),linear-gradient(180deg,#11101b 0%,#09090b 48%,#09090b 100%)}
body:after{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;background:linear-gradient(180deg,transparent 0%,rgba(9,9,11,.15) 38%,rgba(9,9,11,.78) 72%,#09090b 100%)}
.nav{width:min(1180px,calc(100% - 56px));margin:0 auto;padding-top:30px;display:flex;align-items:center;justify-content:space-between;gap:18px}.brand{display:flex;align-items:center;gap:12px;font-size:22px;font-weight:800;letter-spacing:-.035em}.mark{display:grid;place-items:center;width:38px;height:38px;border-radius:12px;background:linear-gradient(145deg,#a290ff,#6f8cff);color:#0b0c12;font-size:22px;font-weight:900;box-shadow:0 10px 32px rgba(101,110,255,.3),inset 0 1px 0 rgba(255,255,255,.4)}.brand small{font-size:11px;color:var(--dim);font-weight:600;letter-spacing:.12em;margin-left:3px;text-transform:uppercase}.status{display:flex;align-items:center;gap:8px;padding:9px 14px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.045);backdrop-filter:blur(18px);color:#c6c6cf;font-size:12px;white-space:nowrap}.dot{width:7px;height:7px;border-radius:50%;background:var(--green);box-shadow:0 0 0 4px rgba(116,214,165,.12)}.dot.off{background:var(--amber);box-shadow:0 0 0 4px rgba(255,199,119,.1)}.dot.live{animation:pulse 2s infinite}@keyframes pulse{50%{box-shadow:0 0 0 8px rgba(116,214,165,0)}}
main{position:relative;width:min(1180px,calc(100% - 56px));margin:0 auto;padding:clamp(48px,8vh,92px) 0 62px;display:grid;grid-template-columns:minmax(0,1fr) minmax(380px,472px);gap:clamp(42px,7vw,96px);align-items:center}
.eyebrow{display:inline-flex;align-items:center;gap:11px;margin-bottom:25px;color:#c1c2d4;font-size:11px;font-weight:650;letter-spacing:.17em;text-transform:uppercase}.eyebrow i{width:24px;height:1px;background:#7f83bb}h1{font-family:"Microsoft YaHei UI","PingFang SC","Noto Sans CJK SC",sans-serif;font-weight:800;font-size:clamp(54px,6.3vw,88px);line-height:1.09;letter-spacing:-.055em;margin:0 0 27px;text-wrap:balance}h1 em{font-style:normal;color:#e5e6ff;text-shadow:0 0 38px rgba(156,169,255,.22)}.lede{font-size:17px;line-height:1.9;color:var(--muted);max-width:480px;margin:0 0 32px}.features{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:38px}.chip{display:inline-flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:999px;background:rgba(255,255,255,.035);padding:9px 14px;font-size:12px;color:#b8b8c4;backdrop-filter:blur(16px)}.chip svg{width:14px;height:14px;fill:none;stroke:#a8baff;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.steps{display:flex;gap:28px;max-width:560px}.step{flex:1}.step .n{color:#8b91b3;font-size:10px;letter-spacing:.1em;margin-bottom:8px}.step b{display:block;font-size:13px;font-weight:680;margin-bottom:5px;color:#ececf0}.step span{font-size:11px;line-height:1.7;color:#868690}
.stage{position:relative;width:100%;animation:arrive .7s cubic-bezier(.2,.72,.2,1) both}@keyframes arrive{from{opacity:0;transform:translateY(26px) scale(.978)}}.card{position:relative;border:1px solid var(--line);border-radius:36px;padding:28px 34px 26px;background:linear-gradient(160deg,rgba(25,25,30,.94),rgba(15,15,18,.94));box-shadow:0 34px 90px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.05);backdrop-filter:blur(28px);overflow:hidden;text-align:center}.card:before{content:"";position:absolute;width:260px;height:180px;top:-130px;left:50%;transform:translateX(-50%);border-radius:50%;background:rgba(117,144,255,.21);filter:blur(42px);pointer-events:none}
.mini{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:17px;font-size:13px;font-weight:680}.mini b{font-weight:680;letter-spacing:.01em}.capsule{padding:6px 10px;border:1px solid rgba(144,163,255,.22);border-radius:999px;background:rgba(102,124,255,.11);color:#b8c7ff;font-size:9px;font-weight:700;letter-spacing:.1em}
.remote-badge{display:flex;align-items:center;justify-content:center;gap:7px;min-height:28px;margin:0 auto 17px;padding:6px 11px;border:1px solid var(--line);border-radius:11px;background:rgba(255,255,255,.032);color:#a5a5b2;font-size:11px;line-height:1.5}.remote-badge.active{color:#a8c8ff;border-color:rgba(122,162,255,.21);background:rgba(80,115,255,.08)}.remote-dot{width:5px;height:5px;border-radius:50%;background:var(--green);flex:none}.remote-badge.starting .remote-dot{background:var(--amber);animation:pulse 1.6s infinite}.remote-badge.error .remote-dot{background:#ff9c9c}.remote-badge.local .remote-dot{background:#737380}
.qr-wrap{position:relative;width:min(286px,75vw);aspect-ratio:1;margin:0 auto 19px;padding:11px;border-radius:28px;background:#fff;box-shadow:0 20px 55px rgba(0,0,0,.38)}.qr{display:block;width:100%;height:100%}.scan-line{position:absolute;left:10%;right:10%;top:10%;height:1.5px;border-radius:2px;background:linear-gradient(90deg,transparent,#7f9cff,transparent);box-shadow:0 0 13px rgba(127,156,255,.9);opacity:.7;animation:scan 4.4s ease-in-out infinite alternate}@keyframes scan{to{top:90%}}
.code-label{font-size:10px;color:#858591;letter-spacing:.13em;margin-bottom:5px}.code{display:inline-flex;gap:11px;align-items:center;justify-content:center;font-family:"Cascadia Mono","SF Mono",Consolas,monospace;font-size:27px;font-weight:600;letter-spacing:.13em;color:#f7f7fa;min-height:35px}.code .dash{width:13px;height:2px;border-radius:2px;background:#5c5c6c;margin:0 1px}.addr{display:block;width:fit-content;max-width:100%;margin:12px auto 0;padding:7px 11px;border:1px solid transparent;border-radius:10px;background:transparent;font-family:"Cascadia Mono","SF Mono",Consolas,monospace;font-size:10.5px;line-height:1.6;color:#a0a0ac;word-break:break-all;cursor:pointer;transition:.2s}.addr:hover{color:#e0e0e8;border-color:var(--line);background:rgba(255,255,255,.035)}.addr-options{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-top:9px}.addr-choice{font:inherit;font-size:10px;border:1px solid var(--line);background:rgba(255,255,255,.03);color:#a2a2af;border-radius:999px;padding:6px 10px;cursor:pointer;transition:.2s}.addr-choice:hover{color:#fff;border-color:rgba(255,255,255,.2)}.addr-choice.on{color:#e4e8ff;border-color:rgba(136,153,255,.34);background:rgba(100,119,255,.13)}
.divider{height:1px;background:var(--line);margin:19px 0 14px}.foot{display:flex;justify-content:center;align-items:center;gap:7px;font-size:10px;line-height:1.6;color:#83838e}.foot svg{width:12px;height:12px;flex:none;stroke:#8f96b2;fill:none;stroke-width:1.7}
.pair-view.hide{display:none}.success{display:none;padding:36px 0 28px}.success.show{display:block;animation:arrive .5s both}.check{width:88px;height:88px;border-radius:50%;display:grid;place-items:center;margin:0 auto 23px;border:1px solid rgba(116,214,165,.24);background:rgba(116,214,165,.09);color:#8ce3b5;box-shadow:0 0 70px rgba(116,214,165,.12)}.check svg{width:38px;height:38px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.success h2{font-size:28px;font-weight:760;letter-spacing:-.035em;margin:0 0 10px}.success p{color:#9696a3;font-size:13px;line-height:1.8;margin:0}.refresh{margin-top:16px;border:0;background:#f4f4f5;color:#0a0a0c;border-radius:999px;padding:11px 20px;font:inherit;font-size:12px;font-weight:700;cursor:pointer;display:none}.refresh.show{display:inline-block}.expired .qr-wrap,.expired .code-label,.expired .code,.expired .addr,.expired .addr-options,.expired .scan-line{opacity:.16;filter:blur(1.6px);pointer-events:none}.expired .refresh{display:inline-block;position:absolute;left:50%;top:47%;transform:translate(-50%,-50%);z-index:2}.expired .remote-badge{opacity:.55}.card.expired{position:relative}.toast{position:fixed;left:50%;bottom:24px;transform:translate(-50%,16px);background:#f5f5f7;color:#0b0b0d;padding:11px 18px;border-radius:999px;font-size:12px;font-weight:600;z-index:5;opacity:0;transition:.3s;pointer-events:none;box-shadow:0 12px 40px rgba(0,0,0,.45)}.toast.show{opacity:1;transform:translate(-50%,0)}
footer{width:min(1180px,calc(100% - 56px));margin:0 auto;padding:0 0 30px;display:flex;justify-content:space-between;gap:16px;font-size:10px;letter-spacing:.08em;color:#61616c}
@media(max-width:940px){main{grid-template-columns:1fr;gap:42px;padding-top:40px}.hero{text-align:center}.lede{margin-left:auto;margin-right:auto}.features,.steps{justify-content:center}.steps{margin:0 auto}.stage{max-width:472px;margin:0 auto}footer{margin-top:26px}.nav{padding-top:22px}}
@media(max-width:540px){.nav,main,footer{width:min(100% - 30px,472px)}h1{font-size:48px}.lede{font-size:14px}.steps{gap:12px}.step span{font-size:10px}.card{padding:24px 22px 23px;border-radius:30px}.brand{font-size:19px}.brand small{display:none}.status{font-size:10px;padding:8px 10px}.qr-wrap{width:min(260px,72vw)}.features{gap:7px}.chip{font-size:11px;padding:8px 11px}footer{flex-direction:column;align-items:center}}
@media(prefers-reduced-motion:reduce){*,*:before,*:after{animation:none!important;transition:none!important}}
`

export function renderPairingPage({ code, addresses, port, expiresAt, remote = {} }) {
  void expiresAt
  const safeAddresses = addresses.length ? addresses : [{ name: '本机', address: '127.0.0.1' }]
  const publicReady = remote?.active && remote?.publicUrl
  const candidates = []
  if (publicReady) {
    let host = remote.publicUrl
    try { host = new URL(remote.publicUrl).host } catch { /* rendered as supplied */ }
    candidates.push({ kind: 'public', label: `公网 · ${host}`, base: remote.publicUrl })
  }
  for (const address of safeAddresses) {
    candidates.push({ kind: 'lan', label: `局域网 · ${address.address}:${port}`, base: `http://${address.address}:${port}/tessera` })
  }
  // A public candidate comes first so an external phone scans the HTTPS link.
  // LAN stays available as a zero-round-trip fallback on a trusted Wi-Fi.
  const payloads = candidates.map((candidate) => ({
    ...candidate,
    qr: qrSvg(`tessera://pair?url=${encodeURIComponent(candidate.base)}&code=${code}`),
  }))
  const first = payloads[0]
  const choices = payloads.length > 1
    ? `<div class="addr-options" role="group" aria-label="选择配对地址">${payloads.map((p, i) => `<button type="button" class="addr-choice${i === 0 ? ' on' : ''}" data-addr="${i}">${escapeHtml(p.label)}</button>`).join('')}</div>`
    : ''
  const badge = remoteBadge(remote)
  const features = [
    ['<rect x="5" y="10" width="14" height="10" rx="3"/><path d="M8 10V7a4 4 0 018 0v3"/>', publicReady ? 'HTTPS 加密入口' : '设备令牌认证'],
    ['<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>', '实时流式回应'],
    ['<circle cx="12" cy="12" r="8"/><path d="M8.5 12l2.3 2.3L15.5 9.5"/>', '一次性配对码'],
  ].map(([paths, label]) => `<span class="chip"><svg viewBox="0 0 24 24">${paths}</svg>${label}</span>`).join('')
  const safeJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="theme-color" content="#09090b"><title>Tessera · 连接你的桌面</title><style>${CSS}</style></head>
<body><nav class="nav"><div class="brand"><span class="mark">T</span><span>Tessera</span><small>Bridge</small></div><div class="status"><span class="dot live" id="dot"></span><span id="statusText">DSH 桥接已就绪</span></div></nav>
<main><section class="hero"><div class="eyebrow"><i></i> Your desktop, within reach</div><h1>把桌面，<br><em>握在手里。</em></h1><p class="lede">Tessera 是你与 DeepSeek Harness 之间的一条私密通道。在手机上继续电脑里的会话，看它思考、行动，然后回应——无论你正在电脑前，还是已经走在路上。</p><div class="features">${features}</div><div class="steps"><div class="step"><div class="n">01</div><b>打开 Tessera</b><span>在手机上进入配对，粘贴邀请或手动填写地址与配对码。</span></div><div class="step"><div class="n">02</div><b>扫描右侧二维码</b><span>${publicReady ? '使用上方 HTTPS 公网地址，4G / 5G 也能安全连回电脑。' : '在同一个可信 Wi-Fi 下扫描；配对码五分钟后自动失效。'}</span></div><div class="step"><div class="n">03</div><b>继续你的工作</b><span>会话与电脑实时同步，随时发送新指令。</span></div></div></section>
<section class="stage"><div class="card" id="card"><div class="pair-view" id="pairView"><div class="mini"><b>配对你的手机</b><span class="capsule">${publicReady ? 'HTTPS · PROTECTED' : 'PRIVATE LINK'}</span></div><div class="remote-badge ${badge.tone}" id="remoteBadge"><span class="remote-dot"></span><span id="remoteText">${escapeHtml(badge.text)}</span></div><div class="qr-wrap" id="qrWrap">${first.qr}<div class="scan-line"></div></div><div class="code-label">或手动输入配对码</div><div class="code" id="code">${code.slice(0, 4)}<span class="dash"></span>${code.slice(4)}</div><button class="addr" id="addr" type="button" title="点击复制配对地址">${escapeHtml(first.base)}</button>${choices}<button class="refresh" id="refresh" type="button">刷新配对码</button><div class="divider"></div><div class="foot"><svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="10" rx="3"/><path d="M8 10V7a4 4 0 018 0v3"/></svg>一次性配对 · 每设备独立令牌 · ${publicReady ? 'HTTPS 加密公网入口' : '仅限可信局域网'}</div></div><div class="success" id="success"><div class="check"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg></div><h2>已连接</h2><p id="successText">你的手机已与这台电脑配对。<br>现在可以回到 Tessera 继续了。</p></div></div></section></main>
<footer><span>TESSERA × DEEPSEEK HARNESS</span><span>静候你的下一句话 ✦</span></footer><div class="toast" id="toast"></div>
<script>(()=>{const payloads=${safeJson(payloads)};const code=${safeJson(code)};let current=0;const qrWrap=document.getElementById('qrWrap'),addr=document.getElementById('addr'),refresh=document.getElementById('refresh'),card=document.getElementById('card'),pairView=document.getElementById('pairView'),success=document.getElementById('success'),statusText=document.getElementById('statusText'),dot=document.getElementById('dot'),toast=document.getElementById('toast'),remoteBadge=document.getElementById('remoteBadge'),remoteText=document.getElementById('remoteText');function pick(i){if(!payloads[i])return;current=i;qrWrap.innerHTML=payloads[i].qr+'<div class="scan-line"></div>';addr.textContent=payloads[i].base;document.querySelectorAll('[data-addr]').forEach(b=>b.classList.toggle('on',Number(b.dataset.addr)===i));}document.querySelectorAll('[data-addr]').forEach(b=>b.addEventListener('click',()=>pick(Number(b.dataset.addr))));function showToast(t){toast.textContent=t;toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),1700)}async function copy(){try{await navigator.clipboard.writeText(payloads[current].base);showToast('配对链接已复制')}catch{showToast('复制失败，请长按选择上方链接')}}addr.addEventListener('click',copy);refresh.addEventListener('click',()=>location.reload());function badge(s){if(!s)return;let text,tone;if(s.active){text=s.label+' · 公网入口在线';tone='active'}else if(s.state==='starting'){text=s.label+' · 正在建立安全通道';tone='starting'}else if(s.state==='error'){text='公网入口暂不可用 · 局域网仍然就绪';tone='error'}else{text='仅局域网可用 · 在 DSH 中可启用 HTTPS 公网入口';tone='local'}remoteBadge.className='remote-badge '+tone;remoteText.textContent=text}let timer;async function poll(){try{const r=await fetch('../api/pair/status?code='+encodeURIComponent(code),{cache:'no-store'});if(r.ok){const s=await r.json();if(s.active){timer=setTimeout(poll,1600);if(s.remote){if(Boolean(s.remote.active)!==${Boolean(publicReady)}||(s.remote.publicUrl||'')!==${safeJson(publicReady ? remote.publicUrl : '')}){location.reload();return}badge(s.remote)}return}if(s.paired){clearTimeout(timer);pairView.classList.add('hide');success.classList.add('show');statusText.textContent='手机已连接';dot.style.background='#74d6a5';return}card.classList.add('expired');refresh.classList.add('show');statusText.textContent='配对码已过期';dot.classList.remove('live');dot.classList.add('off');return}}catch{}timer=setTimeout(poll,2600)}poll()})();</script>
</body></html>`
}
