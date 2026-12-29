# T1b right-click "Download with Blood IDM" grayed out — root cause + fix

## Symptom

Right-click a link -> "Download with Blood IDM" visible but grayed out -> clicking does nothing.

## Root causes (proven)

1. **Code disabled every menu on any non-ready NMH status.** `ext/src/background.js` v0.3 had
   `syncMenus(status)` calling `contextMenus.update(id, { enabled: status === 'ready' })`.
   Initial `client.status` is `'unknown'` (disabled), and after the popup closed the client
   idle-closed the native port after 1.5 s -> status `'unavailable'` -> menus disabled again.
   Only `onInstalled/onStartup` called `syncMenus`; a cold-started service worker stayed disabled.
2. **Stale NMH registration path on this laptop.** HKCU Chrome/Edge keys pointed at
   `D:\Softwares\Blood IDM\nmh\manifests\com.bloodidm.nmh.chrome.json` whose host path
   `D:\Softwares\Blood IDM\blood-nmh.exe` did not exist (repo is on E:). connectNative therefore
   failed, status never became `ready`, and menus stayed disabled. allowed_origins in the repo
   manifest is `chrome-extension://caggjiglglibaojhnehgfphmopcmapab/` which matches the pinned
   manifest key (Chrome ID verified by CDP: returned `caggjiglglibaojhnehgfphmopcmapab`).
   Firefox manifest allowed_extensions matches the gecko id. Local HKCU keys were repointed to the
   E: repo manifests for testing (not committed).
3. **Menu contexts missed page context** for the single item; selection/page behaviours incomplete.

## Fix

- Removed `syncMenus` and all `enabled` updates; menus are created with `enabled: true` and never
  disabled. `MENU_SINGLE` contexts: link, image, video, audio, selection, page; `MENU_ALL` on page.
- Click handler works regardless of engine state: ensureEngineReady (hello + optional engine.start +
  ping poll) -> download.add; on unreachable engine the record is put in the pending queue
  (`pendingDownloads` in storage.local), badge shows queue count, popup shows "Queued: N"; queue
  flushes automatically when NMH/engine become ready.
- Keepalive: native port kept warm from browser start (onInstalled/onStartup + first event), 20 s
  ping interval, reconnect/backoff on disconnect, top-level listeners re-registered on cold start.
- Page context falls back to `info.pageUrl`; selection already extracts URLs; link/image/video/audio
  unchanged.
- Popup shows engine status + queued count; NMH allowed_origins/current extension ID verified.

## Evidence

- `node --test ext/tests`: 93/93 pass, including background integration tests asserting menu items
  are created `enabled: true` for all six contexts, no `contextMenus.update` disabled call occurs
  while engine is unavailable, menu click queues when engine is down and downloads when ready
  (page fallback included).
- Real Chrome run (`ext/scripts/t1a-browser-test.mjs`): `chrome.contextMenus.update('blood-download',
  {enabled:true})` and `update('blood-all-links',{enabled:true})` both resolve -> menus present and
  enabled; `contextMenus.onClicked.hasListeners() = true`. Headless Chrome cannot render the native
  context menu for a screenshot; logic is covered by unit + API evidence.
- Extension ID returned by Chrome: `caggjiglglibaojhnehgfphmopcmapab` (matches allowed_origins).
