# Tessera · Android 模拟器实测记录

本页顶部记录本轮工作区改动的 Android 原生验收；0.6.0 至 0.11.0 的发布记录与更早基线保留为历史证据。

## 最新 · iOS / OOBE 英文行高回归（2026-12-27）

- 前端生产构建通过；DSH 插件 28 项测试全部通过；`scripts/publish-dshmarket.mjs --validate-only` 通过；`actionlint` 校验工作流无错误。
- Chrome 390×844 暗色回归覆盖中文默认继续、英文下拉选择、隐私协议 → 用户服务协议 → GPL 3.0 的顺序门禁：每页初始不可同意，滚动到末尾才启用，三份文档均显示 `CODPEX` 与修订日期，持久化记录同时包含 `privacy`、`terms`、`gpl`。
- 英文大标题统一为全大写、阿里妈妈数黑体 Bold，390px 视口计算字号约 32px、行高为 `1.46 × font-size`；说明正文为 `1.82–1.86`，协议正文为 `1.9`，按钮为 `1.4`。语言、协议、欢迎、准备、连接和扫码弹层均无裁切、横向溢出或控制台错误。
- 非 OOBE 标题尾词与设备名称不再使用渐变；标题前文与强调片段合并为同一个连续文本行，消除 Flex 容器 `gap` 造成的额外空隙，“能做 什么”与设备标题实测片段间距均为 `0px`。设备摘要卡移除蓝色横幅、旋转环与信号装饰，改为浅色图标、单层信息与复制行。
- 应用内新增持久化语言上下文：设置页可直接切换简体中文 / English，首页、会话、设备、隧道、设置、关于和通用错误提示同步切换。设置页重构为紧凑主题分段控件、独立语言下拉框、连接与设备入口、应用诊断和危险操作分组；“查看连接指南”入口已彻底删除。
- 语言、隧道协议等 `<select>` 统一为圆角玻璃控件，移除原生拉伸箭头并加入独立箭头底座、焦点环、悬停与按压反馈。DSH 插件面板同步改为轻蓝圆角分组、状态卡、配对区与隧道表单，并按桌面浏览器语言自动显示中文或英文。
- 连接状态引入 `checking / online / offline` 三态并保留缓存桌面名：桥接不可达时底部胶囊、切换面板、设备页和设置页统一显示“桌面名 · 离线”，在线时显示实测 `ms`；实际断开后不再残留“手机在线”或底部在线胶囊。
- 本地 Android 15 x86_64 模拟器覆盖安装最终签名 universal APK，清除 `com.codpex.tessera` 测试数据后冷启动：竖屏实际呈现简化大地球 Logo 与语言下拉框；切换到 English 后标题两行清晰无裁切；点击 Next 正常进入英文用户隐私协议，`CODPEX`、修订日期与滚动解锁按钮均在原生 WebView 中正确显示。
- 本轮最终产物：`Tessera-0.11.0-android-universal.apk`，59,526,770 B，APK Signature Scheme v2 + v3；SHA-256 `162029ac21fcf4dd3a0190048384e908653b3431e99d645dd62a8d1dd59ea8ca`。Bridge 插件包 `dsh-tessera-bridge-0.4.0.tgz`，19,364,328 B；SHA-256 `9abce3556fd1833f4b2a7378d2e23389ef3b5ebfd1d00a7d30c57a5158035a3e`。

## 本轮 · iOS 会话改版与 DSH 内嵌面板（Android 15 x86_64）

日期：2026-12-27。环境：工作区 SDK 中的 Android Emulator 37.4.5 + WHPX，Android 15（API 35）AOSP `default/x86_64`，1080 × 2400、420 dpi；本地测试 Bridge 使用当前 `TesseraServer` 与仓库自带 RSA 测试签名。该测试验证了原生 Android WebView、真实 APK 安装与本机 HTTP/SSE，未把浏览器 Demo 当作 Android 结果。

| 验收项 | 实际结果 |
| --- | --- |
| 安装与冷启动 | x86_64 release APK 经 `zipalign`、`apksigner` v2/v3 签名，`adb install` 成功；清除应用数据后冷启动进入新 OOBE |
| OOBE 统一性 | 模拟器逐步截图并读取 WebView 计算布局：欢迎、准备、连接、就绪四个大标题均位于同一顶部起点，390×844 档字号统一为 36.66px，字体均为 `Alimama ShuHeiTi`，横向溢出为 0 |
| 真实配对 | 手动填写局域网 Bridge 地址与一次性八位码，模拟器实际提交 `POST /api/pair`；Bridge 持久状态新增 1 台 `Android SDK built for x86_64` 设备，App 进入「已连接到你的电脑」 |
| 首页与会话 | 通过 WebView CDP 读取真实 DOM：首页显示测试 Bridge 的 2 个带标题会话；搜索「支付」收敛为 1 条并显示正文摘要；打开会话后标题、工作区、模型与两条消息正确，分支入口可见 |
| 会话分支 | 从用户消息旁点击「从这里分支」，确认 Sheet 显示「消息位置 #1」；创建后标题变为「重构支付模块的重试策略（分支）」，出现独立分支提示，原会话上下文保留 |
| 原生布局与异常 | 首页、搜索、聊天、分支 Sheet、分支后页面均 `overflowX=0`；聊天进入时 `scrollY=0`、顶部导航不再被首页滚动位置裁切；CDP 控制台 `Runtime.exceptionThrown` / error 为 0 |
| 电脑端 DSH 面板 | `plugin/test/client.test.mjs` 验证客户端模块导出与声明，并实际调用 `apply()` 捕获两次 slot 注册：`settings.section#tessera` 与 `sidebar.footer.action#tessera-web`；独立 DSH 风格预览覆盖浅/深色、980px 与 700px 宽度，配对、设备和四种隧道模式均无横向溢出 |

