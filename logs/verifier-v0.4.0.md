# Independent verifier — Blood IDM v0.4.0

- Date: 2026-12-29 (Asia/Dhaka). Verifier: verifier-v04 (independent; no product code edited).
- Repo: E:\! Don't Sleep\Blood IDM. Audited local HEAD d421db3 (`update tester install log with final installer hash 04447990`); release tag v0.4.0 -> f6601d3 == origin/main.
- Verdict: **PASS WITH GAPS — 83.5/100.** Installer cap, logo, matrix, T5 and GitHub release are real and independently re-checked. Remaining gaps are documentation truth, path-gate hygiene, installer script drift and untested fresh-profile/.NET path (see Blockers).

## 1. Final installer (T2) — PASS core, gap on contents
- `dist/BloodIDM-Setup-0.4.0.exe` measured: **6,118,213 bytes** (< 11,980,000 cap, < 10 MB target), SHA-256 `044479909aa4fddaec8682abfdfc6ed18ebb3efb0b824dbb83d80c947192d6ce` — exact match to required value and GitHub asset.
- Tester markdown `logs/tester-e2e-v04.md` / `logs/t6-install-final-v04.md` still name prior artifact 6,118,224 B / `31404c9a...`; latest JSON `logs/t6-install-final-v04.json` (commit d421db3) tests final `0444799...`.
- **GAP:** `logs/t6-install-final-v04.json` has filesMatch:false, installDetected:false, wrapperExit:null, launch:null. Cause is installedSearchScript 5beb52ce... (9,954 B, mtime 05:25) vs repo script c951cdfc... (10,516 B, 17:17). Installed engine/NMH/shell/WebView2Loader hashes do match; extSame=true; T5 output 19/19 PASS. `logs/t5-integration-v04.md` itself notes dist packaged the older e5c9e0c script.
- Installed files on D:\Softwares\Blood IDM verified live: engine 2,621,440 (b864910d...), NMH 753,664 (43dcef0d...), shell 1,995,051 (64168b19...), WebView2Loader 195,440 (dd047a01...), scripts/windows-search-register.ps1 = 5beb52ce... != repo c951cdfc.
- ADR 0005 is `docs/adr/0005-slim-shell-host.md` (not the two filenames in the briefing): framework-dependent .NET 10 WinForms/WebView2 host (Path C after 3 logged native attempts in `logs/t2-native-attempts.md`); no .NET runtime and no WebView2 Fixed Version bundled; `ensure-dotnet10.ps1` bootstraps only if missing. Fresh-profile / no-.NET / uninstall cycle NOT tested; release notes state this honestly.

## 2. T0 — re-verify v0.3.0 (5/5)
- `logs/t0-reverify-v04.md` read: v0.3.0/v0.2.0 draft=false, 7/6 assets, all digests matched GitHub vs report vs STATE vs local; anonymous 200/206; 12/12 matrix + verifier-v0.3.0 real; 3 doc-only discrepancies flagged. Independently consistent with current state; no mismatch found.

## 3. T1 — extension (25/30)
- T1a (12/12): `logs/t1a-auto-takeover.md` + `ext/fixtures/t1-browser-results.json`: Chrome 9/9 rows PASS (engine jobs complete, SHA-256 matches reference, toggle OFF, site exclusion, menus present-enabled); Edge 2/2 (real Edge 159); Firefox G3 3/3 with SHA matches (matrix step 11 also PASS); cold-start engine auto-start PASS (`t1-cold-start-results.json`).
- T1b (7/8): `logs/t1b-contextmenu.md`; menus created enabled:true, always-on contexts, queue fallback; unit/background tests; headed Chrome physical click `logs/t6-menu-repro.json` a3_menu_click -> job 1 complete 985,088 B (jq-windows-amd64.exe) matches; `docs/ISSUE-HUNT.md` IH-006 records older harness OCR failure (now superseded by headed run). Real Firefox/Edge context-menu click NOT exercised (unit/API only).
- T1c (6/10): Chrome overlay + live YouTube menu (honest SABR notice, no fake MP3/4K) + fixture 360p download 788,493 B matches, ffprobe h264+aac; generic w3schools video download matches; Edge live YouTube + generic download pass, but deterministic edge fixture CDP interception failed. **Live YouTube direct download does not work on the test network (SABR-only)**; 4K/1440p not offered (no muxer — documented); **Firefox overlay runtime pass incomplete**; all limitations recorded in `docs/KNOWN-LIMITATIONS.md` and release notes (not overstated).

