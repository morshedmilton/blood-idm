#requires -Version 5.1
<#
.SYNOPSIS
  Registers Blood IDM for Windows Search / Start Menu / Run dialog.
.DESCRIPTION
  Creates a Start Menu shortcut with an explicit AppUserModelID, registers App Paths
  (HKLM/HKCU ...\App Paths\BloodIDM.exe) and the AppUserModelId display/icon entry.
  Idempotent. Use -Unregister to remove only what this script owns.
.PARAMETER ExePath
  Full path to the desktop host executable. Auto-detected from App Paths or common install dirs.
.PARAMETER Scope
  AllUsers (HKLM + common Start Menu; needs admin), CurrentUser (HKCU + user Start Menu), Auto.
.PARAMETER Unregister
  Remove the shortcut and registry keys created by this script for the selected scope.
#>
[CmdletBinding()]
param(
  [string]$ExePath,
  [string]$ShortcutName = 'Blood IDM',
  [string]$AppUserModelId = 'BloodIDM.App',
  [ValidateSet('Auto', 'AllUsers', 'CurrentUser')][string]$Scope = 'Auto',
  [string]$AppPathsName = 'BloodIDM.exe',
  [switch]$Unregister
)

$ErrorActionPreference = 'Stop'

# On 64-bit Windows a 32-bit caller (e.g. Inno Setup) would see redirected HKLM\Software\\Classes.
# Re-launch under 64-bit Windows PowerShell so the 64-bit registry view and Start Menu are used.
if ([Environment]::Is64BitOperatingSystem -and -not [Environment]::Is64BitProcess) {
  $winDir = if ($env:WINDIR) { $env:WINDIR } else { [Environment]::GetFolderPath('Windows') }
  $ps64 = Join-Path $winDir 'Sysnative\WindowsPowerShell\v1.0\powershell.exe'
  if (-not (Test-Path -LiteralPath $ps64)) { $ps64 = Join-Path $winDir 'System32\WindowsPowerShell\v1.0\powershell.exe' }
  $fwd = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $PSCommandPath,
    '-ShortcutName', $ShortcutName, '-AppUserModelId', $AppUserModelId, '-Scope', $Scope, '-AppPathsName', $AppPathsName)
  if ($ExePath) { $fwd += @('-ExePath', $ExePath) }
  if ($Unregister) { $fwd += '-Unregister' }
  & $ps64 @fwd
  exit $LASTEXITCODE
}