### 扫码自动连接、断网与开场动画追加回归

使用 Chrome 真实 `getUserMedia` 文件假摄像头流与 `jsQR`（脚本 `.artifacts/scanner-v2-qa.cjs`），在 390×844 暗/亮与 360×740 暗色下验证：

- 首次 OOBE 显示约 1.1 秒的 Tessera 品牌开场动画；结束后欢迎页再进入。
- 欢迎、准备、连接三个步骤的标题底部到说明顶部计算间距均为 10px；连接页标题与说明贴合，不再因预留两行高度留下大段空白。
- 无效二维码不关闭取景器并显示内联说明；有效 Tessera 二维码识别后直接进入「正在连接电脑」，无需确认或跳到手动表单，配对完成直接进入「已连接到你的电脑」，全程 `overflowX=0`、控制台错误为 0。
- 模拟 `BRIDGE_UNREACHABLE` 时停留在同一取景器并显示「连接没有完成 / 重试连接 / 重新扫码」，网络恢复后点击「重试连接」直接进入就绪页；页面保持 `oobe-manual-bar=false`。

本轮为工作区构建验收，不等同于新的 GitHub Release：没有上传或发布 APK/tgz，也没有替换用户在 DSH 中安装的旧版插件。

## 0.6.0 · 扫码添加、紧凑配对与品牌化实测

日期：2026-12-26 晚至 2026-12-27 凌晨（Asia/Shanghai）。环境：Windows 真实 DSH + `dsh-tessera-bridge 0.3.0`；独立 MuMu Player 6.8.9 Android 15（API 35）x86_64 实例，1080 × 1920、420 dpi、约 411 × 731 dp。集成测试没有用网页 Mock 代替 Android 原生壳。

| 项目 | 最终交付值 |
| --- | --- |
| APK | [`releases/Tessera-0.6.0-android-universal.apk`](../releases/Tessera-0.6.0-android-universal.apk) |
| 大小 / SHA-256 | 59,326,066 B / `4edaabfc543494fe4d3088b1cb2eaa8d0355df9cbf47f4a24c502ffd46039330` |
| 包名 / 版本 | `com.codpex.tessera` / `0.6.0`（versionCode `6000`） |
| SDK / ABI | minSdk 24、targetSdk 37；APK 同时含 `arm64-v8a` 与 `x86_64`，本次 VM 运行 x86_64 原生库 |
| 签名 | APK Signature Scheme v2、v3 验证通过；证书 SHA-256 `e3bac3ca3d88ac35d2a34573a7f1068e0794589d7db2b097f69714e47e989e42` |
| 权限 | `INTERNET`、`CAMERA`；相机硬件声明为非必需，缺相机/拒绝权限仍可手动配对 |
| 真桥接 | 主机 `DESKTOP-9D1PFBA`、Windows；手机端显示 v0.6.0，桌面端 v0.3.0，协议 0.3.0 |

### 本轮交付内容

