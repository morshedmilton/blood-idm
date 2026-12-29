# T5 — Windows Search launch (v0.4.0)

Status: current-machine fix APPLIED and verified; **v0.4 installer installed and verified** (2026-12-29 06:55 +06:00, 19/19 PASS incl. launch). Fresh-profile/second-user check remains lead/tester-owned.

## Problem (owner report)
"windows search theke search dile chalu hoyna blood idm." On this laptop the v0.3.0 install lived at `D:\Softwares\Blood IDM` with:
- a common Start Menu shortcut `C:\ProgramData\Microsoft\Windows\Start Menu\Programs\Blood IDM.lnk` -> `BloodIDM-Shell.exe`
- a Public Desktop shortcut with the same target
- **no** App Paths entry for `BloodIDM.exe` (HKLM or HKCU)
- **no** explicit Application User Model ID (AUMID); `Get-StartApps` returned the raw exe path as AppID
- no search keywords on the shortcut

## Reproduction and root cause
1. Windows 11 Pro 10.0.26300. `WSearch` + `SearchIndexer` + `SearchHost` running normally.
2. Start Menu search for "blood idm" showed the result `Blood IDM, App`, but a single mouse click on the result did **not** start any `BloodIDM-Shell.exe` process (checked after 6 s). Direct launch of the shortcut via `Start-Process` did start the app, so the target exe/shortcut itself was valid.
3. `Get-StartApps` showed `Blood IDM` with `AppID = D:\Softwares\Blood IDM\BloodIDM-Shell.exe` (path used as app id, no stable AUMID).
4. Windows Search index (ADODB `Provider=Search.CollatorDSO`) contained the Start Menu shortcut `Blood IDM.lnk` but its `System.Link.TargetParsingPath` was empty. The index does **not** match the no-space query against a spaced name: `CONTAINS(System.ItemNameDisplay,'bloodidm')` returned files/folders named `BloodIDM` but not `Blood IDM.lnk`; `CONTAINS(...,'blood AND idm')` matched spaced names.
5. Therefore the registration was incomplete: no AUMID, no App Paths alias, no searchable no-space token. That matches T5's required fix list (proper Start Menu shortcut, App Paths, AUMID, correct target).

## Fix design (v0.4 native host + installer)
Canonical identifiers:
- AUMID: `BloodIDM.App`
- App Paths alias: `BloodIDM.exe` (always this key, regardless of the real host exe filename)
- Start Menu shortcut name: `Blood IDM` (display name unchanged)
- Host exe: final T2 native host (currently placeholder `HOST_EXE`; v0.3 = `BloodIDM-Shell.exe`)

What must exist after install:
1. **Start Menu shortcut** `{autoprograms}\Blood IDM.lnk`
   - target = `{app}\HOST_EXE`, working dir = `{app}`, icon = `{app}\assets\bloodidm.ico` (or `ui\assets\icon.ico` fallback)
   - shortcut property `System.AppUserModel.ID` = `BloodIDM.App`
   - shortcut property `System.Keywords` = `BloodIDM;Blood IDM;blood idm;download manager` (provides the no-space `bloodidm` alias without renaming the visible shortcut)
2. **Desktop shortcut** `{autodesktop}\Blood IDM.lnk` with the same target, icon, working dir and AUMID.
3. **App Paths** (HKLM, per-machine installer is elevated):
   - `HKLM\Software\Microsoft\Windows\CurrentVersion\App Paths\BloodIDM.exe\` default = `{app}\HOST_EXE`
   - same key value `Path` = `{app}`
4. **AppUserModelId registration** (HKLM):
   - `HKLM\Software\Classes\AppUserModelId\BloodIDM.App\DisplayName` = `Blood IDM`
   - `...\IconUri` = `{app}\assets\bloodidm.ico`

### Inno Setup 6 patch for the v0.4 installer
Inno Setup 6 supports `AppUserModelID` in `[Icons]` (verified in the locally installed `ISetup.chm`, topic_iconssection: "Specifies the Windows 7 (or later) Application User Model ID for the shortcut"). Replace `HOST_EXE` with the final native host filename.

```ini
[Icons]
Name: "{autoprograms}\Blood IDM"; Filename: "{app}\HOST_EXE"; IconFilename: "{app}\assets\bloodidm.ico"; WorkingDir: "{app}"; AppUserModelID: "BloodIDM.App"
Name: "{autodesktop}\Blood IDM"; Filename: "{app}\HOST_EXE"; IconFilename: "{app}\assets\bloodidm.ico"; WorkingDir: "{app}"; AppUserModelID: "BloodIDM.App"

