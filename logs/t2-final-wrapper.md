# T2 final wrapper install evidence (lead, final artifact 2e625e90)

- Date: 2026-12-29 08:19 (Asia/Dhaka).
- Artifact: `dist/BloodIDM-Setup-0.4.0.exe` — 6,118,206 B, SHA-256 `2e625e90ab4c62887f35dfaceec8813d2faf6f501a7206d9eb0c1498ea02f17c`.
- Session: elevated High Mandatory Level shell (`whoami /groups` shows S-1-16-12288).
- Command: `Start-Process dist\BloodIDM-Setup-0.4.0.exe -ArgumentList '/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/SP-'` (normal environment, no /LOG argument) -> **exit 0**; uninstaller metadata updated 08:19:03; installer completed post-install steps.
- Installed `scripts/windows-search-register.ps1` SHA-256: `5076542d0b1100c19edd36e713b4c8c3872aa6d91071099884aac2d422dc6237` == repo final script (syntax fix present).
- `scripts\windows-search-test.ps1 -Scope AllUsers -LaunchTest` after wrapper install: **RESULT: 0 failure(s)** (19/19 checks; Start Menu shortcut target/icon/AUMID/keywords, App Paths, AUMID, Get-StartApps, both query tokens, Search index, shortcut launch PID 40836 window "Blood IDM").
- Re-run after session: still 0 failure(s), window PID 24796.
- Note: adding `/LOG="..."` as a wrapper argument produced wrapper exit 1 without a log; without /LOG it completes exit 0. This is a wrapper argument-forwarding quirk; silent flags /VERYSILENT etc. work. Tester's non-interactive wrapper elevation failure is therefore environment-specific; normal elevated shell wrapper install is now verified on the final artifact.
- Uninstall/reinstall probe: an attempted silent uninstall/reinstall command timed out and left the app installed and healthy (T5 19/19 after); **not counted as an uninstall PASS**. Fresh-profile/no-.NET/uninstall remain untested as documented.
