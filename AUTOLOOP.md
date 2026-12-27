# AUTOLOOP — nonstop autonomous workflow rules

User directive (2026-12-27): keep working until the Blood IDM v0.2 workflow plan is 100/100 complete. Do not stop to ask the user for replies between phases; use parallel specialist agents and MCP/plugins; avoid stuck loops.

## Source of truth
- Plan: `C:\Users\morsh\Downloads\blood-idm-v0.2-workflow-plan.md` (PJ -> PK -> PL -> PM + Watchguard + owner manual actions).
- `STATE.json` gates + `BLOCKED.md` + `logs/workflow-v0.2-report.md` must match reality after every phase.
- Persistent goal in DeepSeek Harness memory: goal id `goal-0e467aa5-ed07-48c3-b63e-f3abb7f7888b`; knowledge graph entity `Blood IDM v0.2 autonomous loop`.

## Loop rules
1. Never pause for a status reply. At each boundary: check `STATE.json`, pick the next eligible work, keep going.
2. Run independent workstreams in parallel (PK-1 IDs, PK-2 matrix, PL shell, PM release prep, docs/audit). Root owns git; subagents never commit.
3. Every gate must be proven by a script/command output saved under `logs/`. No claim without a log. No fake green.
4. Bounded retries: 3 attempts per failing check, then write the exact failing command + error to `BLOCKED.md`, try an alternate path, and move to other eligible work. Never repeat the same failed attempt blindly.
5. Clean-room, 100% Blood core, no secrets printed, no destructive commands without owner confirmation.
6. Small commits with simple words (`add`, `fix`, `update`); push to `origin/main` after each verified change; keep `STATE.json` and this file current.
7. Owner-only actions (publish release, store submissions/fees, code signing purchase, re-enable Windows Firewall) are prepared + documented, never auto-done.
8. If all work is blocked on owner-only actions, stop and report the exact owner checklist; otherwise continue.
