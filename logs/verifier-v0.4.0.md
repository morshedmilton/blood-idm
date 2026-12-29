# Independent verifier — Blood IDM v0.4.0

- Date: 2026-12-29 (Asia/Dhaka). Verifier: verifier-v04 (independent; no product code edited).
- Repo: `<repo>`. Final audited HEAD/local: d2e3126 (this report), product commit 5f7c9ea; release tag v0.4.0 retagged mid-audit from f6601d3 to 5f7c9ea == origin/main.
- Verdict: **PASS WITH GAPS — 83.5/100.** Installer cap, logo, matrix, T5 and GitHub release are real and independently re-checked. Gaps: path gate, final 6,118,206 build not install-tested, missing referenced logs, stale STATE/inner-size lines, T1c limitations.

## 0. Audit timeline (artifact changed while auditing)
- First measured build: 6,118,213 B, SHA-256 `0444799...` (tag f6601d3). Later, lead committed 5f7c9ea (`fix windows search script syntax and final installer`), rebuilt dist to **6,118,206 B / `2e625e90...`**, re-uploaded the release asset and retagged v0.4.0 to 5f7c9ea. Both builds verified as below; final truth is 6,118,206 / `2e625e90...`.

## 1. Final installer (T2) — PASS core, gaps
- Final `dist/BloodIDM-Setup-0.4.0.exe` measured 2026-12-29 07:50+: **6,118,206 bytes** (< 11,980,000 cap, < 10 MB target), SHA-256 **`2e625e90ab4c62887f35dfaceec8813d2faf6f501a7206d9eb0c1498ea02f17c`** — matches README, release notes, gh asset digest.
- Prior build (6,118,213 / `04447990...`) also matched the earlier requirement; superseded by retag.
- `logs/t6-install-final-v04.json` (mtime 07:40) verifies prior build 0444799 with filesMatch:true (installed engine/NMH/shell/WebView2Loader/search-script match at that time; installed search script then c951...). **No install evidence exists for the final 6,118,206 build**; installed app dir currently holds prior-build script c951... while repo script is 5076... (HEAD 5f7c9ea).
- Tester markdown `logs/tester-e2e-v04.md` / `logs/t6-install-final-v04.md` still name 6,118,224 / `31404c9a...`; JSON covers 0444799 with filesMatch:true (installDetected:false, wrapperExit:null, launch:null remain).
- ADR 0005 `docs/adr/0005-slim-shell-host.md`: framework-dependent .NET 10 WinForms/WebView2 host (Path C after 3 logged native attempts in `logs/t2-native-attempts.md`); no .NET runtime and no WebView2 Fixed runtime bundled; `ensure-dotnet10.ps1` bootstraps if missing. Fresh-profile / no-.NET / uninstall NOT tested.
- `logs/t2-install-v04.md` line 36 still says inner 6,110,872 B; actual inner now 6,111,022 B (minor stale line).

## 2. T0 — re-verify v0.3.0 (5/5)
- `logs/t0-reverify-v04.md` read: v0.3.0/v0.2.0 draft=false, 7/6 assets, digests match GitHub/report/STATE/local; anonymous 200/206; 12/12 matrix + verifier-v0.3.0 real; 3 doc-only discrepancies flagged. Consistent.

## 3. T1 — extension (25/30)
- T1a (12/12): `logs/t1a-auto-takeover.md`, `ext/fixtures/t1-browser-results.json`: Chrome 9/9 PASS (engine jobs complete, SHA-256 matches, toggle OFF, exclusion, menus present-enabled); Edge 2/2; Firefox G3 3/3 (matrix step 11 also PASS); cold-start engine auto-start PASS.
- T1b (7/8): `logs/t1b-contextmenu.md`; menus always enabled:true, six contexts, queue fallback; unit tests; headed Chrome physical click `logs/t6-menu-repro.json` a3_menu_click -> job 1 complete 985,088 B (jq exe) match. Real Firefox/Edge context-menu click not exercised.
- T1c (6/10): Chrome overlay + live YouTube honest SABR notice + fixture 360p download 788,493 B SHA/ffprobe h264+aac; generic w3schools download match; Edge live YouTube + generic pass, fixture CDP interception failed. Live YouTube direct download does not work on test network (SABR-only); 4K/1440p not offered (no muxer); Firefox overlay runtime incomplete. Limitations documented honestly.

