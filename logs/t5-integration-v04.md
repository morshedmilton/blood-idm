# T5 — Windows Search integration in v0.4 installer (size-team handoff)

Date: 2026-12-29. Owner task: T5 (app-team fix, committed 0dfc16c + e5c9e0c; docs\t5-windows-search.md).

## What the v0.4 installer wires (installer\bloodidm-v04.iss, built by lead)
- Start Menu + Desktop shortcut `Blood IDM` -> `{app}\BloodIDM-Shell.exe`, icon `{app}\assets\bloodidm.ico`, `AppUserModelID: BloodIDM.App`.
- HKLM `Software\Microsoft\Windows\CurrentVersion\App Paths\BloodIDM.exe`: default = host exe, `Path` = install dir.
- HKLM `Software\Classes\AppUserModelId\BloodIDM.App`: `DisplayName` = `Blood IDM`, `IconUri` = `{app}\assets\bloodidm.ico`.
- Post-install `[Run]`: `scripts\windows-search-register.ps1 -ExePath {app}\BloodIDM-Shell.exe -Scope AllUsers` (adds System.Keywords `BloodIDM;Blood IDM;blood idm;download manager` and re-applies the same keys; idempotent, tested by app-team 19/19 PASS on current machine).
- NMH manifests: Chrome + Edge (`com.bloodidm.nmh.chrome.json`) and Firefox (`com.bloodidm.nmh.firefox.json`) under HKCU, written at ssPostInstall pointing to `{app}\blood-nmh.exe` (engine.start build, commit e4139c3).
- Autostart task (default off): HKCU Run `BloodIDM` -> `BloodIDM-Shell.exe --minimized`.

## Verification status
- Current-machine registration (v0.3 install) verified by app-team: both `blood idm` and `bloodidm` launch via Start search (click + Enter), 19/19 PASS (docs\t5-windows-search.md, logs\t5-windows-search.md).
- v0.4 installer: registration lines are present and use the final host exe name `BloodIDM-Shell.exe`; App Paths alias stays `BloodIDM.exe`, AUMID stays `BloodIDM.App`.
- Fresh-profile / second-user verification of both search queries: pending (lead-owned; run `scripts\windows-search-test.ps1 -Scope AllUsers -LaunchTest` after a v0.4 install).

## Handoff to app-team
Final HOST_EXE = `BloodIDM-Shell.exe` (unchanged name). Installer = `installer\bloodidm-v04.iss`, built artifact `dist\BloodIDM-Setup-0.4.0.exe` (6,115,939 B, sha256 dda18a7139a57ea5b4af269bd2c9561745ff007a7f80bfe56441eb1d37b75ebb).

## Verification update (app-team, 2026-12-29 ~07:00)
- Installed dist\BloodIDM-Setup-0.4.0.exe in normal user env: post-install windows-search-register.ps1 exit code 0.
- scripts\windows-search-test.ps1 -Scope AllUsers -LaunchTest -> 19 PASS / 0 FAIL on the installed host (1,995,051 B, window 'Blood IDM'). T5 GREEN on v0.4.
- Notes for future runs: (1) launching Setup via Node spawnSync with empty process.env makes Inno [Run] children lack ProgramData/PUBLIC -> script fails; normal environment passes. (2) Inno [Icons] AppUserModelID writes VT_BSTR; app-team reader fix in commit 60aec26. (3) Current dist packages the e5c9e0c script (works in normal env); rebuild to embed latest repo script when lead rebuilds.
