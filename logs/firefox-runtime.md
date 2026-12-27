# Firefox runtime verification (G3)

Status: **PASS** - 2026-12-27T23:17:43.997Z

Command: `node scripts/firefox-runtime.mjs`

## Environment
- Firefox (official win64, portable extraction): `E:\! Don't Sleep\Blood IDM\.tools\firefox\core\firefox.exe` - file version `162.0.2`, BiDi capabilities browserVersion `162.0.2`, buildID `20261218144139`.
- Headless, isolated profile `tests/fixtures/fx-run/profile`, launched `--headless --remote-debugging-port=<free> --new-instance --no-remote --profile <run>/profile about:blank` from `E:\! Don't Sleep\Blood IDM\.tools\firefox\core\firefox.exe`. The user's own Firefox Beta (D:\Softwares\Firefox Beta) and its profile are untouched.
- Engine: `build\BloodIDM.exe` (sha256 `b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9`, 2621440 B, PID 52556), isolated LOCALAPPDATA=<run>/LocalAppData, USERPROFILE=<run>, TEMP=<run>/Temp. Written in this run from the checked-out engine build; engine source unchanged by G3.
- Native host: HKCU `HKCU\Software\Mozilla\NativeMessagingHosts\com.bloodidm.nmh` -> `E:\! Don't Sleep\Blood IDM\nmh\manifests\com.bloodidm.nmh.firefox.json` (repo manifest). Manifest host `blood-nmh.exe` resolved to `E:\! Don't Sleep\Blood IDM\nmh\manifests\blood-nmh.exe` (sha256 `1312919baab2e59bfeb874fe001a8100b50c5176272c6f27a38f93919d2d5cda`). allowed_extensions = ["{bd2f9483-8522-42f4-a849-9ae97a8a22d8}"]. Registry swap needed: false.
- Firefox was started with the test-only env `MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1` so WebDriver BiDi may evaluate the extension popup page (Firefox system-access gate); no product code or pref was changed for this.

## Extension ID proof (permanent gecko ID)

| Check | Value |
|---|---|
| Built XPI | `tests\fixtures\fx-run\blood-idm-firefox.xpi` sha256 `2e9fdb9b9774f82f201d0c4fe207bb55bf5234369cff3dde46b6fff754236eeb` (195079 B) |
| BiDi webExtension.install (temporary add-on) returned | `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` |
| runtime.id from the loaded extension page | `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` |
| browser.management.getSelf().id | `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` (`Blood IDM` v1.0.0, enabled=true, installType=development) |
| Manifest browser_specific_settings.gecko.id | `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` |
| Profile extensions.webextensions.uuids mapping | {bd2f9483-8522-42f4-a849-9ae97a8a22d8} -> `2b666291-db6a-4b52-a665-18541aa7bcb6` (moz-extension UUID is per-profile, not the add-on ID) |
| Profile extensions.json entry | null |
| Popup URL opened by test-only observer extension | `moz-extension://2b666291-db6a-4b52-a665-18541aa7bcb6/popup.html` |

Firefox exposes the permanent add-on ID as `runtime.id`; `management.getSelf().id` returns it too. The `moz-extension://<uuid>/` origin UUID is random per profile and is mapped in `prefs.js`.

## connectNative hello -> engine ready

- Product popup status text (sent by the background after `hello`): `Connected — engine 1.0.0`
- Popup body excerpt: `Blood IDM Connected — engine 1.0.0 MEDIA ON THIS PAGE No media found on this page.`
- Raw hello response received on a fresh port opened from the real extension page:

`{"message":{"v":1,"id":1,"type":"response","ok":true,"result":{"protocol":1,"host":{"name":"blood-nmh","version":"1.0.0"},"engine":{"status":"ready","version":"1.0.0"}}}}`

