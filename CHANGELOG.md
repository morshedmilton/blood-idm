# Changelog

## [0.4.0] — IDM parity and slim (released 2026-12-29)

- Auto-takeover on click (T1a), always-enabled context menu (T1b), video overlay + YouTube format menu + any-site fetch (T1c, with honest SABR/no-muxer limitations).
- Slim framework-dependent installer 6,118,214 B (6.1 MB) — hard cap <11.98 MB pass; no .NET/WebView2 runtime bundled; system Evergreen WebView2 + .NET 10 runtime bootstrap only if missing.
- Canonical owner in-app logo unified everywhere; humanized README + measured Blood/IDM/FDM comparison; Windows Search App Paths/AUMID fix; independent tester PASS with documented limits; v0.4.0 release + verifier report.
- Silent uninstall removes app/shortcuts/registry but keeps `%LOCALAPPDATA%\BloodIDM` user data by default; interactive prompt defaults to No for data deletion (`installer/bloodidm-v04.iss`, `logs/t2-uninstall-fix-v04.md`).
- Full matrix PASS 12/12 (411.7 s); ext 100/100, UI 73/73, native 153/153, NMH 36/36.

All notable changes to Blood IDM are recorded in this file. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.3.0] — public launch (released 2026-12-29)

v0.3.0 "public launch" tasks T0–T8 complete. Public release: https://github.com/morshedmilton/blood-idm/releases/tag/v0.3.0

### Added
- **T2 — brand assets.** Blood-drop logo set in `assets/logo/` (favicons 16–64, app icons 256/512/1024/4K,
  light/dark variants, `.ico` files, 1280×640 banners, SVG sources and build/verify scripts). Commit `cedb479`.
- **T7 — audit report.** `logs/audit-v03.md`: repo-wide secret scan, dependency audit, lint/test results,
  TODO sweep, license header check, local-path findings and CI status.

### Changed
- **T0 — v0.2.0 re-verified.** All hashes/tag/CI/release claims re-audited; release asset count fixed (3 → 6
  uploaded: engine, NMH host, shell exe). `logs/t0-reverify.md`.
- **T1 — v0.2.0 published public.** Tag `v0.2.0`, 6 assets, anonymous release page 200 and installer download
  200 (48,542,908 B). https://github.com/morshedmilton/blood-idm/releases/tag/v0.2.0 — `logs/t1-publish.md`.
- **Security/hygiene (T7):** stale `.mcp.json` (old editor sketch, no secrets) removed; `.gitignore` now ignores
  `.env*`, `*.p12`, `*.pfx`, `*.snk`, `*.jks`, `*.keystore`, `credentials.json`, `.mcp.local.json`.
- **Clean-room wording (T7):** `AGENT.md` no longer says to clone a commercial product; states the original,
  clean-room product goal (public standards + observed behaviour only).
- **Docs:** `docs/KNOWN-LIMITATIONS.md` now carries the exact TLS support matrix (TLS 1.3 only; no TLS 1.2 or
  older; no session resumption/0-RTT; no proxy CONNECT; proxy env vars ignored; HTTP/2 not supported),
  unsigned/SmartScreen note and fresh-VM-not-done status. `AGENTS.md`, `AUTOLOOP.md`, `BLOCKED.md` synced
  for v0.3.0.

### Verified in the audit (T7)
- Secret scan: 0 `gh*`/`github_pat_`/`AKIA`/real-key hits in tracked files; only the `Blood IDM Test CA`
  self-signed TLS fixture key (`tests/fixtures/tls/server.key`) and a 64-zero dummy bearer string in an API
  test.
- `node ext/scripts/lint.mjs` clean; `node --test ui/tests` 73/73 pass; `node --test ext/tests` 62/62 pass.
- Latest green CI run `52331302959` on commit `8ab3a6a` (both jobs success).
- Dependencies: no npm packages in ui/ or ext/; only vendored `ui/vendor/anime.min.js` v3.2.2 (MIT license file
  present); Blood deps `tls` + `tls.io` pinned to upstream tag `v0.0.25` in `package.lock`.

[0.3.0]: https://github.com/morshedmilton/blood-idm/releases/tag/v0.3.0

