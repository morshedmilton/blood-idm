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
   Compress-Archive -Path ext\dist\chrome\* -DestinationPath dist\blood-idm-extension-chromium-v0.2.0.zip
   ```

   Verify with `tar -tf dist\blood-idm-extension-chromium-v0.2.0.zip` that `manifest.json` is at the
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
- The unpacked extension's ID and the native-messaging host allowlist must be settled before
  release — see `README.md` open gaps (PK gate).
- Windows 10/11 x64 only (the native messaging host is Windows-only).
