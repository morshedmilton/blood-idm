# Blood IDM - fresh Windows profile default-path install / engine / uninstall smoke (FINAL)

## Actor results

| Check | Result | Detail |
|---|---|---|
| actor.fresh-identity | PASS | user=BloodFreshTmp8a79f8 profile=C:\Users\BloodFreshTmp8a79f8 localAppData=C:\Users\BloodFreshTmp8a79f8\AppData\Local |
| actor.elevated-admin | PASS | isAdmin=True |
| actor.fresh-no-prior-appdata | PASS | LOCALAPPDATA\BloodIDM existed=False |
| install.exit-code-0 | PASS | exit=0 |
| install.log-succeeded | PASS | log=C:\Users\BloodFreshTmp8a79f8\AppData\Local\Temp\blood-install.log bytes=32799 |
| install.app-dir-exists | PASS | appDir=C:\Program Files\Blood IDM |
| files.required-present | PASS | present=10/10 missing= |
| files.no-ui-shell-dev-folder | PASS | ui\shell present=False |
| manifests.point-to-installed-nmh | PASS | chrome=C:\Program Files\Blood IDM\blood-nmh.exe firefox=C:\Program Files\Blood IDM\blood-nmh.exe |
| shortcuts.desktop-target | PASS | C:\Users\Public\Desktop\Blood IDM.lnk -> C:\Program Files\Blood IDM\BloodIDM-Shell.exe |
| shortcuts.start-menu-target | PASS | C:\ProgramData\Microsoft\Windows\Start Menu\Programs\Blood IDM.lnk -> C:\Program Files\Blood IDM\BloodIDM-Shell.exe |
| hkcu.chrome-native-host | PASS | value=C:\Program Files\Blood IDM\nmh\manifests\com.bloodidm.nmh.chrome.json expected=C:\Program Files\Blood IDM\nmh\manifests\com.bloodidm.nmh.chrome.json |
| hkcu.firefox-native-host | PASS | value=C:\Program Files\Blood IDM\nmh\manifests\com.bloodidm.nmh.firefox.json expected=C:\Program Files\Blood IDM\nmh\manifests\com.bloodidm.nmh.firefox.json |
| uninstall-key.present-0.2.0 | PASS | DisplayVersion=0.2.0 InstallLocation=C:\Program Files\Blood IDM\ |
| engine.api-json-written | PASS | path=C:\Users\BloodFreshTmp8a79f8\AppData\Local\BloodIDM\api.json |
| engine.descriptor-pid-matches | PASS | descriptor pid=39424 started pid=39424 port=57944 |
| engine.descriptor-version-and-token | PASS | version=1 tokenLength=64 |
| engine.ready-line | PASS | stdout=Blood IDM ready at http://127.0.0.1:57944/ui/ |
| engine.still-running | PASS | HasExited=False |
| http.ui-get-200 | PASS | GET /ui/ -> HTTP 200, 10377 bytes |
| rpc.ping-ok-true | PASS | POST /rpc ping -> HTTP 200 body={"jsonrpc":"2.0","id":1,"result":{"ok":true,"engine":"1.0.0"}} |
| rpc.without-token-401 | PASS | POST /rpc without Authorization -> HTTP 401 |
| shell.exe-present-with-hash | PASS | C:\Program Files\Blood IDM\BloodIDM-Shell.exe bytes=50111195 sha256=9255a3ff38a658daf4450ae3609cc41bbe41612e162944dfe744cf143130c13b |
| engine.stopped-after-test | PASS | pid=39424 stillAlive=False |
| uninstall.app-dir-removed | PASS | appDir exists=False |
| uninstall.desktop-shortcut-removed | PASS | C:\Users\Public\Desktop\Blood IDM.lnk exists=False |
| uninstall.start-menu-shortcut-removed | PASS | C:\ProgramData\Microsoft\Windows\Start Menu\Programs\Blood IDM.lnk exists=False |
| uninstall.hkcu-chrome-key-removed | PASS | keyExists=False value= |
| uninstall.hkcu-firefox-key-removed | PASS | keyExists=False value= |
| uninstall.uninstall-key-removed | PASS | key=HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\{33736BFC-484A-4C7C-9A26-8F67C83942F9}_is1 exists=False |

## Build-hash reconciliation (environment drift, not product defect)

- Installed (fresh run):  BloodIDM.exe=a071b4ec6fee53bc64a7881115348ccaf7f806349047a769996ea837ab546ff8, BloodIDM-Shell.exe=9255a3ff38a658daf4450ae3609cc41bbe41612e162944dfe744cf143130c13b, blood-nmh.exe=28cd2b2df235e2e69f5192d8d2fa83076e63a7ef7762c02c315a3e3775ef86f5, unins000.exe=8a6b99885e51736bacc06dbef9dac66e1395b0774174e20af1ae3a3ce1f1ab4a, ui\index.html=bf6e62b61baa1ce8535644b013f8b51ec11119768ba8a18417132c4c4cc63d34, ui\assets\icon.ico=08404bfaa0b785dc681e2fa8da293bff1ec681aeb24fa9941c7c885ea802daba, nmh\manifests\com.bloodidm.nmh.chrome.json=7f6c2b80c4a67840e5fb3f5e2a05daeb6ea850ad27a6a1e9ed0914aa1cc13436, nmh\manifests\com.bloodidm.nmh.firefox.json=5f637aeb2491e43479cb645ef63ee45dccbe6c17fc03ec83353aa77c29e14f7c, README.md=9b293501779833aac9c8dd2608a06c9165d0628f07c5218961da0b3fe04237dd, LICENSE=cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30
- Current build/: b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9 / 1a73edac8b5a1c7c22d56e242e687f792a88fdd95b185ba4cc9e69cc66d1d8b9 / 1312919baab2e59bfeb874fe001a8100b50c5176272c6f27a38f93919d2d5cda
- Root rebuilt build/ after this installer was tested; installed binaries come from dist\BloodIDM-Setup-0.2.0.exe (SHA-256 c9a6b03619b6b9670f1ccf10b577c1581447fc745fbca609987aa36e6c54bd9d). Re-run with -Installer <final build> if build/ changes.

## Limitations

- Not a fresh VM; temporary local admin account on the same host gives a new empty profile but shares machine state (Program Files, HKLM, runtimes).
- Actor runs through a non-interactive scheduled task; shell GUI not launched; shell executable verified by installed hash and shortcut target.
- Installer unsigned; no code-signing validation performed.
- Cleanup limitation: scheduled-task logoff does not unload temp profiles (Loaded=True); leftover temp users/profiles require logoff + Remove-CimInstance or reboot. Not a product defect.
