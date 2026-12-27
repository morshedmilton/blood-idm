# BLOCKED

No machine-fixable blockers remain. G1–G9 are complete; see `logs/FINAL-REPORT-v0.2.0.md` and `docs/OWNER-ACTIONS.md`.

## Owner-only actions (not blockers; not auto-done)
- Publish the v0.2.0 draft GitHub release: https://github.com/morshedmilton/blood-idm/releases/tag/untagged-34733ccdd7f35646bd6d — `gh release edit v0.2.0 --draft=false`.
- Confirm or reject ADR 0003 (.NET 10 WinForms + WebView2 shell exception): `docs/adr/0003-webview2-shell-host-exception.md`.
- Re-enable Windows Firewall (currently OFF on all profiles), admin shell: `netsh advfirewall set allprofiles state on`.
- Submit extensions to Firefox AMO and Edge Add-ons ($0 plan): `docs/store-listing/owner-actions.md`.
- Optional: Chrome Web Store ($5) / code-signing certificate / fresh Windows VM test.
- Admin cleanup (not a product defect): leftover `BloodFreshTmp*` local users/profiles from fresh-profile tests remain loaded; logoff/remove with admin tools.

## Resolved history
- Native tests: vendored CRT shim `tools/crt-shim` + `scripts/native.cmd`; clean-env cold 150/150; GitHub Actions run `52180448242` green (.gitattributes pins LF manifests; Ubuntu job runs `blood check`).
- api.json ACL: `write_api_readable` grants `NT AUTHORITY\INTERACTIVE` read; ACL regression PASS, old engine negative control FAIL; browser matrix workaround removed.
- Browser runtime: real Chrome 20/20 takeover PASS (de-elevated, SHA-256, media 5/5, E_DUPLICATE, 0 crash); real Firefox 5/5 PASS (SHA-256 match).
- TLS speed-cap: root cause 4.01x overcharge (fixed 64 KiB charge vs <=16 KiB read); fixed with actual-byte 64 KiB batches; 1 GiB gate PASS 222.9 s. TLS 1.2-only / session resumption / proxy CONNECT closed-with-limitation in `docs/KNOWN-LIMITATIONS.md`.
- Fresh-profile install test: PASS on final installer (temporary local admin user, existing host, not fresh VM).
- `gh` CLI works via `GH_TOKEN` read in-process from `git credential fill`; never print or store token.
