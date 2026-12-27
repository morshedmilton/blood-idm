# Docs check — independent audit (2026-12-28)

Auditor: docsstore subagent. Scope: docs/store-listing/ + this file only; no code, no commits/pushes.
STATE.json, BLOCKED.md, AGENTS.md, README.md, logs/workflow-v0.2-report.md were read, not edited
(root owns them).

Commands actually run for this audit:

- `Test-Path 'C:\Program Files\Google\Chrome\Application\chrome.exe'` -> True; Firefox exe -> False.
- `dotnet --list-sdks` -> `10.0.405`, `11.0.101`.
- `blood --version` -> `blood 0.0.25 (#02fef4fd, store vintage #e480e909)`.
- `Get-ChildItem 'C:\Program Files (x86)\Microsoft\EdgeWebView\Application'` -> `159.0.4402.72`, `159.0.4402.78`, `SetupMetrics`.
- `git log --oneline -12` -> HEAD `5467bb0 add autonomous loop rules and update blockers`; `git tag -l` -> empty.
- `git status --short` -> only `docs/store-listing/firefox.md` modified by this task; untracked temp dirs.
- `Get-ChildItem logs -Name`, `Get-ChildItem dist -Name`, `Select-String` on docs and logs, tails of
  `logs/pj-realworld.md`, `logs/pj-engine-tests.md`, `logs/pd-gate.md`, `logs/bench.md`, `logs/full-matrix.md`.

## Already updated by this task (docs/store-listing, $0 plan)

- `docs/store-listing/README.md` — new single source of truth: Firefox AMO (free, signed, mandatory),
  Edge Add-ons (free, same Chromium build, mandatory), Chrome/Brave/Vivaldi GitHub Release zip +
  Load unpacked (no CWS fee); old CWS $5 plan retired; verified open gaps listed.
- `docs/store-listing/edge.md` — new Edge Add-ons listing copy, permission justifications, data
  disclosures, assets, reviewer notes.
- `docs/store-listing/chrome.md` — rewritten as GitHub Release zip + Load unpacked guide for
  Chrome/Brave/Vivaldi (package, install, update/remove, limits).
- `docs/store-listing/owner-actions.md` — new separate owner-manual checklist (submissions, publish,
  real IDs/URLs, privacy policy, screenshots, Edge host registration, related v0.2 owner actions).
- `docs/store-listing/firefox.md` — added $0 plan banner; removed old manual-steps section (moved
  to owner-actions.md); fixed stale icon note; fixed placeholder/privacy-policy references.

## Punch list for root

### 1. AGENTS.md (root-owned)

| Line | Stale / wrong claim | Evidence | Suggested fix |
|---|---|---|---|
| 24-25 | Snapshot says `STATE.json`: phase `PI`, currentTask `released (draft)`, `lastGreenCommit` 30f9265, latest commits 9cc7c5b/30f9265/b126f15 | `STATE.json` now phase `v0.2`, currentTask `PK real browser E2E...`, PJ done, PK in-progress, PL/PM pending, lastGreenCommit `e7847d4`; `git log` top `5467bb0` | Refresh snapshot from STATE.json + git log |
| 26 | Blood compiler v0.0.24 | `blood --version` -> `blood 0.0.25 (#02fef4fd...)` | Change to v0.0.25 |
| 30 | HTTPS/TLS not wired; HTTPS stays in `connecting` | PJ done (`d74ddfa` engine, `e7847d4` gate/evidence); `logs/pj-realworld.md` 3 matched URLs; `logs/pd-gate.md` 8 scenarios PASS 315.3 s; STATE.pjStatus | Remove from gaps |
| 32 | No WebView2 shell glue yet | Still no shell smoke log, but BLOCKED resolved says PL not blocked: .NET SDK 10.0.405 + 11.0.101 and WebView2 runtime 159.0.4402.78 exist (verified) | Reword to current PL status (in progress), not 'no toolchain' |
| 33 | Extension store screenshots + Chrome Web Store / AMO submissions manual | $0 plan: no CWS; mandatory AMO + Edge Add-ons; Chrome/Brave/Vivaldi GitHub Release zip + Load unpacked. See `docs/store-listing/README.md` | Replace CWS wording; point to docs/store-listing/ |
| 38-48 | 'Last ZCode session ... unfinished topic' says changes never applied | Done: `docs/store-listing/README.md`, `edge.md`, `chrome.md`, `owner-actions.md`, updated `firefox.md` | Mark section done, point to `docs/store-listing/README.md` + guides |
| 56 | 'Chrome + Firefox only, until v1.0' | Conflicts with mandatory Edge Add-ons channel ($0 plan); Edge E2E not yet gated | Add 'Edge distribution per $0 plan; Edge E2E pending PK' or similar |

