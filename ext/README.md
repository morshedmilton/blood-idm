# ext

Shared WebExtension source (vanilla JS, no build tooling or npm dependencies) for Chrome MV3 and
Firefox MV3. One `src/` tree builds both targets; the only difference between the two builds is
`manifest.json` (Chrome `background.service_worker` vs Firefox `background.scripts` + the gecko id).

## Commands (run with Node, from `ext/` or the repo root)

```
node --test ext/tests          # unit tests for the pure modules, build and lint
node ext/scripts/build.mjs     # builds ext/dist/chrome and ext/dist/firefox
node ext/scripts/lint.mjs      # static security/build checks over src (+ dist when built)
```

`package.json` maps the same three commands to `test`, `lint` and `build` (e.g. `npm --prefix ext test`).

## Layout

```
src/
  manifest.json        shared MV3 manifest (base); build.mjs adds the per-browser keys
  platform.js          browser/chrome shim (both builds use the same file)
  background.js        service worker: takeover, context menus, batch, media, popup port
  content/content.js   classic content script (DOM media observer, context target, link list)
  nmh-client.js        native messaging client: lazy port, hello first, reconnect backoff, ping, idle close
  popup.html/.css/.js  toolbar popup: engine status, media list, Download / Copy URL
  confirm.html/.css/.js "Download all links…" confirm list (pre-checked, first 200 of N, per-item results)
  core/                pure modules with no browser APIs (covered by tests):
    url-guard.js       FR-45 address guard (http/https only; localhost/loopback/private/reserved)
    cookies.js         host-only cookie filter
    handoff.js         DownloadRequest builder + filename/header sanitising
    media-kind.js      video/audio/hls/dash classification
    media-store.js     per-tab deduplicated candidate store
    media.js           media.found params + popup Download record
    batch.js           link dedupe + 200-item cap + selection URL extraction
    menu.js            context-menu target resolution
    protocol.js        nmh-protocol envelope / DownloadRequest / internal message validation
    takeover.js        FR-41 pause -> download.add -> cancel / E_DUPLICATE / resume state machine
```

## Behaviour notes

- **Takeover (FR-41):** `downloads.onCreated` checks the URL guard, asks the engine for readiness first
  (no interference when the engine is unavailable), pauses, collects `cookies.getAll({url})` for the
  download URL host, sends `download.add` with a 3 s timeout, cancels on `jobId`, cancels and shows the
  existing id on `E_DUPLICATE`, and resumes the browser download on any other error or timeout.
- **Media (FR-43):** content script reports `<video>`/`<audio>`/`<source>` sources; background also
  watches webRequest response headers for `.m3u8`/`.mpd` and `video/*`/`audio/*`. Candidates are
  deduplicated per tab, reset on navigation, shown in the badge/popup and reported with `media.found`.
- **Native messaging (FR-44):** the port is opened lazily by a feature demand (`acquire`/`release`),
  sends `hello` first (client name `blood-ext-chrome` / `blood-ext-firefox`), reconnects with backoff
  while a demand is active, pings every 20 s while the popup is open, and closes after 1.5 s idle.
- **Security (FR-45):** no token/port/descriptor knowledge in the extension; content scripts never
  reach `connectNative` and only send the fixed `ext.mediaCandidates` schema; extension pages can only
  send `ext.batchSend`; blocking/header-rewriting webRequest listeners and MAIN-world scripts are absent
  and rejected by the lint.
- **Not in this build:** the declarativeNetRequest capture-page redirect for top-level manifest
  navigations (webRequest observation still records those URLs), icons/store assets, and Firefox
  blocking `webRequest` (observation is non-blocking in both builds).
