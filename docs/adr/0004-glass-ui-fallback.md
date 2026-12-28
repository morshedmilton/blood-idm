# ADR 0004 — Glass UI: DWM Acrylic in the existing WebView2 shell (BloodUI spike not adopted)

- Status: Accepted (fallback, 2026-12-28; owner pre-authorized fallback path)
- Supersedes: nothing. ADR 0003 (.NET shell exception) remains Accepted For Now — **not** retired.
- Scope: T4 of the v0.3 public-launch plan.

## Context

T4 asked for a Blood-native window rendered with [BloodUI](https://github.com/Mail-0/BloodUI) (native UI library for Blood) with real OS-level DWM acrylic, retiring the .NET shell exception in ADR 0003. The owner also pointed at [smooth](https://github.com/fursonek/smooth) for compositor glass ideas.

A time-boxed spike cloned both reference repos into an untracked study directory outside the repo:

- `smooth` (GPL-3.0) draws its glass with Windows.UI.Composition: live backdrop brushes, shadows, rims and springs on the Windows compositor.
- `BloodUI` (GitHub license `Other` / `NOASSERTION`; the repository ships **no LICENSE file**) provides a GPUI-like layout/style/element/window library plus `NativeWindow` / `NativeApp` wrappers over Blood's `pkg/ui`.
- Blood 0.0.25 `pkg/ui` already has a Windows native host (`pkg/ui/win/*.c`: Win32 + DirectComposition + D3D12 + DirectWrite + UIA). Its C shell already supports whole-window DWM Acrylic via `DwmSetWindowAttribute(DWMWA_SYSTEMBACKDROP_TYPE = DWMSBT_TRANSIENTWINDOW)` in `blood_ui_set_glass`; `ui.WindowHost.set_glass` exposes it.
- BloodUI's `NativeWindow.open` uses `ui.WindowHost.open`, but BloodUI does not expose `set_glass` (nor a transparent-window/acrylic option) in its public API.

## Spike result

A minimal Blood package (`native-ui/`, entry `bloodidm.ui.main`) was created with `.Git` deps pinned to BloodUI `8e129c536e8def87f799469c1e4cc00bcd188736` and `ui` v0.0.25:

1. `blood pkg lock` / `blood pkg fetch`: **passed** — 14 verified dependencies (bloodui, ui, image, svg, xml, …).
2. `blood check`: **failed** with Blood 0.0.25 `service_wiring` refusals across BloodUI: functions need host capabilities the package is not granted (`.Scheduler` for `background_spawn`, `.Fs` for font loading, `.Process` for file dialogs). BloodUI's `package.blood` declares no `caps`, and the compiler refuses the package rather than granting them.
3. BloodUI is **not vendorable here**: no LICENSE file (GitHub reports NOASSERTION), so its source was not copied into the repository, and a local `set_glass` patch would also need the capability-grant workaround above.
4. No BloodUI native window was rendered within the time cap; there is no native screenshot.

Per the T4 fallback rule, T4 scores **15/20** rather than 20/20.

## Decision

Keep the existing WebView2 UI (`ui/`) and .NET shell (`ui/shell/`), and deliver **real DWM glass** through the shell:

- The shell window is frameless (`FormBorderStyle.None`) and extends the DWM frame into the whole client area (`DwmExtendFrameIntoClientArea(-1)`).
- On Windows 11 22H2+ it sets `DWMWA_SYSTEMBACKDROP_TYPE = DWMSBT_TRANSIENTWINDOW` (Acrylic) and `DWMWA_USE_IMMERSIVE_DARK_MODE`, `DWMWA_WINDOW_CORNER_PREFERENCE = ROUND`. If that call is unavailable it falls back to the public accent-policy acrylic (`SetWindowCompositionAttribute`, `ACCENT_ENABLE_ACRYLICBLURBEHIND`, Win10 1803+).
- While acrylic is active the form paints no background (`OnPaintBackground` returns early); WebView2 renders with `DefaultBackgroundColor = Color.Transparent`.
- `ui/styles/glass-v03.css` makes `html`/`body`/`.app-shell` transparent and lowers the glass token alphas so the DWM blur is visible, adds a blood-red depth glow, and adds the frameless title bar; CSS `backdrop-filter` remains only as an in-page depth layer, not as the source of glass.
- The custom title bar (drag → `ReleaseCapture` + `WM_NCLBUTTONDOWN/HTCAPTION`; double-click maximize; minimize/maximize/close buttons) talks to the shell through the existing `window.chrome.webview` bridge with four new messages: `windowDrag`, `windowMinimize`, `windowToggleMax`, `windowClose`. Resize grips are handled in `WndProc` (`WM_NCHITTEST`, 6 px edges).
- `ui/js/app.js` carries the title-bar wiring so the page still ships exactly two `<script>` tags (UI static test).
- The WebView2 page remains usable in a plain browser/WebView (the title bar wiring is a no-op without the shell bridge).

## Consequences

- Glass, red-dark theme, settings, add-URL dialog, tray, about, and all existing pages keep working unchanged; 73/73 UI tests pass.
- ADR 0003's .NET + WebView2 exception **stays**; the installer still ships the self-contained shell (and a fixed WebView2 runtime per T5).
- Real acrylic requires Windows 11 22H2+ (or Windows 10 1803+ through the accent fallback); on systems where neither exists the window falls back to its dark solid background.
- DWM Acrylic is compositor blur, not a CSS effect: it cannot be reproduced by headless page screenshots; evidence is the shell log line `glass=dwm-system-backdrop acrylic=true` plus a desktop capture.

## Evidence

- `logs/ui-native.md` — spike commands, fallback implementation, tests, memory measurement, feature parity.
- `ui/shell/Program.cs` — `EnableGlass`, `OnPaintBackground`, `WndProc`, `window*` web messages.
- `ui/styles/glass-v03.css`, `ui/js/app.js` (title-bar block), `ui/index.html`.
- `docs/screenshots/ui-glass-main.png` (after) vs `docs/screenshots/ui-dashboard.png` (before).
- Shell log: `glass=dwm-system-backdrop acrylic=true`, `webview-ready`, `navigation-completed success=True`.

## Follow-up (needed for ADR 0003 retirement)

1. Blood 0.0.25 / BloodUI: grant BloodUI the capabilities its code needs (or add a caps-clean package manifest), and add a LICENSE file / vendoring permission.
2. BloodUI: expose `NativeWindow.set_glass` (or the app can use `ui.WindowHost` directly with its own handle) and a transparent-swapchain path; verify on Windows with a real window.
3. Port the download list/add-URL/settings/tray/about to Blood-native UI, then revisit ADR 0003 and T5 (no .NET/WebView2).