## 4. T2 — installer size (19/25)
- PASS: 6,118,213 B; wrapper/inner build script enforces < 11,980,000; LZMA2 solid; host 1,995,051 + Loader 195,440 + engine 2,621,440 + NMH 753,664 + UI/ext/icons; no .NET/WebView2 runtime bundled.
- Deductions: fresh-profile zero-error install not run (in-place over existing install only; install exit code not captured); ensure-dotnet10.ps1 path untested; stale search script in final installer (filesMatch:false); Path C selected instead of prompt's primary native Path B (justified by 3 genuine toolchain failures; ADR records it).

## 5. T3 — logo unification (10/10)
- `assets/logo/verify_assets.py` run with bundled Python (has numpy): **ALL CHECKS PASS** (icon 16..1024, ICO frames, byte-identical UI/ext copies, banner red/blue pixel counts, master sha 0444de1e6628a6bce952a137e7300eb96d9dbc35bd98ff07d915d017a0ab534c, proof montage `docs/screenshots/logo-proof.png` exists). Default system `python` fails ModuleNotFoundError: numpy — prerequisite not documented in doc's command line (minor). `docs/logo-unification.md` read: master = owner in-app logo, surfaces table, removed old no-globe set.

## 6. T4 — README comparison + humanizer (14/15)
- `docs/comparison-v04.md` (21,549 B) + `logs/t4-comparison.md` raw JSON: Blood 1.00 / 3.94 / 3.94 MiB/s; IDM 1.00 / 6.87 / 8.28; FDM defaults 13.68 MiB/s, 16 concurrent; RAM idle/peak Blood 8.73/9.24–10.72, IDM 41.51/48.51–53.29, FDM 268.76/293.90; startup Blood 59 ms median vs IDM 685 ms; installer sizes IDM 12,565,904 B, FDM 54,556,344 B. README/release-notes table numbers match measured log (FDM defaults only, 1/8/16 rows explicitly not measured).
- Minor: top note of `logs/t4-comparison.md` (line 9) still says FDM not installed while FDM run is at line 894+; line 35 says 'v0.4.0 pending T2' though measured elsewhere. `docs/humanize-v04.md` exists. Deduct 1 for stale raw-log notes.

## 7. T5 — Windows Search (3/3)
- Independently ran `powershell -File scripts/windows-search-test.ps1 -Scope AllUsers` (no launch): RESULT 0 failure(s). 19/19 PASS incl. App Paths, AUMID BloodIDM.App, Start Menu shortcut target/icon/keywords, Get-StartApps, search index, tokens blood idm/bloodidm. Launch test PASS recorded in tester install JSON (pid window Blood IDM); `logs/t5-integration-v04.md`, `docs/t5-windows-search.md`. Note installer embeds older register script (see Blockers) but normal-env install test passed.

## 8. T6 — independent tester (2.5/4)
- `logs/tester-e2e-v04.md`: Chrome E2E 6/6 PASS (cold click jq.exe 985,088 B SHA 7451fbbf; gh zip 13,149,392 SHA da7eaeb2; mp4 1,128,375 SHA 0cd83d94; toggle OFF; exclusion; cookie+referer echo), any-site fetch, overlay Chrome fixture, install/launch/RAM, T5, matrix. Evidence JSON/pngs exist (`logs/t6-e2e-chrome-v040.json`, `logs/t6-menu-repro.json`, `logs/t6-overlay-chrome-evidence.json`, `tests/fixtures/overlay-evidence/chrome-*.png`, edge-*.png).
- Deductions: tester markdown names prior build `31404c9a...` not final `0444799...`; final JSON has filesMatch:false/installed script drift; Edge not independently rerun; no fresh-profile/uninstall; overlay live YouTube limited; tester log claims installed hashes match build inputs while JSON filesMatch=false (search script only).

