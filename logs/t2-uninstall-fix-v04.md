# T2/T6 — safe silent uninstall fix (lead, final artifact d62f14b1)

- Date: 2026-12-29 09:05-09:28 (Asia/Dhaka).
- Artifact: `dist/BloodIDM-Setup-0.4.0.exe` — **6,118,214 B**, SHA-256 `d62f14b12adf8e0cb3d77ab197a35b552e41e427fe74f8330295b325ae48eef5`; inner `build/BloodIDM-Setup-0.4.0-inner.exe` 6,111,030 B.
- Bug found while closing the uninstall test gap: `installer/bloodidm-v04.iss` `CurUninstallStepChanged` used `SuppressibleMsgBox(..., MB_YESNO or MB_DEFBUTTON1, IDYES)`. Inno Setup returns the 4th `DefButton` argument in silent mode, so `/VERYSILENT /SUPPRESSMSGBOXES` deleted `%LOCALAPPDATA%\BloodIDM` (settings, download list, partial downloads) without asking. Confirmed live: old installed uninstaller removed the data directory.
- Fix: `installer/bloodidm-v04.iss` now uses `MB_DEFBUTTON2, IDNO`. Interactive uninstall still asks, now defaulting to No; silent uninstall returns No and keeps user data.

## Verification on fixed build
- Pure inner install (normal PowerShell environment): exit 0; installed at default `<ProgramFiles>\Blood IDM`; T5 Windows Search `-Scope AllUsers` -> 0 failures.
- Wrapper install `dist\BloodIDM-Setup-0.4.0.exe` elevated shell, `/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP-`: exit 0; installed script SHA-256 `5076542d0b1100c19edd36e713b4c8c3872aa6d91071099884aac2d422dc6237` matches repo.
- Launched installed app once: created `%LOCALAPPDATA%\BloodIDM` with `tmp`, `WebView2`, `api.json`, `shell.log`.
- Silent uninstall of fixed build: `unins000.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART` -> exit 0.
  - User data preserved: `%LOCALAPPDATA%\BloodIDM` still has `tmp, WebView2, api.json, shell.log`.
  - App dir removed; Start Menu shortcut removed; `HKLM ... App Paths\BloodIDM.exe` removed; `AppUserModelId\BloodIDM.App` removed; no BloodIDM processes left.
- Reinstalled final build via wrapper: exit 0. T5 `windows-search-test.ps1 -Scope AllUsers -LaunchTest` -> **RESULT: 0 failure(s)** (19/19, launch PID 25796 window "Blood IDM"). Installed register script hash matches repo.

## Units
- Installer final hash supersedes `2e625e90...` (6,118,206 B) which had the silent-uninstall data deletion behaviour.
- Installer payload is still framework-dependent .NET 10 host + system Evergreen WebView2; no runtime bundled; size cap PASS.
- Logs written before this fix (tester/verifier/t2-install/t4/t6) describe the older artifact; this file and the updated final report/release notes are authoritative for the final artifact.