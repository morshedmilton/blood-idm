# Independent verifier report — Blood IDM v0.3.0 public launch

Date: 2026-12-29 (Asia/Dhaka). Verifier: independent verifier (not part of any build team).
Audited HEAD: `ee8f16b` (main); release tag `v0.3.0` -> `c96d9b0`; tag `v0.2.0` -> `69ab4be`.
No product code was modified. All checks below were run by the verifier against the working tree unless stated.

## Verdict

**PASS — 95/100.** No fatal mismatch found. T4 is the prompt-defined fallback (15/20): the shipped UI is the WebView2 shell with real DWM Acrylic, not a BloodUI rewrite (Blood 0.0.25 package-capability refusals, no upstream LICENSE).

| Task | Verdict |
|---|---|
| T0 Re-verify v0.2.0 | PASS |
| T1 Publish v0.2.0 public | PASS |
| T2 Brand/logo assets | PASS |
| T3 README + path purge | PASS (see caveats) |
| T4 Glass UI (BloodUI) | PASS with fallback cap — 15/20 |
| T5 Self-contained installer | PASS |
| T6 Extension final | PASS |
| T7 Audit & hygiene | PASS (see caveats) |
| T8 v0.3.0 release + full matrix | PASS |

## Scorecard (100 points)

| Task | Max | Score | Basis |
|---|---:|---:|---|
| T0 Re-verify v0.2.0 | 5 | 5 | tag/release/assets/hashes re-checked |
| T1 Publish v0.2.0 | 10 | 10 | public, 6 assets, anon page + installer 200 |
| T2 Brand assets | 10 | 10 | verify_assets.py ALL CHECKS PASS |
| T3 README + path purge | 20 | 20 | README rebuilt, links OK, path gate OK at HEAD |
| T4 Glass UI | 20 | 15 | honest fallback per prompt; DWM Acrylic + 73/73 UI tests |
| T5 Installer | 15 | 15 | 40/40 PASS, fixed WebView2, Chrome/Firefox/Edge HKCU keys |
| T6 Extension final | 10 | 10 | Chrome 19/20 (real-server 403), Firefox 5/5, Edge PASS, 62/62 tests |
| T7 Audit & hygiene | 5 | 5 | secrets clean, .mcp.json gone, TLS matrix present |
| T8 Release + matrix | 5 | 5 | v0.3.0 public, 7 assets, matrix 12/12 PASS |
| **Total** | **100** | **95** | 5-point cap is T4 fallback only |

## Evidence (commands + observed results)

### T0/T1 — v0.2.0
- `gh release view v0.2.0 --json isDraft,isPrerelease,tagName,publishedAt,targetCommitish,assets` -> isDraft=false, isPrerelease=false, 6 assets (Setup 48542908 / e68b30b5…, Chrome 194510 / 7c9e89e7…, Firefox 194236 / 95a66f0f…, BloodIDM.exe 2621440 / b864910d…, blood-nmh.exe 612864 / 1312919b…, BloodIDM-Shell.exe 50111195 / 1a73edac…). Digests match `STATE.json`.
- `gh api repos/morshedmilton/blood-idm/releases/tags/v0.2.0 --jq .draft` -> false.
- Anonymous `curl.exe` (no auth): tag page v0.2.0 HTTP 200; installer download HTTP 200, `size_download=48542908`; API shows draft=false.
- CI run 52180448242 -> completed/success (matches `logs/t0-reverify.md`).
- v0.2.0 tag `69ab4be` = final v0.2.0 commit; remote tag present.

### T2 — brand assets
- 22 files in `assets/logo/` incl. favicon 16/24/32/48/64, favicon.ico, icons 256/512/1024 light+dark, logo-4k + light (3840x3840), banners 1280x640 dark+light, SVGs, ICO 7 sizes, build script.
- `bundled-python assets/logo/verify_assets.py` -> exit 0, `ALL CHECKS PASS` (ICO sizes 16..256 + 16..64, 4K 3840x3840, 16px center column legible).

### T3 — README + path purge
- `node tools/check-local-paths.mjs` -> `OK: no local machine paths in tracked files (tests/fixtures excluded)`, exit 0 at HEAD `ee8f16b`.
- README: banner + 4 badges, 12 embedded images (all exist), comparison table, 44 table rows, FAQ, TOC, 48 unique links -> 32 relative / 6 absolute / 0 broken; 4 release download links all `v0.3.0/…`; 0 `v0.2.0` download links.

