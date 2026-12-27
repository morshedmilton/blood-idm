# Blood IDM v0.2.0 — draft release notes

> Status: **draft release prep** (not published). Git tag / GitHub release publishing is the owner's action; PM did not commit, tag or push.
> Date: 2026-12-28 · Windows 10/11 x64 · Chrome + Firefox

## Highlights
- **HTTPS downloads (PJ):** TLS 1.3 downloads through the Blood engine with system trust-store validation, hostname/expiry/chain checks and no plaintext fallback; works with resume, pause and speed limits.
- **Real browser identities (PK):** Chrome extension ID `caggjiglglibaojhnehgfphmopcmapab` and Firefox add-on ID `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` across extension manifests, native-messaging host allowlist and installer manifests.
- **Desktop shell (PL):** thin .NET 10 WinForms + WebView2 host (`BloodIDM-Shell.exe`) with tray icon, close-to-tray, single-instance focus, engine child lifecycle and token injection. The installer now ships it and points Start Menu/Desktop shortcuts to it.
- **Watchguard:** `scripts/watchguard.mjs` progress monitor (`logs/watchguard.md`, `.jsonl`).
- **Security follow-ups:** P2 triage completed; H-03 (secret-header persistence), H-07 (oversized NMH reply now an `E_TOO_LARGE` error frame) and H-09 (Windows trailing-space/dot and ADS path guard) fixed; H-04/H-05/H-06 WONTFIX with reasons; H-08 resolved by the shell with the ADR 0003 exception caveat.

## Install
1. Download `BloodIDM-Setup-0.2.0.exe` from the GitHub release assets (owner attaches it).
2. Verify SHA-256 (see below), then run the installer. It installs per-machine to `C:\Program Files\Blood IDM` (admin required), ships `BloodIDM.exe` (engine), `BloodIDM-Shell.exe` (desktop), `blood-nmh.exe`, UI assets and Chrome/Firefox extension files.
3. Start **Blood IDM** from the Start Menu/Desktop shortcut (launches `BloodIDM-Shell.exe`), or run `BloodIDM.exe --ui ui` for the CLI/engine + loopback UI.
4. Load the extension: Chrome/Brave/Vivaldi via `chrome://extensions` → Developer mode → Load unpacked → `<install>\ext\chrome` (or the v0.2.0 extension zip from the release assets); Firefox via AMO (owner submission) or temporary add-on from `<install>\ext\firefox`.

### Unsigned build warning
This release is **not code-signed**: `Get-AuthenticodeSignature` reports `NotSigned` for `BloodIDM.exe`, `blood-nmh.exe`, `BloodIDM-Shell.exe` and `BloodIDM-Setup-0.2.0.exe`. Windows SmartScreen or browser download protection may show an **unknown publisher** warning or block the download. Only continue if you trust the source and the SHA-256 matches the values below. Code signing is a future owner action.

### SHA-256 (current build artifacts)
| Artifact | Size (bytes) | SHA-256 |
|---|---:|---|
| `BloodIDM.exe` | 2,620,416 | `A071B4EC6FEE53BC64A7881115348CCAF7F806349047A769996EA837AB546FF8` |
| `blood-nmh.exe` | 612,864 | `28CD2B2DF235E2E69F5192D8D2FA83076E63A7EF7762C02C315A3E3775EF86F5` |
| `BloodIDM-Shell.exe` | 50,111,195 | `9255A3FF38A658DAF4450AE3609CC41BBE41612E162944DFE744CF143130C13B` |
| `BloodIDM-Setup-0.2.0.exe` | 48,543,069 | `C9A6B03619B6B9670F1CCF10B577C1581447FC745FBCA609987AA36E6C54BD9D` |

## Verification evidence (real commands/logs)
- `blood check` → `ok: check`; native `blood test engine` → `105/105 passed` (with local CRT shim; see `logs/pj-engine-tests.md`, `logs/p2-triage.md`).
- PJ TLS: 3 public HTTPS downloads with matching SHA-256 (`logs/pj-realworld.md`); 8-scenario local TLS 1.3 1 GiB gate PASS (`logs/pd-gate.md`).
- PK-1/PK-2: real-Chrome 20-site takeover matrix **20/20 PASS**, SHA-256 match, media badge 5/5, duplicate guard pass, 0 crashes (`logs/browser-matrix.md`, `logs/pk-1-ids.md`).
- PL shell smoke **33/33** (`logs/pl-shell-smoke.json`, `logs/pl-shell.md`).
- Benchmark (`logs/bench.md`, `scripts/bench.mjs`):

