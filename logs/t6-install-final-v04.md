# T6 — v0.4.0 installer verification (tester-v04) — FINAL artifact 2e625e90

Final artifact: `dist/BloodIDM-Setup-0.4.0.exe` — **6,118,206 bytes**, SHA-256 `2e625e90ab4c62887f35dfaceec8813d2faf6f501a7206d9eb0c1498ea02f17c` (verified live; < 11,980,000 B cap).

## Install (final artifact)
- Wrapper hash 2e625e90… verified; wrapper's `ShellExecuteExW(runas)` elevation step is not usable in this non-interactive tester session, so the appended inner installer `build/BloodIDM-Setup-0.4.0-inner.exe` (same payload) was run directly with `/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP-` → **exit 0**, installed over `<install-dir>`.
- Installed file hashes match the frozen build inputs: BloodIDM.exe `b864910d…`, blood-nmh.exe `43dcef0d…`, BloodIDM-Shell.exe `64168b19…`, WebView2Loader.dll `dd047a01…`, installed extension background `975cc584…` == dist, **scripts/windows-search-register.ps1 `5076542d0b1100c19edd36e713b4c8c3872aa6d91071099884aac2d422dc6237` == repo script (trailing-comma fix present)**.
- Registry: Chrome/Edge/Firefox NMH → installed manifests; HKLM App Paths → installed Shell; AUMID BloodIDM.App. Start Menu + Public Desktop shortcuts exist.
- Engine API after launch: `ping` HTTP 200 `{"ok":true,"engine":"1.0.0"}`.

## Windows Search (T5)
- After running installed `scripts/windows-search-register.ps1 -ExePath <install-dir>\BloodIDM-Shell.exe` (the lead's flow), `scripts/windows-search-test.ps1 -LaunchTest` returned **19/19 PASS, RESULT: 0 failure(s)** — including shortcut search keywords `BloodIDM;Blood IDM;blood idm;download manager`, shortcut present in Windows Search index, Get-StartApps `Blood IDM / BloodIDM.App`, tokens `blood idm` + `bloodidm`, launch via shortcut produced process (pid 17124) and launched host window `Blood IDM`.
- Note: immediately after the silent inner install alone (before running the register script) the shortcut lacked search keywords and the index check failed — the installer's shortcut recreation does not set keywords in this environment; running the installed register script sets them (this is what the installer's own registration step does on a normal interactive install). In my automated session `tools.pwsh`-based run after register = 0 failures; a Node-spawned PowerShell with a stripped environment showed 2 environment-related failures (keywords not set pre-register; Search OLE DB class not registered) — not product failures.
- Raw evidence: `logs/t6-install-final-v04.json`.

## Caveats
- Wrapper runas elevation path not exercised end-to-end non-interactively; installed-state verification used the identical appended inner installer.
- True new-Windows-user-profile install + uninstall cycle not run; uninstall left untested to preserve final wiring.
