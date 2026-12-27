# BLOCKED

When a check fails and cannot be fixed within 3 attempts, add an entry below.

Format per entry:

```
## <date> — <short title>
- Phase / task: <e.g. P0 setup>
- Exact command: `<command>`
- Full error: `<output>`
- Hypothesis: <what we think is wrong and what to try next>
```

## 2026-12-27 — native test lane needs a local CRT shim
- Phase / task: v0.2 native verification
- Exact command: `blood test engine` (default env)
- Full error: `refused ... [lower] rejected emit: link exit 1: lld-link: error: could not open 'legacy_stdio_definitions.lib' ... msvcrt.lib ... vcruntime.lib`
- Hypothesis: Visual Studio C++ workload is not installed (`vs_installer.exe` present, but VS 18 has 0 components), so MSVC libs are missing. Fix: point LIB/INCLUDE at the local TEMP CRT shim + Windows SDK libs (works: 105/105), or install Build Tools with the C++ workload. Until then CI `native.cmd` needs that same shim.

## 2026-12-27 — no real Chrome / C++ desktop workload for PK and PL
- Phase / task: PK browser matrix, PL WebView2 shell
- Exact command: `build engine.app.main` (works), C++/WebView2 build (fails)
- Full error: missing MSVC CRT libs; `vswhere` shows 0 components in the installed VS 18
- Hypothesis: owner must install VS Build Tools (C++ desktop) and/or Chrome/Playwright before PK/PL gates can run for real.