- **换个正式身份**：包名从占位的 `studio.tessera.mobile` 改为 **`com.codpex.tessera`**，Android `namespace`、`applicationId`、Kotlin/Java package、generated activity 与 R8 规则同步迁移；app versionName `0.6.0` / versionCode `6000`。Tauri identifier 使用 `com.codpex.tessera`。这是另一个 Android 应用身份，旧包不会自动迁移到新包，也不会被新包卸载；需重新配对。说明文档已注明升级方式，不声称能覆盖旧包名。
- **全链路品牌图标**：以界面实际使用的紫壳、粉紫渐变胶囊/镜头 LogoMark 为源，生成 1024 品牌母图、Tauri 全尺寸 PNG/ICO/ICNS/Windows Store 图标、网页 favicon 与 Android legacy/round/adaptive foreground/background/monochrome 各密度资源；同步更新原生 splash 背景与自适应 icon 别名。最终系统桌面实拍见 `docs/screenshots/0.6.0/android-11-launcher-icon.png`。
- **四步 OOBE 保留，开箱有入口**：`Onboarding.tsx` 四步导航未削减；配对页头部新增「扫码添加电脑」高辨识卡片，并保留手动地址、智能粘贴、八码输入与连接按钮。配对成功后仍由就绪步骤引导进入首页，已有连接重看引导的行为保持。
- **修掉中央占位点**：八码改为 `4 + 4` 分组；索引 4 的格子只留额外间隔，不再渲染点号；空态干净，已输入字符才显示。实测最终包八格 `E Q V M | D V L W` 全宽、间距正常。
- **扫码识别但由人确认**：`QrScanner.tsx` 用 `getUserMedia` 请求后置环境镜头，优先 1280×960；Canvas 缩至长边约 640，约每 110 ms 用 jsQR（`attemptBoth`）在 WebView 本地解码；命中有效的 `tessera://pair?url=…&code=…` 才停止轨道并回填 `PairingScreen`，发成功提示后停在本页等待用户点「开启连接」。普通 URL、非 Tessera QR、缺字段/坏码不关闭取景器，显示内联错误；相同坏码 1.6 秒节流，避免提示闪烁。jsQR 是仅打开扫描时才加载的动态 chunk，不进入首屏关键包。
- **权限与设备异常可恢复**：Android Manifest 增加 `CAMERA`，利用 Wry `onPermissionRequest` 走标准 WebView 运行时权限。拒绝权限有「需要相机权限 / 重新尝试」说明；无镜头、镜头被占用或中断、其他启动错误各有对应失败态，底部始终有「改用手动输入」。退出扫描、打开成功或卸载时停止 MediaStream tracks，关掉取景灯；画面不离开本机、不保存不上传。扫码层是独立的深色沉浸取景器，安全区适配现有原生壳，提供 reduced-motion 分支。
- **有意的响应式修正**：加入扫码卡后，旧配对页在约731dp高的手机上会把主提交按钮挤出首屏。最终在短屏媒体查询中压缩 OOBE 的顶部留白、大标题/说明行高、卡片内距、地址与码格高度；411×731、390×844、360×740、320×568 的配对入口/相机状态/回填后均无横向溢出，最终 Android 实拍手动「开启连接」按钮无需滚动即可见。

### 自动化证据与最终原生验收

| 步骤 | 实际结果与证据 |
| --- | --- |
| 前端生产构建 | `tsc -b && vite build` 通过；最终原生日志 `.artifacts/android-build-0.6.0-universal-final.log` 含最终压缩 CSS `index-Jm0tN_ed.css`，`TAURI_EXIT=0`；随后 `zipalign -c -p 4`、`apksigner verify` v2/v3、`aapt dump badging` 全部通过 |
| 摄像头 QR 真实解码（浏览器） | `scanner-qa.cjs` 以 Chrome 的真实 `getUserMedia` 文件假摄像头流喂入有效/无效 QR，渲染层实际启动 jsQR 并解码。390×844 午夜釉/晨雾、411×731、360×740 有效码均回填 `http://192.168.1.60:8787/tessera` 与 `K7M2Q9XA`，8 个字段全部有值，toast 可见、扫描器关闭、提交按钮可见；无效 QR 保持打开并出现内联警告，字段仍空；关闭恢复表单；权限拒绝显示自定义面板；各档 `console/page errors` 为空。证据：`docs/screenshots/0.6.0/browser-*.png` 与 `.artifacts/scanner-qa-final.log` |
| 安装与图标 | 卸载旧 `studio.tessera.mobile`（仅测试 VM，不是用户设备），安装最终签名的 `com.codpex.tessera` 0.6.0；回到系统桌面实拍已不是默认 Tauri 图标，而是与欢迎页一致的紫粉品牌图标 |
| 最终包冷启动与 OOBE | 首次启动直接进入全新品牌欢迎页；点「开始设置」到准备页（短屏下三张核对卡、说明、底部按钮齐全）；点「准备好了」到紧凑配对页；扫码入口与手动表单均实拍，没有布局断裂或 JS/native 错误 |
| Android 原生相机权限 | 点「扫码添加电脑」实际弹出系统 “Allow Tessera to take pictures and record video?” 权限框；选 Don’t allow 后原生 App 显示「需要相机权限 / 重新尝试 / 改用手动输入」深色面板，不崩溃；`pm grant` 后点重试，最终签名 APK 出现正在识别二维码的真实取景画面，logcat `CameraDevice.StateCallback onOpened`、`allocate matched 1280 x 960`、`onConfigured`。截图 `android-04-native-camera.png` 与 `android-12-permission-denied.png`（后者为同一0.6.0原生联调构建的拒绝态；最终签名包验证了授权取景） |
| 最终包真实配对 | 在紧凑配对页手动输入局域网地址与真实 Bridge 当次生成的一次性八码；点击按钮收到就绪页「连接成功 / 在线」，进入首页看到真实 `DESKTOP-9D1PFBA`、当前任务计数和四栏导航 |
| 关于与多桌面入口 | 关于页显示手机端 v0.6.0、桌面端 v0.3.0、协议 0.3.0、Windows；点连接胶囊，真实 Sheet 显示 1 台已保存与当前主机；点「添加另一台电脑」进入带扫码入口的新版 AddDevice，不改当前连接 |
| 真实对话闭环 | 首页新会话输入 `Reply with exactly TESSERA 0.6.0 OK. No tools.`，发送后创建真实桌面会话，DSH 回复 **`TESSERA 0.6.0 OK`**，双方气泡与时间正常；证据 `android-08-e2e-reply.png`。最终 App 进程 `com.codpex.tessera` 无未捕获 JS 错误、无 native panic |
| 撤销与清理 | 在最终 App「设置→断开并忘记这台电脑」确认撤销，回到欢迎页并显示成功提示；检查 Bridge trust store，仅剩用户原有 `SM-G9980` 一条，0.6.0 新增的测试注册已消失；关闭 MuMu 独立测试 VM，停掉 dev/preview 服务 |