## 4. T2 — installer size (19/25)
- PASS: 6,118,206 B; wrapper enforces < 11,980,000; LZMA2 solid; host 1,995,051 + Loader 195,440 + engine 2,621,440 + NMH 753,664 + UI/ext/icons; no runtime bundled.
- Deductions: final 6,118,206 build not installed/launched in evidence (install JSON covers prior 0444799 build); fresh-profile/no-.NET/uninstall not run; ensure-dotnet10.ps1 untested; Path C not native Path B.

## 5. T3 — logo unification (10/10)
- `assets/logo/verify_assets.py` with bundled Python: **ALL CHECKS PASS** (icons 16..1024, ICO frames, byte-identical UI/ext copies, banner pixel counts, master sha 0444de1e...534c, proof montage `docs/screenshots/logo-proof.png` exists). System python lacks numpy (undocumented prerequisite, minor). `docs/logo-unification.md` read.

## 6. T4 — README comparison + humanizer (14/15)
- `docs/comparison-v04.md` + `logs/t4-comparison.md` raw data: Blood 1.00/3.94/3.94 MiB/s; IDM 1.00/6.87/8.28; FDM defaults 13.68 MiB/s 16 concurrent; RAM idle/peak Blood 8.73/9.24–10.72, IDM 41.51/48.51–53.29, FDM 268.76/293.90; startup 59 ms vs 685 ms; installer sizes IDM 12,565,904 B, FDM 54,556,344 B. README/release-notes match measured data (FDM 1/8/16 explicitly not measured).
- Minor: top note of `logs/t4-comparison.md` still says FDM not installed (FDM run at line 894+); line 35 still 'v0.4.0 pending T2'. `docs/humanize-v04.md` exists.

## 7. T5 — Windows Search (3/3)
- Independently ran `scripts/windows-search-test.ps1 -Scope AllUsers` (no launch): RESULT 0 failure(s), 19/19 PASS incl. App Paths, AUMID BloodIDM.App, Start Menu shortcut target/icon/keywords, Get-StartApps, search index, tokens. Launch-test PASS recorded in logs. T5 doc/log read.

## 8. T6 — independent tester (2.5/4)
- `logs/tester-e2e-v04.md`: Chrome E2E 6/6 PASS (cold click jq 985,088 B SHA 7451fbbf; gh zip 13,149,392 SHA da7eaeb2; mp4 1,128,375 SHA 0cd83d94; toggle OFF; exclusion; cookie+referer), any-site fetch, overlay Chrome fixture, install/launch/RAM, T5, matrix. Evidence JSON/pngs exist.
- Deductions: tester markdown names prior build `31404c9a...`; final 6,118,206 build untested by installer run; Edge not independently rerun; no fresh-profile/uninstall; live YouTube limited.

## 9. Build matrix — verified from log
`logs/full-matrix.md`: PASS 12/12, 411.7 s: check; native 153/153; nmh 36/36; UI 73/73; ext 100/100; lint clean; build; spike 12/12; fuzz 4/4; ACL PASS; Firefox runtime 5/5; pd-gate PASS 229.9 s. Matches claims (run predates last script-only 5f7c9ea commit).

## 10. T7 — GitHub release live (5/8)
- `gh release view v0.4.0`: isDraft=false, 7 assets, tag v0.4.0 -> 5f7c9ea (annotated tag ref 34eae074...), equals origin/main (at check).
- Asset digests: Setup 6,118,206 `2e625e90...`; engine 2,621,440 `b864910d...`; NMH 753,664 `43dcef0d...`; shell 1,995,051 `64168b19...`; Chrome/Edge zip 216,809 `6d2a1988...`; Firefox zip 216,570 `c7ee1a58...` — all match README/release notes/local.
- Anonymous: tag page 200, repo 200; all 7 assets HTTP 200 after redirects with exact Content-Length; range 0-0 HTTP 206 all 7; setup rechecked after retag (6118206/206). No auth used.
- **GAP:** tag does NOT contain `logs/release-v04.md` (referenced by release notes line 18) nor `logs/FINAL-REPORT-v0.4.0.md` (referenced line 69); `logs/verifier-v0.4.0.md` is this report (local, not in tag).
- **GAP:** `STATE.json` still records old bytes 6,118,213 and sha 0444799... (lines 208–209) vs final 6,118,206/2e625e90; local HEAD d2e3126 is ahead of origin/main 5f7c9ea (report commit unpushed by design).

