# T1a auto-takeover on click — evidence (v0.4.0)

Owner requirement: extension ON + engine available -> left-click any downloadable link -> browser
download cancelled -> Blood IDM downloads it automatically, no manual steps.

## Root causes found in v0.3.0 extension

1. Takeover used only `downloads.onCreated` -> `pause()`; no `downloads.onDeterminingFilename`
   handler. Fast/small browser downloads could complete before pause, and cold-started service
   workers had no top-level interception path.
2. No content-script click net (direct file links had no second layer).
3. No enabled toggle (default ON), no site exclusion list.
4. No Referer/Cookie capture from the actual request headers (only cookies API + item.referrer).
5. Engine-not-running was a dead end: takeover silently let the browser download, and no
   `engine.start` path existed. NMH v0.3 had no engine auto-start (protocol section 15).
6. `suggest()` followed by async cancel races fast downloads (found during real Chrome test):
   fixed by holding the `suggest` callback until the hand-off decision (only called if cancel fails).

## Implementation (files)

- `ext/src/background.js`: top-level `downloads.onDeterminingFilename` listener (Chrome/Edge),
  top-level `downloads.onCreated` fallback (Firefox), top-level `webRequest.onSendHeaders` capture
  of Referer/Cookie, `webRequest.onBeforeRedirect` map, `ext.takeoverClick` handler, optional
  `engine.start` call (3 s) + ping poll, pending queue flushed on readiness, 20 s keepalive ping,
  reconnect on port disconnect, context menu click also queues when engine unreachable.
- `ext/src/core/takeover.js`: `handleDetermining` (cancel first, build record with captured
  Referer+Cookie, download.add, queue on failure) and `handleCreated` (Firefox pause/resume path).
- `ext/src/content/content.js`: capture-phase click net for anchors with file extension or
  `download` attribute; respects toggle/site exclusions; skips localhost/private hosts.
- `ext/src/core/settings.js`, `capture.js`, `queue.js`, `redirect.js`: pure helpers.
- `ext/src/core/protocol.js`: `ext.takeoverClick` message validation.
- `ext/src/popup.html/.js/.css`: automatic takeover toggle (default ON), excluded-sites textarea,
  "Exclude this site", queued count.
- Stable IDs unchanged: Chrome `caggjiglglibaojhnehgfphmopcmapab` (manifest key), Firefox
  `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}`. Manifest permissions unchanged.

## Unit / integration evidence

Command: `node --test ext/tests` -> 93/93 PASS (includes 31 new tests: settings, capture, queue,
redirect, takeover determining/off/exclusion, click net, background wiring/menus/queue flush).
`node ext/scripts/lint.mjs` -> `lint: clean`.

## Real Chrome evidence (live engine + real NMH)

Harness: `node ext/scripts/t1a-browser-test.mjs` (Chrome 159 headless via CDP
`Extensions.loadUnpacked`, real `build/BloodIDM.exe`, real `blood-nmh.exe`). Result file:
`ext/fixtures/t1-browser-results.json`.

| Row | Net | URL / trait | Engine | File hash vs reference | Result |
|---|---|---|---|---|---|
| 01 | click | proof.ovh.net 1Mb.dat | complete 1048576 | match 30e14955ebf1 | PASS |
| 02 | click | GitHub release gh_2.62.0_windows_amd64.zip (13,139,194 B) | complete | match 7fd29acdf271 | PASS |
| 03 | click | GitHub jq-windows-amd64.exe (redirect chain) | complete 985088 | match 7451fbbf37fe | PASS |
| 04 | click | w3schools mov_bbb.mp4 | complete 788493 | match 3bb938fb7004 | PASS |
| 05 | click | w3schools horse.mp3 | complete 28915 | match 228648cf11ae | PASS |
| 06 | click | W3C dummy.pdf | complete 13264 | match 3df79d34abbc | PASS |
| 07 | browser event | httpbingo Content-Disposition, no extension | complete 118 | match f811856c2259 | PASS |
| 08 | browser event | speed.cloudflare.com query-only URL | complete 1000000 | match ba4b3010e2d9 | PASS |
| 09 | click (download attr) | httpbingo.org/headers with cookie token=t1proof | complete 739 | response echoed Cookie + Referer example.com | PASS |

