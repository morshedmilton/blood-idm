# Extension video overlay, format menu and any-site fetch (T1c, v0.4.0)

Status: implemented on branch `v04-ext-overlay`, rebased on `main` (ext-takeover 70a4370 + canonical logo 9b50b8e).

## Clean-room behaviour study (architecture only)

The installed IDM Integration Module at `%LOCALAPPDATA%\Google\Chrome\User Data\Default\Extensions\ngpampappnmepgilojfohadhhmbhlaek\6.43.18_0`
was inspected at manifest/file-role level only:

- manifest: MV3, `content.js` at `document_start` in all frames, `background.js` service worker, broad host permissions;
- page-world helper scripts are exposed as web-accessible resources and a captured-download page is used for relay UI;
- content script detects media/direct links, background relays to a native messaging host, webRequest observes media traffic.

No vendor code, strings, icons, layout or config format was copied. Our implementation is original and derived from
public web APIs (DOM, postMessage, Chrome/Firefox extension APIs) and the project's own nmh protocol.

## Design

| File | Role |
|---|---|
| `ext/src/content/page-bridge.js` | MAIN-world, document_start, classic script. Reads YouTube's page-owned `playerData` / `getPlayerResponse()` / `ytInitialPlayerResponse` (the current video after SPA navigation) and returns a compact, data-only snapshot over `window.postMessage`. It never fetches, executes page data as code, or accepts commands. |
| `ext/src/content/overlay.js` | Isolated content script, document_idle, all frames. Creates one shadow-DOM host per visible HTML5 `<video>` (>=120x70) with a Blood IDM blood-drop icon; repositions on scroll/resize/fullscreen; click opens a menu. Generic pages list this video's sources plus webRequest-sniffed media (video/audio/HLS/DASH). YouTube pages ask the bridge and background for formats. |
| `ext/src/core/youtube-format.js` | Pure listing builder: progressive (`formats`) => "video + audio"; adaptive video => "video only (no audio)", capped at 1080p; adaptive audio => real container/codec labels (M4A/AAC, WebM/Opus, MP3 only if mimeType really is audio/mpeg). Dedupe by itag+kind keeping the higher bitrate. Safe filenames. |
| `ext/src/core/protocol.js` | Validates new content messages: `ext.overlayDownload`, `ext.overlayFormats` (bounded compact payload), `ext.getPageMedia`. |
| `ext/src/background.js` | `ext.overlayDownload` builds a normal nmh DownloadRequest (referer = tab URL, cookies for target host, UA, sanitized filename) and calls `download.add`; `ext.overlayFormats` returns the pure listing; `ext.getPageMedia` returns the tab's sniffed media. SABR googlevideo URLs are never added as media candidates. |
| `ext/src/manifest.json` | Adds the two content script entries. Permissions unchanged (`downloads, cookies, contextMenus, storage, nativeMessaging, tabs, webRequest`), IDs unchanged, CSP unchanged. |

Security notes: the MAIN-world bridge is deliberately narrow (one approved script, approved by `validateManifest`);
it only returns public stream URLs that the page already holds. Every URL still goes through `handoffAllowed` and the
nmh DownloadRequest validation, so a hostile page cannot make the extension download loopback/private or non-HTTP targets.
The overlay never uses `innerHTML` with page data (only textContent); its static markup is constant.

## Format policy and 4K limitation

- 4K/1440p DASH video+audio needs two downloads and a muxer. The Blood engine v1.0 has a single URL per job, one destination,
  and no merge/mux API; NMH exposes only `download.add/batch`, `job.*`, `media.found`, `settings.*`. The extension cannot
  read or rewrite downloaded files or run a muxer. Therefore video-only streams above 1080p are **not offered** (never a broken
  4K button); the menu notes the omitted resolutions and that merging is unavailable.
- Progressive formats (video+audio in one file) are offered up to their real available height.
- Silent adaptive video up to 1080p is offered in a separate "Video only (silent)" group, clearly labelled.
- Audio-only streams are labelled by the real mimeType codec: e.g. "Audio only — M4A (AAC) · 131 kbps", "Audio only — WebM (Opus) · 144 kbps".
  No fake MP3 labels; an MP3 label appears only for a real audio/mpeg stream. No transcode is performed.
- When YouTube exposes direct URLs (observed earlier at 03:58 UTC on 2026-12-29), these rules apply unchanged.
- When YouTube serves SABR-only (current live behaviour on this network), the menu shows an honest notice and no download
  buttons; see `logs/t1c-overlay.md` for the three extraction attempts and exact responses.

## Any-site fetch

- Direct media in the page: `<video>`/`<audio>` currentSrc/src/source entries are listed in the overlay menu.
- Media sniffing: existing background `webRequest.onHeadersReceived` classifies video/audio/HLS/DASH responses into the
  per-tab media store; the overlay lists them (HLS/DASH are labelled "saved as-is", not converted) and the popup keeps its list.
- Right-click "Download with Blood IDM" / auto-takeover on click remain from T1a/T1b (merged in `background.js`, `protocol.js`;
  both message sets are kept: `ext.takeoverClick` and the three overlay messages).
- SABR googlevideo URLs (`/videoplayback?...&sabr=...`) are filtered out of the media store so a broken SABR entry never appears.

## Tests

- Unit/contract: `node --test ext/tests` — 100/100 pass (main 93 + overlay tests: listing groups/labels/dedupe/1080p cap,
  SABR-only notice, malformed payloads, private URL rejection, protocol schemas, background overlay download hand-off with
  referer/cookies/UA/filename, media sniff list).
- Build/lint: `node ext/scripts/build.mjs`, `node ext/scripts/lint.mjs` — lint clean; Chrome and Firefox builds differ only
  in manifest.json; canonical logo icons from main are kept.
- Real browser E2E: `node tests/overlay-e2e.mjs --browser=chrome` — PASS (see `logs/t1c-overlay.md`).
  `node tests/overlay-e2e.mjs --browser=edge --only=youtube,generic` — PASS. The deterministic YouTube fixture test
  uses CDP request interception on `youtube.com/watch?v=t1c-fixture` (not shipped code) so the page bridge, background
  listing, overlay click, engine job and ffprobe are exercised with real media URLs.
- Firefox: same source and manifest shape (background.scripts, gecko id unchanged); build and unit/lint pass. A Firefox
  runtime pass of the overlay was not completed in this time-box; use the existing `.tools/firefox/core/firefox.exe`
  harness to repeat the same checks.
