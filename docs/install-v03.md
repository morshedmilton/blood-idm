# Installer v0.3.0 — self-contained setup

Installer artifact: `dist/BloodIDM-Setup-0.3.0.exe` (built alongside the untouched v0.2.0 artifacts).
Rebuild: `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install-build-v03.ps1`.
Fresh-profile evidence: [logs/install-fresh-v03.md](../logs/install-fresh-v03.md).

## v0.3.0 artifacts (SHA-256, 2026-12-29)

| Artifact | Bytes | SHA-256 |
|---|---|---|
| `dist/BloodIDM-Setup-0.3.0.exe` | 350,238,672 | `9f8d6868af9ba41c4e70c1851105d34e326bfbfef4082e428cc52bed4933ff3a` |
| `build/BloodIDM-Setup-0.3.0-inner.exe` (embedded Inno installer) | 350,231,488 | — |
| `build/BloodIDM-Shell-v03.exe` (staged shell: self-contained .NET 10 + DWM glass + fixed-WebView2 lookup + `--minimized`) | 50,114,779 | `8ff1d713aa235c4eca2106e6f59f6a3ccca9218ba65eb995581679e381eedc58` |

Bundled engine `BloodIDM.exe` = build hash `b864910d...`; NMH `blood-nmh.exe` = `1312919b...`; WebView2 Fixed Version 159.0.4402.78 (x64, official Microsoft cab, trimmed to en-US/en-GB locales).

## What is bundled (no internet, no pre-installed runtimes)

- Blood engine (`BloodIDM.exe`), native messaging host (`blood-nmh.exe`).
- Desktop shell (`BloodIDM-Shell.exe`): .NET 10 WinForms host, published **self-contained single-file** (`PublishSingleFile`, `IncludeNativeLibrariesForSelfExtract`, no separate .NET install needed).
- **WebView2 Fixed Version runtime 159.0.4402.78 (x64)** under `{app}\webview2` (official Microsoft fixed-version cab, trimmed to `en-US`/`en-GB` locales). The shell passes that folder to `CoreWebView2Environment.CreateAsync`; it never needs the Evergreen runtime.
- Glass UI (`ui/`), Chrome/Firefox extension builds (`ext/`), README, LICENSE, brand icon.
- Inno Setup 6 installer inner exe is embedded in a tiny native wrapper (`installer/setup-wrapper.c`, freestanding clang-cl/lld build, 7 KB) that is the outer exe.

## Silent flags

- `/S` and `/quiet` (also `-S`, `-quiet`, `--quiet`) are mapped by the wrapper to Inno Setup's `/VERYSILENT /SUPPRESSMSGBOXES /NORESTART`; other arguments pass through unchanged (e.g. `/LOG=path`, `/DIR=path`, `/TASKS=autostart`).
- Exit code is the inner installer's exit code (0 = success); a cancelled UAC prompt returns 1223; wrapper errors return 2; the embedded inner exe is extracted to `%TEMP%` and deleted after the run.
- Native Inno flags (`/VERYSILENT`, `/SILENT`, `/SUPPRESSMSGBOXES`) still work when passed directly.

## Shortcuts, auto-start, uninstall

- Start-menu + public-desktop shortcuts point at `{app}\BloodIDM-Shell.exe` (brand icon).
- Optional auto-start: GUI task "Start Blood IDM when I sign in (minimized to tray)" (unchecked by default) or `/TASKS=autostart`. Writes `HKCU\Software\Microsoft\Windows\CurrentVersion\Run\BloodIDM` = `"<app>\BloodIDM-Shell.exe" --minimized`; the shell starts hidden in the tray (`--minimized`/`--tray`).
- Uninstall (silent `/VERYSILENT /SUPPRESSMSGBOXES` or GUI): stops the shell/engine, removes the app dir (including the WebView2 fixed runtime), shortcuts, HKCU native-messaging host keys, the Run value, the uninstall key, and the user data dir `%LOCALAPPDATA%\BloodIDM`. The GUI asks before deleting user data (default Yes); silent uninstall deletes it.
- Native messaging host manifests are rewritten at install time with the installed `blood-nmh.exe` path; registry entries point to them for Chrome, Firefox and Microsoft Edge (`HKCU\Software\Microsoft\Edge\NativeMessagingHosts\com.bloodidm.nmh` -> the Chrome manifest).

## Verification

- Self-contained install test (`scripts/install-fresh-v03.ps1`, current admin profile with a fresh empty `LOCALAPPDATA`, `DOTNET_ROOT` pointing at a nonexistent path and `DOTNET_MULTILEVEL_LOOKUP=0`; temporary local user creation via `New-LocalUser` was rejected by the harness auto-review): `/S` install → required files/hashes → shortcuts/registry (Chrome, Firefox, Edge) → launch glass shell with bundled fixed WebView2 runtime (`runtime=fixed version=159.0.4402.78`, DWM acrylic, msedgewebview2 processes under `{app}\webview2`) → real HTTPS download via engine RPC (11358/11358 bytes, SHA-256 match against the live URL) → graceful exit → silent uninstall clean (app dir, data dir, shortcuts, HKCU keys, Run value, no processes) → `/quiet /TASKS=autostart` install → Run value check → silent uninstall clean. All checks PASS: logs/install-fresh-v03.md.
- Hash + build log: `logs/install-build-v03.meta.md` (kept; raw build log with local paths is gitignored).

## Honest limitations

- Unsigned: SmartScreen may show "Windows protected your PC" → More info → Run anyway; verify SHA-256 against the release notes/README.
- The host has shared HKLM .NET 10 and Evergreen WebView2 runtimes; the fresh test profile has no per-user runtimes. Isolation is proven by the `runtime=fixed` shell log line and `msedgewebview2.exe` process paths under `{app}\webview2`, not by a clean VM. No new-Windows-user fresh-profile or clean-VM test was performed (New-LocalUser blocked by the harness auto-review).
- Installer is large (~350 MB) because the complete WebView2 Fixed Version runtime is bundled; fixed runtime updates require a new Blood IDM installer.
- WebView2 fixed runtime is trimmed to en-US/en-GB locales; other system locales fall back to en-US.
- Per-machine install requires admin (UAC). Native messaging host keys and auto-start are per installing user (HKCU).
- `build\BloodIDM-Shell-v03.exe` is the staged shell used by the installer (renamed because a running test instance locked `build\BloodIDM-Shell.exe`); the installed file is `BloodIDM-Shell.exe`.
