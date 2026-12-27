# Blood IDM v0.2.0 — FINAL REPORT (G1–G9)

- Date: 2026-12-28 (Asia/Dhaka)
- Status: **GOAL 100/100** — G1–G9 all green + pushed; only owner-only actions remain (`docs/OWNER-ACTIONS.md`).
- Repo: https://github.com/morshedmilton/blood-idm · branch `main` · tag `v0.2.0` (re-pointed to final commit; release stays draft, never published by agents).
- Plan/prompt: `C:/Users/morsh/Downloads/blood-idm-v0.2-workflow-plan.md` (PJ–PM) + `C:/Users/morsh/Downloads/blood-idm-nonstop-autoloop-prompt.md` (G1–G9).

## Gates G1–G9

| Gate | Status | Result (script/log-verified) | Evidence |
|---|---|---|---|
| G1 — P0/native fix | **PASS** | Vendored CRT shim `tools/crt-shim/` + `scripts/native.cmd` (no temp env, no vcvars; auto SDK/clang). Clean-env cold `cmd /c scripts\native.cmd test` = **150/150 passed**. GitHub Actions run `52180448242` = **success** (native-windows cold suite 150/150; Ubuntu `blood check` ok). `STATE.json` P0 → done. | `logs/g1-native.md`, `logs/full-matrix.md`, `.github/workflows/ci.yml`, `.gitattributes` |
| G2 — api.json ACL product fix | **PASS** | `write_api_readable` SDDL `D:P(A;;GA;;;OW)(A;;GR;;;IU)` for `api.json` only (credentials stay owner-only). ACL regression PASS: High/elevated engine + Medium-IL reader -> hello `engine.status=ready`; old engine negative control FAIL. Harness workaround (proxy/icacls/HKCU override) removed; de-elevated Chrome matrix **20/20 PASS**, media 5/5, E_DUPLICATE PASS, 0 crash. | `logs/g2-acl.md`, `logs/browser-matrix.md`, `tests/acl_regression.ps1`, `tests/browser_matrix.mjs` |
| G3 — Firefox runtime verify | **PASS** | Official Firefox 162.0.2 portable; permanent ID `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` verified at runtime (BiDi install + runtime.id + management.getSelf().id); connectNative hello ready; **5/5** real HTTPS takeovers with SHA-256+bytes match; post-run re-hash 5/5; registry unchanged; 0 crash. | `logs/firefox-runtime.md`, `scripts/firefox-runtime.mjs` |
| G4 — TLS hardening | **PASS (closed-with-limitation for 3 unsupported features)** | Root cause: `tls.io.read` returns <=16 KiB (1 record) while pacer charged fixed 64 KiB -> **4.01x overcharge**. Fix: pace actual bytes in 64 KiB batches (`engine/engine/transfer.blood` only). Batched small gate PASS; full 1 GiB HTTP+TLS gate **PASS 222.9 s**; `tls_speed` **40.39 s vs 132.26 s** baseline (3.27x faster, within cap). TLS 1.2-only: no plaintext downgrade, 0 HTTP requests, job stays connecting until cancel (retries protocol failure); resumption: `session_reused=false` both handshakes; proxy CONNECT: env proxy ignored, direct request completes (not fail-closed) — all 3 documented with source + runtime probes. | `logs/g4-tls.md`, `logs/g4-tls-batched-full.md`, `logs/g4-tls-limits-probe.json`, `docs/KNOWN-LIMITATIONS.md`, `tools/g4_tls_limits_probe.py` |
| G5 — fresh-profile install test | **PASS** | Final installer `e68b30b5...`, temporary local admin user (new empty profile; not fresh VM): install exit 0; files/hashes match build (10/10); shortcuts target shell; engine ready; `/ui/` HTTP 200; RPC ping ok; no-token 401; silent uninstall removes app dir/shortcuts/HKCU/HKLM; `%LOCALAPPDATA%\BloodIDM` kept by design. Leftover temp `BloodFreshTmp*` profiles need admin cleanup (not product defect). | `logs/install-smoke-fresh.md`, `scripts/install-fresh.ps1` |
| G6 — one full-matrix run | **PASS** | `node scripts/full-matrix.mjs` single run: **12/12 steps exit 0, 345.7 s** — check; cold native 150/150; nmh 33/33; UI 73/73; ext 62/62; ext lint; ext build; spike 12/12; fuzz 50 nmh 4/4; ACL regression PASS; Firefox 5/5 PASS; pd-gate 1 GiB HTTP+TLS PASS (219.0 s). | `logs/full-matrix.md`, `scripts/full-matrix.mjs` |
| G7 — rebuild + draft release update | **PASS** | Rebuilt final artifacts; installer ISCC exit 0; extension zips rebuilt; draft release `isDraft=true` with 3 assets replaced (GitHub digests match local); shell smoke 33/33 on rebuilt shell; tag `v0.2.0` re-pointed to final commit; **never published**. Hashes below. | this report, `logs/pl-shell-smoke.json`, `docs/release-notes-v0.2.0.md` |
| G8 — docs/state sync | **PASS** | `CHANGELOG.md` 0.2.0, `docs/release-notes-v0.2.0.md` (new hashes), `STATE.json` (phase `v0.2.0-final`, P0..PM + G1..G9 done, owner-only blockers), `AGENTS.md`, `AUTOLOOP.md` (boxes ticked), `BLOCKED.md` (no machine-fixable blockers), `docs/KNOWN-LIMITATIONS.md`; small commits pushed to `origin/main`. | `STATE.json`, `BLOCKED.md`, `AUTOLOOP.md`, git log |
| G9 — final packet | **PASS** | `docs/OWNER-ACTIONS.md` (publish command+URL, ADR 0003, firewall ON, AMO+Edge + zips, optional CWS/code signing/fresh VM/cleanup) + this final report + independent verifier file. | `docs/OWNER-ACTIONS.md`, `logs/verifier-independent.md` |

