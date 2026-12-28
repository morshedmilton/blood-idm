# v0.3.0 installer — self-contained install test

- When: 2026-12-28T19:09:27.4485730Z
- Installer: `dist/BloodIDM-Setup-0.3.0.exe` — 350238672 bytes — sha256 `9f8d6868af9ba41c4e70c1851105d34e326bfbfef4082e428cc52bed4933ff3a`
- Bundled shell: build/BloodIDM-Shell-v03.exe sha256 `8ff1d713aa235c4eca2106e6f59f6a3ccca9218ba65eb995581679e381eedc58`; engine `b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9`; nmh `1312919baab2e59bfeb874fe001a8100b50c5176272c6f27a38f93919d2d5cda`
- Result: **PASS**
- Strategy: current admin profile; fresh empty `C:\ProgramData\blood-v03-fresh-profile` used as LOCALAPPDATA for the app launch; DOTNET_ROOT pointed at a nonexistent path; DOTNET_MULTILEVEL_LOOKUP=0. (New-LocalUser was rejected by harness auto-review, so a temporary local user could not be created.)
- Bundled runtimes: self-contained .NET 10 single-file shell + WebView2 Fixed Version 159.0.4402.78 under `{app}\webview2` (official Microsoft fixed cab, en-US/en-GB locales).
- Host limitation: shared HKLM .NET 10 and Evergreen WebView2 exist on this host. Isolation is proven by shell log `runtime=fixed version=159.0.4402.78` and msedgewebview2 process paths under the installed app. Not a clean VM.

| Check | Result | Detail |
|---|---|---|
| pre.app-dir-absent | PASS | C:\Program Files\Blood IDM |
| install./S-exit-0 | PASS | exit=0 |
| install.log-succeeded | PASS | logBytes=66581 |
| install.app-dir | PASS | C:\Program Files\Blood IDM |
| install.required-files | PASS | missing= |
| hash.installed-shell-matches-build | PASS | installed=8ff1d713aa235c4eca2106e6f59f6a3ccca9218ba65eb995581679e381eedc58 build=8ff1d713aa235c4eca2106e6f59f6a3ccca9218ba65eb995581679e381eedc58 |
| hash.installed-engine-matches-build | PASS | installed=b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9 |
| hash.installed-nmh-matches-build | PASS | installed=1312919baab2e59bfeb874fe001a8100b50c5176272c6f27a38f93919d2d5cda |
| install.version-0.3.0 | PASS | DisplayVersion=0.3.0 |
| shortcuts.desktop | PASS | target=C:\Program Files\Blood IDM\BloodIDM-Shell.exe |
| shortcuts.start-menu | PASS | target=C:\Program Files\Blood IDM\BloodIDM-Shell.exe |
| registry.chrome-host | PASS | value=C:\Program Files\Blood IDM\nmh\manifests\com.bloodidm.nmh.chrome.json |
| registry.firefox-host | PASS | value=C:\Program Files\Blood IDM\nmh\manifests\com.bloodidm.nmh.firefox.json |
| registry.edge-host | PASS | value=C:\Program Files\Blood IDM\nmh\manifests\com.bloodidm.nmh.chrome.json |
| autostart.absent-by-default | PASS | Run value absent |
| launch.engine-api-json | PASS | api=C:\ProgramData\blood-v03-fresh-profile\BloodIDM\api.json shellExited=False |
| launch.webview-navigation | PASS | navigation-completed success=True |
| launch.bundled-fixed-runtime | PASS | 2026-12-29 01:08:55.995 webview-ready origin=http://127.0.0.1:58142 runtime=fixed version=159.0.4402.78 |
| launch.glass-acrylic | PASS | 2026-12-29 01:08:54.965 glass=dwm-system-backdrop acrylic=true |
| launch.webview-process-from-bundled-folder | PASS | bundled msedgewebview2 procs=6 |
| launch.window-visible | PASS | hwnd=592616 title=Blood IDM |
| download.rpc-ping | PASS | {"ok":true,"engine":"1.0.0"} |
| download.add-job | PASS | jobId=1 url=https://raw.githubusercontent.com/morshedmilton/blood-idm/main/LICENSE |
| download.real-https-complete | PASS | state=complete bytesDone=11358 bytesTotal=11358 error= |
| download.file-sha256-matches | PASS | dest=%USERPROFILE%\Downloads\BloodIDM\Other\blood-v03-download-c47372b3.bin sha256=cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30 |
| launch.ui-served | PASS | GET /ui/ HTTP 200 bytes=11051 |
| fresh.profile-has-webview2-userdata | PASS | WebView2 user data created under fresh LOCALAPPDATA |
| uninstall.app-dir-removed | PASS | appDir exists=False exit=0 |
| uninstall.data-dir-removed | PASS | real LOCALAPPDATA\BloodIDM exists=False |
| uninstall.shortcuts-removed | PASS | desktop=False startMenu=False |
| uninstall.registry-removed | PASS | chrome=False firefox=False edge=False uninstall=False |
| uninstall.no-processes | PASS | left= |
| quiet.install-exit-0 | PASS | exit=0 |
| autostart.run-value | PASS | Run="C:\Program Files\Blood IDM\BloodIDM-Shell.exe" --minimized |
| registry.edge-present-after-reinstall | PASS | edge=C:\Program Files\Blood IDM\nmh\manifests\com.bloodidm.nmh.chrome.json |
| quiet.uninstall-clean | PASS | appDir=False dataDir=False |
| autostart.run-value-removed | PASS | Run= |
| quiet.edge-key-removed | PASS | edge=False |
| host.no-shared-dotnet-in-fresh-profile | PASS | fresh LOCALAPPDATA has no dotnet directory |
| host.fresh-profile-has-no-prior-appdata | PASS | data produced under fresh LOCALAPPDATA |

Downloaded job: `{"id":"1","state":"complete","url":"https://raw.githubusercontent.com/morshedmilton/blood-idm/main/LICENSE","filename":null,"bytesTotal":11358,"bytesDone":11358,"speedBps":11358,"error":null}`
Download file: `%USERPROFILE%\Downloads\BloodIDM\Other\blood-v03-download-c47372b3.bin`  sha256 got=`cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30` expected=`cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30`
Autostart Run value: `"C:\Program Files\Blood IDM\BloodIDM-Shell.exe" --minimized`
Shell log tail: `2026-12-29 01:08:54.743 engine-stdout Blood IDM ready at http://127.0.0.1:58142/ui/ | 2026-12-29 01:08:54.836 engine-ready pid=31632 port=58142 | 2026-12-29 01:08:54.958 tray-icon-created | 2026-12-29 01:08:54.965 glass=dwm-system-backdrop acrylic=true | 2026-12-29 01:08:55.995 webview-ready origin=http://127.0.0.1:58142 runtime=fixed version=159.0.4402.78 | 2026-12-29 01:08:56.096 navigation-completed success=True`

- Installation exits: /S=0, /quiet=0
- Full JSON: logs/install-fresh-v03.json

