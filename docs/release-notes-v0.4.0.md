# Blood IDM v0.4.0 — IDM parity and slim

**Blood IDM** is a free, open-source (Apache-2.0) download manager for Windows 10/11 with a Blood-language download engine, a glass desktop shell, and Chrome/Edge/Firefox takeover + video overlay.

This release follows owner acceptance findings on v0.3.0 and adds the v0.4 addendum P0 fixes.

## Release assets
| Asset | Bytes | SHA-256 |
|---|---:|---|
| BloodIDM-Setup-0.4.0.exe | 6,118,214 | `d62f14b12adf8e0cb3d77ab197a35b552e41e427fe74f8330295b325ae48eef5` |
| BloodIDM-Extension-Chrome-v0.4.0.zip | 216,809 | `6d2a19883d685545eea64af680bc2165a8e7f64bf539841d50077a14f74f777a` |
| BloodIDM-Extension-Edge-v0.4.0.zip | 216,809 | `6d2a19883d685545eea64af680bc2165a8e7f64bf539841d50077a14f74f777a` |
| BloodIDM-Extension-Firefox-v0.4.0.zip | 216,570 | `c7ee1a5828e66dbdb1d38c8fc295543119ccfa3e15dfe9bd2e7532c1288b2bc7` |
| BloodIDM.exe (engine) | 2,621,440 | `b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9` |
| blood-nmh.exe (with engine.start) | 753,664 | `43dcef0d13618b254f156ff1251a2bbb0b2aa4d753ccc36ea4119d80a0a6c30c` |
| BloodIDM-Shell.exe (host) | 1,995,051 | `64168b19e3def1d4e4f9727823d5df9e175937f31be15cdf8703e40e35917d50` |

Sizes/hash evidence: `logs/t2-uninstall-fix-v04.md`, `logs/t2-install-v04.md` (earlier build), `logs/release-v04.md`, `logs/verifier-v0.4.0.md`.

## Installer size — below IDM
| Version | Installer bytes | Note |
|---|---:|---|
| v0.2.0 | 48,542,908 | bundled partial shell |
| v0.3.0 | 350,238,672 | bundled .NET 10 + WebView2 Fixed runtime (owner rejected size) |
| **v0.4.0** | **6,118,214** (5.83 MiB) | framework-dependent host + system Evergreen WebView2; no runtime bundled |
| IDM 6.43 (measured on owner laptop) | 12,565,904 (11.98 MiB) | official trial setup |
| FDM 6.38 (measured) | 54,556,344 | official setup |

Hard cap < 11,980,000 B passed; target < 10 MB passed. The host is 1,995,051 B + WebView2Loader.dll 195,440 B; the installer carries LZMA2 solid compression. It needs the .NET 10 Desktop Runtime; `scripts/ensure-dotnet10.ps1` silently installs it only if missing (not exercised on a machine without .NET 10). It uses the system Evergreen WebView2 (no Fixed runtime bundled). ADR 0005 records three failed native-host attempts and the Path C decision.

## Installer safety
- Silent uninstall (`/VERYSILENT /SUPPRESSMSGBOXES`) removes the application, shortcuts and registry entries but **preserves** `%LOCALAPPDATA%\BloodIDM` (settings, download list, partial downloads). The interactive prompt asks before deleting user data and defaults to **No**. Verified: `logs/t2-uninstall-fix-v04.md`.

## What changed
- **T1a auto-takeover on click (P0):** extension enabled + engine reachable (or auto-started) => left-click a downloadable link cancels the browser download and starts Blood IDM. Top-level MV3 `downloads.onDeterminingFilename` + `download.cancel`; content-script click interception; redirect resolution; Referer/Cookie forwarding; popup ON/OFF toggle (default ON); site exclusion list; engine auto-start via new NMH `engine.start`; queue fallback when engine unavailable. Real tests: Chrome 9/9 rows, Edge 2/2, Firefox 3/3 successful takeovers + hashes; cold-start PASS (engine not running before click).
- **T1b context menu (P0):** "Download with Blood IDM" no longer depends on NMH readiness — menus are always enabled; click auto-starts/queues. Unit/API tests confirm `enabled:true` for link/image/video/audio/selection/page, top-level listeners survive worker restart. Headed Chrome physical right-click menu appeared dark/enabled and clicking it started an engine job (985,088 B complete, hash verified).
- **T1c overlay + YouTube formats:** automatic Blood IDM icon on HTML5 video players (YouTube + generic); click opens format menu; page-world bridge + background media sniffing; direct files, media elements, XHR/fetch sniffing, right-click download. Extension tests 100/100, lint clean.
- **T2 installer:** slim framework-dependent native-adjacent (WinForms/WebView2) host, system WebView2, no bundled runtime; silent `/S` and `/quiet`; optional `/TASKS=autostart`; clean uninstall; Chrome/Firefox/Edge NMH keys; no bundled runtimes.
- **T3 logo:** canonical owner-supplied in-app logo (globe + blood drop + heartbeat) applied to UI, favicons, ICOs, banners, extension icons, installer/desktop/Start Menu/tray. Proof: `docs/logo-unification.md`, `docs/screenshots/logo-proof.png`.
- **T4 README:** humanized with blader/humanizer; real measured comparison vs IDM 6.43 and FDM 6.38 (see table below), cited logs; stale v0.3 facts fixed.
- **T5 Windows Search:** AUMID `BloodIDM.App`, HKLM App Paths `BloodIDM.exe`, Start Menu/Desktop shortcuts with keywords; installer runs `scripts/windows-search-register.ps1 -Scope AllUsers`. Search "blood idm" and "bloodidm" (click and Enter) launch the app; 19/19 tests on current install.
- **T6 independent tester + audit:** human-flow E2E, issue hunt, IDM parity matrix, roadmap in `docs/idm-parity-matrix.md`, `docs/ISSUE-HUNT.md`, `docs/ROADMAP.md`.
- **T7 release:** see below.

