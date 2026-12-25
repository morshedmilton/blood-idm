# Browser integration — evidence note (area: browser)

Phase-PA behavioural evidence only: no code, decompiler output, literal strings, identifiers, config/JSON format,
icons or layout are reproduced; message kinds below are semantic labels. Wire opcode numbers, vendor string
literals and schema literals are deliberately omitted so the spec defines its own.

Artifacts examined (identity from PE/CRX parsing; static read-only):
- `IDMMsgHost.exe` — PE32 **x86 (32-bit)**, 39,168 B, sha256 `dba25a49adb8…`, file version 6.38.20.9 (REA `inspect-pe-imports` ev_c71c33b1…, overview ev_6bdf5da1…, strings ev_1fe9f6da…, decompile-all
  ev_d1a7aa57…).
- Host manifests `IDMMsgHost.json` (Chromium) and `IDMMsgHostMoz.json` (Firefox) — read as JSON data.
- `IDMGCExt.crx` 6.43.18 (Chrome MV3) · `IDMEdgeExt.crx` 6.43.18 (Edge MV3) · `IDMGCExt59.crx` 6.40.8.2 (Chrome MV2 legacy) · `IDMOpExt.nex` 6.41.8 (Opera MV2) · `idmmzcc3.xpi` 6.43.1 (Firefox
  WebExtension MV2) · `idmmzcc.xpi` / `idmmzcc2.xpi` (legacy Firefox XUL/XPCOM, no WebExtension).
- `IDMNetMon64.dll` (network-monitor component: named-pipe + local WebSocket server) and `IDMan.exe` (installer-side host registration, COM server); REA ids ev_3005c685…, ev_f4d03c34…, ev_b06add71….

## 0. Method (what was run; checkable)

- Binary analysis: REA CLI (`node …/rea.mjs`) with `GHIDRA_INSTALL_DIR=C:/tools/ghidra_12.2_PUBLIC` and `JAVA_HOME=<JDK 25>` (default config pointed at an older Ghidra; overridden per call only):
  `inspect-pe-imports`, `search --kind strings --mode regex --json`, `decompile-all --output <temp> --json`, `xrefs`, `decompile`, `search-instructions`. Decompiled text kept only in temp, not in this
  repo.
- Extension archives: `python -I extract_crx.py <archive> <temp-dir>` (parses CRX2/CRX3 header offset, ZIP member list, safe extract); `python -I crx_id.py <archives>` + nibble decode (id from CRX3
  `crx_id` field and CRX2 key).
- Registry state: `reg query <key>` for the documented Chrome/Edge/Firefox native-messaging-host keys and for the browser external-extension keys; a recursive PowerShell scan of HKCU/HKLM Software for
  host keys named after the host returned exactly the four host registrations described in §1.1 and none for Opera.
- `IDMan.exe` vendor-string presence checked by a Python byte scan (file offsets reported below); no full REA search.
- **Not run**: never executed `IDMMsgHost.exe`, `IDMan.exe`, a browser or an extension; no runtime pipe/stdio capture. Task constraint: no downloads through IDM, no changes inside the IDM folder.

## 1. Observed behaviors

### 1.1 Native-messaging host contract
- Chromium host manifest has five fields: a dotted host name, a description, type `stdio`, a five-token relative path to the host executable (no `key` field), and a two-entry allowed-origins list of
  full extension origins with trailing slash — `IDMMsgHost.json:1-7` (read as JSON).
- Firefox host manifest has the same name/description/type/path shape, no origins list, and a one-entry allowed-extensions list holding one add-on id — `IDMMsgHostMoz.json:1-7`.
- The two Chromium allowed-origins entries correspond exactly to extension ids derived from the shipped CRX keys: the Chrome, legacy Chrome and Opera packages all derive the same id; the Edge package
  derives the second id. The Firefox allowed-extension id equals the WebExtension's declared browser-application id (`idmmzcc3.xpi!manifest.json` + `crx_id.py` output).
- Host registration exists in the documented Chromium registry locations (current-user and machine, including the 32-bit view → Chromium manifest), current-user Edge (→ Chromium manifest) and
  current-user Firefox (→ Firefox manifest); no Opera key was found (see §0).
