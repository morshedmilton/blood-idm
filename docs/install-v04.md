# Install guide — Blood IDM v0.4.0

## Requirements
- Windows 10/11 x64.
- .NET 10 Desktop Runtime — installed automatically at setup time only if genuinely missing (`scripts\ensure-dotnet10.ps1`, graceful, no error dialogs).
- Evergreen WebView2 Runtime — ships with Edge on Windows 10/11. No bundled runtime.

## Install
```powershell
.\BloodIDM-Setup-0.4.0.exe /S      # silent, per-machine
.\BloodIDM-Setup-0.4.0.exe /quiet  # silent (same)
```
GUI mode shows the modern wizard. Default location: `{autopf}\Blood IDM` (Program Files).

## What the installer does
1. Copies engine (`BloodIDM.exe`), host (`BloodIDM-Shell.exe` + `WebView2Loader.dll`), NMH (`blood-nmh.exe`), UI, extensions, icons, README, LICENSE.
2. Writes NMH manifests for Chrome/Edge (`com.bloodidm.nmh.chrome.json`) and Firefox (`com.bloodidm.nmh.firefox.json`) under HKCU.
3. Registers Windows Search: Start Menu + Desktop shortcut `Blood IDM` (AUMID `BloodIDM.App`, keywords), HKLM App Paths `BloodIDM.exe`, HKLM AppUserModelId, via `scripts\windows-search-register.ps1`.
4. Ensures .NET 10 Desktop Runtime (`scripts\ensure-dotnet10.ps1`).
5. Optional autostart task (default off): HKCU Run `BloodIDM` -> `BloodIDM-Shell.exe --minimized`.

## Uninstall
Settings > Apps > Blood IDM, or `{app}\unins000.exe`. Kills host+engine, removes all registry entries, and offers to delete user data (`%LOCALAPPDATA%\BloodIDM`).

## Size
`dist\BloodIDM-Setup-0.4.0.exe` = 6,115,939 B (5.83 MiB). Under the 11.98 MB cap and under the 10 MB target.

See `docs\adr\0005-slim-shell-host.md` for the host/runtime decision and `logs\t2-install-v04.md` for measured sizes/hashes.
