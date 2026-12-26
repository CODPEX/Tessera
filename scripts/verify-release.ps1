param(
  [string]$Version = "0.10.0",
  [string]$ReleaseDir = (Join-Path $PSScriptRoot "..\releases"),
  [string]$BuildTools = $env:TESSERA_BUILD_TOOLS
)

$ErrorActionPreference = "Stop"
$apkName = "Tessera-$Version-android-universal.apk"
$apk = Join-Path $ReleaseDir $apkName
$sums = Join-Path $ReleaseDir "SHA256SUMS.txt"
if (-not (Test-Path $apk)) { throw "Missing release APK: $apk" }
if (-not (Test-Path $sums)) { throw "Missing checksum list: $sums" }

$actual = (Get-FileHash $apk -Algorithm SHA256).Hash.ToLowerInvariant()
$entry = Get-Content $sums | Where-Object { $_ -match [regex]::Escape("  $apkName") } | Select-Object -First 1
if (-not $entry) { throw "No checksum entry for $apkName" }
$expected = ($entry -split "\s+")[0].ToLowerInvariant()
if ($actual -ne $expected) { throw "SHA-256 mismatch for $apkName" }
Write-Output "SHA256 OK  $actual"

if (-not $BuildTools) {
  foreach ($root in @($env:ANDROID_HOME, $env:ANDROID_SDK_ROOT)) {
    if ($root) {
      $candidate = Join-Path $root "build-tools\37.0.0"
      if (Test-Path $candidate) { $BuildTools = $candidate; break }
    }
  }
}
if (-not $BuildTools) { throw "Pass -BuildTools or set TESSERA_BUILD_TOOLS to Android build-tools 37.0.0" }

$apksigner = Join-Path $BuildTools "apksigner.bat"
$aapt = Join-Path $BuildTools "aapt.exe"
if (-not (Test-Path $apksigner)) { throw "apksigner.bat not found in $BuildTools" }
if (-not (Test-Path $aapt)) { throw "aapt.exe not found in $BuildTools" }

$verify = & $apksigner verify --verbose $apk | Out-String
if ($LASTEXITCODE -ne 0) { throw "APK signature verification failed" }
if ($verify -notmatch "Verified using v2 scheme .* true" -or $verify -notmatch "Verified using v3 scheme .* true") {
  throw "APK is not verified with both v2 and v3"
}
Write-Output "SIGNATURE OK  APK Signature Scheme v2 + v3"

$badging = & $aapt dump badging $apk | Out-String
if ($badging -notmatch "package: name='com\.codpex\.tessera'") { throw "Unexpected application id" }
if ($badging -notmatch "versionName='$([regex]::Escape($Version))'") { throw "Unexpected versionName" }
if ($badging -notmatch "native-code: 'arm64-v8a' 'x86_64'") { throw "APK must include arm64-v8a and x86_64" }
Write-Output "METADATA OK   com.codpex.tessera $Version; arm64-v8a + x86_64"
