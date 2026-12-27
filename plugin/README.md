# dsh-tessera-bridge

**Tessera · 织光** 的电脑端 DSH 原生插件。它在 DSH 进程内运行一个小型桥接服务，让 Android 手机上的 Tessera 连接并继续你的 DeepSeek Harness 会话。默认走局域网；离开 Wi‑Fi 时可启用 Cloudflare 快速隧道、命名隧道或自有 HTTPS 入口。插件只调用 DSH 的公开工作区注册表与会话能力，不修改 Web GUI、不把 DSH 桌面本身暴露到公网。

当前版本 **0.4.0**；协议 0.4.0。桌面端直接嵌入 DSH 的原生设置区与侧栏入口，并支持通过 UI 管理配对、设备和公网隧道；手机端「设备」页也能读取并保存同一份远程入口配置。

## 安装与配对

把本目录或发布包 `dsh-tessera-bridge-0.4.0.tgz` 安装到 DSH 插件管理并启用。客户端模块会注册两项原生入口：**设置 → Tessera 手机桥接**，以及**左侧栏底部的手机图标**；两者打开同一个面板，不需要离开 DSH 去浏览器找配对页。默认配置：

发布后也可以直接从 npm 安装：`dsh plugin --profile <profile> add dsh-tessera-bridge`。dshmarket 通过 npm 的 `dsh-plugin` keyword 与 `repository` 元数据发现新版本，首次目录条目位于 `data/plugins/codpex__Tessera.yml`。

```yaml
- insert:
    - id: tessera-bridge
      name: dsh-tessera-bridge
      config:
        listenPort: 8787
```

Windows 请在专用网络允许 DSH/Node 的 TCP 入站。插件就绪后日志会打印桥与配对管理页地址。

