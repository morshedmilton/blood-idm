# Ensures the framework-dependent Blood IDM shell can run. The .NET 10 Desktop Runtime
# is NOT bundled (installer stays <12 MB). If missing, download and install it silently.
$ErrorActionPreference = 'Stop'
$log = Join-Path $env:TEMP 'bloodidm-dotnet10-ensure.log'
function Log([string]$m) { try { Add-Content -Path $log -Value ("{0} {1}" -f (Get-Date -Format o), $m) } catch {} }
try {
  $root = Join-Path $env:ProgramFiles 'dotnet\shared\Microsoft.WindowsDesktop.App'
  $have = $false
  if (Test-Path $root) {
    $have = [bool](Get-ChildItem $root -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -like '10.*' } | Select-Object -First 1)
  }
  if ($have) { Log 'dotnet10-desktop-present'; exit 0 }
  Log 'dotnet10-desktop-missing; downloading official runtime installer'
  $url = 'https://aka.ms/dotnet/10.0/windowsdesktop-runtime-win-x64.exe'
  $exe = Join-Path $env:TEMP 'windowsdesktop-runtime-10-win-x64.exe'
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $exe -TimeoutSec 300
  $p = Start-Process -FilePath $exe -ArgumentList '/install','/quiet','/norestart' -Wait -PassThru -WindowStyle Hidden
  Log ("runtime-installer-exit=" + $p.ExitCode)
  exit 0
} catch {
  Log ("ensure-dotnet10-error: " + $_.Exception.Message)
  exit 0
}
