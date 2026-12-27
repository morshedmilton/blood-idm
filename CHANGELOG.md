# Changelog

All notable changes to Blood IDM are recorded in this file. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.0] — 2026-12-28 (draft release prep; tag/publish owner action)

### Added
- **PJ — TLS/HTTPS downloads.** `https://` now dials TCP, completes a TLS 1.3 handshake through `tls.io` with the system trust store, verifies hostname/expiry/chain, negotiates ALPN `http/1.1`, and streams over `tls.io.Stream`; TLS failures return `ProtoError.Tls` with no plaintext fallback. Verified against 3 public HTTPS URLs (SHA-256 matched) and a local TLS 1.3 fixture gate (8 scenarios, 1 GiB, resume, pause, speed cap — `logs/pd-gate.md`, `logs/pj-realworld.md`, `logs/pj-engine-tests.md`).
- **PK-1 — real browser identities.** Chrome extension ID `caggjiglglibaojhnehgfphmopcmapab` and Firefox add-on ID `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` are wired through the extension manifests, NMH caller allowlist and host manifests; native-messaging handshake verified (`logs/pk-1-ids.md`, `logs/pk-native-handshake.json`).
- **PL — desktop shell.** Thin .NET 10 WinForms + WebView2 host `ui/shell/` → `build/BloodIDM-Shell.exe` (single-file self-contained): engine child lifecycle, WebView2 UI, token config injection, tray icon/close-to-tray, single-instance focus, open/reveal/folder picker. Smoke **33/33** (`logs/pl-shell-smoke.json`, `logs/pl-shell.md`, screenshots `logs/pl-shell-shots/`). Installer 0.2.0 ships the shell and points Start Menu/Desktop shortcuts to it.
- **Watchguard.** `scripts/watchguard.mjs` supervisor polls workflow progress signals (source mtimes, git HEAD, run state, hook state), emits ALIVE / WAITING / STALLED / DEAD verdicts, enforces the hard caps (3 recoveries/phase, 6 total, 12 h, 3 consecutive failures) and writes `logs/watchguard.md` / `.jsonl`; fixed a duplicate `firstEver` declaration so the loop runs (`80d0934`).
- **Release engineering (PM).** Windows installer `installer/bloodidm.iss` bumped to 0.2.0, rebuilt `dist/BloodIDM-Setup-0.2.0.exe` (Inno Setup 6); includes engine, NMH, shell, UI assets and extensions (excludes `ui/shell` source/bin/obj); default-path install at `C:\Program Files\Blood IDM`, shell shortcuts, HKCU native-host registration. AV scan clean and bench evidence in `logs/av-scan.md`, `logs/bench.md`.

### Fixed
- **H-03 (P2)** — `download.add` now persists secret headers per host into owner-only `credentials.json` (engine-spec §5.3.7 / FR-55); `state.json` still holds no secrets.
- **H-07 (P2)** — oversized engine replies that cannot fit one 1 MiB NMH frame now map to an `E_TOO_LARGE` error frame instead of closing the port.
- **H-09 (P2)** — `ui_file_path` rejects Windows trailing-space/dot segments and colon/ADS names after percent-decoding; tests added.
- H-04/H-05/H-06 (P2) reviewed and accepted as WONTFIX with reasons in `logs/p2-triage.md` (no secrets in state/log files; DACL test needs new FFI outside scope; single-instance TOCTOU matches frozen spec).

### Verified in 0.2.0
- `blood check` exit 0; native `blood test engine` 105/105 passed (with local CRT shim env); targeted H-03 and H-07 tests pass.
- **PK-2:** real Chrome 20-site takeover matrix **20/20 PASS**, SHA-256 matches, media badge 5/5, duplicate guard pass, 0 crashes (`logs/browser-matrix.md`).
- **Benchmark (1 GiB):** local HTTP 16 conns 4.98 s / 205.8 MiB/s / 10.1 MiB peak vs 1 conn 5.70 s / 179.8 MiB/s / 8.8 MiB peak; public HTTPS 16 conns 164.24 s / 6.2 MiB/s / 16.7 MiB vs 1 conn 210.51 s / 4.9 MiB/s / 10.9 MiB (`logs/bench.md`).
- **Installer 0.2.0:** silent default-path install + uninstall verified on this machine; app dir, shortcuts, HKCU keys and uninstall key removed cleanly, `%LOCALAPPDATA%\BloodIDM` user data kept; installed shell hash/version and shortcut targets checked. No fresh Windows VM/profile was available (gap).
- **Defender:** on-demand scans of `BloodIDM.exe`, `blood-nmh.exe`, `BloodIDM-Shell.exe` and the installer found no threats (`logs/av-scan.md`).

