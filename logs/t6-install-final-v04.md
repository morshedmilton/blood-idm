# T6 — v0.4.0 installer verification (tester-v04) — FINAL artifact d62f14b1

Final artifact: `dist/BloodIDM-Setup-0.4.0.exe` — **6,118,214 bytes**, SHA-256 `d62f14b12adf8e0cb3d77ab197a35b552e41e427fe74f8330295b325ae48eef5` (inner 6,111,030 B). Verified live; < 11,980,000 B cap. Installed to default `<ProgramFiles>\Blood IDM`; old custom install dir no longer present.

## Installed build (hash-verified)
`BloodIDM.exe` `b864910d…`; `blood-nmh.exe` `43dcef0d…`; `BloodIDM-Shell.exe` `64168b19…`; `WebView2Loader.dll` `dd047a01…`; `scripts/windows-search-register.ps1` `5076542d0b1100c19edd36e713b4c8c3872aa6d91071099884aac2d422dc6237` == repo (trailing-comma fix). Extension background in `<app>\ext\chrome` == dist `975cc584…`.

## T5 Windows Search
- After running installed `scripts/windows-search-register.ps1 -ExePath <app>\BloodIDM-Shell.exe`: `windows-search-test.ps1 -LaunchTest` → **19/19 PASS, RESULT: 0 failure(s)** (keywords `BloodIDM;Blood IDM;blood idm;download manager`, shortcut in Search index, Get-StartApps `Blood IDM / BloodIDM.App`, both query tokens, launch via shortcut pid 35680 → window `Blood IDM`). Engine API ping 200 ok 1.0.0.
- Re-verified after reinstall: **19/19 PASS, RESULT: 0 failure(s)** (launch via shortcut pid 37244 → window `Blood IDM`; ping 200 ok 1.0.0).

## Silent uninstall preserves data (`unins000.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART`)
- Uninstall exit **0**.
- Removed: app dir (`<ProgramFiles>\Blood IDM` absent), Start Menu shortcut absent, Public Desktop shortcut absent, HKLM App Paths\BloodIDM.exe absent, HKLM AUMID BloodIDM.App absent.
- Preserved (`%LOCALAPPDATA%\BloodIDM`): data dir exists; `api.json` present; `shell.log` present; `tmp` present; `WebView2` present; tester marker `tester-uninstall-marker.txt` present with identical SHA-256; recursive file count 206 before → 206 after (no file deletion).

## Reinstall of the same final artifact
- Wrapper install of `dist/BloodIDM-Setup-0.4.0.exe` (`/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP-`) completed in this session (wrapper runas elevation worked; app dir recreated within 45 s; no inner fallback needed).
- After reinstall: app dir present, Start Menu shortcut present, App Paths key present, AUMID key present, data dir + marker still present; all installed file hashes match the frozen build inputs (`hashes match=True`); T5 19/19 PASS again (above).
- Raw evidence: `logs/t6-install-final-v04.json`, `logs/t6-final-uninstall-reinstall.json`.

## Historical caveats (earlier artifacts)
- Earlier runs of this tester session could not exercise the wrapper's `ShellExecuteExW(runas)` elevation non-interactively and used the identical appended inner installer; with this final artifact the wrapper install completed directly and T5 passed.
- No true new-Windows-user-profile cycle was run; uninstall was verified on the tester's current profile data only (marker + api.json + shell.log + tmp + WebView2 + file-count), as requested.
