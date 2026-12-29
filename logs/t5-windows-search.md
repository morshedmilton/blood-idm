# T5 — Windows Search: evidence log (app-team)

Machine: Windows 11 Pro 10.0.26300 (build 26300), user `desktop-83d0ckh\morsh` (elevated PowerShell), date 2026-12-29 (+06:00).
Installed v0.3.0 app: `D:\Softwares\Blood IDM\BloodIDM-Shell.exe` (50,114,779 B), engine `BloodIDM.exe`.

## 1. Initial state (03:58–04:20 +06:00)
Commands (PowerShell):
```powershell
Get-ChildItem "$env:APPDATA\Microsoft\Windows\Start Menu\Programs","$env:ProgramData\Microsoft\Windows\Start Menu\Programs","$env:USERPROFILE\Desktop","$env:PUBLIC\Desktop" -Recurse -Filter *.lnk | Where Name -match 'Blood|IDM'
Get-ItemProperty 'HKLM:\Software\Microsoft\Windows\CurrentVersion\App Paths\BloodIDM.exe'
Get-StartApps | Where Name -match 'Blood'
```
Findings:
- Start Menu shortcut: `C:\ProgramData\Microsoft\Windows\Start Menu\Programs\Blood IDM.lnk` -> `D:\Softwares\Blood IDM\BloodIDM-Shell.exe`, icon `D:\Softwares\Blood IDM\assets\bloodidm.ico,0`, working dir `D:\Softwares\Blood IDM`, attributes `Archive, NotContentIndexed`, created 12/29/2026 3:12:57 AM (v0.3.0 install).
- Desktop shortcut: `C:\Users\Public\Desktop\Blood IDM.lnk` -> same target/icon, attributes `Archive` only.
- App Paths (HKLM and HKCU): absent.
- `Get-StartApps`: `Name=Blood IDM; AppID=D:\Softwares\Blood IDM\BloodIDM-Shell.exe` (no AUMID -> path used as AppID).
- `WSearch` Running (Automatic delayed), `SearchIndexer` PID 11780, `SearchHost` PID 13360.
- Windows Search index (ADODB `Provider=Search.CollatorDSO;Extended Properties='Application=Windows';`):
  - `SELECT System.ItemNameDisplay, System.ItemPathDisplay, System.Link.TargetParsingPath FROM SystemIndex WHERE System.ItemNameDisplay LIKE '%Blood%' AND System.ItemPathDisplay LIKE '%Start Menu%'` ->
    `Blood IDM.lnk | C:\ProgramData\Microsoft\Windows\Start Menu\Programs\Blood IDM.lnk | TARGET=` (TargetParsingPath empty).
  - `SELECT ... WHERE System.ItemPathDisplay LIKE '%Blood IDM.lnk%'` also returned Public Desktop shortcut with `TARGET=D:\Softwares\Blood IDM\BloodIDM-Shell.exe`.
- Query tokenization test:
  - `CONTAINS(System.ItemNameDisplay,'bloodidm')` -> `BloodIDM` (Downloads folder), `BloodIDM-Extension-Chrome-v0.3.0`, `workspace.json.bak-pre-bloodidm`; **not** `Blood IDM.lnk`.
  - `CONTAINS(System.ItemNameDisplay,'blood AND idm')` -> matches spaced `blood_idm_*` names, **not** `BloodIDM` (camel-case is not split).
  - `System.ItemNameDisplay LIKE 'blood idm%'` -> `Blood IDM.lnk` (Start Menu + Public Desktop).

## 2. Reproduction in Start Menu UI (Windows 11)
- 04:10–04:12 +06:00: opened Start, typed `blood idm`. Snapshot showed `option "Blood IDM, App, Press right to view options"` at (695,333), `button "Open"` at (1026,519). Clicked the result at (695,333); waited 6 s; `Get-Process | Where ProcessName -match 'Blood'` -> none. **Click on the search result did not launch the app.**
- Direct launch check: `Start-Process -FilePath 'C:\ProgramData\Microsoft\Windows\Start Menu\Programs\Blood IDM.lnk'` -> launched `BloodIDM-Shell.exe` PID 3088 (window "Blood IDM") and `BloodIDM.exe` PID 33668 at 04:12:26. So shortcut target was valid; search activation was the failure.
- 04:22:47 +06:00: Start -> typed `blood idm` -> Enter launched `BloodIDM-Shell.exe` PID 34564 (window "Blood IDM"), `BloodIDM.exe` PID 18328. (Enter path worked even before registration.)
- `limit`: opening Start/Snapshot sometimes timed out during this window (other agents were using desktop automation); UI tests were done in short slots and desktop was released afterward.