### 验证边界

- 本机 MuMu 的虚拟摄像头能真正被 Camera2 打开，但只输出灰色帧，**不能在原生 VM 里把电脑屏幕上的 QR 拍到镜头前**。因此原生端实拍证明权限/拒绝/授权重试/取景器启动；QR 识别正确性、回填和坏码降级由浏览器真实 `getUserMedia` 视频流 + 同一份应用 jsQR 代码验证。没有声称已做实体手机、屏幕反光、低光、对焦速度或不同 OEM 的扫码成功率测试。
- 二维码只能携带 Bridge 当时有效的配对码；码五分钟过期/已使用后连接会给出 Bridge 的正常错误，应刷新电脑配对页再扫。0.6.0 未改变桥接协议、默认关闭公网入口或令牌模型。
- Android 0.6.0 包名变化故不能拿0.5.0数据做同包升级；本轮是卸载旧占位包名后新装新包名。最终包通过 `install -r` 覆盖的是同包名的0.6.0原生联调构建，证明最终产物确实可替换测试构建并保留调试预期。旧0.5.0的 TLS、SSE、多桌面与回退实测继续保留在下方作为回归依据。

## 0.5.0 · 最终交付包实测

日期：2026-12-26。环境：Windows 真实 DSH + `dsh-tessera-bridge 0.3.0`；独立 MuMu Player 6.8.9 Android 15（API 35）x86_64 实例，1080 × 1920、420 dpi、约 411 × 731 dp。测试使用真实局域网 Bridge，不是网页 Mock。

| 项目 | 最终交付值 |
| --- | --- |
| APK | [`releases/Tessera-0.5.0-android-universal.apk`](../releases/Tessera-0.5.0-android-universal.apk) |
| 大小 / SHA-256 | 58,816,929 B / `a0c98ac1d81e2695f412393d93f30b0067f0a84f63f59f0bd674fb5af23f0b7b` |
| 包名 / 版本 | `studio.tessera.mobile` / `0.5.0`（versionCode `5000`） |
| SDK / ABI | minSdk 24、targetSdk 37；APK 同时含 `arm64-v8a` 与 `x86_64`，本次 VM 运行 x86_64 原生库 |
| 签名 | APK Signature Scheme v2、v3 验证通过；证书 SHA-256 `e3bac3ca3d88ac35d2a34573a7f1068e0794589d7db2b097f69714e47e989e42` |
| 真桥接 | 主机 `DESKTOP-9D1PFBA`、Windows；手机端显示 v0.5.0，桌面端 v0.3.0，协议 0.3.0 |

### 这一轮发现并修好的问题

1. **失效的最后一个连接回退到旧配对界面**  
   0.5.0 覆盖安装旧版后，界面一度呈现早期 `PairingScreen`。解包确认 APK 实际含新的设备注册表与 0.5.0 前端，检查设备上真实的 `localStorage` 与网络返回后确认：旧的单连接凭据已被电脑撤销，Bridge 返回 401，`App.tsx` 清除该凭据后因 `firstRun=false` 落入旧 `PairingScreen` 分支。不是 WebView 缓存；清除缓存后现象不变。  
   最终修复：`App.tsx` 对 `firstRun || !connection` 统一渲染新版 `Onboarding`，未连接时不再调用/渲染旧 `PairingScreen`；没有已连接的电脑时，跳过引导会直接进入新版内嵌配对步骤。`Onboarding.tsx` 不再保留无动作的 `onSkip`，已配对后右上角直接进入 Tessera。原生 `LOAD_NO_CACHE` 仅保留为本地壳资源的确定性缓存硬化。
2. **错误提示被 Sheet 背景盖住**  
   实网切换失败的提示原先渲染在 App 根层，Sheet 的全屏模糊背景盖在其上，DOM 有字但用户看不到。把 `ToastViewport` 提到 Portal 并将其层级置于 Sheet 之上；真机重测错误提示在最上层，离线切换失败后仍保留原活动电脑。
3. **多设备切换的细节**  
   为每台桌面生成包含规范化入口的独立 key，避免不同桥接使用相同安装标识时被误判为同一台；选择失败、离线、取消、凭据失效分别处理，不把网络错误等同于撤销授权。

### 最终包实际走通的路径

全部使用最终签名 APK；Android 交互通过 ADB tap/swipe/keyevent 完成，并逐屏截图、检查 logcat。过程照片在 [`docs/screenshots/0.5.0`](screenshots/0.5.0) 的 `android-*.png`。

