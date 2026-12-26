# 发布 Tessera

## 自动发布（GitHub Actions）

工作流位于 `.github/workflows/android-release.yml`。推送与应用版本一致的标签，或手动运行 **Tessera Android release**：

```bash
git push origin main
git tag -a v0.10.0 -m "Tessera 0.10.0"
git push origin v0.10.0
```

工作流会：

1. 在干净的 Ubuntu runner 安装 Node.js 24、Java 17、Android SDK 37 / build-tools 37.0.0 / NDK 27.0.12077973、Rust stable 与两个 Android Rust target。
2. 运行 Bridge 测试与检查，并执行前端生产构建。
3. 用 Tauri 构建含 `arm64-v8a`、`x86_64` 的 universal APK。
4. 从 Secrets 读取 keystore，对齐、签名，校验 APK v2/v3、包名、版本、ABI。
5. 打包匹配的 Bridge 插件，生成 `SHA256SUMS.txt`，上传 Actions artifact。
6. 用 `docs/releases/<version>.md` 作为更新说明，创建或更新同名 GitHub Release，并上传 APK、Bridge tgz、校验表。

## 仓库 Secrets

在 GitHub 仓库 **Settings → Secrets and variables → Actions** 新增：

| Secret | 内容 |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | 发布用 PKCS#12 keystore 的 Base64（单行） |
| `ANDROID_KEYSTORE_PASSWORD` | keystore 密码 |
| `ANDROID_KEY_PASSWORD` | key 密码（缺省时工作流沿用 keystore 密码） |

密钥别名默认为 `tessera`，可在工作流 `SIGNING_ALIAS` 调整。不要提交 keystore、密码文件或 Base64；本地 `app/src-tauri/signing/` 已被 `.gitignore` 排除。若旧密钥曾进入其他仓库或聊天记录，应换用新 keystore 并更新 Secrets。

## 发布前检查

- 同步更新 `app/package.json`、`app/package-lock.json`、`app/src-tauri/Cargo.toml`、`app/src-tauri/Cargo.lock`（仅 Tessera 包）、`app/src-tauri/tauri.conf.json`、`app/src/lib/appMeta.ts`、`app/src-tauri/gen/android/app/tauri.properties` 的版本与 Android versionCode。
- 新增 `docs/releases/<version>.md`，说明用户可见变化与验证边界；标签必须是 `v<version>`。
- 确认 `.github/workflows/android-release.yml` 的 Android API、build-tools、NDK 与 `app/src-tauri/gen/android/app/build.gradle.kts` 匹配。
- 若升级依赖或 Tauri 模板，先在真实 runner 验证构建；不要直接复用过期 NDK。

## 本地等价签名

本地可以用 `zipalign`、`apksigner` 对 `app/src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release-unsigned.apk` 完成同样的 v2/v3 签名，并运行：

```powershell
apksigner verify --verbose releases/Tessera-0.10.0-android-universal.apk
Get-FileHash releases/Tessera-0.10.0-android-universal.apk -Algorithm SHA256
```

`releases/SHA256SUMS.txt` 列出当前本地发布产物。`releases/` 中二进制不进入 Git 历史，GitHub Release 资产由工作流构建上传。

也可运行仓库自带的 [发布校验脚本](../scripts/verify-release.ps1)，一次检查 SHA-256、APK v2/v3 签名、包名、版本与双 ABI：

```powershell
$env:JAVA_HOME = "C:\path\to\jdk-17"
.\scripts\verify-release.ps1 -Version 0.10.0 -BuildTools "C:\path\to\android-sdk\build-tools\37.0.0"
```

本机最终校验输出：`SHA256 OK 4ce0b3e68e1dcf7b1adf530cc9a8c9a7547cacae3a86f0d09c9cf42998a9b317`、`SIGNATURE OK APK Signature Scheme v2 + v3`、`METADATA OK com.codpex.tessera 0.10.0; arm64-v8a + x86_64`。GitHub 工作流另外使用 `actionlint v1.7.12` 校验通过（退出码 0）。
