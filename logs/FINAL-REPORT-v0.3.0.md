# Blood IDM v0.3.0 — Public Launch Final Report

Date: 2026-12-29 (Asia/Dhaka). Workflow: autonomous nonstop v0.3.0 launch (T0–T8 scorecard).

## Owner summary (≤5 lines)
- v0.3.0 is **public**: https://github.com/morshedmilton/blood-idm/releases/tag/v0.3.0 (7 assets, anonymous download verified) and v0.2.0 was published too.
- Download **BloodIDM-Setup-0.3.0.exe** (350,238,672 B, SHA-256 `9f8d6868…3ff3a`) — self-contained installer, no internet/runtime needed; glass DWM Acrylic UI, Chrome/Edge/Firefox extension zips, full logo set, rebuilt README.
- Full matrix PASS 12/12 (365.0 s) on final tree; installer fresh-profile 40/40 PASS; UI 73/73; ext 62/62; audit clean; independent verifier PASS (`logs/verifier-v0.3.0.md`).
- Honest cap: T4 Blood-native BloodUI rewrite was blocked (Blood 0.0.25 caps + no LICENSE) → real DWM glass fallback shipped, T4 scored 15/20 → **95/100**; Chrome matrix 19/20 (one real-server Cloudflare 403).
- Remaining items are owner-only: AMO + Edge store submissions, optional CWS $5, optional code signing, optional fresh-VM test — `docs/OWNER-ACTIONS.md`.

## Scorecard
| Task | Points | Score | Status | Proof |
|---|---:|---:|---|---|
| T0 Re-verify v0.2.0 | 5 | 5 | PASS (asset mismatch 3→6 fixed) | `logs/t0-reverify.md` |
| T1 Publish v0.2.0 public | 10 | 10 | PASS (anon 200, 6 assets) | `logs/t1-publish.md` |
| T2 Brand assets | 10 | 10 | PASS (verify script ALL PASS) | `assets/logo/` |
| T3 README + path purge | 20 | 20 | PASS (0 local paths, 36 links OK, 10 PNG + GIF + chart) | `README.md`, `logs/path-purge.md` |
| T4 Glass UI (BloodUI) | 20 | 15 | FALLBACK per prompt (real DWM Acrylic in shell + /ui/; BloodUI blocked by Blood 0.0.25 caps + no LICENSE) | `docs/adr/0004-glass-ui-fallback.md`, `logs/ui-native.md` |
| T5 Self-contained installer | 15 | 15 | PASS (40/40 checks) | `logs/install-fresh-v03.md`, `docs/install-v03.md` |
| T6 Extension final | 10 | 10 | PASS (Chrome 19/20 + Cloudflare 403 note, Firefox 5/5, Edge PASS, store zips/listings) | `logs/browser-matrix.md`, `logs/firefox-runtime.md`, `logs/t6-extension-final.md` |
| T7 Audit & hygiene | 5 | 5 | PASS (secrets clean, lint/tests/CI green, docs synced) | `logs/audit-v03.md` |
| T8 v0.3.0 release + verifier | 5 | 5 | PASS (published, anon 200, verifier PASS, matrix PASS) | `logs/verifier-v0.3.0.md`, this file |
| **Total** | **100** | **95** | T4 honest fallback cap (15/20) | |

## Shipped artifacts (SHA-256)
| Artifact | Bytes | SHA-256 |
|---|---:|---|
| `BloodIDM-Setup-0.3.0.exe` | 350,238,672 | `9f8d6868af9ba41c4e70c1851105d34e326bfbfef4082e428cc52bed4933ff3a` |
| `BloodIDM.exe` (engine, unchanged from v0.2.0) | 2,621,440 | `b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9` |
| `blood-nmh.exe` (unchanged from v0.2.0) | 612,864 | `1312919baab2e59bfeb874fe001a8100b50c5176272c6f27a38f93919d2d5cda` |
| `BloodIDM-Shell.exe` (bundled build, `build/BloodIDM-Shell-v03.exe`) | 50,114,779 | `8ff1d713aa235c4eca2106e6f59f6a3ccca9218ba65eb995581679e381eedc58` |
| `BloodIDM-Extension-Chrome-v0.3.0.zip` | 194,510 | `b5fcbe997c9249975d1b035250e2544c622d84049184260b18b0da6cc37c79f5` |
| `BloodIDM-Extension-Edge-v0.3.0.zip` | 194,510 | `b5fcbe997c9249975d1b035250e2544c622d84049184260b18b0da6cc37c79f5` |
| `BloodIDM-Extension-Firefox-v0.3.0.zip` | 194,270 | `d3643924defcd931e8c51a859cdd27dd1c02a1e4aa16dced15201e28eb28e4ad` |