### 2. STATE.json

- `blockers[1]`: "No C++ desktop workload installed ... real WebView2 (.NET/C++) builds ... unavailable" — stale. `BLOCKED.md` resolved section says PL is not blocked on MSVC yet; `dotnet --list-sdks` shows 10.0.405 + 11.0.101 and WebView2 runtime 159.0.4402.78 exists. Remove/replace with a concrete failing build command only if one occurs.
- `blockers[2]`: "PK needs ... Chrome ... (earlier note said not installed — verify before PK)" — Chrome is installed (`Test-Path` True) and PK is already `currentTask` in-progress. Move out of blockers; record remaining PK gaps: no `logs/browser-matrix.md` yet, Firefox exe absent (`Test-Path` False), extension IDs still placeholders (`ext/src/manifest.json` version 1.0.0, no key; nmh manifests still placeholder origins).
- `updated`: 2026-12-27 while HEAD commit `5467bb0` and BLOCKED entries are 2026-12-28 — bump.
- `gates.P0`: `blocked` legacy; no failing P0 command found in BLOCKED.md. Verify or annotate as legacy.
- `lastGreenCommit` `e7847d4`: later commits are docs/state (`353fc9b`, `c43904f` earlier, `b0acd6d`, `5467bb0`); fine if 'last gated code', otherwise update after next green gate.

### 3. BLOCKED.md

- Active entry `## 2026-12-27 — no real Chrome / C++ desktop workload for PK and PL` contradicts the Resolved section at the bottom (Chrome installed; PL not blocked; .NET/WebView2 exist). Rename/move it to resolved and keep only the still-open CRT-shim blocker (and `gh auth` blocker) as active. Do not leave a 'blocked' title without an exact failing command.
- `gh auth status` blocker: `gh release create` still needs owner login; valid owner action.

### 4. logs/workflow-v0.2-report.md

| Line | Stale / wrong claim | Evidence | Suggested fix |
|---|---|---|---|
| 9 | PK row: 'no Chrome installed; Firefox absent' | Chrome installed (`Test-Path` True); Firefox absent (True); PK in-progress in STATE | Change to 'PK in progress — Chrome installed, Firefox missing, matrix log absent' |
| 10 | PL row: 'No C++ desktop workload/MSVC x64 libs; clang-only link shim exists' | .NET SDK 10.0.405 + 11.0.101, WebView2 runtime 159.0.4402.78 present; BLOCKED resolved says not blocked | Update to 'PL re-examined; .NET/WebView2 present, shell smoke log pending' |
| 25 | Owner action 1: install C++ workload ... and real Chrome/Playwright | Chrome already installed; .NET/WebView2 present | Drop stale Chrome/toolchain asks; keep only real failed-build workaround if needed |
| 26 | Owner action 2: run TLS fixture leg + 3rd HTTPS URL to close PJ | Done: `logs/pd-gate.md` 8/8 PASS 315.3 s; `logs/pj-realworld.md` 3 matched HTTPS endpoints (example.com, pinned GitHub raw, jsDelivr) | Remove or mark done |

Missing evidence still to produce before report can claim gates done:

