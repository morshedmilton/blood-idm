# ui

Blood-red glass frontend (HTML/CSS/JS) plus WebView2 shell glue, consuming the local API.

## Files

- `index.html` — app shell; includes the frameless glass title bar (`#glass-titlebar`) and loads `styles/tokens.css`, `styles/app.css`, `styles/glass-v03.css`.
- `styles/glass-v03.css` — v0.3 DWM-glass layer: transparent page background so the shell's real DWM Acrylic shows through, lower-alpha glass tokens, blood-red glow, title-bar and window-button styles, solid fallback for reduced transparency.
- `styles/tokens.css`, `styles/app.css` — design tokens and components/screens.
- `js/app.js` — app boot/router/screens + title-bar wiring (`windowDrag`, `windowMinimize`, `windowToggleMax`, `windowClose` over the shell bridge; no-op in a plain browser).
- `js/api.js`, `js/store.js`, `js/render.js`, `js/keys.js`, `js/motion.js` — local API client, state, rendering, keyboard map, motion helpers.
- `vendor/anime.min.js` (+ license) — the only third-party JS.
- `shell/` — .NET 10 WinForms host + WebView2 (`Program.cs`: tray, bridge, engine child, and **real DWM Acrylic**: `EnableGlass` sets `DWMWA_SYSTEMBACKDROP_TYPE = DWMSBT_TRANSIENTWINDOW` on Win11 22H2+ or accent acrylic on Win10, with transparent WebView2 + frameless resize/title-bar support). Build with `scripts/shell-build.cmd` → `build/BloodIDM-Shell.exe`.
- `assets/` — logo/favicon/icon set (see `assets/LOGO.md`).
- `tests/` — Node test suites (`node --test ui/tests`).

Shell log line `glass=dwm-system-backdrop acrylic=true` confirms real compositor glass. See `docs/adr/0004-glass-ui-fallback.md` and `logs/ui-native.md` for the T4 BloodUI spike and fallback decision.
