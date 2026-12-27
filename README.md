<p align="center">
  <img src="ui/assets/logo-512.png" alt="Blood IDM" width="140">
</p>

<h1 align="center">Blood IDM</h1>

<p align="center">Free, open-source, IDM-class download manager for Windows — core engine written 100% in Blood.</p>

- Repository: <https://github.com/morshedmilton/blood-idm>
- License: [Apache License 2.0](LICENSE)
- Platform: Windows 10 (22H2+) / 11 x64 · Chrome + Firefox · current release **v0.1.0**, v0.2.0 in preparation

Blood IDM is a segmented download manager. A small Blood engine downloads files over HTTP/HTTPS with
multiple connections (up to 16), splits segments while a transfer runs, resumes after pause or
crash, and serves a glassmorphism web UI and a local JSON-RPC API on `127.0.0.1`. Chrome and
Firefox extensions catch browser downloads, report videos/audio on pages, and pass them to the
engine through a native messaging host (also written in Blood).

## Features

**Download engine (Blood, `engine/`)**
- Segmented HTTP/HTTPS download engine (TLS 1.3, system trust store): up to 16 connections, dynamic segment splitting, single-range fallback when a server ignores `Range`.
- Resume after pause or kill: per-job `.bloodpart` state, change detection (ETag / Last-Modified / size), part files, atomic assembly into the destination file.
- Retry with bounded backoff, connect/idle timeouts, redirect following (secrets dropped on cross-origin redirects), `Content-Disposition` filename parsing, chunked framing, Basic auth pass-through.
- Speed limit (global and per-job), per-site connection caps, disk-space preflight.
- Queues with concurrency limits and a scheduler (start/stop time, weekday mask, one-time date, repeat, retry cap).
- Rolling traffic quota (per-minute buckets, 24 h window), categories by extension + site pattern, duplicate-URL guard, atomic replace at final rename.
- Crash recovery: `state.json` index with quarantine of corrupt files, jobs re-derived from temp dirs, orphan sweep logged to `engine.log`.
- Single instance per user (`%LOCALAPPDATA%\BloodIDM\api.json` + alive-pid + authenticated `ping`).

**Local API and UI server (`engine/api/`)**
- JSON-RPC 2.0 over loopback `POST /rpc` with a fresh 64-hex token per start, constant-time token check, exact `Host` check and loopback `Origin` guard.
- Serves the static UI on `GET /ui/…` from the same listener (path-traversal safe, CSP header, no token needed).
- Queue, job, category, settings, quota and media methods used by the extension host and the UI.

**Native messaging host (Blood, `nmh/`)**
- `blood-nmh.exe`: stdio framing (4-byte length, 1 MiB cap), protocol v1 envelope validation, version handshake, engine bridge over the local API, caller allowlist.

**Browser extension (vanilla JS, `ext/`)**
- One source tree built for Chrome MV3 and Firefox MV3.
- Browser download takeover: pauses the browser download, adds the job to the engine, cancels or resumes the browser download based on the engine reply.
- Page media detection: `<video>`/`<audio>`/`<source>` elements plus response-header observation for `video/*`, `audio/*`, `.m3u8`, `.mpd`; badge count and popup list.
- Context menus: "Download with Blood IDM" and "Download all links…" (pre-checked list, 200-item cap, per-item results).
- Address guard: http/https only, rejects localhost, loopback, private and reserved addresses; host-only cookies; no token or port knowledge in the extension.

**Glass UI (`ui/`)**
- Glassmorphism frontend (HTML/CSS/JS, no framework) consuming the local API: dashboard, queue view, per-file progress, speed graph, settings.
- Design tokens, keyboard navigation, reduced-motion support and WCAG AA contrast covered by tests.

## Install

### Windows installer (unsigned)

Run `dist\BloodIDM-Setup-0.1.0.exe` (built from `installer\bloodidm.iss` with Inno Setup 6). It installs
to `C:\Program Files\Blood IDM` (per-machine, admin), adds Start Menu and Desktop shortcuts, and
registers the native messaging host `com.bloodidm.nmh` for Chrome and Firefox under HKCU
(`...\NativeMessagingHosts\com.bloodidm.nmh`) with manifests pointing at the installed
`blood-nmh.exe`. Uninstalling removes the files, shortcuts and registry keys and asks whether to keep
`%LOCALAPPDATA%\BloodIDM` user data (kept by default in a silent uninstall).

