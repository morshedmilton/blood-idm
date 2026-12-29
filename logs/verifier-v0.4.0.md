# Independent verifier — Blood IDM v0.4.0 (final re-audit)

- Date: 2026-12-29 12:25 (Asia/Dhaka). Verifier: verifier-v04 (independent; no product code edited).
- Repo: `<repo>`. Final audited main = **1cfe216** (`add Edge physical context menu pass evidence`, pushed); release tag v0.4.0 annotated `2323f4b` -> currently derefs to **38e3c7d** (one evidence commit behind main; lead retags after this report). No product/installer change: installer remains `d62f14b1` / 6,118,214 B.
- Verdict: **PASS WITH MINOR GAPS — 94.9/100.** Edge physical context-menu click now independently verified on Edge 159 (menu visible dark/readable, OCR found Download with Blood IDM, click -> engine job complete 985,088 B, SHA-256 7451fbbf... matches). Residual items are honest untested paths (fresh profile / no-.NET bootstrap, Firefox physical context-menu click) and documented feature limitations.

## 0. Audit timeline / artifact identity
- Earlier builds (6,118,224 / 31404c9a, 6,118,213 / 04447990) were superseded. Mid-audit retag moved v0.4.0 to 5f7c9ea after a trailing-comma syntax bug in `scripts/windows-search-register.ps1`; final closure commit 23d0bbb moved tag again (annotated 806f320).
- **Round-3 final installer: `dist/BloodIDM-Setup-0.4.0.exe` = 6,118,214 B**, SHA-256 **`d62f14b12adf8e0cb3d77ab197a35b552e41e427fe74f8330295b325ae48eef5`**; inner 6,111,030 B. Verified live: local hash/size, gh asset digest/size, anonymous setup 200 Content-Length 6,118,214, README/release notes/STATE/docs/release-v04/FINAL report all updated to new hash/size.
- Prior builds (6,118,213/04447990, 6,118,206/2e625e90) superseded. `logs/t2-install-v04.md` still shows old 2e625e90 (historical log; `logs/t2-uninstall-fix-v04.md` declares older logs historical).
- Window cap: 6,118,214 < 11,980,000 B and < 10 MB target. PASS.
- **Round-3 bug/fix verified in source:** `installer/bloodidm-v04.iss` line 114 now `SuppressibleMsgBox(..., MB_YESNO or MB_DEFBUTTON2, IDNO)`; prior default IDYES in silent mode deleted user data. Live state: installed at `C:\Program Files\Blood IDM`, old custom dir gone, App Paths/AUMID point to new path, `%LOCALAPPDATA%\BloodIDM` data (`api.json`, `shell.log`, `tmp`, `WebView2`) present.

## 1. T2 installer (24.5/25)
- **Final d62f14b1 installed (round 3):** `logs/t6-install-final-v04.json` records installer=6118214/`d62f14b1...`, innerBytes 6111030, **filesMatch=true**; installed engine/NMH/shell/loader/searchScript all match final build inputs (search script 5076542d... == repo). Live installed `C:\Program Files\Blood IDM` script hash == 5076542d.
- T5 `-LaunchTest` 19/19 PASS pre-uninstall and post-reinstall (`logs/t6-install-final-v04.md`, tester-e2e updated to final d62f14b1 hash); independent no-launch rerun 19/19 PASS.
- Framework-dependent .NET 10 host + system Evergreen WebView2; no runtime bundled (ADR 0005 Path C after 3 genuine native-toolchain failures in `logs/t2-native-attempts.md`).
- Final wrapper install verified on d62f14b1 (`logs/t2-uninstall-fix-v04.md`, `logs/t6-install-final-v04.md`): elevated shell, `dist/BloodIDM-Setup-0.4.0.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP-` -> **exit 0**; installed script 5076542d... == repo; T5 `-LaunchTest` 19/19 PASS (launch pids 25796 / 35680 / 37244, window Blood IDM). Wrapper reinstall completed directly. `/LOG=` wrapper arg exits 1 without log (documented quirk).
- **Round-3 uninstall/reinstall (verified):** `logs/t2-uninstall-fix-v04.md` + `logs/t6-install-final-v04.md` + `logs/t6-final-uninstall-reinstall.json`: wrapper + inner install exit 0; T5 `-LaunchTest` 19/19 PASS pre/post; silent uninstall exit 0 preserving tmp/WebView2/api.json/shell.log + marker (file count 206->206, marker SHA same), removing app dir/shortcuts/AppPaths/AUMID; wrapper reinstall completed directly; installed hashes match build inputs. Live check confirmed C:\Program Files install, D: old dir gone, data dir intact.
- Minor evidence anomaly: `logs/t6-install-final-v04.json` top-level `removed` flags false and registry snapshot shows old custom path while live state/markdown show new default dir and removal — harness path-mix artifact, not product failure (live state verified).
- Deductions (0.5/25): fresh Windows profile / no-.NET-10 machine and `ensure-dotnet10.ps1` bootstrap path remain untested.