Also proven in the same run:
- `chrome.downloads.onDeterminingFilename.hasListeners() = true`, `onCreated = false` (Chrome
  path only), `webRequest.onSendHeaders = true`, `onBeforeRedirect = true`,
  `contextMenus.onClicked = true`.
- Toggle OFF: `chrome.downloads.download` completes in browser, 0 engine jobs, browser file SHA-256
  matches reference -> PASS.
- Site exclusion (`proof.ovh.net`): browser completes, 0 engine jobs -> PASS.
- Menu presence via `chrome.contextMenus.update(id,{enabled:true})`: both `blood-download` and
  `blood-all-links` resolve as present-enabled -> PASS.

Resolved rows 07/08: headless Chrome with CDP `Browser.setDownloadBehavior` set before a
download bypasses the extension's `onDeterminingFilename` takeover (browser completes normally,
engine gets no job). The harness now sets that override only after the extension-event rows (for
the toggle-OFF and site-exclusion browser-download checks); rows 07/08 then pass with engine jobs
complete and hash match. Full run summary: 9/9 rows PASS + toggle OFF PASS + site exclusion PASS
+ menus present-enabled.

## Cold-start engine auto-start (real, with NMH engine.start)

Harness: `node ext/scripts/t1a-cold-start-test.mjs`. Uses `build/blood-nmh-v04-start.exe`
(753,664 B, sha256 `43DCEF0D13618B254F156FF1251A2BBB0B2AA4D753CCC36EA4119D80A0A6C30C`) through a
temporary HKCU Chrome/Edge NMH manifest (restored to repo manifest after the run). Engine was NOT
started; isolated LOCALAPPDATA had no api.json before the click.

Result: PASS. Clicked `https://proof.ovh.net/files/1Mb.dat` via content-script net -> descriptor
`api.json` appeared immediately after click (engine auto-started) -> job complete, bytesDone
1048576 -> downloaded file sha256 `30e14955ebf1352266dc2ff8067e68104607e750abb9d3b36582b8af909fcb58`
matches reference. Evidence: `ext/fixtures/t1-cold-start-results.json`.

## Engine auto-start

Extension calls optional NMH method engine.start (params {}), ignores E_UNKNOWN_METHOD, polls ping
up to ~4 s; on failure queues the request and flushes on next ready status. Verified cold-start
with build/blood-nmh-v04-start.exe (see section above).

## Edge (real Microsoft Edge 159.0.4402.78, Chromium path)

Harness: `BROWSER_EXE=<msedge.exe> node ext/scripts/t1a-browser-test.mjs --only=01,07` (same CDP
unpacked load + real engine/NMH). Results: `ext/fixtures/t1-browser-edge-results.json`.
- Row 01 click (proof.ovh 1Mb.dat): PASS, engine complete 1048576, hash match.
- Row 07 browser event (httpbingo Content-Disposition, no extension): PASS, engine complete 118, hash match.
- Toggle OFF: PASS (browser downloads, 0 engine jobs). Site exclusion: PASS.
- Menus `blood-download` / `blood-all-links` present-enabled; listeners
  onDeterminingFilename=true, onCreated=false, onSendHeaders=true, onBeforeRedirect=true,
  contextMenus.onClicked=true.
- Note: the older root `tests/browser_matrix_edge.mjs` reported FAIL because it sets CDP
  `Browser.setDownloadBehavior` before triggering a download; that override makes headless
  Chromium bypass extension `onDeterminingFilename` decisions (same artifact isolated in Chrome).

## Firefox (real Firefox, temp add-on via WebDriver BiDi)

Root harness (unmodified): `node scripts/firefox-runtime.mjs --only=01-ovh-1mb,02-ovh-10mb,03-github-jq-exe`.
Result: G3 PASS, 3/3 rows (1Mb.dat, 10Mb.dat, jq-windows-amd64.exe); each row: browser download
paused/interrupted USER_CANCELED, engine job complete, SHA-256 matches reference, registry unchanged,
engine clean. Firefox path uses top-level `downloads.onCreated` -> pause -> handoff -> cancel/resume.
Menu behaviour in Firefox follows the same always-enabled `contextMenus.create` path (covered by
unit/background mock tests); no real Firefox context-menu click API check was run.
