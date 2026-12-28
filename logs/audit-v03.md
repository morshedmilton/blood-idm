# T7 — Full codebase audit & hygiene (v0.3.0)

Date: 2026-12-28 (Asia/Dhaka). Auditor: audit-team (T7).
Scope: secret scan of the whole tracked public repo, `.mcp.json`, `.gitignore`, secret-related config, license headers,
TODO/dependency sweep, lint/tests, CI status, local-path check (coordinate with readme-team), docs sync and the
`docs/KNOWN-LIMITATIONS.md` TLS/SmartScreen/fresh-VM matrix.

## Verdict

**PASS for the T7 scope.** No committed secrets found. Stale `.mcp.json` removed. `.gitignore` extended with
secret/credential patterns. Lint + UI + extension tests green. Latest CI run green. Docs synced for v0.3.0.
Remaining findings outside this team's write scope are listed at the end (readme-team / lead to finish).

## 1. Secret scan (tracked files, working tree)

Patterns grepped across the repo (`git grep` / ripgrep):
- `gh[pousr]_[A-Za-z0-9]{20,}`, `github_pat_[A-Za-z0-9_]+` → **0 matches**
- `AKIA[0-9A-Z]{16}` (AWS) → **0 matches**
- `xox[baprs]-`, `AIza[0-9A-Za-z_-]{30,}` → **0 matches**
- `-----BEGIN [A-Z ]*PRIVATE KEY-----` → **1 match**, `tests/fixtures/tls/server.key` only
- credential keywords (`api_key|password|passwd|secret|bearer|access_token|client_secret` assignments) in code/docs →
  **0 matches** (outside `docs/rea-evidence/` and `logs/`)
- `Bearer <long token>` → 1 match, `engine/api/api_it_tests.blood:275` = deliberate all-zero dummy test string
  (`Bearer 0000...0000`), not a credential.

**TLS fixture key disposition:** `tests/fixtures/tls/server.key` is a self-signed test-only key
(certificate CN `127.0.0.1`, issuer `Blood IDM Test CA`, generated for the local TLS 1.3 fixture gate). It is not a
real-world secret and is required by the TLS tests; kept in place and recorded here. No other private key exists.

### `.mcp.json`
Old ZCode project sketch containing only npx command lines (no tokens, no env, no credentials) and a reference
to a non-existent `scripts/ghidra_mcp.py`. Removed in T7 (`git rm .mcp.json`); `AGENTS.md` updated to say the repo
ships no `.mcp.json`. Nothing secret was exposed.

### `.gitignore`
Added a secrets section to prevent accidental commits: `.env`, `.env.*`, `*.p12`, `*.pfx`, `*.snk`, `*.jks`,
`*.keystore`, `credentials.json`, `.mcp.local.json`. Existing ignores (`*.exe`, `*.dll`, `*.pdb`, `*.lib`, `dist/*.zip`,
`.tools/`, `ui/shell/bin|obj/`, test run dirs, `__pycache__/`) left intact.

### Logs/scripts
No tokens or bearer values in `logs/` or `scripts/`. `scripts/install-fresh.ps1` and test scripts read the API
token at runtime from the local descriptor; none is hard-coded. `gh` token is read in-process from `git credential fill`
(never printed/stored), per `AGENTS.md`.

## 2. License headers

- Top-level `LICENSE` = Apache License 2.0. Project has no per-file SPDX header convention; no conflicting
  proprietary headers found in Blood/JS source.
- Third-party vendored `ui/vendor/anime.min.js` is anime.js v3.2.2 with `ui/vendor/anime.LICENSE.md` (MIT, Julian
  Garnier) present. Extension/icons/logo are original project assets.
- Action: none required; noted for the public repo.

## 3. Dependencies

- `ext/package.json`: no dependencies/devDependencies (vanilla JS, Node built-in test runner).
- `ui/`: no `package.json`, no node_modules, no CDN URLs (UI static test asserts it) — only `ui/vendor/anime.min.js`.
- `package.lock` (Blood): `tls` + `tls.io` pinned to `https://github.com/anomalyco/blood.git` tag `v0.0.25`
  (commit `427981f4d5a53da52eaa1f70b75170bd23c2de46`).
- No npm audit findings applicable (zero npm dependencies).

## 4. Lint / tests / CI (commands actually run)

| Check | Command | Result |
|---|---|---|
| Extension lint | `node ext/scripts/lint.mjs` | exit 0, `lint: clean` |
| UI tests | `node --test ui/tests` | 73/73 pass, 0 fail |
| Extension tests | `node --test ext/tests` | 62/62 pass, 0 fail |
| Latest CI | `gh run list --limit 5` | run `52331302959` (commit `8ab3a6a`) conclusion `success`; previous G1 run `52180448242` success |

Note: native Blood tests (`scripts/native.cmd test`) and the full matrix are owned by other T-teams for the final
build; T7 verified the JS suites + CI status.

