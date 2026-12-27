> **$0 distribution plan — see [README.md](README.md).** This file holds the AMO listing text; submission steps and owner actions live in [owner-actions.md](owner-actions.md).

# Firefox Add-ons (AMO) listing — Blood IDM

Listing text for addons.mozilla.org. Source: `ext/src` → build → `ext/dist/firefox`
(zip the contents of `ext/dist/firefox`, with `manifest.json` at the zip root).

## Add-on listing fields

| Field | Value |
|---|---|
| Name (max 50) | Blood IDM |
| Summary (max 250) | Hands browser downloads and page media to the Blood IDM download manager on your computer. |
| Category | Download Management |
| Tags | download, download manager, media |
| Language | English |
| Version | 1.0.0 (`ext/dist/firefox/manifest.json`) |
| Compatibility | Firefox 112.0 and later (`browser_specific_settings.gecko.strict_min_version` = `"112.0"`) |
| Add-on ID | `blood-idm@bloodidm.example` (from the built manifest — see "Manual steps") |
| License | Apache License 2.0 — https://github.com/morshedmilton/blood-idm/blob/main/LICENSE |
| Homepage | https://github.com/morshedmilton/blood-idm |
| Support site / email | https://github.com/morshedmilton/blood-idm/issues |
| Privacy policy | **Not written yet** — see "Manual steps" below |
| Recommended platform | Windows (the native messaging host is Windows-only) |

### Description

```text
Blood IDM is the Firefox companion for Blood IDM, a free, open-source download manager for Windows.
It hands the files you download in Firefox — and videos or audio found on the pages you open — over
to the Blood IDM desktop engine, which downloads them with multiple parallel connections and can
resume after a pause or a crash.

What it does
• Takeover: when a download starts in Firefox, the extension pauses the browser download and sends
  it to Blood IDM through a native messaging host. If Blood IDM is not running, Firefox's own
  download continues as usual.
• Page media: the toolbar popup lists videos, audio, HLS (.m3u8) and DASH (.mpd) sources found on
  the current page. Click Download to send one to the engine.
• Context menu: "Download with Blood IDM" for a link, an image, a video, audio or a selection, and
  "Download all links…" for a pre-checked list of the page's links (first 200).
• Privacy: everything stays on your computer. The extension never contacts a remote server and
  does not contain any analytics or tracking.

Requirements
• Windows 10 or Windows 11, 64-bit
• Blood IDM engine running on the same computer (https://github.com/morshedmilton/blood-idm)
• The Blood IDM native messaging host (com.bloodidm.nmh) installed alongside the engine

Blood IDM is free software under the Apache License 2.0. It is not affiliated with, endorsed by,
or derived from Internet Download Manager.
```

### Permission reasons (for reviewers; also useful in the AMO "Notes for reviewer" box)

| Permission | Reason |
|---|---|
| `downloads` | Takes over browser downloads: pauses the browser's download, adds it to the Blood IDM engine, then cancels or resumes the browser download depending on the engine's reply. |
| `cookies` | Passes the cookies of the download URL's own host to the local Blood IDM engine so signed-in downloads work; other hosts' cookies are discarded, and cookies never leave the computer. |
| `contextMenus` | Adds the "Download with Blood IDM" and "Download all links…" context-menu items. |
| `storage` | Short-lived session state (`storage.session`, falling back to `storage.local`): the last duplicate-job notice and the pending "Download all links…" list. |
| `nativeMessaging` | Channel to the Blood IDM native messaging host (`com.bloodidm.nmh`), which relays requests to the local Blood IDM engine. |
| `tabs` | Reads the active tab to show its media list and per-tab badge count, and messages the tab's content script to collect links for "Download all links…". |
| `webRequest` | Observation only (non-blocking): reads response headers to detect media resources (`video/*`, `audio/*`, `.m3u8`, `.mpd`). The extension does not block or modify requests. |
| Host permission `<all_urls>` | The content script runs on http/https pages to find `<video>`, `<audio>` and `<source>` elements and the page's links; response-header observation covers the pages the user visits. Page data is sent only to the local Blood IDM engine via native messaging, never to a remote server. |

### Data collection

- Does this add-on transmit any data? **No.** There is no telemetry, analytics or remote server.
  Download URLs, filenames, host-only cookies and media candidates go only to the Blood IDM
  application on the same computer through native messaging.

### Reviewer notes

- The extension needs the Windows application "Blood IDM" plus the native messaging host
  `com.bloodidm.nmh` to do anything; without them it stays idle and leaves browser downloads alone.
- Firefox host manifest: `nmh\manifests\com.bloodidm.nmh.firefox.json` with
  `"allowed_extensions": ["blood-idm@bloodidm.example"]` and `"path": "blood-nmh.exe"`.
- The package is plain ES-module JavaScript, not minified and not transpiled; no build step is
  needed to read it.

## Manual steps (not automated in this repository)

1. **Listing assets**: add an `icons` block to `ext/src/manifest.json` (48/96 px for Firefox from
   `ui/assets/logo-*.png`), rebuild (`node ext\scripts\build.mjs`), capture screenshots.
2. **Add-on ID**: confirm or replace the placeholder `blood-idm@bloodidm.example` in the Firefox
   manifest; a listed add-on's ID should be final before the first upload. Keep
   `allowed_extensions` in the host manifest in sync.
3. **Privacy policy**: host a short privacy page (answers in "Data collection") and enter its URL.
4. **AMO account**: sign in at addons.mozilla.org, choose "On this site" (listed) distribution.
5. **Upload**: upload the zip of `ext/dist/firefox`; the source is unminified, so no separate source
   archive is needed. Answer the submission form's data-collection questions as above; check the
   current AMO form if it asks for extra declarations.
6. **Version alignment**: `manifest.json` says `1.0.0` while the project release is `v0.1.0`; decide
   the add-on version before the first upload.

Submission itself is manual and has not been done.