| 步骤 | 最终包观察结果 |
| --- | --- |
| 覆盖安装并保留数据启动 | `adb install -r` 成功；旧失效凭据处理后进入新版欢迎页，排版、字体、状态栏正常，无闪退或 native panic |
| 欢迎 → 使用前准备 → 连接电脑 | 420 dpi/731dp 高度下准备页紧凑布局正常；地址框容纳真实 LAN 地址，八位码可输入 |
| 与真实 Bridge 重新配对 | 成功连接 `DESKTOP-9D1PFBA` 的 `192.168.1.60:8787/tessera`；返回用户的修复路径直接进入首页 |
| 首页与底栏 | 真实主机名、Windows、会话数与四入口正常；滚动到最近会话可见真实标题、状态与工作区 |
| 撤销这台模拟器的令牌并冷启动 | 原会话凭据收到 401；提示「这台手机与电脑的连接已失效，请重新配对。」并回到新版引导，**没有旧配对画面** |
| 失效状态点“跳过引导” | 进度直接到第 3 步“连接电脑”，表单仍为新版排版；重新输入新码后再次连上真实 Bridge |
| 底部「设备」/ 连接胶囊 | 打开新版「切换设备」Sheet；可见 `DESKTOP-9D1PFBA`、Windows、真实入口、Bridge 0.3.0 与“当前连接”，数量 1 台已保存；Sheet 完全盖在 Dock 上方 |
| 「添加另一台电脑」 | 进入新版「再连接一台桌面。」内嵌配对页，有独立的新桌面说明、地址/码输入、返回按钮；点击返回直接回首页，活动连接保持在线 |
| 「管理当前桌面的连接与授权」 | 关闭 Sheet 并切到真实设备页，显示主机、内网地址、在线、外网访问未启用与授权说明 |
| 打开已有真实会话 | 打开 `MOBILE STREAM OK` 测试会话，真实用户气泡与 Tessera 回复均正常显示，无 404、重连错误或异常日志 |
| 最终包从手机发送真实任务 | 在首页新会话输入 `Reply with exactly TESSERA 0.5.0 OK. No tools.`，发送后实际创建会话，真实 DSH 回复 `TESSERA 0.5.0 OK`（见 `android-09-e2e-reply.png`） |
| 关于页 | 手机端 v0.5.0、桌面端 v0.3.0、运行平台 Windows、协议 0.3.0 均与真实 Bridge 返回一致 |
| 测试清理 | final App 进程无未捕获错误；撤销本次模拟器专属新令牌后，以该令牌再访问 `/api/info` 得到 HTTP 401；电脑仍保留原有其他受信任设备，测试 VM 已关机 |

### 0.5.0 自动化证据与边界

- 最终前端生产构建：`tsc -b && vite build` 通过，产物进入最终 universal APK。最终原生构建 `TAURI_EXIT=0`；`zipalign -c -p 4`、`apksigner verify --verbose --print-certs`、`aapt dump badging` 通过。
- 设备切换浏览器回归 `switcher-qa.cjs`：真开关打开 Sheet、切换 toast/首页 ribbon/设备页同步、添加页返回保留活动连接；390×844 深/浅通过。
- 紧凑屏回归 `switcher-compact-qa.cjs`：360×740、320×568、412×732 均无页面横向溢出；320 宽使用 75px 紧凑行高，三档内容都落在视口/Sheet 内。
- 真实本地存储与生命周期 `switcher-storage-test.cjs`：旧单连接迁移、令牌隔离、切换只携带目标令牌、断网失败保留原连接/token、401 自动回退、**最后一台被撤销回新版引导、跳过后到新版配对**全部通过；页面无异常，渲染 HTML 中无测试令牌。这里的三个桥接为隔离 QA fixture，不写入发布 APK。
- **多台真实电脑同时在线**未在本机验收：本机只有一台真实 Bridge；多行切换、隔离、回退由真实 localStorage + 独立桥接 fixture 验收，而单个真实 Bridge 的 Android 原生配对/浏览/发送闭环由本页实测。
- **公网隧道**仍受 Cloudflare quick tunnel 429 边界限制（见下方 0.4.1 记录）；外网访问 UI 与配置/回退逻辑已测试，未完成手机蜂窝网络实网转发验收。
- 本轮是 Android 虚拟机 + ADB 硬件键盘注入，不等于实体手机、OEM WebView、真实软键盘及推送的全面认证。

## 0.4.1 历史实测（回归基线）

日期：2026-12-26（Asia/Shanghai）。目标：不再只依赖浏览器演示或编译成功，而是在 Android 虚拟机里安装 APK，从首次启动一路验证到真实 DSH 会话回复。以下为 0.4.1 当时记录。

### 被测对象