| Protocol | Connections | Payload | Time | Throughput | Engine peak RAM |
|---|---:|---:|---:|---:|---:|
| HTTP (loopback fixture) | 16 | 1 GiB | 4.98 s | 205.8 MiB/s | 10.1 MiB |
| HTTP (loopback fixture) | 1 | 1 GiB | 5.70 s | 179.8 MiB/s | 8.8 MiB |
| HTTPS (public ThinkBroadband 1GB.zip) | 16 | 1,073,725,334 B (~1 GiB) | 164.24 s | 6.2 MiB/s | 16.7 MiB |
| HTTPS (public ThinkBroadband 1GB.zip) | 1 | 1,073,725,334 B (~1 GiB) | 210.51 s | 4.9 MiB/s | 10.9 MiB |

- Installer: ISCC 6 compile exit 0; silent default-path install to `C:\Program Files\Blood IDM` verified (engine/NMH/shell/UI/ext files, shell hash, HKCU native-host registration, Start Menu + Public Desktop shortcut targets = `C:\Program Files\Blood IDM\BloodIDM-Shell.exe`, uninstall `DisplayVersion=0.2.0`, `ui\shell` source/bin/obj absent). Silent uninstall exit 0 removed app dir, both shortcuts, HKCU native-host keys and the uninstall key while keeping `%LOCALAPPDATA%\BloodIDM` user data. Pre-existing repo HKCU values restored.
- AV: Windows Defender on-demand scans of the four artifacts found no threats (`logs/av-scan.md`).

## Known limitations / gaps
- **ADR 0003 exception:** the desktop shell is C#/.NET WinForms + WebView2, an explicit interim exception to ADR 0001's Blood-only shell rule; it is **pending owner confirmation** (`docs/adr/0003-webview2-shell-host-exception.md`). Engine, NMH and API remain 100% Blood. If not confirmed, revert the shell per the ADR.
- **TLS:** TLS 1.3 only; no TLS 1.2-only fallback, session resumption, 0-RTT, HTTP/2 or proxy CONNECT. The local TLS fixture CA is trusted only by the PD gate driver (`BLOODIDM_TLS_ROOT_PEM`), not the production app (system trust store); the HTTPS bench therefore uses a public 1 GiB file (ThinkBroadband). OVH 1GiB was unstable (engine exit 1 / 4294967295, later TCP timeout) and is not used for numbers.
- **Fresh environment:** default-path install/uninstall was verified on the existing Windows user profile, not a fresh VM/clean profile. UAC elevation was already available (admin shell); the installer's `PrivilegesRequired=admin` + HKCU writes warning is known.
- **P2 residuals:** H-04 (state.json/engine.log use inherited user-profile ACL, no secrets inside), H-05 (DACL assertion is manual; no automated ACL test), H-06 (single-instance TOCTOU matches spec; no OS mutex) remain WONTFIX/accepted per `logs/p2-triage.md`.
- **Distribution:** Firefox AMO / Edge Add-ons submissions and Chrome-release extension zip publishing are owner-only manual steps (`docs/store-listing/owner-actions.md`); `ui\shell` source/bin/obj are not shipped (only `BloodIDM-Shell.exe`).
- **Build environment:** native Blood link needs the local CRT shim env (`LIB`/`INCLUDE` → `%TEMP%\blood-msvc-shim` + Windows SDK 10.0.26100.0); default `scripts\native.cmd` fails without it. CI should bake the shim.

## Owner actions before/at publish
1. Confirm **ADR 0003** (.NET shell exception) or revert the shell; owner owns that decision.
2. Review/commit all PM/PL/PK changes, create tag `v0.2.0` (PM did not tag), push, draft GitHub release with `dist/BloodIDM-Setup-0.2.0.exe` (+ extension zip) attached; publish only by owner click.
3. Optionally run the install test in a fresh Windows VM/clean profile and attach a code-signing certificate for a future release.
4. Submit Firefox AMO / Edge Add-ons listings and publish the Chrome load-unpacked zip per `docs/store-listing/owner-actions.md`.
5. If ADR 0003 is rejected, rebuild the installer without `BloodIDM-Shell.exe` and point shortcuts back to `BloodIDM.exe` (or wait for a Blood FFI shell).
