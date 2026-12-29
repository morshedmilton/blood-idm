# Build Blood IDM v0.4.0 slim installer. Host is framework-dependent (no .NET/WebView2 runtime bundled).
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-build-v04.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$iscc = Join-Path $env:LOCALAPPDATA 'Programs\Inno Setup 6\ISCC.exe'
if (-not (Test-Path $iscc)) { throw "ISCC not found: $iscc" }
foreach ($f in @('build\host-v04\BloodIDM-Shell.exe','build\host-v04\WebView2Loader.dll','build\BloodIDM.exe','build\blood-nmh-v04.exe','assets\logo\bloodidm.ico','scripts\windows-search-register.ps1','scripts\ensure-dotnet10.ps1','installer\setup-wrapper.exe')) {
  if (-not (Test-Path $f)) { throw "missing input $f" }
}
& $iscc installer\bloodidm-v04.iss
if ($LASTEXITCODE -ne 0) { throw "ISCC failed: $LASTEXITCODE" }
$inner = 'build\BloodIDM-Setup-0.4.0-inner.exe'
$outer = 'dist\BloodIDM-Setup-0.4.0.exe'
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
$distBytes = (Get-Item $outer).Length
$hash = (Get-FileHash $outer -Algorithm SHA256).Hash.ToLowerInvariant()
Write-Host "Built $outer ($distBytes bytes) sha256=$hash inner=$($innerBytes.Length) bytes"
if ($distBytes -ge 11980000) { throw "Installer size cap failed: $distBytes >= 11980000" }
