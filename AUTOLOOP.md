# AUTOLOOP — nonstop autonomous workflow rules

> **Current loop: v0.3.0 "PUBLIC LAUNCH" (T0–T8) in progress.** v0.2.0 G1–G9 history is complete below; evidence `logs/FINAL-REPORT-v0.2.0.md`, verifier `logs/verifier-independent.md`. v0.3 progress and heartbeats: `logs/heartbeat-v03.md`, per-task logs under `logs/` (`t0-reverify.md`, `t1-publish.md`, `audit-v03.md`, ...), owner checklist `docs/OWNER-ACTIONS.md`.

Source of truth: `STATE.json` (lead-owned) + `BLOCKED.md` + `logs/` must match reality after every task. Owner-only steps live in `docs/OWNER-ACTIONS.md`.

## v0.3.0 "PUBLIC LAUNCH" checklist (T0–T8)

Tick only after the evidence file exists; the independent verifier (T8) re-checks every claim.

- [x] **T0 — Re-verify v0.2.0 claims:** hashes, tag, CI, release assets; asset-count mismatch fixed (3 → 6). `logs/t0-reverify.md`.
- [x] **T1 — Publish v0.2.0 public:** `gh release edit v0.2.0 --draft=false --latest`; anonymous release page 200 and installer download 200 / 48,542,908 B. `logs/t1-publish.md`.
- [x] **T2 — Brand assets:** blood-drop logo set in `assets/logo/` (16px favicon → 4K, dark/light, .ico, 1280×640 banners), commit `cedb479`.
- [ ] **T3 — World-class README + repo-wide local-path purge** (readme-team): zero local machine paths, real screenshots, badges/tables.
- [ ] **T4 — Glass UI rewrite, Blood-native** (ui-team): BloodUI + DWM glass; fallback documented if spike fails.
- [ ] **T5 — Self-contained installer** (installer-team): bundled runtimes, fresh no-runtime install PASS, `logs/install-fresh-v03.md`.
- [ ] **T6 — Extension final** (ext-team): Chrome 20/20, Firefox 5/5, Edge sideload, store-ready packages + listings.
- [x] **T7 — Full codebase audit & hygiene:** secret scan clean, `.mcp.json` removed, `.gitignore` secrets, lint + UI 73/73 + ext 62/62 green, CI latest run `52331302959` success, TLS matrix / SmartScreen / fresh-VM honesty in `docs/KNOWN-LIMITATIONS.md`; report `logs/audit-v03.md`.
- [ ] **T8 — v0.3.0 release + independent verifier + public proof** (release-team).

## v0.3 owner pre-authorizations (execute directly; never stop to ask)

- Allowed: publish GitHub releases publicly, repo metadata edits via `gh`, Windows Firewall ON (already ON), ADR 0003 accepted for now, push via `gh`.
- Never: spend money, log into non-GitHub accounts, delete the repo, commit secrets/tokens.
- Anti-stuck: heartbeat to `logs/heartbeat-v03.md` every ≤15 min, 3-strike rule, never idle, blocked items go to `BLOCKED.md` and the team moves on.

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
2. **Agency inventory:** read `%USERPROFILE%\.agency-agents` first, record every persona/capability in `logs/agency-agents-inventory.md`, then assign by capability. MCP servers and plugins are used directly (no user permission needed).
3. **Deterministic gates:** nothing passes without a script exit code + file existence saved under `logs/`; subagent claims are never trusted; cold verdicts (cache off). At each milestone an INDEPENDENT verifier agent cross-checks claim vs actual log before done.
4. **Git:** lead owns timeline/tags/STATE.json; teams commit only their own scoped files (small commits, simple words like `add`/`fix`/`update`), then lead pushes `origin/main` after verification. Keep `STATE.json`, `BLOCKED.md` and this file current.
5. **Stall protection (watchguard):** 5-min heartbeat (file mtime, git HEAD, session files, STATE.json) → `logs/watchguard.jsonl`. STALLED (30 min no signal) → 10-min grace → provider/backoff log check → AmendWorkflow: cache replay + FRESH agent on the same phase. Caps: 3 recoveries/phase, 6/run, 12h wall-clock → when a cap triggers, NEVER full stop: write a checkpoint report, change strategy, keep working.
6. **3-strategy limit / circuit breaker:** a command fails → find root cause → alternative (tool install, different API, different architecture). Before 3 distinct strategies are tried, nothing may be called "blocked". Same failing fix repeated is forbidden.
7. **No auto (owner-only):** any payment, store submission, code-signing purchase, or non-GitHub account login. For v0.3 the owner pre-authorized release publishing, repo metadata, firewall ON and ADR 0003 accept-for-now (see the v0.3 section above). Owner-only steps live in `docs/OWNER-ACTIONS.md` and are marked owner-only/not auto-done.
8. **Clean-room + safety:** 100% Blood core; no secrets printed or stored (`gh` token only in-process from `git credential fill`); no destructive commands without owner confirmation.
9. **Progress visibility:** update the progress board at each milestone; keep a live signal (mtime) showing work is running.

## Exit condition (only stop)

- **GOAL 100/100:** G1–G9 all green + push complete → final message `GOAL 100/100 — LOOP COMPLETE` + gates table (G1–G9) + summary of `docs/OWNER-ACTIONS.md` + final report artifact.
- **Owner-only remainder:** every remaining item is genuinely owner-only (publish / money / account decision) → final report + `docs/OWNER-ACTIONS.md`. Until either condition holds, do not stop.
