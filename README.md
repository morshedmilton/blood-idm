<p align="center">
  <img src="assets/logo/banner-1280x640.png" alt="Blood IDM banner" width="760">
</p>

<h1 align="center">Blood IDM</h1>

<p align="center">
  <strong>Free, open-source, IDM-class download manager for Windows</strong><br>
  A 100% Blood-language download engine, browser takeover, and a glass UI — no ads, no telemetry, no license fee.
</p>

<p align="center">
  <a href="https://github.com/morshedmilton/blood-idm/actions/workflows/ci.yml"><img src="https://github.com/morshedmilton/blood-idm/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-blue.svg" alt="Apache-2.0 license"></a>
  <a href="https://github.com/morshedmilton/blood-idm/releases"><img src="https://img.shields.io/github/v/release/morshedmilton/blood-idm?sort=semver" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-0078D4?logo=windows&logoColor=white" alt="Windows 10/11 x64">
  <img src="https://img.shields.io/badge/core-100%25%20Blood-d41f36" alt="100% Blood core">
</p>

<p align="center">
  <a href="https://github.com/morshedmilton/blood-idm/releases/download/v0.3.0/BloodIDM-Setup-0.3.0.exe"><img src="https://img.shields.io/badge/Download-BloodIDM--Setup--0.3.0.exe-d41f36?style=for-the-badge&logo=windows&logoColor=white" alt="Download BloodIDM-Setup-0.3.0.exe"></a>
  <a href="https://github.com/morshedmilton/blood-idm/releases"><img src="https://img.shields.io/badge/All%20releases-GitHub-181717?style=for-the-badge&logo=github&logoColor=white" alt="All releases"></a>
</p>

