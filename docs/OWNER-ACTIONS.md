# Owner Actions — Blood IDM v0.2.0

**Owner-only. Not auto-done.** No agent publishes a release, pays a fee, submits to a store, or changes firewall settings for you. Tick a box only after you actually did it.

## 1. Publish the draft release (owner)

- Draft release URL: https://github.com/morshedmilton/blood-idm/releases/tag/v0.2.0
- Tag: `v0.2.0` (re-pointed to the final commit). Draft is verified `isDraft=true` on GitHub with these 3 assets (GitHub digests match local files). The stable public URL below goes live on publish; while still a draft, `gh release view v0.2.0 --json url,isDraft` returns the current private draft URL (`untagged-...` changes on each edit).
  - `BloodIDM-Setup-0.2.0.exe` — 48,542,908 B — sha256 `e68b30b5486d01eb4a5be5de118c8e78fe3cea7408c816507519e408060e5fd7`
  - `BloodIDM-Extension-Chrome-v0.2.0.zip` — 194,510 B — sha256 `7c9e89e7bc24500a4d18bae4bc223cb7738773e07476423c240d0e3a2d26b826`
  - `BloodIDM-Extension-Firefox-v0.2.0.zip` — 194,236 B — sha256 `95a66f0f7ba9d1ce26a5671983ff25145f5a795fa4663c4b935f69be3fe8e78d`
- Full artifact hash table: `docs/release-notes-v0.2.0.md` / `logs/FINAL-REPORT-v0.2.0.md`.

```bat
gh release edit v0.2.0 --draft=false
```

- Uses your existing `gh` login. Never paste or print tokens into logs, shell history, or files.
- [ ] Release published

## 2. ADR 0003 decision — interim .NET WebView2 shell (owner)

Decision record: `docs/adr/0003-webview2-shell-host-exception.md` (status: Proposed — owner confirmation required) and Amendment B in `docs/adr/0001-module-boundaries.md`. The .NET shell (`ui/shell/`, shipped as `BloodIDM-Shell.exe`, final sha256 `1a73edac8b5a1c7c22d56e242e687f792a88fdd95b185ba4cc9e69cc66d1d8b9`) is an explicit exception to the Blood-only shell rule. Engine, NMH and API stay 100% Blood either way.

- **Confirm** (keep the shell in v0.2.x): record your approval, set ADR 0003 status to Accepted, update the release-notes caveat. No code change needed.
- **Reject** (back to a Blood-only shell):
  1. `installer/bloodidm.iss` — remove the `BloodIDM-Shell.exe` `[Files]` line.
  2. Same file `[Icons]` — change `Filename: "{app}\BloodIDM-Shell.exe"` to `Filename: "{app}\BloodIDM.exe"` for Start Menu and Desktop shortcuts.
  3. Remove `ui/shell/` and `build/BloodIDM-Shell.exe`; drop shell mentions from `README.md`, `CHANGELOG.md`, `docs/release-notes-v0.2.0.md`, `STATE.json`; `scripts/shell-build.cmd` and `scripts/shell-smoke.mjs` are shell-only.
  4. Revert ADR 0003 and Amendment B in `docs/adr/0001-module-boundaries.md`.
  5. Rebuild the installer (`ISCC.exe installer\bloodidm.iss`), refresh the SHA-256 table, replace draft assets, and do not publish until verified.
- [ ] ADR 0003 decided (confirm / reject)

## 3. Windows Firewall — currently OFF (owner, admin shell)

Verified on this machine: `netsh advfirewall show allprofiles state` -> Domain OFF, Private OFF, Public OFF.

```bat
netsh advfirewall set allprofiles state on
```

Run in an elevated (administrator) terminal; verify with `netsh advfirewall show allprofiles state` -> ON for all three profiles.
- [ ] Firewall ON

## 4. Store submissions (owner manual, $0 plan)

Single source of truth: `docs/store-listing/README.md`; listing copy: `docs/store-listing/firefox.md`, `docs/store-listing/edge.md`; full checklist: `docs/store-listing/owner-actions.md`. Before uploading, close the gaps in that README (privacy policy URL, screenshots, extension version `1.0.0` vs project `v0.2.0`, Edge native-messaging host registration — host is registered for Chrome/Firefox only). Check current store form requirements at submission time.

**Firefox — addons.mozilla.org (AMO), listed ($0)**
1. Sign in at addons.mozilla.org -> Developer Hub -> Submit a new add-on -> "On this site" (listed).
2. Upload `dist/BloodIDM-Extension-Firefox-v0.2.0.zip` (`manifest.json` at zip root; permanent add-on ID `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}`; sha256 `95a66f0f...`).
3. Fill the listing from `docs/store-listing/firefox.md`; answer data-collection questions; add reviewer notes.
4. Submit for review, wait for the signed add-on, verify install + auto-update, record the real listing URL.

**Microsoft Edge — Edge Add-ons, Partner Center ($0)**
1. Sign in to the Edge Add-ons developer dashboard (Partner Center) -> new extension submission.
2. Upload `dist/BloodIDM-Extension-Chrome-v0.2.0.zip` (`manifest.json` at zip root; sha256 `7c9e89e7...`).
3. Fill the listing from `docs/store-listing/edge.md` (permission justifications, data disclosures, reviewer notes).
4. Submit, wait for approval, verify install from the listing, record the real listing URL. Edge takeover also needs the Edge native-messaging host registration fixed (see README gap).

- [ ] AMO submitted / approved
- [ ] Edge Add-ons submitted / approved
- Chromium users (Chrome, Brave, Vivaldi): release zip + Load unpacked — see `docs/store-listing/chrome.md`; zips are attached to the draft release.

## 5. Optional (owner)

- [ ] **Chrome Web Store** — $5 one-time developer registration fee. Not part of the $0 plan; only if you choose to pay and submit.
- [ ] **Code signing certificate** — Authenticode signing for `BloodIDM.exe`, `blood-nmh.exe`, `BloodIDM-Shell.exe` and the installer (currently unsigned; SmartScreen may warn).
- [ ] **Fresh Windows VM test** — the fresh-profile install test (G5) used a new temporary local user on this host, not a clean VM.
- [ ] **Cleanup temp profiles** (admin, not a product defect): leftover `BloodFreshTmp*` local users/profiles from the fresh-profile test remain loaded; log off/remove them or reboot, then delete with admin tools.

## Final evidence (for the owner)

- Final report: `logs/FINAL-REPORT-v0.2.0.md` (gates G1–G9 table, gaps, evidence links).
- Independent verifier: `logs/verifier-independent.md`.
- Release notes: `docs/release-notes-v0.2.0.md`; matrix: `logs/full-matrix.md`; CI: run `52180448242`.
