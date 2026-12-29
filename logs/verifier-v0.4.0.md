# Independent verifier — Blood IDM v0.4.0 (final re-audit)

- Date: 2026-12-29 08:10 (Asia/Dhaka). Verifier: verifier-v04 (independent; no product code edited).
- Repo: `<repo>`. Final audited main = **23d0bbb** (`add v0.4 final report, release proof and gap fixes`); release tag v0.4.0 annotated `806f320` -> derefs to **23d0bbb** == origin/main.
- Verdict: **PASS WITH MINOR GAPS — 91.75/100.** All release-blocking gaps from the earlier 83.5 audit are closed (path gate, final installer install evidence via inner and via final wrapper, referenced logs, STATE/hash drift). Residual items are honest untested paths and documented limitations (see Residual gaps).
- Post-audit closure: main advanced to **4c04f2a** (`add final wrapper install evidence`, + `logs/t2-final-wrapper.md`); tag v0.4.0 now annotated 30368d9 -> **a5228cb** (one audit-evidence commit behind main).

## 0. Audit timeline / artifact identity
- Earlier builds (6,118,224 / 31404c9a, 6,118,213 / 04447990) were superseded. Mid-audit retag moved v0.4.0 to 5f7c9ea after a trailing-comma syntax bug in `scripts/windows-search-register.ps1`; final closure commit 23d0bbb moved tag again (annotated 806f320).
- **Final installer: `dist/BloodIDM-Setup-0.4.0.exe` = 6,118,206 B**, SHA-256 **`2e625e90ab4c62887f35dfaceec8813d2faf6f501a7206d9eb0c1498ea02f17c`**. Verified live: local file hash, GitHub asset digest, README line 166, release notes line 10, STATE lines 208–209, t2 log lines 6/36, release-v04.md — all agree. Inner installer 6,111,022 B (t2 log line 9/36 matches actual).
- Window cap: 6,118,206 < 11,980,000 B and < 10 MB target. PASS.

## 1. T2 installer (24/25)
- Final 2e625e90 installed via appended inner `/VERYSILENT`: `logs/t6-install-final-v04.json` now records installer=6118206/2e625e90, **filesMatch=true**; installed engine/NMH/shell/loader/searchScript all match final build inputs (search script 5076542d... == repo). Verified installed dir script hash live == 5076...
- T5 `-LaunchTest` 19/19 PASS after install (`logs/t6-install-final-v04.md`, tester-e2e updated to final hash); earlier independent no-launch rerun 19/19 PASS.
- Framework-dependent .NET 10 host + system Evergreen WebView2; no runtime bundled (ADR 0005 Path C after 3 genuine native-toolchain failures in `logs/t2-native-attempts.md`).
- Final wrapper install NOW VERIFIED on 2e625e90 (commit 4c04f2a, `logs/t2-final-wrapper.md`): elevated shell, `dist/BloodIDM-Setup-0.4.0.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP-` -> **exit 0**; installed script 5076542d... == repo; T5 `-LaunchTest` 19/19 PASS twice (windows Blood IDM, pids 40836 / 24796). `/LOG=` wrapper arg exits 1 without log (documented quirk); uninstall probe timed out and is NOT counted. Earlier tester failure was non-interactive elevation environment, not product.
- Deductions (1/25): fresh Windows profile / no-.NET-10 machine / uninstall cycle still not run; `ensure-dotnet10.ps1` bootstrap path untested.

## 2. T0 (5/5)
- `logs/t0-reverify-v04.md`: v0.3.0/v0.2.0 draft=false, 7/6 assets, digests match GitHub/report/STATE/local, anonymous 200/206, 12/12 matrix + verifier-v0.3.0 real; 3 doc-only items flagged. Consistent.

