# Blood IDM v0.4.0 — Final Report

- Date: 2026-12-29 (Asia/Dhaka).
- Release: https://github.com/morshedmilton/blood-idm/releases/tag/v0.4.0 (draft=false, 7 assets).
- Final wrapper install verified in elevated shell exit 0 + T5 19/19 (logs/t2-final-wrapper.md); final build d62f14b1 also verified install -> silent uninstall preserves data -> reinstall (logs/t2-uninstall-fix-v04.md). Final installer: **6,118,214 B (5.83 MiB)**, SHA-256 `d62f14b12adf8e0cb3d77ab197a35b552e41e427fe74f8330295b325ae48eef5` (< 11.98 MB hard cap; < 10 MB target).
- Release proof: `logs/release-v04.md`. Independent verifier: `logs/verifier-v0.4.0.md`.

## Owner summary (Bangla, 5 lines)
v0.4.0 public release live — installer 6.12 MB (IDM-এর 11.98 MB-এর অনেক ছোট), এক্সটেনশন click-auto-takeover ও right-click menu ঠিক।
Owner-এর in-app logo সব জায়গায় এক, README humanized + measured comparison, Windows Search থেকে launch, full matrix 12/12 PASS।
সীমাবদ্ধতা: এই নেটওয়ার্কে live YouTube SABR-only বলে direct download হয়নি; 4K muxer নেই; Firefox overlay runtime ও clean-VM test বাকি।
Independent verifier-এর final re-audit score 94.9/100 (PASS WITH MINOR GAPS); silent-uninstall data-loss fix সহ final build d62f14b1 যাচাই করা হয়েছে।

## Scorecard (independent verifier v0.4.0 — 94.9/100 final)

Verifier report: **PASS WITH MINOR GAPS — 94.9/100** (dated 2026-12-29, audited final build d62f14b1, 6,118,214 B). Breakdown below; round-3 fix details follow.

| Task | Weight | Verifier | Key evidence / gap |
|---|---:|---:|---|
| T0 re-verify v0.3 | 5 | 5/5 | `logs/t0-reverify-v04.md` — 7/7 + 6/6 digests, release pages/assets |
| T1a auto-takeover | 12 | 12/12 | Chrome 9/9, Edge 2/2, Firefox 3/3, cold-start PASS, `logs/t1a-auto-takeover.md` |
| T1b context menu | 8 | 7.5/8 | always enabled + Chrome AND Edge physical right-click click job 985,088 B verified; Firefox physical click not exercised |
| T1c overlay/YouTube/any-site | 10 | 6/10 | overlay+menu live Chrome/Edge, fixture 360p+audio playable, generic download; live YouTube SABR-only, no 4K muxer, Firefox overlay runtime incomplete, Edge fixture CDP fail — documented |
| T2 installer <11.98 MB | 25 | 24.5/25 | final build wrapper+inner install exit 0, T5 19/19, silent uninstall preserves data, reinstall pass; fresh profile/no-.NET bootstrap untested |
| T3 logo unified | 10 | 10/10 | owner in-app logo regenerated everywhere, verify_assets ALL CHECKS PASS, `docs/logo-unification.md` |
| T4 README humanized + comparison | 15 | 15/15 | measured Blood/IDM/FDM numbers cited; FDM only default-settings run (1/8/16/startup not measured) |
| T5 Windows Search | 3 | 3/3 | 19/19 PASS incl. launch; AUMID/App Paths/Keywords fixed |
| T6 independent tester E2E | 4 | 3.9/4 | Chrome E2E 6/6, headed menu, Edge physical menu click PASS, overlay fixture, full matrix 12/12, final install/T5/uninstall/reinstall evidence; no full Edge E2E, fresh profile not run |
| T7 release + verifier | 8 | 8/8 | release/tag/7 assets/anon 200 verified; logs present, path gate OK; minor cosmetic stale-state items |
| **Total** | **100** | **94.9** | **PASS WITH MINOR GAPS** |

## Round 3 — final artifact d62f14b1 (safe silent uninstall) — verified, final score 94.9

- Bug found in the 2e625e90 build: `SuppressibleMsgBox(..., MB_YESNO or MB_DEFBUTTON1, IDYES)` returns `IDYES` in silent mode, so `/VERYSILENT /SUPPRESSMSGBOXES` deleted `%LOCALAPPDATA%\BloodIDM` without asking. Confirmed live with the old installed uninstaller.
- Fix in `installer/bloodidm-v04.iss`: `MB_DEFBUTTON2, IDNO` — interactive prompt defaults to No; silent uninstall keeps user data.
- Final build: **6,118,214 B**, SHA-256 `d62f14b12adf8e0cb3d77ab197a35b552e41e427fe74f8330295b325ae48eef5`; inner 6,111,030 B.
- Verified: wrapper install elevated exit 0 + installed script hash match + T5 `-LaunchTest` 19/19; silent uninstall exit 0 with data preserved (`tmp`, `WebView2`, `api.json`, `shell.log`), app dir/shortcut/App Paths/AUMID removed, no processes; reinstall wrapper exit 0 + T5 19/19. Details: `logs/t2-uninstall-fix-v04.md`.
- Still open: fresh Windows profile / no-.NET-10 bootstrap untested; live YouTube SABR-only; 4K muxer absent; Firefox overlay runtime/Edge fixture incomplete; FDM non-default rows not measured; IH-003/IH-004 low priority.

