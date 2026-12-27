# Blood IDM — DeepSeek Harness continuation guide

This file is read automatically at the start of every DeepSeek Harness session in this repo.
Before doing anything, read these in order:

1. `AGENT.md` — master engineering prompt (phases, gates, clean-room rules, self-loop). Authoritative.
2. `STATE.json` — current phase, current task, gate status, last green commit.
3. `BLOCKED.md` — any open blocker (exact failing commands).
4. `CHANGELOG.md` — what exists in each phase (P0..PI).
5. `README.md` — product overview, features, install.
6. `docs/specs/*.md` — frozen specs (FRD, engine-spec, nmh-protocol, ui-spec); `docs/adr/*.md` — architecture decisions.
7. `logs/*.md` — recorded verification evidence (full-matrix, hardening-review, install-smoke, release-draft, etc.).

## Autonomous loop

Read `AUTOLOOP.md` and `BLOCKED.md` before continuing work. The loop keeps running until the v0.2 plan is 100% done; never stop for a status reply.

## Current snapshot (as of 2026-12-28)

- Work is **v0.2.0-final**: PJ, PK, PL, PM and G1–G9 complete; independent verifier cross-check in `logs/verifier-independent.md`; final report `logs/FINAL-REPORT-v0.2.0.md`.
- Final artifacts (SHA-256): `BloodIDM.exe` 2,621,440 B `b864910d...`; `blood-nmh.exe` 612,864 B `1312919b...`; `BloodIDM-Shell.exe` 50,111,195 B `1a73edac...`; `BloodIDM-Setup-0.2.0.exe` 48,542,908 B `e68b30b5...`; extension zips `7c9e89e7...` (Chrome) and `95a66f0f...` (Firefox) — full hashes in `STATE.json` / `docs/release-notes-v0.2.0.md`.
- Tag `v0.2.0` re-pointed to final commit; **draft** GitHub release (isDraft=true) with final installer + extension zips: https://github.com/morshedmilton/blood-idm/releases/tag/untagged-34733ccdd7f35646bd6d — owner publishes only.
- Evidence: `logs/full-matrix.md` (single run 12/12 PASS, 345.7 s: cold native 150, nmh 33, UI 73, ext 62, lint, build, spike 12, fuzz, ACL regression, Firefox 5/5, 1 GiB HTTP+TLS pd-gate); `logs/g1-native.md` + CI run `52180448242`; `logs/g2-acl.md`; `logs/browser-matrix.md` (20/20 de-elevated Chrome); `logs/firefox-runtime.md` (5/5); `logs/g4-tls.md`; `logs/install-smoke-fresh.md` (final installer); `logs/pl-shell-smoke.json` (33/33 rebuilt shell).
- `STATE.json`: phase `v0.2.0-final`, gates P0..PM done, finalGates G1..G9 done, blockers owner-only.
- Product: v0.2.0 draft (last published v0.1.0); engine/NMH/API 100% Blood; shell is .NET exception (ADR 0003 Proposed, owner decision).
- Owner remains: publish draft release; confirm/reject ADR 0003; firewall ON (currently OFF); AMO + Edge submissions; optional CWS $5 / code signing / fresh VM; leftover `BloodFreshTmp*` profile cleanup. See `docs/OWNER-ACTIONS.md`.
- Verified commands: `cmd /c scripts\native.cmd test` (cold 150/150; needs vendored CRT shim + Windows SDK 10 + clang; bare `blood test` needs env); `node scripts/full-matrix.mjs`; `node scripts/firefox-runtime.mjs`; `node tests/browser_matrix.mjs`; `node scripts/shell-smoke.mjs`; `ISCC.exe installer\bloodidm.iss`.
- `gh` CLI works with `GH_TOKEN` read in-process from `git credential fill`; never print or store the token.

## Non-negotiable rules (summary — `AGENT.md` wins on conflict)

- **Clean-room law:** observe/measure behaviour only; never copy vendor code, strings, assets, icons, UI layout or config formats. Every feature enters through a written spec; derive from public standards (RFC 7231, RFC 959, RFC 8216, DASH-IF IOP).
- **Ponytail (lazy senior dev):** smallest thing that works; delete before adding; no speculative config, plugin systems or "just in case" flags.
- **100% Blood core:** download engine, native messaging host, local API server in Blood only. FFI only through Blood's foreign interface after the Blood Readiness Gate.
- **No fabrication:** every claim/benchmark/test result must point to a log file or a command actually run. Never end a turn on a red state — fix it or write `BLOCKED.md`.
- **Windows first**, Chrome + Firefox only, until v1.0.
- **Commit discipline:** small commits per change; simple commit words (`add`, `fix`, `update` — avoid hard words like `chore`); keep `STATE.json` updated after each task.
- **Replies/explanations:** follow global `C:\Users\morsh\.dsh\AGENTS.md` (beginner-friendly Bengali explanations, English identifiers, summary + 5 learning points + 3 questions + practice task at the end of substantial answers).

## Verified commands

- Blood: `"C:\Users\morsh\AppData\Local\Programs\Blood\bin\blood.exe" --version` / `blood check` / `blood test`
- Whole test matrix: `node scripts/full-matrix.mjs` (writes `logs/full-matrix.md`)
- Native build/test wrapper: `cmd /c scripts\native.cmd test`; PD e2e gate (1 GiB HTTP+TLS): `cmd /c scripts\pd-gate.cmd`; shell smoke: `node scripts/shell-smoke.mjs`; installer build: `"C:\Users\morsh\AppData\Local\Programs\Inno Setup 6\ISCC.exe" installer\bloodidm.iss`
- Extension: `node --test ext/tests` and `node ext/scripts/lint.mjs` (and `node ext/scripts/build.mjs`)
- UI: `node --test ui/tests`
- Installer: Inno Setup 6 on `installer/bloodidm.iss` → `dist/BloodIDM-Setup-0.2.0.exe`

## MCP, skills, tools in DeepSeek Harness

- The DSH profile already has the ZCode MCP set (including `rea` with Ghidra/Java env, `playwright`, `filesystem`, `github`, `desktop-commander`, `windows-mcp`, etc.) configured globally.
- `.mcp.json` in this repo is the old ZCode project sketch; DSH does not read it — the global DSH profile serves those servers.
- Skills (ZCode plugin skills + 283 agent personas as flat `.md`) live in `C:\Users\morsh\.dsh\skills`.
- `.zcode/workflow-drafts` and `.zcode/workflow-runs` are historical ZCode artifacts: read for context only.
- Do not touch the original IDM installation; clean-room only.
