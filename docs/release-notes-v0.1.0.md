# Blood IDM v0.1.0

First release — Windows 10/11 x64, Chrome + Firefox, core engine written in Blood.

## What's in this release

**Windows installer (unsigned)** — `BloodIDM-Setup-0.1.0.exe`
- Installs `BloodIDM.exe`, the native messaging host `blood-nmh.exe`, the glass UI (`ui\`), both
  browser extension builds (`ext\chrome`, `ext\firefox`), host manifests, README and LICENSE.
- Adds Start Menu and Desktop shortcuts and registers `com.bloodidm.nmh` for Chrome and Firefox
  under HKCU (`NativeMessagingHosts`) with manifests pointing at the installed `blood-nmh.exe`.
- Uninstall removes files, shortcuts and registry keys and asks whether to keep
  `%LOCALAPPDATA%\BloodIDM` user data (kept by default in a silent uninstall).
- Verified by a silent install / run / uninstall smoke (`logs/install-smoke.md`).

**Download engine (Blood)**
- Segmented HTTP engine: up to 16 connections, dynamic segment splitting, single-range fallback,
  resume after pause or kill (`.bloodpart` state, change detection, part files, atomic assembly),
  retry/backoff, timeouts, redirects with secret stripping, `Content-Disposition` filenames,
  chunked framing, Basic auth pass-through.
- Speed limits, per-site connection caps, disk-space preflight, queues and scheduler, rolling
  traffic quota, categories, duplicate-URL guard, crash recovery with quarantine and orphan sweep,
  single instance per user.

**Local API and UI server (Blood)**
- JSON-RPC 2.0 over loopback `POST /rpc` with a fresh token per start, Host/Origin/token guards;
  serves the static UI on `GET /ui/…`.
- `BloodIDM.exe` boots the runner and API/UI in one process, prints
  `Blood IDM ready at http://127.0.0.1:<port>/ui/`, supports `--ui <dir>`, exit code 3 on a second
  start.

**Native messaging host (Blood)**
- `blood-nmh.exe`: stdio framing (4-byte length, 1 MiB cap), protocol v1 envelope validation,
  version handshake, engine bridge over the local API, caller allowlist.

**Browser extension (Chrome MV3 + Firefox MV3, one source tree)**
- Download takeover, page media detection (video/audio/HLS/DASH), context menus including
  "Download all links…" (200-item cap), address guard, host-only cookies, native messaging client
  with lazy connect and reconnect backoff.
- Extension icons (16/32/48/128/256) now ship in the package manifests.

**Glass UI**
- Glassmorphism dashboard, queues, job progress, speed graph, settings; keyboard navigation,
  reduced-motion support, WCAG AA contrast tests.

## Testing

- `blood check` exit 0; 150 native Blood tests passed; 73 UI tests; 62 extension tests; 12 spike
  tests; NMH fuzz; 1 GiB @ 16 parts gate PASS (HTTPS leg documented gap).
- Installer silent install → run → second-instance exit 3 → silent uninstall smoke PASS.

## Known gaps

- HTTPS/TLS is not wired into the HTTP module yet; HTTPS downloads stay in `connecting`.
- No code signing yet: the installer and binaries are unsigned.
- No WebView2 desktop shell glue yet (the UI opens in a browser tab; `/rpc` needs the token from
  the shell).
- Extension store screenshots and the Chrome Web Store / addons.mozilla.org submissions are manual.
- v1.1 scope: FTP, HLS, DASH, proxy support, challenge-response auth, file conflict policy and
  clipboard monitoring.

**Full changelog:** [CHANGELOG.md](https://github.com/morshedmilton/blood-idm/blob/main/CHANGELOG.md)
**License:** Apache License 2.0