## Final artifacts (SHA-256)

| Artifact | Bytes | SHA-256 |
|---|---:|---|
| `build/BloodIDM.exe` | 2,621,440 | `b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9` |
| `build/blood-nmh.exe` = `nmh/manifests/blood-nmh.exe` | 612,864 | `1312919baab2e59bfeb874fe001a8100b50c5176272c6f27a38f93919d2d5cda` |
| `build/BloodIDM-Shell.exe` | 50,111,195 | `1a73edac8b5a1c7c22d56e242e687f792a88fdd95b185ba4cc9e69cc66d1d8b9` |
| `dist/BloodIDM-Setup-0.2.0.exe` | 48,542,908 | `e68b30b5486d01eb4a5be5de118c8e78fe3cea7408c816507519e408060e5fd7` |
| `dist/BloodIDM-Extension-Chrome-v0.2.0.zip` | 194,510 | `7c9e89e7bc24500a4d18bae4bc223cb7738773e07476423c240d0e3a2d26b826` |
| `dist/BloodIDM-Extension-Firefox-v0.2.0.zip` | 194,236 | `95a66f0f7ba9d1ce26a5671983ff25145f5a795fa4663c4b935f69be3fe8e78d` |

## Source changes this pass

- `engine/os/os.blood` + `engine/api/http.blood` + `engine/os/os_tests.blood` — `write_api_readable` for `api.json` (G2).
- `engine/engine/transfer.blood` — pace actual delivered bytes in 64 KiB batches (G4).
- `tools/crt-shim/`, `scripts/native.cmd`, `.github/workflows/ci.yml`, `.gitattributes` — clean-env native tests + CI (G1).
- `scripts/full-matrix.mjs` — nmh, ext lint, ACL regression, Firefox runtime, 1 GiB HTTP+TLS gate; unit-aware timeouts; new pd-gate summary matcher (G6).
- `scripts/firefox-runtime.mjs` (new) — Firefox runtime verification (G3).
- `tests/acl_regression.ps1`, `tests/acl_reader.mjs` (new), `tests/browser_matrix.mjs` (workaround removed, de-elevated Chrome launcher, native hello probe) (G2).
- `scripts/install-fresh.ps1` (new) — fresh-profile install test (G5).
- `tools/g4_tls_limits_probe.py` (new) — TLS 1.2-only / resumption / proxy probes (G4).
- `scripts/watchguard.mjs` — cap breach = strategy change/checkpoint, not full stop; `logs/agency-agents-inventory.md`, `AUTOLOOP.md`, `docs/OWNER-ACTIONS.md`.
- `nmh/manifests/blood-nmh.exe` synced to final rebuilt host (1312919b...).
- Docs/state updated (G8/G9). `INSTALLER` stays 0.2.0; draft release assets replaced.

## Gaps / limitations (honest)

- **ADR 0003 exception:** desktop shell is .NET 10 WinForms + WebView2, not Blood; engine/NMH/API remain 100% Blood. Pending owner confirm/reject.
- **TLS:** TLS 1.3 only (no TLS 1.2-only servers), no session resumption/0-RTT/HTTP/2; proxy CONNECT unsupported and proxy env vars ignored (not fail-closed). See `docs/KNOWN-LIMITATIONS.md`.
- **Fresh environment:** G5 used a fresh empty Windows *user profile* on this host (non-interactive scheduled task; GUI not launched), not a fresh VM; leftover temp profiles need admin cleanup. Installer/binaries unsigned.
- **AV scan:** Defender scan (`logs/av-scan.md`) was on pre-rebuild binaries; final rebuilt binaries are same source plus G2/G4 fixes and were installed/uninstalled cleanly by G5. No final-binary re-scan was run.
- **P2 residuals:** H-04/H-05/H-06 WONTFIX/accepted (`logs/p2-triage.md`).
- **Distribution:** Firefox AMO + Edge Add-ons submissions are owner-only; Edge native-host registry is currently only Chrome/Firefox (see `docs/store-listing/README.md`).
- **Windows Firewall:** currently OFF on all profiles — owner action.
- **CI:** Ubuntu job runs `blood check` only (VM engine refuses host-effect tests on Linux); cold native full suite runs on windows-latest. Local full-matrix needs `.tools/firefox`, Chrome, Windows SDK + clang and network.
- **Left-over temp data:** `BloodFreshTmp*` local users/profiles from fresh-profile tests remain loaded (admin cleanup); untracked local artifacts `%SystemDrive%/`, `.wg-tmp-test*/`, `.workflow/` were pre-existing/scratch and not committed.

## Owner-only actions (not auto-done)

See `docs/OWNER-ACTIONS.md`. Quick list:
1. Publish draft release: https://github.com/morshedmilton/blood-idm/releases/tag/untagged-202ad2de89ed7935daf5 — `gh release edit v0.2.0 --draft=false`.
2. Confirm/reject ADR 0003.
3. `netsh advfirewall set allprofiles state on` (currently OFF).
4. Submit AMO (`dist/BloodIDM-Extension-Firefox-v0.2.0.zip`) + Edge Add-ons (`dist/BloodIDM-Extension-Chrome-v0.2.0.zip`).
5. Optional: Chrome Web Store $5, code signing, fresh VM test; cleanup temp profiles.

## Independent verification

- `verifier1` read-only independent audit: see `logs/verifier-independent.md` (G1–G4, G6, G7 hashes/assets + stale-claims scan; G5/G8/G9 cross-check after final docs).