## 9. Build matrix — verified from log
`logs/full-matrix.md`: generated 2026-12-29T01:06:04Z, **PASS 12/12, 411.7 s**: blood check ok; native 153/153 (104.5 s); nmh 36/36; UI 73/73; ext 100/100; lint clean; build chrome+firefox; spike 12/12; fuzz 4/4; ACL regression PASS; Firefox runtime G3 5/5; pd-gate 1 GiB HTTP+TLS PASS 229.9 s. Matches claims.

## 10. T7 — GitHub release live (5/8)
- `gh release view v0.4.0 --repo morshedmilton/blood-idm`: isDraft=false, isPrerelease=false, tagName=v0.4.0, publishedAt 2026-12-29T01:34:53Z, **7 assets**. Annotated tag ref b10a3d74... -> derefs to f6601d3d31ba6201f664d8c7756a64001499a3d9 == origin/main.
- Asset digests from gh: Setup 6,118,213 `04447990...`; engine 2,621,440 `b864910d...`; NMH 753,664 `43dcef0d...`; shell 1,995,051 `64168b19...`; Chrome/Edge zip 216,809 `6d2a1988...`; Firefox zip 216,570 `c7ee1a58...` — all match final local hashes and release notes table.
- Anonymous checks: tag page 200, repo 200; all 7 assets HEAD after redirects HTTP 200 with exact Content-Length (6118213 / 2621440 / 753664 / 1995051 / 216809 / 216809 / 216570), range GET 0-0 = HTTP 206 for all 7. No auth used.
- **GAP:** tag/remote main f6601d3 does NOT contain `logs/release-v04.md` (referenced by release notes as evidence) nor `logs/FINAL-REPORT-v0.4.0.md` (claimed by release notes scorecard section; briefing said FINAL report later). `logs/verifier-v0.4.0.md` created by this audit (uncommitted at audit time).
- **GAP:** local HEAD d421db3 is ahead of origin/main f6601d3 (update tester install log... not pushed); working tree dirty with STATE.json, scripts/tester-install-v04.ps1, scripts/windows-search-register.ps1 modified.

## 11. Gates / hygiene
- `node tools/check-local-paths.mjs`: **FAIL — 1 local-path hit**: `scripts/tester-install-v04.ps1:13: $f='D:\Softwares\Blood IDM\scripts\windows-search-register.ps1'`. Must be replaced with Join-Path $root .../dynamic install dir and committed.
- Secret grep over tracked files (ghp_/github_pat_/AKIA/private key): only `tests/fixtures/tls/server.key` (test TLS fixture, pre-existing) — no real secrets found.
- Untracked scratch visible in git status: `%SystemDrive%/`, `.wg-tmp-test/`, `.wg-tmp-test2/`, `.workflow/`, `build/`, `ext/fixtures/`, several `logs/t6-*-wip/probe.json`, `scripts/tester-*.ps1` (IH-005 open; no .gitignore yet).
- `logs/audit-v04.md` / `docs/ISSUE-HUNT.md`: IH-003 (download.add folder -> E_INTERNAL) open P1; IH-004 (repo NMH manifest relative path, registry.json missing Edge key) open P2; IH-005 hygiene open P2; IH-006 older menu OCR harness issue superseded by headed run (menu evidence now present in t6-menu-repro.json).

