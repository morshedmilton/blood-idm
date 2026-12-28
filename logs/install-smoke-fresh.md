# Blood IDM - fresh Windows profile default-path install / engine / uninstall smoke (FINAL INSTALLER)

- Started (UTC): 2026-12-27T23:24:44.4763263Z; finished (UTC): 2026-12-27T23:24:58.0017464Z
- Host: DESKTOP-83D0CKH; operator: DESKTOP-83D0CKH\morsh
- Installer: C:\ProgramData\blood-fresh-7d5883\Setup.exe - bytes=48542908, SHA-256 e68b30b5486d01eb4a5be5de118c8e78fe3cea7408c816507519e408060e5fd7
- Isolation: temporary local admin user + scheduled task (LogonType Password, RunLevel Highest); user BloodFreshTmp7d5883 (SID S-1-5-21-348888795-2965151470-1904744919-1011)
- Overall: **PASS** - all actor checks green, installed binaries match build/, orchestrator checks green

## What was executed as the fresh user

1. Create temporary local admin user; profile absent before first logon.
2. Register + start scheduled task RunLevel Highest (LogonType Password) running powershell.exe -File install-fresh.ps1 -Role Actor; password generated in memory, never logged.
3. Silent install: Setup.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP- /LOG=%TEMP%\blood-install.log
4. Verify installed files/hashes, shortcuts, HKCU native-host keys, uninstall key.
5. Start engine: BloodIDM.exe --ui <install dir>\ui ; wait ready line + %LOCALAPPDATA%\BloodIDM\api.json.
6. GET http://127.0.0.1:<port>/ui/ ; POST http://127.0.0.1:<port>/rpc with Authorization: Bearer <redacted> ping body; also no-token request expecting 401.
7. Stop engine; silent uninstall unins000.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART ; wait for app dir removal; check shortcuts, HKCU keys, uninstall key.
8. Cleanup: unregister task, remove user, wait profile unload, remove workdir.

## Actor results

| Check | Result | Detail |
|---|---|---|
| actor.fresh-identity | PASS | user=BloodFreshTmp7d5883 profile=C:\Users\BloodFreshTmp7d5883 localAppData=C:\Users\BloodFreshTmp7d5883\AppData\Local |
| actor.elevated-admin | PASS | isAdmin=True |
| actor.fresh-no-prior-appdata | PASS | LOCALAPPDATA\BloodIDM existed=False |
| install.exit-code-0 | PASS | exit=0 |
| install.log-succeeded | PASS | log=C:\Users\BloodFreshTmp7d5883\AppData\Local\Temp\blood-install.log bytes=32799 |
| install.app-dir-exists | PASS | appDir=C:\Program Files\Blood IDM |
| files.required-present | PASS | present=10/10 missing= |
| files.no-ui-shell-dev-folder | PASS | ui\shell present=False |
| manifests.point-to-installed-nmh | PASS | chrome=C:\Program Files\Blood IDM\blood-nmh.exe firefox=C:\Program Files\Blood IDM\blood-nmh.exe |
| shortcuts.desktop-target | PASS | C:\Users\Public\Desktop\Blood IDM.lnk -> C:\Program Files\Blood IDM\BloodIDM-Shell.exe |
| shortcuts.start-menu-target | PASS | C:\ProgramData\Microsoft\Windows\Start Menu\Programs\Blood IDM.lnk -> C:\Program Files\Blood IDM\BloodIDM-Shell.exe |
| hkcu.chrome-native-host | PASS | value=C:\Program Files\Blood IDM\nmh\manifests\com.bloodidm.nmh.chrome.json expected=C:\Program Files\Blood IDM\nmh\manifests\com.bloodidm.nmh.chrome.json |
| hkcu.firefox-native-host | PASS | value=C:\Program Files\Blood IDM\nmh\manifests\com.bloodidm.nmh.firefox.json expected=C:\Program Files\Blood IDM\nmh\manifests\com.bloodidm.nmh.firefox.json |
| uninstall-key.present-0.2.0 | PASS | DisplayVersion=0.2.0 InstallLocation=C:\Program Files\Blood IDM\ |
| engine.api-json-written | PASS | path=C:\Users\BloodFreshTmp7d5883\AppData\Local\BloodIDM\api.json |
| engine.descriptor-pid-matches | PASS | descriptor pid=74184 started pid=74184 port=49847 |
| engine.descriptor-version-and-token | PASS | version=1 tokenLength=64 |
| engine.ready-line | PASS | stdout=Blood IDM ready at http://127.0.0.1:49847/ui/ |
| engine.still-running | PASS | HasExited=False |
| http.ui-get-200 | PASS | GET /ui/ -> HTTP 200, 10377 bytes |
| rpc.ping-ok-true | PASS | POST /rpc ping -> HTTP 200 body={"jsonrpc":"2.0","id":1,"result":{"ok":true,"engine":"1.0.0"}} |
| rpc.without-token-401 | PASS | POST /rpc without Authorization -> HTTP 401 |
| shell.exe-present-with-hash | PASS | C:\Program Files\Blood IDM\BloodIDM-Shell.exe bytes=50111195 sha256=1a73edac8b5a1c7c22d56e242e687f792a88fdd95b185ba4cc9e69cc66d1d8b9 |
| engine.stopped-after-test | PASS | pid=74184 stillAlive=False |
| uninstall.app-dir-removed | PASS | appDir exists=False |
| uninstall.desktop-shortcut-removed | PASS | C:\Users\Public\Desktop\Blood IDM.lnk exists=False |
| uninstall.start-menu-shortcut-removed | PASS | C:\ProgramData\Microsoft\Windows\Start Menu\Programs\Blood IDM.lnk exists=False |
| uninstall.hkcu-chrome-key-removed | PASS | keyExists=False value= |
| uninstall.hkcu-firefox-key-removed | PASS | keyExists=False value= |
| uninstall.uninstall-key-removed | PASS | key=HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\{33736BFC-484A-4C7C-9A26-8F67C83942F9}_is1 exists=False |