## 3. Current-machine fix (applied ~04:55 +06:00)
Command:
```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\windows-search-register.ps1 -ExePath "D:\Softwares\Blood IDM\BloodIDM-Shell.exe" -Scope AllUsers
```
Output:
```
registered scope=AllUsers
exe=D:\Softwares\Blood IDM\BloodIDM-Shell.exe
shortcut=C:\ProgramData\Microsoft\Windows\Start Menu\Programs\Blood IDM.lnk
aumid=BloodIDM.App
appPaths=HKLM:\Software\Microsoft\Windows\CurrentVersion\App Paths\BloodIDM.exe
```
State after:
- Start Menu shortcut: target `D:\Softwares\Blood IDM\BloodIDM-Shell.exe`, working dir `D:\Softwares\Blood IDM`, icon `D:\Softwares\Blood IDM\assets\bloodidm.ico,0`, description `Blood IDM download manager`, AUMID `BloodIDM.App`, keywords `BloodIDM;Blood IDM;blood idm;download manager` (read back via IPropertyStore).
- Public Desktop shortcut: same target/icon/AUMID/keywords.
- `HKLM\Software\Microsoft\Windows\CurrentVersion\App Paths\BloodIDM.exe`: default = `D:\Softwares\Blood IDM\BloodIDM-Shell.exe`, `Path` = `D:\Softwares\Blood IDM`.
- `HKLM\Software\Classes\AppUserModelId\BloodIDM.App`: `DisplayName` = `Blood IDM`, `IconUri` = `D:\Softwares\Blood IDM\assets\bloodidm.ico`.
- `Get-StartApps`: `Name=Blood IDM; AppID=BloodIDM.App`.

## 4. Verification after fix
### 4.1 Script checks
`powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\windows-search-test.ps1 -ExePath "D:\Softwares\Blood IDM\BloodIDM-Shell.exe" -Scope AllUsers -LaunchTest`
```
PASS  scope — AllUsers
PASS  exe exists — D:\Softwares\Blood IDM\BloodIDM-Shell.exe
PASS  Start Menu shortcut exists — C:\ProgramData\Microsoft\Windows\Start Menu\Programs\Blood IDM.lnk
PASS  shortcut target — D:\Softwares\Blood IDM\BloodIDM-Shell.exe
PASS  shortcut working dir — D:\Softwares\Blood IDM
PASS  shortcut icon exists — D:\Softwares\Blood IDM\assets\bloodidm.ico
PASS  shortcut AUMID — BloodIDM.App
PASS  shortcut search keywords — BloodIDM;Blood IDM;blood idm;download manager
PASS  App Paths default — D:\Softwares\Blood IDM\BloodIDM-Shell.exe
PASS  App Paths Path — D:\Softwares\Blood IDM
PASS  AppUserModelId DisplayName — Blood IDM
PASS  AppUserModelId IconUri exists — D:\Softwares\Blood IDM\assets\bloodidm.ico
PASS  Get-StartApps lists Blood IDM — Blood IDM / BloodIDM.App
PASS  query token "blood idm" — Blood IDM
PASS  query token "bloodidm" — name/AUMID/keywords contain bloodidm
PASS  shortcut present in Windows Search index — C:\ProgramData\Microsoft\Windows\Start Menu\Programs\Blood IDM.lnk
PASS  shortcut target exists — D:\Softwares\Blood IDM\BloodIDM-Shell.exe
PASS  launch via shortcut produced process — pid(s): 39076
PASS  launched host has a window — Blood IDM
RESULT: 0 failure(s)
```