| 项目 | 值 |
| --- | --- |
| APK | `releases/Tessera-0.4.1-android-universal.apk` |
| 大小 / SHA-256 | 58,800,545 B / `82c0141d3d008f4acfad10678531c54a3896b777c827dcd3a637002cf1be4f4d` |
| 包名 / 版本 | `studio.tessera.mobile` / `0.4.1`（versionCode `4001`） |
| 原生 ABI | `arm64-v8a`、`x86_64`（双架构 universal） |
| 签名 | APK Signature Scheme v2、v3；证书 SHA-256 `e3bac3ca3d88ac35d2a34573a7f1068e0794589d7db2b097f69714e47e989e42` |
| Android 虚拟机 | MuMu Player 6.8.9；独立测试实例 index 1，Android 15 / API 35；未修改用户已有 index 0 数据 |
| 虚拟屏幕 | 1080 × 1920 px，密度 420 dpi（约 411 × 731 dp），竖屏，x86_64 ABI |
| 电脑端 | Windows，真实 DSH 进程 + `dsh-tessera-bridge 0.3.0`，LAN `192.168.1.60:8787`，仅回环管理页 `127.0.0.1:8788` |

最终 APK 已实际安装并运行；`zipalign -c -p 4`、`apksigner verify`、`aapt dump badging` 均通过。模拟器内显示的手机端 `v0.4.1`、桌面端 `v0.3.0`、协议 `0.3.0` 与真实 Bridge 一致。

### 从模拟器发现并修复的问题

这些问题在浏览器或编译阶段不会暴露，是本次实测的主要价值。

1. **Android 启动崩溃（原生 TLS 初始化）**  
   旧构建安装后进程启动约一秒内 `SIGABRT`。logcat / tombstone 指向 reqwest 创建 Client 时 panic：`No rustls crypto provider is configured`。修复为在创建原生 HTTP Client 前显式安装 `rustls::crypto::ring::default_provider()`，与 Cargo 启用的 `ring` 后端一致。最终包冷启动、连接并持续工作，无再次崩溃。
2. **Android 15 边到边状态栏对比度**  
   默认透明边缘到边缘下，深色页面的时间、电量图标也是深色，几乎不可见。原生壳增加按主题调整状态栏前景色的桥接命令：深色页白色图标，浅色主题深色图标；在 `android:windowOptOutEdgeToEdgeEnforcement` 可用时同步处理旧 WebView 兼容。
3. **硬件返回键直接退出 App**  
   在新手引导的「使用前准备」按系统返回键会直接退到桌面。原生壳增加返回事件分发：WebView 先消费应用内导航（返回上一步、退出对话、关闭 Overlay 等），没有可返回页面时才交给系统。实测返回后进程 PID 不变，回到欢迎页；对话页返回同样回到首页。
4. **短屏引导页底部操作被裁切**  
   411 × 731 dp 下准备页初版底部按钮贴边。补充 `max-height: 760px` 的紧凑节奏，最终版欢迎 / 准备 / 就绪按钮完整可见，仍保留滚动余量。
5. **原生 SSE 粘贴地址出现双斜杠，所有实时会话打开失败 404**  
   浏览器演示正常，但 Android 真实点开会话先显示同步重试、随后「没有找到这个会话」。临时日志抓到原生实际请求 `/tessera/api/sessions//session-…/follow`：在已带尾斜杠的 URL 上继续 `path_segments_mut().push()` 产生了空路径段。修复为抽出 `follow_url()`，从无尾斜杠的 `/api/sessions` 集合路径构建，再 push 编码后的 session id 与 `follow`；移除临时诊断输出，并新增 LAN 与嵌套 HTTPS 前缀的单元测试。修复后真实旧会话立即显示历史消息，新会话的回复也通过原生流到达。
6. **模拟器宿主广告非 App 问题**  
   首次安装看到的大幅游戏广告来自 MuMu 自带的 `com.mumu.store` 系统悬浮窗，不是 Tessera WebView。仅在一次性测试实例禁用了该商店包，属于测试环境处理，不写入项目代码。

### 实际走通的用户路径

全部通过 ADB 输入、截图与 logcat 验证；截图见 [`docs/screenshots/0.4.1`](screenshots/0.4.1)。

| 步骤 | 观察到的结果 |
| --- | --- |
| 全新安装 / 清除旧 WebView 缓存后启动 | 最新 Onboarding 正常，自托管 OOBE 字体与图标齐全，状态栏清晰，无闪退 |
| 欢迎 → 准备 → 返回 / 再进入 | 文案、排版、安全区正常；硬件返回保持同一进程返回欢迎 |
| 准备 → 连接电脑 | 地址框容纳 `http://192.168.1.60:8787/tessera`，八位码分格正常；真实 LAN 配对成功，显示在线 |
| 连接就绪 → 进入 Tessera | 进入真实首页，显示电脑名 `DESKTOP-9D1PFBA`、Windows、真实会话数与工作区 |
| 刷新 / 重启 App | 已配对状态保留，直接回到首页并可继续访问真实 Bridge |
| 首页滚动 → 最近会话 | 真实会话卡片、状态、工作区标签、数量均正常；可返回顶部 |
| 打开真实旧会话「连接测试通过」 | 读到真实用户消息与 Tessera 回复两方气泡，无 404 / 重连错误条 |
| 对话页硬件返回 | 回到首页，同一进程，底部导航正常 |
| 点击「默认工作区」 | 底部 Sheet 完全盖在 Dock 上方；列出真实注册表，包括丢失目录的不可用项 |
| 选择 `Projects` | Sheet 关闭，输入器的工作区胶囊更新为 `Projects` |
| 在新会话中输入并发送 | 真实创建新会话；用户气泡立即出现，DSH 流式回复到达 |
| 手机端新建会话回复内容 | 输入 `Reply with exactly MOBILE STREAM OK. No tools.`，界面收到完整回复 `MOBILE STREAM OK` |
| 回到最近会话列表刷新 | 总数由 30 变为 31，新会话出现在列表，证明创建、提示、回复、历史均已落盘同步 |
| 设置：外观切换 | 午夜釉（深色）→ 晨雾（浅色）实时生效，状态栏图标随主题变色，文字对比正常；可切回深色 |
| 设置：连接信息 | 显示真实入口 `http://192.168.1.60:8787/tessera`，重新同步可用 |
| 设备页 | 显示真实主机、LAN IP、`Tessera Bridge 0.3.0`、在线、外网入口未开启说明与受信任设备 |
| 关于页 | 真实主机、手机端 v0.4.1、桌面端 v0.3.0、Windows、协议 0.3.0、局域网直连 |

