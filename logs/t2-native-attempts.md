# T2 — Native host attempts (v0.4.0, size-team)

Date: 2026-12-29. Machine: Windows 11 Pro (10.0.26300), x64.
Prompt order: no bundled runtime; smallest viable host; installer HARD < 11.98 MB.

Three distinct native attempts (Path B), all blocked by the toolchain on this machine:

## Attempt 1 — Rust native Win32 host (x86_64-pc-windows-msvc)
- rustc 1.100.1 installed; target x86_64-pc-windows-msvc present.
- `rustc hello.rs` FAILS: `error: linker link.exe not found`.
- Cause: no MSVC C++ Build Tools. `C:\Program Files (x86)\Microsoft Visual Studio\18\BuildTools` has MSBuild but no `VC\` tools directory (no cl.exe/link.exe anywhere; verified via full search).
- No vcruntime/msvcrt import libs on disk to substitute (only the tiny repo crt-shim used for the Blood toolchain probe).

## Attempt 2 — Rust target x86_64-pc-windows-gnu
- `rustup target add x86_64-pc-windows-gnu` attempted; download timed out (no reliable link), target not installed.
- Even with the target, the gnu target needs the Rust gnu std/static libs, which are only fetched with the same download; without them no link step is possible.

## Attempt 3 — C++/Win32 host with LLVM clang-cl + lld-link
- LLVM 23 present (`C:\Program Files\LLVM\bin\clang-cl.exe`, `lld-link.exe`).
- `clang-cl t.c /link /NODEFAULTLIB /SUBSYSTEM:WINDOWS` FAILS: `lld-link: error: <root>: undefined symbol: mainCRTStartup` (no CRT/entry object on this machine; Windows SDK provides no MSVC CRT).
- The repo crt-shim (`tools/crt-shim`) covers only the Blood toolchain probe subset (printf/snprintf/TLS stubs), not a full GUI CRT for a WebView2 host.

## Decision
Native Path B is not buildable on this machine. Path C (framework-dependent .NET host, no bundled runtime) is used: `build\host-v04\BloodIDM-Shell.exe` (1,995,051 B) + `WebView2Loader.dll` (195,440 B), framework-dependent net10-windows, single-file, NO runtime bundled. A `ensure-dotnet10.ps1` bootstrapper runs at install if the runtime is genuinely missing.

See `logs/t2-install-v04.md` for the installer evidence and `docs/adr/0005-slim-shell-host.md` for the decision record.
