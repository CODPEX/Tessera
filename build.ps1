[CmdletBinding()]
param(
    [ValidateSet('all', 'app', 'plugin', 'android')]
    [string]$Target = 'all',

    [ValidateSet('universal', 'arm64', 'x86_64')]
    [string]$Abi = 'universal',

    [string]$OutputDirectory = 'releases',

    [switch]$RefreshDependencies,
    [switch]$Clean,
    [switch]$SkipTests,
    [switch]$Unsigned
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$Root = $PSScriptRoot
$AppDirectory = Join-Path $Root 'app'
$PluginDirectory = Join-Path $Root 'plugin'
$TemporaryRoot = Join-Path $Root '.artifacts\tmp'
if ([IO.Path]::IsPathRooted($OutputDirectory)) {
    $OutputPath = [IO.Path]::GetFullPath($OutputDirectory)
} else {
    $OutputPath = [IO.Path]::GetFullPath((Join-Path $Root $OutputDirectory))
}

function Write-Step {
    param([string]$Message)
    Write-Host "`n==> $Message" -ForegroundColor Cyan
}

function Resolve-CandidateDirectory {
    param([string[]]$Candidates)
    foreach ($candidate in @($Candidates)) {
        if ([string]::IsNullOrWhiteSpace($candidate)) { continue }
        if (Test-Path -LiteralPath $candidate -PathType Container) {
            return (Resolve-Path -LiteralPath $candidate).Path
        }
    }
    return $null
}

function Get-CommandPath {
    param([string]$Name, [string]$FallbackName)
    $command = Get-Command $Name -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }
    if ($FallbackName) {
        $command = Get-Command $FallbackName -ErrorAction SilentlyContinue
        if ($command) { return $command.Source }
    }
    throw "找不到命令：$Name"
}

function Invoke-Native {
    param(
        [Parameter(Mandatory = $true)][string]$FilePath,
        [string[]]$Arguments = @(),
        [Parameter(Mandatory = $true)][string]$Description
    )
    Write-Host "  $Description" -ForegroundColor DarkGray
    & $FilePath @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Description 失败，退出码：$LASTEXITCODE"
    }
}

function Remove-WorkspacePath {
    param([Parameter(Mandatory = $true)][string]$Path)
    $full = [IO.Path]::GetFullPath($Path)
    $rootPrefix = [IO.Path]::GetFullPath($Root).TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar
    if (-not $full.StartsWith($rootPrefix, [StringComparison]::OrdinalIgnoreCase)) {
        throw "拒绝清理工作区外路径：$full"
    }
    if (Test-Path -LiteralPath $full) {
        Remove-Item -LiteralPath $full -Recurse -Force
    }
}

function Ensure-NpmDependencies {
    param(
        [Parameter(Mandatory = $true)][string]$Directory,
        [Parameter(Mandatory = $true)][string]$Label,
        [Parameter(Mandatory = $true)][string]$Npm
    )
    $modules = Join-Path $Directory 'node_modules'
    if ($RefreshDependencies -or -not (Test-Path -LiteralPath $modules -PathType Container)) {
        Write-Step "安装 $Label 依赖（npm ci）"
        Push-Location $Directory
        try {
            Invoke-Native -FilePath $Npm -Arguments @('ci') -Description "npm ci · $Label"
        } finally {
            Pop-Location
        }
    }
}

function Add-BuiltArtifact {
    param(
        [Parameter(Mandatory = $true)][string]$Type,
        [Parameter(Mandatory = $true)][string]$Path,
        [Parameter(Mandatory = $true)][string]$Sha256,
        [string]$Signature = ''
    )
    $item = [ordered]@{
        type = $Type
        file = [IO.Path]::GetFileName($Path)
        bytes = (Get-Item -LiteralPath $Path).Length
        sha256 = $Sha256
    }
    if ($Signature) { $item.signature = $Signature }
    $script:Artifacts += $item
}

$node = Get-CommandPath -Name 'node.exe' -FallbackName 'node'
$npm = if ($env:OS -eq 'Windows_NT') { Get-CommandPath -Name 'npm.cmd' -FallbackName 'npm' } else { Get-CommandPath -Name 'npm' }
$npx = if ($env:OS -eq 'Windows_NT') { Get-CommandPath -Name 'npx.cmd' -FallbackName 'npx' } else { Get-CommandPath -Name 'npx' }

