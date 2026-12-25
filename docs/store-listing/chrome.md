# Chrome Web Store listing — Blood IDM

Listing text for the Chrome Web Store (CWS) dashboard. Source: `ext/src` → build → `ext/dist/chrome`
(zip the contents of `ext/dist/chrome`, with `manifest.json` at the zip root).

## Store listing fields

| Field | Value |
|---|---|
| Name (max 45) | Blood IDM |
| Short description (max 132) | Hands browser downloads and page media to the Blood IDM download manager on your PC. |
| Category | Productivity |
| Language | English |
| Version | 1.0.0 (`ext/dist/chrome/manifest.json`) |
| Homepage URL | https://github.com/morshedmilton/blood-idm |
| Support URL | https://github.com/morshedmilton/blood-idm/issues |
| Privacy policy URL | **Not written yet** — see "Manual steps" below |

### Detailed description

```text
Blood IDM is the browser companion for Blood IDM, a free, open-source download manager for Windows.
It hands the files you download in Chrome — and videos or audio found on the pages you open — over
to the Blood IDM desktop engine, which downloads them with multiple parallel connections and can
resume after a pause or a crash.

What it does:
• Takeover: when a download starts in Chrome, the extension pauses the browser download and sends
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

Blood IDM is free software under the Apache License 2.0. It is not affiliated with, endorsed by,
or derived from Internet Download Manager.
```

### Single purpose statement

```text
Send downloads and page media from Chrome to the Blood IDM download manager running on the same
computer, through its native messaging host.
```

### Permission justifications

| Permission | Justification (paste into the CWS permission justification field) |
|---|---|
| `downloads` | Takes over browser downloads: the extension pauses the browser's download, adds it to the Blood IDM engine, then cancels or resumes the browser download depending on the engine's reply. |
| `cookies` | Passes the cookies that belong to the download URL's own host to the local Blood IDM engine, so downloads that need a signed-in session work. Cookies for other hosts are discarded, and cookies are sent only to the local engine, never to a remote server. |
| `contextMenus` | Adds the "Download with Blood IDM" and "Download all links…" context-menu items. |
| `storage` | Keeps short-lived session state (`storage.session`, falling back to `storage.local`): the last duplicate-job notice and the pending "Download all links…" list. No browsing data is kept long-term. |
| `nativeMessaging` | The only channel to the Blood IDM native messaging host (`com.bloodidm.nmh`), which relays requests to the local Blood IDM engine. |
| `tabs` | Reads the active tab to show the media list for that tab and to set a per-tab badge count, and messages the tab's content script to collect page links for "Download all links…". |
| `webRequest` | Observation only (non-blocking): reads response headers to detect media resources (`video/*`, `audio/*`, `.m3u8`, `.mpd`) for the popup list. The extension does not block, redirect or modify requests. |
| Host permission `<all_urls>` | The content script runs on http/https pages to find `<video>`, `<audio>` and `<source>` elements and the page's links; response-header observation must cover the pages the user visits. The extension sends page data only to the local Blood IDM engine over native messaging — never to any remote server. |

### Data usage disclosures (CWS "Privacy practices")

- Does the extension collect or transmit user data? **No** — no data goes to the developer or to any
  third party. Download URLs, filenames, host-only cookies and media candidates are sent only to the
  Blood IDM application on the user's computer via native messaging.
- Remote code: **No** — all scripts are bundled in the package; no `eval`, no remote script loading
  (`content_security_policy.extension_pages` is `script-src 'self'; object-src 'self'`).
- The extension does not use or transfer data for purposes unrelated to its single purpose.

### Assets inventory

| Asset | Status |
|---|---|
| Store icon 128×128 | **Missing** — `ext/src/manifest.json` has no `icons` key; `ui/assets/logo-128.png` can be used as the source, but the extension must ship an `icons` block first |
| Screenshots (1280×800 or 640×400, at least 1) | **Missing** — to be captured from the popup, media list and "Download all links…" page |
| Small promo tile 440×280 | Optional; missing |

## Manual steps (not automated in this repository)

1. **Listing assets**: add the `icons` block to `ext/src/manifest.json` (128 px plus 48/16) using
   `ui/assets/logo-*.png`, rebuild (`node ext\scripts\build.mjs`), capture screenshots.
2. **Extension ID**: the Chrome Web Store assigns the extension ID on first upload. After that, set
   `allowed_origins` in `nmh\manifests\com.bloodidm.nmh.chrome.json` to
   `chrome-extension://<assigned-id>/` and ship it in the installer.
3. **Privacy policy**: host a short privacy page (the "Privacy practices" answers above) and enter
   its URL in the CWS dashboard.
4. **Developer account**: Chrome Web Store developer account, registration fee and identity check.
5. **Upload and submit**: upload the zip of `ext/dist/chrome`, fill the fields above, complete the
   privacy tab and submit for review.
6. **Version alignment**: `manifest.json` says `1.0.0` while the project release is `v0.1.0`; decide
   the store version before the first upload.

Submission itself is manual and has not been done.
