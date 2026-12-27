# Blood IDM v0.2 workflow report — 2026-12-27

## Gates
| Gate | Status | Evidence |
|---|---|---|
| PJ TLS | partial | `d74ddfa`; `blood check` ok; `blood test engine` 105/105 native (with local CRT shim); `logs/pj-engine-tests.md`; `logs/pj-realworld.md` (2 HTTPS URLs, SHA-256 matched). Missing: TLS leg of `scripts/pd-gate.cmd` (1 GiB/16 parts/resume/pause/speed cap) and a 3rd real URL. |
| P2 triage | done (as recorded) | `2445ef2`; `logs/p2-triage.md`; H-03/H-07/H-09 fixed, H-04/H-05/H-06 WONTFIX, H-08 delegated. Native 105/105 with the shim. |
| Benchmark | partial | `logs/bench.md`: 1 GiB HTTP, 16 conns 3.02 s / 339.3 MiB/s / 9.8 MiB peak vs 1 conn 3.05 s / 335.5 MiB/s / 8.9 MiB; used pre-existing `build/BloodIDM.exe` (before triage/TLS edits), HTTPS leg not run. |
| PK browser E2E | not done | Needs real Chrome extension load + 20-site matrix; no Chrome installed; Firefox absent. |
| PL WebView2 shell | not done | No C++ desktop workload/MSVC x64 libs; clang-only link shim exists. |
| PM release v0.2.0 | not done | No CHANGELOG v0.2.0 entry, tag, installer rebuild, AV scan, or draft release. Owner-only publish reserved. |

## Commits pushed to origin/main
- `d74ddfa` add TLS support for HTTPS downloads
- `2445ef2` fix P2 security and host issues
- `c43904f` add v0.2 docs and watchguard script

## Environment notes
- Blood binary is 0.0.25; `blood pkg update` + `blood pkg fetch` moved tls/tls.io lock to v0.0.25 (commit 427981f4d5a5).
- Native link works only with the local temp CRT shim (`%TEMP%\blood-msvc-shim` + Windows SDK libs in LIB/INCLUDE); default `blood test` fails without MSVC libs.
- Temp dirs `.wg-tmp-test/`, `.wg-tmp-test2/`, `.workflow/`, `logs/pk-nmh-test.raw.txt` remain untracked.

## Owner actions
1. Install Visual Studio C++ desktop workload (or wire the CRT shim into CI/native.cmd) and real Chrome/Playwright for PK.
2. Run the TLS fixture leg of `scripts/pd-gate.cmd` and a 3rd public HTTPS URL to close PJ.
3. PL/PM as above; publish release only when owner clicks.