$script:Artifacts = @()
$savedEnvironment = @{}
$managedEnvironment = @(
    'ANDROID_HOME', 'ANDROID_SDK_ROOT', 'NDK_HOME', 'ANDROID_NDK_HOME',
    'JAVA_HOME', 'GRADLE_USER_HOME', 'TEMP', 'TMP', 'GRADLE_OPTS', 'JAVA_TOOL_OPTIONS'
)
foreach ($name in $managedEnvironment) {
    $savedEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}

try {
    Write-Host "Tessera 一键构建" -ForegroundColor Green
    Write-Host "Root:   $Root"
    Write-Host "Target: $Target · ABI: $Abi"
    Write-Host "Output: $OutputPath"

    if ($Clean) {
        Write-Step '清理可安全删除的构建缓存'
        Remove-WorkspacePath (Join-Path $AppDirectory 'dist')
        Remove-WorkspacePath (Join-Path $AppDirectory 'node_modules\.vite')
        Remove-WorkspacePath $TemporaryRoot
    }

    New-Item -ItemType Directory -Force -Path $TemporaryRoot | Out-Null
    New-Item -ItemType Directory -Force -Path $OutputPath | Out-Null

    $env:TEMP = $TemporaryRoot
    $env:TMP = $TemporaryRoot

    if ($Target -in @('all', 'app', 'android')) {
        Ensure-NpmDependencies -Directory $AppDirectory -Label '手机端' -Npm $npm

        Write-Step '构建手机端前端（tsc + Vite）'
        Push-Location $AppDirectory
        try {
            Invoke-Native -FilePath $npm -Arguments @('run', 'build') -Description 'npm run build · app'
        } finally {
            Pop-Location
        }
    }

    if ($Target -in @('all', 'plugin')) {
        Ensure-NpmDependencies -Directory $PluginDirectory -Label 'DSH 插件' -Npm $npm

        Write-Step '检查并测试 DSH 插件'
        Push-Location $PluginDirectory
        try {
            foreach ($source in @('lib/server.js', 'lib/remote.js', 'lib/index.js', 'lib/client.js')) {
                Invoke-Native -FilePath $node -Arguments @('--check', $source) -Description "node --check · $source"
            }

            if (-not $SkipTests) {
                $testFiles = Get-ChildItem -LiteralPath (Join-Path $PluginDirectory 'test') -Filter '*.test.mjs' -File | Sort-Object Name
                if (-not $testFiles) { throw '插件测试目录中没有 *.test.mjs 文件。' }
                foreach ($testFile in $testFiles) {
                    Invoke-Native -FilePath $node -Arguments @($testFile.FullName) -Description "node $($testFile.Name)"
                }
            }

            Write-Step '打包 DSH 插件'
            $pluginPackage = Get-Content -LiteralPath (Join-Path $PluginDirectory 'package.json') -Raw | ConvertFrom-Json
            Invoke-Native -FilePath $npm -Arguments @('pack', '--pack-destination', $OutputPath) -Description 'npm pack · dsh-tessera-bridge'
            $pluginArchive = Join-Path $OutputPath "dsh-tessera-bridge-$($pluginPackage.version).tgz"
            if (-not (Test-Path -LiteralPath $pluginArchive -PathType Leaf)) {
                throw "未找到插件包：$pluginArchive"
            }
            $pluginHash = (Get-FileHash -LiteralPath $pluginArchive -Algorithm SHA256).Hash.ToLowerInvariant()
            Add-BuiltArtifact -Type 'dsh-plugin' -Path $pluginArchive -Sha256 $pluginHash

            Write-Step '校验 dshmarket 发布元数据'
            $marketScript = Join-Path $Root 'scripts\publish-dshmarket.mjs'
            Invoke-Native -FilePath $node -Arguments @($marketScript, '--validate-only', '--package-dir', $PluginDirectory) -Description 'dshmarket metadata + npm pack dry-run'
        } finally {
            Pop-Location
        }
    }

    if ($Target -in @('all', 'android')) {
        Write-Step '准备 Android 构建环境'
        $androidHome = Resolve-CandidateDirectory -Candidates @(
            $env:ANDROID_HOME,
            $env:ANDROID_SDK_ROOT,
            'E:\Projects\.cache\android-sdk',
            $(if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA 'Android\Sdk' } else { $null })
        )
        if (-not $androidHome) { throw '找不到 Android SDK。请设置 ANDROID_HOME。' }

        $javaHome = Resolve-CandidateDirectory -Candidates @(
            $env:JAVA_HOME,
            'E:\Projects\.cache\android-tools\jdk\jdk-17.0.21.1+2'
        )
        if (-not $javaHome) { throw '找不到 JDK 17。请设置 JAVA_HOME。' }

        $ndkHome = Resolve-CandidateDirectory -Candidates @(
            $env:NDK_HOME,
            $env:ANDROID_NDK_HOME,
            (Join-Path $androidHome 'ndk\27.0.12077973')
        )
        if (-not $ndkHome) {
            $ndkRoot = Join-Path $androidHome 'ndk'
            if (Test-Path -LiteralPath $ndkRoot) {
                $latestNdk = Get-ChildItem -LiteralPath $ndkRoot -Directory | Sort-Object Name -Descending | Select-Object -First 1
                if ($latestNdk) { $ndkHome = $latestNdk.FullName }
            }
        }
        if (-not $ndkHome) { throw '找不到 Android NDK。请设置 NDK_HOME。' }

        $buildTools = $null
        $buildToolsRoot = Join-Path $androidHome 'build-tools'
        if (Test-Path -LiteralPath $buildToolsRoot) {
            $buildTools = Get-ChildItem -LiteralPath $buildToolsRoot -Directory |
                Where-Object {
                    (Test-Path -LiteralPath (Join-Path $_.FullName 'zipalign.exe')) -and
                    (Test-Path -LiteralPath (Join-Path $_.FullName 'apksigner.bat'))
                } |
                Sort-Object Name -Descending |
                Select-Object -First 1
            if ($buildTools) { $buildTools = $buildTools.FullName }
        }
        if (-not $buildTools) { throw '找不到包含 zipalign 与 apksigner 的 Android Build-Tools。' }

        $gradleHome = Resolve-CandidateDirectory -Candidates @(
            $env:GRADLE_USER_HOME,
            'E:\Projects\.cache\gradle-home'
        )

        $configuredNdk = $env:NDK_HOME
        if ($configuredNdk -and -not (Test-Path -LiteralPath $configuredNdk -PathType Container)) {
            Write-Warning "忽略失效的 NDK_HOME：$configuredNdk"
        }
        Write-Host "  Android SDK: $androidHome"
        Write-Host "  Android NDK: $ndkHome"

        $env:ANDROID_HOME = $androidHome
        $env:ANDROID_SDK_ROOT = $androidHome
        $env:NDK_HOME = $ndkHome
        $env:ANDROID_NDK_HOME = $ndkHome
        $env:JAVA_HOME = $javaHome
        if ($gradleHome) { $env:GRADLE_USER_HOME = $gradleHome }
        $env:GRADLE_OPTS = "-Djava.io.tmpdir=$TemporaryRoot"
        $env:JAVA_TOOL_OPTIONS = "-Djava.io.tmpdir=$TemporaryRoot"

        $androidTargets = switch ($Abi) {
            'universal' { @('aarch64', 'x86_64') }
            'arm64' { @('aarch64') }
            'x86_64' { @('x86_64') }
        }
        $tauriArguments = @('tauri', 'android', 'build', '--apk', '--target') + $androidTargets + @('--ci')

        Write-Step "构建 Android APK（$Abi）"
        Push-Location $AppDirectory
        try {
            Invoke-Native -FilePath $npx -Arguments $tauriArguments -Description "tauri android build · $Abi"
        } finally {
            Pop-Location
        }

        $unsignedApk = Join-Path $AppDirectory 'src-tauri\gen\android\app\build\outputs\apk\universal\release\app-universal-release-unsigned.apk'
        if (-not (Test-Path -LiteralPath $unsignedApk -PathType Leaf)) {
            throw "未找到 Android 构建产物：$unsignedApk"
        }

        $appPackage = Get-Content -LiteralPath (Join-Path $AppDirectory 'package.json') -Raw | ConvertFrom-Json
        $abiLabel = if ($Abi -eq 'arm64') { 'arm64' } else { $Abi }
        $finalApk = Join-Path $OutputPath "Tessera-$($appPackage.version)-android-$abiLabel.apk"
        $signingDirectory = Join-Path $AppDirectory 'src-tauri\signing'
        $keystore = Join-Path $signingDirectory 'tessera-release.p12'
        $propertiesFile = Join-Path $signingDirectory 'keystore.properties'
        $shouldSign = (-not $Unsigned) -and (Test-Path -LiteralPath $keystore) -and (Test-Path -LiteralPath $propertiesFile)

        if ($shouldSign) {
            Write-Step '对齐并签名 Android APK'
            $properties = @{}
            Get-Content -LiteralPath $propertiesFile | ForEach-Object {
                $pair = $_ -split '=', 2
                if ($pair.Length -eq 2) { $properties[$pair[0].Trim()] = $pair[1].Trim() }
            }
            foreach ($required in @('keyAlias', 'storePassword', 'keyPassword')) {
                if (-not $properties.ContainsKey($required) -or [string]::IsNullOrWhiteSpace($properties[$required])) {
                    throw "签名配置缺少字段：$required"
                }
            }

            $alignedApk = Join-Path $OutputPath ".$($appPackage.version)-$abiLabel-aligned.apk"
            & (Join-Path $buildTools 'zipalign.exe') '-p' '-f' '4' $unsignedApk $alignedApk
            if ($LASTEXITCODE -ne 0) { throw "zipalign 失败，退出码：$LASTEXITCODE" }

            & (Join-Path $buildTools 'apksigner.bat') 'sign' `
                '--ks' $keystore `
                '--ks-key-alias' $properties['keyAlias'] `
                '--ks-pass' ('pass:' + $properties['storePassword']) `
                '--key-pass' ('pass:' + $properties['keyPassword']) `
                '--out' $finalApk `
                $alignedApk
            if ($LASTEXITCODE -ne 0) { throw "apksigner 签名失败，退出码：$LASTEXITCODE" }
            Remove-Item -LiteralPath $alignedApk -Force

            & (Join-Path $buildTools 'apksigner.bat') 'verify' '--verbose' $finalApk
            if ($LASTEXITCODE -ne 0) { throw "APK 签名校验失败，退出码：$LASTEXITCODE" }
            $apkSignature = 'v2+v3'
        } else {
            Copy-Item -LiteralPath $unsignedApk -Destination $finalApk -Force
            $apkSignature = 'unsigned'
            Write-Warning '未找到签名文件或指定了 -Unsigned；输出包尚未签名，不能直接安装。'
        }

        $apkHash = (Get-FileHash -LiteralPath $finalApk -Algorithm SHA256).Hash.ToLowerInvariant()
        Add-BuiltArtifact -Type 'android-apk' -Path $finalApk -Sha256 $apkHash -Signature $apkSignature
    }

    if ($script:Artifacts.Count -gt 0) {
        $manifest = [ordered]@{
            builtAt = (Get-Date).ToString('o')
            target = $Target
            abi = $Abi
            artifacts = $script:Artifacts
        }
        $manifestPath = Join-Path $OutputPath 'build-manifest.json'
        $json = $manifest | ConvertTo-Json -Depth 6
        [IO.File]::WriteAllText($manifestPath, $json + [Environment]::NewLine, [Text.UTF8Encoding]::new($false))

        Write-Step '构建完成'
        foreach ($artifact in $script:Artifacts) {
            Write-Host "  $($artifact.file)  $($artifact.sha256)" -ForegroundColor Green
        }
        Write-Host "  清单：$manifestPath"
    } else {
        Write-Step '构建完成'
    }
} finally {
    foreach ($name in $managedEnvironment) {
        [Environment]::SetEnvironmentVariable($name, $savedEnvironment[$name], 'Process')
    }
}
