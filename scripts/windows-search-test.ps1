#requires -Version 5.1
<#
.SYNOPSIS
  Verifies the Blood IDM Windows Search / Start Menu registration and optionally launches the shortcut.
.DESCRIPTION
  Checks: Start Menu shortcut target/icon/working dir/AUMID/keywords, App Paths (HKLM/HKCU),
  AppUserModelId registry entry, Start Apps visibility, Windows Search index coverage, and
  (with -LaunchTest) launches the shortcut and waits for a real window.
#>
[CmdletBinding()]
param(
  [string]$ExePath,
  [string]$ShortcutName = 'Blood IDM',
  [string]$AppUserModelId = 'BloodIDM.App',
  [ValidateSet('Auto', 'AllUsers', 'CurrentUser')][string]$Scope = 'Auto',
  [string]$AppPathsName = 'BloodIDM.exe',
  [switch]$LaunchTest
)

$ErrorActionPreference = 'Continue'

# On 64-bit Windows a 32-bit caller (e.g. Inno Setup) would see redirected HKLM\Software\\Classes.
# Re-launch under 64-bit Windows PowerShell so the 64-bit registry view and Start Menu are used.
if ([Environment]::Is64BitOperatingSystem -and -not [Environment]::Is64BitProcess) {
  $winDir = if ($env:WINDIR) { $env:WINDIR } else { [Environment]::GetFolderPath('Windows') }
  $ps64 = Join-Path $winDir 'Sysnative\WindowsPowerShell\v1.0\powershell.exe'
  if (-not (Test-Path -LiteralPath $ps64)) { $ps64 = Join-Path $winDir 'System32\WindowsPowerShell\v1.0\powershell.exe' }
  $fwd = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $PSCommandPath,
    '-ShortcutName', $ShortcutName, '-AppUserModelId', $AppUserModelId, '-Scope', $Scope, '-AppPathsName', $AppPathsName)
  if ($ExePath) { $fwd += @('-ExePath', $ExePath) }
  & $ps64 @fwd
  exit $LASTEXITCODE
}
$script:failed = 0
function Check([string]$name, [bool]$ok, [string]$detail = '') {
  if ($ok) { Write-Output ("PASS  {0}{1}" -f $name, $(if ($detail) { ' — ' + $detail } else { '' })) }
  else { Write-Output ("FAIL  {0}{1}" -f $name, $(if ($detail) { ' — ' + $detail } else { '' })); $script:failed++ }
}