- Engine `ping` at start: `{"jsonrpc":"2.0","id":1,"result":{"ok":true,"engine":"1.0.0"}}`; at end: `{"jsonrpc":"2.0","id":1,"result":{"ok":true,"engine":"1.0.0"}}`
- blood-nmh.exe processes observed while Firefox was connected: `[{"pid":46104,"ppid":77768,"cmd":"\"E:\\! Don't Sleep\\Blood IDM\\nmh\\manifests\\blood-nmh.exe\" \"E:\\! Don't Sleep\\Blood IDM\\nmh\\manifests\\com.bloodidm.nmh.firefox.json\" {bd2f9483-8522-42f4-a849-9ae97a8a22d8}"}]`

## Real browser download takeover

Trigger: the real extension popup page (loaded in a tab by a test-only helper extension) calls `browser.downloads.download({url, saveAs:false})`. Firefox raises `downloads.onCreated`; the product background `ext/src/background.js` listener pauses the browser download, sends `hello` + `download.add` over native messaging, then cancels the browser download. Browser events are collected in the extension page via `browser.downloads.onCreated/onChanged` listeners. Independent reference = Node https GET with identity encoding and the same UA.

| Row | Site | URL | Ref status/bytes | Engine job | Engine SHA-256 | Ref SHA-256 | Browser events (created/paused/interrupted/error) | Match | Result |
|---|---|---|---|---|---|---|---|---|---|
| 01-ovh-1mb | proof.ovh.net | https://proof.ovh.net/files/1Mb.dat | 200 / 1048576 | 1 complete 1048576 B | `30e14955ebf1352266dc2ff8067e68104607e750abb9d3b36582b8af909fcb58` | `30e14955ebf1352266dc2ff8067e68104607e750abb9d3b36582b8af909fcb58` | created/no-pause/interrupted/USER_CANCELED | SHA-256+bytes | PASS |
| 02-ovh-10mb | proof.ovh.net | https://proof.ovh.net/files/10Mb.dat | 200 / 10485760 | 2 complete 10485760 B | `e5b844cc57f57094ea4585e235f36c78c1cd222262bb89d53c94dcb4d6b3e55d` | `e5b844cc57f57094ea4585e235f36c78c1cd222262bb89d53c94dcb4d6b3e55d` | created/no-pause/interrupted/USER_CANCELED | SHA-256+bytes | PASS |
| 03-github-jq-exe | github.com release asset (redirect) | https://github.com/jqlang/jq/releases/download/jq-1.7.1/jq-windows-amd64.exe | 200 / 985088 | 3 complete 985088 B | `7451fbbf37feffb9bf262bd97c54f0da558c63f0748e64152dd87b0a07b6d6ab` | `7451fbbf37feffb9bf262bd97c54f0da558c63f0748e64152dd87b0a07b6d6ab` | created/no-pause/interrupted/USER_CANCELED | SHA-256+bytes | PASS |
| 04-thinkbroadband-10mb-zip | download.thinkbroadband.com | https://download.thinkbroadband.com/10MB.zip | 200 / 10485760 | 4 complete 10485760 B | `d076d819249a9827c8a035bb059498bf49f391a989a1f7e166bc70d028025135` | `d076d819249a9827c8a035bb059498bf49f391a989a1f7e166bc70d028025135` | created/no-pause/interrupted/USER_CANCELED | SHA-256+bytes | PASS |
| 05-unpkg-jquery | unpkg.com CDN | https://unpkg.com/jquery@3.7.1/dist/jquery.min.js | 200 / 87533 | 5 complete 87533 B | `fc9a93dd241f6b045cbff0481cf4e1901becd0e12fb45166a8f17f95823f0b1a` | `fc9a93dd241f6b045cbff0481cf4e1901becd0e12fb45166a8f17f95823f0b1a` | created/no-pause/interrupted/USER_CANCELED | SHA-256+bytes | PASS |

