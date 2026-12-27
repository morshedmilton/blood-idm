# AUTOLOOP — nonstop autonomous workflow rules

> **Final status: G1–G9 COMPLETE.** Evidence: `logs/FINAL-REPORT-v0.2.0.md`; independent verifier: `logs/verifier-independent.md`. Only owner-only actions remain (`docs/OWNER-ACTIONS.md`).

Source of truth: `STATE.json` + `BLOCKED.md` + `logs/workflow-v0.2-report.md` must match reality after every phase. Owner checklist: `docs/OWNER-ACTIONS.md`.
Plan: `C:\Users\morsh\Downloads\blood-idm-v0.2-workflow-plan.md` (PJ → PK → PL → PM). Nonstop goal prompt: `C:\Users\morsh\Downloads\blood-idm-nonstop-autoloop-prompt.md` (G1–G9).

## Memory rule (auto-apply to every prompt)

> "Owner je prompt e deyna keno: stated goal ta 100/100 fulfill na howa porjonto nonstop autonomous agentic AI workflow loop cholte thakbe. Kono machine-fixable jinish 'follow-up', 'blocked' ba 'pending' boliye fele theme jabe na. Stall/agent death hole auto-recover korbe (cache replay + fresh agent). Owner ke barmbar reply dite dibe na. Stop hobe shudhu 2 bhabe: (1) goal 100/100 complete — tahole final report + OWNER-ACTIONS.md; (2) baki SHOB kichu genuinely owner-only (publish/taka/account decision) — tahole final report + OWNER-ACTIONS.md. Infinite loop ba stuck hobar theke bachte: per-item attempt counter, 3 strategy limit, circuit breaker, budget — kintu egulo trigger korle FULL STOP na, approach bodle kaj continue korbe."

## Goal checklist — 100/100 (all green = deterministic, script-verified)

All unchecked initially. Tick only after the deterministic gate + an independent verifier cross-check of claim vs real log.

- [x] **G1 — P0/native fix:** default `cmd /c scripts\native.cmd test` passes with no temp hacks (vendor CRT shim in `tools/crt-shim/` + `scripts/native.cmd` path, or install VS Build Tools C++ workload); `STATE.json` P0 → `done`. Try CI (GitHub Actions); if the Blood runner is unavailable, record it in KNOWN-LIMITATIONS — CI does not block the goal.
- [x] **G2 — api.json ACL product fix:** `write_owner_only` DACL grants INTERACTIVE USER read access (or engine enforces non-elevated), so elevated engine + normal browser native host works; remove the harness workaround; regression test: elevated engine + de-elevated reader → hello success.
- [x] **G3 — Firefox runtime verify:** install Firefox (portable/zip enough) → load extension → permanent ID `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` matches → `connectNative` hello → real takeover ≥3 sites with SHA-256 → `logs/firefox-runtime.md`.
- [x] **G4 — TLS hardening:** find TLS speed-cap slowness root cause (profile/benchmark evidence) + fix. TLS 1.2-only, session resumption, proxy CONNECT: implement if `pkg/tls` supports; after 3 different strategies truly infeasible → verify fail-closed behaviour and write it precisely in KNOWN-LIMITATIONS; status "closed-with-limitation", not blocked.
- [x] **G5 — Fresh profile install test:** fresh/clean Windows user profile (least-intrusive isolation) → default-path install → engine up → `/ui/` 200 → RPC ping → clean uninstall → `logs/install-smoke-fresh.md`.
- [x] **G6 — Full matrix green in one run:** cold native test (`BLOOD_NO_VERDICT_CACHE=1`, `BLOOD_TEST_COHORT=0`) + ui 73/73 + ext 62/62 + nmh + fuzz + 1 GiB pd-gate + G3 Firefox log — all in one `scripts/full-matrix.mjs` run → log file.
- [x] **G7 — Rebuild + draft release update:** rebuild `BloodIDM.exe`, `BloodIDM-Shell.exe`, installer; update release-notes SHA-256 table; replace draft release assets (delete old, upload new). Publish NEVER. Tag re-point/force-push or v0.2.1 is root's decision.
- [x] **G8 — Docs/state sync:** CHANGELOG, release notes (new hashes), STATE.json (P0..PM done + phase `v0.2.1-ready` or `v0.2.0-final`), AUTOLOOP.md, BLOCKED.md (no machine-fixable items — owner-only only); small commits + push by root.
- [x] **G9 — Final packet:** `docs/OWNER-ACTIONS.md` one page (publish command + URL, ADR 0003 confirm/reject, firewall ON command, AMO + Edge Add-ons steps with zip paths, optional CWS $5 + code signing) + final report artifact: gates table (G1–G9), gaps, evidence links.

## Execution rules

1. **Parallel:** independent streams (G1, G2, G3, G4, G5) run at the same time; root/lead owns the timeline and git.
2. **Agency inventory:** read `C:\Users\morsh\.agency-agents` first, record every persona/capability in `logs/agency-agents-inventory.md`, then assign by capability. MCP servers and plugins are used directly (no user permission needed).
3. **Deterministic gates:** nothing passes without a script exit code + file existence saved under `logs/`; subagent claims are never trusted; cold verdicts (cache off). At each milestone an INDEPENDENT verifier agent cross-checks claim vs actual log before done.
4. **Git:** root/lead alone runs git add/commit/push/tag; subagents NEVER commit (index lock). Small commits with simple words; push `origin/main` after each verified change; keep `STATE.json`, `BLOCKED.md` and this file current.
5. **Stall protection (watchguard):** 5-min heartbeat (file mtime, git HEAD, session files, STATE.json) → `logs/watchguard.jsonl`. STALLED (30 min no signal) → 10-min grace → provider/backoff log check → AmendWorkflow: cache replay + FRESH agent on the same phase. Caps: 3 recoveries/phase, 6/run, 12h wall-clock → when a cap triggers, NEVER full stop: write a checkpoint report, change strategy, keep working.
6. **3-strategy limit / circuit breaker:** a command fails → find root cause → alternative (tool install, different API, different architecture). Before 3 distinct strategies are tried, nothing may be called "blocked". Same failing fix repeated is forbidden.
7. **No auto:** release publish, any payment, store submission, code-signing purchase, firewall change, or owner account decisions. Draft release create/update is allowed. Owner-only steps live in `docs/OWNER-ACTIONS.md` and are marked owner-only/not auto-done.
8. **Clean-room + safety:** 100% Blood core; no secrets printed or stored (`gh` token only in-process from `git credential fill`); no destructive commands without owner confirmation.
9. **Progress visibility:** update the progress board at each milestone; keep a live signal (mtime) showing work is running.

## Exit condition (only stop)

- **GOAL 100/100:** G1–G9 all green + push complete → final message `GOAL 100/100 — LOOP COMPLETE` + gates table (G1–G9) + summary of `docs/OWNER-ACTIONS.md` + final report artifact.
- **Owner-only remainder:** every remaining item is genuinely owner-only (publish / money / account decision) → final report + `docs/OWNER-ACTIONS.md`. Until either condition holds, do not stop.