[Registry]
Root: HKLM; Subkey: "Software\Microsoft\Windows\CurrentVersion\App Paths\BloodIDM.exe"; ValueName: ""; ValueType: string; ValueData: "{app}\HOST_EXE"; Flags: uninsdeletekey
Root: HKLM; Subkey: "Software\Microsoft\Windows\CurrentVersion\App Paths\BloodIDM.exe"; ValueName: "Path"; ValueType: string; ValueData: "{app}"
Root: HKLM; Subkey: "Software\Classes\AppUserModelId\BloodIDM.App"; ValueName: "DisplayName"; ValueType: string; ValueData: "Blood IDM"; Flags: uninsdeletekey
Root: HKLM; Subkey: "Software\Classes\AppUserModelId\BloodIDM.App"; ValueName: "IconUri"; ValueType: string; ValueData: "{app}\assets\bloodidm.ico"
```

Notes:
- `ValueName: ""` writes the default value (confirmed in `topic_registrysection.htm`: "If this is blank, it will modify the Default value").
- Both scripts self-relaunch under 64-bit Windows PowerShell when started from a 32-bit process (e.g. 32-bit Inno Setup), so `HKLM\Software\Classes` and `App Paths` are written to the real 64-bit registry view, not `Wow6432Node`. Tested by invoking them through `C:\Windows\SysWOW64\WindowsPowerShell\v1.0\powershell.exe`: exit 0 and all checks PASS.
- `AppUserModelID` on `[Icons]` does **not** set `System.Keywords`. The current-machine fix applied AUMID + App Paths + keywords together; whether AUMID + App Paths alone suffice for the no-space `bloodidm` query was not isolated. Therefore the installer should also apply the keywords: bundle the small script and run it at the end of setup (it is idempotent; recreates the same shortcut with AUMID+keywords and writes the same registry keys). Add:

```ini
[Files]
Source: "..\scripts\windows-search-register.ps1"; DestDir: "{app}\scripts"; Flags: ignoreversion