### Row 01-ovh-1mb
- Trigger API response: `{"id":1}`; download id `1`
- Engine job: `{"jobId":"1","state":"complete","bytesDone":1048576,"bytesTotal":1048576,"url":"https://proof.ovh.net/files/1Mb.dat","error":null,"filename":null}`
- Engine file: `Downloads\BloodIDM\Other\1Mb.dat (1048576 B, sha256 30e14955ebf1352266dc2ff8067e68104607e750abb9d3b36582b8af909fcb58)`
- Browser download directory files after row: `[]` (takeover cancels the browser copy)
- Browser events (3): `[{"t":1798413447466,"kind":"created","id":1,"url":"https://proof.ovh.net/files/1Mb.dat","state":"in_progress","totalBytes":-1},{"t":1798413447473,"kind":"changed","id":1,"delta":{"state":"interrupted"}},{"t":1798413447484,"kind":"changed","id":1,"delta":{"error":"USER_CANCELED"}}]`

### Row 02-ovh-10mb
- Trigger API response: `{"id":2}`; download id `2`
- Engine job: `{"jobId":"2","state":"complete","bytesDone":10485760,"bytesTotal":10485760,"url":"https://proof.ovh.net/files/10Mb.dat","error":null,"filename":null}`
- Engine file: `Downloads\BloodIDM\Other\10Mb.dat (10485760 B, sha256 e5b844cc57f57094ea4585e235f36c78c1cd222262bb89d53c94dcb4d6b3e55d)`
- Browser download directory files after row: `[]` (takeover cancels the browser copy)
- Browser events (3): `[{"t":1798413449232,"kind":"created","id":2,"url":"https://proof.ovh.net/files/10Mb.dat","state":"in_progress","totalBytes":-1},{"t":1798413449235,"kind":"changed","id":2,"delta":{"state":"interrupted"}},{"t":1798413449238,"kind":"changed","id":2,"delta":{"error":"USER_CANCELED"}}]`

### Row 03-github-jq-exe
- Trigger API response: `{"id":3}`; download id `3`
- Engine job: `{"jobId":"3","state":"complete","bytesDone":985088,"bytesTotal":985088,"url":"https://github.com/jqlang/jq/releases/download/jq-1.7.1/jq-windows-amd64.exe","error":null,"filename":null}`
- Engine file: `Downloads\BloodIDM\Programs\jq-windows-amd64.exe (985088 B, sha256 7451fbbf37feffb9bf262bd97c54f0da558c63f0748e64152dd87b0a07b6d6ab)`
- Browser download directory files after row: `[]` (takeover cancels the browser copy)
- Browser events (3): `[{"t":1798413455151,"kind":"created","id":3,"url":"https://github.com/jqlang/jq/releases/download/jq-1.7.1/jq-windows-amd64.exe","state":"in_progress","totalBytes":-1},{"t":1798413455152,"kind":"changed","id":3,"delta":{"state":"interrupted"}},{"t":1798413455153,"kind":"changed","id":3,"delta":{"error":"USER_CANCELED"}}]`

### Row 04-thinkbroadband-10mb-zip
- Trigger API response: `{"id":4}`; download id `4`
- Engine job: `{"jobId":"4","state":"complete","bytesDone":10485760,"bytesTotal":10485760,"url":"https://download.thinkbroadband.com/10MB.zip","error":null,"filename":null}`
- Engine file: `Downloads\BloodIDM\Archives\10MB.zip (10485760 B, sha256 d076d819249a9827c8a035bb059498bf49f391a989a1f7e166bc70d028025135)`
- Browser download directory files after row: `[]` (takeover cancels the browser copy)
- Browser events (3): `[{"t":1798413455640,"kind":"created","id":4,"url":"https://download.thinkbroadband.com/10MB.zip","state":"in_progress","totalBytes":-1},{"t":1798413455640,"kind":"changed","id":4,"delta":{"state":"interrupted"}},{"t":1798413455643,"kind":"changed","id":4,"delta":{"error":"USER_CANCELED"}}]`