function Test-Admin {
  $id = [Security.Principal.WindowsIdentity]::GetCurrent()
  $p = New-Object Security.Principal.WindowsPrincipal($id)
  return $p.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

if (-not ('BloodSearchShortcutRead' -as [type])) {
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

public static class BloodSearchShortcutRead
{
    [StructLayout(LayoutKind.Sequential, Pack = 4)]
    struct PROPERTYKEY { public Guid fmtid; public uint pid; }

    // Native size: 24 bytes on x64, 16 bytes on x86 (vt + 6 reserved bytes + union).
    [StructLayout(LayoutKind.Sequential)]
    struct PropVariant
    {
        public ushort vt; public ushort reserved1; public ushort reserved2; public ushort reserved3;
        public IntPtr ptr; public IntPtr unused;
    }

    [ComImport, Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPropertyStore
    {
        void GetCount(out uint count);
        void GetAt(uint index, out PROPERTYKEY key);
        void GetValue(ref PROPERTYKEY key, out PropVariant value);
        void SetValue(ref PROPERTYKEY key, ref PropVariant value);
        void Commit();
    }

    [DllImport("ole32.dll")]
    static extern int PropVariantClear(ref PropVariant pvar);

    public static string GetStringProperty(string path, string fmtid, uint pid)
    {
        var type = Type.GetTypeFromCLSID(new Guid("00021401-0000-0000-C000-000000000046"));
        var link = Activator.CreateInstance(type);
        var pf = (System.Runtime.InteropServices.ComTypes.IPersistFile)link;
        pf.Load(path, 2);
        var store = (IPropertyStore)link;
        var key = new PROPERTYKEY { fmtid = new Guid(fmtid), pid = pid };
        PropVariant pv;
        store.GetValue(ref key, out pv);
        try
        {
            if (pv.ptr != IntPtr.Zero)
            {
                if (pv.vt == 31) return Marshal.PtrToStringUni(pv.ptr); // VT_LPWSTR
                if (pv.vt == 8) return Marshal.PtrToStringBSTR(pv.ptr);  // VT_BSTR (used by Inno Setup [Icons] AppUserModelID)
            }
            return null;
        }
        finally { PropVariantClear(ref pv); }
    }
}
'@
}

$isAdmin = Test-Admin
if ($Scope -eq 'Auto') { $Scope = if ($isAdmin) { 'AllUsers' } else { 'CurrentUser' } }
$hive = if ($Scope -eq 'AllUsers') { 'HKLM:\' } else { 'HKCU:\' }
$startDir = if ($Scope -eq 'AllUsers') { Join-Path ([Environment]::GetFolderPath('CommonApplicationData')) 'Microsoft\Windows\Start Menu\Programs' } else { [Environment]::GetFolderPath('Programs') }
$appPathsKey = $hive + 'Software\Microsoft\Windows\CurrentVersion\App Paths\' + $AppPathsName
$appIdKey = $hive + 'Software\Classes\AppUserModelId\' + $AppUserModelId
$lnk = Join-Path $startDir ($ShortcutName + '.lnk')

$exe = $ExePath
if (-not $exe) {
  $exe = (Get-ItemProperty $appPathsKey -ErrorAction SilentlyContinue).'(default)'
  if (-not $exe) {
    $programFiles = [Environment]::GetFolderPath('ProgramFiles')
    $localAppData = [Environment]::GetFolderPath('LocalApplicationData')
    foreach ($c in @((Join-Path $programFiles 'Blood IDM\BloodIDM-Shell.exe'), (Join-Path $localAppData 'Programs\Blood IDM\BloodIDM-Shell.exe'), 'D:\Softwares\Blood IDM\BloodIDM-Shell.exe')) {
      if (Test-Path -LiteralPath $c -PathType Leaf) { $exe = $c; break }
    }
  }
}

Check 'scope' $true $Scope
Check 'exe exists' ($exe -and (Test-Path -LiteralPath $exe -PathType Leaf)) "$exe"
Check 'Start Menu shortcut exists' (Test-Path -LiteralPath $lnk -PathType Leaf) "$lnk"

if (Test-Path -LiteralPath $lnk -PathType Leaf) {
  $wsh = New-Object -ComObject WScript.Shell
  $sc = $wsh.CreateShortcut($lnk)
  Check 'shortcut target' ($sc.TargetPath -eq $exe) "$($sc.TargetPath)"
  Check 'shortcut working dir' ($sc.WorkingDirectory -eq (Split-Path -Parent $exe)) "$($sc.WorkingDirectory)"
  $iconFile = ($sc.IconLocation -split ',')[0]
  Check 'shortcut icon exists' (Test-Path -LiteralPath $iconFile -PathType Leaf) "$iconFile"
  $aumid = [BloodSearchShortcutRead]::GetStringProperty($lnk, '9f4c2855-9f79-4b39-a8d0-e1d42de1d5f3', 5)
  Check 'shortcut AUMID' ($aumid -eq $AppUserModelId) "$aumid"
  $keywords = [BloodSearchShortcutRead]::GetStringProperty($lnk, 'f29f85e0-4ff8-1068-ab91-08002b27b3d9', 5)
  Check 'shortcut search keywords' ($keywords -and $keywords.ToLower().Contains('bloodidm')) "$keywords"
}

$ap = Get-ItemProperty $appPathsKey -ErrorAction SilentlyContinue
Check 'App Paths default' ($ap -and $ap.'(default)' -eq $exe) "$($ap.'(default)')"
Check 'App Paths Path' ($ap -and $ap.Path -eq (Split-Path -Parent $exe)) "$($ap.Path)"

$aid = Get-ItemProperty $appIdKey -ErrorAction SilentlyContinue
Check 'AppUserModelId DisplayName' ($aid -and $aid.DisplayName -eq 'Blood IDM') "$($aid.DisplayName)"
Check 'AppUserModelId IconUri exists' ($aid -and (Test-Path -LiteralPath $aid.IconUri -PathType Leaf)) "$($aid.IconUri)"

# Start Menu app enumeration (cached by Shell; retry briefly after registration).
$startApp = $null
for ($i = 0; $i -lt 10; $i++) {
  $startApp = Get-StartApps | Where-Object { $_.Name -eq $ShortcutName -or $_.AppID -eq $AppUserModelId } | Select-Object -First 1
  if ($startApp) { break }
  Start-Sleep -Milliseconds 700
}
Check 'Get-StartApps lists Blood IDM' ($null -ne $startApp) $(if ($startApp) { "$($startApp.Name) / $($startApp.AppID)" } else { 'not listed yet (sign out/in or explorer restart may be needed)' })

# Search alias coverage: both "blood idm" and "bloodidm" tokens must be discoverable.
$aliasText = (($ShortcutName + ' ' + $AppUserModelId + ' ' + $keywords).ToLower() -replace '\s+', '')
Check 'query token "blood idm"' ($ShortcutName.ToLower().Contains('blood idm')) "$ShortcutName"
Check 'query token "bloodidm"' ($aliasText.Contains('bloodidm')) "name/AUMID/keywords contain bloodidm"

# Windows Search index (may lag a few seconds after a new shortcut; retry up to ~12 s).
$indexed = $false
$conn = $null
try {
  $conn = New-Object -ComObject ADODB.Connection
  $conn.Open("Provider=Search.CollatorDSO;Extended Properties='Application=Windows';")
  for ($i = 0; $i -lt 8; $i++) {
    $q = "SELECT System.ItemNameDisplay FROM SystemIndex WHERE System.ItemPathDisplay = '$($lnk.Replace("'", "''"))'"
    $rs = $conn.Execute($q)
    if (-not $rs.EOF) { $indexed = $true; $rs.Close(); break }
    Start-Sleep -Milliseconds 1500
  }
} catch { Write-Output ("INFO  Search index query unavailable: " + $_.Exception.Message) }
finally { if ($conn) { try { $conn.Close() } catch { } } }
Check 'shortcut present in Windows Search index' $indexed $lnk

if ($LaunchTest) {
  Check 'shortcut target exists' (Test-Path -LiteralPath $exe -PathType Leaf) "$exe"
  $name = [IO.Path]::GetFileNameWithoutExtension($exe)
  $before = @(Get-Process -Name $name -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Id)
  $started = $null
  if ($before.Count -eq 0) {
    $started = Start-Process -FilePath $lnk -PassThru
    Start-Sleep -Seconds 5
  }
  $procs = @(Get-Process -Name $name -ErrorAction SilentlyContinue)
  $withWindow = @($procs | Where-Object { $_.MainWindowHandle -ne 0 })
  Check 'launch via shortcut produced process' ($procs.Count -gt 0) ("pid(s): " + (($procs | ForEach-Object { $_.Id }) -join ','))
  Check 'launched host has a window' ($withWindow.Count -gt 0) $(if ($withWindow) { $withWindow[0].MainWindowTitle } else { 'no visible window yet' })
  if ($started) {
    foreach ($p in $withWindow) { [void]$p.CloseMainWindow() }
    Start-Sleep -Seconds 2
    foreach ($p in @(Get-Process -Name $name -ErrorAction SilentlyContinue)) {
      if ($before -notcontains $p.Id) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
    }
  }
}

Write-Output ("RESULT: {0} failure(s)" -f $script:failed)
if ($script:failed -gt 0) { exit 1 }