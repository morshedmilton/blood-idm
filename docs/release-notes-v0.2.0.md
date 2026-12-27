# Blood IDM v0.2.0 — draft release notes

> Status: **final draft, not published** — tag `v0.2.0` and the draft GitHub release with final assets are ready; publishing is the owner's action.
> Date: 2026-12-28 · Windows 10/11 x64 · Chrome + Firefox

## Highlights
- **HTTPS downloads (PJ):** TLS 1.3 downloads through the Blood engine with system trust-store validation, hostname/expiry/chain checks and no plaintext fallback; works with resume, pause and speed limits.
- **TLS speed-cap fix (G4):** the engine now paces actual delivered bytes in 64 KiB batches. TLS reads return at most one <=16 KiB record, while the old code charged a fixed 64 KiB per read (4.01x overcharge). 1 GiB TLS speed-cap scenario: **132.3 s -> 40.4 s** (3.27x faster, within bound).
- **api.json ACL product fix (G2):** `api.json` is written with an `NT AUTHORITY\INTERACTIVE` read ACE so a de-elevated Chrome/Firefox native host can read it from an elevated engine; hello returns `engine.status=ready`. `credentials.json` stays owner-only (`write_owner_only` unchanged).
- **Real browser identities + runtime (PK/G3):** Chrome extension ID `caggjiglglibaojhnehgfphmopcmapab` and Firefox add-on ID `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` across manifests, host allowlist and installer. Chrome matrix **20/20 PASS** with de-elevated Chrome and no harness workaround; Firefox **5/5 PASS** with SHA-256 matches.
- **Desktop shell (PL):** thin .NET 10 WinForms + WebView2 host (`BloodIDM-Shell.exe`) with tray icon, close-to-tray, single-instance focus, engine child lifecycle and token injection. Installer ships it and shortcuts point to it; smoke **33/33 PASS**.
- **Self-contained native test/CI (G1):** vendored CRT shim (`tools/crt-shim/`) + `scripts/native.cmd` (auto-detects Windows SDK + clang, cohort/cache off). Clean-env cold suite **150/150**; GitHub Actions **success** (run `52180448242`: Windows cold native tests + Ubuntu `blood check`).
- **Fresh-profile install test (G5):** temporary local admin user -> default-path install -> engine -> `/ui/` 200 -> RPC ping -> clean uninstall: **PASS** on the final installer.
- **Watchguard:** `scripts/watchguard.mjs` progress monitor (`logs/watchguard.md`, `.jsonl`); cap breaches now trigger a strategy change/checkpoint instead of a full stop.
- **Security follow-ups:** P2 triage completed; H-03, H-07, H-09 fixed; H-04/H-05/H-06 accepted WONTFIX with reasons; H-08 resolved by the shell with the ADR 0003 exception caveat.

## Install
1. Download `BloodIDM-Setup-0.2.0.exe` from the GitHub release assets (owner publishes the draft).
2. Verify SHA-256 (below), then run the installer. It installs per-machine to `C:\Program Files\Blood IDM` (admin required), ships `BloodIDM.exe` (engine), `BloodIDM-Shell.exe` (desktop), `blood-nmh.exe`, UI assets and Chrome/Firefox extension files.
3. Start **Blood IDM** from the Start Menu/Desktop shortcut (launches `BloodIDM-Shell.exe`), or run `BloodIDM.exe --ui ui` for the CLI/engine + loopback UI.
4. Load the extension: Chrome/Brave/Vivaldi via `chrome://extensions` -> Developer mode -> Load unpacked -> `<install>\ext\chrome` (or the v0.2.0 extension zip); Firefox via AMO (owner submission) or temporary add-on from `<install>\ext\firefox`.

### Unsigned build warning
This release is **not code-signed**: `Get-AuthenticodeSignature` reports `NotSigned` for the executables and installer. Windows SmartScreen or browser download protection may show an **unknown publisher** warning or block the download. Only continue if you trust the source and the SHA-256 matches the values below. Code signing is a future owner action.

