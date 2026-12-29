# Blood IDM v0.4.0 — Final Report

- Date: 2026-12-29 (Asia/Dhaka).
- Release: https://github.com/morshedmilton/blood-idm/releases/tag/v0.4.0 (draft=false, 7 assets).
- Final wrapper install verified in elevated shell exit 0 + T5 19/19 (logs/t2-final-wrapper.md). Final installer: **6,118,206 B (5.83 MiB)**, SHA-256 `2e625e90ab4c62887f35dfaceec8813d2faf6f501a7206d9eb0c1498ea02f17c` (< 11.98 MB hard cap; < 10 MB target).
- Release proof: `logs/release-v04.md`. Independent verifier: `logs/verifier-v0.4.0.md`.

## Owner summary (Bangla, 5 lines)
v0.4.0 public release live — installer 6.12 MB (IDM-এর 11.98 MB-এর অনেক ছোট), এক্সটেনশন click-auto-takeover ও right-click menu ঠিক।
Owner-এর in-app logo সব জায়গায় এক, README humanized + measured comparison, Windows Search থেকে launch, full matrix 12/12 PASS।
সীমাবদ্ধতা: এই নেটওয়ার্কে live YouTube SABR-only বলে direct download হয়নি; 4K muxer নেই; Firefox overlay runtime ও clean-VM test বাকি।
Independent verifier প্রথমে PASS WITH GAPS 83.5/100 দিয়েছিল; gap fix-এর পর final re-audit চলছে — নিচে scorecard ও proof।

## Scorecard (independent verifier v0.4.0)
Verifier report: **PASS WITH GAPS — 83.5/100** at audit time (before final gap closures). Verifier breakdown:

| Task | Weight | Verifier | Key evidence / gap |
|---|---:|---:|---|
| T0 re-verify v0.3 | 5 | 5/5 | `logs/t0-reverify-v04.md` — 7/7 + 6/6 digests, release pages/assets |
| T1a auto-takeover | 12 | 12/12 | Chrome 9/9, Edge 2/2, Firefox 3/3, cold-start PASS, `logs/t1a-auto-takeover.md` |
| T1b context menu | 8 | 7/8 | always enabled + Chrome headed physical click job 985,088 B; Firefox/Edge physical click not exercised |
| T1c overlay/YouTube/any-site | 10 | 6/10 | overlay+menu live Chrome/Edge, fixture 360p+audio playable, generic download; live YouTube SABR-only, no 4K muxer, Firefox overlay runtime incomplete, Edge fixture CDP fail — documented |
| T2 installer <11.98 MB | 25 | 19/25 | 6,118,206 B PASS; framework host 1,995,051 B no runtime bundled; gaps: final build install evidence missing at audit (now final 2e625e90 installed/verified by tester), fresh-profile/no-.NET/uninstall untested |
| T3 logo unified | 10 | 10/10 | owner in-app logo regenerated everywhere, verify_assets ALL CHECKS PASS, `docs/logo-unification.md` |
| T4 README humanized + comparison | 15 | 14/15 | measured Blood/IDM/FDM numbers cited; FDM only default-settings run (1/8/16/startup not measured) |
| T5 Windows Search | 3 | 3/3 | 19/19 PASS incl. click+Enter launch; AUMID/App Paths/Keywords fixed |
| T6 independent tester E2E | 4 | 2.5/4 | Chrome E2E 6/6, headed menu, overlay fixture, full matrix 12/12; live YouTube SABR, fresh Windows profile/uninstall and Edge independent rerun not completed |
| T7 release + verifier | 8 | 5/8 | release/tag/7 assets/anon 200 verified; missing referenced logs/STATE drift at audit (fixed in closure), tag retagged mid-audit |

**Gap closures after the 83.5 audit:** path gate PASS (hardcoded tester path removed), final installer 2e625e90 installed via inner exit 0 + installed hashes match (engine b864910d, NMH 43dcef0d, shell 64168b19, loader dd047a01, register script 5076542d); T5 19/19 PASS; `logs/release-v04.md` + this report added; STATE/T2 inner size corrected; release asset + notes updated. Verifier re-audit requested; final score may change; no claim of 100/100.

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
- Installer/host: `logs/t2-install-v04.md`, `logs/t2-native-attempts.md`, `docs/adr/0005-slim-shell-host.md`, `docs/install-v04.md`.
- Logo: `docs/logo-unification.md`, `docs/screenshots/logo-proof.png`, `assets/logo/verify_assets.py`.
- Comparison: `docs/comparison-v04.md`, `docs/humanize-v04.md`, `logs/t4-comparison.md`, `logs/t4-humanize.md`.
- Search: `docs/t5-windows-search.md`, `logs/t5-windows-search.md`, `logs/t6-install-final-v04.md`.
- Audit/issue hunt: `docs/idm-parity-matrix.md`, `docs/ISSUE-HUNT.md`, `docs/ROADMAP.md`, `logs/audit-v04.md`.
- Verifier: `logs/verifier-v0.4.0.md`.
- Release: `https://github.com/morshedmilton/blood-idm/releases/tag/v0.4.0`; owner-only items `docs/OWNER-ACTIONS.md`.
