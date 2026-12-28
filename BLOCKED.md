# BLOCKED

No machine-fixable blockers remain for the T7 audit scope. v0.3.0 "public launch" work (T0–T8) is in progress;
each task's live evidence is under `logs/` and the progress log is `logs/heartbeat-v03.md`.

## Owner-only actions (not blockers; not auto-done)
- Submit extensions to Firefox AMO and Edge Add-ons ($0 plan): `docs/store-listing/owner-actions.md`.
- Optional: Chrome Web Store ($5) / code-signing certificate (binaries unsigned, SmartScreen may warn) / fresh Windows VM test.
- Admin cleanup (not a product defect): leftover `BloodFreshTmp*` local users/profiles from fresh-profile tests remain loaded; logoff/remove with admin tools.

## Pre-authorized in v0.3 (done or in progress by the team; not blockers)
- Publish GitHub releases publicly — done for v0.2.0 (`logs/t1-publish.md`); v0.3.0 release is T8.
- Repo metadata edits via `gh`; ADR 0003 accepted for now; push via `gh`.
- Windows Firewall ON — verified ON for Domain/Private/Public profiles via `netsh advfirewall show allprofiles state`.

## Resolved history
- Native tests: vendored CRT shim `tools/crt-shim` + `scripts/native.cmd`; clean-env cold 150/150; GitHub Actions run `52180448242` green; latest green CI run `52331302959` on commit `8ab3a6a`.
- api.json ACL: `write_api_readable` grants `NT AUTHORITY\INTERACTIVE` read; ACL regression PASS; browser matrix workaround removed.
- Browser runtime: real Chrome 20/20 takeover PASS (de-elevated, SHA-256, media 5/5, E_DUPLICATE, 0 crash); real Firefox 5/5 PASS (SHA-256 match).
- TLS speed-cap: root cause 4.01x overcharge; fixed with actual-byte 64 KiB batches; 1 GiB gate PASS 222.9 s. TLS 1.2-only / session resumption / proxy CONNECT closed-with-limitation in `docs/KNOWN-LIMITATIONS.md`.
- Fresh-profile install test: PASS on final installer (temporary local admin user, existing host, not fresh VM).
- T7 audit: secret scan clean; stale `.mcp.json` removed; `.gitignore` blocks local secrets; AGENT.md clean-room wording fixed; report `logs/audit-v03.md`.
- `gh` CLI works via `GH_TOKEN` read in-process from `git credential fill`; never print or store token.
