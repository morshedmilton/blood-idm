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

- PJ TLS **done** (`d74ddfa` engine; `e7847d4` PD gate fixture + evidence): 3 public HTTPS URLs SHA-256 matched; local TLS 1.3 1 GiB gate (`scripts/pd-gate.cmd` + `tests/fixtures/tls/`) PASS in `logs/pd-gate.md` (8 scenarios, 315.3 s). PK next.

- Product: **Blood IDM v0.1.0** — free, open-source IDM-class download manager for Windows; core engine + native messaging host + local JSON-RPC API written 100% in **Blood**; glassmorphism web UI; Chrome MV3 + Firefox MV3 extensions.
- Repo: https://github.com/morshedmilton/blood-idm · branch `main` · remote `origin` set.
- `STATE.json`: phase `PI`, currentTask `released (draft)`, gates PA..PI = `done`, P0 recorded `blocked` (legacy marker — verify with a real command before treating it as a blocker), `lastGreenCommit` 30f9265.
- Latest commits: `9cc7c5b` (update state after pi-2), `30f9265` (add installer and release artifacts), `b126f15` (update state after pi-1).
- Blood compiler installed: `C:\Users\morsh\AppData\Local\Programs\Blood\bin\blood.exe` (v0.0.24, Windows x86-64).

## Known gaps / natural next tasks (from CHANGELOG 0.1.0)

- HTTPS/TLS is not wired into the HTTP module yet — HTTPS downloads stay in `connecting`.
- No code signing yet — installer and binaries are unsigned.
- No WebView2 shell glue yet.
- Extension store screenshots + actual Chrome Web Store / addons.mozilla.org submissions are manual (`docs/store-listing/`).
- PI gate's fresh-VM end-to-end install check still to be done.

Start each session by picking the first unfinished item; confirm state in `STATE.json` and follow `AGENT.md` §6 LOOP.

## Last ZCode session (2026-12-27) — unfinished topic to continue

The last ZCode session asked to update the distribution plan for the extension (`/workflow`, errored, nothing applied):

- **OLD:** CWS dev fee ($5) + ext submit, AMO submit.
- **NEW — $0 distribution mode:**
  - Firefox: AMO submit (free, signed, auto-update) — mandatory
  - Edge: Edge Add-ons submit (free, same Chromium extension) — mandatory
  - Chrome/Brave/Vivaldi: extension zip on GitHub Release + "Load unpacked" instructions (no CWS fee)
- Existing manual store material lives in `docs/store-listing/` (chrome.md, firefox.md); add Edge + GitHub-release zip steps under the same $0 plan.
- That ZCode run never produced changes — treat this as the next task candidate after confirming with the user.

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
- Native build/test wrapper: `scripts/native.cmd`; PD e2e gate: `scripts/pd-gate.cmd`
- Extension: `pnpm --dir ext test && pnpm --dir ext lint`
- UI: `pnpm --dir ui test`
- Installer: Inno Setup 6 on `installer/bloodidm.iss` → `dist/BloodIDM-Setup-0.1.0.exe`

## MCP, skills, tools in DeepSeek Harness

- The DSH profile already has the ZCode MCP set (including `rea` with Ghidra/Java env, `playwright`, `filesystem`, `github`, `desktop-commander`, `windows-mcp`, etc.) configured globally.
- `.mcp.json` in this repo is the old ZCode project sketch; DSH does not read it — the global DSH profile serves those servers.
- Skills (ZCode plugin skills + 283 agent personas as flat `.md`) live in `C:\Users\morsh\.dsh\skills`.
- `.zcode/workflow-drafts` and `.zcode/workflow-runs` are historical ZCode artifacts: read for context only.
- Do not touch the original IDM installation; clean-room only.