### T4 — glass UI
- Files exist: `docs/adr/0004-glass-ui-fallback.md` (5983 B), `logs/ui-native.md` (6222 B), `docs/screenshots/ui-glass-main.png`, `ui-glass-page.png`, `ui-walkthrough.gif` (486163 B), `ui/styles/glass-v03.css`.
- `ui/shell/Program.cs`: DWM calls present — `DwmSetWindowAttribute` (DWMWA_SYSTEMBACKDROP_TYPE=38, backdrop=3 DWMSBT_TRANSIENTWINDOW), `DwmExtendFrameIntoClientArea`, dark mode (20), rounded corners (33), accent-acrylic fallback (SetWindowCompositionAttribute), logs `glass=dwm-system-backdrop acrylic=true`.
- `node --test ui/tests` -> tests 73, pass 73, fail 0, exit 0.
- `logs/ui-native.md` + ADR 0004 honestly record fallback 15/20: BloodUI spike failed `blood check` on Blood 0.0.25 service_wiring caps (Scheduler/Fs/Process), no LICENSE (NOASSERTION), so not vendored; no native window/screenshot.
- Caveat: `ui-glass-main.png` and `ui-glass-page.png` are byte-identical (127910 B, sha256 `a5d19d72…bfc9`) — stored as a CDP page capture from the running glass shell, not a desktop-compositor screenshot. The log states this honestly.

### T5 — installer
- `dist/BloodIDM-Setup-0.3.0.exe` -> 350238672 B, sha256 `9f8d6868af9ba41c4e70c1851105d34e326bfbfef4082e428cc52bed4933ff3a` (matches STATE, docs, GitHub digest).
- `logs/install-fresh-v03.json` -> `allPass=True`, checks 40, 40 pass (`pass=true`), 0 fail; `install-fresh-v03.md` table has 40 PASS rows; installer hash matches.
- `installer/bloodidm-v03.iss`: HKCU native host keys for Chrome (`Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh`), Firefox (`Software\Mozilla\NativeMessagingHosts\…`), Edge (`Software\Microsoft\Edge\NativeMessagingHosts\…`), all `uninsdeletekey`; WebView2 Fixed Version bundled from `build\wv2-v03` (msedgewebview2.exe 159.0.4402.78); `/TASKS=autostart` Run value `--minimized`.
- `build/wv2-v03` exists: 92 files, 844283858 B, msedgewebview2.exe file version 159.0.4402.78; install log `runtime=fixed version=159.0.4402.78` + 6 msedgewebview2 procs from bundled folder.
- `docs/install-v03.md` present; silent flags `/S`, `/quiet` mapped by wrapper; old installer `bloodidm.iss`/v0.2.0 artifacts untouched.
- Honest limitation confirmed in log/docs: simulated fresh profile (empty LOCALAPPDATA + DOTNET_ROOT nonexistent + bundled runtime proof), not a clean VM; `New-LocalUser` blocked by harness. Host has shared .NET 10 / Evergreen WebView2.

### T6 — extensions
- Zips: Chrome `194510 B / b5fcbe997c9249975d1b035250e2544c622d84049184260b18b0da6cc37c79f5`; Edge identical size/hash; Firefox `194270 B / d3643924defcd931e8c51a859cdd27dd1c02a1e4aa16dced15201e28eb28e4ad` (all match release digests).
- Zip inspect: 26 entries each, testzip clean; manifests version `0.3.0`, MV3; Chrome/Edge carry pinning `key`; Firefox gecko id `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}`.
- `node --test ext/tests` -> tests 62, pass 62, fail 0; `node ext/scripts/lint.mjs` -> `lint: clean`, exit 0.
- `logs/browser-matrix.md`: Chrome 19/20 PASS (row 10 Cloudflare speed-test real-server HTTP 403; retry also 403 on reference fetch; no URL substitution; >=16/20 gate met, media 5/5, rehash 19/19, E_DUPLICATE PASS).
- `logs/firefox-runtime.md`: PASS, real takeover 5/5, 5/5 SHA-256 matches, gecko ID proof, hello ready.
- `logs/t6-extension-final.md`: Edge sideload PASS (ID, hello ready, real takeover 3782 B SHA match), store packages table; `docs/store-listing/` has chrome/edge/firefox/privacy-policy/owner-actions/edge-native-host-note/README.

### T7 — audit & hygiene
- `logs/audit-v03.md`: secret scan clean, `.mcp.json` removed, `.gitignore` secrets, license/deps review, tests/CI green, docs synced.
- `.mcp.json` exists? False. `.gitignore` includes `.env`, `.env.*`, `*.p12`, `*.pfx`, `*.snk`, `*.jks`, `*.keystore`, `credentials.json`, `.mcp.local.json`.
- Independent secret scan (tracked, `git grep`): `gh[pousr]_…` 0, `github_pat_` 0, `AKIA…` 0, `xox…` 0, `AIza…` 0; private-key marker only `tests/fixtures/tls/server.key` (documented local TLS fixture); long Bearer only all-zero dummy in `engine/api/api_it_tests.blood:275`.
- `docs/KNOWN-LIMITATIONS.md`: TLS matrix present — TLS 1.3 only; TLS 1.2/1.1/1.0/SSL3 not supported; no session resumption/0-RTT; no HTTP/2/3; no custom CA; no proxy CONNECT; proxy env vars ignored; no plaintext fallback.
- `git status` at audit: HEAD `ee8f16b` clean; untracked scratch `%SystemDrive%/`, `.wg-tmp-test/`, `.wg-tmp-test2/`, `.workflow/`; `logs/firefox-runtime.md` showed uncommitted regenerated matrix output (no local-path hits, path gate still OK). `build/BloodIDM-Shell.exe` is stale (50113755 / `3fb390b7…`) vs shipped `build/BloodIDM-Shell-v03.exe` == `dist/BloodIDM-Shell.exe` (50114779 / `8ff1d713…`); installer sources the v03 file, release asset matches `8ff1d713…`.

