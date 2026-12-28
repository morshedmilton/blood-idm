# Build Blood IDM v0.3.0 self-contained installer.
# Outputs: build\BloodIDM-Setup-0.3.0-inner.exe (Inno), dist\BloodIDM-Setup-0.3.0.exe (wrapper + inner).
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-build-v03.ps1 [-RebuildShell]
param([switch]$RebuildShell)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$wvVersion = '159.0.4402.78'
$wvCab = "build\wv2-cache\Microsoft.WebView2.FixedVersionRuntime.$wvVersion.x64.cab"
$wvExtract = "build\wv2-runtime-$wvVersion"
$wvStage = 'build\wv2-v03'
$iscc = Join-Path $env:LOCALAPPDATA 'Programs\Inno Setup 6\ISCC.exe'
$clang = Join-Path $env:ProgramFiles 'LLVM\bin\clang-cl.exe'
$lld = Join-Path $env:ProgramFiles 'LLVM\bin\lld-link.exe'

if ($RebuildShell) {
  & cmd /c scripts\shell-build.cmd
  if ($LASTEXITCODE -ne 0) { throw "shell build failed: $LASTEXITCODE" }
}
foreach ($f in @('build\BloodIDM.exe','build\BloodIDM-Shell.exe','build\blood-nmh.exe','assets\logo\bloodidm.ico')) {
  if (-not (Test-Path $f)) { throw "missing input $f" }
}

# 1. WebView2 Fixed Version runtime (x64), trimmed to English locales.
if (-not (Test-Path $wvExtract)) {
  if (-not (Test-Path $wvCab)) {
    New-Item -ItemType Directory -Force -Path (Split-Path $wvCab) | Out-Null
    $api = Invoke-RestMethod -Uri 'https://developer.microsoft.com/microsoft-edge/api/webview2' -TimeoutSec 60
    $ver = $api | Where-Object { $_.version -eq $wvVersion } | Select-Object -First 1
    if (-not $ver) { throw "WebView2 $wvVersion not offered by Microsoft API" }
    $url = ($ver.builds | Where-Object { $_.architecture -eq 'x64' }).url
    Write-Host "Downloading $url"
    Start-BitsTransfer -Source $url -Destination $wvCab
  }
  New-Item -ItemType Directory -Force -Path $wvExtract | Out-Null
  & "$env:SystemRoot\System32\expand.exe" $wvCab -F:* $wvExtract | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "expand failed: $LASTEXITCODE" }
}
$wvRoot = Join-Path $wvExtract "Microsoft.WebView2.FixedVersionRuntime.$wvVersion.x64"
if (-not (Test-Path (Join-Path $wvRoot 'msedgewebview2.exe'))) { throw "unexpected WebView2 layout in $wvRoot" }
if (Test-Path $wvStage) { Remove-Item -Recurse -Force $wvStage }
New-Item -ItemType Directory -Force -Path $wvStage | Out-Null
& robocopy $wvRoot $wvStage /E /NFL /NDL /NJH /NJS /NP /MT:8 | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy failed: $LASTEXITCODE" }
Get-ChildItem (Join-Path $wvStage 'Locales') -File | Where-Object { $_.Name -notin @('en-US.pak','en-GB.pak') } | Remove-Item -Force
$wvBytes = (Get-ChildItem $wvStage -Recurse -File | Measure-Object Length -Sum).Sum
Write-Host ("WebView2 stage: {0:N0} bytes" -f $wvBytes)

# 2. Freestanding setup wrapper (maps /S and /quiet to Inno silent flags).
$env:LIB = (Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\Lib\10.0.26100.0\um\x64')
& $clang /nologo /O2 /GS- /c installer\setup-wrapper.c /Fo:build\setup-wrapper.obj
if ($LASTEXITCODE -ne 0) { throw "wrapper compile failed" }
& $lld /nologo /NODEFAULTLIB /SUBSYSTEM:WINDOWS /ENTRY:entry /OUT:installer\setup-wrapper.exe build\setup-wrapper.obj tools\crt-shim\chkstk_x64.obj kernel32.lib shell32.lib
if ($LASTEXITCODE -ne 0) { throw "wrapper link failed" }

# 3. Inner Inno Setup installer.
& $iscc installer\bloodidm-v03.iss
if ($LASTEXITCODE -ne 0) { throw "ISCC failed: $LASTEXITCODE" }
$inner = 'build\BloodIDM-Setup-0.3.0-inner.exe'
$outer = 'dist\BloodIDM-Setup-0.3.0.exe'
$innerBytes = [System.IO.File]::ReadAllBytes((Resolve-Path $inner))
New-Item -ItemType Directory -Force -Path dist | Out-Null
$out = [System.IO.File]::Create((Join-Path $root $outer))
try {
  $wrap = [System.IO.File]::ReadAllBytes((Resolve-Path 'installer\setup-wrapper.exe'))
  $out.Write($wrap, 0, $wrap.Length)
  $out.Write($innerBytes, 0, $innerBytes.Length)
  $footerSize = [BitConverter]::GetBytes([uint64]$innerBytes.Length)
  $out.Write($footerSize, 0, 8)
  $magic = [System.Text.Encoding]::ASCII.GetBytes('BIDMSET1')
  $out.Write($magic, 0, 8)
} finally { $out.Close() }
$hash = (Get-FileHash $outer -Algorithm SHA256).Hash.ToLowerInvariant()
$distBytes = (Get-Item $outer).Length
Write-Host "Built $outer ($distBytes bytes) sha256=$hash"
Write-Host "inner=$inner ($($innerBytes.Length) bytes)"