[Run]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\scripts\windows-search-register.ps1"" -ExePath ""{app}\HOST_EXE"" -Scope AllUsers"; Flags: runhidden waituntilterminated 64bit; StatusMsg: "Registering Blood IDM for Windows Search..."
```

(If size-team prefers no PowerShell call, keep the Inno `[Icons]` AppUserModelID + `[Registry]` entries and verify both queries on a fresh profile; add keywords if `bloodidm` fails there.)
- Keep the installer's shortcut name exactly `Blood IDM` so it replaces the v0.3 shortcut instead of creating a duplicate.
- If the host exe later changes name, only `HOST_EXE` in the patch changes; App Paths key stays `BloodIDM.exe` and AUMID stays `BloodIDM.App`.

## Scripts (current-machine repair / fresh-profile verification)
- `scripts/windows-search-register.ps1`
  - creates/updates Start Menu shortcut (and existing Desktop shortcut) with target, icon, working dir, AUMID, keywords
  - writes App Paths + AppUserModelId registry keys
  - parameters: `-ExePath` (auto-detected from existing App Paths or common install dirs), `-Scope Auto|AllUsers|CurrentUser` (Auto = AllUsers when elevated), `-ShortcutName`, `-AppUserModelId`, `-AppPathsName`, `-Unregister`
  - idempotent; `-Unregister` removes only the Start Menu shortcut + App Paths key + AppUserModelId key for the chosen scope (desktop shortcut is left in place)
- `scripts/windows-search-test.ps1`
  - verifies shortcut target/working dir/icon/AUMID/keywords, App Paths, AppUserModelId, `Get-StartApps`, index presence, query token coverage for both `blood idm` and `bloodidm`, and with `-LaunchTest` launches the shortcut and waits for a window
  - exits 1 on any failure; output is PASS/FAIL lines

Example (current install, elevated):
```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\windows-search-register.ps1 -ExePath "D:\Softwares\Blood IDM\BloodIDM-Shell.exe" -Scope AllUsers
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\windows-search-test.ps1 -ExePath "D:\Softwares\Blood IDM\BloodIDM-Shell.exe" -Scope AllUsers -LaunchTest
```

Fresh v0.4 install verification (after size-team build; auto-detects host from App Paths):
```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\windows-search-test.ps1 -Scope AllUsers -LaunchTest
```

## Current-machine changes applied (reversible)
Applied 2026-12-29 ~04:55 +06:00 to the existing v0.3.0 install (no unrelated settings touched):
- Start Menu shortcut `C:\ProgramData\Microsoft\Windows\Start Menu\Programs\Blood IDM.lnk`: target `D:\Softwares\Blood IDM\BloodIDM-Shell.exe`, working dir `D:\Softwares\Blood IDM`, icon `D:\Softwares\Blood IDM\assets\bloodidm.ico,0`, AUMID `BloodIDM.App`, keywords `BloodIDM;Blood IDM;blood idm;download manager`.
- Public Desktop shortcut `C:\Users\Public\Desktop\Blood IDM.lnk`: same target/icon/AUMID/keywords (description updated).
- `HKLM\Software\Microsoft\Windows\CurrentVersion\App Paths\BloodIDM.exe`: default = host exe, `Path` = install dir.
- `HKLM\Software\Classes\AppUserModelId\BloodIDM.App`: `DisplayName` = `Blood IDM`, `IconUri` = `D:\Softwares\Blood IDM\assets\bloodidm.ico`.
- `Get-StartApps` now reports `Blood IDM` / AppID `BloodIDM.App` (was the raw exe path).

## Verification (on this machine)
See `logs/t5-windows-search.md` for timestamps, commands, raw outputs and PIDs.
- Before fix: Start search "blood idm" -> result click did not launch.
- After fix, Start Menu UI (Windows 11 Search):
  - "blood idm" + mouse click -> `BloodIDM-Shell.exe` window "Blood IDM" launched (PID 39724 at 05:01:34).
  - "blood idm" + Enter -> launched (PID 32588 at 05:00:04).
  - "bloodidm" + Enter -> launched (PID 32968 at 04:58:28).
  - "bloodidm" + mouse click -> launched (PID 14492 at 05:02:44).
- `Start-Process BloodIDM` (App Paths/ShellExecute) -> launched (PID 38072, window "Blood IDM").
- `scripts/windows-search-test.ps1 -LaunchTest`: 19 PASS / 0 FAIL (shortcut fields, AUMID, keywords, App Paths, AppUserModelId, Get-StartApps, index presence, launch + window).
- Unregister then re-register cycle: after unregister shortcut/App Paths/AUMID checks FAIL as expected (6 failures; Get-StartApps cache briefly stale); after re-register all checks PASS again.

## Remaining / handoff
- [ ] size-team applies Inno patch to v0.4 installer with final `HOST_EXE`; then run `scripts\windows-search-test.ps1 -Scope AllUsers -LaunchTest` against the installed v0.4 build (new install/fresh profile).
- [ ] fresh-profile / second-user verification of "blood idm" + "bloodidm" in Windows Search (current evidence is on the existing user profile only).
- [ ] current-machine change is to the v0.3.0 install; it will be replaced by the v0.4 install (which must carry the same registration).
- Note: `bloodidm` no-space matching relied on AUMID + App Paths (+ keywords) and was verified on Windows 11 Pro build 26300; other Windows builds may weight app search differently, hence test on fresh profile/VM.


## 8. v0.4 installer integration verified (2026-12-29 06:55 +06:00)
- Build: `dist\BloodIDM-Setup-0.4.0.exe` 6,115,939 B, sha256 `dda18a7139a57ea5b4af269bd2c9561745ff007a7f80bfe56441eb1d37b75ebb`; installer `installer\bloodidm-v04.iss` (built by lead, host `BloodIDM-Shell.exe` 1,995,051 B).
- The iss contains the T5 wiring: `[Icons] AppUserModelID: "BloodIDM.App"` on both shortcuts; HKLM `App Paths\BloodIDM.exe` default + `Path`; HKLM `Software\Classes\AppUserModelId\BloodIDM.App` DisplayName/IconUri; post-install `[Run]` `{app}\scripts\windows-search-register.ps1 -ExePath "{app}\BloodIDM-Shell.exe" -Scope AllUsers` with `runhidden waituntilterminated 64bit`.
- Installed silently to `D:\Softwares\Blood IDM` with the normal user environment; installer log: post-install script **exit code 0**; host installed 1,995,051 B; no error dialogs.
- `scripts\windows-search-test.ps1 -Scope AllUsers -LaunchTest` on installed v0.4: **19 PASS / 0 FAIL**, launch produced `BloodIDM-Shell.exe` with window `Blood IDM` (PID 27664); `Get-StartApps` -> `Blood IDM` / AppID `BloodIDM.App`.
- Important test-harness finding (not a product bug): launching Setup from a Node harness with `process.env` unset (empty environment) makes Inno's `[Run]` child lack `ProgramData` / `PUBLIC`, and the register script then fails. Normal Explorer/PowerShell launch of the installer has the standard environment and passed. Do not validate installers with a stripped environment.
- Two script fixes came out of that investigation and are in the repo (commit e5c9e0c + next commit): PROPVARIANT reader accepts both `VT_LPWSTR` and `VT_BSTR` (Inno `[Icons] AppUserModelID` writes the AUMID as `VT_BSTR`, which our first reader did not read); paths use `[Environment]::GetFolderPath(...)` instead of relying on `$env:ProgramData`/`$env:PUBLIC`, with 64-bit self-relaunch for 32-bit setup callers.
- The currently built dist uses the earlier repo script (hash `5BEB52CEEEAAD2CCE33554CC3BB284C9E654B21506A6AC6DE2FC4D4E02A7393E`), which passed in a normal environment. Rebuild dist to embed the latest script (hash `EC4C816A...`) for the env/reader robustness.
- Remaining: fresh-profile / second-user check of both search queries (lead/tester); optional rebuild of dist with the latest `windows-search-register.ps1`.
