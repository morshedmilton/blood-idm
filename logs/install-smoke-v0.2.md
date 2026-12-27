# Blood IDM v0.2.0 — default-path install / uninstall smoke

> **Historical (pre-G7 rebuild):** the SHA-256 values below are for earlier build artifacts. Final hashes: `docs/release-notes-v0.2.0.md` / `logs/FINAL-REPORT-v0.2.0.md`.

- Date (UTC): 2026-12-28
- Installer: `dist/BloodIDM-Setup-0.2.0.exe` — 48,543,069 bytes, SHA-256 `C9A6B03619B6B9670F1CCF10B577C1581447FC745FBCA609987AA36E6C54BD9D` (ISCC 6 compile exit 0, `Successful compile (8.641 sec)`).
- Package built from current build artifacts: `build/BloodIDM.exe` sha256 `A071B4EC6FEE53BC64A7881115348CCAF7F806349047A769996EA837AB546FF8`, `build/BloodIDM-Shell.exe` sha256 `9255A3FF38A658DAF4450AE3609CC41BBE41612E162944DFE744CF143130C13B`, `build/blood-nmh.exe` sha256 `28CD2B2DF235E2E69F5192D8D2FA83076E63A7EF7762C02C315A3E3775EF86F5`.
- Installer includes shell (`BloodIDM-Shell.exe`), engine, NMH, UI (`index.html`, `assets`, `js`, `styles`, `vendor`; `ui/shell`, `tests`, README excluded) and extensions; shortcuts target `{app}\BloodIDM-Shell.exe`.

## Commands / results

| Step | Command | Result |
|---|---|---|
| Compile | `ISCC.exe installer\bloodidm.iss` | exit 0, `Successful compile (8.641 sec)`, `dist\BloodIDM-Setup-0.2.0.exe`; ISCC log has `BloodIDM-Shell.exe` and no `ui\shell` entries |
| Silent install | `dist\BloodIDM-Setup-0.2.0.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP- /LOG=%TEMP%\blood-install3.log` | installed; log `Installation process succeeded.` |
| Installed files | inspect `C:\Program Files\Blood IDM` | `BloodIDM-Shell.exe` 50,111,195 B sha256 `9255A3FF…0C13B`; `BloodIDM.exe` sha `A071…6FF8`; `blood-nmh.exe` sha `28CD…86F5`; `ui` top-level `assets,js,styles,vendor,index.html`; no `ui\shell` |
| Shortcuts | `WScript.Shell.CreateShortcut` on `C:\ProgramData\Microsoft\Windows\Start Menu\Programs\Blood IDM.lnk` and `C:\Users\Public\Desktop\Blood IDM.lnk` | both `TargetPath = C:\Program Files\Blood IDM\BloodIDM-Shell.exe` |
| Registry during install | `Get-ItemProperty` HKCU native host keys | both point to `C:\Program Files\Blood IDM\nmh\manifests\com.bloodidm.nmh.{chrome,firefox}.json`; manifests contain installed `blood-nmh.exe` path and real IDs |
| Uninstall display version | `HKLM\...\Uninstall\{33736BFC-484A-4C7C-9A26-8F67C83942F9}_is1` | `DisplayVersion = 0.2.0` |
| Silent uninstall | `"C:\Program Files\Blood IDM\unins000.exe" /VERYSILENT /SUPPRESSMSGBOXES /NORESTART` | exit 0 |
| Post-uninstall | checks | `appdir=False`, Start Menu shortcut `False`, Desktop shortcut `False`, HKCU native-host values empty, uninstall key `False`, `%LOCALAPPDATA%\BloodIDM` still exists (`userdata_kept=True`) |
| Restore dev registry | set HKCU native-host default values back to pre-test repo paths | Chrome/Firefox = `E:\! Don't Sleep\Blood IDM\nmh\manifests\com.bloodidm.nmh.{chrome,firefox}.json` |

## Installed engine smoke

Installed `C:\Program Files\Blood IDM\BloodIDM.exe --ui "C:\Program Files\Blood IDM\ui"` with a fresh temporary `LOCALAPPDATA`/`USERPROFILE` (via `Start-Process` after setting `$env:LOCALAPPDATA`/`$env:USERPROFILE` in a fresh PowerShell process) printed `Blood IDM ready at http://127.0.0.1:60399/ui/` and wrote `%LOCALAPPDATA%\BloodIDM\api.json` with `port=60399, pid=51660` matching the started process; process stopped after check (this smoke was run on the earlier 0.2.0 package build with the same engine binary hash).

Note: an earlier `ProcessStartInfo.EnvironmentVariables` isolation attempt did not isolate LOCALAPPDATA and wrote `%LOCALAPPDATA%\BloodIDM\api.json` with another PID's value; that file was left untouched (PID mismatch check prevented deletion).

## Limits

- Same existing Windows user profile; no fresh VM / clean profile available. Installer ran in an already-elevated admin shell.
- Inno Setup emitted the known warning: `PrivilegesRequired=admin` while HKCU is used; per-machine install writes HKCU native-host keys for the installing user (restored to repo paths after test).
- Shell UI from Program Files was not launched in this smoke (to avoid disturbing the desktop/parallel PK run); shell runtime is covered by `logs/pl-shell-smoke.json` (33/33) and the installed file hash/shortcut targets were verified.
