<p align="center">
  <img src="docs/assets/banner.png" alt="Tessera 织光 — Your desktop, within reach." width="100%">
</p>

<h1 align="center">Tessera · 织光</h1>

<p align="center">
  <strong>把桌面，握在掌心。</strong><br>
  <strong>Your desktop, within reach.</strong>
</p>

<p align="center">
  <a href="https://github.com/codpex/Tessera/releases"><img alt="GitHub release" src="https://img.shields.io/github/v/release/codpex/Tessera?color=2f72ea"></a>
  <a href="https://github.com/codpex/Tessera/actions/workflows/android-release.yml"><img alt="Android release workflow" src="https://github.com/codpex/Tessera/actions/workflows/android-release.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License GPL-3.0-only" src="https://img.shields.io/badge/license-GPL--3.0--only-2f72ea"></a>
  <img alt="Android 7.0+" src="https://img.shields.io/badge/Android-7.0%2B-3f7eea">
  <img alt="DSH plugin" src="https://img.shields.io/badge/DSH-plugin-153e94">
</p>

Tessera 是连接 Android 手机与电脑端 **DeepSeek Harness（DSH）** 的开源远程客户端。它让手机继续电脑上的真实会话、工作区和任务，同时保留 DSH 的流式回复、工具审批、模型选择、语音输入和会话分支能力。

Tessera is an open-source Android companion for **DeepSeek Harness**. Continue real desktop sessions from your phone with live replies, one-time approvals, model routing, voice input, conversation forks, and private LAN or HTTPS access.

## 主要能力

- **完整会话体验**：读取真实 DSH 会话、实时跟随回复、队列发送或插话引导、停止任务、服务端全文搜索，以及从任意消息位置创建独立分支。
- **原生 DSH 插件**：`dsh-tessera-bridge` 在 DSH 设置区和侧栏底部提供原生入口，可生成二维码、刷新配对码、管理已授权设备和配置公网入口。
- **扫码即连**：扫描 DSH 面板中的二维码后原地完成验证与配对；网络或隧道中断时可直接重试或重扫。
- **多台桌面**：一部手机可保存多台电脑的独立地址、令牌、工作区和会话。底部设备胶囊可随时切换。
- **连接状态与延迟**：底部设备胶囊、设备页、设置页和关于页统一显示桌面名与 `检测中 / 在线 / 离线` 状态；在线时显示实测桥接 RTT（`ms`），离线时保留上次桌面名称并支持原地点按重连。
- **公网访问**：手机和 DSH 面板都可配置 Cloudflare 快速隧道、命名隧道或自有 HTTPS / FRP / 反向代理入口。隧道令牌为只写字段。
- **完整中英双语**：OOBE 语言选择会应用到整个 App；设置页可随时切换简体中文与 English。DSH 面板会跟随桌面浏览器语言。
- **iOS 风格界面**：阿里妈妈数黑体大标题、OPPO Sans 正文字体、GSAP 开场与页面动效、圆角分组设置、统一下拉框、暗亮主题和安全区 / 输入法适配。
- **无障碍与隐私**：三次独立协议确认、GPL-3.0-only 开源许可、本机保存连接凭据、设备级令牌、无分析 SDK、无云上报。

## 截图与视觉

<p align="center">
  <img src="docs/assets/banner.svg" alt="Tessera banner" width="100%">
</p>

当前测试截图保存在 [`docs/screenshots`](docs/screenshots)，浏览器与 Android 模拟器验证记录见 [`docs/ANDROID-VERIFICATION.md`](docs/ANDROID-VERIFICATION.md)。

## 下载

