# ADR 0005 — Slim shell host (v0.4.0): framework-dependent, no bundled runtime

Status: accepted (size-team, 2026-12-29; installer packaging handed to lead).
Supersedes: ADR 0003 (.NET exception) for the shell — the shell remains .NET but is now
framework-dependent (no runtime bundled), which retires the 'bundle everything' trade-off.

## Decision
The desktop shell (`BloodIDM-Shell.exe`) is a .NET 10 WinForms + WebView2 host published as a
framework-dependent single file (1,995,051 bytes). No .NET runtime and no WebView2 Fixed
Version runtime is bundled. The system Evergreen WebView2 (shipped with Edge on Windows
10/11) is used. `WebView2Loader.dll` (195,440 bytes) ships next to the host.

## Why
- Owner size order (v0.4 prompt §0.2): installer MUST be < 11.98 MB; bundling .NET +
  WebView2 Fixed Version is FORBIDDEN. v0.3 shipped 350 MB (334 MiB) — unacceptable.
- Native Path B (Rust/C++ Win32 host) is not buildable on the build machine: no MSVC
  linker, no Rust gnu target libs, no full CRT for lld-link (3 attempts logged in
  logs/t2-native-attempts.md).
- Framework-dependent host keeps the existing glass UI, tray, engine lifecycle and NMH
  behaviour with zero UI rewrite, and the engine (2.6 MB) + NMH (0.75 MB) + UI + ext
  compress into a 6.1 MB installer — well under the 11.98 MB cap and under the 10 MB target.

## Consequences
- Install requires the .NET 10 Desktop Runtime. `scripts\ensure-dotnet10.ps1` runs at
  install time and bootstraps it only if genuinely missing (graceful, zero-error path).
- Fresh-profile tests must state this .NET dependency honestly (see docs/install-v04.md).
- WebView2 runtime dependency: Evergreen system runtime; bootstrapper not bundled.
- T5 wiring (AUMID `BloodIDM.App`, App Paths `BloodIDM.exe`, Start Menu shortcut with
  keywords) is applied by the installer via app-team scripts.