## Engine / HTTP / RPC

- Engine pid=74184, descriptor pid=74184, port=49847, descriptor version=1, token length=64 (value redacted)
- Ready line: Blood IDM ready at http://127.0.0.1:49847/ui/
- GET /ui/: HTTP 200, 10377 bytes
- POST /rpc ping Bearer token: HTTP 200 body={"jsonrpc":"2.0","id":1,"result":{"ok":true,"engine":"1.0.0"}}
- POST /rpc ping without token: HTTP 401
- Shell exe: installed SHA-256 verified by actor check hash.installed-BloodIDM-Shell.exe-matches-build (1a73edac8b5a1c7c22d56e242e687f792a88fdd95b185ba4cc9e69cc66d1d8b9); bytes from build/BloodIDM-Shell.exe 50111195
- Engine stopped after test: True

## Cleanup + post-state (orchestrator)

- Temp user BloodFreshTmp7d5883 removed; profile C:\Users\BloodFreshTmp7d5883 removed; task removed; workdir removed
- [CORRECTION 2026-12-28] The line above is the orchestrator's own cleanup check; an independent check (`Get-LocalUser`) later found leftover `BloodFreshTmp*` local users/profiles remain Loaded=True (410684, 7d5883, 8a79f8, c5244d). Treat temp-profile cleanup as partial (admin logoff/removal needed); app dir, shortcuts, HKCU/HKLM keys were verified removed.
- App dir absent=True; Public Desktop shortcut absent=True; Public Start Menu shortcut absent=True; HKLM uninstall key absent=True
- Current user HKCU unchanged: Chrome=E:\! Don't Sleep\Blood IDM\mh\manifests\com.bloodidm.nmh.chrome.json; Firefox=E:\! Don't Sleep\Blood IDM\mh\manifests\com.bloodidm.nmh.firefox.json

## Build-hash reconciliation

- Installed (fresh run): BloodIDM.exe=b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9, BloodIDM-Shell.exe=1a73edac8b5a1c7c22d56e242e687f792a88fdd95b185ba4cc9e69cc66d1d8b9, blood-nmh.exe=1312919baab2e59bfeb874fe001a8100b50c5176272c6f27a38f93919d2d5cda, unins000.exe=8a6b99885e51736bacc06dbef9dac66e1395b0774174e20af1ae3a3ce1f1ab4a, ui\index.html=bf6e62b61baa1ce8535644b013f8b51ec11119768ba8a18417132c4c4cc63d34, ui\assets\icon.ico=08404bfaa0b785dc681e2fa8da293bff1ec681aeb24fa9941c7c885ea802daba, nmh\manifests\com.bloodidm.nmh.chrome.json=7f6c2b80c4a67840e5fb3f5e2a05daeb6ea850ad27a6a1e9ed0914aa1cc13436, nmh\manifests\com.bloodidm.nmh.firefox.json=5f637aeb2491e43479cb645ef63ee45dccbe6c17fc03ec83353aa77c29e14f7c, README.md=d0efad1f722175368e2d2740faaee6c685cef0b60598dd2f0eee2305ed8c7f23, LICENSE=cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30
- build/: b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9 / 1a73edac8b5a1c7c22d56e242e687f792a88fdd95b185ba4cc9e69cc66d1d8b9 / 1312919baab2e59bfeb874fe001a8100b50c5176272c6f27a38f93919d2d5cda
- Installed == build/ for all three binaries; installer SHA-256 e68b30b5486d01eb4a5be5de118c8e78fe3cea7408c816507519e408060e5fd7.

## Limitations

- Not a fresh VM; temporary local admin account on the same host gives a new empty profile but shares machine state (Program Files, HKLM, runtimes).
- Actor runs through a non-interactive scheduled task; shell GUI not launched; shell executable verified by installed hash and shortcut target.
- Installer unsigned; no code-signing validation performed.
- Cleanup limitation: scheduled-task logoff does not unload temp profiles (Loaded=True); leftover temp users/profiles require logoff + Remove-CimInstance or reboot. Not a product defect.