### Row 05-unpkg-jquery
- Trigger API response: `{"id":5}`; download id `5`
- Engine job: `{"jobId":"5","state":"complete","bytesDone":87533,"bytesTotal":null,"url":"https://unpkg.com/jquery@3.7.1/dist/jquery.min.js","error":null,"filename":null}`
- Engine file: `Downloads\BloodIDM\Other\jquery.min.js (87533 B, sha256 fc9a93dd241f6b045cbff0481cf4e1901becd0e12fb45166a8f17f95823f0b1a)`
- Browser download directory files after row: `[]` (takeover cancels the browser copy)
- Browser events (3): `[{"t":1798413460767,"kind":"created","id":5,"url":"https://unpkg.com/jquery@3.7.1/dist/jquery.min.js","state":"in_progress","totalBytes":-1},{"t":1798413460768,"kind":"changed","id":5,"delta":{"state":"interrupted"}},{"t":1798413460769,"kind":"changed","id":5,"delta":{"error":"USER_CANCELED"}}]`

## Gates

| Gate | Result |
|---|---|
| Extension ID proof ({bd2f9483-8522-42f4-a849-9ae97a8a22d8} via install return, runtime.id, management.getSelf, manifest) | PASS |
| connectNative hello ready + popup "Connected" + engine version | PASS |
| Real takeover rows pass (>= 3) / SHA-256 + bytes match | 5/5 pass, 5 SHA-256 matches |
| Post-run re-hash of archived engine files | 5/5 (PASS) |
| HKCU Firefox native messaging key unchanged after run | PASS (`E:\! Don't Sleep\Blood IDM\nmh\manifests\com.bloodidm.nmh.firefox.json` -> `E:\! Don't Sleep\Blood IDM\nmh\manifests\com.bloodidm.nmh.firefox.json`) |
| Cleanup (Firefox tree + engine stopped, no Blood nmh from this run left) | PASS |
| **Overall** | **PASS** |

## Notes / limitations
- Temporary add-on install is required on release Firefox (unsigned persistent add-on is rejected; verified negative in development). Temporary add-ons are removed when the browser exits.
- WebDriver BiDi could not navigate to `moz-extension://`/about: pages directly (create/navigate returned about:blank or unsupported operation), and release Firefox would not load an unsigned persistent add-on. Workaround used only by the test: a tiny temporary observer extension calls `browser.tabs.create(popupUrl)` so the real product popup page is a normal tab context that BiDi can script (with `MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1`). No product code/manifest was changed for automation.
- This run executes engine, Firefox and nmh under the same (elevated) session token. Observed engine api.json ACL: `E:\! Don't Sleep\Blood IDM\tests\fixtures\fx-run\LocalAppData\BloodIDM\api.json OWNER RIGHTS:(F)
                                                                                NT AUTHORITY\INTERACTIVE:(R)

Successfully processed 1 files; Failed processing 0 files`. Elevated engine + de-elevated browser remains G2 scope; G3 did not modify engine ACL or use an icacls workaround.
- Media badge (FR-43) was not exercised in this run; optional for G3.
- Files kept for evidence under `tests/fixtures/fx-run/`: evidence.json, downloaded engine copies in files/ and Downloads/, profile, logs. The run directory is wiped at the next script start.

## Cleanup
- Firefox PID 30400 tree killed: true; engine PID 52556 stopped: true; leftover blood-nmh.exe killed: `[]`.
- Registry after run: `E:\! Don't Sleep\Blood IDM\nmh\manifests\com.bloodidm.nmh.firefox.json`.
- Firefox stderr tail: `*** You are running in headless mode.
Dynamically enable window occlusion 0
WebDriver BiDi listening on ws://127.0.0.1:53020
[ERROR shell_windows::limited_access_features] Error generating feature token: NS_ERROR_FAILURE
`
- Engine stderr tail: ``

