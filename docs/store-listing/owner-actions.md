# Owner manual actions — extension distribution ($0 plan)

Status: **not done**. These actions are owner-only and manual: no agent or script submits to a
store, publishes a release, pays anything, or clicks the final publish button. Tick a box only
after the owner has actually done it. Store URLs are recorded only after the store gives a real one.

## Before submitting

- [ ] **Privacy policy**: host a short privacy page (answers in `firefox.md` / `edge.md`) and record
  the real URL for AMO and Edge Add-ons. Not written yet.
- [ ] **Screenshots**: capture from the popup, media list and "Download all links…" page; check the
  current size requirements in each dashboard. None produced yet.
- [ ] **Extension version**: `ext/src/manifest.json` says `1.0.0` while the project release is
  `v0.2.0`; decide the version before uploading / zipping (code change belongs to engineering).
- [x] **Firefox add-on ID**: permanent PK-1 ID `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` is set in `ext/scripts/build.mjs` (written to the Firefox manifest) and synced with `nmh/manifests/com.bloodidm.nmh.firefox.json` and `nmh/caller.blood`. Firefox runtime is not verified here (browser not installed).
- [x] **Real extension IDs + host allowlist (PK-1)**: real Chrome ID `caggjiglglibaojhnehgfphmopcmapab` (pinned by the Chrome manifest `key`; read from real Chrome 159 via CDP `Extensions.loadUnpacked` + `chrome.runtime.id`) is in `nmh/manifests/com.bloodidm.nmh.chrome.json` `allowed_origins`; HKCU `NativeMessagingHosts` values point at `nmh/manifests/com.bloodidm.nmh.chrome.json` / `...firefox.json`; installer manifest generator updated. Evidence: `logs/pk-1-ids.md`.
- [ ] **Edge native messaging host**: `nmh/manifests/registry.json` and `installer/bloodidm.iss`
  currently register the host only for Chrome and Firefox. Add Edge host manifest/registry support
  (engineering change) before claiming Edge takeover works. See `README.md` open gaps.
- [ ] **Build the extension**: `node ext\scripts\build.mjs` → `ext\dist\chrome`, `ext\dist\firefox`.
- [ ] **Make the zips**: zip the contents of `ext\dist\chrome` (Chromium/Edge upload; `manifest.json`
  at zip root) and `ext\dist\firefox` (AMO upload). Firefox source is unminified — no separate
  source archive needed.

## Mandatory store submissions

### 1. Firefox — addons.mozilla.org (AMO), listed

- [ ] Sign in at addons.mozilla.org and choose listed / "On this site" distribution.
- [ ] Upload the zip of `ext\dist\firefox`.
- [ ] Fill the listing from [`firefox.md`](firefox.md); answer data-collection questions and add the
  reviewer notes; check the current AMO form for extra declarations.
- [ ] Submit for review, wait for the signed add-on, verify install and automatic update.
- [ ] Record the real listing URL: `(not available yet — fill after approval)`

### 2. Microsoft Edge — Edge Add-ons (Partner Center)

- [ ] Sign in to the Edge Add-ons developer dashboard (Partner Center); confirm current
  requirements/fees there.
- [ ] Upload the zip of `ext\dist\chrome` (same Chromium build as Chrome).
- [ ] Fill the listing from [`edge.md`](edge.md), including permission justifications, data
  disclosures and reviewer notes.
- [ ] Submit for review, wait for approval, verify install from the listing.
- [ ] Record the real listing URL: `(not available yet — fill after approval)`

## Chrome / Brave / Vivaldi — GitHub Release zip (no store)

- [ ] Attach the Chromium extension zip to the v0.2.0 GitHub Release (draft → owner publishes).
- [ ] Record the real release asset URL: `(not available yet — fill after publish)`
- [ ] Optional follow-up after publish: put the live download link in `README.md` install section
  and in [`chrome.md`](chrome.md) placeholder.

## Related owner actions from the v0.2 plan (not store distribution)

- [ ] Publish the v0.2.0 GitHub draft release (one click).
- [ ] Re-enable Windows Firewall: `netsh advfirewall set allprofiles state on`.
- [ ] Optional later: code signing certificate; full fresh-VM pass.

## Verify after going live

- [ ] Install from AMO in Firefox; takeover works; auto-update works.
- [ ] Install from Edge Add-ons; takeover works (after Edge host registration exists).
- [ ] Download the release zip in Chrome; Load unpacked; takeover works.
- [ ] Replace placeholders in docs with the real URLs.
