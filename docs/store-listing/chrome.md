# Chromium distribution — GitHub Release zip + Load unpacked

Applies to **Chrome, Brave and Vivaldi** (all load the same Chromium MV3 build, `ext/dist/chrome`).
Under the $0 plan there is **no Chrome Web Store listing and no $5 developer fee**: the extension
ships as a zip attached to the GitHub Release and users load it with *Load unpacked*.

See [`README.md`](README.md) for the whole plan and open gaps, and [`owner-actions.md`](owner-actions.md)
for the owner's packaging / release actions.

## Package

1. Build the extension:

   ```bat
   node ext\scripts\build.mjs
   ```

   This writes `ext\dist\chrome` (and `ext\dist\firefox`).
2. Zip the **contents** of `ext\dist\chrome` so `manifest.json` sits at the zip root:

   ```powershell
   Compress-Archive -Path ext\dist\chrome\* -DestinationPath dist\BloodIDM-Extension-Chrome-v0.3.0.zip
   ```

   Verify with `tar -tf dist\BloodIDM-Extension-Chrome-v0.3.0.zip` that `manifest.json` is at the
   top level, not inside a folder.
3. Attach the zip to the GitHub Release for the version (owner action; release asset URL is a
   placeholder until the release is published):

   `{{FILL: GitHub Release asset URL — add after publishing}}`

## Install — end users

1. Open the GitHub Releases page and download the extension zip asset for the latest release.
2. Extract the zip into a folder you will keep (the browser loads the extension from this folder;
   deleting it removes the extension). The folder must contain `manifest.json` directly.
3. Open the extensions page:
   - Chrome: `chrome://extensions`
   - Brave: `brave://extensions`
   - Vivaldi: `vivaldi://extensions`
4. Turn on **Developer mode**.
5. Click **Load unpacked** and select the extracted folder (the one containing `manifest.json`).
6. Pin **Blood IDM** from the extensions menu if you want its toolbar popup.

Keep the Blood IDM Windows app and the native messaging host `com.bloodidm.nmh` installed and
registered for your browser (see the repo `README.md` → Browser extension, and
`nmh\manifests\registry.json`). The current installer registers the host only for Chrome and
Firefox; for Brave/Vivaldi register the host under the browser's own native-messaging key and check
the extension-ID allowlist — see `README.md` open gaps.

## Update / remove

- **Update**: download the newer release zip, extract over / replace the folder contents, then click
  **Reload** on the extension card. Unpacked extensions do **not** auto-update.
- **Remove**: click **Remove** on the extension card, or delete the extracted folder.

## From source (developers)

Load `ext\dist\chrome` directly after `node ext\scripts\build.mjs` — same steps as above, without
the zip.

## Limits / notes

- No Chrome Web Store listing, no store review, no automatic updates.
- Chrome/Brave/Vivaldi may show developer-mode / unpacked-extension warnings; that is expected.
- Extension ID is pinned by the manifest `key` to `caggjiglglibaojhnehgfphmopcmapab` (matches the native host allowlist); Firefox uses permanent ID `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}`.
- Windows 10/11 x64 only (the native messaging host is Windows-only).

## v0.3.0 package, screenshots and privacy

- Package: `dist/BloodIDM-Extension-Chrome-v0.3.0.zip` — 194,510 B — sha256 `b5fcbe997c9249975d1b035250e2544c622d84049184260b18b0da6cc37c79f5` (same bytes as Edge upload).
- Screenshots: `docs/screenshots/ext-popup.png` (840x1040) and `docs/screenshots/ext-confirm.png` (1120x1040), captured from the real extension UI by `ext/scripts/screenshots.mjs`.
- Privacy policy: https://github.com/morshedmilton/blood-idm/blob/main/docs/store-listing/privacy-policy.md
- Regression: `logs/browser-matrix.md` — 19/20 real sites PASS (row 10 Cloudflare speed-test returned HTTP 403; E_DUPLICATE PASS; media badge 5/5; post-run rehash 19/19).

## Optional Chrome Web Store listing ($5 owner choice only)

Under the $0 plan this is **not required** (users load unpacked from the release zip). If the owner chooses to pay the one-time $5 fee:

- Name: Blood IDM
- Summary/description: reuse the AMO description in `firefox.md` (replace "Firefox" with "Chrome").
- Category: Productivity; Language: English; Version 0.3.0.
- Single purpose: "Hand browser downloads and page media to the local Blood IDM download manager."
- Permissions justifications: same table as `edge.md` (Edge/Chrome share MV3 permission set).
- Data disclosures: no data collected/transmitted to developer or third parties; no remote code.
- Upload: `dist/BloodIDM-Extension-Chrome-v0.3.0.zip`; screenshots: `docs/screenshots/ext-popup.png`, `docs/screenshots/ext-confirm.png` (1280x800 store frames can be padded from these; check current CWS size rules).
- Privacy policy: same URL as above.
