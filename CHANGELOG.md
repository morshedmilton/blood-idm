# Changelog

All notable changes to Blood IDM are recorded in this file. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