## 2. T0 (5/5)
- `logs/t0-reverify-v04.md`: v0.3.0/v0.2.0 draft=false, 7/6 assets, digests match GitHub/report/STATE/local, anonymous 200/206, 12/12 matrix + verifier-v0.3.0 real; 3 doc-only items flagged. Consistent.

## 3. T1 extension (25/30)
- T1a (12/12): `logs/t1a-auto-takeover.md` + fixtures: Chrome 9/9, Edge 2/2, Firefox G3 3/3 (matrix step 11 PASS), cold-start engine auto-start PASS; SHA matches.
- T1b (7.5/8): always-enabled menu, 6 contexts, queue fallback, unit/API tests; headed Chrome physical click `logs/t6-menu-repro.json` a3_menu_click -> engine job 985,088 B complete; **Edge physical click now PASS** (`logs/t6-edge-menu.json`, `logs/t1b-edge-menu.md`, script `scripts/tester-menu-edge.mjs`, screenshots `logs/tester-shots-edge/`): Edge 159.0.4402.78 InPrivate + --disable-sync, popup Connected, physical right-click OCR menu item, physical click -> engine job complete 985,088 B, file SHA 7451fbbf... == expected; HKCU Edge NMH key restored (matchesPrevious true), pre-existing engine pid 39080 untouched. Real Firefox physical context-menu click still not exercised (takeover G3 3/3 + menu unit/API only) — 0.5 deduction remains for that.
- T1c (6/10): Chrome overlay + honest live YouTube SABR notice + fixture 360p download 788,493 B ffprobe h264+aac; generic video download pass; Edge live YouTube + generic pass, fixture CDP interception fail. Live YouTube direct download unavailable on test network (SABR-only); 4K/1440p not offered (no muxer); Firefox overlay runtime incomplete. All documented honestly in release notes/KNOWN-LIMITATIONS.

## 4. T3 logo (10/10)
- `assets/logo/verify_assets.py` (bundled Python with numpy): ALL CHECKS PASS; master sha 0444de1e...534c; proof montage `docs/screenshots/logo-proof.png` exists; UI/ext copies byte-identical; docs read. System python lacks numpy (minor env prerequisite).

## 5. T4 comparison/humanize (15/15)
- Measured numbers in README/release notes match `docs/comparison-v04.md` + `logs/t4-comparison.md` raw JSON (Blood 1.00/3.94/3.94; IDM 1.00/6.87/8.28; FDM defaults 13.68 MiB/s, 16 concurrent; RAM 8.7–10.7 vs 41.5–53.3 vs 268.8–293.9; startup 59 ms vs 685 ms). FDM 1/8/16/startup explicitly not measured. **Stale FDM top note resolved:** line 9 now points to the FDM defaults run later in the same log; 1/8/16 and startup rows marked not measured.

## 6. T5 Windows Search (3/3)
- Independent no-launch run: 19/19 PASS. Final install log: `-LaunchTest` 19/19 PASS with pid/window evidence. App Paths, AUMID BloodIDM.App, Start Menu shortcut target/icon/keywords/index verified.

## 7. T6 tester (3.9/4)
- `logs/tester-e2e-v04.md` + `logs/t6-install-final-v04.md/.json` updated to final 2e625e90; Chrome E2E 6/6 (cold click jq 985,088 SHA 7451fbbf; gh zip 13,149,392 SHA da7eaeb2; mp4 1,128,375 SHA 0cd83d94; toggle OFF; exclusion; cookie+referer), headed menu click, overlay Chrome fixture, install/launch/RAM, T5, matrix. Evidence JSON/pngs exist.
- Round-3 tester evidence (commit 515de22/c0734bf): installed hashes match, T5 19/19 pre/post, silent uninstall file count 206->206 + marker SHA preserved, wrapper reinstall completed directly, `logs/t6-final-uninstall-reinstall.json` present. Uninstall gap CLOSED.
- Edge physical context-menu flow now independently verified (`logs/t6-edge-menu.json`, pass=true/menuVisible=true/jobCreated=true/jobState=complete, SHA match) — Edge menu gap closed. Deductions (0.1/4): full Edge E2E (all flows) still not rerun; fresh Windows profile not run; live YouTube limited.

## 8. Build matrix
`logs/full-matrix.md`: PASS 12/12, 411.7 s — check; native 153/153; nmh 36/36; UI 73/73; ext 100/100; lint clean; build; spike 12/12; fuzz 4/4; ACL PASS; Firefox runtime 5/5; pd-gate PASS 229.9 s.