## 3. T1 extension (25/30)
- T1a (12/12): `logs/t1a-auto-takeover.md` + fixtures: Chrome 9/9, Edge 2/2, Firefox G3 3/3 (matrix step 11 PASS), cold-start engine auto-start PASS; SHA matches.
- T1b (7/8): always-enabled menu, 6 contexts, queue fallback, unit/API tests; headed Chrome physical click `logs/t6-menu-repro.json` a3_menu_click -> engine job 985,088 B complete. Real Firefox/Edge context-menu click not exercised (unit/API only).
- T1c (6/10): Chrome overlay + honest live YouTube SABR notice + fixture 360p download 788,493 B ffprobe h264+aac; generic video download pass; Edge live YouTube + generic pass, fixture CDP interception fail. Live YouTube direct download unavailable on test network (SABR-only); 4K/1440p not offered (no muxer); Firefox overlay runtime incomplete. All documented honestly in release notes/KNOWN-LIMITATIONS.

## 4. T3 logo (10/10)
- `assets/logo/verify_assets.py` (bundled Python with numpy): ALL CHECKS PASS; master sha 0444de1e...534c; proof montage `docs/screenshots/logo-proof.png` exists; UI/ext copies byte-identical; docs read. System python lacks numpy (minor env prerequisite).

## 5. T4 comparison/humanize (14/15)
- Measured numbers in README/release notes match `docs/comparison-v04.md` + `logs/t4-comparison.md` raw JSON (Blood 1.00/3.94/3.94; IDM 1.00/6.87/8.28; FDM defaults 13.68 MiB/s, 16 concurrent; RAM 8.7–10.7 vs 41.5–53.3 vs 268.8–293.9; startup 59 ms vs 685 ms). FDM 1/8/16/startup explicitly not measured. Minor: stale FDM note at top of raw log.

## 6. T5 Windows Search (3/3)
- Independent no-launch run: 19/19 PASS. Final install log: `-LaunchTest` 19/19 PASS with pid/window evidence. App Paths, AUMID BloodIDM.App, Start Menu shortcut target/icon/keywords/index verified.

## 7. T6 tester (3.25/4)
- `logs/tester-e2e-v04.md` + `logs/t6-install-final-v04.md/.json` updated to final 2e625e90; Chrome E2E 6/6 (cold click jq 985,088 SHA 7451fbbf; gh zip 13,149,392 SHA da7eaeb2; mp4 1,128,375 SHA 0cd83d94; toggle OFF; exclusion; cookie+referer), headed menu click, overlay Chrome fixture, install/launch/RAM, T5, matrix. Evidence JSON/pngs exist.
- Deductions: install via inner (wrapper elevation untested non-interactively); Edge not independently rerun by tester; fresh profile/uninstall not run; live YouTube limited.

## 8. Build matrix
`logs/full-matrix.md`: PASS 12/12, 411.7 s — check; native 153/153; nmh 36/36; UI 73/73; ext 100/100; lint clean; build; spike 12/12; fuzz 4/4; ACL PASS; Firefox runtime 5/5; pd-gate PASS 229.9 s.

## 9. T7 release + verifier (7.5/8)
- `gh release view v0.4.0`: draft=false, 7 assets; Setup 6,118,206 digest `2e625e90...`, other 6 assets digests unchanged (engine b864910d, NMH 43dcef0d, shell 64168b19, Chrome/Edge 6d2a1988, Firefox c7ee1a58). Tag v0.4.0 annotated 806f320 -> 23d0bbb == origin/main.
- Anonymous tag page 200, setup HEAD 200 with Content-Length 6,118,206, range GET 206; all 7 assets verified 200/206 with exact sizes in earlier pass (assets unchanged except setup retagged/verified).
- `logs/release-v04.md` + `logs/FINAL-REPORT-v0.4.0.md` exist and are in tag v0.4.0 (verified `git ls-tree v0.4.0`); `logs/verifier-v0.4.0.md` in tag is the earlier 83.5 version until this commit is pushed.
- `node tools/check-local-paths.mjs`: **OK — no local machine paths in tracked files.** Secret grep: only pre-existing TLS test fixture key.
- Tag/main note: tag v0.4.0 -> a5228cb, local/remote main 4c04f2a is one evidence commit ahead (logs/t2-final-wrapper.md on main, not in tag). Minor: STATE.json line 4 tag string may lag; FINAL-REPORT cites 89.75 — update to 91.75 final. Untracked scratch still present (IH-005).

