# PK-2 browser takeover matrix - 20 real sites (v0.3.0 final)

Status: IN PROGRESS (1/20 rows) - updated 2026-12-28T16:52:09.806Z

Command: `node tests/browser_matrix.mjs --only=10-cloudflare-speed`

## Environment and isolation

- Browser: Chrome/159.0.8154.113 (headless=new, real Chrome from `C:\Program Files\Google\Chrome\Application\chrome.exe`), isolated `--user-data-dir` under `tests/fixtures/pk-matrix/run/chrome-profile` (removed after the run unless --keep-profile).
- Extension: unpacked `ext/dist/chrome`, loaded with CDP `Extensions.loadUnpacked` (required on Chrome 137+: `--load-extension` is ignored by branded Chrome). Manifest key derived ID `caggjiglglibaojhnehgfphmopcmapab`; CDP returned `caggjiglglibaojhnehgfphmopcmapab`.
- Native host: `nmh\manifests\blood-nmh.exe` (sha256 `1312919baab2e59bfeb874fe001a8100b50c5176272c6f27a38f93919d2d5cda`, 612864 bytes) - resolved from the repo manifest `nmh\manifests\com.bloodidm.nmh.chrome.json` (path `nmh\manifests\blood-nmh.exe`), the manifest the HKCU key points to.
- Engine: `build\BloodIDM.exe` (sha256 `b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9`, 2621440 bytes), started elevated (inherits the admin test runner token) with LOCALAPPDATA=<run>/LocalAppData and USERPROFILE=<run>, so engine data and downloads (<run>/Downloads/BloodIDM/...) are isolated.
- api.json ACL (read-only audit, no harness grant): `.\tests\fixtures\pk-matrix\run\LocalAppData\BloodIDM\api.json OWNER RIGHTS:(F) NT AUTHORITY\INTERACTIVE:(R) Successfully processed 1 files; Failed processing 0 files`
- HKCU registry: NOT modified. `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh` points at repo manifest `nmh\manifests\com.bloodidm.nmh.chrome.json` before and after the run; the real host `nmh\manifests\blood-nmh.exe` is used. No harness proxy.
- Chrome launch: temporary Scheduled Task `BloodIdmPkMatrixChrome` with /RL LIMITED /IT launches Chrome with a Medium-integrity token (Administrators deny-only, de-elevated); the task launcher sets LOCALAPPDATA to the isolated run dir, which the native host inherits (USERPROFILE/TEMP inherited). No env proxy, no ACL grant, no registry override.

## Gate summary

| Gate | Target | Result |
|---|---|---|
| Takeover pass (browser DL paused/handed off/cancelled -> engine complete -> SHA-256 match) | >= 16/20 | 0/1 |
| Files with engine SHA-256 == independent Node fetch SHA-256 | >= 5 | 0 |
| Media badge on media sites | >= 4/5 | 0/0 |
| E_DUPLICATE on duplicate add | pass | not run yet |
| Extension / native host crashes | 0 | engineAlive=true, swResponsive=true, appErrorEvents=0 |
| Post-run re-hash of archived files | all match | 0/0 |
| Registry unchanged during run | yes | yes (nmh\manifests\com.bloodidm.nmh.chrome.json) |
| Native hello (real Chrome extension -> real repo manifest/host -> elevated engine) | engine.status=ready | ready |

## Matrix rows

| Row | Trait | URL | Browser download (onChanged) | Engine job | Engine file SHA-256 | Reference SHA-256 | Match | Result |
|---|---|---|---|---|---|---|---|---|
| 10-cloudflare-speed | CDN speed-test file (10 MB) | `https://speed.cloudflare.com/__down?bytes=10000000` | created; paused; interrupted (USER_CANCELED) | 1 complete (10000000 B) | `` | `2bcc03a2c5736491b491e924ba0d9ba3c750684c038c02f268160c345886f786` | no | FAIL |

## Media badge rows

| Row | Page | Badge text | ms | Tab title |
|---|---|---|---|---|

## Findings / notes

- Chrome 137+ branded build ignores --load-extension; the real extension was loaded via CDP Extensions.loadUnpacked on the browser websocket with --enable-unsafe-extension-debugging (PK-1 confirmed the same).
- Chrome is launched de-elevated by a temporary /RL LIMITED scheduled task so it does not self-de-elevate/reset the environment; the native host therefore sees the isolated LOCALAPPDATA from the launcher and uses the real repo manifest/host.
- G2 product fix: engine/os/os.blood write_api_readable writes api.json with SDDL D:P(A;;GA;;;OW)(A;;GR;;;IU), so the elevated engine owner (BUILTIN\Administrators) plus NT AUTHORITY\INTERACTIVE read is present. The de-elevated native host reads api.json without any harness icacls grant; credentials.json keeps write_owner_only owner-only.
- Engine naming: HTML/extensionless downloads are saved as the same basename (e.g. Other/download); a later HTML row overwrote the earlier file on disk. The harness archived each row completed file immediately under tests/fixtures/pk-matrix/files/<row>__<name>, recorded its SHA-256 at completion, and post-run re-hashes those archived copies only.
- Full raw evidence (headers, redirect chains, onChanged deltas, timelines, reference fetches): tests/fixtures/pk-matrix/evidence.json.
- Isolated downloads kept under tests/fixtures/pk-matrix/run/Downloads/BloodIDM/... for re-hashing. HKCU registry value left untouched at nmh\manifests\com.bloodidm.nmh.chrome.json.

## Failures

- `10-cloudflare-speed`: criteria: created=true interrupted=true cancel=USER_CANCELED engineComplete=true shaMatch=false bytesMatch=false
