# Blood IDM browser extension — Privacy Policy

Effective date: 2026-12-28 · Applies to the Blood IDM browser extension (Chrome/Edge/Firefox).

## Summary

Blood IDM is a local download manager. The extension is a local companion: it does **not** send any data to the developer or to any third party, has no analytics, no telemetry, no ads, and no remote server.

## What the extension handles

- **Downloads**: when a browser download starts, the extension pauses it and asks the local Blood IDM application (on the same computer, via native messaging `com.bloodidm.nmh`) to download it. If Blood IDM is not running, the browser download continues normally.
- **Cookies**: cookies belonging only to the download URL's own host are passed to the local Blood IDM application so signed-in downloads work. Cookies for other hosts are discarded.
- **Page media and links**: on http/https pages the extension looks at `<video>`, `<audio>`, `<source>` elements, response headers (`video/*`, `audio/*`, `.m3u8`, `.mpd`) and page links, to show the popup media list and the "Download all links…" page.
- **Short-lived local state**: `storage.session` (falling back to `storage.local`) keeps the pending "Download all links…" list and the last duplicate-job notice.

## Where data goes

All data described above is sent only to the Blood IDM application installed on the same computer through the browser's native messaging channel (`com.bloodidm.nmh`). Nothing is transmitted over the internet by the extension, and no data is shared with the developer or any third party.

## Permissions

`downloads`, `cookies`, `contextMenus`, `storage`, `nativeMessaging`, `tabs`, `webRequest` (observation only, non-blocking), and host permission for http/https pages. Each is required for the features described above; details are in the store listing docs.

## Contact

Questions or requests: open an issue at https://github.com/morshedmilton/blood-idm/issues.

Blood IDM is free software under the Apache License 2.0. Not affiliated with, endorsed by, or derived from Internet Download Manager.