发布包由 GitHub Actions 在版本标签或手动发布时生成，并上传到 [GitHub Releases](https://github.com/codpex/Tessera/releases)：

| 产物 | 说明 |
| --- | --- |
| `Tessera-<version>-android-universal.apk` | Android 7.0+ 签名安装包，包含 `arm64-v8a` 与 `x86_64` |
| `dsh-tessera-bridge-<version>.tgz` | DSH 原生插件包，包含 Windows `cloudflared.exe` |
| `SHA256SUMS.txt` | APK 与插件包校验值 |

本地构建会写到 [`releases`](releases)，并生成 `build-manifest.json`。二进制与签名文件不进入 Git 历史。

## 快速开始

### 1. 安装 DSH 插件

在 DSH 的插件管理中选择本仓库的 [`plugin`](plugin) 目录，或安装发布包：

```powershell
dsh plugin --profile <profile> add dsh-tessera-bridge
```

也可以直接安装本地 `.tgz`：

```powershell
dsh plugin --profile <profile> add .\dsh-tessera-bridge-0.4.0.tgz
```

安装或升级后重启 DSH。插件会注册两个入口：

- **设置 → Tessera 手机桥接**
- **左侧栏底部 Tessera 手机图标**

### 2. 安装 Android App

从 GitHub Releases 下载 universal APK 并安装。首次启动会显示 GSAP 开场动画，然后依次完成：

1. 选择语言（简体中文 / English）。
2. 阅读并同意用户隐私协议。
3. 阅读并同意用户服务协议。
4. 阅读并同意 GNU GPL v3.0 用户许可协议。
5. 扫码或手动输入电脑地址与八位配对码。

每份协议必须独立滚动到底后才能继续，均署名 `CODPEX` 并显示修订日期。

### 3. 连接电脑

- 打开 DSH 侧栏的 **Tessera 手机桥接**。
- 使用手机扫描二维码，或在连接页选择手动输入。
- 同一 Wi-Fi 使用局域网地址；离开 Wi-Fi 时，在手机「设备」页或 DSH 面板配置 HTTPS 隧道。

## 远程访问

| 模式 | 适用场景 |
| --- | --- |
| 局域网 | 同一可信 Wi-Fi 下直接连接，延迟最低 |
| Cloudflare 快速隧道 | 免账号临时 HTTPS 地址，适合试用；重启后地址可能变化 |
| Cloudflare 命名隧道 | 固定域名与令牌，适合长期远程访问 |
| 自有 HTTPS | FRP、ZeroNews、反向代理等外部 TLS 入口 |

默认 Bridge 监听 `0.0.0.0:8787`，配对管理页只监听回环地址 `127.0.0.1:8788`。不要把 `8787` 或 `8788` 直接端口映射到公网。

## 工作方式

```mermaid
flowchart LR
  Phone["Tessera Android"] -->|LAN / HTTPS / SSE| Bridge["dsh-tessera-bridge"]
  Bridge --> Controllers["DSH public controllers"]
  Controllers --> Sessions["Sessions & workspaces"]
  Controllers --> Models["Models & reasoning"]
  Controllers --> Tools["Tool approvals"]
  Controllers --> Media["Attachments & speech"]
  Tunnel["Cloudflare / FRP / HTTPS proxy"] -. optional .-> Bridge
  Phone -. remote access .-> Tunnel
```

仓库结构：

```text
app/                         Tauri 2 + React 19 + TypeScript Android App
  src/                       双语界面、OOBE、会话、设备与设置
  src-tauri/                 Rust / Tauri Android 壳
  scripts/tauri-android-env.mjs  自动纠正失效 NDK_HOME
plugin/                      DSH 原生插件、Bridge 服务、隧道与客户端面板
scripts/publish-dshmarket.mjs  npm 发布与 dshmarket 目录维护
docs/                        验证记录、发布说明与品牌资源
build.ps1 · build.cmd        根目录一键构建脚本
```

## 构建

### 环境要求

| 工具 | 版本 / 路径 |
| --- | --- |
| Node.js | 24（最低 22） |
| Java | JDK 17 |
| Rust | stable，含 `aarch64-linux-android` 与 `x86_64-linux-android` |
| Android SDK | Android 17 / API 37.0（`platforms;android-37.0`） |
| Android Build Tools | 37.0.0，包含 `zipalign` 与 `apksigner` |
| Android NDK | 27.0.12077973 |

构建脚本按以下顺序寻找 Android SDK、JDK 与 NDK：

1. 环境变量 `ANDROID_HOME` / `ANDROID_SDK_ROOT`、`JAVA_HOME`、`NDK_HOME` / `ANDROID_NDK_HOME`。
2. 标准 Android SDK 目录中已安装的 NDK。
3. 仓库开发环境默认缓存 `E:\Projects\.cache\android-sdk`。

### 一键构建（Windows）

在仓库根目录运行：

```powershell
.\build.cmd
```

`build.cmd` 会使用 `-ExecutionPolicy Bypass` 启动 `build.ps1`，不会再触发 PowerShell 脚本签名错误。默认流程：

1. `tsc -b && vite build` 构建手机端。
2. 检查并运行 DSH 插件测试。
3. 执行 `npm pack` 生成插件包。
4. 校验 npm 与 dshmarket 元数据。
5. 编译 `arm64-v8a + x86_64` universal APK。
6. 执行 `zipalign`、`apksigner` v2/v3 和签名校验。
7. 在 `releases/build-manifest.json` 写入文件大小与 SHA-256。

常用参数：

```powershell
.\build.cmd -Target app
.\build.cmd -Target plugin
.\build.cmd -Target android -Abi arm64
.\build.cmd -Target android -Abi x86_64
.\build.cmd -Clean
.\build.cmd -RefreshDependencies
.\build.cmd -Unsigned
.\build.cmd -OutputDirectory E:\Projects\Tessera\releases
```

### NDK_HOME 失效时

如果终端中的 `NDK_HOME` 指向已删除或移动的目录，根目录构建会自动忽略它并重新选择已安装的 NDK。直接使用 Tauri 命令时也有同样的保护：

```powershell
npm run tauri -- android build --apk --target aarch64 --target x86_64 --ci
```

需要手动修正时，在当前终端运行：

```powershell
$env:ANDROID_HOME = 'E:\Projects\.cache\android-sdk'
$env:NDK_HOME = 'E:\Projects\.cache\android-sdk\ndk\27.0.12077973'
$env:ANDROID_NDK_HOME = $env:NDK_HOME
$env:JAVA_HOME = 'E:\Projects\.cache\android-tools\jdk\jdk-17.0.21.1+2'
```

构建日志应出现：

```text
Android SDK: E:\Projects\.cache\android-sdk
Android NDK: E:\Projects\.cache\android-sdk\ndk\27.0.12077973
Using installed NDK: ...
```

### 手动构建

前端：

```powershell
cd app
npm ci
npm run build
```

Android APK：

```powershell
cd app
npx tauri android build --apk --target aarch64 --target x86_64 --ci
```

DSH 插件：

```powershell
cd plugin
npm ci
npm test
npm pack --pack-destination ..\releases
```

插件原生面板语法与注册测试也可以单独运行：

```powershell
node --check lib/client.js
node test/client.test.mjs
```

## 自动发布

工作流位于 [`.github/workflows/android-release.yml`](.github/workflows/android-release.yml)。推送 `v<version>` 标签会：

1. 安装 Node、Java、Android SDK、NDK 与 Rust targets。
2. 运行插件测试、前端构建与 dshmarket 元数据校验。
3. 构建并签名 universal APK。
4. 打包匹配版本的 DSH 插件。
5. 创建或更新 GitHub Release 并上传 APK、tgz 与校验表。
6. 将插件发布到 npm，并幂等维护 `awesome-dsh-plugin` 目录 PR。

示例：

```bash
git tag -a v0.11.0 -m "Tessera 0.11.0"
git push origin v0.11.0
```

手动运行工作流时默认只上传 Actions artifact；没有签名 Secrets 时会生成带 `unsigned` 标识的验证 APK。勾选 `publish` 才会强制签名并对外发布 Release、npm 包和 dshmarket 目录 PR。

### GitHub Secrets

| Secret | 用途 |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | PKCS#12 发布密钥的 Base64 |
| `ANDROID_KEYSTORE_PASSWORD` | keystore 密码 |
| `ANDROID_KEY_PASSWORD` | key 密码；省略时沿用 keystore 密码 |
| `NPM_TOKEN` | 发布 `dsh-tessera-bridge` 到 npm |
| `DSH_MARKET_TOKEN` | 更新 `awesome-dsh-plugin` 目录 PR |

完整发布步骤见 [`docs/RELEASING.md`](docs/RELEASING.md)。

## 测试与验证

```powershell
# DSH 插件：28 项测试
cd plugin
node --test test/*.test.mjs

# 前端与 Android 构建
cd ..
.\build.cmd
```

当前验证覆盖：

- 前端 TypeScript 与 Vite 生产构建。
- DSH Bridge 配对、限流、工作区、会话、分支、搜索、审批、附件、语音、隧道和公开/回环隔离。
- DSH 客户端设置区与侧栏 slot 注册、dshmarket 元数据。
- 中英文 OOBE、独立协议门禁、全局语言切换、设置页、设备页和隧道下拉框。
- Android 15 `x86_64` 模拟器冷启动、扫码/配对、真实会话、IME 适配和最新 APK 安装。
- APK `zipalign`、APK Signature Scheme v2 + v3、包名、版本与双 ABI。

## 安全模型

- 配对码为一次性八位码，五分钟后过期，并带递增限流与临时锁定。
- 手机通过一次性配对获得独立 Bearer 令牌；电脑端只保存令牌的 SHA-256 摘要。
- 撤销设备会立即终止该设备的 SSE 连接。
- 配对码与二维码仅在电脑回环管理页展示，公网 listener 不返回配对秘密。
- 隧道令牌只写入电脑端私有状态文件，日志、状态 API 和手机端不会读取明文。
- 局域网使用 HTTP/SSE，只适合可信 Wi-Fi；公网访问应使用 HTTPS 隧道或反向代理。
- 手机端凭据保存在 WebView 本地存储；不宣称端到端加密，也不替代电脑系统安全。

## 开源许可

本项目依据 **GNU General Public License v3.0 only（GPL-3.0-only）** 发布。完整条款见 [`LICENSE`](LICENSE)。

Copyright © CODPEX.
