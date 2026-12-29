# Blood IDM vs IDM 6.43 vs FDM: measured comparison

Status: 2026-12-29 (Asia/Dhaka), v0.4.0 release state. IDM 6.43.19.2, Blood IDM and Free Download Manager 6.38.0.7290 were measured on this laptop. FDM ran once at its default settings (not configured to matched connection counts) and was uninstalled afterwards. Final v0.4.0 installer candidate: 6,118,206 bytes, SHA-256 `2e625e90ab4c62887f35dfaceec8813d2faf6f501a7206d9eb0c1498ea02f17c` (lead-confirmed and measured on `dist\BloodIDM-Setup-0.4.0.exe`). T1a/T1b/T1c/T6 evidence is folded in below; T7 publication and verification happen right after the README commit.

Raw output and reproduction details: [`logs/t4-comparison.md`](../logs/t4-comparison.md). README table: [`README.md`](../README.md#how-blood-idm-compares).

## Test machine and builds

| Item | Value |
|---|---|
| OS | Windows 11 Pro 10.0.26300 x64 |
| CPU | 13th Gen Intel Core i7-13650HX, 14 cores / 20 logical processors |
| RAM | 16,849,256,448 bytes |
| Blood IDM engine | `build\BloodIDM.exe`, 2,621,440 bytes, SHA-256 `b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9` (same engine in v0.4.0) |
| Blood IDM installed | v0.3.0 at `<install-dir>` (compare runs used the repo `build\BloodIDM.exe` engine) |
| IDM | installed Internet Download Manager 6.43.19.2, `C:\Program Files (x86)\Internet Download Manager\IDMan.exe`, 6,724,096 bytes, SHA-256 `2b73d262c841d23bf33633b84891288ad180b59e1efa75451db7fb65b39bbc02` |
| FDM | 6.38.0.7290, `fdm.exe` 11,996,672 bytes; installed for the test, then uninstalled |
| Blood IDM v0.4.0 (release candidate) | `dist\BloodIDM-Setup-0.4.0.exe`, 6,118,206 bytes, SHA-256 `2e625e90ab4c62887f35dfaceec8813d2faf6f501a7206d9eb0c1498ea02f17c`. Host `build\host-v04\BloodIDM-Shell.exe` 1,995,051 bytes, SHA-256 `64168b19e3def1d4e4f9727823d5df9e175937f31be15cdf8703e40e35917d50`; `WebView2Loader.dll` 195,440 bytes, SHA-256 `dd047a017443d2464760e48a135908e95a87d4b2a08e12e2b60ce54d94596044`; NMH `blood-nmh-v04.exe` 753,664 bytes, SHA-256 `43dcef0d13618b254f156ff1251a2bbb0b2aa4d753ccc36ea4119d80a0a6c30c`. Earlier build numbers in `logs/t2-install-v04.md` (6,115,939 B / `dda18a71...`) are superseded by this final candidate. |

Blood IDM engine SHA-256 matched `STATE.json` (`v03Hashes.BloodIDM.exe`) at test time. IDM registry value `HKCU\Software\DownloadManager\MaxConnectionsNumber` was 32 before testing and was restored to 32 after testing. FDM default settings were not edited.

## Result table

| Metric | Blood IDM | IDM 6.43.19 | FDM 6.38 |
|---|---|---|---|
| Price | $0 (Apache-2.0) | Paid license (trial) | Free |
| Source code | Open source (Apache-2.0) | Closed, proprietary | Closed, proprietary |
| Download engine | 100% Blood | Proprietary | Proprietary |
| Platform (desktop) | Windows 10/11 x64 | Windows | Windows, macOS, Linux |
| Installer size | v0.4.0: 6,118,206 B (5.83 MiB); v0.3.0: 350,238,672 B (334 MiB) | 12,565,904 B (11.98 MiB), official trial setup checked 2026-12-29 | 54,556,344 B, official setup checked and downloaded 2026-12-29 |
| Installer history | v0.2.0 48,542,908 B (46.3 MiB) -> v0.3.0 350,238,672 B (334 MiB) -> v0.4.0 6,118,206 B (5.83 MiB) | n/a | n/a |
| 32 MiB, 1 connection | 32.01 s, 1.00 MiB/s (server window 31.98 s) | 31.98 s, 1.00 MiB/s | not measured |
| 32 MiB, 8 connections | 8.21 s, 3.90 MiB/s (server window 8.13 s) | 4.69 s, 6.87 MiB/s | not measured |
| 32 MiB, 16 connections | 8.23 s, 3.89 MiB/s (server window 8.14 s) | 3.89 s, 8.28 MiB/s | not measured |
| 32 MiB, app defaults | not run at defaults | not run at defaults | 2.34 s, 13.68 MiB/s, 16 concurrent requests |
| Idle RAM, main process | 8.7 MiB | 41.5 MiB | 268.8 MiB (fresh launch, settled) |
| Peak RAM, 1-connection download | 9.2 MiB | 48.5 MiB | not measured |
| Peak RAM, 8-connection download | 10.7 MiB | 53.3 MiB | not measured |
| Peak RAM, 16-connection download | 10.7 MiB | 52.9 MiB | not measured |
| Peak RAM, default-settings download | 10.7 MiB (16 max setting) | 52.9 MiB (16 setting) | 293.9 MiB |
| Cold launch to first request, 64 KiB | 59 ms median (engine only); v0.4 host load log: engine ready +132 ms, WebView2 ready +1,011 ms, navigation done +1,118 ms after engine stdout line | 685 ms median | not measured |
| Browser takeover | v0.4.0: Chrome 9/9 takeover rows PASS (click + browser-event nets, SHA-256 match), Edge 2/2 PASS, Firefox 3/3 PASS, toggle OFF and site exclusion PASS on all tested browsers, cold-start engine auto-start PASS, context menus present-enabled; ext tests 100/100, lint clean; T6 Chrome human-flow E2E 6/6 PASS. v0.3.0: Chrome 19/20 real sites, Firefox 5/5, Edge sideload PASS (`logs/t1a-auto-takeover.md`, `logs/t1c-overlay.md`, `logs/tester-e2e-v04.md`) | Yes (not re-measured here) | Vendor extension offered (not tested) |
| YouTube video download | v0.4.0: overlay icon and menu appear on live YouTube in Chrome and Edge; on the test network YouTube served SABR-only responses with no direct file URL, so the menu shows an honest notice (no fake 4K/MP3 buttons). Fixture 360p video + audio menu items downloaded with matching SHA-256. Video-only streams above 1080p are not offered (engine has no muxer). Edge deterministic fixture interception failed; Firefox overlay runtime pass not completed (`logs/t1c-overlay.md`) | Not tested here | Not tested here |
| Resume | Yes; per-job `.bloodpart`, ETag/Last-Modified/size checks, crash recovery (`docs/specs/engine-spec.md`) | Yes (vendor documentation, not tested here) | Yes (vendor documentation, not tested here) |
| Scheduler | Yes; start/stop time, weekday mask, one-time date, repeat (`docs/specs/FRD.md`) | Yes (vendor documentation, not tested here) | Yes (vendor documentation, not tested here) |
| Ads / bundled offers | None | Not measured | Not measured |
| Telemetry | None | Not measured | Not measured |

Where IDM and FDM win, the table says so. On this fixture FDM at defaults was fastest (13.68 MiB/s with 16 concurrent requests, 2.34 s); IDM sustained 6.87 MiB/s with 8 connections and 8.28 MiB/s with 16, against 3.90 and 3.89 MiB/s for Blood IDM. Blood IDM used the least memory (8.7 to 10.7 MiB vs 41.5 to 53.3 MiB for IDM and 268.8 to 293.9 MiB for FDM) and reached the first request sooner than IDM (59 ms vs 685 ms). Single-connection throughput was identical for Blood IDM and IDM because the server capped each connection at 1 MiB/s.

## Speed and memory method

- Payload: 32 MiB (33,554,432 bytes), deterministic pattern, SHA-256 `b1ef2080b7d65133586bd09a53db3aa0839754e9e256e7958f953604ebcc5783`. Every downloaded file in all three apps matched this hash.
- Fixture: Node.js stdlib HTTP server on `127.0.0.1`, Range support (200 / 206 / 416), per-connection pacing at 1 MiB/s, 16-connection aggregate ceiling of 16 MiB/s.
- Transfer window: server-side, first GET request start to the last response body end. Throughput = payload bytes / window. This excludes client UI startup for all apps.
- Blood IDM: engine started in a fresh sandboxed `LOCALAPPDATA` / `USERPROFILE`, `settings.set { "general.max_connections": N }`, `download.add`, poll `job.status` until terminal. RPC wall time from `download.add` until terminal status is also logged and agrees with the server window within 0.1 s. RAM is `WorkingSet64` idle after startup and `PeakWorkingSet64` of `BloodIDM.exe` after completion.
- IDM: `IDMan.exe /n /d <url> /p <dir> /f <name>`; `MaxConnectionsNumber` set to N (1, 8, 16) with IDM stopped, then IDM started for the leg. Completion was detected when the output file reached 32 MiB and stayed stable for 600 ms. RAM is `WorkingSet64` of `IDMan.exe` after an 8 s idle launch and `PeakWorkingSet64` before the leg was closed. `/q` did not exit IDM in our runs, so it is not passed.
- FDM: default settings, GUI driven through UI Automation: Add download -> URL -> OK -> New download dialog (Save to `%USERPROFILE%\Downloads`, name `fdm.bin`) -> Download. A metadata probe request that the New download dialog opened (one connection, 294,912 bytes, closed after 90 s, not the download) is excluded. The real transfer used 22 requests with a maximum of 16 concurrent requests. Completion was detected when `fdm.bin` reached 32 MiB. RAM is `WorkingSet64` 15 s after a fresh launch (268.76 MiB, stable at 27 s) and `PeakWorkingSet64` of `fdm.exe` read before closing after the download (293.90 MiB).
- IDM over-read the fixture slightly with parallel ranges: 33,763,902 bytes served at 8 connections and 33,738,529 at 16, against 33,554,432 payload bytes (overlapping range re-requests after aborts). Blood served 33,570,816 and 33,636,352 bytes; FDM served 33,734,656 bytes at defaults.
- Blood IDM at both the 8 and 16 connection settings opened 8 range requests with a maximum of 7 simultaneous requests on this 32 MiB file. IDM opened 8 and 16 simultaneous requests for the same settings. FDM at defaults opened 16 concurrent requests and re-split mid-transfer (short 256 to 300 ms tail requests).
- One run per app/connection setting; loopback results are not a WAN or CDN measurement. FDM was not configured to 1, 8 or 16 connections because its settings were left at defaults; do not compare its 2.34 s row as if the connection count were matched.

### Raw speed and memory rows

Blood IDM (server window; RPC wall; idle RAM; peak RAM):

| Connections | Server window (s) | Server MiB/s | RPC (s) | Max concurrent requests | Requests | Bytes served | Idle MiB | Peak MiB |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 31.976 | 1.00 | 32.01 | 1 | 1 | 33,554,432 | 8.73 | 9.24 |
| 8 | 8.134 | 3.94 | 8.205 | 7 | 8 | 33,570,816 | 8.70 | 10.70 |
| 16 | 8.141 | 3.94 | 8.233 | 7 | 8 | 33,636,352 | 8.69 | 10.72 |

IDM 6.43.19 (server window; launch-to-stable-file wall; peak RAM):

| Connections | Server window (s) | Server MiB/s | Wall from spawn (s) | Max concurrent requests | Requests | Bytes served | Peak MiB |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 31.980 | 1.00 | 33.263 | 1 | 1 | 33,554,432 | 48.51 |
| 8 | 4.686 | 6.87 | 6.160 | 8 | 12 | 33,763,902 | 53.29 |
| 16 | 3.886 | 8.28 | 5.326 | 16 | 17 | 33,738,529 | 52.85 |

IDM idle RAM after 8 s with no download: 41.51 MiB (one `IDMan.exe` process).

FDM 6.38.0.7290 (defaults):

| Server window (s) | Server MiB/s | Max concurrent requests | Requests | Bytes served | Idle MiB (fresh launch) | Peak MiB |
|---:|---:|---:|---:|---:|---:|---:|
| 2.340 | 13.68 | 16 | 22 | 33,734,656 | 268.76 | 293.90 |

### Startup (cold launch to first HTTP request, 64 KiB file)

| App | Run 1 | Run 2 | Run 3 | Median |
|---|---:|---:|---:|---:|
| Blood IDM engine (spawn -> API ready -> add -> first request) | 34 ms | 59 ms | 60 ms | 59 ms |
| IDM (`IDMan.exe /n /d ...` spawn -> first request) | 685 ms | 695 ms | 636 ms | 685 ms |
| FDM | not measured | not measured | not measured | not measured |

Blood IDM engine API readiness was 27 / 34 / 35 ms in the same runs. The desktop shell (WebView2 window) is not included in the Blood number; this is a download-engine cold-start comparison, not a menu-click-to-window timing.

v0.4 host load lines copied from `build/v04-host-test.log` (local, 2026-12-29 05:47:55-56, excerpt in `logs/t4-comparison.md`): `engine-ready` 05:47:55.708 after `engine-stdout` 05:47:55.576 (+132 ms); `tray-icon-created` .884 and `glass=dwm-system-backdrop acrylic=true` .891; `webview-ready ... runtime=evergreen version=159.0.4402.78` 05:47:56.587 (+1,011 ms); `navigation-completed success=True` .694 (+1,118 ms). These are relative to the engine stdout line, not a process-spawn cold start.

## Installer and binary sizes

| Item | Bytes | How measured |
|---|---:|---|
| IDM official trial setup (`idman643build21.exe`) | 12,565,904 (11.98 MiB) | `curl -sS -I -L https://download.internetdownloadmanager.com/idman643build21.exe`, Content-Length, 2026-12-29 |
| IDM installed `IDMan.exe` | 6,724,096 | file size on this laptop |
| FDM official setup (`fdm_x64_setup.exe`, 6.38.0.7290) | 54,556,344 | HEAD then full download via `curl.exe`, SHA-256 `f9910b896b96b7f6561f1ad958aae89065955d536726be021c4d6ee84a776520`, 2026-12-29 |
| FDM installed `fdm.exe` | 11,996,672 | file size after install |
| Blood IDM v0.3.0 setup (`dist\BloodIDM-Setup-0.3.0.exe`) | 350,238,672 | file size, SHA-256 `9f8d6868...` |
| Blood IDM v0.4.0 setup (`dist\BloodIDM-Setup-0.4.0.exe`) | 6,118,206 (5.83 MiB) | final release candidate, SHA-256 `2e625e90ab4c62887f35dfaceec8813d2faf6f501a7206d9eb0c1498ea02f17c`; cap 11,980,000 B and target 10 MB passed |

The 11.98 MB reference equals IDM's 12,565,904-byte setup in MiB (11.98 MiB). FDM's installer is 4.3 times IDM's size; Blood IDM v0.3.0 was 27.9 times IDM's size, and v0.4.0 is 0.49 times IDM's size (6.12 MB vs 12.57 MB) and 51% of the 11,980,000-byte cap.

## FDM run details and clean-up

- Official installer downloaded from `https://files2.freedownloadmanager.org/6/latest/fdm_x64_setup.exe` (54,556,344 B, version 6.38.0.7290, publisher Softdeluxe, Authenticode status Valid).
- The installer did not honor `/S /D=...` unattended; it opened the "Select Setup Install Mode" wizard. Installed through the wizard (Install for me only -> English -> Next -> Next -> Next -> Install -> Finish). No purchase or account was involved.
- After measuring, FDM was uninstalled with `unins000.exe /VERYSILENT /NORESTART /SUPPRESSMSGBOXES` (exit 0; install dir and uninstall registry entry gone). Test leftovers `%USERPROFILE%\AppData\Local\Softdeluxe` and `%USERPROFILE%\Downloads\fdm.bin` were removed after verifying the file hash. The installer copy remains at `%TEMP%\blood-t4\fdm_setup.exe` for re-runs.
- IDM was stopped for the setting changes, its original `MaxConnectionsNumber=32` was restored, and `IDMan.exe /onboot` was relaunched. Blood IDM runs used throwaway sandboxes and were removed.

## Feature rows: sources and pending work

- Browser takeover (Blood) v0.4.0: [`logs/t1a-auto-takeover.md`](../logs/t1a-auto-takeover.md) — Chrome 9/9 rows PASS, Edge 2/2 PASS (rows 01 and 07 + toggle/exclusion/menus), Firefox 3/3 PASS (real Firefox, temp add-on via WebDriver BiDi), cold-start auto-start PASS with `build/blood-nmh-v04-start.exe` (753,664 B, SHA-256 `43dcef0d...`); ext tests 100/100, lint clean. [`logs/t1b-contextmenu.md`](../logs/t1b-contextmenu.md) — menus always enabled for link/image/video/audio/selection/page, API/unit evidence, no native menu screenshot in headless Chrome. [`logs/t1c-overlay.md`](../logs/t1c-overlay.md) — overlay + menu live YouTube Chrome/Edge, fixture and generic mp4 downloads with matching SHA-256. [`logs/tester-e2e-v04.md`](../logs/tester-e2e-v04.md) — independent Chrome human-flow 6/6 PASS (cold-start click, redirect, toggle OFF, site exclusion, mp4, cookie+Referer echo). v0.3.0 evidence: [`logs/browser-matrix.md`](../logs/browser-matrix.md) (Chrome 19/20; row 10 Cloudflare speed test returned HTTP 403 from the server), [`logs/firefox-runtime.md`](../logs/firefox-runtime.md) (5/5), [`logs/t6-extension-final.md`](../logs/t6-extension-final.md) (Edge sideload PASS).
- IDM and FDM browser takeover, video grab, resume and scheduler were not exercised here. Their cells cite vendor documentation and say so.
- Price / license / platform: project LICENSE (Apache-2.0), IDM vendor pages (paid license with trial), FDM vendor download page (free; Windows, macOS, Linux, Android).
- Ads, bundled offers and telemetry for IDM and FDM were not measured on this laptop. Do not add numbers or claims for them without a test.
- YouTube SABR: three direct-URL extraction approaches from Node (page player response, `serverAbrStreamingUrl` GET variants, alternate Innertube clients) failed on the live video; reference `yt-dlp -F` also failed with "Sign in to confirm you're not a bot" / SABR. No bypass was attempted; the extension ships no fetch code and shows the SABR notice. Evidence in `logs/t1c-overlay.md`.

## Evidence landed after the first measurements (2026-12-29 06:10-06:40 local)

- **T1a takeover**: `logs/t1a-auto-takeover.md` — Chrome 159 real extension via CDP, 9/9 rows PASS with SHA-256 match; toggle OFF PASS; site exclusion PASS; context menus present-enabled; cold-start engine auto-start PASS (isolated LOCALAPPDATA, `build/blood-nmh-v04-start.exe` 753,664 B). Edge 2/2 rows PASS + toggle/exclusion/menus. Firefox 3/3 rows PASS via WebDriver BiDi, browser pause -> handoff -> cancel/resume. Context menu in Firefox covered by unit/background mock tests (no real Firefox context-menu click API check). ext tests 100/100, lint clean.
- **T1b context menu**: `logs/t1b-contextmenu.md` — root causes: `syncMenus` disabled items unless NMH status was `ready`, and stale HKCU NMH paths pointed at a missing v0.3 install. Fix: menus created `enabled: true` for link/image/video/audio/selection/page, no disable updates, click queues when engine is unreachable, NMH paths corrected. Evidence is unit/API level; headless Chrome cannot render the native menu for a screenshot.
- **T1c overlay + YouTube**: `logs/t1c-overlay.md` + `docs/ext-overlay.md` — Chrome live YouTube: overlay host auto-created, real click opens menu with title; SABR-only response -> honest notice, no fake MP3/4K buttons. Fixture: 360p MP4 + audio WebM/M4A labels; real click downloaded 360p (788,493 B, ffprobe h264+aac, SHA-256 match). Generic w3schools video: overlay, menu, download match. Edge: live YouTube SABR notice + generic download pass; deterministic CDP fixture interception failed on Edge. Firefox overlay runtime pass not completed. Live YouTube alternate-client probes: Android/iOS 400 or 200 login/bot-check, 403 SABR GET; reference yt-dlp refused with bot check.
- **T2 installer (final candidate)**: `dist\BloodIDM-Setup-0.4.0.exe` = 6,118,206 B, SHA-256 `2e625e90ab4c62887f35dfaceec8813d2faf6f501a7206d9eb0c1498ea02f17c` (confirmed by lead and measured on disk). Host `BloodIDM-Shell.exe` 1,995,051 B (framework-dependent .NET 10, SHA-256 `64168b19...`), `WebView2Loader.dll` 195,440 B (SHA-256 `dd047a01...`), NMH `blood-nmh-v04.exe` 753,664 B (SHA-256 `43dcef0d...`), engine 2,621,440 B (unchanged). System Evergreen WebView2; `ensure-dotnet10.ps1` runs at install only when .NET 10 Desktop Runtime is missing. Native host attempts (Rust, GNU target, clang-cl) failed for lack of MSVC linker/CRT and are recorded in `logs/t2-native-attempts.md`; `docs/adr/0005-slim-shell-host.md` records Path C. `logs/t2-install-v04.md` text still lists an earlier 6,115,939 B build; the final candidate supersedes it.
- **T5 Windows Search**: `docs/t5-windows-search.md`, `logs/t5-integration-v04.md` — installer writes Start Menu/Desktop shortcut `Blood IDM`, App Paths alias `BloodIDM.exe`, AUMID `BloodIDM.App`, runs `windows-search-register.ps1` post-install, and registers NMH manifests for Chrome/Edge/Firefox. Current-machine search verification 19/19 PASS; fresh-profile second-user check pending.
- **T6 tester**: `logs/tester-e2e-v04.md` — Chrome human-flow E2E on pinned v0.4.0 extension + `build/blood-nmh-v04-start.exe`: 6/6 PASS (cold-start click auto-start, GitHub zip click, toggle OFF, site exclusion, mp4 click, cookie+Referer echo). Pending in that log at 06:25: fresh-profile v0.4 install, headed Chrome native context menu, YouTube overlay, Firefox/Edge, full matrix rerun.
- **T3 logo**: commit `9b50b8e`, `docs/logo-unification.md`, `docs/screenshots/logo-proof.png`; README banner path unchanged (regenerated banner from the canonical in-app logo).
- **T7 release**: lead publishes after this README/docs commit; verify anonymous downloads and final hashes on the release page.

## Remaining items before/after T7

| Item | Owner | Status |
|---|---|---|
| Publish v0.4.0 (tag, assets incl. v0.4.0 extension zips, release notes) | lead / release-team | after README commit (lead-confirmed) |
| Anonymous asset verification, SHA-256 audit, final report | release-team / verifier | pending |
| T6 remaining: fresh-profile v0.4 install, headed native context menu, T6 YouTube overlay, Firefox/Edge, full matrix rerun | tester-v04 | pending at last log read (06:25) |
| Fresh-profile second-user Windows Search check | app-team / lead | pending |
| FDM 1/8/16 matched connection rows | not run (FDM defaults only) | not measured by choice; would need FDM settings change |
| YouTube SABR support, >1080p muxer, Firefox overlay runtime pass | roadmap | known limitations in v0.4.0 |
## Reproduction

The exact Blood/IDM harness is in the appendix of [`logs/t4-comparison.md`](../logs/t4-comparison.md); the FDM fixture log is in the same file. Summary:

1. Start the loopback fixture (32 MiB, 1 MiB/s per connection) and note the port.
2. Blood: launch `build\BloodIDM.exe --ui ui` with a fresh `LOCALAPPDATA` and `USERPROFILE`, wait for `api.json`, call `ping`, set `general.max_connections`, `download.add` the fixture URL, poll `job.status` to `complete`, compare SHA-256, read `PeakWorkingSet64`.
3. IDM: stop `IDMan.exe`; set `HKCU\Software\DownloadManager\MaxConnectionsNumber`; run `IDMan.exe /n /d <url> /p <dir> /f <name>`; detect the 32 MiB file; compare SHA-256; read `PeakWorkingSet64`; stop IDM and restore the registry value (32 here).
4. FDM: install 6.38.0.7290; launch `fdm.exe`; UI Automation: Add download -> URL -> OK -> Download; wait for `fdm.bin` = 32 MiB; compare SHA-256; read `PeakWorkingSet64`; stop FDM; uninstall. Exclude the probe request from the window.
5. Startup: three cold runs each; timestamp at the fixture when the first request arrives minus process spawn. IDM uses `MaxConnectionsNumber=1`; Blood uses the same sandbox flow with a 64 KiB file.

FDM matched-connection measurement attempt (2026-12-29 08:26-08:52 local, goal round): FDM 6.38.0.7290 was reinstalled from the cached official installer (same SHA-256 f9910b89...), its sqlite setting `MaxConnectionsPerServer` was changed from default 15 to 1, a fixture was started on port 18091 and the Add download dialog was driven to the Download button. The lead stopped the run at the time-box and ordered abort before the 1-connection leg completed; no FDM 1/8/16 or startup numbers were produced. FDM was uninstalled again (unins000.exe /VERYSILENT, exit 0), AppData\Local\Softdeluxe and Downloads\fdm.bin removed, no fdm process remains. `dist\BloodIDM-Setup-0.4.0.exe` was not touched (still 6,118,206 B, SHA-256 2e625e90ab4c62887f35dfaceec8813d2faf6f501a7206d9eb0c1498ea02f17c). FDM rows stay "not measured" except the earlier defaults row.