### v0.3.0 launch additions (T3–T6, T8)
- **T3 — README + purge:** world-class English README (banner, badges, comparison table, real screenshots + GIF, benchmark chart, FAQ, roadmap) and repo-wide local-path purge with `tools/check-local-paths.mjs` gate (0 hits); repo topics set.
- **T4 — glass UI (fallback, scored 15/20):** borderless shell + real Windows DWM Acrylic blur-behind, blood-red dark glass redesign, frameless titlebar; UI tests 73/73; ADR 0004 + `logs/ui-native.md`. BloodUI native rewrite blocked by Blood 0.0.25 package capability checks and no upstream LICENSE.
- **T5 — self-contained installer v0.3.0:** bundles .NET 10 self-contained shell + WebView2 Fixed Version 159.0.4402.78, engine, NMH, UI, extensions; `/S` + `/quiet`, optional `/TASKS=autostart`, clean uninstall, Chrome/Firefox/Edge native host keys. Fresh-profile test 40/40 PASS (`logs/install-fresh-v03.md`).
- **T6 — extension final:** Chrome/Edge v0.3.0 zip + Firefox v0.3.0 zip, store listings + privacy policy, Chrome 19/20 real-site matrix (one real-server Cloudflare 403), Firefox 5/5, Edge sideload PASS.
- **T8 — release:** v0.3.0 published public with 7 assets; full matrix PASS 12/12 (365.0 s) on final tree; independent verifier `logs/verifier-v0.3.0.md`; final report `logs/FINAL-REPORT-v0.3.0.md`.

## [0.2.0] — `D` (published public)

### Added
- **PJ — TLS/HTTPS downloads.** `https://` dials TCP, completes a TLS 1.3 handshake through `tls.io` with the system trust store, verifies hostname/expiry/chain, negotiates ALPN `http/1.1`, streams over `tls.io.Stream`; TLS failures return `ProtoError.Tls` with no plaintext fallback. Verified with 3 public HTTPS URLs (SHA-256 matched) and the local TLS 1.3 gate.
- **PK-1 — real browser identities.** Chrome extension ID `caggjiglglibaojhnehgfphmopcmapab` and Firefox add-on ID `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` wired through extension manifests, NMH caller allowlist and host manifests.
- **PL — desktop shell.** Thin .NET 10 WinForms + WebView2 host `ui/shell/` -> `BloodIDM-Shell.exe`: engine child lifecycle, WebView2 UI, token config injection, tray icon/close-to-tray, single-instance focus, open/reveal/folder picker. Smoke **33/33** (`logs/pl-shell-smoke.json`, `logs/pl-shell.md`).
- **G3 — Firefox runtime verification.** Official Firefox 162.0.2 portable; permanent gecko ID verified at runtime; `connectNative` hello ready; 5/5 real HTTPS takeovers with SHA-256+bytes match; 0 crash (`logs/firefox-runtime.md`, `scripts/firefox-runtime.mjs`).
- **G5 — fresh-profile install test.** Temporary local admin user -> default-path install (`C:\Program Files\Blood IDM`) -> engine -> `/ui/` 200 -> RPC ping ok -> clean uninstall; final installer PASS (`logs/install-smoke-fresh.md`, `scripts/install-fresh.ps1`).
- **G6 — one-command full matrix.** `scripts/full-matrix.mjs` now runs 12 steps: check, cold native, nmh, UI, ext tests/lint/build, spike, fuzz, ACL regression, Firefox runtime, 1 GiB HTTP+TLS pd-gate. Single run **12/12 PASS, 345.7 s** (`logs/full-matrix.md`).
- **Watchguard / agent inventory.** `scripts/watchguard.mjs` progress monitor with strategy-change on cap breach; `logs/agency-agents-inventory.md`; `AUTOLOOP.md`; `docs/OWNER-ACTIONS.md`.
- **Release engineering (PM/G7).** Installer 0.2.0 (Inno Setup 6) ships engine, NMH, shell, UI assets and extensions; final binaries rebuilt and draft release assets replaced (installer `e68b30b5...`, shell `1a73edac...`, engine `b864910d...`, host `1312919b...`; zips `7c9e89e7...`, `95a66f0f...`). Bench `logs/bench.md`, AV `logs/av-scan.md`.