function Test-Admin {
  $id = [Security.Principal.WindowsIdentity]::GetCurrent()
  $p = New-Object Security.Principal.WindowsPrincipal($id)
  return $p.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Resolve-ExePath {
  param([string]$Requested)
  if ($Requested) {
    $full = [IO.Path]::GetFullPath($Requested)
    if (-not (Test-Path -LiteralPath $full -PathType Leaf)) { throw "ExePath not found: $full" }
    return $full
  }
  foreach ($hive in @('HKLM:\', 'HKCU:\')) {
    $k = $hive + 'Software\Microsoft\Windows\CurrentVersion\App Paths\' + $AppPathsName
    if (Test-Path $k) {
      $v = (Get-ItemProperty $k -ErrorAction SilentlyContinue).'(default)'
      if ($v -and (Test-Path -LiteralPath $v -PathType Leaf)) { return [IO.Path]::GetFullPath($v) }
    }
  }
  $programFiles = [Environment]::GetFolderPath('ProgramFiles')
  $localAppData = [Environment]::GetFolderPath('LocalApplicationData')
  $candidates = @(
    (Join-Path $programFiles 'Blood IDM\BloodIDM-Shell.exe'),
    (Join-Path $programFiles 'Blood IDM\BloodIDM.exe'),
    (Join-Path $localAppData 'Programs\Blood IDM\BloodIDM-Shell.exe'),
    'D:\Softwares\Blood IDM\BloodIDM-Shell.exe'
  )
  foreach ($c in $candidates) {
    if (Test-Path -LiteralPath $c -PathType Leaf) { return [IO.Path]::GetFullPath($c) }
  }
  throw 'Could not find Blood IDM executable. Pass -ExePath <full path to host exe>.'
}

if ($Scope -eq 'Auto') { $Scope = if (Test-Admin) { 'AllUsers' } else { 'CurrentUser' } }
$isAdmin = Test-Admin
if ($Scope -eq 'AllUsers' -and -not $isAdmin) {
  throw 'AllUsers scope needs an elevated PowerShell (HKLM + common Start Menu). Re-run as administrator or pass -Scope CurrentUser.'
}

$hive = if ($Scope -eq 'AllUsers') { 'HKLM:\' } else { 'HKCU:\' }
# Use .NET SpecialFolder paths, not $env:ProgramData/$env:PUBLIC: Inno Setup [Run] can omit those
# environment variables even though the folders exist.
$startDir = if ($Scope -eq 'AllUsers') {
  Join-Path ([Environment]::GetFolderPath('CommonApplicationData')) 'Microsoft\Windows\Start Menu\Programs'
} else {
  [Environment]::GetFolderPath('Programs')
}
$desktopDir = if ($Scope -eq 'AllUsers') {
  [Environment]::GetFolderPath('CommonDesktopDirectory')
} else {
  [Environment]::GetFolderPath('Desktop')
}
$appPathsKey = $hive + 'Software\Microsoft\Windows\CurrentVersion\App Paths\' + $AppPathsName
$appIdKey = $hive + 'Software\Classes\AppUserModelId\' + $AppUserModelId

# Shell link property-store helper (AUMID + System.Keywords). x64 PowerShell only (this repo is x64 Windows).
if (-not ('BloodSearchShortcut' -as [type])) {
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

public static class BloodSearchShortcut
{
    [StructLayout(LayoutKind.Sequential, Pack = 4)]
    struct PROPERTYKEY { public Guid fmtid; public uint pid; }

    // Native size: 24 bytes on x64, 16 bytes on x86 (vt + 6 reserved bytes + union).
    [StructLayout(LayoutKind.Sequential)]
    struct PropVariant
    {
        public ushort vt; public ushort reserved1; public ushort reserved2; public ushort reserved3;
        public IntPtr ptr; public IntPtr unused;
        public static PropVariant FromString(string value)
        {
            var pv = new PropVariant();
            pv.vt = 31; // VT_LPWSTR
            pv.ptr = Marshal.StringToCoTaskMemUni(value);
            return pv;
        }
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

    static object LoadLink(string path)
    {
        var type = Type.GetTypeFromCLSID(new Guid("00021401-0000-0000-C000-000000000046"));
        var link = Activator.CreateInstance(type);
        var pf = (System.Runtime.InteropServices.ComTypes.IPersistFile)link;
        pf.Load(path, 2); // STGM_READWRITE
        return link;
    }

    static void SaveLink(object link, string path)
    {
        var pf = (System.Runtime.InteropServices.ComTypes.IPersistFile)link;
        pf.Save(path, true);
    }

    public static void SetStringProperty(string path, string fmtid, uint pid, string value)
    {
        var link = LoadLink(path);
        var store = (IPropertyStore)link;
        var key = new PROPERTYKEY { fmtid = new Guid(fmtid), pid = pid };
        var pv = PropVariant.FromString(value);
        try { store.SetValue(ref key, ref pv); }
        finally { PropVariantClear(ref pv); }
        store.Commit();
        SaveLink(link, path);
    }

    public static string GetStringProperty(string path, string fmtid, uint pid)
    {
        var link = LoadLink(path);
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

$AumidFmtid = '9f4c2855-9f79-4b39-a8d0-e1d42de1d5f3'
$KeywordsFmtid = 'f29f85e0-4ff8-1068-ab91-08002b27b3d9'

if ($Unregister) {
  $lnk = Join-Path $startDir ($ShortcutName + '.lnk')
  if (Test-Path -LiteralPath $lnk) { Remove-Item -LiteralPath $lnk -Force; Write-Output "removed shortcut: $lnk" }
  if (Test-Path $appPathsKey) { Remove-Item -Path $appPathsKey -Recurse -Force; Write-Output "removed App Paths: $appPathsKey" }
  if (Test-Path $appIdKey) { Remove-Item -Path $appIdKey -Recurse -Force; Write-Output "removed AppUserModelId: $appIdKey" }
  Write-Output "unregistered scope=$Scope"
  return
}

$exe = Resolve-ExePath $ExePath
$exeDir = Split-Path -Parent $exe
$icon = Join-Path $exeDir 'assets\bloodidm.ico'
if (-not (Test-Path -LiteralPath $icon -PathType Leaf)) { $icon = Join-Path $exeDir 'ui\assets\icon.ico' }
if (-not (Test-Path -LiteralPath $icon -PathType Leaf)) { $icon = $exe }

if (-not (Test-Path -LiteralPath $startDir)) { New-Item -ItemType Directory -Path $startDir -Force | Out-Null }
$lnk = Join-Path $startDir ($ShortcutName + '.lnk')
$wsh = New-Object -ComObject WScript.Shell
$sc = $wsh.CreateShortcut($lnk)
$sc.TargetPath = $exe
$sc.WorkingDirectory = $exeDir
$sc.IconLocation = "$icon,0"
$sc.Description = 'Blood IDM download manager'
$sc.WindowStyle = 1
$sc.Save()

# Make the shortcut searchable by both "blood idm" and "bloodidm" and give it a stable AUMID.
[BloodSearchShortcut]::SetStringProperty($lnk, $AumidFmtid, 5, $AppUserModelId)
[BloodSearchShortcut]::SetStringProperty($lnk, $KeywordsFmtid, 5, 'BloodIDM;Blood IDM;blood idm;download manager')

# Keep an existing Desktop shortcut pointing at the same host/AUMID (do not create one if absent).
$deskLnk = Join-Path $desktopDir 'Blood IDM.lnk'
if (Test-Path -LiteralPath $deskLnk) {
  $ds = $wsh.CreateShortcut($deskLnk)
  $ds.TargetPath = $exe
  $ds.WorkingDirectory = $exeDir
  $ds.IconLocation = "$icon,0"
  $ds.Description = 'Blood IDM download manager'
  $ds.Save()
  [BloodSearchShortcut]::SetStringProperty($deskLnk, $AumidFmtid, 5, $AppUserModelId)
  [BloodSearchShortcut]::SetStringProperty($deskLnk, $KeywordsFmtid, 5, 'BloodIDM;Blood IDM;blood idm;download manager')
}

# App Paths: lets Run dialog / ShellExecute / search resolve "BloodIDM" and "BloodIDM.exe".
if (-not (Test-Path $appPathsKey)) { New-Item -Path $appPathsKey -Force | Out-Null }
New-ItemProperty -Path $appPathsKey -Name '(default)' -Value $exe -PropertyType String -Force | Out-Null
New-ItemProperty -Path $appPathsKey -Name 'Path' -Value $exeDir -PropertyType String -Force | Out-Null

# AppUserModelId registration: display name + icon for Start/taskbar/search.
if (-not (Test-Path $appIdKey)) { New-Item -Path $appIdKey -Force | Out-Null }
New-ItemProperty -Path $appIdKey -Name 'DisplayName' -Value 'Blood IDM' -PropertyType String -Force | Out-Null
New-ItemProperty -Path $appIdKey -Name 'IconUri' -Value $icon -PropertyType String -Force | Out-Null

Write-Output "registered scope=$Scope"
Write-Output "exe=$exe"
Write-Output "shortcut=$lnk"
Write-Output "aumid=$AppUserModelId"
Write-Output "appPaths=$appPathsKey"