- Browser external-extension registration keys (Chrome machine 32-bit view + current-user, Edge current-user) point at the bundled Chrome/Edge `.crx` files with version 6.43.18 (see §0). `IDMan.exe`
  embeds both host registry locations, both manifest filenames and the CRX/DLL deployment names next to its integrator strings (byte scan, offsets 0x30a3b8–0x30a64c).

### 1.2 Extension packages (capabilities requested, not literal arrays)
- Chrome and Edge MV3: service-worker background, toolbar action without popup, content script at `document_start` in all frames; capabilities: scripting, tabs, cookies, context menus, web navigation,
  request observation (non-blocking), declarative session rules, downloads (+shelf/UI), extension management, storage, proxy, native messaging; all-site host permission; four package scripts/page
  web-accessible (incl. the page-world helper); Chrome build requires 109+ — `IDMGCExt.crx!manifest.json` and `IDMEdgeExt.crx!manifest.json` (Edge differs only in store update URL and absence of the
  109 minimum) (locators per §0 extraction; member order per ZIP listing).
- Chrome-59 and Opera MV2: persistent background page, toolbar button, blocking request observation and all-site host permission, content script on http/https/ftp/file, one web-accessible landing
  page, one inline-script hash in CSP — `IDMGCExt59.crx!manifest.json`, `IDMOpExt.nex!manifest.json`.
- Firefox WebExtension (MV2, min 79): content script on http/https/ftp/file; blocking request observation, native messaging, cookies, context menus, navigation, tabs, management, storage, privacy,
  idle; no downloads, proxy or declarative rules — `idmmzcc3.xpi!manifest.json`.
- Legacy Firefox XPIs (`idmmzcc.xpi`, `idmmzcc2.xpi`): XUL overlays + binary XPCOM components and helper scripts; no native messaging — each archive's `install.rdf`, `chrome.manifest` and member
  list (`install.rdf` targets old Firefox ranges; `chrome.manifest` registers overlays, XPCOM components and contract ids; members include `components*/` DLLs and helper scripts; no WebExtension
  manifest).

