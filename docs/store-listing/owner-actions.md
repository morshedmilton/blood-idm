# Owner manual actions — extension distribution (v0.3.0, ~10 minutes)

Status: ready to submit. Only the owner can do store logins/submissions (never automated by agents). Follow the steps below in order. Use the v0.3.0 zips in `dist/` and the listing text in this folder.

## What is already prepared

| Browser | Package | Size | SHA-256 |
|---|---|---|---|
| Chrome / Brave / Vivaldi (+ optional CWS) | `dist/BloodIDM-Extension-Chrome-v0.3.0.zip` | 194,510 B | `b5fcbe997c9249975d1b035250e2544c622d84049184260b18b0da6cc37c79f5` |
| Microsoft Edge Add-ons | `dist/BloodIDM-Extension-Edge-v0.3.0.zip` (identical bytes to Chrome zip) | 194,510 B | `b5fcbe997c9249975d1b035250e2544c622d84049184260b18b0da6cc37c79f5` |
| Firefox AMO | `dist/BloodIDM-Extension-Firefox-v0.3.0.zip` | 194,270 B | `d3643924defcd931e8c51a859cdd27dd1c02a1e4aa16dced15201e28eb28e4ad` |

- Manifest version 0.3.0; Chrome/Edge ID pinned by manifest `key` = `caggjiglglibaojhnehgfphmopcmapab`; Firefox add-on ID `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` (permanent, unchanged from PK-1).
- `web-ext lint` on the Firefox build: **0 errors, 0 warnings**.
- Privacy policy URL (public): `https://github.com/morshedmilton/blood-idm/blob/main/docs/store-listing/privacy-policy.md`
- Screenshots (real extension UI, pixel captures of popup + "Download all links…"): `docs/screenshots/ext-popup.png` (840x1040) and `docs/screenshots/ext-confirm.png` (1120x1040). Raw URLs: `https://raw.githubusercontent.com/morshedmilton/blood-idm/main/docs/screenshots/ext-popup.png` and `.../ext-confirm.png`.
- Regression evidence: `logs/browser-matrix.md` (Chrome 19/20 - row 10 Cloudflare 403; Edge sideload PASS; E_DUPLICATE PASS; post-run rehash 19/19) and `logs/firefox-runtime.md` (Firefox 5/5 PASS, hello ready, ID proof).
- The three zips are also ready to attach to the GitHub Release (not committed; built artifacts live in `dist/`).

## Step 1 — Firefox AMO (about 4 min, $0)

1. Sign in at https://addons.mozilla.org → Developer Hub → Submit a new add-on → **On this site** (listed).
2. Upload `dist/BloodIDM-Extension-Firefox-v0.3.0.zip` (sha256 `d3643924...`).
3. Paste the listing fields from [firefox.md](firefox.md): name, summary, description, tags, license Apache-2.0, privacy policy URL above, data-collection answer **No** (the manifest declares `data_collection_permissions.required = ["none"]`).
4. Add reviewer notes from [firefox.md](firefox.md) (Windows app + native host required; host manifest `com.bloodidm.nmh.firefox.json`).
5. Submit for review; after approval verify installation and record the real listing URL here: `(fill after approval)`.

## Step 2 — Microsoft Edge Add-ons (about 4 min, $0)

1. Sign in to Partner Center / Edge Add-ons developer dashboard → new extension submission.
2. Upload `dist/BloodIDM-Extension-Edge-v0.3.0.zip` (sha256 `b5fcbe99...`, manifest.json at zip root).
3. Paste listing fields, permission justifications, data disclosures and reviewer notes from [edge.md](edge.md); privacy policy URL above; screenshots `docs/screenshots/ext-popup.png` + `docs/screenshots/ext-confirm.png`.
4. Native messaging: the current installer does not yet register the Edge host key (engineering note for installer-team: [edge-native-host-note.md](edge-native-host-note.md)). Until the installer is updated, run the one-line `reg add` in that note (pointing at the full path to `nmh\manifests\com.bloodidm.nmh.chrome.json`).
5. Submit for review; after approval verify installation/takeover and record the real listing URL here: `(fill after approval)`.

## Step 3 — Chrome / Brave / Vivaldi users (about 1 min, $0)

1. Attach `dist/BloodIDM-Extension-Chrome-v0.3.0.zip` (sha256 `b5fcbe99...`) to the v0.3.0 GitHub Release (release-team/owner).
2. README already links the extension flow; users download the zip, extract it, open `chrome://extensions`, enable Developer mode, click **Load unpacked**, select the extracted folder (contains `manifest.json`).
3. Optional: Chrome Web Store listing text is in [chrome.md](chrome.md) if you choose to pay the $5 registration fee.

## Optional — Chrome Web Store ($5, owner's choice only)

1. Pay the one-time $5 developer registration fee in the Chrome Web Store Developer Dashboard (not part of the $0 plan; agents never spend money).
2. Upload the same `dist/BloodIDM-Extension-Chrome-v0.3.0.zip`.
3. Use the optional CWS listing section in [chrome.md](chrome.md), privacy policy URL above, and the two `ext-*.png` screenshots.

## Verify after going live

- [ ] AMO listing approved; install from listing in Firefox; takeover works.
- [ ] Edge listing approved; Edge host key registered; install from listing; takeover works.
- [ ] Chrome release zip downloads; Load unpacked works; takeover works.
- [ ] Replace `(fill after approval)` placeholders with real URLs.
- [ ] (Release) push v0.3.0 tag; attach the three zips (+ installer) so release assets match the SHA-256 table.
