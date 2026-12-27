# Tessera · 织光

> 桌面在电脑，操作在掌心。

**Tessera** 是一款用 **Tauri 2 + React 19 + TypeScript** 打造的 Android 远程终端。手机通过局域网或 HTTPS 公网入口，连接电脑上正在运行的 **DeepSeek Harness（DSH）**：回到真实工作区，接着聊已有会话，发起新任务，实时跟随流式回复，在任务进行中插话引导或停止，并管理受信任设备。**0.5.0 起，一部手机可以保存并切换多台电脑的独立连接**；**0.6.0 起，以新包名 `com.codpex.tessera` 发布，全量换装 Tessera 品牌图标，并可在引导或「添加另一台电脑」里直接扫描电脑配对页的二维码**。电脑端以原生 DSH 插件 [`dsh-tessera-bridge`](plugin/README.md) 接入，不修改 DSH Web GUI，也不把桌面 GUI 暴露到公网。

- **0.7.0 DSH 原生能力版**：聊天输入区新增**图片、视频、语音输入**与「更多」悬浮能力面板；按会话读取 DSH 真实模型目录，选择**模型与推理强度**；DSH 请求敏感工具授权时，由手机端一次性审批弹窗「拒绝 / 仅此次允许」，不记忆长期授权。图片经分片 Base64 上传到电脑暂存，完成时交给 DSH 自身附件服务，再由原生 `prompt` 携带 `{ type: 'file', receiptId }` 提交；语音在手机端录成 16 kHz 单声道 PCM16 WAV，交给 DSH 的 `speechController` 转写为草稿，不自动发送。**验证边界**：前端模型/推理选择、附件选择与发送、语音采集转写、审批弹窗已在 Chrome 假媒体流与模拟态实测；Bridge 新路由通过了插件单测与进程内真实 `TesseraServer` HTTP 集成冒烟；安装后的 0.7.0 APK 在 Android 15 模拟器实测启动、配对、会话页与新输入栏/「更多」浮窗渲染。**本轮未重启正在运行的 DSH，因此没有完成手机 ↔ 正在运行电脑的模型切换、审批、语音、附件端到端实测**；请重启 DSH 后使用「更多设置 → 重新同步」或重启手机 App。详见 [0.7.0 验证说明](docs/ANDROID-VERIFICATION.md#070-原生能力版验证范围)。
- **0.8.0 新手引导重设计**：OOBE 改成克制的设置流程，不再使用极光、轨道光球、渐变标题和悬浮营销胶囊。四个步骤统一为 OPPO Sans 标题、实色卡片、中文直白说明和单一蓝色强调，暗色与晨雾浅色均完整适配。连接步骤**优先展示扫码配对**：打开相机扫描电脑上的二维码即可自动回填；手动输入收为卡片底部的小号带下划线跳转，进入后再显示地址、八位配对码和「返回扫码 / 粘贴邀请」。“更多 → 查看连接指南”和三步准备页同步改成实用、可执行的说明。浏览器已实测暗/亮主题、390×844、360×740、411×731 全流程，无横向溢出或滚动截断。
- **0.9.0 带边框极简图标**：App 图标从多部件高光徽章重画为更克制的品牌标：深靛紫圆角底、清晰的高对比浅紫粉描边、两段圆角几何笔画组成的字母 **T**。Android 传统圆角、圆形版本与自适应图标（圆形/方圆蒙版）都保留可见边框；桌面、Windows/macOS 图标、网页 favicon 与 App 内 LogoMark 同步更新。边框不是细到消失的装饰，而是图标轮廓的一部分。
- **0.10.0 统一设计系统**：首页、聊天、设备、设置、关于、弹层与 OOBE 统一为一套规范：纸白浅色／石墨深色中性底、单一低饱和松石绿强调色、OPPO Sans 全站字体、统一的细边框实色卡片、圆角与控件高度。移除紫蓝极光、光晕、装饰毛玻璃、渐变标题和营销式首屏；首页改为「继续手里的工作。」，主题选项改为直白的「跟随系统／浅色／深色」。OOBE 的扫码与手动连接共用同一种带边框的卡片规格，在小屏自动收紧内边距、字号与间距，320×568 仍无横向溢出。
- **0.11.0 光感与连续曲率回归**：重新采用更具 AstroBox 气质的视觉表达：深夜靛紫—钴蓝页首极光、通透玻璃卡片、编辑式展示大字与宽阔留白；浅色保留柔和紫蓝晨光。强化 `@claralight-design/smooth-capsule` 的连续曲率应用：主操作、快捷建议、分段筛选、状态胶囊、发送键与弹窗按钮统一使用同一套 Smooth Capsule 语言。字体锁定为 **阿里妈妈数黑体（Alimama ShuHeiTi 1.x）展示字 + OPPO Sans 4.0 正文字**，两款均自托管离线。仍保留 0.10.0 验证过的扫码优先响应式 OOBE、中性可读的深色层级与所有 DSH 原生能力。
- **多桌面（0.5.0 起）**：点底栏「设备」或任意页面的连接胶囊打开「切换设备」面板，各电脑的地址、令牌、工作区和会话互不混淆。离线切换失败保留原活动电脑，仅当前令牌失效才自动回退；最后一个令牌撤销后统一回到新版引导。旧版单连接存储自动迁移；「添加另一台电脑」复用扫码/手动配对，取消不会改变当前连接。
- **真实工作区**：首页读取 DSH 已注册工作区，不再只有演示目录；显示工作区路径与该工作区会话数，文件夹丢失的工作区会标明不可用且不可选，默认工作区仍交给 DSH 自动选择。
- **设计语言**：以 Tessera 自己的策展式排版塑造「暮光」主题：紫蓝极光只留在页首，大片近黑留白，低饱和炭灰卡片，白色主操作。大字采用 **阿里妈妈数黑体**，正文、输入与控件采用 **OPPO Sans 4.0**，两款字体均自托管、离线可用。首次启动默认主题跟随系统，用户可在「设置 → 外观」中自行选择晨雾浅色或午夜釉深色。
- **Smooth Capsule**：通过 [Claralight Design · Smooth Capsule](https://github.com/AstralSightStudios/claralight-design-smooth-capsule) 的连续曲率胶囊塑造导航、状态徽标、按钮与主题控件；所有业务界面、层次、动效与响应式均由 Tessera 自有 CSS 重写，没有引入 Tailwind、shadcn、MUI 等通用组件库，也不复制参考产品的素材、Logo 或代码。
- **产品名**：Tessera（镶嵌画中的一片片光），中文名 **织光**。
- **当前版本**：手机端 `0.11.0`（versionCode `11000`，包名 `com.codpex.tessera`）；电脑端插件 `dsh-tessera-bridge 0.3.0`（0.11.0 未改插件；使用 0.7.0 新增能力前需更新源码并**重启 DSH**）；桥接协议保持 `0.3.0`。默认主题跟随系统，首次启动不写入固定偏好，用户手动选择后持久保存。

## 0.6.0 · 扫码添加、紧凑配对与品牌图标

前四张为浏览器视觉回归（390 × 844 DPR2，真实 `getUserMedia` 视频流 + jsQR；有效邀请来自版本化测试夹具，不是真实桌面截图）。后两张为 Android 15 模拟器实拍：权限拒绝面板摄于 0.6.0 原生联调构建，Camera2 预览来自最终签名 APK。

| 连接页 · 扫码入口 | 对齐电脑二维码 · 本地解析 | 识别后自动回填 · 等待确认 |
| --- | --- | --- |
| ![扫码入口](docs/screenshots/0.6.0/browser-01-connect-entry-dark.png) | ![取景框与无效码提示](docs/screenshots/0.6.0/browser-02-scanner-invalid-dark.png) | ![有效码回填](docs/screenshots/0.6.0/browser-03-scanner-filled-dark.png) |

| 相机不可用 · 改手动输入 | 原生相机权限被拒 · 可重试 | 最终 APK · Camera2 实际取景 |
| --- | --- | --- |
| ![权限回退视觉稿](docs/screenshots/0.6.0/browser-04-camera-denied-dark.png) | ![Android 权限提示](docs/screenshots/0.6.0/android-12-permission-denied.png) | ![最终 APK 原生相机预览](docs/screenshots/0.6.0/android-04-native-camera.png) |

> 模拟器的虚拟摄像头只输出灰色帧，因此原生实拍证明的是权限流与取景器真正启动；二维码识别闭环由同一套 JS 在 Chrome 假摄像头视频流中完成。未在实体手机的摄像头、反光/低光/不同屏幕下做扫码识别率测试。详见[实测记录](docs/ANDROID-VERIFICATION.md)。

## 0.6.0 · Android 最终包实拍

| 欢迎 · 新图标呼应 | 使用前准备 · 短屏完整按钮 | 最终签名包 · 配对页首屏完整 |
| --- | --- | --- |
| ![Android 欢迎页](docs/screenshots/0.6.0/android-01-welcome.png) | ![Android 准备页](docs/screenshots/0.6.0/android-02-prepare.png) | ![Android 配对页](docs/screenshots/0.6.0/android-03-connect.png) |

| 配对后的真实首页 | 切换设备 · 当前唯一真实桌面 | 添加设备 · 同样内置扫码入口 |
| --- | --- | --- |
| ![Android 首页](docs/screenshots/0.6.0/android-07-home.png) | ![Android 切换设备](docs/screenshots/0.6.0/android-05-switch-device.png) | ![Android 添加设备](docs/screenshots/0.6.0/android-06-add-device.png) |

| 手机新建会话 · 真实 DSH 流式回复 | 关于 · v0.6.0 / Bridge v0.3.0 | 系统桌面 · 已换装的 Tessera 图标 |
| --- | --- | --- |
| ![Android 收到 TESSERA 0.6.0 OK](docs/screenshots/0.6.0/android-08-e2e-reply.png) | ![Android 关于页](docs/screenshots/0.6.0/android-09-about.png) | ![Android 桌面品牌图标](docs/screenshots/0.6.0/android-11-launcher-icon.png) |

> 最终测试设备真实主机名 `DESKTOP-9D1PFBA`；手机端 v0.6.0、桌面端 v0.3.0、协议 0.3.0 由实际 Bridge 返回。测试指令 `Reply with exactly TESSERA 0.6.0 OK. No tools.` 收到真实回复 `TESSERA 0.6.0 OK`。验收后已在 App 内「断开并忘记」撤销模拟器的独立令牌并关闭虚拟机，只保留电脑原有受信任设备。0.5.0 多桌面回归与 0.4.1 原生基线截图仍保存在 [docs/screenshots](docs/screenshots)。

## 立即使用

构建产物位于 [releases](releases)：

- [Tessera-0.11.0-android-universal.apk](releases/Tessera-0.11.0-android-universal.apk)：已签名的 Android **universal** 安装包（**59,395,698 B ≈ 59.40 MB**），同一 APK 包含 `arm64-v8a` 与 `x86_64`，最低 Android 7.0 / API 24。包含带边框极简图标、跟随系统的默认主题、扫码优先且小屏自适应的 OOBE，以及回归的极光/玻璃层次、阿里妈妈数黑体 + OPPO Sans 4.0 与 Smooth Capsule 连续曲率交互语言。
- [dsh-tessera-bridge-0.3.0.tgz](releases/dsh-tessera-bridge-0.3.0.tgz)：电脑端 Bridge 插件（**19,340,798 B ≈ 19.34 MB**，内含 Windows 官方 `cloudflared.exe` 与 0.7.0 所需的模型、审批、上传、语音路由；沿用版本号 `0.3.0` 保持协议兼容）。**安装或更新后必须重启 DSH 才加载新路由**。

| 发布文件 | 大小 | SHA-256 |
| --- | ---: | --- |
| `Tessera-0.11.0-android-universal.apk` | 59,395,698 B | `6f114a6736315bce535a6eb87522bb32d230b0121a30c7dd2d3c307b0eda660b` |
| `Tessera-0.10.0-android-universal.apk`（历史） | 59,416,178 B | `4ce0b3e68e1dcf7b1adf530cc9a8c9a7547cacae3a86f0d09c9cf42998a9b317` |
| `Tessera-0.9.0-android-universal.apk`（历史） | 59,395,698 B | `dfecd3bd800c1958fb18f3fc7724d4eab28a8251138badce9e6ca70083278b36` |
| `Tessera-0.8.2-android-universal.apk`（历史） | 59,354,738 B | `8285882470ebadc43de63beaad25db6901b841a7eaab3f136da9c305b2224166` |
| `Tessera-0.8.1-android-universal.apk`（历史） | 59,354,738 B | `dac3fbf557326ada1b8f1938249d8f3ef0f15dceb514bbf81d3377af8caf7754` |
| `Tessera-0.8.0-android-universal.apk`（历史） | 59,354,738 B | `f474e3d740c1dae6adfbb90ed1f0f101e8689e95d206a2d090c78618c71760b1` |
| `Tessera-0.7.1-android-universal.apk`（历史） | 59,354,738 B | `7075d4e89ae6d9feb4ac25b11affa86c7fe82e572ebcc9e1aa959d29eb47ed9f` |
| `Tessera-0.7.0-android-universal.apk`（历史） | 59,354,738 B | `d3f15ec4ccbd4b7680b274f95574b89b6ce6eb62b752e66037dab8d60d1a1513` |
| `Tessera-0.6.0-android-universal.apk`（历史） | 59,326,066 B | `4edaabfc543494fe4d3088b1cb2eaa8d0355df9cbf47f4a24c502ffd46039330` |
| `Tessera-0.5.0-android-universal.apk`（历史） | 58,816,929 B | `a0c98ac1d81e2695f412393d93f30b0067f0a84f63f59f0bd674fb5af23f0b7b` |
| `Tessera-0.4.1-android-universal.apk`（历史） | 58,800,545 B | `82c0141d3d008f4acfad10678531c54a3896b777c827dcd3a637002cf1be4f4d` |
| `dsh-tessera-bridge-0.3.0.tgz` | 19,340,798 B | `8fa848e7759ed5dc7d14d15609f5ad69555e25ca03f694faa4c741a96a0cfd09` |

发布目录附 [SHA256SUMS.txt](releases/SHA256SUMS.txt)。**0.4.0 不应再安装**：它在 Android 真机上因缺少 rustls provider 无法启动，0.4.1 已修复。**从 0.5.0 升级到 0.6.0**：包名由 `studio.tessera.mobile` 改为 `com.codpex.tessera`，Android 会视作两个独立应用，不会继承旧令牌或数据。请安装 0.6.0 并重新配对（新包不会撤销旧授权）；确认新包可用后，可在旧包内断开或从电脑端「设备」移除旧设备，再卸载旧包。两包可并存，但从 0.6.0 起请以 `com.codpex.tessera` 为正式应用。

### GitHub Actions 自动构建与发布

仓库包含 [Android release 工作流](.github/workflows/android-release.yml)：推送与版本匹配的标签（例如 `v0.10.0`）或手动触发后，在干净的 Ubuntu runner 上安装 Android SDK/NDK/Rust targets，执行 Bridge 测试与前端构建，构建 `arm64-v8a + x86_64` universal APK，从仓库 Secrets 读取发布 keystore 完成对齐、签名与校验，重新打包匹配的 Bridge 插件，上传校验表和构建产物，并以 [版本更新说明](docs/releases/0.10.0.md) 创建 GitHub Release。

- 需要的 Secrets 只有 `ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、可选 `ANDROID_KEY_PASSWORD`；完整步骤和本地复核命令见 [发布手册](docs/RELEASING.md)。
- 仓库不包含 keystore、密码或 Base64；`app/src-tauri/signing/`、`.artifacts/`、原生构建缓存与 `releases/` 二进制均已忽略。
- 当前本地已初始化 Git，分支 `main`，带标签 `v0.10.0`；本地签名产物与校验表是可复核的发布候选。**尚未配置远程 GitHub 仓库/Secrets 或推送标签，因此不能把“工作流已实际运行并发布线上 Release”写成已验证事实。**

### 1. 确认电脑端 Bridge 已启用

Bridge 随 DSH 插件加载后监听 `0.0.0.0:8787`。**配对码只显示在仅回环的配对管理页**：在电脑上打开 [http://127.0.0.1:8788/tessera](http://127.0.0.1:8788/tessera) 查看局域网地址、八位码与可复制邀请。对局域网或公网地址直接访问 `/tessera` 配对页会得到 `PAIRING_LOCAL_ONLY`，不会把配对码展示给远端。

在其他 DSH 环境安装插件目录或发布 `.tgz`，在插件管理中启用 Tessera Bridge。默认声明：

```yaml
- insert:
    - id: tessera-bridge
      name: dsh-tessera-bridge
      config:
        listenPort: 8787
```

Windows 首次监听请在专用网络允许 DSH/Node 的 TCP 入站。**不要把 8787 端口直接映射公网**；公网访问请使用下文受管隧道或自有 HTTPS 入口。本机交付状态：DSH 已加载 `0.3.0` 插件、保持 `remoteAccess.mode=off`（外网入口默认关闭），局域网地址为 `192.168.1.60`（以配对管理页实时显示为准）。

### 2. 连接手机与电脑

1. 将 APK 安装到 Android 手机，打开 Tessera。首次进入会看到四步引导：**欢迎 → 使用前准备 → 连接电脑 → 就绪**。
2. 在连接步骤，输入或粘贴电脑管理页上的 Bridge 地址与八位配对码。可跨 Wi‑Fi 使用 HTTPS 公网地址，也可只在可信局域网使用 `http://<电脑IP>:8787/tessera`。点「智能粘贴」可解析整段邀请。/ 地址栏右侧的清除按钮可重填。
3. 手机创建只属于本次安装的设备令牌，配对成功即展示「连接成功」。之后启动直接进入首页。
4. 首页大输入框支持填写任务、选择真实工作区后发起新会话；或打开正在进行的旧会话继续对话。

配对码 **5 分钟有效、成功使用一次即失效**；刷新电脑管理页可获取新码。输错多次会触发递增等待并临时锁定。已授权设备上限 8 台；手机「设备」页或电脑管理页可单独撤销。**电脑端连接状态、配对码与用户令牌不等同于模型账号凭据**；模型调用仍由你的 DSH 与所选提供商完成。

### 3. 外出时远程访问（可选）

**电脑需要保持开机，DSH 与 Tessera Bridge 需要运行。** 在插件 `config` 中加入 `remoteAccess` 并重载：

```yaml
config:
  listenPort: 8787
  remoteAccess:
    mode: cloudflare-quick # 临时 HTTPS，无需 Cloudflare 账号
```

- **Cloudflare 快速隧道（临时）**：Bridge 启动随包 `cloudflared.exe`，取得 `https://<随机名>.trycloudflare.com/tessera`。无需账号，进程重启后地址可能变化；地址变化或手机仍保存旧入口时，需要重新配对/切换回局域网后再更新。**验证边界**：在线隧道卡片与切换流程有自动化/演示态测试；0.4.1 本轮在测试网络用真实 `cloudflared.exe` 申请临时地址时收到 Cloudflare 429 限流，插件正确显示限流提示并停止连接器，未完成真实公网流量验收。该服务受 Cloudflare 出口策略影响，可稍后重试或选下方稳定方案。
- **Cloudflare 命名隧道（固定域名）**：`mode: cloudflare-token`，`publicUrl: https://你的域名/tessera`，通过环境变量 `TESSERA_CLOUDFLARE_TOKEN` 提供令牌（不写入 YAML、URL、日志或命令行）。Cloudflare 侧服务目标设为 `http://127.0.0.1:8787`。
- **自有 HTTPS**：`mode: external` + HTTPS `publicUrl`，由 Nginx/Caddy、FRP、花生壳等把 `/tessera` 反代到 `http://127.0.0.1:8787`；Bridge 只声明入口，不托管代理进程。

打开手机「设备」页：公网入口在线时会看到「Cloudflare 快速隧道 / 命名隧道 / 外部 HTTPS 入口」卡片和完整 HTTPS 地址；点「复制」复制地址，点「使用公网入口连接」保存新入口并重新建立所有请求，之后打开 App 直接走公网；点「切回局域网」可恢复。**临时隧道地址是演示或临时用途；需要长期外网使用请选命名隧道或自有 HTTPS。**

完整配置键、安全边界与错误状态见 [plugin/README.md](plugin/README.md)。

## 能力与产品细节

- **引导与回看**：四步进度、独立准备页、内嵌配对、连接就绪；已有连接时从设置/关于回看会展示当前连接并允许退出，不破坏当前令牌。首次引导配对成功后不会被提前卸载。
- **扫码与手动输入并存（0.6.0）**：扫码卡位于配对卡顶部，手动地址/码输入仍可独立使用；成功识别只回填、不自动提交。无效/非 Tessera 二维码在原取景器下方提示；相机权限拒绝、设备没有摄像头、镜头被占用或中断有独立失败态与「重新尝试」。取景画面不上传、不落盘；应用退到后台或关闭扫描器立即停止视频轨道。短屏配对页压缩非必要留白，让手动「开启连接」按钮无需先滚动即可完整看到。
- **会话首页**：早晚问候随本地时间变化；建议提示词快速填充；连接桌面胶囊、最近会话数量、全部/进行中/空闲筛选、刷新；空会话、离线与加载均有明确状态。
- **真实工作区**：参考 DSH 已注册工作区，显示标题、目录、会话数与可用性；不可用目录禁用选择并解释原因；所选工作区随新会话发送给 Bridge，Bridge 再次校验，拒绝未知或目录丢失的工作区（不误建空会话）。
- **工作区选择 Sheet**：从底部以连续曲率与柔和玻璃浮层出现，位于主导航上方并正确遮挡内容；支持键盘 Esc、背景点击与关闭按钮，选中态清晰，长列表可滚动。
- **远程对话**：创建/恢复会话，发送消息，队列或插话引导（steer），取消运行中任务，重命名；SSE 实时文本、工具状态、断线重连。真实会话读取会补起标题/模型/工作区/状态；已归档或不可见会话给出可重试的 `NOT_FOUND` 状态而非无限转圈。
- **长任务可读性**：对话文本与工具轨迹分额度保存（240 / 40），开场快照被大量 assistant 工具步占满时按 `beforeSeq` 回补真实对话；连续工具调用折叠成可点按的进度卡并显示明细，避免刷屏。
- **Markdown**：GFM、代码高亮、代码/全文复制、DOMPurify 消毒、流式文本平滑呈现。
- **多桌面切换（0.5.0）**：底部「设备」和连接胶囊均为快捷入口。活动设备清晰标记，每行显示可读的平台与入口；无响应的电脑显示「切换失败」并保留原来的连接与当前会话。每台电脑独立保存令牌，切换只读取目标电脑的凭据。当前电脑令牌过期（401）才单独移除它并回退到剩余设备；网络不可达不会撤销任何授权。添加设备进入完整内嵌配对流程，取消不会改变当前活动连接；关闭面板还支持 Esc、背景点击。「管理当前桌面的连接与授权」直接相应设备页。旧版仅一条连接的安装首次打开会自动迁移，保留令牌。
- **设备**：查看当前桌面主机、在线状态、桥接版本、当前入口地址、局域网地址与本机 LAN IP、公网入口卡片、已授权设备列表与单设备撤销；危险操作有确认，与多桌面注册表的活动电脑保持同步。
- **设置**：外观（跟随系统 / 晨雾 / 午夜釉，实时生效）、连接（复制当前入口、重新同步、回看引导指南）、断开并忘记此电脑（撤销本设备令牌后回到配对）。
- **关于**：品牌、已连接主机、手机端/桌面端/协议版本、运行平台、能力说明、工艺与隐私说明、回看指南；从服务器读取的版本不写死。
- **触感与适配**：安全区、`prefers-reduced-motion`、窄屏至平板响应式、横屏约束、手势按压反馈、主题切换、过渡与滚动毛玻璃；深/浅两套语义 token 同一套组件。

> 范围与边界：0.6.0 的最终签名包在 Android 15 模拟器里完成真实 Camera2 取景与授权流、真实 LAN 配对、真实新会话和 DSH 回复；二维码解码由同一套前端在 Chrome `getUserMedia` 假摄像头视频流中实测有效码/无效码。模拟器的虚拟镜头只输出灰帧，本轮**没有在实体手机上测试摄像头识别率、低光/反光、OEM 权限差异或后台恢复**；多台桌面的切换、离线保留和 401 回退仍由浏览器 + 真实本地存储 + 隔离桥接验证，原生端接入的是现有的一台真实 Bridge。公网隧道、实体手机软键盘/系统推送和 iOS 仍未完成端到端验收。尚未包含文件上传、语音输入或系统推送通知。WebView 本地存储保存设备令牌，不是 OS Keystore/Stronghold，也不是端到端加密；不要在不可信网络使用明文 HTTP，不要直接映射 8787。

## 架构

```text
┌──────────────────────────── Android 手机 ────────────────────────────┐
│  Tessera · Tauri 2 WebView (React 19 + TypeScript + Vite)             │
│  Onboarding · Home · Chat · Device · Settings · About                 │
│  OPPO Sans 4.0 + 阿里妈妈数黑体 · Smooth Capsule · Tessera 自有 CSS      │
│  lib/api.ts ─ HTTP + SSE (Bearer) ─ lib/follow.ts 状态归并              │
└───────────────────────────────────┬──────────────────────────────────┘
                                    │ LAN http://<PC>:8787/tessera / HTTPS 公网入口
┌───────────────────────────────────┴──── 电脑 / DSH 进程 ─────────────┐
│  dsh-tessera-bridge（原生 DSH 插件，运行于 DSH 自己的 Node 环境）       │
│  lib/index.js   专用 LAN listener · 仅回环配对管理端口 · 生命周期清理  │
│  lib/server.js  /api/health /pair /info /overview /devices /sessions  │
│                 /sessions/:id/follow(SSE) /prompt /cancel /rename       │
│  lib/store.js   一次性配对、设备/令牌摘要、撤销（~/.dsh/tessera）       │
│  lib/normalize.js DSH 持久事件 → 手机 transcript / 增量                  │
│  lib/remote.js  Cloudflare 快速/命名隧道 · 外部 HTTPS 状态与重试        │
│  lib/pairing-page.js 自包含二维码/邀请页（仅回环管理端口）               │
│                       │ ctx.workspaceRegistry / ctx.sessionController   │
│                  DeepSeek Harness 原生工作区与会话引擎                  │
└───────────────────────────────────────────────────────────────────────┘
```

### 关键设计决策

- **独立 LAN listener + 分离的配对面**：DSH 自带 GUI 继续只监听回环；Bridge 的 LAN/公网 listener 监听 `8787`，另有仅绑定回环的配对管理端口（默认 `8788`）。八位码、邀请、二维码与配对状态查询**只在回环管理页出现**；LAN/公网 `/tessera` 不再渲染含码页面，`/api/pair` 只接受有效的码与本地显示的邀请。这样即使临时隧道被开启，远端访客也无法直接从公网拿到配对码。
- **只走公开能力**：插件只调用 `ctx.workspaceRegistry` 与 `ctx.sessionController`（follow / page / list / create / prompt / cancel / rename），不读 DSH UI DOM、不写 DSH 数据库。对工作区与会话归属有真实校验，异常时返回结构化错误码。
- **两层对话保护**：Bridge 在快照与流上做同构归一化，把对话/工具分开限额；前端再聚合连续工具行。处理 `message.remove` 与运行中大量工具步骤，避免文本被挤出。
- **字体与视觉自持**：`@fontsource-variable` 旧依赖已移除；`styles/fonts.css` 以 `@font-face` 自托管完整字体切片，不请求在线字体/CDN。`styles/astro.css` 与 `styles/astro-experience.css` 是后续主题层与体验页样式，与基础样式协同；`--font-display` 指向 Alimama ShuHeiTi，`--font-sans` 指向 OPPO Sans 4.0，紫蓝极光只在页首、蓝仅用于交互/运行态、绿仅用于在线、玫瑰红仅用于危险操作。
- **隐私与安全模型**：每次配对生成随机八位码（去易混淆字符），手机提交设备名/安装标识后得到随机 256-bit Bearer 令牌；电脑只存 SHA-256 摘要并原子写入（权限 0600）。撤销后旧令牌立即失效并断开该设备 SSE。插件不包含分析 SDK、云上报或在线字体；配对页 CSP `default-src 'none'`。启用公网时流量经 Cloudflare 或你的代理，其可见性适用相应条款；任务仍由电脑上的 DSH 与所选模型处理。
- **免责边界**：LAN 是可信专用网络内的 HTTP/SSE，本身不提供链路加密。公网入口使用边缘 TLS，但配对码先在电脑本机确认；命名隧道令牌只在子进程环境 `TUNNEL_TOKEN` 传递，不进参数/状态/日志。任何远程系统都不能替代你保护电脑与 DSH 本身。

## 目录

```text
Tessera/
├─ app/                         Tauri 2 移动端工程
│  ├─ src/
│  │  ├─ App.tsx                连接/引导/会话状态机、四 tab 外壳、主题与事件流接线
│  │  ├─ screens/               Onboarding · Home · Chat · Device · Settings · About · Pairing · AddDevice
│  │  ├─ components/            QrScanner · BottomNav · DeviceSwitcher · Brand · Icon · Markdown · ui（Spinner、Sheet、Toast、SmoothCapsule）
│  │  ├─ lib/                   api · follow · demo · theme · native · appMeta · utils
│  │  ├─ assets/fonts/          OPPO Sans 4.0、阿里妈妈数黑体、NOTICE/授权来源
│  │  └─ styles/                astro + astro-experience + scanner + base/surfaces/pairing/home/device/chat/markdown/responsive/fonts
│  ├─ src-tauri/                Rust 壳、Android 状态栏适配、插件注册、能力、图标、gen/android
│  ├─ package.json / vite.config.ts / tsconfig*.json
│  └─ dist/                     最近一次前端生产构建
├─ plugin/                      dsh-tessera-bridge 原生 DSH 插件
│  ├─ lib/                      index · server · normalize · remote · network · store · pairing-page
│  ├─ test/                     bridge.test.mjs · remote.test.mjs
│  ├─ bin/cloudflared.exe       Windows 官方 Cloudflare 隧道二进制
│  ├─ package.json / cordis.patch.yml / README.md
├─ docs/ANDROID-VERIFICATION.md Android 15 模拟器实测、修复与验证边界
├─ docs/screenshots/0.6.0/       扫码/相机视觉回归 + 0.6.0 Android 实拍
├─ docs/screenshots/0.5.0/       多桌面浏览器视觉稿 + 历史 Android 实拍
├─ docs/screenshots/0.4.1/       0.4.1 Android 模拟器实拍（历史）
├─ docs/screenshots/0.4.0/       之前桌面浏览器视觉稿（历史）
├─ releases/                    0.6.0 universal APK、历史 APK、0.3.0 Bridge tgz、SHA256SUMS
└─ README.md
```

`app/src-tauri/gen/android`、`vendor`、`dist` 与 `.artifacts` 为本地构建/诊断/中间产物；发布以 `releases/` 为准。`app/src-tauri/signing/` 含本地 side-load 自签名密钥，不应公开分发或提交到公共仓库。

## 开发与验证

### 前端与浏览器演示

```powershell
cd E:\Projects\Tessera\app
npm ci
npm run dev            # http://localhost:1420，纯浏览器自动进入演示模式
npm run build          # tsc -b + vite build
# 可选：VITE_DEMO=1 强制浏览器演示；Tauri 构建使用真实连接
npx tauri dev          # Windows 桌面 Tauri 壳
```

- 若本机默认 `%TEMP%` 对 esbuild 的临时目录清理报 `Access is denied`，先执行 `$env:TEMP='E:\Projects\.cache\temp\tessera-build'; $env:TMP=$env:TEMP` 再构建。
- 最新 0.6.0 `npm run build` 通过：TypeScript 0 错误，Vite 产出 `dist/`；jsQR 作为懒加载扫描 chunk，仅打开扫描器时下载执行，字体切片均已打包。
- **引导 / 设置 / 关于 / 主题演示回归**（Playwright + 本地 Chrome，390 × 844 DPR2）：`astro-experience-qa.cjs` 两套主题通过。验证四步可前进后退、配对能到就绪且不早卸载、就绪进入首页、已有连接回看四步不破坏连接、四 tab 可切换、设置页版本/连接信息正确；`console/page errors` 为空，字体计算样式分别命中 Alimama ShuHeiTi 与 OPPO Sans 4.0，无页面横向溢出。
- **真实 Bridge 回归**（临时 QA 设备 + 本机 8787/8788）：`final-real-qa.cjs` 通过。health/info 版本 `0.3.0`、overview 返回真实会话与工作区（交付时总 26、进行中 1；工作区含一个不可用文件夹、可用工作区有会话计数）；未知工作区 `POST /api/sessions` 返回 404 `WORKSPACE_NOT_FOUND`，不可用工作区返回 409 `WORKSPACE_MISSING` 且计数不变；真实移动视口打开注册表 Sheet、选择 Projects 后新会话输入器更新、空内容禁用发送、有草稿启用；打开真实旧会话「你好」读到两方回复且无 `NOT_FOUND` 错误条；设备、设置、关于与实际版本均正确。测试 QA 设备已撤销，仅保留用户自己的 `SM-G9980`；临时凭据文件已删除。
- **0.5.0 多桌面切换回归**（`.artifacts/switcher-qa.cjs`，390 × 844 深/浅两套）：底栏「设备」和 dock 胶囊都能打开切换面板；初始唯一活动 Nebula，切换到 Halcyon 后 toast、首页连接 ribbon、活动行、设备页主机名同步变化；添加设备页可进入/取消且保留原活动连接；三行均高79px，无横向溢出。`.artifacts/switcher-compact-qa.cjs` 另验 360×740、412×732 与 320×568：三档均无横向或纵向页面溢出，320 宽的紧凑列表行高为75px。
- **0.5.0 真实本地注册表与异常路径回归**（`.artifacts/switcher-storage-test.cjs`，非 demo、真实 localStorage、三条假桥接与各自路由）：旧单连接自动迁移为注册表并激活正确设备 → 切换只携带目标设备 token、其余记录与凭据不变 → 目标网络不可达时错误 toast 可见且原活动连接/记录/凭据原样保留 → 仅当活动设备返回 401 时移除该设备并自动回退到仍有效的电脑，同时提示 → **最后一个桌面被撤销且没有回退时回到新版 Onboarding，不出现旧版 PairingScreen；点“跳过引导”直接到新版内嵌配对表单** → 页面无异常，渲染 HTML 不含任何令牌。测试桥接为独立 QA fixture，不写入发布 APK 的 mock 数据。
- **0.5.0 最终 Android 实机回归**（Android 15 模拟器，x86_64，1080×1920@420dpi，最终签名 universal APK）：`adb install -r` 从 0.4.1 覆盖安装且不清除数据 → 已撤销的旧令牌收到 401 后呈现新版 Onboarding 与重新配对提示 → 跳过欢迎直接进入新版内嵌配对表单 → 连接真实 LAN Bridge 并成功重新配对 → 首页、底部四入口、真实会话列表正常 → 点底部「设备」或连接胶囊打开新版切换面板，只列当前这台真实桌面（1 台已保存）→「添加另一台电脑」进入新版配对页，返回后活动连接保持不变 →「管理当前桌面的连接与授权」进入真实设备页 → 打开真实旧会话读取历史 → 在首页输入并发送真实任务，DSH 回复 `TESSERA 0.5.0 OK` → 关于页显示手机端 v0.5.0 / 桌面端 v0.3.0 / 协议 0.3.0。最终 App 进程无未捕获错误、无 native panic；验收后已撤销该模拟器测试注册并关闭它，原受信任设备未动。截图与逐步记录见 [实测记录](docs/ANDROID-VERIFICATION.md)。
- **0.6.0 相机与扫码回归**（`.artifacts/scanner-qa.cjs`，真实 Chrome `getUserMedia` 文件假摄像头 + jsQR）：390×844 深/浅、411×731、360×740 均可识别有效邀请并回填 `K7M2Q9XA` 八位码与 Bridge 地址，四码后有分组留白、无中央占位点；非 Tessera QR 留在取景器并显示内联错误，不回填；手动关闭恢复输入；拒绝权限有明确重试/手动回退；各档无页面横向溢出、console/page errors 为空。紧凑布局还验证 320×568 与 411×731 完整重排。
- **0.6.0 最终 Android 包实测**（同型号 Android 15 x86_64 模拟器）：卸载旧 `studio.tessera.mobile` 后安装新包名 `com.codpex.tessera` → 系统桌面实际呈现 Tessera 紫粉胶囊图标 → 原生冷启动完整走「欢迎 → 使用前准备 → 连接电脑」（按钮在 411×731 等效短屏首屏完整可见）→ 实测系统相机权限弹窗；拒绝后出现原生 App 内「需要相机权限 / 重新尝试 / 改用手动输入」面板；用 `pm grant` 授权后重试，Camera2 实际打开并显示 1280×960 取景预览 → 最终签名包通过真实 LAN Bridge 配对（扫码入口在手，本轮原生解码边界见上）→ 首页与关于页显示 v0.6.0 / Bridge v0.3.0 / 协议0.3.0 → 连接胶囊打开「切换设备」，添加另一台电脑页也显示扫码入口 → 手机新建会话并真实收到 `TESSERA 0.6.0 OK` → 在 App「设置 → 断开并忘记这台电脑」完成撤销，Bridge 设备清单只剩用户原有设备。验证结束关闭测试虚拟机；没有留下测试令牌。构建/签名校验：`com.codpex.tessera`，versionName0.6.0/versionCode6000，arm64-v8a+x86_64，v2/v3通过。

### Bridge 单元测试

```powershell
cd E:\Projects\Tessera\plugin
npm ci
node --test test/*.test.mjs
```

本次 **18/18 通过**：一次性配对、大小写不敏感、撤销、限流、配对管理端口与公网入口隔离（`PAIRING_LOCAL_ONLY`、回环站点仍正常）、工具不挤出对话的配额、长工具型 turn 历史补页、直接附着新会话与缺失 `NOT_FOUND`、公网 HTTPS URL 规范化、Cloudflare/外部入口状态与生命周期、限流诊断、重试、公开/管理视图隔离等。`node --check lib/server.js`、`lib/remote.js` 亦通过。

实际 DSH 进程内重载后 `GET /tessera/api/health` 返回 `version: '0.3.0'`；用真实 Bridge 完成过配对、读旧会话、创建/发送/流式跟随/终态校验与工具分组显示。交付验收时 `remoteAccess` 已回到 `off`；同一 DSH 进程仍监听局域网。测试期间创建的临时 QA 设备已撤销，相关临时凭据文件删除。

### Android 构建（Windows 已验证路径）

前置：JDK 17；Android SDK Platform 37.0（compileSdk/targetSdk 37）、Build-Tools 36/37、NDK `27.0.12077973`；Rust Android `aarch64-linux-android` 与 `x86_64-linux-android`（后者用于模拟器实测）；设置 `ANDROID_HOME`、`NDK_HOME`/`ANDROID_NDK_HOME`、`JAVA_HOME`。本机工具链与 Gradle 缓存在 `E:\Projects\.cache`，不随项目发布。当前离线构建可设 `CARGO_NET_OFFLINE=true`。

```powershell
cd E:\Projects\Tessera\app
npx tauri android init     # 仅首次
npx tauri android build --apk --target aarch64 x86_64 --ci
```

- `--target aarch64 x86_64 --ci` 产出双 ABI universal release APK；实际产物先位于 `app/src-tauri/gen/android/app/build/outputs/apk/universal/release/`，随后用 Build-Tools `zipalign -p -f 4` 与 `apksigner`（v2/v3）生成 `releases/Tessera-0.6.0-android-universal.apk`。本次 Cargo 缓存构建、前端 `tsc -b && vite build`、Gradle release 与签名均通过。
- Windows 构建要点：① `TEMP/TMP/GRADLE_OPTS/JAVA_TOOL_OPTIONS` 的临时目录指向可写目录（如 `E:\Projects\.cache\tmp`），让 Gradle daemon 与该次构建共用环境；② `gen/android/build.gradle.kts` 与 `buildSrc/build.gradle.kts` 已配置优先阿里云 Maven 镜像并保留上游回退；③ `tauri.settings.gradle` 会被 CLI 重写，`settings.gradle` 在 apply 后将 `:tauri-android` 固定到项目内可写的 `app/src-tauri/vendor/tauri-android`，两个插件亦使用 vendor 副本，避免向只读 Cargo registry 写 `build/`；④ `AndroidManifest` 含 `INTERNET` 与 cleartext 用于可信 LAN HTTP；公网走 HTTPS。
- **签名**：side-load 包由项目内 RSA 3072 位自签名证书签名（`CN=Tessera`，SHA-256 `e3bac3ca3d88ac35d2a34573a7f1068e0794589d7db2b097f69714e47e989e42`），与 0.3.0 同一把密钥。0.6.0 因包名变更对 Android 是新的应用身份，不能直接覆盖旧包名。密钥/口令在 `app/src-tauri/signing/`，请离线备份，勿公开提交；上架前请改用正式发布签名并收紧 CSP。
- **0.6.0 发布包校验**（已执行 `zipalign -c -p 4`、`apksigner verify --verbose --print-certs`、`aapt dump badging`）：包名 `com.codpex.tessera`，versionName `0.6.0` / versionCode `6000`，minSdk 24、targetSdk 37，原生库 `arm64-v8a` 与 `x86_64`，manifest声明 `CAMERA`（`uses-feature android.hardware.camera required=false`），v2/v3 签名验证通过，证书 SHA-256 与 0.4.1/0.5.0 一致。最终包已安装至 Android 15 模拟器，见 [实测记录](docs/ANDROID-VERIFICATION.md)。签名密钥与 Bridge 用户令牌均不进入 APK。
- **无连接回退与 WebView 缓存硬化**：Android 壳在 `onWebViewCreate` 对随包本地界面设置 `LOAD_NO_CACHE` 并清理磁盘缓存，认证仍在 `localStorage` 中保留。覆盖安装时曾看到旧版配对画面；经解包和真机存储状态检查，最终打包的确实是 0.5.0 新前端，真正原因是已撤销的旧令牌返回 401 后被旧渲染分支送去 `PairingScreen`，并非缓存命中。最终版把所有未连接状态统一路由到新版 `Onboarding`，保留“最后一台失效 → 重新配对”的清晰流程；已在模拟器真实撤销令牌、冷启动、重配与新会话发送复测。
- **原生测试**：`cargo test --lib --release` 7/7 通过（TLS provider 回归、follow 单斜杠 LAN/嵌套 HTTPS 路径等）。若 Windows debug 构建的 `ring` 在 MSVC `cl.exe` 出现 `D8050 / c1.dll` 临时命令行调试记录错误，可使用 release profile 或重新打开干净终端构建。

## Bridge HTTP 接口速查

前缀可省略为根路径。`GET /tessera` 在 LAN/公网 listener 返回 `403 PAIRING_LOCAL_ONLY`；**配对页只在回环管理端口** `http://127.0.0.1:8788/tessera`。除健康检查与配对接口外均要求 `Authorization: Bearer <token>`。

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| GET | `/api/health` | `{ok, service, version, remote}`；无需鉴权，不含令牌/配对码 |
| GET | `/api/pair/status?code=` | 仅在回环管理页使用；不消费码，不对外公开 |
| POST | `/api/pair` | 提交八位码/设备名/安装标识换取 Bearer；一次性，受限流保护 |
| GET | `/api/info` | 主机与当前设备信息 |
| GET | `/api/overview` | 真实会话摘要、运行/总数与 `workspaces`（注册表、可用性、会话数） |
| GET | `/api/devices` | 已授权设备列表（不返回明文令牌） |
| DELETE | `/api/devices/:id` | 撤销设备并断开其 SSE |
| POST | `/api/sessions` | 新建会话；`workspaceId` 经真实注册表校验，也可传 cwd/agentPreset/title |
| GET | `/api/sessions/:id/follow` | SSE：snapshot、message、message.remove、tool.update、stream、title、running… |
| GET | `/api/sessions/:id` | 只读 transcript（不激活） |
| POST | `/api/sessions/:id/prompt` | 发送队列或 steer 消息（32,000 字符上限） |
| POST | `/api/sessions/:id/cancel` | 取消当前任务 |
| PATCH | `/api/sessions/:id` | 重命名为 1–90 字符 |
| POST | `/api/remote/restart` | 重启受管异常隧道并等待在线状态 |

## 后续方向

- 在实体 Android 设备上验收通知、后台切换、软键盘遮挡、深色系统字体缩放与小屏边缘场景；
- 在 macOS 初始化 iOS target，配置签名/描述文件；考虑系统推送通知、凭据迁移到 OS Keystore、可选 TLS pinning/中继；
- 文本之外的附件/截图输入、语音输入、历史导出、更多工具结果预览；
- 为 `hydrateSnapshot` 增加更完整的集成夹具，覆盖多页回补、分页超时降级与子代理/归档会话；为公网入口做真实手机蜂窝网络下的长时转发演练。

---

Tessera · 织光 —— 把桌面上的 DSH 智能体，稳稳握在掌心。
