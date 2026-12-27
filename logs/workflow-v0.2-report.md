> **Superseded by `logs/FINAL-REPORT-v0.2.0.md`** — historical PM draft-stage report; its artifact hashes are pre-G6/G7. Use FINAL-REPORT for final hashes, gates and owner actions.

# Blood IDM v0.2 workflow report — final (draft release prep)

- Date (UTC): 2026-12-28
- Owner of git: root/lead. PM made **no commit, tag or push**; release is a draft for owner publication.
- Plan: `C:/Users/morsh/Downloads/blood-idm-v0.2-workflow-plan.md` (phases PJ, PK, PL, PM).

## Gates

| Gate | Status | Evidence |
|---|---|---|
| P0..PI | done (P0 legacy marker only) | prior phase gates in `STATE.json`; `logs/full-matrix.md`; native engine suite 105/105 with CRT shim |
| PJ — TLS/HTTPS | **done** | `d74ddfa` engine + `e7847d4` gate fixture; `blood check` ok; native `blood test engine` 105/105; 3 public HTTPS URLs SHA-256 matched (`logs/pj-realworld.md`); local TLS 1.3 1 GiB gate 8 scenarios PASS (`logs/pd-gate.md`, 315.3 s); gaps TLS 1.2-only/session resumption/0-RTT/proxy CONNECT |
| PK-1 — real extension IDs | **done** | commit `bcd16c0`; `logs/pk-1-ids.md`, `logs/pk-native-handshake.json`, `logs/pk-chrome-load.json`; Chrome ID `caggjiglglibaojhnehgfphmopcmapab`, Firefox ID `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` in ext manifests, NMH allowlist, installer host manifests |
| PK-2 — 20-site takeover matrix | **done** | commit `7574c04`; `logs/browser-matrix.md`: 20/20 rows PASS, engine SHA-256 == independent Node fetch on all, media badge 5/5, E_DUPLICATE PASS, 0 crashes |
| PL — WebView2 desktop shell | **done (ADR exception pending owner confirmation)** | commit `c008a4c` + `8fe930d`; .NET 10 WinForms+WebView2 `ui/shell/` → `build/BloodIDM-Shell.exe` (50,111,195 B, sha256 `9255A3FF38A658DAF4450AE3609CC41BBE41612E162944DFE744CF143130C13B`); `logs/pl-shell-smoke.json` 33/33 PASS, `logs/pl-shell.md`, `logs/pl-shell-shots/`; UI tests 73/73; ADR 0003 (Proposed — owner confirmation required) documents exception to ADR 0001 Blood-only shell rule; engine/NMH/API remain 100% Blood |
| PM — v0.2.0 release prep | **done (draft; tag/publish owner-only)** | P2 triage `logs/p2-triage.md`; bench `logs/bench.md`; installer 0.2.0 `dist/BloodIDM-Setup-0.2.0.exe` + default-path install/uninstall `logs/install-smoke-v0.2.md`; AV `logs/av-scan.md`; `CHANGELOG.md` 0.2.0; `docs/release-notes-v0.2.0.md`; this report |

## PM deliverables (this session)

### 1. P2 triage — `logs/p2-triage.md`
All documented P2s H-02..H-09 covered:
- H-02 fixed in PH (encode_frame rejects 0/1-byte and >1 MiB frames).
- H-03 **FIXED** (download.add persists secret headers via `Store.save_secrets`; native targeted test `blood test engine -k "serve loopback"` = 1/1 passed; full engine suite 105/105).
- H-04 **WONTFIX** (state.json/engine.log hold no secrets; inherited per-user ACL; changing needs FFI in engine/os or breaks append-only log; low risk).
- H-05 **WONTFIX** (DACL test-only gap; needs new FFI/external ACL harness outside scope; manual verification from PH).
- H-06 **WONTFIX** (single-instance TOCTOU matches frozen spec; needs OS named mutex/spec change).
- H-07 **FIXED** (`reply_fits_frame` + E_TOO_LARGE mapping in nmh/engine_client.blood + tests; native targeted `blood test nmh -k "error mapping"` = 1/1 passed).
- H-08 **FIXED with ADR exception caveat**: shell exists and passes 33/33 smoke; `.NET 10 WinForms + WebView2` is an explicit exception to ADR 0001, ADR 0003 status Proposed — owner confirmation required before treating as permanent; installer ships shell and shortcuts target it.
- H-09 **FIXED** (Windows trailing space/dot + colon/ADS rejection in `ui_file_path` + unit tests; included in engine 105/105 and VM run).

### 2. Benchmark — `logs/bench.md` / `scripts/bench.mjs`
Current source rebuilt with CRT shim: `build/BloodIDM.exe` 2,620,416 B sha256 `A071B4EC6FEE53BC64A7881115348CCAF7F806349047A769996EA837AB546FF8`. Real run (`node scripts/bench.mjs`, fresh sandboxed LOCALAPPDATA/USERPROFILE per leg; peak = `PeakWorkingSet64`):