## Measured comparison (owner laptop, loopback fixture, logs/t4-comparison.md)
| Metric | Blood IDM v0.4.0 | IDM 6.43 | FDM 6.38 |
|---|---|---|---|
| Installer size | 6,118,214 B (5.83 MiB) | 12,565,904 B (11.98 MiB) | 54,556,344 B |
| Throughput 1 connection | 1.00 MiB/s | 1.00 MiB/s | not measured |
| Throughput 8 connections | 3.90 MiB/s | 6.87 MiB/s | not measured |
| Throughput 16 connections | 3.89 MiB/s | 8.28 MiB/s | 13.68 MiB/s (defaults, 16 concurrent) |
| RAM idle / peak | 8.7 / 9.2–10.7 MiB | 41.5 / 48.5–53.3 MiB | 268.8 / 293.9 MiB |
| Startup | engine 59 ms median; host UI ready ~1.12 s after engine line | 685 ms | not measured |
| Price | $0 | paid | free |
| Open source | Apache-2.0 | no | no |
| Ads / bundled offers | none | — | — |
| YouTube video grab | Overlay + menu + fixture 360p/audio download works; live YouTube on test network SABR-only (notice shown) | not tested here | not tested here |
| Browser takeover | Chrome 9/9, Edge 2/2, Firefox 3/3 (v0.4 tests) | vendor extension not re-measured | vendor extension offered, not tested |
| Resume / scheduler | engine resume; scheduler not implemented in v0.4 (roadmap) | yes (not re-measured) | not measured |

Honest numbers: IDM wins raw multi-connection throughput on this local fixture; Blood wins installer size, RAM, startup, price and open source/no ads.

## Known limitations (honest)
- **Live YouTube SABR:** on the test network YouTube returned SABR-only streams (no direct URLs; 40 adaptive formats, 0 url/cipher; alternate Innertube clients failed; yt-dlp reference also refused). The overlay shows an honest notice; no broken button. A deterministic YouTube fixture + generic mp4 downloaded and played (H.264+AAC, ffprobe verified). 4K/1440p video-only streams are not offered because the engine has no muxer; progressive + audio fallback is implemented; 4K merge limitation documented in `docs/KNOWN-LIMITATIONS.md`.
- **Firefox overlay runtime pass** was not completed (same built source; unit tests pass; takeover Firefox 3/3 G3 PASS). **Physical Firefox context-menu click** not exercised; menu wiring/API tests pass. Edge fixture CDP interception failed (live YouTube + generic passed).
- **.NET 10 Desktop Runtime** is an external prerequisite (framework-dependent host; no runtime bundled). `ensure-dotnet10.ps1` downloads/installs silently if missing, but that path was not exercised here; not a clean-VM test.
- Native context-menu click was tested in headed Chrome, not Firefox/Edge; service worker unit tests cover both.
- TLS matrix unchanged: TLS 1.3 only, no TLS 1.2/older, no resumption/PSK/0-RTT, no HTTP/2/3, no proxy CONNECT/custom CA; no plaintext fallback.
- Binaries are unsigned → SmartScreen warning. Store submissions are owner-only (Firefox AMO / Edge Add-ons logins; optional $5 Chrome Web Store).

## Scorecard (v0.4.0)
Independent verifier final re-audit: **PASS WITH MINOR GAPS — 94.9/100** (T0 5, T1a 12, T1b 7.5, T1c 6, T2 24.5, T3 10, T4 15, T5 3, T6 3.9, T7 8). Silent uninstall data-preservation fix verified (install -> silent uninstall keeps user data -> reinstall). Residual gaps: live YouTube SABR-only, 4K muxer absent, Firefox overlay runtime/Edge fixture not completed; Firefox physical context-menu click not exercised, fresh-profile/no-.NET bootstrap untested, FDM 1/8/16/startup rows not measured. See `logs/FINAL-REPORT-v0.4.0.md` and `logs/verifier-v0.4.0.md`. Not a 100/100 claim.

## Links
- Repo: https://github.com/morshedmilton/blood-idm
- Release: https://github.com/morshedmilton/blood-idm/releases/tag/v0.4.0
- Install guide: `docs/install-v04.md`
- Comparison method/data: `docs/comparison-v04.md`, `logs/t4-comparison.md`
- Owner actions: `docs/OWNER-ACTIONS.md`
