# G2 regression: elevated engine writes api.json readable by a de-elevated (Medium IL) reader,
# and the real native-messaging host answers hello with engine.status=ready.
# Usage: pwsh -NoProfile -File tests/acl_regression.ps1 [-Engine <path>] [-Keep]
param(
  [string]$Engine = (Join-Path (Split-Path -Parent $PSScriptRoot) 'build\BloodIDM-acl.exe'),
  [switch]$Keep
)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$root = Join-Path $env:TEMP 'bloodidm-acl-regression'
$iso = Join-Path $root 'LocalAppData'
$profileDir = Join-Path $root 'profile'
$tempDir = Join-Path $root 'Temp'
$descPath = Join-Path $iso 'BloodIDM\api.json'
$taskName = 'BloodIdmG2AclReader'
$regKeyRaw = 'HKCU\Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh'
$NL = [Environment]::NewLine

if (Test-Path $root) { Remove-Item -Recurse -Force $root }
New-Item -ItemType Directory -Force $iso, $profileDir, $tempDir | Out-Null
if (-not (Test-Path $Engine)) { throw "engine not found: $Engine" }

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class BloodTokenProbe {
  [DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
  [DllImport("advapi32.dll", SetLastError=true)] static extern bool OpenProcessToken(IntPtr h, uint access, out IntPtr tok);
  [DllImport("advapi32.dll", SetLastError=true)] static extern bool GetTokenInformation(IntPtr tok, int cls, IntPtr info, int len, out int ret);
  [DllImport("advapi32.dll")] static extern IntPtr GetSidSubAuthority(IntPtr sid, uint idx);
  [DllImport("advapi32.dll")] static extern IntPtr GetSidSubAuthorityCount(IntPtr sid);
  [DllImport("kernel32.dll")] static extern IntPtr LocalFree(IntPtr p);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  static string Integrity(IntPtr tok) {
    int len = 0; GetTokenInformation(tok, 25, IntPtr.Zero, 0, out len);
    if (len == 0) return "unknown";
    IntPtr buf = Marshal.AllocHGlobal(len);
    try {
      int ret;
      if (!GetTokenInformation(tok, 25, buf, len, out ret)) return "unknown";
      IntPtr sid = Marshal.ReadIntPtr(buf);
      byte count = Marshal.ReadByte(GetSidSubAuthorityCount(sid));
      int rid = Marshal.ReadInt32(GetSidSubAuthority(sid, (uint)(count - 1)));
      switch (rid) {
        case 0x1000: return "Low";
        case 0x2000: return "Medium";
        case 0x3000: return "High";
        case 0x4000: return "System";
        default: return "RID(0x" + rid.ToString("X") + ")";
      }
    } finally { Marshal.FreeHGlobal(buf); }
  }
  public static string Info(int pid) {
    IntPtr h = OpenProcess(0x1000, false, pid);
    if (h == IntPtr.Zero) return "integrity=unknown; elevated=unknown; error=OpenProcess " + Marshal.GetLastWin32Error();
    IntPtr tok;
    if (!OpenProcessToken(h, 0x0008, out tok)) { int e = Marshal.GetLastWin32Error(); CloseHandle(h); return "integrity=unknown; elevated=unknown; error=OpenProcessToken " + e; }
    try {
      string il = Integrity(tok);
      IntPtr eb = Marshal.AllocHGlobal(4);
      bool elevated = false;
      try {
        int ret; Marshal.WriteInt32(eb, 0);
        if (GetTokenInformation(tok, 20, eb, 4, out ret)) elevated = Marshal.ReadInt32(eb) != 0;
      } finally { Marshal.FreeHGlobal(eb); }
      return "integrity=" + il + "; elevated=" + elevated.ToString().ToLowerInvariant();
    } finally { CloseHandle(tok); CloseHandle(h); }
  }
}
'@

$summary = [ordered]@{
  engine = $Engine; engineSha256 = (Get-FileHash $Engine -Algorithm SHA256).Hash.ToLowerInvariant()
  shellToken = [BloodTokenProbe]::Info($PID)
  shellGroups = ((& whoami.exe /groups) -join $NL)
}
$rq = ((& reg.exe query $regKeyRaw /ve 2>&1) -join $NL)
$mreg = [regex]::Match($rq, 'REG_SZ\s+(.+)')
$manifest = if ($mreg.Success) { $mreg.Groups[1].Value.Trim() } else { $null }
$summary.registryManifest = $manifest
$summary.registryRaw = $rq
$engineProc = $null
try {
  if (-not $manifest -or -not (Test-Path $manifest)) { throw "HKCU Chrome NativeMessagingHosts manifest missing: $manifest" }
  $uiPath = Join-Path $repo 'ui'
  $saved = @{ LOCALAPPDATA = $env:LOCALAPPDATA; USERPROFILE = $env:USERPROFILE; TEMP = $env:TEMP; TMP = $env:TMP }
  try {
    $env:LOCALAPPDATA = $iso; $env:USERPROFILE = $profileDir; $env:TEMP = $tempDir; $env:TMP = $tempDir
    $argLine = '--ui "' + $uiPath + '"'
    $engineProc = Start-Process -FilePath $Engine -ArgumentList $argLine -WorkingDirectory $repo -PassThru -WindowStyle Hidden -RedirectStandardOutput (Join-Path $root 'engine.out') -RedirectStandardError (Join-Path $root 'engine.err')
  } finally {
    $env:LOCALAPPDATA = $saved.LOCALAPPDATA; $env:USERPROFILE = $saved.USERPROFILE; $env:TEMP = $saved.TEMP; $env:TMP = $saved.TMP
  }
  for ($i = 0; $i -lt 250 -and -not (Test-Path $descPath); $i++) { Start-Sleep -Milliseconds 100 }
  if (-not (Test-Path $descPath)) {
    $errTail = if (Test-Path (Join-Path $root 'engine.err')) { Get-Content (Join-Path $root 'engine.err') -Raw } else { '' }
    throw "api.json not written at $descPath; engine exit=$($engineProc.HasExited) stderr=$errTail"
  }
  $summary.enginePid = $engineProc.Id
  $summary.engineToken = [BloodTokenProbe]::Info($engineProc.Id)
  $summary.apiPath = $descPath
  $summary.icaclsApi = ((& icacls.exe $descPath) -join $NL)
  $acl = Get-Acl -Path $descPath
  $summary.apiAces = @($acl.Access | ForEach-Object { [ordered]@{ identity = $_.IdentityReference.Value; rights = $_.FileSystemRights.ToString(); type = $_.AccessControlType.ToString(); inherited = $_.IsInherited } })
  $intRead = @($acl.Access | Where-Object { $_.IdentityReference.Value -match 'INTERACTIVE' -and $_.AccessControlType -eq 'Allow' -and ($_.FileSystemRights.ToString() -match 'Read') }).Count -gt 0
  $credPath = Join-Path $iso 'BloodIDM\credentials.json'
  $credExists = Test-Path $credPath
  $summary.credentialsPath = $credPath
  $summary.credentialsExists = $credExists
  $credInt = $false
  if ($credExists) {
    $summary.icaclsCredentials = ((& icacls.exe $credPath) -join $NL)
    $credAcl = Get-Acl -Path $credPath
    $credInt = @($credAcl.Access | Where-Object { $_.IdentityReference.Value -match 'INTERACTIVE' }).Count -gt 0
  }

  $node = (Get-Command node).Source
  $reader = Join-Path $PSScriptRoot 'acl_reader.mjs'
  $resultPath = Join-Path $root 'reader-result.json'
  $groupsPath = Join-Path $root 'reader-groups.txt'
  $wrapper = Join-Path $root 'reader.cmd'
  $lines = @(
    '@echo off',
    ('set "LOCALAPPDATA=' + $iso + '"'),
    ('set "USERPROFILE=' + $profileDir + '"'),
    ('set "TEMP=' + $tempDir + '"'),
    ('set "TMP=' + $tempDir + '"'),
    ('whoami /groups > "' + $groupsPath + '" 2>&1'),
    ('"' + $node + '" "' + $reader + '" "' + $manifest + '" "' + $resultPath + '"'),
    'exit /b %ERRORLEVEL%'
  )
  Set-Content -Path $wrapper -Value $lines -Encoding ASCII
  $ct = ((& schtasks.exe /Create /TN $taskName /TR $wrapper /SC ONCE /ST 23:59 /RL LIMITED /IT /F 2>&1) -join $NL)
  if ($LASTEXITCODE -ne 0) { throw "schtasks create failed: $ct" }
  $summary.taskCreate = $ct
  $rr = ((& schtasks.exe /Run /TN $taskName 2>&1) -join $NL)
  $summary.taskRun = $rr
  for ($i = 0; $i -lt 300 -and -not (Test-Path $resultPath); $i++) { Start-Sleep -Milliseconds 100 }
  $readerResult = $null
  if (Test-Path $resultPath) { $readerResult = Get-Content $resultPath -Raw | ConvertFrom-Json }
  $summary.readerResult = $readerResult
  $summary.readerGroups = if (Test-Path $groupsPath) { (Get-Content $groupsPath -Raw) } else { '' }
  $summary.readerGroupsPresent = Test-Path $groupsPath
  $checks = [ordered]@{
    engineElevated = ($summary.engineToken -match 'elevated=true')
    apiAclInteractiveRead = $intRead
    credentialsOwnerOnly = (-not $credInt)
    readerMediumIntegrity = ($summary.readerGroups -match 'Medium Mandatory Level')
    readerNotElevated = ($summary.readerGroups -match '(?s)BUILTIN\\Administrators.*?deny only')
    readerApiRead = [bool]($readerResult -and $readerResult.apiRead -eq $true)
    helloOk = [bool]($readerResult -and $readerResult.hello -and $readerResult.hello.ok -eq $true)
    engineReady = [bool]($readerResult -and $readerResult.engineStatus -eq 'ready')
  }
  $summary.checks = $checks
  $summary.pass = -not ($checks.Values -contains $false)
} catch {
  $summary.error = $_.Exception.Message
  $summary.pass = $false
} finally {
  try { & schtasks.exe /Delete /TN $taskName /F 2>&1 | Out-Null } catch {}
  if ($engineProc -and -not $engineProc.HasExited) { try { Stop-Process -Id $engineProc.Id -Force -ErrorAction SilentlyContinue } catch {} }
}
$summary | ConvertTo-Json -Depth 10
if ($summary.pass) { Write-Output 'ACL_REGRESSION: PASS'; exit 0 } else { Write-Output 'ACL_REGRESSION: FAIL'; exit 1 }