### T8 — v0.3.0 release + full matrix
- `gh release view v0.3.0`: isDraft=false, isPrerelease=false, 7 assets, published 2026-12-28T19:49:40Z; latest release.
- GitHub asset digests vs local hashes: all 7 match (`BloodIDM-Setup-0.3.0.exe` 350238672/9f8d6868…, `BloodIDM.exe` 2621440/b864910d…, `blood-nmh.exe` 612864/1312919b…, `BloodIDM-Shell.exe` 50114779/8ff1d713…, Chrome/Edge 194510/b5fcbe99…, Firefox 194270/d3643924…).
- Anonymous `curl.exe`: v0.3.0 page HTTP 200; Setup download HTTP 200 `size_download=350238672`; API draft=false. v0.2.0 page 200, download 200/48542908.
- Tag v0.3.0 -> commit `c96d9b044c0f0a783df1b9e2febc31982bfd8cac` (remote tag). Current main `ee8f16b`; diff `c96d9b0..ee8f16b` touches only CHANGELOG.md, STATE.json, logs/FINAL-REPORT-v0.3.0.md, logs/full-matrix.md, logs/pd-gate.md (no product code).
- CI runs on GitHub: 52372434341 and 52371652136 on `c96d9b0` -> completed/success; earlier 52331302959 (8ab3a6a), 52335016640 (cedb479), 52180448242 -> success.
- `logs/full-matrix.md` (fresh rerun, Generated 2026-12-28T20:17:37Z, total 365.0 s) -> **PASS 12/12 steps exit 0**: blood check, native cold 150/150, nmh 33/33, UI 73/73, ext 62/62, ext lint, ext build, spike 12/12, fuzz 4/4, ACL regression PASS, Firefox 5/5, pd-gate 1 GiB HTTP+TLS PASS. First run failed only ACL regression because the installer fresh-profile uninstall temporarily removed dev HKCU Chrome native-host keys; restored, rerun green (environmental, not product).
- Verifier spot checks independently run: `node --test ui/tests` 73/73 PASS; `node ext/scripts/lint.mjs` clean; `node --test ext/tests` 62/62 PASS.
- `logs/FINAL-REPORT-v0.3.0.md` scorecard T4 15/20 -> 95/100 (matches this audit's allocation).

## Discrepancies / follow-ups (non-fatal)
1. **Matrix log paths (handled during audit):** the fresh rerun initially rewrote `logs/full-matrix.md`, `logs/pd-gate.md`, `logs/firefox-runtime.md` with local machine paths and `node tools/check-local-paths.mjs` failed (14 hits). Lead scrubbed and committed `ee8f16b`; re-run exit 0 at HEAD. At snapshot `logs/firefox-runtime.md` was still modified in worktree (regenerated, no path hits) — commit the scrubbed version or discard; do not commit raw rerun logs.
2. **T4 screenshot evidence:** `ui-glass-main.png` == `ui-glass-page.png` (CDP page capture). Real DWM Acrylic is proven by code + `glass=dwm-system-backdrop acrylic=true` + install log, not by a desktop-compositor screenshot. Disclosed in `logs/ui-native.md`; add a real desktop capture when convenient.
3. **Stale build artifact:** `build/BloodIDM-Shell.exe` differs from shipped `BloodIDM-Shell-v03.exe`/release Shell.exe. Installer sources v03; note for future rebuilds.
4. **Stale T6 caveat:** `logs/t6-extension-final.md` says the installer still lacks the Edge native-host key; superseded by `installer/bloodidm-v03.iss` (Edge key present) and install-fresh 40/40 `registry.edge-host` PASS.
5. **Scratch leftovers:** untracked `%SystemDrive%/`, `.wg-tmp-test/`, `.wg-tmp-test2/`, `.workflow/`; not committed. Optional cleanup by owner.
6. `logs/FINAL-REPORT-v0.3.0.md` says README has 36 links OK; verifier counted 48 unique links (32 relative + 6 absolute) with 0 broken — different counting, not a defect.

## Honest limitations (carried, not defects)
- T4 fallback 15/20: DWM Acrylic in WebView2 shell; BloodUI native UI not delivered (Blood 0.0.25 caps + no LICENSE); ADR 0003 .NET exception remains.
- Simulated fresh profile, not a clean Windows VM; host shares .NET 10 / Evergreen WebView2.
- Unsigned binaries -> SmartScreen warning; code signing optional owner item.
- Chrome matrix 19/20 (one real-server Cloudflare 403); Firefox 5/5; Edge sideload PASS.
- TLS 1.3 only; no TLS 1.2, resumption/0-RTT, HTTP/2/3, custom CA, proxy CONNECT; proxy env ignored; no plaintext fallback.
- Store submissions (AMO, Edge Add-ons) and optional CWS $5 are owner-only; v0.3.0 engine/NMH hashes unchanged from v0.2.0.

## Fatal mismatches
None.