### 4.2 Unregister / re-register cycle
- `windows-search-register.ps1 -Unregister -Scope AllUsers` removed the Start Menu shortcut, App Paths key and AppUserModelId key.
- `windows-search-test.ps1` then: 6 expected failures (shortcut exists, App Paths default/Path, AppUserModelId DisplayName/IconUri, index) -> `RESULT: 6 failure(s)`, exit 1. (`Get-StartApps` briefly still returned the cached BloodIDM.App entry right after removal; cache cleared on re-register.)
- Re-register -> full test again `RESULT: 0 failure(s)`.
=> script is idempotent and reversible.

### 4.3 Start Menu UI after fix (click + Enter)
- 04:58:28 +06:00: Start -> typed `bloodidm` -> Enter -> `BloodIDM-Shell.exe` PID 32968, window title "Blood IDM".
- 05:00:04 +06:00: Start -> typed `blood idm` -> Enter -> `BloodIDM-Shell.exe` PID 32588, window title "Blood IDM".
- 05:01:34 +06:00: Start -> typed `blood idm` -> single mouse click on result at (695,333) -> `BloodIDM-Shell.exe` PID 39724, window title "Blood IDM". (Same click action failed before registration — see section 2.)
- 05:02:44 +06:00: Start -> typed `bloodidm` -> single mouse click on result at (695,333) -> `BloodIDM-Shell.exe` PID 14492, window title "Blood IDM".
Host processes were closed after each test (CloseMainWindow, then Stop-Process for the test-started host); engine process was left untouched when already running from other teams' tests.

### 4.4 App Paths launch
`Start-Process -FilePath 'BloodIDM'` -> `PASS App Paths launch: pid=38072 title=Blood IDM`, closed after check.

## 5. Integration with v0.4 installer (size-team)
- Exact Inno Setup 6 patch sent to size-team (see docs/t5-windows-search.md): `[Icons] AppUserModelID: "BloodIDM.App"` on Start Menu + Desktop shortcuts; HKLM App Paths `BloodIDM.exe` default/Path; HKLM `Software\Classes\AppUserModelId\BloodIDM.App` DisplayName/IconUri. `HOST_EXE` = size-team's final native host filename.
- Inno Setup local help confirmed: `AppUserModelID` parameter exists on `[Icons]`; blank `ValueName` writes the default registry value.
- Pending: size-team builds v0.4 installer; then run `windows-search-test.ps1 -Scope AllUsers -LaunchTest` against the installed v0.4 host path (auto-detected from App Paths). Fresh-profile test still required.

## 6. Files changed by app-team
- `scripts/windows-search-register.ps1` (new)
- `scripts/windows-search-test.ps1` (new)
- `docs/t5-windows-search.md` (new)
- `logs/t5-windows-search.md` (new)
- heartbeat line appended to `logs/heartbeat-v04.md` (shared file, not committed by app-team).


## 7. 32-bit caller / installer robustness (05:25 +06:00)
- windows-search-register.ps1 and windows-search-test.ps1 now self-relaunch under 64-bit Windows PowerShell when invoked from a 32-bit PowerShell (Inno Setup 6 is commonly 32-bit). This avoids HKLM\Software\Classes redirection to Wow6432Node and restores Get-StartApps availability.
- Test commands via 32-bit host:
  - & "$env:WINDIR\SysWOW64\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File scripts\windows-search-test.ps1 -ExePath "D:\Softwares\Blood IDM\BloodIDM-Shell.exe" -Scope AllUsers -> 16 PASS / 0 FAIL, exit 0 (self-relaunched; Get-StartApps worked).
  - & "$env:WINDIR\SysWOW64\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File scripts\windows-search-register.ps1 -ExePath "D:\Softwares\Blood IDM\BloodIDM-Shell.exe" -Scope AllUsers -> registered scope=AllUsers, exit 0.
  - Follow-up 64-bit windows-search-test.ps1 -> RESULT: 0 failure(s), exit 0.
- Suggested Inno [Run] uses Flags: runhidden waituntilterminated 64bit (Inno Setup 6 docs confirm 64bit Run flag exists) in addition to the scripts' own guard.



## 8. v0.4 installer integration + verification (06:12-06:58 +06:00)
Handoff received from size-team: final HOST_EXE = BloodIDM-Shell.exe; installer installer\bloodidm-v04.iss (built by lead); dist\BloodIDM-Setup-0.4.0.exe = 6,115,939 B, sha256 dda18a7139a57ea5b4af269bd2c9561745ff007a7f80bfe56441eb1d37b75ebb; details logs\t5-integration-v04.md (commit 5fc2625).