## 9. T7 release + verifier (8/8)
- `gh release view v0.4.0`: draft=false, 7 assets; Setup 6,118,214 digest `d62f14b1...`; other 6 assets unchanged (engine b864910d, NMH 43dcef0d, shell 64168b19, Chrome/Edge 6d2a1988, Firefox c7ee1a58). Tag v0.4.0 annotated 2323f4b -> currently 38e3c7d; main 1cfe216 is one evidence commit ahead (Edge menu evidence), lead retags after this report.
- Anonymous tag page 200, setup HEAD 200 Content-Length 6,118,214; other 6 assets verified 200/206 exact sizes earlier (unchanged).
- `logs/release-v04.md` + `logs/FINAL-REPORT-v0.4.0.md` exist and are in tag v0.4.0; `logs/verifier-v0.4.0.md` in tag is the prior 94.25 version until this cleanup commit is pushed/retagged.
- `node tools/check-local-paths.mjs`: **OK — no local machine paths in tracked files.** Secret grep: only pre-existing TLS test fixture key.
- Docs current: FINAL-REPORT, release notes, STATE cite 94.25; this report is 94.9 final due to new Edge menu evidence (lead to update docs + retag). T4 line 9 fixed. Untracked scratch still present locally (IH-005).

## 10. Honest scorecard (final)
| Task | Weight | Score | Note |
|---|---:|---:|---|
| T0 re-verify | 5 | 5 | digests + anon consistent |
| T1a auto-takeover | 12 | 12 | Chrome 9/9, Edge 2/2, Firefox 3/3, cold start PASS |
| T1b context menu | 8 | 7.5 | Chrome + Edge physical click PASS; Firefox physical click not exercised (unit/API only) |
| T1c overlay/YouTube/any-site | 10 | 6 | fixture/generic work; live YouTube SABR-only; no 4K muxer; Firefox overlay incomplete; Edge fixture CDP fail |
| T2 installer | 25 | 24.5 | size 6,118,214 d62f14b1 + wrapper/inner install, T5 19/19, safe silent uninstall, reinstall PASS; fresh-profile/no-.NET/ensure-dotnet untested |
| T3 logo | 10 | 10 | verify_assets ALL PASS; proof montage |
| T4 comparison/humanize | 15 | 15 | numbers match raw log; stale FDM top note fixed |
| T5 Windows Search | 3 | 3 | 19/19 PASS incl. -LaunchTest |
| T6 tester E2E | 4 | 3.9 | Chrome E2E 6/6, Edge physical menu click PASS, final install/T5/uninstall/reinstall evidence; no full Edge E2E; no fresh profile |
| T7 release+verifier | 8 | 8 | release live, tag==main, logs present, gate OK, docs updated |
| **Total** | **100** | **94.9** | **PASS WITH MINOR GAPS** |

## 11. Residual gaps (non-blocking; all documented)
1. Fresh Windows profile / no-.NET-10 machine untested; `ensure-dotnet10.ps1` bootstrap untested; wrapper `/LOG=` quirk documented; minor JSON harness path-mix noted above (uninstall/reinstall itself verified live and in md/json counts).
2. Live YouTube SABR-only (no direct URL on test network), 4K/1440p muxer absent (video-only high-res omitted), Firefox overlay runtime not completed, Edge deterministic fixture CDP failed; physical context-menu click tested Chrome + Edge only (Firefox unit/API).
3. IH-003 (download.add folder -> E_INTERNAL) and IH-004 (repo nmh registry.json missing Edge key) open low-priority; untracked scratch folders remain local only (IH-005).
4. Cosmetic: docs cite 94.25 while this Edge evidence raises the score to 94.9; tag one evidence commit behind main pending lead retag; system python needs numpy for verify_assets.py.

## 12. Commands run (final pass)
- `git log --oneline -2`; `git ls-remote origin refs/heads/main refs/tags/v0.4.0 'refs/tags/v0.4.0^{}'` -> main 1cfe216 / tag 2323f4b -> 38e3c7d (one evidence commit behind).
- `node tools/check-local-paths.mjs` -> OK; `gh release view v0.4.0` -> draft false, 7 assets, Setup 6,118,214 sha `d62f14b1...`; `curl -I -L` setup -> 200 Content-Length 6118214; tag page 200.
- `logs/t6-edge-menu.json` -> pass=true, menuVisible=true, jobCreated=true, jobState=complete, 985,088 B, fileSha256 7451fbbf... == expected; HKCU Edge NMH key restored (matchesPrevious true); pre-existing engine pid 39080 untouched.
- `git ls-tree -r --name-only v0.4.0 | grep release-v04/FINAL-REPORT/verifier-v0.4` -> present.
- Read `logs/t6-edge-menu.json`, `logs/t1b-edge-menu.md`, `scripts/tester-menu-edge.mjs`; screenshots `logs/tester-shots-edge/menu-after-popup-ready.png` + crop exist; installer unchanged d62f14b1 / 6,118,214 B; logo/matrix results carried from earlier verified runs (unchanged).

---
Report written by verifier-v04. Product code untouched.
