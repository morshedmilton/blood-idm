# Extension distribution — v0.3.0 ($0 plan + optional CWS)

Single source of truth for the v0.3.0 extension packages, listing text, screenshots and owner steps.

## Channels

| Browser | Channel | Cost | Package |
|---|---|---|---|
| Firefox | AMO listed submission | $0 (mandatory) | `dist/BloodIDM-Extension-Firefox-v0.3.0.zip` |
| Microsoft Edge | Edge Add-ons (Partner Center) | $0 (mandatory) | `dist/BloodIDM-Extension-Edge-v0.3.0.zip` (same bytes as Chrome) |
| Chrome, Brave, Vivaldi | GitHub Release zip + Load unpacked | $0 | `dist/BloodIDM-Extension-Chrome-v0.3.0.zip` |
| Chrome Web Store | Optional listing | $5 owner choice | same Chrome zip |

## Build & package (reproducible)

```bat
node ext\scripts\build.mjs
node ext\scripts\lint.mjs
node --test ext\tests
npx web-ext@10.10.0 lint -s ext\dist\firefox
```

```powershell
Compress-Archive -Path ext\dist\chrome\*  -DestinationPath dist\BloodIDM-Extension-Chrome-v0.3.0.zip
Compress-Archive -Path ext\dist\firefox\* -DestinationPath dist\BloodIDM-Extension-Firefox-v0.3.0.zip
Copy-Item dist\BloodIDM-Extension-Chrome-v0.3.0.zip dist\BloodIDM-Extension-Edge-v0.3.0.zip
```

Output roots contain `manifest.json` directly (verified with `tar -tf`). Build/test results: ext tests 62/62, lint clean, `web-ext lint` 0 errors / 0 warnings.

## Packages (v0.3.0, manifest version 0.3.0)

| Artifact | Bytes | SHA-256 |
|---|---|---|
| `dist/BloodIDM-Extension-Chrome-v0.3.0.zip` | 194510 | `b5fcbe997c9249975d1b035250e2544c622d84049184260b18b0da6cc37c79f5` |
| `dist/BloodIDM-Extension-Edge-v0.3.0.zip` | 194510 | `b5fcbe997c9249975d1b035250e2544c622d84049184260b18b0da6cc37c79f5` |
| `dist/BloodIDM-Extension-Firefox-v0.3.0.zip` | 194270 | `d3643924defcd931e8c51a859cdd27dd1c02a1e4aa16dced15201e28eb28e4ad` |

Extension IDs are stable: Chrome/Edge `caggjiglglibaojhnehgfphmopcmapab` (manifest `key`), Firefox `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` (permanent gecko id).

## Shared assets

- Privacy policy: [privacy-policy.md](privacy-policy.md) — public URL `https://github.com/morshedmilton/blood-idm/blob/main/docs/store-listing/privacy-policy.md`
- Screenshots (real capture script `ext/scripts/screenshots.mjs`): `docs/screenshots/ext-popup.png`, `docs/screenshots/ext-confirm.png`
- Regression: Chrome 19/20 (row 10 Cloudflare 403; `logs/browser-matrix.md`), Firefox 5/5 (`logs/firefox-runtime.md`), Edge sideload PASS (`logs/browser-matrix.md`, script `tests/browser_matrix_edge.mjs`).

## Files

- `owner-actions.md` — exact owner steps (~10 min total)
- `privacy-policy.md` — public privacy policy
- `firefox.md` / `edge.md` / `chrome.md` — listing copy, permission reasons, reviewer notes (Chrome also has optional CWS listing text)
- `edge-native-host-note.md` — exact installer-team change for Edge native messaging

## Remaining engineering note (not a store blocker for listing approval)

Edge native-messaging host key is not yet in the installer (`installer/bloodidm.iss`) or `nmh/manifests/registry.json`; Edge sideload takeover was verified PASS with the key present. Owner can apply the one-line `reg add` from `edge-native-host-note.md` until installer-team ships it.