| Protocol | Connections | Payload | Time (s) | Throughput (MiB/s) | Peak RAM (MiB) | State |
|---|---:|---:|---:|---:|---:|---|
| HTTP (local pd_gate FixtureServer) | 16 | 1 GiB (1,073,741,824 B) | 4.98 | 205.8 | 10.1 | complete (SHA-256 matched) |
| HTTP (local pd_gate FixtureServer) | 1 | 1 GiB (1,073,741,824 B) | 5.70 | 179.8 | 8.8 | complete (SHA-256 matched) |
| HTTPS (public ThinkBroadband 1GB.zip) | 16 | 1,073,725,334 B (~1 GiB) | 164.24 | 6.2 | 16.7 | complete (both HTTPS SHA-256 `e5c9b5…2c00`) |
| HTTPS (public ThinkBroadband 1GB.zip) | 1 | 1,073,725,334 B (~1 GiB) | 210.51 | 4.9 | 10.9 | complete (same SHA-256) |

Notes: local loopback HTTP fixture is one Python process and limits parallelism, so HTTP speedup is only 1.14x; HTTPS is public internet limited (1.28x). Local TLS fixture (`tests/fixtures/tls/`) cannot be used by production `BloodIDM.exe` because `BLOODIDM_TLS_ROOT_PEM` is read only by `pd_gate.exe`; production uses the system trust store; PM did not install a test CA into Windows. OVH proof.ovh.net was tried first: 10 MiB succeeded, 1 GiB made engine exit (16 conns exit 1, 1 conn exit 4294967295) and the host later TCP-timed out; documented in `logs/bench.md`. Follow-up: expose a bench/test trust-root or keep WAN-limited HTTPS uses on CI with a stable host.

### 3. Installer 0.2.0 + default-path install/uninstall
- `installer/bloodidm.iss` bumped 0.1.0 → 0.2.0; ships `BloodIDM.exe`, `BloodIDM-Shell.exe`, `blood-nmh.exe`; UI packaged explicitly (`index.html`, `assets`, `js`, `styles`, `vendor`) so `ui/shell`, `bin`, `obj`, tests are excluded; extensions `ext/dist/chrome` + `firefox`, NMH manifests, README/LICENSE. Shortcuts (Common Programs + Public Desktop) target `{app}\BloodIDM-Shell.exe`.
- Compile: `ISCC.exe installer\bloodidm.iss` → `Successful compile (8.641 sec)`, exit 0; warning only `PrivilegesRequired=admin` with HKCU usage (known Inno warning). Result `dist/BloodIDM-Setup-0.2.0.exe`, 48,543,069 B, sha256 `C9A6B03619B6B9670F1CCF10B577C1581447FC745FBCA609987AA36E6C54BD9D`; ISCC log contains `BloodIDM-Shell.exe`, no `ui\shell` entries.
- Silent install (`/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP-`): `C:\Program Files\Blood IDM` created; verified installed files include `BloodIDM-Shell.exe` size 50,111,195 sha256 `9255A3FF…0C13B`, `BloodIDM.exe` sha `A071…6FF8`, `blood-nmh.exe` sha `28CD…86F5`; installed `ui` top-level = `assets,js,styles,vendor,index.html` (no `ui\shell`); Start Menu + Desktop shortcuts target `C:\Program Files\Blood IDM\BloodIDM-Shell.exe`; HKCU native-host values point to `C:\Program Files\Blood IDM\nmh\manifests\com.bloodidm.nmh.{chrome,firefox}.json`, host manifests contain the installed `blood-nmh.exe` path and real extension IDs; uninstall DisplayVersion = `0.2.0`.
- Installed engine isolated smoke (fresh temp LOCALAPPDATA/USERPROFILE): printed `Blood IDM ready at http://127.0.0.1:60399/ui/` and wrote matching `api.json` PID/port (earlier run).
- Silent uninstall (`unins000.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART`) exit 0: app dir removed, Start Menu + Desktop shortcuts removed, HKCU native-host keys removed, uninstall key removed, `%LOCALAPPDATA%\BloodIDM` user data kept (default No to delete prompt). Pre-existing repo HKCU values restored afterwards to `E:\! Don't Sleep\Blood IDM\nmh\manifests\...` (PK-2 uses repo paths).
- Limits: no fresh Windows VM/clean profile available; verified on this machine's existing user profile with admin shell. Not launched from Program Files shell UI to avoid disturbing user desktop; shell smoke 33/33 covers runtime behavior (`logs/pl-shell-smoke.json`). Evidence log: `logs/install-smoke-v0.2.md`.

### 4. AV / SmartScreen — `logs/av-scan.md`
Windows Defender `MpCmdRun.exe -Scan -ScanType 3 -File <path> -DisableRemediation` on final `build\BloodIDM.exe`, `build\blood-nmh.exe`, `build\BloodIDM-Shell.exe`, `dist\BloodIDM-Setup-0.2.0.exe`: all four `found no threats`, exit 0. `Get-AuthenticodeSignature`: all four `NotSigned`. `Get-MpThreatDetection`: no rows; `Get-MpComputerStatus` returned no rows in this shell (signature version not recorded — gap). SmartScreen unknown-publisher warning documented in release notes (not separately UI-captured); VirusTotal not attempted (no key).