### SHA-256 (final build artifacts)
| Artifact | Size (bytes) | SHA-256 |
|---|---:|---|
| `BloodIDM.exe` | 2,621,440 | `b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9` |
| `blood-nmh.exe` | 612,864 | `1312919baab2e59bfeb874fe001a8100b50c5176272c6f27a38f93919d2d5cda` |
| `BloodIDM-Shell.exe` | 50,111,195 | `1a73edac8b5a1c7c22d56e242e687f792a88fdd95b185ba4cc9e69cc66d1d8b9` |
| `BloodIDM-Setup-0.2.0.exe` | 48,542,908 | `e68b30b5486d01eb4a5be5de118c8e78fe3cea7408c816507519e408060e5fd7` |
| `BloodIDM-Extension-Chrome-v0.2.0.zip` | 194,510 | `7c9e89e7bc24500a4d18bae4bc223cb7738773e07476423c240d0e3a2d26b826` |
| `BloodIDM-Extension-Firefox-v0.2.0.zip` | 194,236 | `95a66f0f7ba9d1ce26a5671983ff25145f5a795fa4663c4b935f69be3fe8e78d` |

## Verification evidence (real commands/logs)
- **G6 full matrix (one run):** `node scripts/full-matrix.mjs` -> **12/12 PASS, 345.7 s** — `blood check`; cold native 150/150; nmh 33/33; UI 73/73; ext 62/62; ext lint; ext build; spike 12/12; fuzz 50 nmh 4/4; ACL regression PASS; Firefox runtime 5/5; pd-gate 1 GiB HTTP+TLS PASS (219.0 s). Evidence: `logs/full-matrix.md`.
- **G1 native/CI:** clean-env cold `cmd /c scripts\native.cmd test` = 150/150; CI run `52180448242` success (native-windows 150/150; Ubuntu `blood check` ok). Evidence: `logs/g1-native.md`, `.github/workflows/ci.yml`.
- **G2 ACL/browser:** `tests/acl_regression.ps1` PASS (High/elevated engine writes `api.json` with OWNER RIGHTS:(F) + INTERACTIVE:(R); Medium-IL reader reads it and hello -> engine ready; old engine negative control FAIL). De-elevated Chrome 20-site matrix 20/20 PASS, SHA-256 match, media badge 5/5, E_DUPLICATE, 0 crashes, no proxy/icacls/HKCU workaround. Evidence: `logs/g2-acl.md`, `logs/browser-matrix.md`.
- **G3 Firefox runtime:** official Firefox 162.0.2 portable; permanent gecko ID verified at runtime; hello ready; 5/5 real HTTPS takeovers with SHA-256+bytes match, 0 crash. Evidence: `logs/firefox-runtime.md`.
- **G4 TLS:** root cause + fix in `engine/engine/transfer.blood`; batched small gate PASS; full 1 GiB HTTP+TLS gate PASS 222.9 s (`tls_speed` 40.39 s vs 132.26 s baseline); TLS 1.2-only / resumption / proxy CONNECT unsupported and documented after source + runtime probes. Evidence: `logs/g4-tls.md`, `logs/g4-tls-batched-full.md`, `logs/g4-tls-limits-probe.json`, `docs/KNOWN-LIMITATIONS.md`.
- **G5 fresh profile:** final installer (`e68b30b5...`) tested under a temporary local admin user profile: install exit 0, files/hashes match, shell shortcut targets, engine ready, `/ui/` HTTP 200, RPC ping ok, no-token 401, silent uninstall clean; HKCU/HKLM/shortcut cleanup verified. Evidence: `logs/install-smoke-fresh.md`, `scripts/install-fresh.ps1`.
- **G7 rebuild/release:** final binaries rebuilt; installer compiled (ISCC exit 0); extension zips rebuilt; draft release assets replaced and verified `isDraft=true` with matching GitHub digests. Tag `v0.2.0` moved to the final commit (unpublished draft). Evidence: `logs/FINAL-REPORT-v0.2.0.md`.
- **PJ:** 3 public HTTPS downloads with matching SHA-256 (`logs/pj-realworld.md`); local TLS 1.3 gate PASS (`logs/pd-gate.md`).
- **PL:** shell smoke **33/33** on the rebuilt shell (`logs/pl-shell-smoke.json`, `logs/pl-shell.md`).
- **Benchmark (`logs/bench.md`):** HTTP loopback 16 conns 4.98 s / 205.8 MiB/s / 10.1 MiB peak vs 1 conn 5.70 s / 179.8 MiB/s / 8.8 MiB; public HTTPS 16 conns 164.24 s / 6.2 MiB/s / 16.7 MiB vs 1 conn 210.51 s / 4.9 MiB/s / 10.9 MiB.
- **AV:** Windows Defender on-demand scans of the four pre-rebuild artifacts found no threats (`logs/av-scan.md`); rebuilt binaries are the same source plus the G2/G4 fixes, and the final installer was installed/uninstalled cleanly by G5.
- **Installer 0.2.0:** silent default-path install to `C:\Program Files\Blood IDM`, shell + engine + host + UI + ext files, shortcuts -> `BloodIDM-Shell.exe`, `ui\shell` source/bin/obj absent; uninstall removes app dir/shortcuts/HKCU/HKLM while keeping `%LOCALAPPDATA%\BloodIDM`.

