param([string]$Action, [int]$ProcessId = 0, [long]$Hwnd = 0)
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class ShellWin {
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
}
"@
function JB([bool]$b) { if ($b) { "true" } else { "false" } }
if ($Action -eq "hwnd") {
  $p = Get-Process -Id $ProcessId -ErrorAction SilentlyContinue
  if ($null -eq $p) { Write-Output '{"alive":false,"hwnd":0}'; exit 0 }
  $p.Refresh()
  Write-Output ('{"alive":true,"hwnd":' + $p.MainWindowHandle.ToInt64() + '}')
} elseif ($Action -eq "state") {
  $alive = Get-Process -Id $ProcessId -ErrorAction SilentlyContinue
  $h = [IntPtr]$Hwnd
  $isw = [ShellWin]::IsWindow($h)
  $vis = [ShellWin]::IsWindowVisible($h)
  Write-Output ('{"alive":' + (JB ($null -ne $alive)) + ',"window":' + (JB $isw) + ',"visible":' + (JB $vis) + '}')
} elseif ($Action -eq "close") {
  [ShellWin]::SendMessage([IntPtr]$Hwnd, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null
  Write-Output '{"sent":true}'
}
