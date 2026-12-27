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

- Work is in **v0.2** (plan: `C:\Users\morsh\Downloads\blood-idm-v0.2-workflow-plan.md`). PJ TLS **done** (`d74ddfa` engine; `e7847d4` gate; evidence in `logs/pd-gate.md`, `logs/pj-realworld.md`, `logs/pj-engine-tests.md`). PK-1 **done** (`bcd16c0`: real Chrome ID caggjiglglibaojhnehgfphmopcmapab + Firefox gecko ID; native handshake ok). PL **done** (`c008a4c`: .NET 10 WinForms + WebView2 thin shell, smoke 33/33, UI 73/73; ADR 0003 exception pending owner confirmation). PK-2 **done** (`7574c04`: 20/20 real-site takeover PASS, SHA-256 match, media 5/5, E_DUPLICATE, 0 crashes). PM **done** (`4b645d5`: P2 triage, 1 GiB HTTP+HTTPS bench, Defender clean, installer 0.2.0 with shell, default-path install/uninstall, CHANGELOG, release notes, report). Tag `v0.2.0` pushed; draft GitHub release with installer + extension zips created (owner publishes). HEAD `fccbbba` + final state commit.
- Product as of latest release: **Blood IDM v0.1.0** — free, open-source IDM-class download manager for Windows; engine + native messaging host + local API in **Blood**; glassmorphism UI; Chrome MV3 + Firefox MV3 extensions. v0.2.0 prep in progress.
- Repo: https://github.com/morshedmilton/blood-idm · branch `main` · remote `origin` set.
- `STATE.json`: phase `v0.2.0-ready`, gates PA..PM `done`; tag `v0.2.0`; draft release created (owner publishes). Blood compiler v0.0.25 at `C:\Users\morsh\AppData\Local\Programs\Blood\bin\blood.exe`.
- Recent commits: `c008a4c` (PL shell + evidence), `8fe930d` (ADR 0003 + README), `bcd16c0` (PK-1 real IDs), `b631be2` (state sync).
- ADR 0001 says the WebView2 shell process is **Blood only**; a .NET/C# shell would be an exception needing owner approval — do not add one silently.

## Known gaps / natural next tasks

- Done in v0.2.0: PK (IDs + 20/20 matrix), PL (shell, ADR 0003 exception pending owner confirmation), PM (triage, bench, installer, AV, CHANGELOG, tag, draft release).
- Owner remains: publish the draft release; confirm/reject ADR 0003; re-enable Windows Firewall (currently OFF); submit extensions to Firefox AMO/Edge Add-ons (docs/store-listing/owner-actions.md); optional code signing + fresh-VM pass.
- Code signing not done — unsigned warning stays in release notes. Fresh-VM install check still pending.
- Extension distribution: **$0 plan** in `docs/store-listing/README.md` — Firefox AMO + Edge Add-ons (free), Chrome/Brave/Vivaldi via GitHub Release zip + Load unpacked. Store submissions are owner-only; see `docs/store-listing/owner-actions.md`.
- `gh` CLI works when `GH_TOKEN` is read in-process from `git credential fill`; never print or store the token.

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