iss wiring confirmed by reading installer\bloodidm-v04.iss:
- [Icons] AppUserModelID: "BloodIDM.App" on {autoprograms}\Blood IDM and {autodesktop}\Blood IDM.
- [Registry] HKLM App Paths\BloodIDM.exe default + Path; HKLM Software\Classes\AppUserModelId\BloodIDM.App DisplayName + IconUri.
- [Run] post-install: {sys}\WindowsPowerShell\v1.0\powershell.exe -NoProfile -ExecutionPolicy Bypass -File "{app}\scripts\windows-search-register.ps1" -ExePath "{app}\BloodIDM-Shell.exe" -Scope AllUsers; Flags runhidden waituntilterminated 64bit.

Installed files on test machine:
- Host BloodIDM-Shell.exe became 1,995,051 B (v0.4 host), engine 2,621,440 B, blood-nmh.exe 753,664 B, WebView2Loader.dll 195,440 B, scripts\windows-search-register.ps1 present.
- Installer run 1 (06:15, via Node spawnSync with process.env unset): setup exit 0, but [Run] script exit code 1. Debug findings:
  - Inno [Icons] AppUserModelID does set the shortcut AUMID, but writes it as VT_BSTR; our initial reader only accepted VT_LPWSTR and falsely reported missing AUMID (raw shortcut bytes contained unicode "BloodIDM.App"; Get-StartApps showed BloodIDM.App). Reader fixed in repo script to accept VT_BSTR (vt==8).
  - [Run] child had no ProgramData/PUBLIC env vars because the harness launched Setup with an empty environment; register script failed at Join-Path $env:ProgramData (transcript: "Cannot bind argument to parameter 'Path' because it is null"), before setting keywords -> shortcut had AUMID (from Inno) but no Keywords. This is a test-harness artifact; normal user environment has these variables.
  - Debug [Run] instrumentation (temp copy only) confirmed the exception; script changed in repo to use [Environment]::GetFolderPath('CommonApplicationData') / 'CommonDesktopDirectory' etc.
  - Test harness hardening: launch installers with the normal environment (captured via Get-ChildItem Env:), not an empty process.env.
- Installer run 2 (official dist, normal environment, /DIR=D:\Softwares\Blood IDM): setup exit 0; log line: "Parameters: -NoProfile -ExecutionPolicy Bypass -File "D:\Softwares\Blood IDM\scripts\windows-search-register.ps1" -ExePath "D:\Softwares\Blood IDM\BloodIDM-Shell.exe" -Scope AllUsers" -> "Process exit code: 0".
  - Note: an earlier official install attempt (06:52) returned 5 because old installed engine BloodIDM.exe (PID 43144) was running; stopped only that D:\ process, then install succeeded. Build-path engine processes were left untouched.
- Final registration test on installed v0.4 (06:56):
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\windows-search-test.ps1 -Scope AllUsers -LaunchTest
  ALL 19 PASS / 0 FAIL, exit 0:
  shortcut target D:\Softwares\Blood IDM\BloodIDM-Shell.exe, icon D:\Softwares\Blood IDM\assets\bloodidm.ico, AUMID BloodIDM.App, keywords BloodIDM;Blood IDM;blood idm;download manager, App Paths default/Path, AppUserModelId DisplayName/IconUri, Get-StartApps Blood IDM / BloodIDM.App, index presence, launch via shortcut produced pid 27664 window "Blood IDM".
- Script hash difference: installed dist packaged script = 5BEB52CEEEAAD2CCE33554CC3BB284C9E654B21506A6AC6DE2FC4D4E02A7393E (commit e5c9e0c); latest repo script = EC4C816A7A8A18753BF4E287E14DCE5F55D24BA2805B065CFD223A404E3E2AA9 (VT_BSTR reader + SpecialFolder paths). Dist works in normal env; rebuild recommended to embed latest script.
- Debug temp artifacts removed (temp dirs t5*, T5ElevTest, build\t5-v04-debug-inner.exe, test uninstall entries). Installed app remains registered and tested; no BloodIDM-Shell left running after test.

Remaining: fresh-profile / second-user check of "blood idm" and "bloodidm" (lead/tester); optional dist rebuild with latest script.
