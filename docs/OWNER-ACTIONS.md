# Owner Actions — Blood IDM v0.2.0

**Owner-only. Not auto-done.** No agent publishes a release, pays a fee, submits to a store, or changes firewall settings for you. Tick a box only after you actually did it.

## 1. Publish the draft release (owner)

- Draft release URL: https://github.com/morshedmilton/blood-idm/releases/tag/untagged-34733ccdd7f35646bd6d
- Draft assets (verified `isDraft: true` on GitHub): `BloodIDM-Setup-0.2.0.exe`, `BloodIDM-Extension-Chrome-v0.2.0.zip`, `BloodIDM-Extension-Firefox-v0.2.0.zip`.
- Before publishing: check the draft assets match the final rebuilt binaries and the SHA-256 table in [`docs/release-notes-v0.2.0.md`](release-notes-v0.2.0.md) / final report [`logs/workflow-v0.2-report.md`](../logs/workflow-v0.2-report.md). G7 rebuilds and replaces the draft assets; hashes in this file are not duplicated here on purpose.

```bat
gh release edit v0.2.0 --draft=false
```

- Uses your existing `gh` login. Never paste or print tokens into logs, shell history, or files.
- [ ] Release published

## 2. ADR 0003 decision — interim .NET WebView2 shell (owner)

Decision record: [`docs/adr/0003-webview2-shell-host-exception.md`](adr/0003-webview2-shell-host-exception.md) (status: Proposed — owner confirmation required) and Amendment B in [`docs/adr/0001-module-boundaries.md`](adr/0001-module-boundaries.md). The .NET shell (`ui/shell/`, shipped as `BloodIDM-Shell.exe`) is an explicit exception to the Blood-only shell rule. Engine, NMH and API stay 100% Blood either way.

- **Confirm** (keep the shell in v0.2.x): record your approval, set ADR 0003 status to Accepted, and update the release-notes caveat. No code change needed.
- **Reject** (back to a Blood-only shell):
  1. `installer/bloodidm.iss` — delete line 32: `Source: "..\build\BloodIDM-Shell.exe"; DestDir: "{app}"; Flags: ignoreversion`
  2. Same file lines 46–47 (`[Icons]`) — change `Filename: "{app}\BloodIDM-Shell.exe"` to `Filename: "{app}\BloodIDM.exe"` (the pre-PL installer target; both Start Menu and Desktop shortcuts).
  3. Remove `ui/shell/` and `build/BloodIDM-Shell.exe`; drop shell mentions from `README.md`, `CHANGELOG.md`, `docs/release-notes-v0.2.0.md`, `STATE.json`; `scripts/shell-build.cmd` and `scripts/shell-smoke.mjs` are shell-only.
  4. Revert ADR 0003 and Amendment B in `docs/adr/0001-module-boundaries.md`.
  5. Rebuild the installer and draft assets: `"C:\Users\morsh\AppData\Local\Programs\Inno Setup 6\ISCC.exe" installer\bloodidm.iss` → `dist\BloodIDM-Setup-0.2.0.exe`, then refresh the SHA-256 table and draft assets (G7).
- [ ] ADR 0003 decided (confirm / reject)

## 3. Windows Firewall — currently OFF (owner, admin shell)

Verified on this machine: `netsh advfirewall show allprofiles state` → Domain OFF, Private OFF, Public OFF.

```bat
netsh advfirewall set allprofiles state on
```

Run in an elevated (administrator) terminal. Verify with `netsh advfirewall show allprofiles state` → State ON for all three profiles.
- [ ] Firewall ON

## 4. Store submissions (owner manual, $0 plan)

Single source of truth for distribution decisions and open gaps: [`docs/store-listing/README.md`](store-listing/README.md). Listing copy: [firefox.md](store-listing/firefox.md), [edge.md](store-listing/edge.md); full checklist: [owner-actions.md](store-listing/owner-actions.md). Before uploading, close the gaps listed in that README (privacy policy URL, screenshots, extension version `1.0.0` vs project `v0.2.0`, Edge native-messaging host registration — host is registered for Chrome/Firefox only). Check current store form requirements at submission time.

**Firefox — addons.mozilla.org (AMO), listed ($0)**
1. Sign in at addons.mozilla.org → Developer Hub → Submit a new add-on → "On this site" (listed).
2. Upload `dist/BloodIDM-Extension-Firefox-v0.2.0.zip` (`manifest.json` at zip root; permanent add-on ID `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}`).
3. Fill the listing from `docs/store-listing/firefox.md`; answer data-collection questions; add reviewer notes.
4. Submit for review, wait for the signed add-on, verify install + auto-update, record the real listing URL.

**Microsoft Edge — Edge Add-ons, Partner Center ($0)**
1. Sign in to the Edge Add-ons developer dashboard (Partner Center) → new extension submission.
2. Upload `dist/BloodIDM-Extension-Chrome-v0.2.0.zip` (same Chromium MV3 build as Chrome; `manifest.json` at zip root).
3. Fill the listing from `docs/store-listing/edge.md` (permission justifications, data disclosures, reviewer notes).
4. Submit, wait for approval, verify install from the listing, record the real listing URL. Edge takeover also needs the Edge native-messaging host registration fixed (see README gap).

- [ ] AMO submitted / approved
- [ ] Edge Add-ons submitted / approved
- Chromium users (Chrome, Brave, Vivaldi): release zip + Load unpacked — see [`docs/store-listing/chrome.md`](store-listing/chrome.md); extension zips are already attached to the draft release.

## 5. Optional (owner)

- [ ] **Chrome Web Store** — $5 one-time developer registration fee. Not part of the $0 plan (the store-listing README retires CWS); only if you choose to pay and submit.
- [ ] **Code signing certificate** — Authenticode signing for `BloodIDM.exe`, `blood-nmh.exe`, `BloodIDM-Shell.exe`, `BloodIDM-Setup-0.2.0.exe`. v0.2.0 is unsigned (`NotSigned`) and may trigger SmartScreen "unknown publisher".
- [ ] **Fresh Windows VM / clean profile install test** — default-path install/uninstall was verified on the existing profile only.

Final artifact sizes and SHA-256 hashes: [`docs/release-notes-v0.2.0.md`](release-notes-v0.2.0.md) and [`logs/workflow-v0.2-report.md`](../logs/workflow-v0.2-report.md).
