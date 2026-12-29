# T6 — Independent E2E tester (v0.4.0) — FINAL

Tester: `tester-v04` (never edited product code). Final artifact tested: `dist/BloodIDM-Setup-0.4.0.exe` 6,118,213 B sha256 `044479909aa4fddaec8682abfdfc6ed18ebb3efb0b824dbb83d80c947192d6ce`; installed app at `<install-dir>` (owner's existing install path); extension snapshot v0.4.0 (manifest `89fdeba6…`, background `975cc584…`, content `99517ce0…`, overlay `12cda778…`); NMH `blood-nmh.exe` == `build/blood-nmh-v04.exe` sha `43dcef0d…`; engine `b864910d…`; Chrome 159.0.8154.113 / Edge 159.0.4402.78 / bundled Firefox.

## T6 scorecard

| Item | Verdict | Evidence |
|---|---|---|
| 1. Auto-takeover on normal click (Chrome) | PASS | `logs/t6-e2e-chrome-v040.json`: cold click jq.exe — engine auto-started by NMH `engine.start`, job complete 985,088 B, SHA-256 `7451fbbf…` == reference, no browser download; gh zip job complete 13,149,392 B SHA `da7eaeb2…` == reference; flower.mp4 1,128,375 B SHA `0cd83d94…` == reference |
| 1b. Toggle OFF | PASS | popup `#enabled` off → `bloodSettings.enabled=false`; click jq.exe → browser downloaded 985,088 B SHA `7451fbbf…` == reference, 0 new engine jobs; ON restored |
| 1c. Site exclusion | PASS | popup exclude `github.com`; click gh zip → browser downloaded 13,149,392 B SHA `da7eaeb2…` == reference, 0 new engine jobs |
| 1d. Redirect + Cookie/Referer | PASS | GitHub 302 chains handled; httpbingo echo shows `Cookie: token=e2e123` and `Referer: http://localtest.me:<port>/page.html`; echo file SHA `2a23aacb…` |
| 2. Right-click menu un-grayed + click works | PASS | `logs/t6-menu-repro.json` (headed real Chrome, physical mouse, desktop screenshots + OCR + luminance): `Download with Blood IDM` dark/enabled (min lum 23, dark px 5150) in all 4 states (cold/no engine, engine running, after popup ready, after popup closed); physical click → engine job complete 985,088 B URL jq.exe; no gray in any state |
| 3. Any-site fetch | PASS | Chrome E2E: GitHub release exe/zip redirects, MDN mp4, httpbingo echo .zip; overlay E2E: w3schools video page overlay + mov_bbb.mp4 788,493 B SHA `3bb938fb…` matches, ffprobe video:h264+audio:aac playable |
| 4. YouTube overlay / menu / formats / playability | PASS with documented limitation | `tests/overlay-e2e.mjs --browser=chrome` rerun on final tree: pass=true (`logs/t6-overlay-chrome-evidence.json`, shots `logs/tester-shots/chrome-youtube-*.png`). Live YouTube `aqz-KE-bpKQ`: overlay icon appears inside video, icon click opens menu; menu shows honest SABR note, no fake MP3, no broken 4K button. Fixture: 360p MP4, 1080p60 video-only, WebM Opus audio, M4A AAC audio; 4K/2160p omitted with merge-not-available note; 360p click → engine job complete 788,493 B, ffprobe h264+aac, SHA matches reference. LIMITATION: live YouTube currently SABR-only → no direct download URLs; 4K DASH merge not offered in this build |
| 5. Installer < 11.98 MB + install/launch/RAM/wiring | PASS (see caveats) | Final installer 6,118,213 B (5.84 MB) < 11,980,000 B cap; silent install over `<install-dir>`; installed hashes match build inputs (BloodIDM.exe `b864910d…`, blood-nmh.exe `43dcef0d…`, BloodIDM-Shell.exe `64168b19…`, WebView2Loader.dll `dd047a01…`, installed ext background == dist `975cc584…`); manifests absolute-path with correct IDs; HKCU Chrome/Edge/Firefox NMH keys point at installed manifests; HKLM App Paths → installed Shell + Path; AUMID `BloodIDM.App` → Blood IDM; Start Menu + Public Desktop shortcuts → Shell; launch via `BloodIDM.exe` App Paths → BloodIDM-Shell.exe pid 38588 window title `Blood IDM`, WorkingSet 75.4 MB, Private 16.6 MB; engine API ping 200 ok engine 1.0.0 |
| 5b. Windows search launch (T5) | PASS | `scripts/windows-search-test.ps1 -LaunchTest`: 0 failures — Start Menu shortcut target/icon/AUMID/keywords, App Paths, Get-StartApps lists `Blood IDM / BloodIDM.App`, tokens `blood idm` + `bloodidm` present, shortcut in Search index, launch via shortcut produced pid 43944 with window `Blood IDM` (closed after) |
| 6. Full matrix | PASS | `logs/full-matrix.md`: PASS 12/12 steps, 411.7 s — blood check, native 153/153, nmh 36/36, ui 73/73, ext 100/100, lint, build, spike 12/12, fuzz 4/4, ACL regression PASS, Firefox runtime G3 5/5 SHA matches, pd-gate 1 GiB HTTP+TLS PASS 229.9 s |
| 7. Firefox / Edge | Firefox PASS (matrix 5/5); Edge not independently rerun by tester | Firefox: matrix step 11 G3 5/5 takeovers SHA match. Edge: ext-takeover logs 2/2 + ext-overlay Edge E2E pass (own teams' evidence, not independently rerun by tester) |

## T6 verdict

PASS with the documented limitations below. No product code was modified by tester.

### Limitations / not covered by tester run
- Live YouTube direct download is blocked by YouTube SABR (DASH/SABR stream separation); the overlay shows an honest message. 4K/2160p merge is not offered because the engine has no muxer yet. Fixture YouTube path proves menu → download → playable MP4.
- Installer was verified by silent in-place install over the owner's existing install path and launch/RAM/wiring checks. A brand-new Windows user profile (temp local user) uninstall cycle was not run by tester; exit-code capture from Start-Process was blank although installed files match the final build hashes and the installed UI launches.
- Edge flows were not independently rerun by the tester (matrix covers Firefox runtime; Edge evidence is from ext-takeover/ext-overlay logs).
- UI visual glass check was not re-verified by tester (no image inspection channel in this session); size-team/app-team report glass DWM acrylic true and evergreen WebView2 159.0.4402.78.
- Delete/uninstall clean cycle not run to avoid removing the installed final wiring before release.

## Chrome E2E detail (6/6 PASS)

Binaries: extension snapshot `tests/fixtures/tester-v04/ext-v040`; NMH `build/blood-nmh-v04-start.exe` sha `43dcef0d…` (fixture registry override, restored after run); engine `build/BloodIDM.exe`; Chrome 159 headless real extension via CDP `Extensions.loadUnpacked`. Page host `http://localtest.me:<port>/page.html` (resolves to 127.0.0.1; content-script click net intentionally skips literal localhost).

- S1 cold click: extension keepalive had auto-started engine; harness killed it and removed descriptor, click jq.exe → NMH `engine.start` relaunched engine (new pid 36908), engine job 1 complete 985,088 B, real Downloads file `Other/jq-windows-amd64.exe` SHA `7451fbbf…` == reference; browser download list empty.
- S2 engine running: click gh zip → job 2 complete 13,149,392 B, file `Other/gh_2.63.2_windows_amd64.zip` SHA `da7eaeb2…` == reference; browser download list empty.
- S3 toggle OFF: browser downloaded jq.exe SHA `7451fbbf…`; no new engine job; toggle ON restored enabled=true.
- S4 exclusion github.com: browser downloaded gh zip SHA `da7eaeb2…`; no new engine job.
- S5 mp4: job 3 complete 1,128,375 B, file SHA `0cd83d94…` == reference.
- S6 cookie/referer: job 4 complete 931 B; echo JSON has Cookie token=e2e123 and Referer `http://localtest.me:54367/page.html`.

## P0 baseline (v0.3.0 pinned, kept for comparison)

- `logs/t6-p0-repro.json`: engine not running → click jq.exe → browser 985,088 B SHA `7451fbbf…`, no engine job, no auto-start. Engine running (popup open) → click gh zip → browser paused + USER_CANCELED, engine job downloading. Popup controls `[]` (no toggle/exclusions).
- `logs/t6-menu-repro.json` baseline (v0.3.0): same harness; menu item dark in fresh CDP-loaded profile; code showed enabled tied to NMH status (`syncMenus(status==='ready')`) with menu creation only on install/startup. v0.4.0 extension fixed: `enabled: true` always, keepalive + `engine.start`.

## Scripts

`scripts/tester-p0-repro.mjs`, `scripts/tester-menu-repro.mjs`, `scripts/tester-menu-check.mjs`, `scripts/tester-win-ui.ps1`, `scripts/tester-headed-click-probe.mjs`, `scripts/tester-e2e-chrome-v04.mjs`, `scripts/tester-install-v04.ps1`.
