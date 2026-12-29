# Blood IDM vs IDM 6.43 vs FDM: measured comparison

Status: 2026-12-29 (Asia/Dhaka), v0.4.0 phase. IDM 6.43.19.2, Blood IDM and Free Download Manager 6.38.0.7290 were measured on this laptop. FDM ran once at its default settings (not configured to matched connection counts) and was uninstalled afterwards. T1a/T1b and T2 evidence landed after the first write-up (sections updated); T1c/overlay real-browser E2E, T2 fresh-profile install, T6 tester and T7 release verification are still pending.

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
| FDM | 6.38.0.7290, `fdm.exe` 11,996,672 bytes; installed for the test, then uninstalled |
| Blood IDM v0.4.0 build | `dist\BloodIDM-Setup-0.4.0.exe`, 6,125,404 bytes, SHA-256 `f1051d04078585d46d529ae033d75fdc90b7fd99718c7121e866b52f7421d2a9`, built 2026-12-29 06:17 local; pending release. `logs/t2-install-v04.md` records an earlier build at 6,115,939 bytes, SHA-256 `dda18a71...`; reconcile the log with the current artifact before T7. Host `build\host-v04\BloodIDM-Shell.exe` 1,995,051 bytes, SHA-256 `64168b19...`. |

Blood IDM engine SHA-256 matched `STATE.json` (`v03Hashes.BloodIDM.exe`) at test time. IDM registry value `HKCU\Software\DownloadManager\MaxConnectionsNumber` was 32 before testing and was restored to 32 after testing. FDM default settings were not edited.

## Result table

| Metric | Blood IDM | IDM 6.43.19 | FDM 6.38 |
|---|---|---|---|
| Price | $0 (Apache-2.0) | Paid license (trial) | Free |
| Source code | Open source (Apache-2.0) | Closed, proprietary | Closed, proprietary |
| Download engine | 100% Blood | Proprietary | Proprietary |
| Platform (desktop) | Windows 10/11 x64 | Windows | Windows, macOS, Linux |
| Installer size | v0.3.0: 350,238,672 B; v0.4.0 build: 6,125,404 B (5.84 MiB), pending release (cap 11.98 MB; `logs/t2-install-v04.md` has an earlier 6,115,939 B build) | 12,565,904 B (11.98 MiB), official trial setup checked 2026-12-29 | 54,556,344 B, official setup checked and downloaded 2026-12-29 |
| Installer history | v0.2.0 48,542,908 B (46.3 MiB) -> v0.3.0 350,238,672 B (334 MiB) -> v0.4.0 build 6,125,404 B (5.84 MiB), pending release | n/a | n/a |
| 32 MiB, 1 connection | 32.01 s, 1.00 MiB/s (server window 31.98 s) | 31.98 s, 1.00 MiB/s | not measured |
| 32 MiB, 8 connections | 8.21 s, 3.90 MiB/s (server window 8.13 s) | 4.69 s, 6.87 MiB/s | not measured |
| 32 MiB, 16 connections | 8.23 s, 3.89 MiB/s (server window 8.14 s) | 3.89 s, 8.28 MiB/s | not measured |
| 32 MiB, app defaults | not run at defaults | not run at defaults | 2.34 s, 13.68 MiB/s, 16 concurrent requests |
| Idle RAM, main process | 8.7 MiB | 41.5 MiB | 268.8 MiB (fresh launch, settled) |
| Peak RAM, 1-connection download | 9.2 MiB | 48.5 MiB | not measured |
| Peak RAM, 8-connection download | 10.7 MiB | 53.3 MiB | not measured |
| Peak RAM, 16-connection download | 10.7 MiB | 52.9 MiB | not measured |
| Peak RAM, default-settings download | 10.7 MiB (16 max setting) | 52.9 MiB (16 setting) | 293.9 MiB |
| Cold launch to first request, 64 KiB | 59 ms median (engine; shell not timed) | 685 ms median | not measured |
| Browser takeover | v0.3.0: Chrome 19/20 real sites, Firefox 5/5, Edge sideload PASS. v0.4.0 build: Chrome takeover 9/9 rows PASS (click + browser-event nets, hash match), toggle OFF PASS, site exclusion PASS, engine cold-start takeover PASS (`logs/t1a-auto-takeover.md`); context-menu enabled 93/93 ext tests (`logs/t1b-contextmenu.md`); Firefox/Edge real runs and T6 E2E pending | Yes (not re-measured here) | Vendor extension offered (not tested) |
| YouTube video download | v0.4.0 overlay + YouTube format code merged (commit `fe7ee7f`); real-browser E2E and final log pending | Not tested here | Not tested here |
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
- FDM: default settings, GUI driven through UI Automation: Add download -> URL -> OK -> New download dialog (Save to `C:\Users\morsh\Downloads`, name `fdm.bin`) -> Download. A metadata probe request that the New download dialog opened (one connection, 294,912 bytes, closed after 90 s, not the download) is excluded. The real transfer used 22 requests with a maximum of 16 concurrent requests. Completion was detected when `fdm.bin` reached 32 MiB. RAM is `WorkingSet64` 15 s after a fresh launch (268.76 MiB, stable at 27 s) and `PeakWorkingSet64` of `fdm.exe` read before closing after the download (293.90 MiB).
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

