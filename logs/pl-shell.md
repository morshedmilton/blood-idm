# PL — WebView2 native shell (desktop host)

Date: 2026-12-28 · Owner: plshell · Scope: shell only (engine / nmh / api untouched; no commits made).

## Result

- Thin Windows desktop shell built and smoke-tested: **33/33 checks PASS** (`logs/pl-shell-smoke.json`).
- Source: `ui/shell/BloodIDM.Shell.csproj`, `ui/shell/Program.cs` (C# .NET 10 WinForms host + Microsoft.Web.WebView2 1.0.4443.33).
- Build: `scripts\shell-build.cmd` → `build\BloodIDM-Shell.exe` (single-file, self-contained win-x64, 50,111,195 bytes, sha256 `9255a3ff38a658daf4450ae3609cc41bbe41612e162944dfe744cf143130c13b`).
- Smoke: `node scripts\shell-smoke.mjs` (helper `scripts/shell-smoke-win.ps1`) → 33/33 PASS; log `logs/pl-shell-smoke.log`; screenshots `logs/pl-shell-shots/01-dashboard.png` … `06-settings.png`.
- UI tests unchanged: `node --test ui/tests` → tests 73, pass 73, fail 0.

## ⚠ ADR exception (must be recorded by root)

`docs/adr/0001-module-boundaries.md` says the WebView2 shell process is Blood only, and FFI lives in `engine/os/`.
This shell is a **C# .NET (WinForms + WebView2) host**, which deviates from that rule.

- Decision path: after the Blood-only route was probed and blocked (see below), the lead approved the .NET host under the owner’s nonstop-completion directive; root will add the ADR amendment and surface the deviation in the final report.
- What remains 100% Blood: `engine/` (download engine, queue, store, local JSON-RPC API, UI static serving) and `nmh/` — untouched by this work.
- What the shell does (thin host only): window, evergreen WebView2 navigation to the engine’s loopback origin, token/prefs injection into `window.bloodShell`, tray icon, close-to-tray, single-instance focus, child-engine lifecycle, open/reveal/pick-folder bridge. No download logic, no state model, no network server/listener.
- Reversibility: deleting `ui/shell/` and `build/BloodIDM-Shell.exe` restores the pre-PL tree; no engine/API/spec change was needed.

### Proposed ADR 0001 amendment text (for root to edit)

> **Amendment B — PL desktop shell host (2026-12-28).** The desktop shell host added in v0.2 lives in `ui/shell/` and is written in C# (.NET 10, WinForms) with the Microsoft.Web.WebView2 SDK. It is a thin host only: one window, WebView2 navigation to `http://127.0.0.1:<port>/ui/`, injection of `window.bloodShell` (apiBase, token, prefs, openPath, pickFolder, integrationStatus), tray icon, close-to-tray, single-instance activation, and child `BloodIDM.exe` lifecycle. It contains no download, queue, protocol, persistence or listener logic; engine/nmh/api stay 100% Blood. This is an exception to the Blood-only shell process rule in ADR 0001 §"100% Blood core rule". Rationale: the Blood toolchain cannot express a Win32 window procedure / WebView2 COM event handler without a C thunk shim (spike results below), and the owner directed nonstop completion of the v0.2 plan. Revoke this amendment by removing `ui/shell/` and `build/BloodIDM-Shell.exe` and reverting installer shortcuts to the Blood CLI/engine; a future Blood FFI port can replace the host without changing the engine contract.

### Blood-only route attempt (why the exception)

- `blood guide ffi`: Blood has `extern service`, `std.ffi.CFn<F>` (from_raw/null) and `@c_fn` exports; `ffi` symbols must be admitted in `package.blood`; `Link { libs, c_sources }` on Windows.
- Native linking in this environment needed the existing TEMP CRT shim (`C:\Users\morsh\AppData\Local\Temp\blood-msvc-shim` + Windows SDK `um\x64`, `ucrt\x64`); without it even a plain Blood hello fails: `lld-link: could not open legacy_stdio_definitions.lib / msvcrt.lib / vcruntime.lib`. With the shim, `blood build` of a hello package and a Win32 FFI package links.
- Callback blocker (real compiler errors, attempts in `shell` spike removed after use):
  - `let cb: std.ffi.CFn<fn(u64, u32, u64, i64) -> i64> = wndproc` → `[check] unsupported closure: a closure or function can be stored or returned only as a fn(T) -> R` (a `@c_fn` item cannot be converted to `CFn`).
  - passing `wndproc` directly to an extern `fn(...)` parameter → `[check] rejected service_wiring: a @c_fn or @export function can be called from Blood only in its own package, and can't be a fn(...) value`; with `needs` it first fails `unsupported closure`, without `needs` it fails with the quoted rule.
  - `Ffi has no field allow_callbacks` (it belongs to Dep/Grant, not the FFI table).
- Blood `std.ui` is its own native renderer (`ui.WindowHost`, `ui.app.run`), not an HTML/WebView2 host; `std.sig` has no WebView/tray API.
- Conclusion: a pure-Blood Win32 WndProc and WebView2 COM vtable handlers (`ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler` etc.) cannot be wired via the documented callback path; doing it would require a C thunk shim compiled into the Blood package (pushing shell logic into C, against the same ADR) and a large COM interface implementation with no working sample in the repo. The lead then chose the .NET host and asked for transparent ADR documentation (above).

## Engine contract observed (real runs of `build/BloodIDM.exe`, 2026-12-28)

- Ready line on **stdout**: `Blood IDM ready at http://127.0.0.1:<port>/ui/`.
- `%LOCALAPPDATA%\BloodIDM\api.json`: `{"version":1,"port":<port>,"token":"<64 hex>","pid":<pid>}`.
- Second engine start: stderr `Blood IDM is already running (pid N)`, exit code **3**.
- No shutdown RPC in the API method list (`engine/api/methods.blood`) and no console Ctrl handler in engine/Blood runtime; `SIGINT` (Node kill) does not stop it; hard kill leaves stale `api.json` (boot ignores stale pid safely).
- Origin check accepts `Origin: http://127.0.0.1:<port>` (and localhost); token is verified with `POST /rpc` `ping` (`Authorization: Bearer <token>`).

## Shell behavior (ui/shell/Program.cs)

- **Engine start**: spawns `<shellDir>\BloodIDM.exe --ui <uiDir>` (uiDir = `<shellDir>\ui` if present, else `..\ui`; cwd = shell dir), `CreateNoWindow`, redirected stdout/stderr. Waits up to 20 s for the ready line; parses port; reads `api.json`; requires descriptor `pid == child pid`, `port` match, 64-hex token, and a successful `ping`.
- **Engine reuse (exit 3)**: if the spawned engine exits 3 (engine already running, e.g. started standalone), the shell verifies the existing `api.json` (pid alive + `ping`) and attaches without owning the engine (its exit leaves that engine running).
- **WebView2**: user data folder `%LOCALAPPDATA%\BloodIDM\WebView2`; navigates to the ready URL (`http://127.0.0.1:<port>/ui/`), same origin as `/rpc`. No file:// or virtual host.
- **Token injection**: `CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync` defines `window.bloodShell = { config:{apiBase:"http://127.0.0.1:<port>", token:"<64hex>"}, getConfig(), getPrefs(), setPref(k,v), openPath(path, opts), pickFolder(current), integrationStatus() }` before the page scripts run; token is never logged. `setPref`/`openPath`/`pickFolder` use `window.chrome.webview.postMessage` → host `WebMessageReceived`; `pickFolder` replies via `PostWebMessageAsJson({type:"bridgeResult",id,ok,value})`. Prefs persist to `%LOCALAPPDATA%\BloodIDM\ui-prefs.json` (atomic temp+move, version-1 JSON object).
- **Tray**: `NotifyIcon` with embedded `ui/assets/icon.ico` (also Form icon and exe icon via `ApplicationIcon`); menu: Open Blood IDM (double-click also shows), Close to tray (checkable, persisted as pref `closeToTray`, default true), Exit. Logs `tray-icon-created`.
- **Close-to-tray**: window close (WM_CLOSE, mapped to `CloseReason.UserClosing` or `TaskManagerClosing` for raw WM_CLOSE) with `closeToTray=true` cancels close, hides window, keeps engine + WebView alive.
- **Single instance**: named mutex `Local\BloodIDM.Shell.Instance`. Second launch probes engine start → observes exit 3 → verifies `api.json` pid+ping → sets named event `Local\BloodIDM.Shell.Activate` → exits **3**; first shell’s listener thread shows/restores/foregrounds its window. (Smoke: second launch returned 3 in 287 ms, window visible again, log `second-instance focused probeExit=3`.)
- **Exit**: `Exit` menu or window close with `closeToTray=false` → FormClosing/FormClosed dispose tray + WebView2 → `EngineSession.Stop()` kills the owned engine process tree, waits up to 5 s, logs exit code, deletes `api.json` only when its pid matches the dead child (stale-descriptor-removed). External (reused) engines are never killed.
- **Ctrl+C**: `AttachConsole(ATTACH_PARENT_PROCESS)` + `SetConsoleCtrlHandler` installed; CTRL_C/BREAK/CLOSE/LOGOFF/SHUTDOWN call the same `ExitApplication()` path. (Implemented; not automated in smoke — see gaps.)

## Smoke evidence (`node scripts\shell-smoke.mjs`, 2026-12-28 00:59 local)

Command: `node scripts\shell-smoke.mjs` → exit 0, `SUMMARY: 33/33 checks passed`.
Artifacts: `logs/pl-shell-smoke.json` (per-check results + details), `logs/pl-shell-smoke.log` (shell lifecycle log), `logs/pl-shell-shots/*.png` (6 CDP screenshots, 108–162 KB each).

Verified checks (all PASS):
1. Shell launches, engine child ready, WebView2 navigation completed.
2. `api.json` pid matches `engine-ready` log line (child owned).
3. Win32 main window visible (`MainWindowHandle` via P/Invoke helper).
4. Tray icon created (log line after `NotifyIcon.Visible = true`).
5. WebView2 page target reachable over CDP (`--remote-debugging-port` passed only for the test through `BLOODIDM_WEBVIEW_ARGS`).
6. Page origin == engine loopback origin (`http://127.0.0.1:<port>`), same as `/rpc`.
7. `window.bloodShell` injected with 64-hex token + apiBase (from `window.bloodShell.config`).
8. `getPrefs()` returns an object; `setPref("reduceMotion","always")` persists to `ui-prefs.json` (then reset to auto).
9. UI booted with rendered content.
10–15. All 6 screens render: dashboard (title Dashboard, 5 root children), active (Active, 4), completed (Completed, 3), categories (Categories, 2), scheduler (Scheduler, 3), settings (Settings, 1); each with non-empty DOM text; one PNG screenshot per screen via CDP `Page.captureScreenshot`.
16. WM_CLOSE with closeToTray=true hides window to tray: shell process alive, `IsWindowVisible(hwnd)=false`, log `window-hidden-to-tray`, engine child alive.
17. Second shell launch returns exit code 3 in 287 ms (engine probe exit 3), log `second-instance focused probeExit=3`; first shell logs `window-activated`; window visible again.
18. Relaunch after tray session works (new engine + WebView2 navigation).
19. Window close with closeToTray=false exits shell with code 0.
20. Engine child pid gone after exit; stale `api.json` removed; log shows `window-closing` → `webview-disposed` → `engine-stopping` → `engine-exited code=-1` → `stale-descriptor-removed` → `shell-exit`.

UI suite: `node --test ui/tests` → `tests 73`, `pass 73`, `fail 0`.

## Installer / launch (for root + pmtriage; installer NOT modified by plshell)

- Launch target for users: `build\BloodIDM-Shell.exe` (built by `scripts\shell-build.cmd`). It expects `BloodIDM.exe` and `ui\` (or `..\ui`) beside/above it; in the installer both live in `{app}` so the shell finds `{app}\BloodIDM.exe` and `{app}\ui`.
- Build/publish shape: `dotnet publish ui/shell/BloodIDM.Shell.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:EnableCompressionInSingleFile=true` staged to `%TEMP%\blood-shell-pub`, then only `BloodIDM-Shell.exe` (50,111,195 bytes ≈ 47.8 MiB) is copied to `build\`. It is **self-contained single-file** (bundles .NET 10 runtime, WinForms, WebView2Loader native lib; no .NET runtime install required on target). Requires the **Evergreen WebView2 Runtime** at runtime (present on this machine: 159.0.4402.78 under `C:\Program Files (x86)\Microsoft\EdgeWebView\Application`); installer may optionally add the WebView2 bootstrapper check.
- Why staged in TEMP: MSBuild’s publish Copy target produced `MSB3094 DestinationFiles 1 vs SourceFiles 234` when `-o`/PublishDir contained the repo’s `!` path; publishing to a `!`-free temp dir and copying the exe works. `scripts\shell-build.cmd` does that. `ui/shell/bin`, `ui/shell/obj` are gitignored; no package.json/node_modules were added to `ui/`.
- Exact `installer/bloodidm.iss` snippet (validated by compiling a temporary copy with Inno Setup 6 ISCC → `BloodIDM-Setup-0.2.0.exe`, 48,415,832 bytes, exit 0; temp copy then deleted, repo installer untouched):
  - `[Files]` add: `Source: "..\build\BloodIDM-Shell.exe"; DestDir: "{app}"; Flags: ignoreversion`
  - `[Files]` change ui line to exclude shell source: `Source: "..\ui\*"; DestDir: "{app}\ui"; Excludes: "shell,shell\*"; Flags: ignoreversion recursesubdirs createallsubdirs`
  - `[Icons]` change both shortcut `Filename:` from `{app}\BloodIDM.exe` to `{app}\BloodIDM-Shell.exe` (keep `WorkingDir: "{app}"`, icon `{app}\ui\assets\icon.ico`). Keep `..\build\BloodIDM.exe` in `[Files]` — the shell needs the engine beside it.
- Installer size impact: current dist without shell 5.79 MB; with self-contained shell (lzma2) the same iss compiled to 48,415,832 bytes (~46.2 MiB). To shrink, a framework-dependent publish (~small exe) would require the .NET 10 Desktop Runtime on target — not chosen (self-contained avoids a new prerequisite).

## Gaps / honest limits

- **Engine shutdown is terminate, not engine-graceful**: engine has no shutdown RPC/signal handler and no Blood console handler; shell disposes WebView, kills its own child tree, waits ≤5 s, verifies exit, removes stale `api.json`. Engine persists state per change (no loss observed in smoke); a true graceful pause/drain on exit would need an engine API (not allowed in my scope).
- **Ctrl+C** handler is implemented (AttachConsole + SetConsoleCtrlHandler) but not covered by automated smoke (a WinExe has no console unless launched from one). The tested exit path is window-close with `closeToTray=false`, which shares `ExitApplication`/FormClosed/`EngineSession.Stop` with the Ctrl+C handler and tray Exit.
- **Tray interaction** is verified by lifecycle log (`tray-icon-created`) and code; no automated click of the tray context menu (Exit via tray shares the tested Exit path; close-to-tray was tested through a real WM_CLOSE).
- **Screenshots** were captured by CDP and are 108–162 KB each, but this model has no image input, so visual inspection is left to a human/lead; DOM checks (titles, root children, text) passed for all 6 screens.
- **Engine reuse path** (engine already running standalone before the first shell launches → shell attaches without ownership) is implemented and fires only in that scenario; not explicitly smoke-tested (smoke covers owned child + second-shell exit 3).
- **Native test matrix**: not run by me (engine untouched; shared env CRT shim caveat documented in `BLOCKED.md`). UI tests 73/73 pass.
- **Installer**: no direct edit (pmtriage concurrently edits); snippet above was compiled only in a temp directory. Shell source lives under `ui/shell` so the installer must exclude it (snippet). `CHANGELOG`/`STATE.json` not touched (root owns).
- **No git commit/push/tag** performed.

## Files added/changed by plshell

- `ui/shell/BloodIDM.Shell.csproj` (new)
- `ui/shell/Program.cs` (new, ~470 lines: host/tray/bridge/lifecycle only)
- `scripts/shell-build.cmd` (new)
- `scripts/shell-smoke.mjs` (new), `scripts/shell-smoke-win.ps1` (new helper)
- `logs/pl-shell.md` (this file), `logs/pl-shell-smoke.json`, `logs/pl-shell-smoke.log`, `logs/pl-shell-shots/01..06-*.png`
- `.gitignore` (+ `ui/shell/bin/`, `ui/shell/obj/`)
- Built artifact: `build/BloodIDM-Shell.exe` (gitignored `*.exe`)
- Temp validation only (outside repo): `%TEMP%\blood-iss-check\BloodIDM-Setup-0.2.0.exe` from a temp `.iss` copy (deleted); `%TEMP%\blood-shell-pub` publish stage.

## Reproduce

```
cmd /c scripts\shell-build.cmd
node --test ui/tests
node scripts\shell-smoke.mjs
```