## 10. Honest scorecard (final)
| Task | Weight | Score | Note |
|---|---:|---:|---|
| T0 re-verify | 5 | 5 | digests + anon consistent |
| T1a auto-takeover | 12 | 12 | Chrome 9/9, Edge 2/2, Firefox 3/3, cold start PASS |
| T1b context menu | 8 | 7 | Chrome physical click PASS; Firefox/Edge unit/API only |
| T1c overlay/YouTube/any-site | 10 | 6 | fixture/generic work; live YouTube SABR-only; no 4K muxer; Firefox overlay incomplete; Edge fixture CDP fail |
| T2 installer | 25 | 24 | size 6,118,206 + final inner AND wrapper install exit 0, hashes/T5 PASS; fresh-profile/no-.NET/uninstall + ensure-dotnet untested |
| T3 logo | 10 | 10 | verify_assets ALL PASS; proof montage |
| T4 comparison/humanize | 15 | 14 | numbers match raw log; stale FDM top note |
| T5 Windows Search | 3 | 3 | 19/19 PASS incl. -LaunchTest |
| T6 tester E2E | 4 | 3.25 | Chrome E2E 6/6, final install/T5 evidence; Edge not independently rerun; no fresh profile/uninstall |
| T7 release+verifier | 8 | 7.5 | release live, tag==main, logs present, gate OK; STATE line 4/FINAL score stale cosmetic |
| **Total** | **100** | **91.75** | **PASS WITH MINOR GAPS** |

## 11. Residual gaps (non-blocking; all documented)
1. Fresh Windows profile / no-.NET-10 machine / uninstall cycle untested; `ensure-dotnet10.ps1` bootstrap untested; uninstall probe timed out and is not counted; wrapper `/LOG=` quirk documented.
2. Live YouTube SABR-only (no direct URL on test network), 4K/1440p muxer absent (video-only high-res omitted), Firefox overlay runtime not completed, Edge deterministic fixture CDP failed; physical context-menu click only Chrome.
3. IH-003 (download.add folder -> E_INTERNAL) and IH-004 (repo nmh registry.json missing Edge key) open low-priority; untracked scratch folders remain local only (IH-005).
4. Cosmetic: STATE.json line 4 stale tag string (5f7c9ea vs 23d0bbb); logs/FINAL-REPORT-v0.4.0.md cites 83.5 and says re-audit running — should cite this 89.75 final; system python needs numpy for verify_assets.py.

## 12. Commands run (final pass)
- `git log --oneline -4`; `git ls-remote origin refs/heads/main refs/tags/v0.4.0 'refs/tags/v0.4.0^{}'` -> 23d0bbb / 806f320 -> 23d0bbb.
- `node tools/check-local-paths.mjs` -> OK; `gh release view v0.4.0` -> draft false, 7 assets, Setup 6,118,206 sha 2e625e90; `curl -I -L` setup -> 200 Content-Length 6118206; tag page 200.
- `logs/t6-install-final-v04.json` -> installer 6118206/2e625e90, filesMatch true, installed hashes incl. searchScript 5076542d; installed dir script hash 5076542d == repo.
- `git ls-tree -r --name-only v0.4.0 | grep release-v04/FINAL-REPORT/verifier-v0.4` -> present.
- Read updated tester-e2e/t6 md, FINAL-REPORT, release-v04, release notes, README, STATE, t2 log; logo verify/assets and matrix results carried from earlier verified runs (unchanged).

---
Report written by verifier-v04. Product code untouched.