## Known limitations / gaps
- **ADR 0003 exception:** the desktop shell is C#/.NET WinForms + WebView2, an explicit interim exception to ADR 0001's Blood-only shell rule; **pending owner confirmation** (`docs/adr/0003-webview2-shell-host-exception.md`). Engine, NMH and API remain 100% Blood. If rejected, revert per the ADR.
- **TLS limits (closed-with-limitation):** TLS 1.3 only (TLS 1.2-only servers fail with no plaintext downgrade; the protocol failure is retried and the job stays `connecting` until cancelled); no session resumption/0-RTT (NewSessionTicket is not cached; `session_reused=false`); no HTTP proxy CONNECT and proxy env vars are ignored (not fail-closed — direct connection). No HTTP/2. Details: `docs/KNOWN-LIMITATIONS.md`.
- **api.json ACL:** INTERACTIVE read applies to interactive logons; service/non-interactive sessions are not granted read. `api.json` still uses loopback bearer-token auth. Secrets remain owner-only.
- **Fresh environment:** default-path install/uninstall was verified with a temporary local admin user profile (new empty profile) on this host, not a fresh Windows VM; the shell GUI was not launched in that test (installed hash + shortcut target verified). Leftover temp `BloodFreshTmp*` users/profiles from the test remain loaded and need admin logoff/removal (not a product defect).
- **P2 residuals:** H-04, H-05, H-06 remain WONTFIX/accepted per `logs/p2-triage.md`.
- **Distribution:** Firefox AMO / Edge Add-ons submissions are owner-only manual steps (`docs/store-listing/owner-actions.md`); `ui\shell` source/bin/obj are not shipped.
- **Build environment:** native Blood linking needs the vendored CRT shim (`tools/crt-shim/`) + Windows Kits 10 x64 SDK + LLVM clang; use `scripts\native.cmd`. Bare `blood test` does not set `LIB`/`INCLUDE`. VS Build Tools are not required. CI Windows job needs the standard windows-latest image; Ubuntu CI runs `blood check` only (VM engine refuses host-effect tests on Linux).
- **Unsigned binaries** — SmartScreen unknown-publisher warning; code signing is an optional owner action.

## Owner actions before/at publish
1. **Publish the draft release** (`docs/OWNER-ACTIONS.md`): https://github.com/morshedmilton/blood-idm/releases/tag/untagged-202ad2de89ed7935daf5 — `gh release edit v0.2.0 --draft=false`. Do not publish before checking assets match the SHA-256 table above.
2. Confirm or reject **ADR 0003** (.NET shell exception).
3. **Re-enable Windows Firewall** (currently OFF): `netsh advfirewall set allprofiles state on`.
4. Submit extensions to **Firefox AMO** and **Edge Add-ons** (free plan); Chromium users get the zip.
5. Optional: Chrome Web Store ($5), code-signing certificate, fresh Windows VM test; clean up leftover `BloodFreshTmp*` profiles.
