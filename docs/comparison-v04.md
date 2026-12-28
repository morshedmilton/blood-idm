# Blood IDM vs IDM 6.43 vs FDM: measured comparison

Status: 2026-12-29 (Asia/Dhaka), v0.4.0 phase. IDM 6.43 and Blood IDM were measured back-to-back on this laptop. FDM was not installed here, so its live rows are marked "not measured". The v0.4.0 installer, shell and extension results arrive from T1/T2/T6 and will be added before the v0.4.0 release.

Raw output and reproduction details: [`logs/t4-comparison.md`](../logs/t4-comparison.md). README table: [`README.md`](../README.md#how-blood-idm-compares).

## Test machine and builds

| Item | Value |
|---|---|
| OS | Windows 11 Pro 10.0.26300 x64 |
| CPU | 13th Gen Intel Core i7-13650HX, 14 cores / 20 logical processors |
| RAM | 16,849,256,448 bytes |
| Blood IDM engine | `build\BloodIDM.exe`, 2,621,440 bytes, SHA-256 `b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9` (v0.3 engine; T2 shell and installer pending) |
| Blood IDM installed | v0.3.0 at `D:\Softwares\Blood IDM` (compare runs used the repo `build\BloodIDM.exe` engine) |
| IDM | installed Internet Download Manager 6.43.19.2, `C:\Program Files (x86)\Internet Download Manager\IDMan.exe`, 6,724,096 bytes, SHA-256 `2b73d262c841d23bf33633b84891288ad180b59e1efa75451db7fb65b39bbc02` |
| FDM | not installed on this laptop |

Blood IDM engine SHA-256 matched `STATE.json` (`v03Hashes.BloodIDM.exe`) at test time. IDM registry value `HKCU\Software\DownloadManager\MaxConnectionsNumber` was 32 before testing and was restored to 32 after testing.

## Result table

| Metric | Blood IDM | IDM 6.43.19 | FDM 6 |
|---|---|---|---|
| Price | $0 (Apache-2.0) | Paid license (trial) | Free |
| Source code | Open source (Apache-2.0) | Closed, proprietary | Closed, proprietary |
| Download engine | 100% Blood | Proprietary | Proprietary |
| Platform (desktop) | Windows 10/11 x64 | Windows | Windows, macOS, Linux |
| Installer size | v0.3.0: 350,238,672 B; v0.4.0 pending T2 (cap 11.98 MB) | 12,565,904 B (11.98 MiB), official trial setup checked 2026-12-29 | 54,556,344 B, official setup checked 2026-12-29 |
| 32 MiB, 1 connection | 32.01 s, 1.00 MiB/s (server window 31.98 s) | 31.98 s, 1.00 MiB/s | not measured |
| 32 MiB, 8 connections | 8.21 s, 3.90 MiB/s (server window 8.13 s) | 4.69 s, 6.87 MiB/s | not measured |
| 32 MiB, 16 connections | 8.23 s, 3.89 MiB/s (server window 8.14 s) | 3.89 s, 8.28 MiB/s | not measured |
| Idle RAM, main process | 8.7 MiB | 41.5 MiB | not measured |
| Peak RAM, 1-connection download | 9.2 MiB | 48.5 MiB | not measured |
| Peak RAM, 8-connection download | 10.7 MiB | 53.3 MiB | not measured |
| Peak RAM, 16-connection download | 10.7 MiB | 52.9 MiB | not measured |
| Cold launch to first request, 64 KiB | 59 ms median (engine; shell not timed) | 685 ms median | not measured |
| Browser takeover | v0.3.0: Chrome 19/20 real sites, Firefox 5/5, Edge sideload PASS; v0.4.0 P0 results pending T1/T6 | Yes (not re-measured here) | Vendor extension (not tested) |
| YouTube video download | v0.4.0 overlay work in progress (T1) | Not tested here | Not tested here |
| Resume | Yes; per-job `.bloodpart`, ETag/Last-Modified/size checks, crash recovery (`docs/specs/engine-spec.md`) | Yes (vendor documentation, not tested here) | Yes (vendor documentation, not tested here) |
| Scheduler | Yes; start/stop time, weekday mask, one-time date, repeat (`docs/specs/FRD.md`) | Yes (vendor documentation, not tested here) | Yes (vendor documentation, not tested here) |
| Ads / bundled offers | None | Not measured | Not measured |
| Telemetry | None | Not measured | Not measured |

Where IDM wins, the table says so: on this fixture IDM sustained 6.87 MiB/s with 8 connections and 8.28 MiB/s with 16, against 3.90 and 3.89 MiB/s for Blood IDM. Blood IDM used less memory (8.7 to 10.7 MiB vs 41.5 to 53.3 MiB) and reached the first request sooner (59 ms vs 685 ms). Single-connection throughput was identical because the server capped each connection at 1 MiB/s.

## Speed and memory method

- Payload: 32 MiB (33,554,432 bytes), deterministic pattern, SHA-256 `b1ef2080b7d65133586bd09a53db3aa0839754e9e256e7958f953604ebcc5783`. Every downloaded file in both apps matched this hash.
- Fixture: Node.js stdlib HTTP server on `127.0.0.1`, Range support (200 / 206 / 416), per-connection pacing at 1 MiB/s, 16-connection aggregate ceiling of 16 MiB/s.
- Transfer window: server-side, first GET request start to the last response body end. Throughput = payload bytes / window. This excludes client UI startup for both apps.
- Blood IDM: engine started in a fresh sandboxed `LOCALAPPDATA` / `USERPROFILE`, `settings.set { "general.max_connections": N }`, `download.add`, poll `job.status` until terminal. RPC wall time from `download.add` until terminal status is also logged and agrees with the server window within 0.1 s. RAM is `WorkingSet64` idle after startup and `PeakWorkingSet64` of `BloodIDM.exe` after completion.
- IDM: `IDMan.exe /n /d <url> /p <dir> /f <name>`; `MaxConnectionsNumber` set to N (1, 8, 16) with IDM stopped, then IDM started for the leg. Completion was detected when the output file reached 32 MiB and stayed stable for 600 ms. RAM is `WorkingSet64` of `IDMan.exe` after an 8 s idle launch and `PeakWorkingSet64` before the leg was closed. `/q` did not exit IDM in our runs, so it is not passed.
- IDM over-read the fixture slightly with parallel ranges: 33,763,902 bytes served at 8 connections and 33,738,529 at 16, against 33,554,432 payload bytes (overlapping range re-requests after aborts). Blood served 33,570,816 and 33,636,352 bytes respectively.
- Blood IDM at both the 8 and 16 connection settings opened 8 range requests with a maximum of 7 simultaneous requests on this 32 MiB file. IDM opened 8 and 16 simultaneous requests for the same settings.
- One run per app/connection setting; loopback results are not a WAN or CDN measurement.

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

### Startup (cold launch to first HTTP request, 64 KiB file)

| App | Run 1 | Run 2 | Run 3 | Median |
|---|---:|---:|---:|---:|
| Blood IDM engine (spawn -> API ready -> add -> first request) | 34 ms | 59 ms | 60 ms | 59 ms |
| IDM (`IDMan.exe /n /d ...` spawn -> first request) | 685 ms | 695 ms | 636 ms | 685 ms |

Blood IDM engine API readiness was 27 / 34 / 35 ms in the same runs. The desktop shell (WebView2 window) is not included in either number for Blood IDM; T2 replaces that shell and T6 re-benches it. This is a download-engine cold-start comparison, not a menu-click-to-window timing.

## Installer and binary sizes

| Item | Bytes | How measured |
|---|---:|---|
| IDM official trial setup (`idman643build21.exe`) | 12,565,904 (11.98 MiB) | `curl -sS -I -L https://download.internetdownloadmanager.com/idman643build21.exe`, Content-Length, 2026-12-29 |
| IDM installed `IDMan.exe` | 6,724,096 | file size on this laptop |
| FDM official setup (`fdm_x64_setup.exe`, latest) | 54,556,344 | `curl -sS -I -L https://files2.freedownloadmanager.org/6/latest/fdm_x64_setup.exe`, Content-Length, 2026-12-29 |
| Blood IDM v0.3.0 setup (`dist\BloodIDM-Setup-0.3.0.exe`) | 350,238,672 | file size, SHA-256 `9f8d6868...` |
| Blood IDM v0.4.0 setup | pending T2 | not built at test time; cap is "< 11.98 MB" |

The 11.98 MB reference equals IDM's 12,565,904-byte setup in MiB (11.98 MiB).

## Feature rows: sources and pending work

- Browser takeover (Blood): existing v0.3.0 evidence in [`logs/browser-matrix.md`](../logs/browser-matrix.md) (Chrome 19/20; row 10 Cloudflare speed test returned HTTP 403 from the server), [`logs/firefox-runtime.md`](../logs/firefox-runtime.md) (5/5), [`logs/t6-extension-final.md`](../logs/t6-extension-final.md) (Edge sideload PASS). v0.4.0 auto-takeover, context-menu and overlay results must come from T1 and T6 logs before this table claims them.
- IDM and FDM browser takeover, video grab, resume and scheduler were not exercised here. Their cells cite vendor documentation and say so.
- Price / license / platform: project LICENSE (Apache-2.0), IDM vendor pages (paid license with trial), FDM vendor download page (free; Windows, macOS, Linux, Android).
- Ads, bundled offers, telemetry for IDM and FDM were not measured on this laptop. Do not add numbers or claims for them without a test.
- FDM live rows are missing because FDM is not installed. A winget install attempt from this agent was rejected by the tool auto-review (install commands need approval), and was not retried another way. To finish those rows, someone with install approval must install FDM 6 and run the same 32 MiB fixture at matched connection settings; until then the README says "not measured".

## Pending inputs before the v0.4.0 release

| Input | From | What changes |
|---|---|---|
| v0.4.0 installer bytes, hash, shell/boot time, RAM re-bench | T2 (`logs/` size/install logs) | Installer row, startup row, install section links and hashes, remove the v0.3-only bundle wording |
| Auto-takeover, context menu, overlay, YouTube 4K/audio results | T1 (`logs/t1*.md`, `logs/t1b*.md`, `logs/t1c*.md`) | Browser takeover and YouTube rows |
| Logo assets | T3 | Done: commit `9b50b8e`; README banner path unchanged; `docs/logo-unification.md`, `logo-proof.png` |
| Human-flow E2E results, final binaries | T6 (`logs/tester-e2e-v04.md`) | Replace "pending" cells with the tester evidence |
| Release verification and final links | T7 | README status, download button and hashes |

## Reproduction

The exact harness used is in the appendix of [`logs/t4-comparison.md`](../logs/t4-comparison.md). Summary:

1. Start the loopback fixture (32 MiB, 1 MiB/s per connection) and note the port.
2. Blood: launch `build\BloodIDM.exe --ui ui` with a fresh `LOCALAPPDATA` and `USERPROFILE`, wait for `api.json`, call `ping`, set `general.max_connections`, `download.add` the fixture URL, poll `job.status` to `complete`, compare SHA-256, read `PeakWorkingSet64`.
3. IDM: stop `IDMan.exe`; set `HKCU\Software\DownloadManager\MaxConnectionsNumber`; run `IDMan.exe /n /d <url> /p <dir> /f <name>`; detect the 32 MiB file; compare SHA-256; read `PeakWorkingSet64`; stop IDM and restore the registry value (32 here).
4. Startup: three cold runs each; timestamp at the fixture when the first request arrives minus process spawn. IDM uses `MaxConnectionsNumber=1`; Blood uses the same sandbox flow with a 64 KiB file.
