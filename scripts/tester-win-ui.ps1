param([string]$Action, [string]$A, [string]$B, [string]$C, [string]$D, [string]$E, [string]$F)
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public class TesterUi {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, UIntPtr dwExtraInfo);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
}
'@
function Resolve-Out([string]$p) { if ([System.IO.Path]::IsPathRooted($p)) { return $p }; return [System.IO.Path]::GetFullPath((Join-Path (Get-Location) $p)) }
function Click([int]$cx, [int]$cy, [string]$button) {
  [TesterUi]::SetProcessDPIAware() | Out-Null
  [TesterUi]::SetCursorPos($cx, $cy) | Out-Null
  Start-Sleep -Milliseconds 90
  $down = 2; $up = 4
  if ($button -eq 'right') { $down = 8; $up = 16 }
  [TesterUi]::mouse_event([uint32]$down, 0, 0, 0, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 60
  [TesterUi]::mouse_event([uint32]$up, 0, 0, 0, [UIntPtr]::Zero)
}
if ($A -and $Action -in @('screenshot','pixels','crop')) { $A = Resolve-Out $A }
if ($F -and $Action -eq 'crop') { $F = Resolve-Out $F }
switch ($Action) {
  'screenshot' {
    $vsRect = [System.Windows.Forms.SystemInformation]::VirtualScreen
    $bmpShot = New-Object System.Drawing.Bitmap $vsRect.Width, $vsRect.Height
    $gShot = [System.Drawing.Graphics]::FromImage($bmpShot)
    $gShot.CopyFromScreen($vsRect.Left, $vsRect.Top, 0, 0, $bmpShot.Size)
    $bmpShot.Save($A, [System.Drawing.Imaging.ImageFormat]::Png)
    $gShot.Dispose(); $bmpShot.Dispose()
    Write-Output ('captured ' + $A + ' ' + $vsRect.Width + 'x' + $vsRect.Height)
  }
  'crop' {
    $x0 = [int]$B; $y0 = [int]$C; $w0 = [int]$D; $h0 = [int]$E
    $bmpSrc = [System.Drawing.Bitmap]::FromFile($A)
    if ($x0 -lt 0) { $x0 = 0 }; if ($y0 -lt 0) { $y0 = 0 }
    if ($x0 + $w0 -gt $bmpSrc.Width) { $w0 = $bmpSrc.Width - $x0 }; if ($y0 + $h0 -gt $bmpSrc.Height) { $h0 = $bmpSrc.Height - $y0 }
    $bmpCrop = $bmpSrc.Clone((New-Object System.Drawing.Rectangle $x0, $y0, $w0, $h0), $bmpSrc.PixelFormat)
    $bmpCrop.Save($F, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmpCrop.Dispose(); $bmpSrc.Dispose()
    Write-Output ('cropped ' + $F)
  }
  'click' { Click ([int]$A) ([int]$B) $C; Write-Output ('clicked ' + $A + ',' + $B + ' ' + $C) }
  'esc' {
    [TesterUi]::keybd_event(0x1B, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 50
    [TesterUi]::keybd_event(0x1B, 0, 2, [UIntPtr]::Zero)
    Write-Output 'esc'
  }
  'foreground' {
    $hf = [TesterUi]::GetForegroundWindow()
    $sb = New-Object System.Text.StringBuilder 512
    [TesterUi]::GetWindowText($hf, $sb, 512) | Out-Null
    $fpid = [uint32]0
    [TesterUi]::GetWindowThreadProcessId($hf, [ref]$fpid) | Out-Null
    Write-Output (ConvertTo-Json @{ pid = [int]$fpid; title = $sb.ToString() })
  }
  'topmost' {
    $procsT = Get-Process chrome -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 }
    foreach ($pt2 in $procsT) {
      if (-not $A -or $pt2.MainWindowTitle -like ('*' + $A + '*')) {
        [TesterUi]::ShowWindow($pt2.MainWindowHandle, 9) | Out-Null
        [TesterUi]::SetWindowPos($pt2.MainWindowHandle, [IntPtr](-1), 0, 0, 0, 0, 0x0001 -bor 0x0002 -bor 0x0040) | Out-Null
        [TesterUi]::BringWindowToTop($pt2.MainWindowHandle) | Out-Null
        [TesterUi]::SetForegroundWindow($pt2.MainWindowHandle) | Out-Null
        Write-Output ('topmost pid=' + $pt2.Id + ' title=' + $pt2.MainWindowTitle)
        break
      }
    }
  }
  'untopmost' {
    $procsU = Get-Process chrome -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 }
    foreach ($pu2 in $procsU) {
      if (-not $A -or $pu2.MainWindowTitle -like ('*' + $A + '*')) {
        [TesterUi]::SetWindowPos($pu2.MainWindowHandle, [IntPtr](-2), 0, 0, 0, 0, 0x0001 -bor 0x0002 -bor 0x0040) | Out-Null
        Write-Output ('normal pid=' + $pu2.Id)
        break
      }
    }
  }
  'focus' {
    $procs = Get-Process chrome -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 }
    foreach ($pr in $procs) {
      if (-not $A -or $pr.MainWindowTitle -like ('*' + $A + '*')) {
        [TesterUi]::ShowWindow($pr.MainWindowHandle, 9) | Out-Null
        [TesterUi]::SetForegroundWindow($pr.MainWindowHandle) | Out-Null
        Write-Output ('focused pid=' + $pr.Id + ' title=' + $pr.MainWindowTitle)
        break
      }
    }
  }
  'pixels' {
    $x1 = [int]$B; $y1 = [int]$C; $x2 = [int]$D; $y2 = [int]$E
    $bmpPix = [System.Drawing.Bitmap]::FromFile($A)
    $minLum = 255; $maxLum = 0; $darkN = 0; $pixN = 0
    for ($px = $x1; $px -lt $x2; $px++) { for ($py = $y1; $py -lt $y2; $py++) {
      $col = $bmpPix.GetPixel($px, $py); $lum = [int](0.299 * $col.R + 0.587 * $col.G + 0.114 * $col.B);
      if ($lum -lt $minLum) { $minLum = $lum }; if ($lum -gt $maxLum) { $maxLum = $lum }; if ($lum -lt 100) { $darkN++ }; $pixN++ } }
    $bmpPix.Dispose()
    Write-Output (ConvertTo-Json @{ min = $minLum; max = $maxLum; dark = $darkN; n = $pixN })
  }
  default { Write-Output ('unknown action ' + $Action) }
}