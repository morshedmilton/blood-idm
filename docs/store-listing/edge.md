# Microsoft Edge Add-ons listing — Blood IDM

Listing text for the Microsoft Edge Add-ons developer dashboard (Partner Center). Under the $0 plan
this submission is **mandatory** and free. Use the same Chromium package as Chrome:
`ext/src` → `node ext\scripts\build.mjs` → `ext\dist\chrome` (zip the contents, with `manifest.json`
at the zip root). There is no separate Edge build directory.

Submission steps and other manual actions live in [`owner-actions.md`](owner-actions.md). Verify
field labels, limits and declarations in the current dashboard — they can change.

## Listing fields

| Field | Value |
|---|---|
| Name | Blood IDM |
| Short description | Hands browser downloads and page media to the Blood IDM download manager on your PC. |
| Category | Productivity |
| Language | English |
| Version | 0.3.0 (`ext/dist/chrome/manifest.json`; package `dist/BloodIDM-Extension-Edge-v0.3.0.zip`, 194,510 B, sha256 `b5fcbe997c9249975d1b035250e2544c622d84049184260b18b0da6cc37c79f5`) |
| Homepage URL | https://github.com/morshedmilton/blood-idm |
| Support URL | https://github.com/morshedmilton/blood-idm/issues |
| Privacy policy URL | https://github.com/morshedmilton/blood-idm/blob/main/docs/store-listing/privacy-policy.md |

### Detailed description

```text
Blood IDM is the browser companion for Blood IDM, a free, open-source download manager for Windows.
It hands the files you download in Microsoft Edge — and videos or audio found on the pages you
open — over to the Blood IDM desktop engine, which downloads them with multiple parallel
connections and can resume after a pause or a crash.

What it does:
• Takeover: when a download starts in Edge, the extension pauses the browser download and sends
  it to Blood IDM through a native messaging host. If Blood IDM is not running, the browser's own
  download continues as usual.
• Page media: the popup lists videos, audio, HLS (.m3u8) and DASH (.mpd) sources found on the
  current page. Click Download to send one to the engine.
• Context menu: "Download with Blood IDM" for a link, an image, a video, audio or a selection, and
  "Download all links…" for a pre-checked list of the page's links (first 200).
• Privacy: everything stays on your computer. The extension never contacts a remote server and
  does not contain any analytics or tracking.

Requirements:
• Windows 10 or Windows 11, 64-bit
• Blood IDM engine running on the same computer (https://github.com/morshedmilton/blood-idm)
• The Blood IDM native messaging host (com.bloodidm.nmh) installed alongside the engine
  (Edge host registration is not yet in the current installer; see docs/store-listing/edge-native-host-note.md)

Blood IDM is free software under the Apache License 2.0. It is not affiliated with, endorsed by,
or derived from Internet Download Manager.
```

### Single purpose statement

```text
Send downloads and page media from Microsoft Edge to the Blood IDM download manager running on
the same computer, through its native messaging host.
```

### Permission justifications

| Permission | Justification (paste into the permission justification field) |
|---|---|
| `downloads` | Takes over browser downloads: the extension pauses the browser's download, adds it to the Blood IDM engine, then cancels or resumes the browser download depending on the engine's reply. |
| `cookies` | Passes the cookies that belong to the download URL's own host to the local Blood IDM engine, so downloads that need a signed-in session work. Cookies for other hosts are discarded, and cookies are sent only to the local engine, never to a remote server. |
| `contextMenus` | Adds the "Download with Blood IDM" and "Download all links…" context-menu items. |
| `storage` | Keeps short-lived session state (`storage.session`, falling back to `storage.local`): the last duplicate-job notice and the pending "Download all links…" list. No browsing data is kept long-term. |
| `nativeMessaging` | The only channel to the Blood IDM native messaging host (`com.bloodidm.nmh`), which relays requests to the local Blood IDM engine. |
| `tabs` | Reads the active tab to show the media list for that tab and to set a per-tab badge count, and messages the tab's content script to collect page links for "Download all links…". |
| `webRequest` | Observation only (non-blocking): reads response headers to detect media resources (`video/*`, `audio/*`, `.m3u8`, `.mpd`) for the popup list. The extension does not block, redirect or modify requests. |
| Host permission `<all_urls>` | The content script runs on http/https pages to find `<video>`, `<audio>` and `<source>` elements and the page's links; response-header observation must cover the pages the user visits. The extension sends page data only to the local Blood IDM engine over native messaging — never to any remote server. |

### Data usage disclosures

- Does the extension collect or transmit user data? **No** — no data goes to the developer or to any
  third party. Download URLs, filenames, host-only cookies and media candidates are sent only to the
  Blood IDM application on the user's computer via native messaging.
- Remote code: **No** — all scripts are bundled in the package; no `eval`, no remote script loading
  (`content_security_policy.extension_pages` is `script-src 'self'; object-src 'self'`).
- The extension does not use or transfer data for purposes unrelated to its single purpose.

### Assets inventory

| Asset | Status |
|---|---|
| Package icons | Present — `icons` block in the built manifest ships 16/32/48/128/256 px (`ext/dist/chrome/icons/`) |
| Store logo 128×128 (if the dashboard asks for a separate one) | Use `ext/dist/chrome/icons/icon-128.png`; confirm the current dashboard requirement |
| Screenshots | Present — `docs/screenshots/ext-popup.png` (840x1040) and `docs/screenshots/ext-confirm.png` (1120x1040), real captures of the built extension UI |
| Promo tiles | Check whether the dashboard asks for them; none produced |

### Reviewer notes

- The extension needs the Windows application "Blood IDM" plus the native messaging host
  `com.bloodidm.nmh` to do anything; without them it stays idle and leaves browser downloads alone.
- The package is plain ES-module JavaScript, not minified and not transpiled; no build step is
  needed to read it.
- Same Chromium MV3 package as the Chrome build (`ext/dist/chrome`), with no Edge-specific
  manifest differences.
- Host registration: installer change is specified in `docs/store-listing/edge-native-host-note.md` (add HKCU Edge NativeMessagingHosts key pointing at `com.bloodidm.nmh.chrome.json`). Edge sideload test PASS: Edge 159 loaded `ext/dist/chrome` with pinned ID `caggjiglglibaojhnehgfphmopcmapab`, native hello ready, real takeover 3,782 bytes SHA-256 match (`logs/browser-matrix.md`, `tests/fixtures/edge-sideload/evidence.json`).

## Before submitting

See [`owner-actions.md`](owner-actions.md). Submission is manual and has not been done.
