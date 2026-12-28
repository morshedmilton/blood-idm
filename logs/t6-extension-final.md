# T6 — Extension final (v0.3.0) evidence

Date: 2026-12-28/29 (Asia/Dhaka). Binaries tested: `build/BloodIDM.exe` sha256 `b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9`, `nmh/manifests/blood-nmh.exe` sha256 `1312919baab2e59bfeb874fe001a8100b50c5176272c6f27a38f93919d2d5cda` (v0.2.0 final engine/NMH still current at run time; re-run takeover tests if installer/UI teams replace these binaries).

## Results

| Check | Command | Result | Evidence |
|---|---|---|---|
| Ext unit tests | `node --test ext/tests` | 62/62 PASS | run log |
| Ext static lint | `node ext/scripts/lint.mjs` | clean | run log |
| Ext build | `node ext/scripts/build.mjs` | built chrome+firefox v0.3.0 | `ext/dist/*/manifest.json` |
| web-ext lint | `npx web-ext@10.10.0 lint -s ext/dist/firefox` | 0 errors, 0 notices, 0 warnings | `docs/store-listing/firefox.md` |
| Chrome takeover matrix | `node tests/browser_matrix.mjs` | 19/20 PASS (row 10 Cloudflare HTTP 403 from real server; E_DUPLICATE PASS; media 5/5; rehash 19/19) | `logs/browser-matrix.md` |
| Row 10 retry | `node tests/browser_matrix.mjs --only=10-cloudflare-speed` | engine takeover complete 10,000,000 B; independent ref fetch got 403 (site rate limit) | `logs/browser-matrix.md` |
| Firefox runtime | `node scripts/firefox-runtime.mjs` | 5/5 PASS; gecko ID proof; hello ready; rehash 5/5 | `logs/firefox-runtime.md` |
| Edge sideload | `node tests/browser_matrix_edge.mjs` | PASS: Edg/159.0.4402.78, pinned ID `caggjiglglibaojhnehgfphmopcmapab`, hello ready, real takeover 3,782 B SHA match | `tests/fixtures/edge-sideload/evidence.json`, `logs/browser-matrix.md` |
| Screenshots | `node ext/scripts/screenshots.mjs` | real popup + confirm page captures from built extension + real host/engine | `docs/screenshots/ext-popup.png`, `docs/screenshots/ext-confirm.png` |

## Store packages (built, in `dist/`, not committed)

| Package | Bytes | SHA-256 |
|---|---|---|
| `BloodIDM-Extension-Chrome-v0.3.0.zip` | 194510 | `b5fcbe997c9249975d1b035250e2544c622d84049184260b18b0da6cc37c79f5` |
| `BloodIDM-Extension-Edge-v0.3.0.zip` | 194510 | `b5fcbe997c9249975d1b035250e2544c622d84049184260b18b0da6cc37c79f5` |
| `BloodIDM-Extension-Firefox-v0.3.0.zip` | 194270 | `d3643924defcd931e8c51a859cdd27dd1c02a1e4aa16dced15201e28eb28e4ad` |

## Changes

- Extension version aligned to 0.3.0 (`ext/src/manifest.json`, `ext/package.json`, `ext/src/nmh-client.js`, test fixtures); Firefox gecko `strict_min_version` 142.0 + `data_collection_permissions.required = ["none"]` to satisfy AMO/web-ext lint.
- Stable IDs unchanged: Chrome key-derived `caggjiglglibaojhnehgfphmopcmapab`; Firefox `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}`.
- `tests/browser_matrix.mjs`: local-path fallback removed (`os.homedir()`), logs/evidence strings scrubbed of local repo/home paths, `sanitizeText` for ACL output; title v0.3.0 final.
- `scripts/firefox-runtime.mjs`: local Firefox path wording removed; output log path scrubbed.
- New `tests/browser_matrix_edge.mjs` (Edge sideload + native host + takeover), `ext/scripts/screenshots.mjs`.
- Store docs updated: `docs/store-listing/README.md`, `owner-actions.md`, `chrome.md`, `firefox.md`, `edge.md`, new `privacy-policy.md`, new `edge-native-host-note.md`.
- Local paths purged from logs and fixtures (verified 0 hits in tracked files under my scope).

## Remaining / caveats

- Edge native-messaging host registration is still missing from `installer/bloodidm.iss` and `nmh/manifests/registry.json` (outside ext-team scope); exact change + owner manual `reg add` fallback in `docs/store-listing/edge-native-host-note.md`. Edge sideload PASS was obtained with that registry key temporarily set.
- Row 10 (`speed.cloudflare.com`) is intermittently HTTP 403 from Cloudflare on this host; 19/20 is above the >=16/20 gate and the extension handoff itself worked on retry.
- Takeover tests ran against the current `build/BloodIDM.exe` (`b864910d...`) and `blood-nmh.exe` (`1312919b...`); if installer/UI teams replace them for v0.3.0, re-run `node tests/browser_matrix.mjs`, `node scripts/firefox-runtime.mjs`, `node tests/browser_matrix_edge.mjs`.
- Headless browser capture produced real extension UI screenshots (`ext-popup.png`, `ext-confirm.png`); a headed browser-chrome takeover GIF was not produced by ext-team (readme-team's own chrome walkthrough GIF covers the UI flow).
