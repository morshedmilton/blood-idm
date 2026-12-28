# T4 — Glass UI rewrite (v0.3) — ui-team

**Outcome: FALLBACK path — 15/20.** Real DWM Acrylic glass in the current `/ui/` + shell; BloodUI native window spike did not render within the time cap and is not vendored (no LICENSE).

## 1. Study / BloodUI spike (temp dirs outside repo; nothing committed)

- Cloned `https://github.com/Mail-0/BloodUI.git` (rev `8e129c536e8def87f799469c1e4cc00bcd188736`) and `https://github.com/fursonek/smooth.git` into `C:\Temp\ui-study` (not in repo). Also sparse-cloned Blood `pkg/ui` at v0.0.25.
- `smooth/crates/compose/src/glass.rs`: glass = Windows.UI.Composition live/wallpaper backdrop, nine-grid shadow, rounded clip, rim, springs.
- Blood `pkg/ui/win/shell_win.c`: Windows host already has DWM Acrylic — `blood_ui_set_glass` sets `DWMWA_SYSTEMBACKDROP_TYPE = DWMSBT_TRANSIENTWINDOW`, `blood_ui_present_frame` uses DirectComposition with premultiplied alpha. `pkg/ui/host/abi.blood` exposes `ui.WindowHost.set_glass(host, [GlassKnobs])`.
- BloodUI `native_host.blood` uses `ui.WindowHost` internally but **does not expose** `set_glass`/transparent window; `NativeWindow` hides its handle.
- Spike package `native-ui/` (Blood 0.0.25, deps: BloodUI pinned git rev + `ui` v0.0.25, entry `main.main`):
  - `blood pkg lock` → `pkg: 14 verified dependencies`; `blood pkg fetch` → 13 verified deps.
  - `blood check` → **FAILED**: rejected `service_wiring` across BloodUI — `.Scheduler` (`background_spawn`, timers), `.Fs` (`FontFace.from_file`, `TextSystem.load_font_file`), `.Process` (`run_file_dialog`) not granted to the external package; BloodUI declares no `caps`.
  - No LICENSE file in BloodUI (GitHub API: license key `other`, `NOASSERTION`) → not vendored, no local `set_glass` patch committed.
  - `native-ui/` removed before commit (spike only). No native window opened, no native screenshot.

## 2. Fallback implementation (shipped)

Files changed:
- `ui/shell/Program.cs` — frameless window (`FormBorderStyle.None`); `EnableGlass()` on `HandleCreated`: `DwmExtendFrameIntoClientArea(-1)`, `DWMWA_USE_IMMERSIVE_DARK_MODE=1`, `DWMWA_WINDOW_CORNER_PREFERENCE=ROUND`, `DWMWA_SYSTEMBACKDROP_TYPE=DWMSBT_TRANSIENTWINDOW` (Acrylic); fallback `SetWindowCompositionAttribute` accent acrylic if DWM backdrop fails. `OnPaintBackground` skips painting while acrylic is active; WebView2 `DefaultBackgroundColor = Color.Transparent`. `WndProc` gives 6 px resize grips (`WM_NCHITTEST`). New bridge messages: `windowDrag` (`ReleaseCapture` + `WM_NCLBUTTONDOWN/HTCAPTION`), `windowMinimize`, `windowToggleMax`, `windowClose`. Logs `glass=dwm-system-backdrop acrylic=true`.
- `ui/styles/glass-v03.css` — transparent `html/body/.app-shell`, lower-alpha glass tokens (`--glass-panel: rgba(22,10,15,0.46)`, `--glass-card: rgba(28,13,19,0.38)`), blood-red radial glow, rim highlights, frameless title-bar + window-button styles, solid fallback for reduced transparency/`data-glass="solid"`.
- `ui/index.html` — links `styles/glass-v03.css`; adds `#glass-titlebar` (title, min/max/close buttons with aria-labels).
- `ui/js/app.js` — appended title-bar wiring block (drag, double-click maximize, buttons → `chrome.webview.postMessage`); keeps 2 `<script>` tags so static test stays green.
- `ui/assets/LOGO.md` — removed local machine path (line 196 → relative filename).
- `ui/README.md` — updated description/files.
- `docs/adr/0004-glass-ui-fallback.md`, `docs/KNOWN-LIMITATIONS.md` (T4 note).
- Screenshots: `docs/screenshots/ui-glass-main.png` (after, real page from running glass shell over DWM acrylic), `docs/screenshots/ui-glass-page.png` (transparent-background CDP capture); before: `docs/screenshots/ui-dashboard.png` (current WebView2 baseline).

## 3. Evidence / commands

- `cmd /c scripts\shell-build.cmd` → **Built build\BloodIDM-Shell.exe** (exit 0; .NET publish warnings only).
- Launched `build\BloodIDM-Shell.exe` with `BLOODIDM_WEBVIEW_ARGS=--remote-debugging-port=9333 --remote-allow-origins=*` and `BLOODIDM_SHELL_LOG=logs\t4-shell.log`:
  - `logs\t4-shell.log`: `engine-ready`, `tray-icon-created`, **`glass=dwm-system-backdrop acrylic=true`**, `webview-ready`, `navigation-completed success=True`.
  - CDP check (`C:\Temp\t4-cdp-check.mjs`, temp): `titlebar: true`, `glassCss: true`, `bodyBg: rgba(0,0,0,0)`, `shell: true`, screen text rendered (Dashboard, KPIs, Add URL), titlebar buttons present.
  - CDP `Page.captureScreenshot(omitBackground=true)` → `docs/screenshots/ui-glass-page.png` (127,910 B); copied as `ui-glass-main.png`.
  - First shell launch was captured with a DPI-aware desktop grab (1,280×820, 708 unique sampled colors) but was overwritten during a minimized-window retry; final `ui-glass-main.png` is the CDP page capture from the same running glass shell (no engine relaunch was done afterwards because ext-team held the engine for takeover matrices).
- `node --test ui/tests` → **73 pass, 0 fail** (after moving title-bar JS into `app.js`; `static.test.mjs` expects exactly 2 scripts).
- Memory (Get-Process, running glass shell + engine child, private/working set): BloodIDM-Shell ≈ 97 MB working set / 66 MB private; BloodIDM (engine) ≈ 8 MB working set / 33 MB private. (Approximate live sample, not a formal benchmark.)

## 4. Feature parity checklist (fallback keeps all WebView2 features)

| Surface | Status |
| --- | --- |
| Main window (frameless, glass, drag/resize/min/max/close) | done (shell Program.cs + glass-v03.css + app.js) |
| Download list, progress, speed graph | unchanged, renders on glass |
| Add-URL dialog | unchanged |
| Settings (incl. Glass intensity solid/normal) | unchanged; solid uses opaque fallback |
| Tray icon + close-to-tray | unchanged |
| About (settings page section) | unchanged |
| Pure Blood-native UI via BloodUI | **not done** — blocked (see ADR 0004) |

## 5. Remaining work

- Root-cause BloodUI on Blood 0.0.25: capability grants/caps, LICENSE, expose `set_glass`; then build the native window and port screens (main list → add-URL → settings → tray → about).
- Desktop-compositor screenshot of the glass window (with wallpaper visible) for README, and a GIF/clip.
- Measure RAM formally before/after (same protocol) in the release evidence.