The binaries are not code-signed yet, so Windows SmartScreen may warn. To build the installer:
```bat
"C:\Users\morsh\AppData\Local\Programs\Inno Setup 6\ISCC.exe" installer\bloodidm.iss
```

### From source

Build from source:

### Prerequisites
- Windows 10 22H2 or 11, x64
- Blood compiler — `blood 0.0.25` (checked-in builds; `blood check` passes)
- Windows SDK + MSVC C++ libs (or the local CRT shim described in `BLOCKED.md`) and LLVM/clang at `C:\Program Files\LLVM\bin\clang.exe`; `scripts\native.cmd` expects the MSVC Build Tools paths
- Node.js 20+ (UI and extension tests, extension build)
- Python 3 (1 GiB end-to-end gate)

### Build
```bat
cmd /c scripts\native.cmd build engine.app.main -o build\BloodIDM.exe
cmd /c scripts\native.cmd build bloodidm.nmh.main -o build\blood-nmh.exe
node ext\scripts\build.mjs
```

`scripts\native.cmd` loads the MSVC environment, sets `BLOOD_CC`, disables test cohorting
(`BLOOD_TEST_COHORT=0`, avoids Windows Firewall prompts) and forces cold test verdicts
(`BLOOD_NO_VERDICT_CACHE=1`). On machines without VS Build Tools C++ libs, point `LIB` at the
local CRT shim + Windows SDK libs first (see `BLOCKED.md`); native `blood test` then links.

## Usage

### 1. Start the engine

```bat
build\BloodIDM.exe                  :: UI served from .\ui (relative to the current directory)
build\BloodIDM.exe --ui <dir>       :: UI served from <dir>
```

The engine prints one line when the API is ready:

```
Blood IDM ready at http://127.0.0.1:<port>/ui/
```

- The port is chosen by the OS; the token, port and pid are written to
  `%LOCALAPPDATA%\BloodIDM\api.json` (owner-only ACL) and deleted on clean shutdown.
- Data lives in `%LOCALAPPDATA%\BloodIDM\`: `state.json` (index), `api.json` (descriptor),
  `credentials.json`, `engine.log`, `tmp\<job-id>\job.bloodpart` + `part-<n>` files.
- Default download folder is `%USERPROFILE%\Downloads`; categories, temp folder, limits, quota and
  capture settings are managed through the API / UI.
- Exit codes: `0` stopped cleanly, `1` engine or store failure, `2` bad usage,
  `3` already running (stderr: `Blood IDM is already running (pid <pid>)`).

### 2. Glass UI

Open the printed URL `http://127.0.0.1:<port>/ui/` in a browser (or the desktop shell). The engine
serves the static page without a token; the API token is supplied to the page by the desktop shell
(`window.bloodShell.config` / `window.BLOOD_CONFIG`). The WebView2 shell glue that injects it is not
in this repository yet, so from a plain browser tab the page loads but `/rpc` calls report
`engine token not provided by the shell`.

### 3. Browser extension

Build output (after `node ext\scripts\build.mjs`): `ext\dist\chrome` and `ext\dist\firefox`.

- **Chrome**: `chrome://extensions` → enable Developer mode → *Load unpacked* → select `ext\dist\chrome`.
- **Firefox**: `about:debugging#/runtime/this-firefox` → *Load Temporary Add-on…* → select
  `ext\dist\firefox\manifest.json`.

The extension talks to the native messaging host `com.bloodidm.nmh`:

1. Copy `build\blood-nmh.exe` next to the host manifests in `nmh\manifests\` (the manifests use
   `"path": "blood-nmh.exe"`, relative to the manifest directory).
2. The Chrome build pins its ID with a public manifest `key` (in `ext/scripts/build.mjs`):
   ID `caggjiglglibaojhnehgfphmopcmapab`; `nmh\manifests\com.bloodidm.nmh.chrome.json` allows
   `chrome-extension://caggjiglglibaojhnehgfphmopcmapab/`. Firefox uses the permanent gecko ID
   `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` (`allowed_extensions` in the Firefox manifest).