## 5. TODO / dead code sweep

`git grep TODO|FIXME|HACK|XXX|TBD` → only 2 non-code hits: `docs/specs/FRD.md` and `tests/TEST-PLAN.md` describe the
FRD validation rule that no requirement may have an empty or "TBD" source/AC. No TODO/FIXME/HACK markers in
engine, nmh, ui, ext or scripts.

Dead config: `.mcp.json` (removed). Dead/stale-doc note: `ui/README.md` still has a legacy line "No code yet —
starts in phase PG" (out of T7 scope; ui-team to refresh with T4). All listed scripts are referenced somewhere;
`scripts/watch-progress.mjs` is a self-documented manual helper (only self-references).

## 6. Local machine paths (coordinate with readme-team purge)

T7 removed/genericized local paths in its own scope:
- `docs/KNOWN-LIMITATIONS.md` rewritten with generic env vars (`%USERPROFILE%`, `%PROGRAMFILES%`, `%LOCALAPPDATA%`).
- `AGENTS.md`, `AUTOLOOP.md`, `CHANGELOG.md`, `BLOCKED.md`: no `E:\`, `C:\Users\morsh`, `/e/!` or `Don't Sleep`.

Remaining hits after readme-team's purge, outside T7 write scope (reported to readme-team / lead):
- `ui/assets/LOGO.md` — source-image path in `C:\Users\...` (ui-team / readme-team).
- `tests/browser_matrix.mjs` — fallback `e.USERPROFILE = 'C:\\Users\\morsh'` (test harness person name).
- `tests/fixtures/pk-matrix/evidence.json` — 71 tracked fixture path strings under the local repo drive
  (test fixture; readme-team/lead decision: rewrite to relative or document exception).
- `logs/firefox-runtime.md`, `logs/pk-1-ids.md`, `logs/install-smoke*.md` — readme-team reports already purged;
  re-verify at final audit.
- `AGENT.md` line 3 originally instructed cloning a commercial product; T7 (with lead approval) reworded it to the
  clean-room product goal (original implementation from public standards + observed behaviour only, no vendor
  code/assets, no 100% parity claim).

## 7. Docs updated for v0.3.0

- `docs/KNOWN-LIMITATIONS.md`: exact TLS support matrix — **TLS 1.3 supported**; **TLS 1.2/1.1/1.0/SSL3 NOT
  supported**; **no session resumption/PSK/0-RTT**; **no HTTP/2/HTTP/3**; **no custom CA**; **no proxy CONNECT and
  proxy env vars ignored**; no plaintext fallback. Also: unsigned binaries + SmartScreen guidance (verify SHA-256),
  fresh-profile test only / **fresh Windows VM not done**, ADR 0003 shell exception note, v0.2.0 G1–G7 evidence.
- `CHANGELOG.md`: v0.3.0 section (T0/T1/T2/T7 verified items; T3/T4/T5/T6/T8 left for their teams), v0.2.0 marked
  published public (was "draft").
- `AGENTS.md`: v0.3 snapshot, v0.2.0 published public, pre-authorizations, TLS matrix pointer, audit pointer, `.mcp.json`
  removal, no local paths.
- `AUTOLOOP.md`: v0.3 T0–T8 checklist + pre-authorizations + exit rules; removed owner-local plan paths.
- `BLOCKED.md`: v0.3 state; owner-only items only; firewall ON verified; T7 audit recorded.
- `STATE.json`: NOT edited (lead-owned); findings for lead: phase still `v0.2.0-final`, `blockers` still list
  publish/ADR/firewall as owner-only although publish is done, firewall is ON, and ADR 0003 is accepted for now —
  release/draft fields (`draft: true`) are stale after T1.

## 8. Other observations / hygiene notes

- `.gitignore` ignores `*.exe/*.dll`, build artifacts not tracked; untracked scratch dirs (`%SystemDrive%/`,
  `.wg-tmp-test*/`, `.workflow/`, `build/`, `installer/setup-wrapper.c`) exist locally — not committed; lead to
  decide (likely scratch; leave untracked).
- `GH_TOKEN` is never written to files by T7; `gh` uses existing login.
- No vendor IDM code/assets present; `docs/rea-evidence/` holds behaviour notes only.

## 9. Files changed by T7

- `.mcp.json` (deleted)
- `.gitignore` (secrets patterns)
- `AGENT.md` (clean-room wording on line 3)
- `docs/KNOWN-LIMITATIONS.md` (TLS matrix, SmartScreen, fresh-VM, v0.3 status)
- `CHANGELOG.md` (v0.3.0 section; v0.2.0 published)
- `AGENTS.md`, `AUTOLOOP.md`, `BLOCKED.md` (v0.3 sync)
- `logs/audit-v03.md` (this report)
- `logs/heartbeat-v03.md` (audit-team heartbeat lines)
