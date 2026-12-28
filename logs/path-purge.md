# Path purge — T3 (2026-12-28)

Goal: no local machine paths in tracked repo files (README, docs, logs, scripts, tools, guides).

## Patterns scanned

- Windows drive-root absolute paths of the local checkout (drive letter + repo folder), including JSON-escaped and forward-slash forms
- Owner Windows profile paths (profile root, Downloads, AppData, .agency-agents, .dsh)
- MSYS-style profile paths (/c/Users/<user>/...)
- Any other drive-root absolute path outside C: (e.g. D: tool installs)
- Local machine name / operator user name in logs

## Before (tracked + working tree scan)

- E-drive / repo-root path hits: 133
- Owner profile path hits: ~138 (incl. GitHub handle URL occurrences that are NOT local paths)
- Repo folder name hits (the `!` folder name): 132
- C:/Users/* path hits: 122
- MSYS-style profile path form: 0

## Change

- Replaced absolute/local paths with repo-relative paths, generic placeholders (`<repo-root>`, `<user>`, `<host>`, `%USERPROFILE%`, `%TEMP%`, `%LOCALAPPDATA%`, `%PUBLIC%`, `<VS-SDK>`) or environment variables in scripts.
- `scripts/shell-smoke.mjs`: `LOCAL` now comes from `process.env.LOCALAPPDATA` instead of a hard-coded user path.
- `scripts/install-fresh.ps1`: profile/desktop paths now built from `$env:SystemDrive`, `$env:PUBLIC` instead of literal `C:/Users/...`.
- `scripts/shell-build.cmd`: comment no longer names the local folder.
- Evidence numbers, hashes and verdicts in logs were not changed; only path strings.
- Local-only plan/prompt references in docs now point to `%USERPROFILE%/Downloads/...` (outside repo, generic).

## After (same scan, in-scope files)

- README.md, docs/**, logs/**, scripts/**, tools/**, AGENTS.md, AGENT.md, CHANGELOG.md, AUTOLOOP.md, BLOCKED.md: **0 hits** for local drive-root / owner-profile / machine-name paths.
- Remaining generic placeholders: `C:/Users/me`, `C:/Users/u`, `C:/Users/x` in tests/specs are illustrative only (not local machine paths). Standard OS paths like `C:/Program Files/...` are generic Windows locations, not local user paths.

## Out-of-scope hits reported to owners

- `ui/assets/LOGO.md` line 196: source PNG path under owner profile (brand scope).
- `tests/browser_matrix.mjs` line 65: hard-coded owner profile fallback (test scope).
- `tests/fixtures/pk-matrix/evidence.json`: 72 historical-fixture path strings (test fixture exception; candidate for path rewrite or documented exception).

## Commit

- Purge committed separately from README rewrite; see git log for the path-purge commit.
