# PK-2 browser takeover matrix - 20 real sites (v0.3.0 final)

Status: complete (19/20 PASS; row 10 Cloudflare speed-test blocked by real-server 403) - run finished 2026-12-28T16:43:46Z

Command: `node tests/browser_matrix.mjs` (engine override `BLOODIDM_ENGINE=build\BloodIDM.exe`). Raw fixture note: `tests/fixtures/pk-matrix/evidence.json` was later overwritten by a single-site retry (`--only=10-cloudflare-speed`); archived engine files for the 19 passing rows remain under `tests/fixtures/pk-matrix/files/`. This log is the final state of the v0.3.0 takeover regression.

## Environment

- Browser: Chrome/159.0.8154.113 (headless=new, real Chrome from `C:\Program Files\Google\Chrome\Application\chrome.exe`), isolated `--user-data-dir` under `tests/fixtures/pk-matrix/run/chrome-profile`.
- Extension: unpacked `ext/dist/chrome`, manifest version `0.3.0`, loaded with CDP `Extensions.loadUnpacked`; manifest key derived ID `caggjiglglibaojhnehgfphmopcmapab`; CDP returned `caggjiglglibaojhnehgfphmopcmapab`.
- Native host: `nmh\manifests\blood-nmh.exe` (sha256 `1312919baab2e59bfeb874fe001a8100b50c5176272c6f27a38f93919d2d5cda`, 612864 bytes), resolved from `nmh\manifests\com.bloodidm.nmh.chrome.json` via the real HKCU key.
- Engine: `build\BloodIDM.exe` (sha256 `b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9`, 2621440 bytes), isolated LOCALAPPDATA/USERPROFILE `<run>`, de-elevated Chrome launched by temporary scheduled task `/RL LIMITED /IT`; HKCU registry not modified.
- api.json ACL: owner full control + `NT AUTHORITY\INTERACTIVE:(R)` (no harness grant).

## Gate summary

| Gate | Target | Result |
|---|---|---|
| Takeover pass (browser DL paused/handed off/cancelled -> engine complete -> SHA-256 match) | >= 16/20 | 19/20 |
| Files with engine SHA-256 == independent Node fetch SHA-256 | >= 5 | 19 |
| Media badge on media sites | >= 4/5 | 5/5 |
| E_DUPLICATE on duplicate add | pass | PASS |
| Extension / native host crashes | 0 | engineAlive=true, swResponsive=true, appErrorEvents=0 |
| Post-run re-hash of archived files | all match | 19/19 |
| Registry unchanged during run | yes | yes (`nmh\manifests\com.bloodidm.nmh.chrome.json`) |
| Native hello (real Chrome extension -> real repo manifest/host -> elevated engine) | engine.status=ready | ready |

## Matrix rows

| Row | Trait | Result |
|---|---|---|
| 01-direct-1mb | direct file link | PASS |
| 02-direct-10mb-zip | direct file link (ZIP) | PASS |
| 03-cdn-jsdelivr-json | CDN | PASS |
| 04-cdnjs-chunked | CDN + chunked + no Content-Length | PASS |
| 05-unpkg-chunked | CDN + chunked + no Content-Length | PASS |
| 06-github-jq-redirect | redirect chain + Content-Disposition filename | PASS |
| 07-github-cli-redirect | redirect chain + Content-Disposition filename | PASS |
| 08-bingo-disposition | Content-Disposition filename | PASS |
| 09-bingo-cookie | cookie-auth echo | PASS |
| 10-cloudflare-speed | CDN speed-test file (10 MB) | FAIL - engine got HTTP 403 (`server answered 403`) from speed.cloudflare.com; browser side paused/interrupted USER_CANCELED and handoff happened, but engine job ended `error` bytesDone=0 |
| 11-alpine-iso | one big ISO (281 MB) + E_DUPLICATE duplicate add | PASS (duplicate add blocked, PASS) |
| 12-example-tiny | one tiny file (577 B, chunked) | PASS |
| 13-hls-mux | .m3u8 (HLS manifest) | PASS |
| 14-dash-akamai | .mpd (DASH manifest) | PASS |
| 15-media-w3-video | media page + video download (badge=1) | PASS |
| 16-media-w3-audio | media page + audio download (badge=1) | PASS |
| 17-media-hlsjs-demo | media page (HLS) + chunked HTML download (badge=2) | PASS |
| 18-media-mdn-video | media page + video download (badge=1) | PASS |
| 19-media-soundhelix | media page + audio download (badge=17) | PASS |
| 20-dash-envivio | .mpd (DASH manifest) | PASS |

## Row 10 retry (honest result)

Retry command: `node tests/browser_matrix.mjs --only=10-cloudflare-speed`.
- Reference fetch at retry time: HTTP 403 (Cloudflare rate-limited the repeated request from this host).
- Engine job: `complete`, bytesDone 10000000; the miss was the independent reference fetch (403), so the row cannot be scored PASS.
- Conclusion: the extension handoff for row 10 works; `https://speed.cloudflare.com/__down?bytes=10000000` is intermittently refused (HTTP 403) by Cloudflare for both the engine and the Node reference fetch. 19/20 is above the >=16/20 gate. No different-URL substitution was made to keep the matrix definition unchanged.

## Edge sideload check (v0.3.0)

Command: `node tests/browser_matrix_edge.mjs` (script `tests/browser_matrix_edge.mjs`, evidence `tests/fixtures/edge-sideload/evidence.json`).

- Browser: Microsoft Edge `Edg/159.0.4402.78` (headless, de-elevated temp task, isolated profile/LOCALAPPDATA).
- Sideload: `ext/dist/chrome` loaded with CDP `Extensions.loadUnpacked`; returned ID `caggjiglglibaojhnehgfphmopcmapab` (manifest `key` pins the ID), runtime version `0.3.0`.
- Native host: Edge registry key `HKCU\Software\Microsoft\Edge\NativeMessagingHosts\com.bloodidm.nmh` pointed at `nmh\manifests\com.bloodidm.nmh.chrome.json` for the test (the current installer does not register it yet - see `docs/store-listing/edge-native-host-note.md`); `hello` returned `engine.status=ready`.
- Real takeover: `https://cdn.jsdelivr.net/npm/jquery@3.7.1/package.json` -> browser created/paused/interrupted USER_CANCELED; engine job `complete` 3782 bytes; SHA-256 matched independent reference `e0a7941d62e473ba...`.
- Result: **PASS** (ID, native hello, takeover all true). Registry key restored to its previous (absent) state after the run.

## Known operational note

- The engine has a per-data-dir single-instance check; unrelated `BloodIDM.exe` processes using other data dirs do not conflict. A concurrent test that left an engine bound to the same isolated data dir made the earlier Firefox run report `engine unavailable`; the rerun with a free engine passed 5/5 (`logs/firefox-runtime.md`).