### 自动化与构建验证

- 最终 Rust 原生单元测试（`cargo test --lib --release`）：**7 passed, 0 failed**，包含 TLS provider 回归与新增双斜杠 follow URL 回归。
- Bridge 插件测试（`node --test test/*.test.mjs`）：**18 passed, 0 failed**。
- 前端生产构建此前已通过，最终 Android universal 重编 `TAURI_EXIT=0`；最终 APK 已在 VM 实装并完成上方真实会话、流式回复与列表刷新验证。
- 最终包同时打包 `arm64-v8a` 与 `x86_64`。本次实际运行的是 x86_64 原生库路径；ARM64 同源构建并完成双 ABI 打包，尚未在实体 ARM64 手机上执行。

### 未在本环境完成的验证边界

- **没有实体手机、不同厂商系统 WebView、真实软键盘或通知权限的验收**。本轮是 Android 15 虚拟机 + 硬件键盘注入，核心触控路径用 ADB tap/swipe 验证，但不声称覆盖所有 OEM WebView 差异。
- **公网隧道实网 smoke test 受第三方限流**：用真实 `cloudflared.exe` 对同一 Bridge 发起独立 quick tunnel 启动，Cloudflare 在约 1.5 秒返回 429；插件的限流路径把错误整理为可读提示并停止子进程，没有遗留连接器。域名隧道/自有 HTTPS 需要用户凭据或自有域名，本环境没有实测公网流量。因此「电脑端配置并启用公网入口 → 手机蜂窝网络访问」是已实现、有单元测试但本次未完成实网验收的可选能力；不影响已验证通过的 LAN 核心链路。
- 测试配对产生的临时模拟器设备会在交付前撤销；保留用户原有 `SM-G9980` 授权。测试中创建的真实会话是专门的短回复测试，不修改用户旧会话内容。

## 0.7.0 原生能力版验证范围

> 0.7.1 为文案修订版：配对地址输入的占位提示改为「输入局域网地址或 HTTPS 公网地址」，格式报错也改为提示粘贴电脑配对页上的完整地址，不再显示任何具体示例 IP。功能与 0.7.0 完全一致；已重新构建并完成 v2/v3 签名校验。

> 0.8.0 为新手引导重设计版：配对步骤默认只展示扫码入口与说明，手动输入改为底部小字跳转；欢迎、准备、连接、就绪统一为克制的实色界面与中文实用文案。已用 Chrome 假摄像头对暗/亮主题与多种移动端尺寸做全流程回归（欢迎 → 准备 → 扫码入口 → 小手字跳转手动输入 → 返回扫码 → 识别有效二维码回填 → 提交 → 就绪），无页面报错、无横向溢出，见 [0.8.0 截图](screenshots/0.8.0)。最终 universal APK 已重新编译并通过 v2/v3 签名校验。

> 0.8.1 为 OOBE 步骤条可读性修订：已完成步骤由接近背景的灰色改为品牌蓝（62% 不透明度），当前步骤保持高亮蓝色，未开始步骤保持低对比灰线。Chrome 390×844 暗/亮主题及小屏回归均确认前三步的已完成进度始终可见，截图保存在 [0.8.1](screenshots/0.8.1)。Android universal 0.8.1 已重新编译，v2/v3 签名校验通过。

> 0.8.2 为默认主题与文案修订：首次启动（未保存主题偏好）默认 `system`，系统浅色显示晨雾、系统深色显示午夜釉；已手动保存的偏好继续优先，并监听系统深浅变化。启动前内联脚本与主题 Hook 使用同一优先级，避免浅色系统首屏闪现深色。浏览器实测：无存储时 colorScheme=light → `data-theme=light`、colorScheme=dark → `data-theme=dark`；显式存储 `dark` 时在浅色系统仍保持 dark。关于页和项目说明已移除所有第三方界面参考名称。Android universal 0.8.2 已重新编译，v2/v3 签名校验通过。