### 5. Changelog / release notes
- `CHANGELOG.md` gained `## [0.2.0] — 2026-12-28` entry (PJ TLS, PK-1 IDs + PK-2 20/20, PL shell + ADR exception, watchguard, PM/security fixes, verified results, known gaps, unsigned warning, link).
- `docs/release-notes-v0.2.0.md` written: highlights, install steps, unsigned warning, SHA-256 table for 4 artifacts, evidence results, known limitations, owner actions. No tag/publish performed.

### 6. Build artifacts
| Artifact | Bytes | SHA-256 |
|---|---:|---|
| `build/BloodIDM.exe` (rebuilt current source, CRT shim) | 2,620,416 | `A071B4EC6FEE53BC64A7881115348CCAF7F806349047A769996EA837AB546FF8` |
| `build/blood-nmh.exe` (rebuilt current source, CRT shim) | 612,864 | `28CD2B2DF235E2E69F5192D8D2FA83076E63A7EF7762C02C315A3E3775EF86F5` |
| `build/BloodIDM-Shell.exe` (PL) | 50,111,195 | `9255A3FF38A658DAF4450AE3609CC41BBE41612E162944DFE744CF143130C13B` |
| `dist/BloodIDM-Setup-0.2.0.exe` | 48,543,069 | `C9A6B03619B6B9670F1CCF10B577C1581447FC745FBCA609987AA36E6C54BD9D` |

Build note: native link used local CRT shim env (`LIB=%TEMP%\blood-msvc-shim;...\Windows Kits\10\Lib\10.0.26100.0\um\x64;...\ucrt\x64`, `INCLUDE=...\Include\10.0.26100.0\{ucrt,um,shared}`, `BLOOD_CC=C:\Program Files\LLVM\bin\clang.exe`, `BLOOD_TEST_COHORT=0`, `BLOOD_NO_VERDICT_CACHE=1`). Default `scripts\native.cmd` without shim still fails to find `msvcrt.lib`/`vcruntime.lib`/`legacy_stdio_definitions.lib`.

## Remaining gaps / accepted residual risks
- **Owner decision pending: ADR 0003 (.NET shell exception)** — release notes and ADR disclose it; if rejected, installer must drop shell and shortcuts revert.
- **Unsigned** binaries/installer → SmartScreen/unknown publisher warning; code signing future owner action.
- **Fresh VM/clean profile install** not done; only same user profile. UAC/admin mode + HKCU registry warning accepted.
- **HTTPS bench** uses public ThinkBroadband (~1 GiB zip, 1,073,725,334 B); local TLS fixture CA not trusted by production by design; public internet variability. OVH instability documented. HTTP bench limited by single-process Python fixture.
- **TLS protocol gaps:** TLS 1.3 only, no TLS 1.2-only servers, session resumption, 0-RTT, HTTP/2, proxy CONNECT.
- **P2 residuals:** H-04 (inherited ACL, no secrets), H-05 (manual DACL check only), H-06 (single-instance TOCTOU matches spec).
- **Native CI:** CRT shim lives in `%TEMP%`; not wired into repo scripts/CI.
- **Distribution:** store submissions and release/tag push are owner-only manual actions.

## Owner action list (post-root integration)
1. Review the draft release and **publish it** (one click): root already tagged `v0.2.0` and created a draft GitHub release with `BloodIDM-Setup-0.2.0.exe` + extension zips attached. CLI: `gh release edit v0.2.0 --draft=false` after `gh auth login` (or with a GH_TOKEN), or click Publish on GitHub.
2. Confirm or reject **ADR 0003** (.NET WinForms + WebView2 shell exception to ADR 0001 Blood-only shell rule). If rejecting: drop `BloodIDM-Shell.exe` from the installer, point shortcuts back to `BloodIDM.exe`, revert ADR 0003/Amendment B.
3. Re-enable Windows Firewall (currently all profiles OFF on this machine): `netsh advfirewall set allprofiles state on` (admin).
4. Submit the browser extensions per `docs/store-listing/owner-actions.md`: Firefox AMO (free), Edge Add-ons (free), Chrome/Brave/Vivaldi via GitHub Release extension zip + Load unpacked (no CWS fee).
5. Optional later: Authenticode code signing (removes SmartScreen warning), fresh Windows VM install pass, CI CRT shim wiring, and product fix for the elevated `api.json` ACL finding (PK-2).

## Root integration record
- Root commits: `d74ddfa`/`e7847d4` PJ; `bcd16c0` PK-1; `c008a4c` + `8fe930d` PL shell + ADR 0003; `7574c04` PK-2; plus PM evidence/CHANGELOG/release notes/installer/bench and STATE sync commits after this report was written.
- Tag `v0.2.0` pushed to origin. Draft GitHub release created by root with `BloodIDM-Setup-0.2.0.exe` (sha256 C9A6B036…BD9D), `BloodIDM-Extension-Chrome-v0.2.0.zip`, `BloodIDM-Extension-Firefox-v0.2.0.zip` attached; `isDraft=true`: https://github.com/morshedmilton/blood-idm/releases/tag/untagged-34733ccdd7f35646bd6d (owner publishes only).