- **手机连接地址**：`http://<电脑局域网IP>:8787/tessera`，或已启用 HTTPS 的 `https://<域名>/tessera`。
- **八位配对码与邀请只在电脑本机看**：优先从 DSH 侧栏或设置里的「Tessera 手机桥接」打开；也可用电脑浏览器访问仅绑定回环的 [http://127.0.0.1:8788/tessera](http://127.0.0.1:8788/tessera)（`pairingPort` 可配置）。面板展示二维码、局域网/公网邀请、配对码有效期和已授权设备，并支持一键刷新配对码与单设备撤销。
- 在 Tessera 首次引导的「连接电脑」页直接扫码，或展开手动表单填入地址与八位码（也可智能粘贴整段邀请）。有效二维码识别后原地自动连接；手机取得独立的设备 Bearer 后无需再带码。

**防泄露设计**：LAN/公网 listener 上的 `GET /tessera`、`/pair` 与 `/api/pair/status` 一律返回 `403 PAIRING_LOCAL_ONLY`，不会输出配对码、邀请、二维码或检查结果。管理页只监听回环；若需从另一台电脑临时查看，请使用自己的 SSH 本地端口转发，不要把管理端口直接暴露到 LAN/公网。`POST /api/pair` 仍可在手机连接地址上提交本机显示的码完成配对。

配对码 8 位、去除易混淆字符、5 分钟有效、成功使用一次即失效；持续输错触发递增等待/临时锁定。最多 8 台授权设备；撤销后旧令牌立即失效并断开该设备的 SSE。

## 外网访问（可选）

在 DSH 的「Tessera 手机桥接 → 公网与隧道」或手机「设备 → 设置内网穿透」中选择「仅局域网 / 快速隧道 / 命名隧道 / 自有 HTTPS」并保存即可。配置会写入私有状态文件 `bridge.json`（权限 0600）；隧道令牌是只写字段，不会回传到前端、状态接口或日志。运行中的 Bridge 会直接切换模式并重启受管隧道，无需重启 DSH。以下 YAML 与环境变量仍可用于首次部署或无头环境。

**DSH 与插件必须持续运行，电脑需开机联网。** 在插件 `config.remoteAccess` 中选一种模式：

### Cloudflare 快速隧道（免账号，临时）

```yaml
config:
  listenPort: 8787
  remoteAccess:
    mode: cloudflare-quick
```

Bridge 会启动随包附带的 Windows 官方 `cloudflared.exe`，取得 `https://<随机名>.trycloudflare.com/tessera` 并显示状态。无需账号，地址随进程变化；变化后需要重新配对或先切回局域网让手机读取新入口。其它平台可安装 `cloudflared` 到 PATH，或用 `cloudflaredPath` / `TESSERA_CLOUDFLARED_PATH` 指定。开发过程中实际取得过临时地址；当前 Cloudflare 出口可能限流（HTTP 429），因此临时隧道仅适合试用，长期仍建议命名隧道或自有 HTTPS。

### Cloudflare 命名隧道（固定域名）

```yaml
config:
  listenPort: 8787
  remoteAccess:
    mode: cloudflare-token
    publicUrl: https://tessera.example.com/tessera
```

可通过 UI 或环境变量 `TESSERA_CLOUDFLARE_TOKEN` 提供令牌（不写入 YAML、URL、状态、日志或命令行）；Cloudflare 侧服务目标指向 `http://127.0.0.1:8787`。`publicUrl` 为隧道指向本桥的 HTTPS 地址，通常路径 `/tessera`。没有 Cloudflare 凭据时仅由单元夹具覆盖，未做真实账号下的命名隧道演练。

### 自有 HTTPS（反向代理 / FRP / 花生壳）

```yaml
config:
  listenPort: 8787
  remoteAccess:
    mode: external
    publicUrl: https://dsh.example.com/tessera
```

反向代理将 `/tessera` 与 `/api/*` 转到 `http://127.0.0.1:8787` 并终止 TLS。`publicUrl` 必须是 `https://`，不能带账号、查询或锚点；`external` 只声明入口，不托管代理。若代理额外做路径前缀映射，请保持 `/tessera` 前缀。

可用环境变量：`TESSERA_REMOTE_MODE`、`TESSERA_PUBLIC_URL`、`TESSERA_CLOUDFLARE_TOKEN` / `TESSERA_TUNNEL_TOKEN`、`TESSERA_CLOUDFLARED_PATH`；`startTimeoutMs` 默认 45000，`maxRestarts` 默认 3，`protocol` 可设 `auto`/`http2`/`quic`。受管子进程默认 `http2`，只将流量转到本机回环 Bridge。`POST /api/remote/restart` 可在异常时请求重启。

## 行为与数据

- **监听**：LAN/公网桥默认 `0.0.0.0:8787`（`listenHost` 可改）；配对管理页仅回环 `127.0.0.1:8788`。状态目录依次为 `$DSH_TESSERA_HOME`、`$DSH_HOME/tessera`、`~/.dsh/tessera`；只存设备信息和令牌 SHA-256 摘要，不存设备明文令牌。
- **鉴权**：除 `GET /api/health` 与 `POST /api/pair` 外，`/api/*` 全部要求 `Authorization: Bearer <token>`。健康响应只给版本与公网状态，不含令牌/配对码。配对流控按来源地址限速，状态原子写入。
- **真实工作区**：`GET /api/overview` 除会话摘要外返回 `workspaces`：`id`、`title`、`path`、`available`、`sessionCount`。新会话 `POST /api/sessions` 的 `workspaceId` 会在此注册表校验；不存在 → `404 WORKSPACE_NOT_FOUND`，目录不存在/已不可用 → `409 WORKSPACE_MISSING`，不会误创建会话。省略 `workspaceId` 时交给 DSH 默认策略。
- **会话**：通过 `ctx.sessionController` 的 follow / page / list / search / create / fork / prompt / cancel / rename，不写 DSH 数据库。`GET /api/sessions/search` 透传 DSH 正文搜索；`POST /api/sessions/:id/fork` 可按事件位置创建独立分支；`GET /api/sessions/:id` 只读 transcript；`POST .../prompt` 支持队列或 steer；`PATCH` 重命名 1–90 字符；取消当前 turn。
- **长任务可读性**：插件把文本与工具分额度保存（240 / 40），开场快照后用 `beforeSeq` 向前补真实对话（4.5 秒预算、最多 12 页，失败降级为已有快照），避免工具步把文本挤出。过滤 `message.remove`，补起标题、模型、工作区、角色；已移除/归档会话返回结构化 `NOT_FOUND`。单条用户输入上限 32,000 字符。
- **远程入口状态**：`remote.state` 为 `off` / `starting` / `online` / `error`，含错误码与可读诊断。手机只在 HTTPS 隧道/代理在线时展示激活按钮；切换后保存入口并让所有请求走新地址。
- **失效处理**：设备撤销会立刻终止它的 SSE；插件卸载/停用时关闭 listener 并释放受管隧道子进程；旧令牌访问返回 401。

## 安全与范围

- 局域网桥是 HTTP/SSE 明文，只适用于可信 Wi‑Fi。**不要把 8787 或 8788 直接端口映射到公网**。公网应使用 Cloudflare 隧道或合规 HTTPS 反代终止 TLS；Cloudflare 命名隧道令牌仅经子进程环境传递。自建代理还应配置强访问策略与限流。
- 配对码仅在电脑回环管理页可见；隧道/公网无法直接拉取配对码。不过 `POST /api/pair` 必须在手机可访问的 Base 上工作，仍须使用不可预测域名、一次性码、限流并撤销闲置设备。
- 手机端令牌保存在 App WebView 本地存储，未迁移到 OS Keystore/Stronghold；不是端到端加密。公网链路经过 Cloudflare 或你的代理，流量可见性适用其条款。会话任务仍由电脑上的 DSH 与模型提供商处理。
- 插件无分析 SDK、无云上报、无在线字体。配对页 CSP `default-src 'none'`，不请求外部资源。随包 `cloudflared.exe` 是官方独立二进制，仅在启用受管 Cloudflare 模式时启动。当前插件包大小约 19.3 MB（压缩后），含 Windows 可执行文件。
- 范围：文本远程控制；不含文件上传、语音、系统推送或独立公网中继。

## 开发与测试

```powershell
cd E:\Projects\Tessera\plugin
npm ci
node --test test/*.test.mjs
node --check lib/server.js
node --check lib/remote.js
```

当前 **28/28** 通过：配对与撤销/大小写/限流、远端拒绝泄露配对页与回环仍可用的隔离行为、文本工具配额、长工具型 turn 历史补页、直接附着新建会话与缺失 `NOT_FOUND`、搜索与分支代理、管理快照二维码与令牌脱敏、隧道配置持久化与运行中切换、远程 URL 规范化/外部与 Cloudflare 模式/启动失败状态/429 诊断/重试/公开与管理视图隔离、DSH 客户端两处原生 slot 注册，以及 dshmarket 元数据与目录模板校验。

发布插件包：`npm pack --pack-destination ..\releases`。请保留 `bin/` 的 Windows 隧道二进制，其它平台按上文提供 `cloudflared`。

## 主要文件

- `lib/index.js` — DSH 插件入口、同源受保护管理路由、监听、配对管理端口与远程访问生命周期
- `lib/client.js` — DSH 原生客户端模块；注册设置区与侧栏入口，渲染配对、设备和隧道面板
- `lib/server.js` — 鉴权、配对/会话/工作区 API、SSE、历史补页、远程状态与重试
- `lib/normalize.js` — DSH 事件 → transcript / 增量操作、快照与直接跟随规范化
- `lib/remote.js` — Cloudflare 快速/命名隧道、外部 HTTPS 管理
- `lib/store.js` — 持久信任状态、限流与令牌摘要
- `lib/pairing-page.js` — 自包含回环配对页（二维码、邀请、设备列表）
- `lib/network.js` — 局域网地址发现
- `test/bridge.test.mjs` · `test/remote.test.mjs` — node:test

`GPL-3.0-only`。完整条款见随包 [LICENSE](LICENSE)。