### Known gaps / warnings in 0.2.0
- **Unsigned:** binaries and installer have no Authenticode signature (`NotSigned`); Windows SmartScreen may warn about an unknown publisher. Verify SHA-256 hashes in `logs/av-scan.md`.
- **ADR 0003 exception:** the desktop shell is .NET/C# WinForms + WebView2, not Blood — an explicit interim exception to ADR 0001, pending owner confirmation. Engine/NMH/API remain 100% Blood.
- **TLS limits:** TLS 1.3 only (no TLS 1.2-only servers), no session resumption/0-RTT/HTTP/2/proxy CONNECT; HTTPS bench used a public host because the local test CA is trusted only by the gate driver.
- **Install test limits:** same Windows user profile, not a fresh VM; H-04/H-05/H-06 P2 residuals remain accepted.
- **Distribution:** store submissions (Firefox AMO, Edge Add-ons) and publishing the release/tag are owner-only actions; see `docs/store-listing/owner-actions.md`.

[0.2.0]: https://github.com/morshedmilton/blood-idm/releases/tag/v0.2.0

## [0.1.0] — 2026-12-26

First release. Windows 10/11 x64, Chrome + Firefox, core engine in Blood.

### P0 — project setup
- Repository skeleton (`engine/`, `nmh/`, `ext/`, `ui/`, `tests/`, `scripts/`, `docs/`), `AGENT.md` master plan, `STATE.json` loop state, `workspace.blood` (spike, engine, nmh members).

### PA — behavioural evidence
- Clean-room evidence notes under `docs/rea-evidence/`: engine segmentation, protocols and media, browser integration, queue and state, UI behaviour. Behaviour only — no vendor code, strings or assets.

### PB — specifications
- Frozen `docs/specs/`: `FRD.md` (FR-01 – FR-59 with acceptance criteria), `engine-spec.md` (module contracts), `nmh-protocol.md` (browser ↔ host ↔ engine protocol v1), `ui-spec.md` (screens, tokens, motion, accessibility).
- ADR 0001 (module boundaries and data flow) and ADR 0002 (`.bloodpart` state store, API token auth, clean-room rules).

### PC — Blood readiness and spike
- Pure-Blood ranged-download spike (`spike/`): N connections, part files, assembly, SHA-256 verification; 12 spike tests.

### PD — core engine (Blood)
- **URL + job model** (`engine/engine/url.blood`, `job.blood`): URL parsing/normalisation, job states, filename sanitising, header assembly.
- **HTTP protocol** (`engine/protocols/http.blood`): request encoding, response head parsing, framing (Content-Length, chunked), redirects, status mapping, `Content-Disposition`, timeout config.
- **State store and OS seam** (`engine/statestore/store.blood`, `engine/os/os.blood`): crash-safe `.bloodpart` save/load, part I/O, atomic assembly, `state.json` index, owner-only file DACL, free-space and known-folder queries.
- **Segmented transfer engine** (`engine/engine/transfer.blood`): initial probe, dynamic splitting up to 16 connections, growth, retry/backoff, pause/resume, change detection, single-range fallback, speed pacing, assembly.
- **Queue, scheduler and runner** (`engine/queue/`): boot (single-instance check, quarantine, temp-root re-derive, orphan sweep), job/queue/category/settings operations, scheduler (`due`), rolling traffic quota, pump, record folding, runner lifecycle.
- **Local JSON-RPC API** (`engine/api/`): loopback listener on `127.0.0.1:0`, `api.json` descriptor (owner-only, fresh token per start), `POST /rpc` dispatch with host/origin/token guards, `GET /ui/…` static frontend with CSP, all queue/job/category/settings/quota/media methods.
- PD e2e gate driver (`engine/engine/gate.blood`): 1 GiB download over the loopback fixture with 16+ segments, kill-and-resume, pause/resume, speed cap.