### Fixed
- **G2 — api.json ACL:** elevated engine writes `api.json` with SDDL `D:P(A;;GA;;;OW)(A;;GR;;;IU)` via `write_api_readable`; de-elevated native host reads it and hello returns `engine.status=ready`. `write_owner_only` unchanged for `credentials.json`. Harness workaround removed from `tests/browser_matrix.mjs`; regression `tests/acl_regression.ps1` PASS, old engine negative control FAIL. Real Chrome matrix 20/20 PASS de-elevated.
- **G4 — TLS speed cap:** `engine/engine/transfer.blood` charged fixed 64 KiB per read while TLS reads return <=16 KiB records (4.01x overcharge). Now paces actual bytes in 64 KiB batches; 1 GiB TLS speed scenario 132.3 s -> 40.4 s; batched full 1 GiB HTTP+TLS gate PASS 222.9 s. TLS 1.2-only / resumption / proxy CONNECT remain unsupported (closed-with-limitation, documented).
- **G1 — native test/CI:** vendored CRT shim `tools/crt-shim` + rewritten `scripts/native.cmd` (auto Windows SDK + clang, `BLOOD_TEST_COHORT=0`, `BLOOD_NO_VERDICT_CACHE=1`); clean-env cold native 150/150; GitHub Actions green run `52180448242`; `.gitattributes` pins LF manifests; Ubuntu CI installs Blood and runs `blood check`.
- **H-03 (P2):** `download.add` persists secret headers per host into owner-only `credentials.json`; `state.json` holds no secrets.
- **H-07 (P2):** oversized engine replies that cannot fit one 1 MiB NMH frame map to an `E_TOO_LARGE` error frame.
- **H-09 (P2):** `ui_file_path` rejects Windows trailing-space/dot segments and colon/ADS names after percent-decoding; tests added.
- H-04/H-05/H-06 (P2) reviewed and accepted WONTFIX with reasons in `logs/p2-triage.md`.

### Verified in 0.2.0
- `blood check` exit 0; cold native 150/150; nmh 33/33; UI 73/73; ext 62/62; spike 12/12; fuzz 50 nmh 4/4; ACL regression PASS; Firefox 5/5; pd-gate 1 GiB HTTP+TLS PASS; all in one `logs/full-matrix.md` run.
- **PK-2:** real Chrome 20-site takeover matrix 20/20 PASS, SHA-256 match, media badge 5/5, duplicate guard pass, 0 crashes (`logs/browser-matrix.md`).
- **G3 Firefox:** 5/5 takeovers SHA-256+bytes match, real Firefox 162.0.2, permanent ID verified (`logs/firefox-runtime.md`).
- **G4 TLS:** 1 GiB gate PASS in 222.9 s; tls_speed 40.39 s vs 132.26 s baseline (`logs/g4-tls.md`, `logs/g4-tls-batched-full.md`).
- **G5 install:** fresh-profile default-path install/uninstall PASS on final installer (`logs/install-smoke-fresh.md`).
- **Shell:** smoke 33/33 on rebuilt shell; 6 screens, tray, close-to-tray, single-instance focus, clean exit + engine stop + stale `api.json` removal.
- **Benchmark (1 GiB):** local HTTP 16 conns 4.98 s / 205.8 MiB/s / 10.1 MiB peak vs 1 conn 5.70 s / 179.8 MiB/s / 8.8 MiB; public HTTPS 16 conns 164.24 s / 6.2 MiB/s / 16.7 MiB vs 1 conn 210.51 s / 4.9 MiB/s / 10.9 MiB (`logs/bench.md`).
- **Defender:** scans of the four pre-rebuild artifacts found no threats; NotSigned (`logs/av-scan.md`).
- **Release:** tag `v0.2.0` published public with final installer, engine, NMH host, shell exe and extension zips (6 assets; `logs/t1-publish.md`).

### Known gaps / warnings in 0.2.0
- **Unsigned:** binaries and installer have no Authenticode signature (NotSigned); SmartScreen may warn. Verify SHA-256 in `docs/release-notes-v0.2.0.md`.
- **ADR 0003 exception:** desktop shell is .NET/C# WinForms + WebView2, explicit interim exception to ADR 0001, pending owner confirmation. Engine/NMH/API remain 100% Blood.
- **TLS limits:** TLS 1.3 only (no TLS 1.2-only servers), no session resumption/0-RTT/HTTP/2; proxy CONNECT unsupported and env proxy vars ignored (not fail-closed). See `docs/KNOWN-LIMITATIONS.md`.
- **Install test scope:** fresh empty Windows user profile on the same host (non-interactive scheduled task), not a fresh VM; shell GUI not launched there; leftover temp profiles need admin cleanup.
- **Distribution:** Firefox AMO and Edge Add-ons submissions are owner-only steps (`docs/store-listing/owner-actions.md`); Chrome/Brave/Vivaldi zip + Load unpacked.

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