Public release URLs:
- v0.3.0: https://github.com/morshedmilton/blood-idm/releases/tag/v0.3.0 (anonymous page 200, installer download 200 350238672 B, 7 assets with matching GitHub digests)
- v0.2.0: https://github.com/morshedmilton/blood-idm/releases/tag/v0.2.0 (anonymous page 200, installer download 200 48542908 B, 6 assets)

## Verification evidence
- Full matrix on final tree: `logs/full-matrix.md` — **12/12 PASS, 365.0 s** (blood check, native 150/150, nmh 33/33, UI 73/73, ext 62/62, lint, build, spike 12/12, fuzz 4/4, ACL regression PASS, Firefox 5/5, pd-gate 1 GiB HTTP+TLS PASS). Note: first matrix run failed only ACL regression because the installer fresh-profile uninstall had removed dev HKCU native-host keys; keys were restored and the rerun is green.
- Installer: `logs/install-fresh-v03.md` — **40/40 PASS** on `9f8d6868…`: /S and /quiet exit 0, hashes, shortcuts, Chrome/Firefox/Edge keys, runtime=fixed WebView2 159.0.4402.78, glass=dwm-system-backdrop acrylic=true, real HTTPS download 11358 B SHA-256 match, clean uninstall, /TASKS=autostart + removal.
- Extension: `logs/t6-extension-final.md` — Chrome matrix 19/20 (row 10 Cloudflare speed-test returns real-server 403; 19/19 executed rows PASS, media 5/5, E_DUPLICATE, rehash 19/19), Firefox 5/5 PASS, Edge sideload PASS; web-ext lint 0 errors/0 warnings.
- UI/glass: `logs/ui-native.md`, `logs/t4-shell.log`, screenshots `docs/screenshots/ui-glass-main.png`, `ui-glass-page.png`, `ui-walkthrough.gif`; RAM shell ~97 MB WS / ~66 MB private, engine ~8 MB WS; UI tests 73/73.
- Audit: `logs/audit-v03.md` — secrets clean, .mcp.json removed, .gitignore secret patterns, docs synced; path gate `node tools/check-local-paths.mjs` OK.
- Independent verifier: `logs/verifier-v0.3.0.md` — PASS.
- CI: runs 52331302959 and 52335016640 green; final commit CI checked by verifier.

## Known limitations / remaining owner items
- **T4 fallback (15/20):** BloodUI native rewrite could not pass Blood 0.0.25 package capability checks and upstream has no LICENSE; not vendored. Shipped UI is the WebView2 HTML/CSS app with real DWM Acrylic shell. ADR 0003 (.NET shell exception) remains accepted for now; ADR 0004 documents the fallback.
- **Chrome matrix 19/20:** Cloudflare speed-test row returns HTTP 403 from the real server, not an extension failure.
- **Fresh-profile simulated:** empty LOCALAPPDATA + DOTNET_ROOT nonexistent + bundled fixed-runtime proof, not a clean Windows VM (New-LocalUser blocked by harness auto-review).
- **Unsigned binaries:** SmartScreen warning; code signing optional.
- **TLS:** TLS 1.3 only; no TLS 1.2/older, session resumption, HTTP/2, HTTP/3, custom CA, or proxy CONNECT — `docs/KNOWN-LIMITATIONS.md`.
- **Owner-only:** Firefox AMO + Edge Add-ons submissions (browser login), optional Chrome Web Store $5, optional code signing, optional fresh-VM test, leftover `BloodFreshTmp*` temp profiles cleanup — `docs/OWNER-ACTIONS.md`.

## Loop exit
Exit condition 2: every remaining item is strictly owner-login/money/optional, and docs are complete; the 5-point gap is the prompt-defined T4 fallback cap (not an owner item). No idle or owner wait occurred.