## 11. Gates / hygiene
- `node tools/check-local-paths.mjs`: **FAIL — 1 item** after excluding this report: `scripts/tester-install-v04.ps1:13` hardcodes an absolute local install path. This report itself is path-clean.
- Secret grep tracked files: only pre-existing `tests/fixtures/tls/server.key` (TLS test fixture); no real secrets.
- Untracked scratch: `%SystemDrive%/`, `.wg-tmp-test/`, `.wg-tmp-test2/`, `.workflow/`, `build/`, `ext/fixtures/`, several t6 JSONs (IH-005 open).
- `docs/ISSUE-HUNT.md`: IH-003 (folder -> E_INTERNAL) open P1; IH-004 (repo manifest relative path / registry.json missing Edge key) open P2; IH-005 hygiene open P2; IH-006 older menu OCR issue superseded by headed run.

## 12. Honest scorecard
| Task | Weight | Score | Note |
|---|---:|---:|---|
| T0 re-verify | 5 | 5 | digests + anon consistent |
| T1a auto-takeover | 12 | 12 | Chrome 9/9, Edge 2/2, Firefox 3/3, cold start PASS |
| T1b context menu | 8 | 7 | Chrome physical click PASS; Firefox/Edge unit/API only |
| T1c overlay/YouTube/any-site | 10 | 6 | fixture/generic work; live YouTube SABR-only; no 4K muxer; Firefox overlay incomplete; Edge fixture CDP fail |
| T2 installer | 25 | 19 | size PASS; final 6,118,206 not install-tested; no fresh-profile/no-.NET; Path C |
| T3 logo | 10 | 10 | verify_assets ALL PASS; proof montage |
| T4 comparison/humanize | 15 | 14 | numbers match raw log; stale FDM note at top |
| T5 Windows Search | 3 | 3 | 19/19 rerun PASS + launch test in log |
| T6 tester E2E | 4 | 2.5 | strong Chrome E2E; markdown names prior build; Edge not independent; no uninstall/fresh profile |
| T7 release+verifier | 8 | 5 | release live 7 assets anon 200/206; path gate FAIL; missing release-v04/FINAL; STATE stale |
| **Total** | **100** | **83.5** | **PASS WITH GAPS** |

## 13. Blockers / exact fixes
1. **Path gate FAIL** — `scripts/tester-install-v04.ps1:13` replace hardcoded absolute install path with `Join-Path $root 'scripts\windows-search-register.ps1'` or derive from `$env:ProgramFiles`; commit; rerun gate -> PASS.
2. **Final build install proof** — run install test against final 6,118,206 build (or keep prior 0444799 evidence clearly labelled), verify installed search script == 5076..., update `logs/t6-install-final-v04.json` + tester markdown from 31404c9a/6,118,224 to final; fix inner-size line (6,110,872 -> 6,111,022) in t2 log.
3. **Missing referenced evidence** — create `logs/FINAL-REPORT-v0.4.0.md` with honest scorecard; create `logs/release-v04.md` or remove its reference from `docs/release-notes-v0.4.0.md`; push; if tag must include them, retag/re-release only with lead decision.
4. **STATE.json stale** — update release bytes/hash to 6,118,206 / 2e625e90... (lines 208–209) and T2 note; commit/push.
5. **T6 markdown stale** — update artifact header to final build; note retag.
6. **T1c honesty** — keep SABR-only / no-4K-muxer / Firefox overlay incomplete / Edge fixture CDP fail; never claim live YouTube or 4K works.
7. **Hygiene** — add .gitignore entries for untracked scratch, remove scratch with approval; fix IH-003/IH-004.
8. **Fresh-profile claim** — run real fresh Windows user profile install/launch/uninstall (and no-.NET path) before claiming it; otherwise keep honest not-exercised wording.

## 14. Commands run (summary)
- `gh release view v0.4.0 --repo morshedmilton/blood-idm --json ...`; `git ls-remote origin refs/heads/main refs/tags/v0.4.0 'refs/tags/v0.4.0^{}'`
- `curl.exe -sS -I -L` + `-r 0-0` on all 7 asset URLs (200/206, exact sizes); setup rechecked after retag.
- Get-Item/Get-FileHash on dist installer and installed app files; git diff --no-index installed vs repo script.
- `python assets/logo/verify_assets.py` (bundled Python) -> ALL CHECKS PASS; system python -> numpy missing.
- `node tools/check-local-paths.mjs` -> FAIL 1 hit; `scripts/windows-search-test.ps1 -Scope AllUsers` -> RESULT 0 failure(s).
- git grep secrets; git status/diff; read all listed logs/docs.

---
Report written by verifier-v04. Product code untouched.