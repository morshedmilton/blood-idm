# T2 — Installer v0.4.0 build + size evidence (size-team)

Date: 2026-12-29. Machine: Windows 11 Pro (10.0.26300), x64.

## Final artifacts (measured)
- `dist\BloodIDM-Setup-0.4.0.exe` — **6,118,206 bytes (5.83 MiB)** — SHA-256 `2e625e90ab4c62887f35dfaceec8813d2faf6f501a7206d9eb0c1498ea02f17c`
  - Hard cap: < 11,980,000 B (11.98 MB). **PASS** (51% of cap).
  - Target: < 10 MB. **PASS**.
- Inner Inno installer `build\BloodIDM-Setup-0.4.0-inner.exe` — 6,111,022 B (LZMA2/ultra64 solid).
- Host `build\host-v04\BloodIDM-Shell.exe` — 1,995,051 B — SHA-256 `64168B19E3DEF1D4E4F9727823D5DF9E175937F31BE15CDF8703E40E35917D50`.
- `build\host-v04\WebView2Loader.dll` — 195,440 B — SHA-256 `DD047A017443D2464760E48A135908E95A87D4B2A08E12E2B60CE54D94596044`.
- Engine `build\BloodIDM.exe` — 2,621,440 B (v0.2/v0.3 build reused).
- NMH `build\blood-nmh-v04.exe` — 753,664 B — SHA-256 `43DCEF0D13618B254F156FF1251A2BBB0B2AA4D753CCC36EA4119D80A0A6C30C` (engine.start build, commit e4139c3).

## What was removed vs v0.3
- .NET 10 self-contained single-file shell (50,114,779 B) -> framework-dependent single-file (1,995,051 B).
- WebView2 Fixed Version runtime (~150 MB staged under build\wv2-v03) -> system Evergreen WebView2 via WebView2Loader.dll.
- `installer\bloodidm-v03.iss` + `scripts\install-build-v03.ps1` superseded by `installer\bloodidm-v04.iss` + `scripts\install-build-v04.ps1`.

## Build command
`powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-build-v04.ps1`
-> runs ISCC.exe on installer\bloodidm-v04.iss, then wraps inner with installer\setup-wrapper.exe (BIDMSET1 footer) into dist\BloodIDM-Setup-0.4.0.exe.
Script enforces the size cap (throws if >= 11,980,000 B).

## Silent flags / uninstall
- Wrapper maps `/S` and `/quiet` to Inno silent install (same mechanism as v0.2/v0.3, logs\install-smoke-fresh.md).
- Uninstall: taskkill host+engine, optional user-data delete prompt (same as v0.3).
- Clean uninstall: uninsdeletekey/uninsdeletevalue on all registry entries (NMH Chrome/Edge/Firefox, App Paths, AUMID, Run autostart).

## Notes
- Host verified running before packaging: logs\v04-host-test.log shows engine ready + acrylic + UI navigation (05:47).
- Fresh-profile install/launch/uninstall test: lead-owned follow-up (see logs\t5-integration-v04.md handoff note).


## Final pre-release artifact (after ext-takeover + overlay merges)
- dist\BloodIDM-Setup-0.4.0.exe: **6,118,206 B (5.83 MiB)**; SHA-256 `2e625e90ab4c62887f35dfaceec8813d2faf6f501a7206d9eb0c1498ea02f17c`; inner 6,111,022 B.
- README.md is intentionally not packaged into the installer, so README/release-notes edits do not change this hash. Final release hash is re-recorded in docs/release-notes-v0.4.0.md after the final build.
- Earlier build values 6,115,939 B / `dda18a71...` and 6,125,404 B / `f1051d04...` were pre-merge candidates; this final value supersedes them.