Blood IDM engine API readiness was 27 / 34 / 35 ms in the same runs. The desktop shell (WebView2 window) is not included in the Blood number; T2 replaces that shell and T6 re-benches it. This is a download-engine cold-start comparison, not a menu-click-to-window timing.

## Installer and binary sizes

| Item | Bytes | How measured |
|---|---:|---|
| IDM official trial setup (`idman643build21.exe`) | 12,565,904 (11.98 MiB) | `curl -sS -I -L https://download.internetdownloadmanager.com/idman643build21.exe`, Content-Length, 2026-12-29 |
| IDM installed `IDMan.exe` | 6,724,096 | file size on this laptop |
| FDM official setup (`fdm_x64_setup.exe`, 6.38.0.7290) | 54,556,344 | HEAD then full download via `curl.exe`, SHA-256 `f9910b896b96b7f6561f1ad958aae89065955d536726be021c4d6ee84a776520`, 2026-12-29 |
| FDM installed `fdm.exe` | 11,996,672 | file size after install |
| Blood IDM v0.3.0 setup (`dist\BloodIDM-Setup-0.3.0.exe`) | 350,238,672 | file size, SHA-256 `9f8d6868...` |
| Blood IDM v0.4.0 setup | pending T2 | not built at test time; cap is "< 11.98 MB" |

The 11.98 MB reference equals IDM's 12,565,904-byte setup in MiB (11.98 MiB). FDM's installer is 4.3 times IDM's size; Blood IDM v0.3.0 was 27.9 times IDM\'s size and the v0.4.0 build is capped below it.

## FDM run details and clean-up

- Official installer downloaded from `https://files2.freedownloadmanager.org/6/latest/fdm_x64_setup.exe` (54,556,344 B, version 6.38.0.7290, publisher Softdeluxe, Authenticode status Valid).
- The installer did not honor `/S /D=...` unattended; it opened the "Select Setup Install Mode" wizard. Installed through the wizard (Install for me only -> English -> Next -> Next -> Next -> Install -> Finish). No purchase or account was involved.
- After measuring, FDM was uninstalled with `unins000.exe /VERYSILENT /NORESTART /SUPPRESSMSGBOXES` (exit 0; install dir and uninstall registry entry gone). Test leftovers `C:\Users\morsh\AppData\Local\Softdeluxe` and `C:\Users\morsh\Downloads\fdm.bin` were removed after verifying the file hash. The installer copy remains at `%TEMP%\blood-t4\fdm_setup.exe` for re-runs.
- IDM was stopped for the setting changes, its original `MaxConnectionsNumber=32` was restored, and `IDMan.exe /onboot` was relaunched. Blood IDM runs used throwaway sandboxes and were removed.

## Feature rows: sources and pending work

- Browser takeover (Blood): existing v0.3.0 evidence in [`logs/browser-matrix.md`](../logs/browser-matrix.md) (Chrome 19/20; row 10 Cloudflare speed test returned HTTP 403 from the server), [`logs/firefox-runtime.md`](../logs/firefox-runtime.md) (5/5), [`logs/t6-extension-final.md`](../logs/t6-extension-final.md) (Edge sideload PASS). v0.4.0 auto-takeover, context-menu and overlay results must come from T1 and T6 logs before this table claims them.
- IDM and FDM browser takeover, video grab, resume and scheduler were not exercised here. Their cells cite vendor documentation and say so.
- Price / license / platform: project LICENSE (Apache-2.0), IDM vendor pages (paid license with trial), FDM vendor download page (free; Windows, macOS, Linux, Android).
- Ads, bundled offers and telemetry for IDM and FDM were not measured on this laptop. Do not add numbers or claims for them without a test.

## Evidence landed after the first measurements (2026-12-29 06:10-06:20 local)