> 0.9.0 为品牌图标修订：根据用户反馈「图标没带边框、要更简约」，重绘深靛紫圆角底、高对比浅紫粉边框与两段圆角几何 T，去掉旧版高光条、内环、圆点和光晕。Android 传统圆角/圆形图标、自适应前景/背景/单色层、Windows/macOS 图标、favicon 与 App 内 LogoMark 同步更新。经圆形和方圆蒙版合成预览，边框与字形均保持可见；[0.9.0 图标预览](screenshots/0.9.0)。Android universal 0.9.0 已重新编译，v2/v3 签名校验通过。

> 0.10.0 为统一设计系统：新增 `app/src/styles/system.css`，将首页、聊天、设备、设置、关于、共享 Sheet、模型与「更多」弹层、OOBE 与扫码统一为纸白／石墨中性色与松石绿单一强调色；全站 OPPO Sans，去掉 Aurora、装饰光晕、紫蓝渐变标题和大营销标题。Chrome 审计了暗／亮每个主要屏及子页面，无报错。OOBE 连接部分的扫码与手动表单统一为细边框实色卡片，360/390/411 与 320×568 暗亮回归均无横向溢出，步骤条已完成状态保持可见。最终签名 APK 为 universal（arm64-v8a+x86_64），v2/v3 校验通过；本轮仅浏览器视觉与交互回归，未重新安装到 Android 模拟器。

> 0.11.0 根据最新审美方向恢复并强化更具 AstroBox 气质的光感层次：极光页首、玻璃与高光边缘、展示级标题，以及贯穿主操作、发送键、快捷建议、分段控件、状态胶囊与弹窗按钮的 Smooth Capsule 连续曲率。移除 0.10.0 的扁平覆盖层，保留扫码优先、小屏自适应和务实文案；OOBE 大标题回归阿里妈妈数黑体，正文与控件为 OPPO Sans 4.0。暗／亮全部主要页面及 320–411px OOBE 浏览器回归通过，最终 Android universal APK 已构建签名，v2/v3 校验通过；本轮未重新安装 Android 模拟器。

### 本轮完成

- 前端生产构建通过；Android universal（`arm64-v8a` + `x86_64`）构建退出码 0，APK v2/v3 签名校验通过。包名 `com.codpex.tessera`，`versionName=0.7.0`、`versionCode=7000`，确认原生 Manifest 含 `CAMERA`、`RECORD_AUDIO`、`MODIFY_AUDIO_SETTINGS`。
- 0.7.0 最终签名 APK 已覆盖安装到 Android 15 模拟器；实际启动、手动配对、打开真实桌面会话均正常。新输入栏在原生 WebView 中实际显示图片/视频/麦克风/更多按钮及模型/推理胶囊；点击「更多」实际打开本机悬浮能力面板。
- 浏览器（Chrome，390×844，假摄像头/麦克风）验证了真实 `getUserMedia` 录音、MediaRecorder→16k WAV→模拟转写写入草稿；PNG 文件选择器、视频文件选择、待发送附件缩略图、提交后的用户消息附件块；DSH 模型目录面板、切换模型后胶囊更新、推理强度选项；一次性审批弹窗深色/浅色布局与拒绝路径。测试脚本与截图位于 `.artifacts/capability-*`、`.artifacts/capability-shots/`。
- Bridge 插件 `npm test`：**22 passed, 0 failed**。进程内启动真实 `TesseraServer` 并用真实 HTTP 请求验证 `info/models/selectModel/upload/complete/prompt+receipt/pureAttachment/speechCatalog/transcribe/invalidApproval`，附件以流进入 finalize 后以 receipt 随 prompt 提交。

### 明确未完成的验收

- **运行中的 DSH 主进程仍是启动时加载的旧 Bridge**（capability 仅含 streaming/steer/cancel/rename/create）。本轮无法通过前台桌面重载或重启主进程（会中断当前会话），也未找到安全热重载入口。因此原生 APK 连接当前进程时模型目录等新路由尚未实际返回；截图中的「选择模型 / 推理」是旧 Bridge 下的降级标签。**必须重启 DSH 后才加载新 Bridge 实现**。
- 因此没有声称已完成「0.7.0 手机 ↔ 正在运行 DSH」的模型切换、敏感工具审批允许/拒绝回写、语音转写、图片/视频附件入库的端到端实测；这些路径目前证据是官方接口适配代码、插件测试、真实服务进程内 HTTP 集成冒烟、以及浏览器假媒体/模拟态 UI 验证。Android 原生端目前验证到启动、配对、会话渲染、新工具栏与 More 浮层交互。
- 未在实体手机测试真实相机扫码准确率、真实麦克风转写质量、媒体选择器与 OEM WebView 权限差异；未验证真实视频大文件上传吞吐/断点续传。模拟器只输出灰色相机帧，语音识别与附件内容使用本地演示响应验证 UI。
- 清理：模拟器与临时 Probe 设备已从 Bridge 持久化存储撤销，只保留用户原有 `SM-G9980`；运行中旧进程的内存撤销表要等重启后重新加载。临时 probe token 文件已删除。