- PK: `logs/browser-matrix.md` absent; `logs/pk-nmh-test.raw.txt` exists but is untracked raw test output, not a matrix log. No 20-site takeover results, media badge or duplicate-add evidence yet. Real Chrome/Firefox IDs + host manifest/registry updates not present (`nmh/manifests/*.json` still placeholder; `ext/src/manifest.json` still 1.0.0, no `key`).
- PL: no `logs/shell-smoke.md` (or equivalent); shell dir/artifact not verified in this audit.
- PM: `docs/release-notes-v0.2.0.md` absent; CHANGELOG has no 0.2.x/Unreleased entry (head is 0.1.0); `git tag -l` empty; `dist/` only has `BloodIDM-Setup-0.1.0.exe`; no AV/SmartScreen scan log (`logs/av-scan.md` absent).
- Benchmark: `logs/bench.md` says pre-existing `build\BloodIDM.exe` was used and HTTPS leg deferred; PM plan asks 1 GiB 16 vs 1 connection throughput + peak RAM. Partial evidence exists (16: 339.3 MiB/s, 9.8 MiB peak; 1: 335.5 MiB/s, 8.9 MiB peak), but rerun on current post-PJ binary and update the log.

### 5. README.md (root-owned unless root reassigns)

- L11: Platform line says `Chrome + Firefox` / current version v0.1.0. Distribution plan adds Edge; verify tested scope vs distribution wording (v0.1.0 still current until v0.2.0 release).
- L120-142: browser extension install section is still pre-$0: only Chrome Load unpacked + Firefox temporary add-on. Update to $0 channels (Firefox AMO mandatory, Edge Add-ons mandatory, Chrome/Brave/Vivaldi GitHub Release zip + Load unpacked) and link `docs/store-listing/README.md` (current guide details); keep temporary add-on as dev-only note.
- L15: 'downloads files over HTTP' — stale after PJ TLS 1.3 (d74ddfa). Mention HTTPS/TLS 1.3.
- L191-193 Known gaps: 'HTTPS/TLS ... not wired ... HTTPS downloads stay in connecting' — stale; PJ done (logs/pj-realworld.md, logs/pd-gate.md). Remove.
- L196-197 Store assets: screenshots still missing (true) but wording should reflect $0 plan (AMO + Edge submissions mandatory, no CWS, GitHub Release zip for Chrome/Brave/Vivaldi) and point to `docs/store-listing/owner-actions.md`.

### 6. Other logs

- `logs/pj-realworld.md` L13: says local TLS 1.3 fixture 'have not been executed yet; the old pd-gate covers plaintext HTTP only' — contradicted by the later section in the same file and `logs/pd-gate.md` (8 scenarios PASS, 315.3 s). Mark superseded / delete the stale paragraph.
- `logs/bench.md` L17: says HTTPS is still a documented engine gap/deferred — stale after PJ. L19 pre-built binary caveat; rerun benchmark on current binary.
- `logs/full-matrix.md`: generated 2026-12-25, pre-PJ; includes `https: GAP` and 'Overall HTTP gate: PASS (HTTPS gate: documented gap)'. Rerun `node scripts/full-matrix.mjs` post-PJ so the full-matrix evidence matches current code.
- `logs/p2-triage.md` title says '(phase PM)' while PM is pending; report records it as done (`2445ef2`). Label only — no action needed if intentional.

### 7. Workflow plan file (reference, not repo)

- `C:\Users\morsh\Downloads\blood-idm-v0.2-workflow-plan.md` lines 124-125 still say 'Chrome Web Store dev fee + submit extension; AMO submit Firefox extension'. Superseded by $0 plan in `docs/store-listing/README.md` (no CWS; AMO + Edge mandatory; Chromium GitHub Release zip). Update plan or treat store-listing README as authoritative.
- Line 123 firewall re-enable and line 126 optional code signing/fresh VM remain valid owner actions (also listed in `docs/store-listing/owner-actions.md`).

### 8. Missing deliverable from earlier assignment

- `docs/release-notes-v0.2.0.md` was requested in the first assignment (skeleton from plan: PJ HTTPS TLS 1.3, PK real IDs + browser matrix, PL WebView2 shell, PM) but latest write scope is `docs/store-listing/` + `logs/docs-check.md`, so it was NOT created here. Root should create it with clearly marked unmeasured placeholders (or reassign).

## Verified-good (no action)

- PJ evidence consistent: STATE.pjStatus, report PJ row, `logs/pj-realworld.md` (3 URLs matched), `logs/pd-gate.md` (all 8 scenarios PASS, 315.3 s), `logs/pj-engine-tests.md` (105/105 native with CRT shim).
- `blood --version` matches report's 0.0.25.
- `docs/store-listing/` now has no leftover CWS-submission claim except the explicit 'no Chrome Web Store listing/fee' statements.