### PE — native messaging host (Blood)
- `nmh/`: stdio framing (4-byte length, 1 MiB cap), protocol v1 envelope validation, version handshake, engine bridge over the local API, caller allowlist, Chrome/Firefox host manifests and registry mapping.

### PF — browser extension
- `ext/`: one vanilla-JS source tree built into Chrome MV3 and Firefox MV3 packages (`ext/dist/chrome`, `ext/dist/firefox`).
- Download takeover, page media detection (video/audio/HLS/DASH candidates, badge + popup), context menus, "Download all links…" batch page (200-item cap), address guard (http/https only; no localhost/private/reserved hosts), host-only cookies, native messaging client with lazy connect, ping and reconnect backoff.

### PG — glass UI
- `ui/`: glassmorphism frontend (HTML/CSS/JS, no framework) for the local API: dashboard, queues, job progress, speed graph, settings; design tokens, keyboard navigation, reduced-motion support, WCAG AA contrast tests.
- Original brand artwork (`ui/assets/`): `logo-16.png` … `logo-1024.png`, `favicon.*`, `icon.ico`, brand guide `ui/assets/LOGO.md`.

### PH — testing and hardening
- `scripts/full-matrix.mjs`: one command runs the whole matrix (typecheck, native tests, UI tests, extension tests, extension build, spike, fuzz, 1 GiB gate) and writes `logs/full-matrix.md`.
- `scripts/native.cmd`: MSVC/clang build and test wrapper with cohorting off and cold test verdicts.
- Hardening review (`logs/hardening-review.md`): 0 open P0/P1. Fixed: cross-origin redirect leaked `Proxy-Authorization` (P1); NMH `encode_frame` accepted 0/1-byte frames (P2).
- Recorded results: `blood check` exit 0; 150 native Blood tests passed; 73 UI tests; 62 extension tests; 12 spike tests; NMH fuzz; 1 GiB @ 16 parts gate PASS (HTTPS leg documented gap).

### PI — release
- `engine/app.blood`: production entry `BloodIDM.exe` — boots with `%LOCALAPPDATA%\BloodIDM` + `%USERPROFILE%\Downloads`, runs the runner and the API/UI server in one scope, prints `Blood IDM ready at http://127.0.0.1:<port>/ui/`, optional `--ui <dir>`, exit code 3 with `Blood IDM is already running (pid N)` on a second start.
- `README.md`, `LICENSE` (Apache License 2.0), `CHANGELOG.md`, store listing text for Chrome Web Store and Firefox Add-ons (`docs/store-listing/`).
- Windows installer (`installer/bloodidm.iss`, Inno Setup 6) → `dist\BloodIDM-Setup-0.1.0.exe`: installs `BloodIDM.exe`, `blood-nmh.exe`, `ui\`, `ext\dist\chrome`, `ext\dist\firefox`, host manifests, README/LICENSE; Start Menu + Desktop shortcuts; per-user Chrome/Firefox native messaging registry keys; host manifests written with the real installed `blood-nmh.exe` path; uninstall asks (default: keep) before deleting `%LOCALAPPDATA%\BloodIDM`. Install/uninstall smoke in `logs/install-smoke.md`.
- Extension manifests now declare `icons` (16/32/48/128/256 from `ui/assets/logo-*.png`); `ext\dist\chrome` and `ext\dist\firefox` rebuilt.

### Known gaps in 0.1.0
- HTTPS/TLS is not wired into the HTTP module yet; HTTPS downloads stay in `connecting`.
- No code signing yet: the installer and binaries are unsigned.
- No WebView2 shell glue yet.
- Extension store screenshots and the actual Chrome Web Store / addons.mozilla.org submissions are manual steps (see `docs/store-listing/`).

[0.1.0]: https://github.com/morshedmilton/blood-idm/releases/tag/v0.1.0
