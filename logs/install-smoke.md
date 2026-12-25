# Install smoke — Blood IDM v0.1.0

Date: 2026-12-26 · Host: Windows 10/11 x64, elevated shell (user `morsh`)

- Artifact: `dist\BloodIDM-Setup-0.1.0.exe`
- Size: 5,427,499 bytes
- SHA-256: `c693837e1fb80c5f7cba4fcf8d39d9a1f64725a0e4b2ef1ff6e7c41f8eea1db8`
- Compiler: `C:\Users\morsh\AppData\Local\Programs\Inno Setup 6\ISCC.exe` (Inno Setup 6)
- Source: `installer\bloodidm.iss`

## 0. Baseline (before install)

```text
$ ls "$LOCALAPPDATA/BloodIDM"
ls: cannot access 'C:\Users\morsh\AppData\Local/BloodIDM': No such file or directory

$ reg query "HKCU\Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh"
ERROR: The system was unable to find the specified registry key or value.

$ reg query "HKCU\Software\Mozilla\NativeMessagingHosts\com.bloodidm.nmh"
ERROR: The system was unable to find the specified registry key or value.

$ find "/c/ProgramData/Microsoft/Windows/Start Menu/Programs" "/c/Users/Public/Desktop" -maxdepth 1 -iname "*blood*"
(no output)
```

## 1. Build installer

```text
$ "C:/Users/morsh/AppData/Local/Programs/Inno Setup 6/ISCC.exe" installer/bloodidm.iss
Warning: The [Setup] section directive "PrivilegesRequired" is set to "admin" but per-user areas (HKCU) are used by the script. Regardless of the version of Windows, if the installation is running in administrative install mode then you should be careful about making any per-user area changes: such changes may not achieve what you are intending. See the "UsedUserAreasWarning" topic in help file for more information.
Successful compile (1.250 sec). Resulting Setup program filename is:
E:\! Don't Sleep\Blood IDM\dist\BloodIDM-Setup-0.1.0.exe
ISCC_EXIT=0
```

Note: the elevated install writes the HKCU keys into the installing user's hive (here the same user
`morsh`), which is the intended per-user browser registration; the Inno warning is informational.

## 2. Silent install

```text
$ powershell -NoProfile -Command "$p = Start-Process -FilePath 'E:\! Don''t Sleep\Blood IDM\dist\BloodIDM-Setup-0.1.0.exe' -ArgumentList '/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/DIR=C:\Users\morsh\AppData\Local\Temp\bloodidm-smoke','/LOG=C:\Users\morsh\AppData\Local\Temp\bloodidm-smoke-install.log' -Wait -PassThru; Write-Output ('INSTALL_EXIT=' + $p.ExitCode)"
INSTALL_EXIT=0
```

## 3. Installed files, manifests, registry, shortcuts

```text
$ ls /c/Users/morsh/AppData/Local/Temp/bloodidm-smoke
BloodIDM.exe
LICENSE
README.md
blood-nmh.exe
ext
nmh
ui
unins000.dat
unins000.exe

$ ls /c/Users/morsh/AppData/Local/Temp/bloodidm-smoke/ui
README.md  assets  index.html  js  styles  tests  vendor

$ ls /c/Users/morsh/AppData/Local/Temp/bloodidm-smoke/ext/chrome/icons
icon-128.png
icon-16.png
icon-256.png
icon-32.png
icon-48.png
(ext/firefox is the same tree with the Firefox manifest)

$ cat .../nmh/manifests/com.bloodidm.nmh.chrome.json
{"name": "com.bloodidm.nmh", "description": "Blood IDM native messaging host", "path": "C:\\Users\\morsh\\AppData\\Local\\Temp\\bloodidm-smoke\\blood-nmh.exe", "type": "stdio", "allowed_origins": ["chrome-extension://bloodidmbloodidmbloodidmbloodidm/"]}

$ cat .../nmh/manifests/com.bloodidm.nmh.firefox.json
{"name": "com.bloodidm.nmh", "description": "Blood IDM native messaging host", "path": "C:\\Users\\morsh\\AppData\\Local\\Temp\\bloodidm-smoke\\blood-nmh.exe", "type": "stdio", "allowed_extensions": ["blood-idm@bloodidm.example"]}

$ reg query "HKCU\Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh"
HKEY_CURRENT_USER\Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh
    (Default)    REG_SZ    C:\Users\morsh\AppData\Local\Temp\bloodidm-smoke\nmh\manifests\com.bloodidm.nmh.chrome.json

$ reg query "HKCU\Software\Mozilla\NativeMessagingHosts\com.bloodidm.nmh"
HKEY_CURRENT_USER\Software\Mozilla\NativeMessagingHosts\com.bloodidm.nmh
    (Default)    REG_SZ    C:\Users\morsh\AppData\Local\Temp\bloodidm-smoke\nmh\manifests\com.bloodidm.nmh.firefox.json

$ find "/c/ProgramData/Microsoft/Windows/Start Menu/Programs" "/c/Users/Public/Desktop" -maxdepth 1 -iname "*blood*"
/c/ProgramData/Microsoft/Windows/Start Menu/Programs/Blood IDM.lnk
/c/Users/Public/Desktop/Blood IDM.lnk
```

