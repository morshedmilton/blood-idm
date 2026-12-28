# Blood IDM v0.3.0 — Public Launch

**Blood IDM** is a free, open-source (Apache-2.0) download manager for Windows 10/11, with a native 100% Blood-language download engine (HTTP/HTTPS, up to 16 connections, resume, speed limits) and browser takeover (Chrome, Edge, Firefox). This release is the public-launch polish: real glass UI, self-contained installer, brand assets, rebuilt README, store-ready extensions, and a full codebase audit.

## Highlights
- **Glass UI (v0.3):** borderless desktop shell with real Windows DWM Acrylic blur-behind (`DWMWA_SYSTEMBACKDROP_TYPE=DWMSBT_TRANSIENTWINDOW`, Win10 accent fallback), blood-red dark theme, frameless custom titlebar; UI tests 73/73. The Blood-native BloodUI rewrite was blocked by Blood 0.0.25 package capability checks (and no upstream LICENSE); captured in `docs/adr/0004-glass-ui-fallback.md`.
- **Self-contained installer (v0.3.0):** bundles .NET 10 self-contained single-file shell, **WebView2 Fixed Version 159.0.4402.78** (no Evergreen/runtime download), engine, native messaging host, UI, extensions, brand icon. Silent flags `/S` and `/quiet`; optional auto-start (`/TASKS=autostart`, starts minimized to tray); clean uninstall. Fresh-profile test 40/40 PASS: silent install exit 0, runtime=fixed proof, real HTTPS download SHA-256 match, clean uninstall.
- **Extensions:** Chrome/Edge v0.3.0 zip (194,510 B) + Firefox v0.3.0 zip (194,270 B); Chrome real-site matrix 19/20 PASS (row 10 Cloudflare speed-test: server 403), Firefox 5/5 PASS, Edge sideload PASS. Store listings and privacy policy in `docs/store-listing/`.
- **Brand + docs:** full logo/icon set (16px favicon to 4K, ICO, dark/light, banner) in `assets/logo/`; README rebuilt with real screenshots, badges, comparison table, benchmark chart, FAQ; repo-wide local-path purge (0 hits); repo topics set.
- **Audit/hygiene:** secret scan clean, stale `.mcp.json` removed, `.gitignore` secret patterns, TLS support matrix + known limitations updated, docs synced.
- **Engine:** same 100% Blood engine as v0.2.0 — TLS 1.3, system trust store, 16 connections, resume, speed caps. Public download URLs now live for v0.2.0 and v0.3.0.

## Install
1. Download **[BloodIDM-Setup-0.3.0.exe](https://github.com/morshedmilton/blood-idm/releases/download/v0.3.0/BloodIDM-Setup-0.3.0.exe)** (350,238,672 bytes).
2. Run it (admin required; per-machine install to `C:\Program Files\Blood IDM`). No internet or pre-installed runtime needed — .NET and WebView2 fixed runtime are bundled.
3. Launch **Blood IDM** from Start Menu/Desktop; optional "Start when I sign in (minimized to tray)" task.
4. Load the extension: Chrome/Edge via `chrome://extensions` → Developer mode → Load unpacked → `<install>\ext\chrome` (or the v0.3.0 Chrome/Edge zip); Firefox needs AMO or `ext/firefox`.
5. Silent: `BloodIDM-Setup-0.3.0.exe /S` or `/quiet` (optional `/TASKS=autostart`).

### Unsigned build warning
This release is **not code-signed** (owner optional item). Windows SmartScreen may warn. Verify the SHA-256 below before running; also published in README.

### SHA-256
| Artifact | Size (bytes) | SHA-256 |
|---|---:|---|
| `BloodIDM-Setup-0.3.0.exe` | 350,238,672 | `9f8d6868af9ba41c4e70c1851105d34e326bfbfef4082e428cc52bed4933ff3a` |
| `BloodIDM.exe` (engine) | 2,621,440 | `b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9` |
| `blood-nmh.exe` | 612,864 | `1312919baab2e59bfeb874fe001a8100b50c5176272c6f27a38f93919d2d5cda` |
| `BloodIDM-Shell-v03.exe` (bundled shell) | 50,114,779 | `8ff1d713aa235c4eca2106e6f59f6a3ccca9218ba65eb995581679e381eedc58` |
| `BloodIDM-Extension-Chrome-v0.3.0.zip` | 194,510 | `b5fcbe997c9249975d1b035250e2544c622d84049184260b18b0da6cc37c79f5` |
| `BloodIDM-Extension-Edge-v0.3.0.zip` | 194,510 | `b5fcbe997c9249975d1b035250e2544c622d84049184260b18b0da6cc37c79f5` |
| `BloodIDM-Extension-Firefox-v0.3.0.zip` | 194,270 | `d3643924defcd931e8c51a859cdd27dd1c02a1e4aa16dced15201e28eb28e4ad` |

## Verification evidence
- T0 re-verify / T1 v0.2.0 publish: `logs/t0-reverify.md`, `logs/t1-publish.md`.
- Brand: `assets/logo/verify_assets.py` (ALL CHECKS PASS).
- UI: `logs/ui-native.md`, `docs/adr/0004-glass-ui-fallback.md`; 73/73 UI tests; DWM glass log + screenshots/GIF in `docs/screenshots/`.
- Installer: `logs/install-fresh-v03.md` (40/40 PASS on installer `9f8d6868…`), `docs/install-v03.md`.
- Extension: `logs/browser-matrix.md` (Chrome 19/20), `logs/firefox-runtime.md` (5/5), `logs/t6-extension-final.md` (Edge sideload PASS), ext tests 62/62, web-ext lint 0.
- Audit: `logs/audit-v03.md` (secrets clean, lint/UI/ext green, CI run `52331302959` green on `8ab3a6a`); path gate `node tools/check-local-paths.mjs` PASS.
- Independent verifier: `logs/verifier-v0.3.0.md`.
- Full scorecard: `logs/FINAL-REPORT-v0.3.0.md`.

## Known limitations (honest)
- **T4 fallback (scored 15/20):** UI is the existing WebView2 HTML/CSS app with a real DWM Acrylic glass shell, not a Blood-native BloodUI rewrite; BloodUI could not pass Blood 0.0.25 package capability checks and has no LICENSE. ADR 0003 (.NET shell exception) remains accepted for now.
- **Chrome matrix 19/20:** row 10 Cloudflare speed-test returns HTTP 403 from the real server (not an extension failure; 19/19 executed rows PASS, media 5/5).
- **Fresh-profile test is simulated** (empty LOCALAPPDATA + DOTNET_ROOT nonexistent + bundled fixed-runtime proof), not a clean Windows VM; New-LocalUser was blocked by the harness policy. Host has shared .NET 10 / Evergreen WebView2.
- **Unsigned binaries** — SmartScreen warning; code signing optional owner action.
- **TLS:** TLS 1.3 only; no TLS 1.2/older, session resumption/0-RTT, HTTP/2, HTTP/3, custom CA, or proxy CONNECT — see `docs/KNOWN-LIMITATIONS.md`.
- **Store submissions** (Firefox AMO, Edge Add-ons) need owner login; Chrome Web Store $5 optional — see `docs/OWNER-ACTIONS.md`.
- v0.3.0 engine and native host binaries are unchanged from v0.2.0 (same hashes); extension/takeover matrices were run on these same binaries.