### 1.3 Connection and transport (extension side)
- Connection attempts cycle on disconnect: two loopback WebSocket endpoints on TCP port 1001 (IPv4 loopback plus a 0.x loopback alias), then `runtime.connectNative` with the manifest host name; the
  WebSocket handshake carries a fixed sub-protocol identifier (the one the monitor's upgrade validates) plus client-id and random-nonce query values; retry delay grows 5 s × cycle counter and stops
  after ~120 cycles; a successful handshake resets the counter — `background.js` bytes ≈4796, 15435, 16611.
- First record after connect is a hello: protocol/OS constants, a fixed date-like constant, client id (also kept in a vendor-named cookie and local storage), manifest version; named fields carry
  browser UA/version, brand/version, JSON install/consent info and UI language — `background.js` ≈15856.
- Idle keepalive record every 15 s — `background.js` ≈16864.
- Record grammar (same in all WebExtension builds incl. Firefox): four `#`-separated header fields (sequence, kind, arg1, arg2); positional values as `:`-prefixed tokens; named values as `,`-prefixed
  id=value items — numeric, length-prefixed text, or binary blobs (length + delimiter + encoded bytes); `;` terminates. Parser handles records split across chunks — `background.js` ≈6444, ≈7716.
- Native port posts the record as a JS string (browser serialises it as a JSON string literal); the WebSocket path sends the same bytes as a Blob (`background.js` ≈16900). Kind ids are internal and
  not listed here (§1.4/§2 give the semantics).
- Proxy mirroring: browser proxy mode maps to a text proxy descriptor (direct/auto-detect/system/PAC/fixed servers; PAC source or URL; bypass list; SOCKS5 with DNS flag) carried in handshake/replies —
  `background.js` ≈13500–14600.

### 1.4 What the extension observes and intercepts (`background.js`, `content.js`, `document.js`)
- Listeners are registered only while IDM is connected: download-created and filename-determination; request observation for all `*://*/*` types incl. object/image/xhr/media/other/main/sub-frame with
  request-body capture, same for ftp main/sub frames, request-headers (incl. extra headers where supported), response-headers, response-started, error, completed (non-Firefox), before-redirect
  (Firefox); browser download shelf/UI disabled while active — `background.js` ≈12100–12450.
- Request classifier: URL scheme classes (http/https/ftp/ftps plus two vendor pseudo-schemes, one for registration capture and one marking cookie-bearing targets); fragment stripped from request URLs;
  POST bodies (raw bytes/form) kept; response decision uses status 200/206/304, Content-Type, Content-Disposition attachment/filename, a content-type→extension table and per-site rules; outcomes:
  allow, cancel+hand-off, header rewrite/suppress, capture-redirect — `background.js` ≈50708, 39396, 38134, 38433, 41580, ≈5200.
- Header hook: headers carrying a fixed vendor marker prefix override the matching plain header (the plain one is removed and the marker prefix is stripped before the request leaves the browser); an
  Origin equal to the extension origin is treated the same way — `background.js` ≈45600.
- Browser-download hand-off: creation pauses the browser download and remembers it; filename determination builds a takeover record (download id, timestamps, filename, total bytes, MIME, flags,
  referrer, cookies, UA, proxy descriptor; non-HTTP URLs omit cookies) and sends it to IDM; IDM's reply cancels the browser download or the extension resumes it — `background.js` ≈21280–22900.
- MV3 builds cannot block request observation; they install declarativeNetRequest session rules redirecting main-frame navigations matching a regex list from IDM to the package's internal capture page
  (flag in query, matched URL in fragment) and replace those rules whenever IDM's config changes — `background.js` ≈12900.
- MV2 builds (Chrome 59, Opera, Firefox) use blocking returns: cancel the request, cancel via a script-URL redirect, or redirect to the same internal capture page — `IDMGCExt59.crx!background.js`
  ≈41354, 43256.
- Context menus (from IDM's config, localized titles not reproduced): five entries — link/image/video; page/frame/editable; selection; page/frame/editable (all on page); and one valid only on the
  browser downloads page — `background.js` ≈55247, handlers ≈19500–20400.
- Link/image/video or downloads-page item action sends a download-request record: positional URL scheme class; named fields URL (for http(s) optionally re-encoded into the cookie-bearing pseudo-scheme
  form), page/referrer URL, frame URL, invocation mode, suggested name, extra, cookie list (`name=value; …`), User-Agent, proxy descriptor — `background.js` ≈18651, 50543, 50964.
- "Download all / selected": background asks the content script to enumerate `a`, `area`, `img` in the document and same-origin/about:blank iframes, dedupe by URL, filter by regex, optionally restrict
  to nodes inside the selection and return each match as a tuple (URL, kind link/image, download attribute, text/alt); background then sends **one batch-header record with the item count followed by one download-request
  record per item** — `content.js` ≈16721, `background.js` ≈20663, 23189, 18000.
- Page media tracking: content script uses mutation/intersection/resize observers for `<video>`, `<audio>` and source candidates in all frames and reports element id, tag, current src/data, rect,
  visibility and page URL/title; background converts to screen coordinates using device pixel ratio, window bounds/borders/zoom (window, tab and navigation events) and reports element-rect and
  window-bounds kinds — `content.js` ≈9438–20000, `background.js` ≈14100–15400, 26200–27200.
- No page DOM panel is built by `content.js` or the injected page-world helper; the helper only patches network APIs (XHR and fetch/Headers/Response methods, to observe media request URLs) and talks
  to the content script via window postMessage with numeric tokens — `content.js` ≈7852, ≈4478; `document.js`. (Panel ownership is INFERENCE, §2.)
- Site profiles: IDM sends per-site integration rules (URL regex + per-feature flags/regexes; content script selects one of five modes, one well-known video site is profile 1) and whether the
  page-world hook is injected — `background.js` ≈30850, `content.js` ≈4898.
- Toolbar: per-tab enable/disable, title, icon and badge reflect IDM flags; clicking focuses IDM's window if open, otherwise toggles capture for the active tab; window/tab/navigation events are
  forwarded — `background.js` ≈10982–11900, ≈10050–10450.
- IDM→extension request kinds (dispatcher ≈30300–32700): handshake/config (protocol version, feature bit masks), site-rule table, link-grabber query for a tab, media-info query for an element,
  ping/status, browser notification, start/stop page panel per frame, echo/ack; unknown kinds get a generic status reply.
- Extension→IDM kinds (outbound call sites in `background.js` at bytes ≈16864, 18960, 20928, 22887, 23168, 26891, 32559, 35797, 37596, 37700, 37855, 38027; send helper at ≈16900):
  handshake, keepalive, download request, browser-download takeover, batch header, media found/update/geometry, page/frame navigation info, window-bounds update, page/tab lifecycle, generic ack.

### 1.5 Host process and host ↔ app IPC
- Host startup (decompiled main, `0x402830.c` lines 144–154, 233–296): allocates two length-framed buffers (1 MiB browser→app, 64 KiB app→browser), connects as client to a per-session named pipe
  (fixed self-descriptive pipe prefix + decimal logon-session id; read/write, open-existing, overlapped), starts two stdio threads and runs an overlapped loop over stdin, stdout and the pipe. The
  prefix is the one `IDMNetMon64.dll` builds from the session.
- stdio framing: 4-byte little-endian length + payload. A payload that is a JSON string literal (quote at both ends) is un-escaped in place (unicode/hex/octal/short escapes, UTF-8 re-encode) and
  forwarded to the pipe as 4-byte length + raw text; the reverse direction escapes control characters, quotes and backslashes from a 256-byte class table, wraps the text in quotes and writes 4-byte
  length + JSON string — `0x402550.c`, `0x402420.c`, `0x402780.c`; instructions 0x403032 (length+4), 0x4030fb–0x403132 (unwrap, write offset 1), 0x402ef0–0x402f8f (wrap); table RVA 0x4420.
- Frames declaring a payload shorter than 3 bytes are discarded (0x4030d7).
- First app-bound record is host-synthesised: a dedicated "process announce" kind carrying a fixed tag and the browser process id as two positional values, 4-byte length + text — `0x403530.c`.
- Browser PID: named-pipe server/client process-id queries on the stdio handle (if the client end is the host itself, the server pid = browser); old-Windows fallback reads the image name and, when
  launched through a shell wrapper, the parent pid via process-basic-info query plus a creation-time sanity check — `0x403530.c`, `0x402300.c`.
- Auto-start of IDM: if a fixed-name session-wide kernel object (running-IDM indicator) is absent, the host reads IDM's installer-owned status value from its settings key; two of its values mean
  "needs start" and make the host create a COM automation object whose local server is `IDMan.exe` (class found in the 32-bit machine registry view) and call it with a single internal "start network
  monitor" command URI, then abort — `0x402830.c` 207–227, `0x403750.c`, strings ev_1fe9f6da….
- Fatal conditions (stdio/pipe unavailable, event/semaphore/thread creation, overlapped I/O, read, write, session-id lookup) abort the host after a short diagnostic; no GUI imports — strings
  ev_1fe9f6da… @0x404800–0x404910; PE imports.
- App side of the pipe is `IDMNetMon64.dll` (server): builds the pipe name with the session id and starts Winsock (`FUN_180016e90`, ev_f4d03c34…; imports CreateNamedPipeW, ConnectNamedPipe, WS2_32),
  formats the same record grammar (format string @0x1800827b0, ev_3005c685…) and implements the local HTTP/WebSocket upgrade echoing the extension's sub-protocol identifier with a length-prefixed
  (optionally quote-wrapped) frame writer `FUN_18003ac30` (ev_b06add71…).
- `IDMan.exe` carries the same record format string next to the pipe prefix and the host registry paths (byte scan 0x39a884…, 0x30a3b8…), i.e. the app core consumes the same pipe grammar.

## 2. Inferred behaviors

- INFERENCE: the floating page "download this video" panel is an IDM-owned window, not page content — neither `content.js` nor the page-world helper builds UI; they only measure element
  rects/visibility and stream window bounds + pixel ratio to IDM.
- INFERENCE: the legacy loopback WebSocket endpoint is tried before native messaging; native messaging is the third fallback — connection cycle order + `IDMNetMon64.dll` implementing exactly that
  WebSocket upgrade.
- INFERENCE: Opera uses the Chromium native-host registry location (no Opera key exists here) and shares the Chrome extension id — registry query + CRX `crx_id`.
- INFERENCE: the cookie-bearing pseudo-scheme tells IDM "attach the cookie field to this http(s) URL" — the extension adds it only when cookies are attached.
- INFERENCE: the two "needs start" status codes mean "not installed/not running"; other values suppress the COM launch — only those two values take the launch branch.
- INFERENCE: the 32-bit host binary exists so Chromium's 32-bit-first registry lookup finds the same host for 32- and 64-bit browsers — PE32 x86 image + installer registers WoW and native registry
  views.
- INFERENCE: per-site rule messages drive site-specific media extraction from the page-world hook; unflagged sites use the generic capture path — profile table + selective helper injection.
- INFERENCE: the optional quote-wrapping of the app-side pipe payload suggests the app can talk to both a quoting client (the host) and a non-quoting one (WebSocket path); confirmed only at
  format-string level.

## 3. Public standard mapping

- Chromium native messaging: manifest fields name/description/path (Windows relative allowed)/type `stdio`/`allowed_origins`; native-host registry lookup (32-bit view first); stdio = 32-bit
  native-order length + UTF-8 JSON; 1 MB host→browser; one long-lived process per `connectNative` — Chrome docs "Native messaging", sections *Native messaging host*, *Native messaging host location*,
  *Native messaging protocol*, *Common errors*. Applies to §1.1, §1.3, §1.5.
- Firefox native messaging: allowed_extensions, Mozilla registry key, unsigned 32-bit native-order length + UTF-8 JSON — MDN "Native messaging", *App manifest*, *Registry*, *App side*. Applies to
  §1.1.
- WebExtensions APIs: runtime.connectNative/onMessage/onConnect, webRequest.* + blocking returns (MV2/Firefox only), declarativeNetRequest session rules (MV3),
  downloads.onCreated/onDeterminingFilename/pause/resume/cancel/search/erase, contextMenus.*, webNavigation.*, cookies.getAll/set, proxy.settings, scripting.executeScript (MV3) vs tabs.executeScript,
  action/browserAction, storage.local — MDN "WebExtensions API" and Chrome "Extensions API reference". Applies to §1.2–§1.4.
- CRX3 packaging & extension-id derivation; external-extension registry keys (`path`, `version`) — Chromium CRX3 / alternative-extension-installation docs. Applies to §1.1.
- HTTP: RFC 9110 §8.3 Content-Type, §8.6 Content-Length, §10.1.3 Referer, §10.1.5 User-Agent, §14.2 Range, §15.3.7 206, §15.3.8 304; RFC 6266 §4.1/§4.3 Content-Disposition filename; RFC 6265
  §4.2.1/§5.4 Cookie; RFC 3986 §3.5 fragment. Applies to §1.4 classifier and payloads.
- WebSocket fallback channel: RFC 6455 (101 Switching Protocols, sub-protocol negotiation). Applies to §1.3/§1.5.
- Windows named pipes (CreateNamedPipe/ConnectNamedPipe, overlapped I/O) — MSDN named-pipe docs (no RFC). Applies to §1.5.

## 4. Open questions

- Real semantics of the host "process announce" record kind/tag and of hello constants; full kind/flag table lives in `IDMan.exe` (not analysed).
- In the app→browser wrap the host escapes starting one byte after the frame payload start; whether the app writes a 1-byte prefix on the pipe path could not be settled statically — needs runtime pipe
  capture (not run, §0).
- What `IDMan.exe` does per inbound kind (takeover accept/reject reply shapes, batch dialog, link-grabber dialog) — outside this area's static scope.
- Status-value enum beyond the two "needs start" codes (installer code not analysed); Opera native-host lookup unverified on a machine with Opera installed.
- Whether legacy Firefox XUL add-ons (`idmmzcc*.xpi` via their XPCOM DLLs) use the same pipe/record format — DLLs not decompiled here.
- End-to-end behaviour of the internal capture-page registration flow (only its two messages and hash stripping observed).