> **Status:** **v0.3.0** is the current public release — self-contained Windows installer, glass UI, Chrome/Edge/Firefox extension zips: [release notes](docs/release-notes-v0.3.0.md) · [release page](https://github.com/morshedmilton/blood-idm/releases/tag/v0.3.0).

---

## Table of contents

- [Why Blood IDM](#why-blood-idm)
- [Screenshots](#screenshots)
- [Features](#features)
- [Speed benchmark](#speed-benchmark)
- [Install](#install)
- [Browser extension setup](#browser-extension-setup)
- [FAQ](#faq)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

## Why Blood IDM

- **$0 and open source** — Apache-2.0, every line on GitHub.
- **100% Blood core** — the download engine, native messaging host and local API server are written in Blood. No C/C++/Node core logic.
- **Segmented downloads** — up to 16 parallel connections, dynamic segment splitting, pause/resume and crash recovery.
- **Browser takeover** — Chrome, Edge, Firefox (and other Chromium browsers) hand downloads to the engine via native messaging.
- **Local and private** — the API listens on loopback with a per-start bearer token; the UI is served from the same origin; no analytics, no remote calls.
- **No ads, no upsells, no bundled offers.**

| | **Blood IDM** | Internet Download Manager (IDM) | Free Download Manager (FDM) |
|---|---|---|---|
| Price | **$0** | Paid license (trial) | Free |
| Source code | **Open source (Apache-2.0)** | Closed, proprietary | Closed, proprietary |
| Download engine | **100% Blood** | Proprietary | Proprietary |
| Platform (desktop) | Windows 10/11 x64 | Windows | Windows, macOS, Linux |
| Browser takeover | Chrome, Edge, Firefox (sideload / store pack) | Yes | Yes |
| Ads / bundled offers | **None** | None | None in core app |
| Telemetry | **None** | — | — |

<sub>Comparison reflects publicly listed product information at the time of writing; competitors may change. Blood IDM is an independent clean-room project and is not affiliated with, endorsed by, or derived from IDM or FDM.</sub>

## Screenshots

### Glass UI (v0.3)

| Glass UI — main window | Glass UI — window state |
|---|---|
| ![Blood IDM glass UI main](docs/screenshots/ui-glass-main.png) | ![Blood IDM glass UI page](docs/screenshots/ui-glass-page.png) |

Real screenshots from the running Blood IDM desktop app (v0.3 glass shell with real Windows DWM Acrylic; the six views below are the app screens):

| Dashboard | Active downloads |
|---|---|
| ![Dashboard](docs/screenshots/ui-dashboard.png) | ![Active downloads](docs/screenshots/ui-active-download.png) |
| **Completed** | **Categories** |
| ![Completed](docs/screenshots/ui-completed.png) | ![Categories](docs/screenshots/ui-categories.png) |
| **Scheduler** | **Settings** |
| ![Scheduler](docs/screenshots/ui-scheduler.png) | ![Settings](docs/screenshots/ui-settings.png) |

### UI walkthrough (animated)

![Blood IDM UI walkthrough](docs/screenshots/ui-walkthrough.gif)

<sub>Animated walkthrough of the real app screens, captured from the running desktop app.</sub>

## Features

| Area | What you get | Evidence |
|---|---|---|
| **Download engine** | HTTP/HTTPS segmented downloads, up to 16 connections, dynamic splitting, Range fallback, redirects, chunked transfer, Basic auth pass-through, `Content-Disposition` filenames | [`engine/`](engine/), [`logs/full-matrix.md`](logs/full-matrix.md) |
| **Resume & recovery** | Per-job `.bloodpart` + part files, ETag/Last-Modified/size change detection, atomic final rename, crash recovery from `state.json` + temp dirs, corrupt index quarantine | [`docs/specs/engine-spec.md`](docs/specs/engine-spec.md) |
| **Queues & scheduling** | Queue concurrency limits, start/stop time, weekday mask, one-time date, repeat, retry cap, per-site connection caps | [`docs/specs/FRD.md`](docs/specs/FRD.md) |
| **Traffic control** | Global and per-job speed limit, rolling quota (per-minute buckets, 24 h window), categories by extension and site | [`logs/g4-tls.md`](logs/g4-tls.md) |
| **Local API** | JSON-RPC 2.0 on loopback with per-start 64-hex bearer token, constant-time token check, exact Host check, loopback Origin guard, CSP on UI responses | [`engine/api/`](engine/api/) |
| **Native messaging host** | `blood-nmh.exe`: stdio framing, protocol v1 envelope validation, version handshake, caller allowlist | [`nmh/`](nmh/) |
| **Browser extension** | Chrome MV3 + Firefox MV3 from one source: download takeover, page media detection (`video`/`audio`, HLS `.m3u8`, DASH `.mpd`), badge + popup list, context menus, address guard (http/https only, no localhost/private ranges), host-only cookies | [`logs/browser-matrix.md`](logs/browser-matrix.md) (Chrome 19/20), [`logs/firefox-runtime.md`](logs/firefox-runtime.md) (5/5), [`logs/t6-extension-final.md`](logs/t6-extension-final.md) (Edge sideload PASS) |
| **Glass UI** | Dark glassmorphism frontend in a frameless shell with real Windows DWM Acrylic blur-behind (`DWMSBT_TRANSIENTWINDOW`), dashboard, queue, speed graph, settings, keyboard navigation, reduced motion, WCAG AA contrast tests | [`ui/`](ui/), [`docs/adr/0004-glass-ui-fallback.md`](docs/adr/0004-glass-ui-fallback.md) |
| **TLS** | HTTPS via TLS 1.3 with the system trust store | [`docs/KNOWN-LIMITATIONS.md`](docs/KNOWN-LIMITATIONS.md) |

### How it fits together

```text
Browser extension ──native messaging──▶ blood-nmh.exe ──loopback JSON-RPC──▶ BloodIDM.exe
                                                                               │
                                   http(s) segmented transfers, queue, store ◀─┘
                                            │
                                            ▼
                                   glass UI (WebView2 shell / browser tab)
```

## Speed benchmark

![Blood IDM speed benchmark](docs/screenshots/benchmark-speed.png)

1 GiB download, single run per configuration, engine unchanged since v0.2.0 ([`logs/bench.md`](logs/bench.md)):

| Protocol | Connections | Time | Throughput | Engine peak RAM |
|---|---:|---:|---:|---:|
| HTTP | 16 | 4.98 s | **205.8 MiB/s** | 10.1 MiB |
| HTTP | 1 | 5.70 s | 179.8 MiB/s | 8.8 MiB |
| HTTPS | 16 | 164.24 s | 6.2 MiB/s | 16.7 MiB |
| HTTPS | 1 | 210.51 s | 4.9 MiB/s | 10.9 MiB |

- HTTP was measured against a no-rate-cap loopback fixture; HTTPS ran over the public internet (ThinkBroadband 1 GB zip).
- Throughput = payload bytes / wall time from `download.add` until terminal `job.status`. Reproduce with `node scripts/bench.mjs`.
- HTTPS numbers depend on the network path and vary between runs.

## Install

**Requirements:** Windows 10 (22H2 or later) or Windows 11, 64-bit.

### 1. One-click installer (recommended)

1. Download **[BloodIDM-Setup-0.3.0.exe](https://github.com/morshedmilton/blood-idm/releases/download/v0.3.0/BloodIDM-Setup-0.3.0.exe)** (350,238,672 bytes).
   - SHA-256: `9f8d6868af9ba41c4e70c1851105d34e326bfbfef4082e428cc52bed4933ff3a`
2. Run it as administrator. It installs to `C:\Program Files\Blood IDM`, adds Start Menu and Desktop shortcuts, registers the native messaging host for Chrome and Firefox, and bundles everything needed: the .NET 10 desktop shell, **WebView2 Fixed Version 159.0.4402.78**, the Blood engine, native messaging host, UI and extension files. **No internet connection or pre-installed runtime is required during install.**
3. Launch **Blood IDM** from the Start Menu (optional sign-in auto-start, minimized to tray).

Optional silent install: `BloodIDM-Setup-0.3.0.exe /S` (or `/quiet`). Add `/TASKS=autostart` to start minimized to tray when you sign in.

> **Unsigned build:** Windows SmartScreen may show an "unrecognized app" warning. Click **More info → Run anyway**, or verify the SHA-256 first:
> ```powershell
> Get-FileHash .\BloodIDM-Setup-0.3.0.exe -Algorithm SHA256
> ```
> Full artifact hashes and honest limitations: [`docs/release-notes-v0.3.0.md`](docs/release-notes-v0.3.0.md). Earlier release: [`v0.2.0`](https://github.com/morshedmilton/blood-idm/releases/tag/v0.2.0).

### 2. Portable

No separate portable ZIP is published. The portable equivalent is the engine binary plus the `ui/` folder:

```bat
build\BloodIDM.exe --ui ui
```

The engine prints `Blood IDM ready at http://127.0.0.1:<port>/ui/` and stores user data under `%LOCALAPPDATA%\BloodIDM`.

### 3. Build from source

**Prerequisites**

- Windows 10 22H2 / 11 x64
- Blood compiler `0.0.25` (`blood check` should pass)
- Windows SDK 10/11 x64 + LLVM/clang; the repo ships a CRT shim in `tools/crt-shim/` and `scripts/native.cmd` wires the include/lib paths (Visual Studio C++ workloads are not required)
- Node.js 20+ (UI/extension tests and extension build)
- Python 3 (1 GiB end-to-end gate)
- .NET 10 SDK + Inno Setup 6 only if you rebuild the desktop shell / installer

```bat
cmd /c scripts\native.cmd build engine.app.main -o build\BloodIDM.exe
cmd /c scripts\native.cmd build bloodidm.nmh.main -o build\blood-nmh.exe
node ext\scripts\build.mjs      :: -> ext\dist\chrome and ext\dist\firefox
```

Desktop shell (optional, .NET 10 SDK): `cmd /c scripts\shell-build.cmd` → `build\BloodIDM-Shell.exe`.<br>
Installer (optional, Inno Setup 6): `ISCC.exe installer\bloodidm.iss` → `dist\BloodIDM-Setup-0.3.0.exe`.

**Run from source**

```bat
build\BloodIDM.exe --ui ui
```

- Default download folder: `%USERPROFILE%\Downloads`.
- Data: `%LOCALAPPDATA%\BloodIDM\` (`state.json`, `api.json`, `engine.log`, `tmp\<job-id>\`).
- Exit codes: `0` clean stop, `1` engine/store failure, `2` bad usage, `3` already running.

**Development commands**

```bat
blood check                                   :: typecheck the workspace
cmd /c scripts\native.cmd test                :: native Blood tests (engine, nmh, os, store, queue, api)
cmd /c scripts\native.cmd test spike          :: PC spike tests
cmd /c scripts\native.cmd test --fuzz 50 nmh  :: NMH envelope fuzz
node --test ui/tests                          :: UI tests
node --test ext/tests                         :: extension tests
node ext\scripts\lint.mjs                     :: extension static checks
node scripts\full-matrix.mjs                  :: full test matrix -> logs/full-matrix.md
```

## Browser extension setup

The extension talks to `com.bloodidm.nmh` (`blood-nmh.exe`). The installer registers the native messaging host for Chrome and Firefox under HKCU. Without the engine running, the extension leaves browser downloads alone.

| Browser | Package | Install steps | Native host |
|---|---|---|---|
| **Chrome** (also Brave, Vivaldi) | [`BloodIDM-Extension-Chrome-v0.3.0.zip`](https://github.com/morshedmilton/blood-idm/releases/download/v0.3.0/BloodIDM-Extension-Chrome-v0.3.0.zip) or `ext/dist/chrome` | Extract the zip to a folder you keep (it must contain `manifest.json` directly). Open `chrome://extensions` (`brave://extensions`, `vivaldi://extensions`), turn on **Developer mode**, click **Load unpacked**, select the folder. Pin the extension from the toolbar menu. | Registered by the installer for Chrome. Brave/Vivaldi users need the same manifest path registered under their browser's `NativeMessagingHosts\com.bloodidm.nmh` key. |
| **Edge** | [`BloodIDM-Extension-Edge-v0.3.0.zip`](https://github.com/morshedmilton/blood-idm/releases/download/v0.3.0/BloodIDM-Extension-Edge-v0.3.0.zip) (identical Chromium build to Chrome) | Open `edge://extensions`, turn on **Developer mode**, **Load unpacked**, select the extracted folder (or install from Edge Add-ons when listed). | The installer does not register Edge; add `HKCU\Software\Microsoft\Edge\NativeMessagingHosts\com.bloodidm.nmh` pointing to the installed `nmh\manifests\com.bloodidm.nmh.chrome.json`, then restart Edge — see [`docs/store-listing/edge-native-host-note.md`](docs/store-listing/edge-native-host-note.md). |
| **Firefox** | [`BloodIDM-Extension-Firefox-v0.3.0.zip`](https://github.com/morshedmilton/blood-idm/releases/download/v0.3.0/BloodIDM-Extension-Firefox-v0.3.0.zip) or `ext/dist/firefox` | Extract the zip. Open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → select `manifest.json`. (AMO listing is pending owner submission.) | Registered by the installer. Permanent add-on ID: `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}`. |

v0.3.0 extension zips: Chrome/Edge 194,510 B `b5fcbe997c9249975d1b035250e2544c622d84049184260b18b0da6cc37c79f5`; Firefox 194,270 B `d3643924defcd931e8c51a859cdd27dd1c02a1e4aa16dced15201e28eb28e4ad`. Chromium builds pin the extension ID `caggjiglglibaojhnehgfphmopcmapab` via a public manifest `key`. Unpacked extensions do not auto-update: download the newer release zip, replace the folder contents, and click **Reload** on the extension card. See [`docs/store-listing/`](docs/store-listing/) for store packages and listing text.

| Extension popup — connected to the engine | Download all links — confirm page |
|---|---|
| ![Extension popup](docs/screenshots/ext-popup.png) | ![Download all links confirm](docs/screenshots/ext-confirm.png) |


## FAQ

**Is Blood IDM really free?** Yes. Apache-2.0, no paid tier, no account, no ads.

**Is it a clone of IDM?** No. Blood IDM is an independent clean-room project. It never copies IDM code, assets, icons, strings, UI layout or config formats; features are derived from public standards and written specs in [`docs/specs/`](docs/specs/).

**Which browsers are supported?** Chrome, Edge and Firefox (Chrome MV3 and Firefox MV3 builds). Brave/Vivaldi use the same Chromium build with their own native-host key. Safari and mobile browsers are out of scope.

**Which protocols are supported?** HTTP/HTTPS segmented downloads. TLS 1.3 only, with the system trust store. HLS/DASH media URLs are detected by the extension; full media muxing is not implemented yet.

**Does HTTPS have limits?** Yes. TLS 1.2 and older are unsupported; session resumption/0-RTT and proxy CONNECT are not implemented; HTTP/2 is unsupported; proxy environment variables are ignored. Exact matrix: [`docs/KNOWN-LIMITATIONS.md`](docs/KNOWN-LIMITATIONS.md).

**Does the installer need .NET or WebView2?** No. The v0.3.0 installer is self-contained: it bundles the .NET 10 single-file shell and WebView2 Fixed Version 159.0.4402.78, so no internet connection or pre-installed runtime is needed. The engine, native host and API are pure Blood. The UI is the HTML/CSS/WebView2 glass app in a frameless shell with real Windows DWM Acrylic blur-behind; the Blood-native BloodUI rewrite was blocked by Blood 0.0.25 package checks and is recorded in [ADR 0004](docs/adr/0004-glass-ui-fallback.md).

**Why does Windows warn about the app?** The binaries are not code-signed yet (no certificate purchased). Verify the published SHA-256 before running.

**Where is my data stored?** `%LOCALAPPDATA%\BloodIDM\`. Uninstall removes program files, shortcuts and registry keys; user data is kept unless you delete it.

**Does it work offline?** Installation and the UI do not need internet, but downloads obviously do. The engine only connects to the URLs you add or that the extension hands over.

**How can I verify the tests?** Evidence lives in [`logs/`](logs/): `full-matrix.md`, `browser-matrix.md` (Chrome 19/20 — row 10 Cloudflare speed-test returned HTTP 403 from the server, not an extension failure), `firefox-runtime.md` (5/5), `t6-extension-final.md` (Edge sideload PASS), `install-fresh-v03.md` (40/40), `audit-v03.md`. CI runs on every push (`.github/workflows/ci.yml`).

## Roadmap

- **v0.3.0 — public launch (shipped):** brand asset set (`assets/logo/`), glass UI in a frameless shell with real DWM Acrylic blur-behind (fallback per ADR 0004), self-contained installer, rebuilt README with real screenshots, extension zips (Chrome/Edge/Firefox), docs/audit cleanup. Store submissions (AMO, Edge) remain owner actions.
- **Planned after v0.3.0:** TLS 1.2 support, TLS session resumption, proxy CONNECT support, HTTP/2; FTP, HLS/DASH muxing; clipboard monitoring; code signing; broader browser-store listings.
- **Not planned for v1.0:** non-Windows platforms, heavy plugin system, cloud accounts.

## Contributing

1. Open an issue or discussion before large changes.
2. Respect the clean-room rule: no IDM code, assets, strings or layout; describe behaviour in [`docs/specs/`](docs/specs/) first.
3. Run the relevant tests (`blood check`, `node --test ui/tests`, `node --test ext/tests`, `node scripts/full-matrix.mjs` when the toolchain is available).
4. Keep changes small and focused; use plain commit messages (add / fix / update) and include evidence in `logs/` when behaviour changes.

## License

[Apache License 2.0](LICENSE). You may use, modify and redistribute Blood IDM under its terms, including the patent grant and attribution requirements.

---

<p align="center"><sub>Blood IDM — built in the open with the Blood programming language. Not affiliated with Internet Download Manager.</sub></p>