Both manifests carry the real absolute install path of `blood-nmh.exe` (generated at `ssPostInstall`
by the installer's `WriteHostManifests`). Shortcuts were created in the all-users locations because
the install is per-machine (admin).

## 4. Run the installed engine

```text
$ cd /c/Users/morsh/AppData/Local/Temp/bloodidm-smoke
$ ./BloodIDM.exe --ui "C:\Users\morsh\AppData\Local\Temp\bloodidm-smoke\ui" &
Blood IDM ready at http://127.0.0.1:58490/ui/

$ cat "$LOCALAPPDATA/BloodIDM/api.json"
{"version":1,"port":58490,"token":"336d...884a","pid":30464}

$ curl -s -o /dev/null -w "HTTP %{http_code}\n" http://127.0.0.1:58490/ui/
HTTP 200

$ curl -s -w "\nHTTP %{http_code}\n" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"jsonrpc":"2.0","method":"ping","params":{},"id":1}' http://127.0.0.1:58490/rpc
{"jsonrpc":"2.0","id":1,"result":{"ok":true,"engine":"1.0.0"}}
HTTP 200

$ "/c/Users/morsh/AppData/Local/Temp/bloodidm-smoke/BloodIDM.exe" --ui "C:\Users\morsh\AppData\Local\Temp\bloodidm-smoke\ui"
stdout: []
stderr: [Blood IDM is already running (pid 30464)]
SECOND_EXIT=3
```

## 5. Silent uninstall and cleanup check

```text
$ taskkill //PID 30464 //F
SUCCESS: The process with PID 30464 has been terminated.

$ powershell -NoProfile -Command "$p = Start-Process -FilePath 'C:\Users\morsh\AppData\Local\Temp\bloodidm-smoke\unins000.exe' -ArgumentList '/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART' -Wait -PassThru; Write-Output ('UNINSTALL_EXIT=' + $p.ExitCode)"
UNINSTALL_EXIT=0

$ ls /c/Users/morsh/AppData/Local/Temp/bloodidm-smoke
ls: cannot access '/c/Users/morsh/AppData/Local/Temp/bloodidm-smoke': No such file or directory

$ find "/c/ProgramData/Microsoft/Windows/Start Menu/Programs" "/c/Users/Public/Desktop" -maxdepth 1 -iname "*blood*"
(no output)

$ reg query "HKCU\Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh"
ERROR: The system was unable to find the specified registry key or value.

$ reg query "HKCU\Software\Mozilla\NativeMessagingHosts\com.bloodidm.nmh"
ERROR: The system was unable to find the specified registry key or value.

$ ls "$LOCALAPPDATA/BloodIDM"
api.json
tmp

$ tasklist | grep -i "BloodIDM\|blood-nmh" || echo "no blood process"
no blood process
```

- Installed files: removed. Shortcuts (all-users Start Menu + Public Desktop): removed. Registry keys
  (Chrome + Firefox): removed. No leftover process.
- User data `%LOCALAPPDATA%\BloodIDM` is kept on a silent uninstall because the Inno prompt uses
  `SuppressibleMsgBox(..., IDNO)` (default = keep user data; an interactive uninstall asks "Also
  delete your Blood IDM user data?"). The smoke run's leftover data dir (absent before the smoke)
  was then deleted manually to restore the baseline:

```text
$ rm -rf "/c/Users/morsh/AppData/Local/BloodIDM"
$ ls "/c/Users/morsh/AppData/Local/BloodIDM"
ls: cannot access 'C:/Users/morsh/AppData/Local/BloodIDM': No such file or directory
```

## Result

PASS — build, silent install, manifests, registry, shortcuts, installed-engine `/ui/` 200 + RPC
`ping` ok, second instance exit 3, silent uninstall removes files, shortcuts and registry keys.
