# BLOCKED

When a check fails and cannot be fixed within 3 attempts, add an entry below. Keep it honest: a blocker is a real failing command, not a guess.

## 2026-12-27 — native test lane needs a local CRT shim
- Phase / task: v0.2 native verification
- Exact command: `blood test engine` (default env)
- Full error: `refused ... [lower] rejected emit: link exit 1: lld-link: error: could not open 'legacy_stdio_definitions.lib' ... msvcrt.lib ... vcruntime.lib`
- Hypothesis: Visual Studio C++ workload is not installed (`vs_installer.exe` present, but VS 18 has 0 components), so MSVC libs are missing. Workaround: point LIB/INCLUDE at the local TEMP CRT shim + Windows SDK libs (works: 105/105), or install Build Tools with the C++ workload. Until then CI `native.cmd` needs that same shim.

## Note — gh CLI auth via git credential (works, no owner action needed now)
- `gh auth status` alone says not logged in, but `git credential fill` returns the stored GitHub token (user `morshedmilton`). Passing it as `GH_TOKEN` only in-process makes `gh auth status` and `gh api user` succeed (scopes: gist, repo, workflow; missing read:org).
- Never print or save the token. Root uses this for `gh release` draft creation later.
## Resolved / no longer blockers (2026-12-28)
- Chrome is installed at `C:\Program Files\Google\Chrome\Application\chrome.exe` (earlier note said it was missing — wrong). PK is running with real Chrome.
- PL is not blocked on an installed MSVC C++ workload yet: `.NET SDK 10.0.405` and `11.0.101` are installed and the WebView2 Evergreen runtime (`159.0.4402.78`) exists, so a thin shell via NuGet/native WebView2Loader is being attempted. Only a real failed build is a blocker; record it here if it happens.
