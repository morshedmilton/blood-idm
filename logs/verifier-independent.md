# Independent verification — G1–G9

Verifier: `verifier1` (read-only subagent; no edits, no commits). Date: 2026-12-28.

## Round 1 — G1–G7 audit (as of HEAD 0d2054d / before final fixes)

| Gate | Verdict | Notes |
|---|---|---|
| G1 | PASS (technical) | Vendored shim + cold 150/150 in logs/g1-native.md; CI run 52180448242 both jobs success at 602c4f8. |
| G2 | PASS | `write_api_readable` SDDL + call site verified; matrix workaround removed (no proxy/icacls grant/HKCU override); ACL PASS + negative control; matrix 20/20 de-elevated. |
| G3 | PASS | Firefox 162.0.2, permanent gecko ID at runtime, hello ready, 5/5 SHA-256 takeovers; temporary add-on limitation disclosed. |
| G4 | PASS (TLS) | transfer.blood paces actual bytes in 64 KiB batches; full 1 GiB gate PASS, tls_speed 40.390 s; limits probe covers tls12_only/resumption/proxy. |
| G6 | PASS | logs/full-matrix.md single run 12/12 PASS, 345.7 s. |
| G7 | FAIL at that time (docs/tag only; artifacts correct) | Local hashes + release asset digests matched, but release body had old hash table and tag was not yet on final commit. |
| G5 | NOT VERIFIED YET | final-installer rerun in progress at that time. |
| G8/G9 | NOT VERIFIED YET / stale at that time | docs update in progress. |

## Fixes applied after round 1

- Draft release body replaced from final `docs/release-notes-v0.2.0.md` (final hash table, `isDraft=true`, 3 asset digests match; stable tag URL, no untagged/old hashes).
- Tag `v0.2.0` force-moved to final commit (unpublished draft; never published by agents).
- `docs/release-notes-v0.2.0.md` date fixed to 2026-12-28; stale CI statements fixed in `docs/KNOWN-LIMITATIONS.md` and `logs/g1-native.md`.
- `build/pd_gate-g4-trace.exe` removed.
- `STATE.json` phase `v0.2.0-final`, P0..PM + finalGates G1..G9 done, blockers owner-only; `BLOCKED.md` owner-only; `AUTOLOOP.md` G1–G9 ticked; `AGENTS.md` snapshot updated.
- `logs/browser-matrix.md` rerun on FINAL binaries (engine `b864910d...`, host `1312919b...`): 20/20 PASS, SHA-256 matches, media 5/5, E_DUPLICATE, 0 crash.
- `logs/install-smoke-fresh.md`: final installer `e68b30b5...` fresh-profile PASS (10/10 files/hashes, /ui/ 200, RPC ping ok, no-token 401, uninstall clean).
- Historical logs with pre-G7 hashes (`av-scan.md`, `p2-triage.md`, `install-smoke-v0.2.md`, `workflow-v0.2-report.md`) marked historical/superseded.

## Round 2 — final re-audit (verifier1 reply, PASS)

Verifier re-audited at HEAD `2883f7a` (before the final bookkeeping commit `d12274c`/next docs commit):
- **G5 — PASS.** `logs/install-smoke-fresh.md`: final installer `e68b30b5...`, Overall PASS; fresh user/empty appdata, install exit 0, 10/10 files, installed hashes == build, elevated engine ready, `/ui/` HTTP 200, RPC ping ok, no-token 401; uninstall removes app dir/shortcuts/HKCU/HKLM.
- **G7 — PASS.** tag `v0.2.0` = HEAD/origin; `gh release view v0.2.0`: isDraft=true, 3 assets digests match (`e68b30b5...`, `7c9e89e7...`, `95a66f0f...`); body contains final exe hash `b864910d...`, no old `A071...`/`C9A6...`, no untagged URL in body.
- **G8 — PASS.** STATE phase `v0.2.0-final`, P0 done, finalGates all done; BLOCKED owner-only; AUTOLOOP G1–G9 ticked; release notes date `2026-12-28`; CI-green/trace-removal fixes verified; tracked worktree clean.
- **G9 — PASS.** OWNER-ACTIONS covers publish command/URL, ADR 0003, firewall ON, AMO/Edge, optional CWS/signing; FINAL-REPORT has G1–G9 PASS table + final hashes.
- Remaining minor items raised: `STATE.json` lastGreenCommit vs HEAD, `logs/install-smoke-fresh.md` step-8 cleanup line vs leftover profiles, verifier file not yet tracked. All three were fixed in the following commit (STATE note added; cleanup correction appended to the log; this verifier file committed). Final tag moved to that commit.

Round-1 verdicts remain PASS for G1–G4/G6; all flagged doc/tag/release items are resolved. No unresolved machine-fixable issue known.