## Honest limitations
- **Live YouTube direct download blocked on test network:** YouTube served SABR-only streams (40 adaptive formats, 0 direct URL/cipher); alternate Innertube clients ANDROID/IOS/TV/WEB_EMBEDDED failed; yt-dlp reference refused. Overlay shows an honest notice; no fake MP3/4K button. Deterministic YouTube fixture + generic mp4 download work and ffprobe confirms H.264+AAC playable (788,493 B, SHA-256 3bb938fb...).
- **4K/1440p:** engine has no muxer/single-destination job, so video-only DASH above 1080p is not offered; progressive + audio fallback implemented; documented in KNOWN-LIMITATIONS.
- **Firefox overlay runtime** not completed (takeover G3 3/3 PASS; 100/100 unit tests built same source). Edge fixture CDP interception failed; live YouTube + generic passed. Physical context-menu click tested Chrome only; Firefox/Edge menu wiring API/unit tests.
- **Runtime prerequisite:** framework-dependent .NET 10 host, system Evergreen WebView2, no .NET/WebView2 runtime bundled; `ensure-dotnet10.ps1` silently downloads/installs .NET 10 only if missing (not exercised on missing-runtime machine). Not a clean VM; fresh Windows user profile/uninstall cycle not run to completion. Installer wrapper elevation did not complete in tester's non-interactive session; appended inner installer ran silently exit 0 with identical final payload; normal-env wrapper install verified earlier (app-team 19/19 T5).
- Unsigned binaries (SmartScreen warning); TLS matrix unchanged (TLS 1.3 only, no TLS 1.2, no resumption/PSK/0-RTT, no HTTP/2/3, no proxy CONNECT/custom CA).
- Open low-priority audit items: IH-003 download.add folder param returns E_INTERNAL instead of E_INVALID_PARAM; IH-004 repo nmh registry.json lacks Edge entry (installer writes Edge key); untracked scratch folders/%SystemDrive% remain local only; feature gaps (scheduler/clipboard monitor etc.) in docs/ROADMAP.md.

## Proof index
- Release: `logs/release-v04.md`, `docs/release-notes-v0.4.0.md`, README.md.
- Full matrix: `logs/full-matrix.md` — PASS 12/12, 411.7 s (native 153/153, NMH 36/36, UI 73/73, ext 100/100, lint, build, spike 12/12, fuzz 4/4, ACL, Firefox G3 5/5, pd-gate 1 GiB PASS).
- Tester: `logs/tester-e2e-v04.md`, `logs/t6-install-final-v04.md/.json`, `logs/t6-e2e-chrome-v040.json`, `logs/t6-menu-repro.json`, `logs/t6-overlay-chrome-evidence.json`; screenshots `logs/tester-shots/`.
- Extension: `logs/t1a-auto-takeover.md`, `logs/t1b-contextmenu.md`, `logs/t1c-overlay.md`, `docs/ext-reverse-engineering.md`, `docs/ext-overlay.md`.
- Installer/host: `logs/t2-uninstall-fix-v04.md` (final build), `logs/t2-install-v04.md` (earlier build), `logs/t2-final-wrapper.md`, `logs/t2-native-attempts.md`, `docs/adr/0005-slim-shell-host.md`, `docs/install-v04.md`.
- Logo: `docs/logo-unification.md`, `docs/screenshots/logo-proof.png`, `assets/logo/verify_assets.py`.
- Comparison: `docs/comparison-v04.md`, `docs/humanize-v04.md`, `logs/t4-comparison.md`, `logs/t4-humanize.md`.
- Search: `docs/t5-windows-search.md`, `logs/t5-windows-search.md`, `logs/t6-install-final-v04.md`.
- Audit/issue hunt: `docs/idm-parity-matrix.md`, `docs/ISSUE-HUNT.md`, `docs/ROADMAP.md`, `logs/audit-v04.md`.
- Verifier: `logs/verifier-v0.4.0.md`.
- Release: `https://github.com/morshedmilton/blood-idm/releases/tag/v0.4.0`; owner-only items `docs/OWNER-ACTIONS.md`.
