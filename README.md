<p align="center">
  <img src="assets/logo/banner-1280x640.png" alt="Blood IDM banner" width="760">
</p>

<h1 align="center">Blood IDM</h1>

<p align="center">
  <strong>A free, open-source download manager for Windows</strong><br>
  A download engine, native messaging host and local API written in Blood, with a Windows desktop shell, browser extension and glass UI around them. No ads, no telemetry, no license fee.
</p>

<p align="center">
  <a href="https://github.com/morshedmilton/blood-idm/actions/workflows/ci.yml"><img src="https://github.com/morshedmilton/blood-idm/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-blue.svg" alt="Apache-2.0 license"></a>
  <a href="https://github.com/morshedmilton/blood-idm/releases"><img src="https://img.shields.io/github/v/release/morshedmilton/blood-idm?sort=semver" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-0078D4?logo=windows&logoColor=white" alt="Windows 10/11 x64">
  <img src="https://img.shields.io/badge/core-100%25%20Blood-d41f36" alt="100% Blood core">
</p>

<p align="center">
  <a href="https://github.com/morshedmilton/blood-idm/releases/download/v0.4.0/BloodIDM-Setup-0.4.0.exe"><img src="https://img.shields.io/badge/Download-BloodIDM--Setup--0.4.0.exe-d41f36?style=for-the-badge&logo=windows&logoColor=white" alt="Download BloodIDM-Setup-0.4.0.exe"></a>
  <a href="https://github.com/morshedmilton/blood-idm/releases"><img src="https://img.shields.io/badge/All%20releases-GitHub-181717?style=for-the-badge&logo=github&logoColor=white" alt="All releases"></a>
</p>

