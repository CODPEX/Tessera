# 发布 Tessera

## 自动发布（GitHub Actions）

工作流位于 `.github/workflows/android-release.yml`。推送与应用版本一致的标签，或手动运行 **Tessera Android release**：

```bash
git push origin main
git tag -a v0.11.0 -m "Tessera 0.11.0"
git push origin v0.11.0
```

手动触发时 `publish` 默认关闭，只验证并上传 Actions artifact；确认版本、Secrets 和目标无误后再勾选 `publish`。标签推送会直接进入完整发布流程。

工作流会：

1. 在干净的 Ubuntu runner 安装 Node.js 24、Java 17、Android SDK 37 / build-tools 37.0.0 / NDK 27.0.12077973、Rust stable 与两个 Android Rust target。
2. 运行 Bridge 测试与检查、前端生产构建，并执行 `scripts/publish-dshmarket.mjs --validate-only` 检查 npm 包内容与 dshmarket 模板。
3. 用 Tauri 构建含 `arm64-v8a`、`x86_64` 的 universal APK。
4. 对齐并校验包名、版本、ABI。`publish=true` 时强制从 Secrets 读取 keystore 并校验 APK v2/v3；`publish=false` 且尚未配置签名 Secrets 时，生成带 `unsigned` 标识的验证 APK。
5. 打包匹配的 Bridge 插件，生成 `SHA256SUMS.txt`，上传 Actions artifact。
6. 用 `docs/releases/<version>.md` 作为更新说明，创建或更新同名 GitHub Release，并上传 APK、Bridge tgz、校验表。
7. 把插件发布到 npm；若该插件版本已存在则跳过，避免重复发布。npm 包使用 GitHub OIDC provenance。
8. 调用 GitHub API 检查或更新 `awesome-dsh-plugin/awesome-dsh-plugin` 的 `data/plugins/codpex__Tessera.yml`。首次收录或模板变化时自动创建目录 PR；条目已一致时跳过。
9. dshmarket 从其官方 npm/GitHub 索引同步新版本；后续插件版本只需更新并发布 npm，不需要重复手工投稿。

本地一键构建也从仓库根目录提供两个等价入口：`build.cmd` 会使用 `pwsh`/`powershell` 的 `-ExecutionPolicy Bypass` 启动 `build.ps1`，默认把签名 APK、插件 tgz 与 `build-manifest.json` 写入 `releases/`，并完成前端构建、插件测试和 dshmarket 元数据校验。

## 仓库 Secrets

在 GitHub 仓库 **Settings → Secrets and variables → Actions** 新增：

| Secret | 内容 |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | 发布用 PKCS#12 keystore 的 Base64（单行） |
| `ANDROID_KEYSTORE_PASSWORD` | keystore 密码 |
| `ANDROID_KEY_PASSWORD` | key 密码（缺省时工作流沿用 keystore 密码） |
| `NPM_TOKEN` | npm granular/automation token，对 `dsh-tessera-bridge` 有读写权限；配合 `id-token: write` 发布 provenance |
| `DSH_MARKET_TOKEN` | GitHub PAT，用于向 `awesome-dsh-plugin/awesome-dsh-plugin` 提交或更新目录 PR，并为 Tessera 仓库补充 `dsh-plugin` topic；public repo 权限或对应 fine-grained Contents/Pull requests 权限 |

密钥别名默认为 `tessera`，可在工作流 `SIGNING_ALIAS` 调整。不要提交 keystore、密码、Base64 或 npm/PAT 令牌；本地 `app/src-tauri/signing/` 已被 `.gitignore` 排除。若旧凭据曾进入其他仓库或聊天记录，应立刻撤销并换新。

### dshmarket 发布说明

dshmarket 没有供第三方直接调用的“上传插件”写接口。它从 npm 包和 awesome-dsh-plugin 目录同步：npm 包必须保留 `dsh-plugin` keyword、正确的 `repository` 指向和 `dsh.bundle` 清单；目录条目首次进入后，后续版本由 npm 自动发现。因此工作流实际执行的是两条可审计路径：

1. `npm publish dsh-tessera-bridge@<plugin-version>`，这是新版本的安装源；
2. 对 `awesome-dsh-plugin` 的目录 YAML 做幂等校验，缺失或改动时从 fork 提交 PR。

首次发布前确认 npm 包名 `dsh-tessera-bridge` 可用，或在 `plugin/package.json` 改用自己拥有的包名并同步更新 README；首次上线后，`DSH_MARKET_TOKEN` 仍用于检查目录条目、维护元数据以及在需要时重新打开目录 PR。不要在工作流之外手工修改目录生成物。

## 发布前检查

- 同步更新 `app/package.json`、`app/package-lock.json`、`app/src-tauri/Cargo.toml`、`app/src-tauri/Cargo.lock`（仅 Tessera 包）、`app/src-tauri/tauri.conf.json`、`app/src/lib/appMeta.ts`、`app/src-tauri/gen/android/app/tauri.properties` 的版本与 Android versionCode。
- 新增 `docs/releases/<version>.md`，说明用户可见变化与验证边界；标签必须是 `v<version>`。
- 确认 `.github/workflows/android-release.yml` 的 Android API、build-tools、NDK 与 `app/src-tauri/gen/android/app/build.gradle.kts` 匹配。
- 若升级依赖或 Tauri 模板，先在真实 runner 验证构建；不要直接复用过期 NDK。

## 本地等价签名

本地可以用 `zipalign`、`apksigner` 对 `app/src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release-unsigned.apk` 完成同样的 v2/v3 签名，并运行：

```powershell
apksigner verify --verbose releases/Tessera-0.11.0-android-universal.apk
Get-FileHash releases/Tessera-0.11.0-android-universal.apk -Algorithm SHA256
```

`releases/SHA256SUMS.txt` 列出当前本地发布产物。`releases/` 中二进制不进入 Git 历史，GitHub Release 资产由工作流构建上传。

也可运行仓库自带的 [发布校验脚本](../scripts/verify-release.ps1)，一次检查 SHA-256、APK v2/v3 签名、包名、版本与双 ABI：

```powershell
$env:JAVA_HOME = "C:\path\to\jdk-17"
.\scripts\verify-release.ps1 -Version 0.11.0 -BuildTools "C:\path\to\android-sdk\build-tools\37.0.0"
```

本机最终校验输出：`SHA256 OK 5ddd10e4c28a6ced933aeb22f1cafe774c1e3d07646325c0b3c4ee4872aeceba`、`SIGNATURE OK APK Signature Scheme v2 + v3`、`METADATA OK com.codpex.tessera 0.11.0; arm64-v8a + x86_64`。GitHub 工作流另外使用 `actionlint v1.7.12` 校验通过（退出码 0）。