3. Register the manifest path in the per-user registry key (details in `nmh\manifests\registry.json`
   and `docs/specs/nmh-protocol.md` §13.4):
   - Chrome: `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh`
   - Firefox: `HKCU\Software\Mozilla\NativeMessagingHosts\com.bloodidm.nmh`

With the engine running, downloads started in the browser are taken over by Blood IDM, and the
toolbar popup lists media found on the current page. When the engine is not running the extension
leaves browser downloads alone.

## Logo

<img src="ui/assets/logo-512.png" alt="Blood IDM" width="96">

Original brand artwork for Blood IDM: a crimson drop catch-tray mark in a dark glass tile. It is
not derived from Internet Download Manager or any other product's artwork. The full brand guide is
[`ui/assets/LOGO.md`](ui/assets/LOGO.md); PNG sizes `logo-16.png` … `logo-1024.png`, `favicon.*` and
multi-size `icon.ico` live in [`ui/assets/`](ui/assets).

## Development

```
blood check                                   # typecheck the workspace
cmd /c scripts\native.cmd test                # native Blood tests (engine, nmh, os, store, queue, api)
cmd /c scripts\native.cmd test spike          # PC spike tests
cmd /c scripts\native.cmd test --fuzz 50 nmh  # NMH envelope fuzz
node --test ui/tests                          # UI tests
node --test ext/tests                         # extension tests
node ext\scripts\lint.mjs                     # extension static security/build checks
node scripts\full-matrix.mjs                  # whole PH matrix -> logs/full-matrix.md
MSYS_NO_PATHCONV=1 cmd /c "scripts\pd-gate.cmd"  # 1 GiB @ 16 parts e2e driver (python tests\pd_gate.py)
```

`scripts\full-matrix.mjs` runs all eight checks (typecheck, native tests, UI tests, extension tests,
extension build, spike, fuzz, 1 GiB gate) and writes `logs\full-matrix.md`. Test plans and status
logs are in `tests\TEST-PLAN.md`, `logs\full-matrix.md` and `logs\hardening-review.md`.

### Repository layout

```
engine/        Blood core: url/job, http, transfer, queue (boot, runner, scheduler, quota, categories),
               store (.bloodpart), api (JSON-RPC + static UI server), os seam; app.blood = production entry
nmh/           Blood native messaging host + host manifests
ext/           shared WebExtension source -> ext/dist/chrome and ext/dist/firefox
ui/            glassmorphism frontend (HTML/CSS/JS) + brand assets
docs/          frozen specs (FRD, engine-spec, nmh-protocol, ui-spec), ADRs, behavioural evidence
tests/         test plan, fixtures, 1 GiB gate driver
scripts/       native.cmd build/test wrapper, full-matrix.mjs, gates
logs/          recorded gate and matrix outputs
```

Specs: [`docs/specs/FRD.md`](docs/specs/FRD.md) (features), [`docs/specs/engine-spec.md`](docs/specs/engine-spec.md),
[`docs/specs/nmh-protocol.md`](docs/specs/nmh-protocol.md), [`docs/specs/ui-spec.md`](docs/specs/ui-spec.md);
decisions: [`docs/adr/`](docs/adr).

## Known gaps

- **HTTPS/TLS**: the HTTP protocol module is not wired to a TLS layer yet; HTTPS downloads stay in
  `connecting` (the HTTPS leg of the 1 GiB gate is a documented gap in `logs/pd-gate.md`).
- **Signing**: the installer and binaries are not code-signed yet.
- **Desktop shell**: the WebView2 shell glue that injects the API token into the UI is not in the
  repository (see `logs/hardening-review.md`, H-08).
- **Store assets**: extension icons are in the extension package; store screenshots are not produced
  yet (see [`docs/store-listing/`](docs/store-listing)).
- **v1.1 scope**: FTP, HLS, DASH, proxy support, challenge-response auth, file conflict policy and
  clipboard monitoring are deferred (FRD §1.2).

## License

Licensed under the [Apache License, Version 2.0](LICENSE). You may use, modify and redistribute
Blood IDM under the terms of that license, including its patent grant and attribution
requirements.