> **Status:** **v0.4.0 is the current release.** A 6,118,214-byte installer on the system WebView2 runtime, the v0.4.0 browser extensions, the canonical blood-drop logo, Windows Search launch and the measured comparison below. [Release page](https://github.com/morshedmilton/blood-idm/releases/tag/v0.4.0) · earlier [v0.3.0](https://github.com/morshedmilton/blood-idm/releases/tag/v0.3.0).
>
> **Known limits in v0.4.0:** on the test network YouTube served SABR-only streams, so the overlay shows a notice instead of a direct download (the same menu pipeline downloaded a 360p fixture video and audio streams); video-only streams above 1080p are not offered because the engine has no muxer; the Firefox overlay runtime pass was not completed. Details: [docs/KNOWN-LIMITATIONS.md](docs/KNOWN-LIMITATIONS.md), [logs/t1c-overlay.md](logs/t1c-overlay.md).

---

## Table of contents

- [Why Blood IDM](#why-blood-idm)
- [How Blood IDM compares](#how-blood-idm-compares)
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

Blood IDM splits a file into byte ranges, fetches several ranges at once, and resumes when a connection drops. The engine, native messaging host and local API are written in Blood. A small Windows host, browser extension and HTML glass UI sit around them.

- **Price:** $0 under Apache-2.0. Every line is on GitHub.
- **Core:** the download engine, native messaging host and local API are written in Blood, with no C, C++ or Node core logic.
- **Segmented downloads:** up to 16 connections, dynamic segment splitting, pause and resume, crash recovery.
- **Browser takeover:** Chrome, Edge and Firefox hand downloads to the engine through native messaging. The v0.4.0 extension also takes over on click by default, with a popup toggle and a site exclusion list.
- **Video overlay:** a Blood IDM icon appears automatically on HTML5 video players, with a format menu for the page's media (real container and codec labels; honest limits for YouTube SABR and >1080p).
- **Local:** the API listens on loopback with a bearer token created at each start, and the UI is served from the same origin. No analytics, no remote calls.
- **No ads, no upsells, no bundled offers.**

## How Blood IDM compares

Side-by-side test on the development laptop, 2026-12-29, against the installed Internet Download Manager 6.43.19.2 and Free Download Manager 6.38 (installed for the test, run at its defaults, then uninstalled). Cells marked "not measured" were not run.

| | **Blood IDM** | **IDM 6.43.19** | **FDM 6.38** |
|---|---|---|---|
| Price | **$0** | Paid license (trial) | Free |
| Source code | **Open source (Apache-2.0)** | Closed, proprietary | Closed, proprietary |
| Download engine | **100% Blood** | Proprietary | Proprietary |
| Platform (desktop) | Windows 10/11 x64 | Windows | Windows, macOS, Linux |
| Installer size | v0.4.0: 6,118,214 B (5.83 MiB) | 12,565,904 B (11.98 MiB), official trial setup checked 2026-12-29 | 54,556,344 B, official setup checked 2026-12-29 |
| Installer history | v0.2.0: 48,542,908 B (46.3 MiB) → v0.3.0: 350,238,672 B (334 MiB) → v0.4.0: 6,118,214 B (5.83 MiB) | n/a | n/a |
| 32 MiB download, 1 connection | 32.01 s (1.00 MiB/s) | 31.98 s (1.00 MiB/s) | not measured |
| 32 MiB download, 8 connections | 8.21 s (3.90 MiB/s) | 4.69 s (6.87 MiB/s) | not measured |
| 32 MiB download, 16 connections | 8.23 s (3.89 MiB/s) | 3.89 s (8.28 MiB/s) | not measured |
| 32 MiB download, app defaults | not run at defaults (rows above use matched settings) | not run at defaults (owner setting 32 restored after test) | 2.34 s (13.68 MiB/s), 16 concurrent requests |
| Idle memory, main process | 8.7 MiB (engine) | 41.5 MiB | 268.8 MiB |
| Peak memory while downloading | 9.2 MiB (1 connection), 10.7 MiB (16) | 48.5 MiB (1 connection), 52.9 MiB (16) | 293.9 MiB (default run) |
| Cold launch to first request | 59 ms (engine only); v0.4 host load: engine ready +132 ms, WebView2 ready +1,011 ms, page loaded +1,118 ms after the engine stdout line | 685 ms | not measured |
| Browser takeover | v0.4.0: Chrome 9/9 takeover rows PASS, Edge 2/2 PASS, Firefox 3/3 PASS, cold-start engine auto-start PASS, toggle OFF and site exclusion PASS, context menus present-enabled; T6 Chrome human-flow E2E 6/6 PASS | Yes (not re-measured here) | Vendor extension offered (not tested) |
| YouTube video download | v0.4.0: overlay icon and menu appear on live YouTube in Chrome and Edge; on the test network YouTube served SABR-only streams, so the menu shows an honest notice and no direct download; the fixture 360p video and audio streams downloaded with matching SHA-256; >1080p video-only not offered (no muxer); Firefox overlay runtime pass not completed | Not tested here | Not tested here |
| Resume | Yes; per-job `.bloodpart`, ETag/Last-Modified/size checks, crash recovery | Yes (vendor documentation, not tested here) | Yes (vendor documentation, not tested here) |
| Scheduler | Yes; start/stop time, weekday mask, one-time date, repeat | Yes (vendor documentation, not tested here) | Yes (vendor documentation, not tested here) |
| Ads / bundled offers | None | Not measured | Not measured |
| Telemetry | None | Not measured | Not measured |

Where IDM and FDM win, the table says so. On this fixture FDM at defaults was fastest (13.68 MiB/s with 16 concurrent requests, 2.34 s); IDM sustained 6.87 MiB/s with 8 connections and 8.28 MiB/s with 16, against 3.90 and 3.89 MiB/s for Blood IDM. Blood IDM used the least memory (8.7 to 10.7 MiB vs 41.5 to 53.3 MiB for IDM and 268.8 to 293.9 MiB for FDM) and reached the first request sooner than IDM (59 ms vs 685 ms). Single-connection throughput was identical for Blood IDM and IDM because the server capped each connection at 1 MiB/s.

The speed test serves a 32 MiB file over loopback with a 1 MiB/s cap per connection. Throughput is payload divided by the server-side transfer window. Blood IDM met the 8 and 16 connection settings by splitting into 7 concurrent requests on this 32 MiB file; IDM opened 8 and 16. FDM ran at its defaults and opened 16 concurrent requests. Method and raw numbers: [docs/comparison-v04.md](docs/comparison-v04.md), [logs/t4-comparison.md](logs/t4-comparison.md). Host load numbers come from `build/v04-host-test.log` (2026-12-29 05:47, excerpted in [logs/t4-comparison.md](logs/t4-comparison.md)). Figures marked "not measured" were not run, and vendor claims are left out of the table.

<sub>Blood IDM is an independent clean-room project and is not affiliated with, endorsed by, or derived from IDM or FDM. Competitor details come from the installed copy or the vendor's public download page at the time of testing; competitors may change.</sub>

## Screenshots

Screenshots from the running desktop app (v0.3 glass shell; v0.4 keeps the same glass UI on a new 1,995,051-byte framework-dependent host). The banner and app icons use the canonical blood-drop logo ([logo proof](docs/screenshots/logo-proof.png)).

### Glass UI

| Glass UI — main window | Glass UI — window state |
|---|---|
| ![Blood IDM glass UI main](docs/screenshots/ui-glass-main.png) | ![Blood IDM glass UI page](docs/screenshots/ui-glass-page.png) |

The six main views:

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
| **Native messaging host** | `blood-nmh.exe`: stdio framing, protocol v1 envelope validation, version handshake, caller allowlist, `engine.start` to launch the engine on demand (v0.4.0) | [`nmh/`](nmh/), [`logs/t1a-nmh-start.md`](logs/t1a-nmh-start.md) |
| **Browser extension (v0.4.0)** | Chrome MV3 + Firefox MV3 from one source: automatic takeover on click (top-level `downloads` listener plus a click net), popup toggle (default ON), site exclusion list, context menus always enabled, floating overlay icon on HTML5 video, format menu with real container/codec labels up to 1080p plus audio-only options, media sniffing, host-only cookies, Referer forwarding, engine auto-start | [`logs/t1a-auto-takeover.md`](logs/t1a-auto-takeover.md), [`logs/t1b-contextmenu.md`](logs/t1b-contextmenu.md), [`logs/t1c-overlay.md`](logs/t1c-overlay.md), [`logs/tester-e2e-v04.md`](logs/tester-e2e-v04.md) |
| **Glass UI** | Dark glassmorphism frontend in a frameless shell with Windows DWM Acrylic blur-behind (`DWMSBT_TRANSIENTWINDOW`), dashboard, queue, speed graph, settings, keyboard navigation, reduced motion, WCAG AA contrast tests. v0.4.0 shell: 1,995,051-byte framework-dependent .NET 10 host, `WebView2Loader.dll`, system Evergreen WebView2 | [`ui/`](ui/), [`docs/adr/0004-glass-ui-fallback.md`](docs/adr/0004-glass-ui-fallback.md), [`docs/adr/0005-slim-shell-host.md`](docs/adr/0005-slim-shell-host.md) |
| **TLS** | HTTPS through TLS 1.3 with the system trust store | [`docs/KNOWN-LIMITATIONS.md`](docs/KNOWN-LIMITATIONS.md) |

### How it fits together

The extension hands links to `blood-nmh.exe` over native messaging. The host passes them to `BloodIDM.exe` over loopback JSON-RPC, and the engine runs the transfer. The UI reads job state from the same API. When the engine is not running, the host can start it (`engine.start`).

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

1 GiB download, one run per configuration, engine unchanged since v0.2.0 ([`logs/bench.md`](logs/bench.md)):

| Protocol | Connections | Time | Throughput | Engine peak RAM |
|---|---:|---:|---:|---:|
| HTTP | 16 | 4.98 s | **205.8 MiB/s** | 10.1 MiB |
| HTTP | 1 | 5.70 s | 179.8 MiB/s | 8.8 MiB |
| HTTPS | 16 | 164.24 s | 6.2 MiB/s | 16.7 MiB |
| HTTPS | 1 | 210.51 s | 4.9 MiB/s | 10.9 MiB |

- HTTP ran against a loopback fixture with no rate cap. HTTPS ran over the public internet against the ThinkBroadband 1 GB zip.
- Throughput is payload bytes divided by the wall time from `download.add` to the terminal `job.status`. Repeat it with `node scripts/bench.mjs`.
- HTTPS numbers depend on the network path and change between runs.

## Install

**Requirements:** Windows 10 (22H2 or later) or Windows 11, 64-bit. The v0.4.0 installer needs the system Evergreen WebView2 runtime (ships with Edge on Windows 10/11) and the .NET 10 Desktop Runtime, which the setup installs automatically only when it is missing.

### 1. One-click installer (recommended)

1. Download **[BloodIDM-Setup-0.4.0.exe](https://github.com/morshedmilton/blood-idm/releases/download/v0.4.0/BloodIDM-Setup-0.4.0.exe)** (6,118,214 bytes).
   - SHA-256: `d62f14b12adf8e0cb3d77ab197a35b552e41e427fe74f8330295b325ae48eef5`
2. Run it as administrator. It installs to `Program Files\Blood IDM`, adds Start Menu and Desktop shortcuts, registers the native messaging host for Chrome, Edge and Firefox, registers Windows Search entries (Start Menu shortcut `Blood IDM`, App Paths alias `BloodIDM.exe`, AUMID `BloodIDM.App`, search keywords), and copies the Blood engine, native messaging host, the 1,995,051-byte desktop host with `WebView2Loader.dll`, UI, extensions and icons. The installer does not bundle .NET or WebView2: when .NET 10 Desktop Runtime is genuinely missing, `scripts\ensure-dotnet10.ps1` installs it gracefully; WebView2 comes from the system Evergreen runtime.
3. Launch **Blood IDM** from the Start Menu or from Windows Search ("blood idm" / "bloodidm"). Auto-start at sign-in is optional (off by default) and starts minimized to the tray.

Optional silent install: `BloodIDM-Setup-0.4.0.exe /S` (or `/quiet`). Add `/TASKS=autostart` to start minimized to the tray when you sign in.

To uninstall, use **Settings → Apps → Blood IDM** (or `unins000.exe`). Silent uninstall (`/VERYSILENT /SUPPRESSMSGBOXES`) removes the app, shortcuts and registry entries while keeping your settings and download list in `%LOCALAPPDATA%\BloodIDM`; deleting that user data stays opt-in.

> **Unsigned build:** Windows SmartScreen may show an "unrecognized app" warning. Click **More info → Run anyway**, or check the SHA-256 first:
> ```powershell
> Get-FileHash .\BloodIDM-Setup-0.4.0.exe -Algorithm SHA256
> ```
> Full artifact sizes and hashes for every release asset are on the [v0.4.0 release page](https://github.com/morshedmilton/blood-idm/releases/tag/v0.4.0). Installer details: [`docs/install-v04.md`](docs/install-v04.md). Earlier release: [`v0.3.0`](https://github.com/morshedmilton/blood-idm/releases/tag/v0.3.0).

### 2. Portable

There is no separate portable ZIP in v0.4.0. The portable equivalent is the engine binary plus the `ui/` folder:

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
- .NET 10 SDK + Inno Setup 6 only if you rebuild the desktop host or installer

```bat
cmd /c scripts\native.cmd build engine.app.main -o build\BloodIDM.exe
cmd /c scripts\native.cmd build bloodidm.nmh.main -o build\blood-nmh-v04.exe
node ext\scripts\build.mjs      :: -> ext\dist\chrome and ext\dist\firefox
```

Desktop host (optional, .NET 10 SDK): `build\host-v04\BloodIDM-Shell.exe` is the 1,995,051-byte framework-dependent host with `WebView2Loader.dll`.<br>
Installer (optional, Inno Setup 6): `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-build-v04.ps1` builds `installer\bloodidm-v04.iss` into `dist\BloodIDM-Setup-0.4.0.exe` (the script enforces the size cap). The older `installer\bloodidm-v03.iss` and `installer\bloodidm.iss` build the v0.3.0 and v0.2.0 setups.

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

The extension talks to `com.bloodidm.nmh` (`blood-nmh.exe`). The installer registers the native messaging host for Chrome, Edge and Firefox under HKCU. In v0.4.0 the takeover toggle is ON by default: enabled extension plus engine means a left-click on a downloadable link is handed to Blood IDM automatically (the host starts the engine if needed). Turn the toggle OFF in the popup to let the browser download normally, or add sites to the exclusion list.

| Browser | Package | Install steps | Native host |
|---|---|---|---|
| **Chrome** (also Brave, Vivaldi) | [`BloodIDM-Extension-Chrome-v0.4.0.zip`](https://github.com/morshedmilton/blood-idm/releases/download/v0.4.0/BloodIDM-Extension-Chrome-v0.4.0.zip) or `ext/dist/chrome` | Extract the zip to a folder you keep (it must contain `manifest.json` directly). Open `chrome://extensions` (`brave://extensions`, `vivaldi://extensions`), turn on **Developer mode**, click **Load unpacked**, select the folder. Pin the extension from the toolbar menu. | Registered by the installer for Chrome. Brave and Vivaldi need the same manifest path under their own `NativeMessagingHosts\com.bloodidm.nmh` key. |
| **Edge** | [`BloodIDM-Extension-Edge-v0.4.0.zip`](https://github.com/morshedmilton/blood-idm/releases/download/v0.4.0/BloodIDM-Extension-Edge-v0.4.0.zip) (same Chromium build as Chrome) | Open `edge://extensions`, turn on **Developer mode**, click **Load unpacked**, select the extracted folder (or install from Edge Add-ons when listed). | Registered by the installer for Edge. See [`docs/store-listing/edge-native-host-note.md`](docs/store-listing/edge-native-host-note.md). |
| **Firefox** | [`BloodIDM-Extension-Firefox-v0.4.0.zip`](https://github.com/morshedmilton/blood-idm/releases/download/v0.4.0/BloodIDM-Extension-Firefox-v0.4.0.zip) or `ext/dist/firefox` | Extract the zip. Open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → select `manifest.json`. (AMO listing is pending owner submission.) | Registered by the installer. Permanent add-on ID: `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}`. |

Chrome and Edge share the same Chromium build and pin the extension ID `caggjiglglibaojhnehgfphmopcmapab` through a public manifest `key`; the Firefox permanent ID is `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}`. The v0.4.0 zips are attached to the [v0.4.0 release](https://github.com/morshedmilton/blood-idm/releases/tag/v0.4.0); sizes and SHA-256 values are listed on that release page. Unpacked extensions do not auto-update: download the newer release zip, replace the folder contents, and click **Reload** on the extension card. Store packages and listing text live in [`docs/store-listing/`](docs/store-listing/).

| Extension popup — v0.3.0 screenshot | Download all links — confirm page |
|---|---|
| ![Extension popup](docs/screenshots/ext-popup.png) | ![Download all links confirm](docs/screenshots/ext-confirm.png) |

<sub>The popup screenshot is from v0.3.0; the v0.4.0 popup adds the takeover toggle, the excluded-sites box and a queued count.</sub>

## FAQ

**Is Blood IDM really free?** Yes. It is Apache-2.0 licensed, with no paid tier, no account and no ads.

**Is it a clone of IDM?** No. Blood IDM is an independent clean-room project. It never copies IDM code, assets, icons, strings, UI layout or config formats. Features are derived from public standards and the written specs in [`docs/specs/`](docs/specs/).

**Which browsers are supported?** Chrome, Edge and Firefox, using the Chrome MV3 and Firefox MV3 builds. Brave and Vivaldi use the same Chromium build with their own native-host key. Safari and mobile browsers are out of scope.

**Which protocols are supported?** HTTP and HTTPS segmented downloads. HTTPS uses TLS 1.3 with the system trust store. The v0.4.0 extension detects video/audio elements, HLS/DASH media URLs and YouTube format lists; a separate audio+video merge is not implemented, so video-only streams above 1080p are not offered.

**Does YouTube download work?** The v0.4.0 overlay icon and menu appear on live YouTube in Chrome and Edge. On the test network (2026-12-29) YouTube served SABR-only streams and exposed no direct file URL; the menu shows a notice and does not fake a download. The same menu pipeline downloaded a 360p fixture video and audio-only streams with matching SHA-256. The Firefox overlay runtime pass was not completed. See [docs/KNOWN-LIMITATIONS.md](docs/KNOWN-LIMITATIONS.md) and [logs/t1c-overlay.md](logs/t1c-overlay.md).

**Does HTTPS have limits?** Yes. TLS 1.2 and older are unsupported. Session resumption/0-RTT and proxy CONNECT are not implemented, HTTP/2 is unsupported, and proxy environment variables are ignored. The exact matrix is in [`docs/KNOWN-LIMITATIONS.md`](docs/KNOWN-LIMITATIONS.md).

**Does the installer need .NET or WebView2?** The v0.4.0 installer bundles neither. It uses the system Evergreen WebView2 runtime (ships with Edge on Windows 10/11) and the .NET 10 Desktop Runtime; `scripts\ensure-dotnet10.ps1` installs .NET only when it is genuinely missing, without error dialogs. The engine, native host and API are pure Blood. The UI is the HTML/CSS/WebView2 glass app in a frameless shell with Windows DWM Acrylic blur; a Blood-native BloodUI rewrite was blocked by Blood 0.0.25 package checks ([ADR 0004](docs/adr/0004-glass-ui-fallback.md)). The v0.3.0 installer still bundles both runtimes and is 350,238,672 bytes.

**Why does Windows warn about the app?** The binaries are not code-signed yet (no certificate purchased). Check the published SHA-256 before running.

**Where is my data stored?** Under `%LOCALAPPDATA%\BloodIDM\`. Uninstall removes program files, shortcuts and registry keys; user data stays unless you delete it.

**Does it work offline?** Installation needs internet only when the .NET 10 Desktop Runtime is missing (the bootstrapper fetches it). The UI and engine work without network; downloads need whatever server holds the file. The engine only connects to URLs you add or the extension hands over.

**How can I verify the tests?** Evidence is in [`logs/`](logs/): `t1a-auto-takeover.md` (Chrome 9/9 takeover, Edge 2/2, Firefox 3/3, cold-start auto-start), `t1b-contextmenu.md`, `t1c-overlay.md` (live YouTube SABR notice; fixture and generic video downloads), `tester-e2e-v04.md` (Chrome human-flow 6/6), `t4-comparison.md` (this comparison), `browser-matrix.md`, `firefox-runtime.md`, `install-fresh-v03.md` (v0.3.0 40/40), `audit-v03.md`. CI runs on every push (`.github/workflows/ci.yml`).

## Roadmap

- **v0.4.0 — current release:** extension P0 fixes (automatic takeover on click, always-enabled context menu, automatic video overlay, YouTube format menu with honest container/codec labels, audio-only options, any-site fetch), slim installer at 6,118,214 bytes (framework-dependent .NET 10 host, system WebView2, graceful .NET bootstrapper when missing), one canonical blood-drop logo across app, desktop, installer and README, Windows Search registration (App Paths alias + AUMID + keywords), independent tester E2E, measured comparison.
- **Known gaps in v0.4.0:** YouTube SABR-only playback on the test network blocks direct downloads; video-only streams above 1080p are omitted because the engine has no muxer; the Firefox overlay runtime pass was not completed; Edge deterministic fixture interception under CDP failed (live YouTube and generic video passed).
- **Planned next:** SABR support, audio+video muxing for 1080p+ formats, Firefox overlay runtime pass, TLS 1.2 support, TLS session resumption, proxy CONNECT support, HTTP/2; FTP; clipboard monitoring; code signing; broader browser-store listings.
- **Not planned for v1.0:** non-Windows platforms, a heavy plugin system, cloud accounts.

## Contributing

1. Open an issue or discussion before large changes.
2. Respect the clean-room rule: no IDM code, assets, strings or layout. Describe the behavior in [`docs/specs/`](docs/specs/) first.
3. Run the relevant tests (`blood check`, `node --test ui/tests`, `node --test ext/tests`, `node scripts/full-matrix.mjs` when the toolchain is available).
4. Keep changes small. Use plain commit messages (`add`, `fix`, `update`) and include evidence in `logs/` when behavior changes.

## License

[Apache License 2.0](LICENSE). You can use, modify and redistribute Blood IDM under its terms, including the patent grant and attribution requirements.

---

<p align="center"><sub>Blood IDM — built in the open with the Blood programming language. Not affiliated with Internet Download Manager.</sub></p>