- **T1a takeover**: `logs/t1a-auto-takeover.md` — Chrome 159 headless via CDP with real engine and real NMH: 9/9 rows PASS (click and browser-event nets, SHA-256 match), toggle OFF PASS, site exclusion PASS, context-menu both items present-enabled, engine cold-start auto-start PASS with `build/blood-nmh-v04-start.exe` (753,664 B). Extension tests 93/93, lint clean. Caveat: the harness uses headless Chrome; Firefox/Edge real runs and T6 E2E are pending.
- **T1b context menu**: `logs/t1b-contextmenu.md` — root causes: menus were disabled unless NMH status was `ready`, and stale HKCU NMH paths pointed to a missing v0.3 install. Fix: menus created `enabled: true` for link/image/video/audio/selection/page, no disable updates, click queues when engine is unreachable. Unit/API evidence only; no native context-menu screenshot in headless Chrome.
- **T2 installer**: `logs/t2-install-v04.md` + `logs/t2-native-attempts.md` + `logs/t5-integration-v04.md` — Path C used: framework-dependent .NET host (`build\host-v04\BloodIDM-Shell.exe` 1,995,051 B, SHA-256 `64168b19...`) + `WebView2Loader.dll` 195,440 B + system WebView2 via `ensure-dotnet10.ps1` bootstrapper when .NET 10 is missing. Current `dist\BloodIDM-Setup-0.4.0.exe` measured 2026-12-29 06:17 local: 6,125,404 B, SHA-256 `f1051d04...`. The T2 log text still lists 6,115,939 B / `dda18a71...` (earlier build) — flagged to lead for reconciliation before T7.
- **T5 integration**: `logs/t5-integration-v04.md` — v0.4 installer wires Start Menu/Desktop shortcut `Blood IDM`, App Paths alias, AUMID, post-install search keywords script, NMH manifests for Chrome/Edge/Firefox. Fresh-profile second-user search verification pending.
- **Not yet landed**: T1c real-browser overlay/YouTube E2E log; T6 human-flow E2E (`logs/tester-e2e-v04.md`); T2 shell startup/RAM re-bench; T7 release.

## Pending inputs before the v0.4.0 release

| Input | From | What changes |
|---|---|---|
| v0.4.0 installer bytes, hash, shell/boot time, RAM re-bench | T2 (`logs/t2-install-v04.md`, `logs/t2-native-attempts.md`, `logs/t5-integration-v04.md`) | Installer row updated to the current 6,125,404-byte build; log/artifact drift to reconcile; fresh-profile install/launch, shell startup and RAM re-bench still pending |
| Auto-takeover, context menu, overlay, YouTube 4K/audio results | T1 (`logs/t1a-auto-takeover.md`, `logs/t1b-contextmenu.md`, overlay log pending) | T1a/T1b rows updated; overlay/YouTube real-browser results and Firefox/Edge takeover evidence still pending |
| Logo assets | T3 | Done: commit `9b50b8e`; README banner path unchanged; `docs/logo-unification.md`, `logo-proof.png` |
| Human-flow E2E results, final binaries | T6 (`logs/tester-e2e-v04.md`) | Replace "pending" cells with the tester evidence |
| Release verification and final links | T7 | README status, download button and hashes |

## Reproduction

The exact Blood/IDM harness is in the appendix of [`logs/t4-comparison.md`](../logs/t4-comparison.md); the FDM fixture log is in the same file. Summary:

1. Start the loopback fixture (32 MiB, 1 MiB/s per connection) and note the port.
2. Blood: launch `build\BloodIDM.exe --ui ui` with a fresh `LOCALAPPDATA` and `USERPROFILE`, wait for `api.json`, call `ping`, set `general.max_connections`, `download.add` the fixture URL, poll `job.status` to `complete`, compare SHA-256, read `PeakWorkingSet64`.
3. IDM: stop `IDMan.exe`; set `HKCU\Software\DownloadManager\MaxConnectionsNumber`; run `IDMan.exe /n /d <url> /p <dir> /f <name>`; detect the 32 MiB file; compare SHA-256; read `PeakWorkingSet64`; stop IDM and restore the registry value (32 here).
4. FDM: install 6.38.0.7290; launch `fdm.exe`; UI Automation: Add download -> URL -> OK -> Download; wait for `fdm.bin` = 32 MiB; compare SHA-256; read `PeakWorkingSet64`; stop FDM; uninstall. Exclude the probe request from the window.
5. Startup: three cold runs each; timestamp at the fixture when the first request arrives minus process spawn. IDM uses `MaxConnectionsNumber=1`; Blood uses the same sandbox flow with a 64 KiB file.