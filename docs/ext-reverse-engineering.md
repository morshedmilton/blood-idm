# IDM 6.43.18 browser-extension clean-room study

Scope: behaviour/architecture only, observed from the installed copy on the owner's laptop
(`...\Extensions\ngpampappnmepgilojfohadhhmbhlaek\6.43.18_0`). No IDM code, strings, assets, icons,
locale files or trademarks are copied into Blood IDM. Blood's extension is original code.

## Observed architecture (Chrome MV3)

- `manifest.json`: MV3; `background.service_worker`; one content script `content.js` at
  `document_start`, `all_frames`, matches `*://*/*`. Permissions include downloads, downloads.shelf,
  downloads.ui, nativeMessaging, webRequest, declarativeNetRequest, contextMenus, cookies,
  storage, tabs, scripting, webNavigation, management, proxy. Optional notifications/system.display.
- `background.js`: one service worker owns browser events + the native-host connection. Downloads are
  intercepted through BOTH `downloads.onCreated` and (Chromium-only) `downloads.onDeterminingFilename`.
  The determining listener stores the item and the `suggest` callback; it does NOT call `suggest()`
  before deciding. On takeover it cancels the browser download; on fallback it calls the stored
  `suggest` callback and resumes. Menu items are created with `enabled: true`; the manifest declares
  context menus through a table and does not gate them on engine state. Request headers
  (Referer/Cookie) are observed via webRequest read-only listeners. The native channel is
  `runtime.connectNative` with a WebSocket fallback (plugin protocol) and reconnect/backoff.
- `content.js`: watches DOM mutations for video/audio, hooks mousedown/mouseup/mousemove/click in
  capture phase (left-click detection on media/file links), reads player geometry, and speaks a
  private postMessage protocol with injected page scripts. It runs at document_start so early clicks
  are seen.
- `document.js` / `captured.js` / `captured.html`: page-world hooks for media request capture;
  web-accessible resources under `*://*/*`.

## Behavioural lessons applied to Blood IDM (original implementation)

1. Hold the `onDeterminingFilename` `suggest` callback until the hand-off decision. Calling
   `suggest()` first lets fast/small browser downloads finish before an async `cancel()`.
2. Register every listener synchronously at the top level of the MV3 service worker so a cold start
   still receives download/menu/webRequest events.
3. Context-menu items are always `enabled: true`. Engine availability must never disable the item;
   the click handler starts/queues the download instead.
4. A second net (content-script capture click) catches direct file links before navigation.
5. Forward the actual Referer/Cookie the browser sent (webRequest read-only capture + cookies API).
6. Redirects: use the browser-resolved `DownloadItem.finalUrl` or a redirect observed by
   `webRequest.onBeforeRedirect`; the engine follows unobserved redirects.
7. Original Blood design: settings toggle (default ON), excluded-sites list, pending queue with
   flush when ready, optional `engine.start` NMH method, keepalive ping/reconnect.

## Differences (clean-room)

Blood uses only the permissions in `ext/src/manifest.json`, original file layout and code, its own
NMH protocol (`com.bloodidm.nmh`), and no IDM names, logos, strings or config formats.