## 12. Honest scorecard (weights as assigned)
| Task | Weight | Score | Note |
|---|---:|---:|---|
| T0 re-verify | 5 | 5 | 7/6 asset digests + anonymous checks consistent |
| T1a auto-takeover | 12 | 12 | Chrome 9/9, Edge 2/2, Firefox 3/3, cold start PASS |
| T1b context menu | 8 | 7 | Chrome physical click PASS; Firefox/Edge click only unit/API |
| T1c overlay/YouTube/any-site | 10 | 6 | fixture/generic work, live YouTube SABR-only, no 4K/muxer, Firefox overlay runtime incomplete, Edge fixture CDP fail |
| T2 installer | 25 | 19 | size 6,118,213 PASS; no fresh-profile/no-.NET test; stale script in installer; Path C |
| T3 logo | 10 | 10 | verify_assets ALL PASS; proof montage; master hash |
| T4 comparison/humanize | 15 | 14 | measured numbers match raw log; stale FDM note at top of raw log |
| T5 Windows Search | 3 | 3 | 19/19 PASS independently rerun (no launch) + launch test in log |
| T6 tester E2E | 4 | 2.5 | strong Chrome E2E; markdown names prior build; Edge not independently rerun; no uninstall/fresh profile |
| T7 release+verifier | 8 | 5 | release 7 assets live, anon 200/206; path gate FAIL; missing release-v04.md/FINAL report; tag behind local commit |
| **Total** | **100** | **83.5** | **PASS WITH GAPS** |

## 13. Blockers / exact fixes (priority)
1. **Path gate FAIL** — in tracked working file `scripts/tester-install-v04.ps1:13` replace hardcoded D:\Softwares\Blood IDM\scripts\windows-search-register.ps1 with `Join-Path $root 'scripts\windows-search-register.ps1'` (or derive installed dir); commit; rerun `node tools/check-local-paths.mjs` -> expect PASS.
2. **Installer content drift** — final Setup 6,118,213 embeds windows-search-register.ps1 5beb... (older e5c9e0c / pre-60aec26), installed repo script is c951.... Options: (a) accept and document explicitly in `logs/FINAL-REPORT-v0.4.0.md` + `logs/t2-install-v04.md` that final installer contains older script and T5 passed normal-env; or (b) rebuild installer with current script, re-upload asset, update release/lock hashes everywhere (would change published 0444799 digest — only with owner/lead approval).
3. **Missing referenced evidence** — create `logs/FINAL-REPORT-v0.4.0.md` (scorecard, honest gaps) and either create `logs/release-v04.md` or remove its reference from `docs/release-notes-v0.4.0.md`; commit + push.
4. **Stale T6 markdown** — update `logs/tester-e2e-v04.md` and `logs/t6-install-final-v04.md` header from 6,118,224/31404c9a... to 6,118,213/0444799... (JSON already final). Fix filesMatch false expectations or note search-script drift; record installDetected false / wrapperExit null honestly.
5. **T1c honesty** — keep SABR-only / no-4K-muxer / Firefox overlay incomplete / Edge fixture CDP fail exactly as limitations (already in release notes); do not claim live YouTube download or 4K works. Live YouTube outcome remains owner-visible unmet (SABR server side).
6. **Hygiene** — commit only final intended files; push d421db3 (or later commit); add .gitignore entries for scratch (`%SystemDrive%/`, `.wg-tmp-test*`, `.workflow/`, `build/` as appropriate, `ext/fixtures/`, `tests/fixtures/tester-v04/run/`, `logs/t6-*-wip.json`); delete untracked scratch with owner/lead approval; fix IH-003/IH-004.
7. **Fresh-profile claim** — run real fresh Windows user profile install/launch/uninstall (and a no-.NET-10 path if feasible) before claiming fresh-profile zero-error install; otherwise keep the honest not-exercised wording.

## 14. Commands run (summary)
- `gh release view v0.4.0 --repo morshedmilton/blood-idm --json ...`; `git ls-remote origin refs/tags/v0.4.0 'refs/tags/v0.4.0^{}' refs/heads/main`
- `curl.exe -sS -I -L` + `-r 0-0` against all 7 release download URLs (200/206, exact sizes)
- `Get-Item`/`Get-FileHash` on dist installer and installed app files; `git diff --no-index` installed vs repo search script
- `python assets/logo/verify_assets.py` (bundled Python) -> ALL CHECKS PASS; system python -> ModuleNotFoundError numpy
- `node tools/check-local-paths.mjs` -> FAIL 1 hit; `powershell -File scripts/windows-search-test.ps1 -Scope AllUsers` -> RESULT 0 failure(s)
- git grep secret patterns; git status/diff; read all listed logs/docs.

---
Report written by verifier-v04. Product code untouched.