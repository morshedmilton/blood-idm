# Firefox runtime verification (G3, v0.3.0 final takeover)

Status: **FAIL** - 2026-12-28T17:16:55.736Z

Command: `node scripts/firefox-runtime.mjs`


## Environment
- Firefox (official win64, portable extraction): `.tools\firefox\core\firefox.exe` - file version `162.0.2`, BiDi capabilities browserVersion `162.0.2`, buildID `20261218144139`.
- Headless, isolated profile `tests/fixtures/fx-run/profile`, launched `--headless --remote-debugging-port=<free> --new-instance --no-remote --profile <run>/profile about:blank` from `.tools\firefox\core\firefox.exe`. The user's own Firefox installation and profile are untouched.
- Engine: `build\BloodIDM.exe` (sha256 `b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9`, 2621440 B, PID 14368), isolated LOCALAPPDATA=<run>/LocalAppData, USERPROFILE=<run>, TEMP=<run>/Temp. Written in this run from the checked-out engine build; engine source unchanged by G3.
- Native host: HKCU `HKCU\Software\Mozilla\NativeMessagingHosts\com.bloodidm.nmh` -> `nmh\manifests\com.bloodidm.nmh.firefox.json` (repo manifest). Manifest host `blood-nmh.exe` resolved to `nmh\manifests\blood-nmh.exe` (sha256 `1312919baab2e59bfeb874fe001a8100b50c5176272c6f27a38f93919d2d5cda`). allowed_extensions = ["{bd2f9483-8522-42f4-a849-9ae97a8a22d8}"]. Registry swap needed: false.
- Firefox was started with the test-only env `MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1` so WebDriver BiDi may evaluate the extension popup page (Firefox system-access gate); no product code or pref was changed for this.

## Extension ID proof (permanent gecko ID)

| Check | Value |
|---|---|
| Built XPI | `tests\fixtures\fx-run\blood-idm-firefox.xpi` sha256 `2b281daeba0d1fd41603cff2e16de0c15f388fa96ad79e8a4c22187b9262ce92` (195115 B) |
| BiDi webExtension.install (temporary add-on) returned | `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` |
| runtime.id from the loaded extension page | `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` |
| browser.management.getSelf().id | `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` (`Blood IDM` v0.3.0, enabled=true, installType=development) |
| Manifest browser_specific_settings.gecko.id | `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` |
| Profile extensions.webextensions.uuids mapping | {bd2f9483-8522-42f4-a849-9ae97a8a22d8} -> `7cee723f-ed52-4d36-aba7-880f10d1b2a5` (moz-extension UUID is per-profile, not the add-on ID) |
| Profile extensions.json entry | null |
| Popup URL opened by test-only observer extension | `moz-extension://7cee723f-ed52-4d36-aba7-880f10d1b2a5/popup.html` |

Firefox exposes the permanent add-on ID as `runtime.id`; `management.getSelf().id` returns it too. The `moz-extension://<uuid>/` origin UUID is random per profile and is mapped in `prefs.js`.

## connectNative hello -> engine ready

- Product popup status text (sent by the background after `hello`): `Blood IDM is not running`
- Popup body excerpt: `Blood IDM Blood IDM is not running MEDIA ON THIS PAGE No media found on this page.`
- Raw hello response received on a fresh port opened from the real extension page:

`{"message":{"v":1,"id":1,"type":"response","ok":true,"result":{"protocol":1,"host":{"name":"blood-nmh","version":"1.0.0"},"engine":{"status":"unavailable","version":null}}}}`

- Engine `ping` at start: `{"jsonrpc":"2.0","id":1,"result":{"ok":true,"engine":"1.0.0"}}`; at end: `{"error":"TypeError: fetch failed"}`
- blood-nmh.exe processes observed while Firefox was connected: `[{"pid":28384,"ppid":23232,"cmd":"\"nmh\\manifests\\blood-nmh.exe\" \"nmh\\manifests\\com.bloodidm.nmh.firefox.json\" {bd2f9483-8522-42f4-a849-9ae97a8a22d8}"}]`

## Real browser download takeover

Trigger: the real extension popup page (loaded in a tab by a test-only helper extension) calls `browser.downloads.download({url, saveAs:false})`. Firefox raises `downloads.onCreated`; the product background `ext/src/background.js` listener pauses the browser download, sends `hello` + `download.add` over native messaging, then cancels the browser download. Browser events are collected in the extension page via `browser.downloads.onCreated/onChanged` listeners. Independent reference = Node https GET with identity encoding and the same UA.

| Row | Site | URL | Ref status/bytes | Engine job | Engine SHA-256 | Ref SHA-256 | Browser events (created/paused/interrupted/error) | Match | Result |
|---|---|---|---|---|---|---|---|---|---|
| 01-ovh-1mb | proof.ovh.net | https://proof.ovh.net/files/1Mb.dat | 200 / 1048576 | none | `(no matching file)` | `30e14955ebf1352266dc2ff8067e68104607e750abb9d3b36582b8af909fcb58` | created/no-pause/no-interrupt/- | NO | FAIL |
| 02-ovh-10mb | proof.ovh.net | https://proof.ovh.net/files/10Mb.dat | 200 / 10485760 | none | `(no matching file)` | `e5b844cc57f57094ea4585e235f36c78c1cd222262bb89d53c94dcb4d6b3e55d` | created/no-pause/no-interrupt/- | NO | FAIL |
| 03-github-jq-exe | github.com release asset (redirect) | https://github.com/jqlang/jq/releases/download/jq-1.7.1/jq-windows-amd64.exe | 200 / 985088 | none | `(no matching file)` | `7451fbbf37feffb9bf262bd97c54f0da558c63f0748e64152dd87b0a07b6d6ab` | created/no-pause/no-interrupt/- | NO | FAIL |
| 04-thinkbroadband-10mb-zip | download.thinkbroadband.com | https://download.thinkbroadband.com/10MB.zip | 200 / 10485760 | none | `(no matching file)` | `d076d819249a9827c8a035bb059498bf49f391a989a1f7e166bc70d028025135` | created/no-pause/no-interrupt/- | NO | FAIL |
| 05-unpkg-jquery | unpkg.com CDN | https://unpkg.com/jquery@3.7.1/dist/jquery.min.js | 200 / 87533 | none | `(no matching file)` | `fc9a93dd241f6b045cbff0481cf4e1901becd0e12fb45166a8f17f95823f0b1a` | created/no-pause/no-interrupt/- | NO | FAIL |

### Row 01-ovh-1mb
- Trigger API response: `{"id":1}`; download id `1`
- Engine job: `null`
- Engine file: `none`
- Browser download directory files after row: `["BrowserDL\\1Mb.dat"]` (takeover cancels the browser copy)
- Browser events (2): `[{"t":1798477493231,"kind":"created","id":1,"url":"https://proof.ovh.net/files/1Mb.dat","state":"in_progress","totalBytes":-1},{"t":1798477498175,"kind":"changed","id":1,"delta":{"state":"complete","exists":true}}]`
- Errors: `engine job never appeared | criteria: created=true interrupted=false cancel=null engine=none shaMatch=false`

### Row 02-ovh-10mb
- Trigger API response: `{"id":2}`; download id `2`
- Engine job: `null`
- Engine file: `none`
- Browser download directory files after row: `["BrowserDL\\10Mb.dat","BrowserDL\\1Mb.dat"]` (takeover cancels the browser copy)
- Browser events (2): `[{"t":1798477583325,"kind":"created","id":2,"url":"https://proof.ovh.net/files/10Mb.dat","state":"in_progress","totalBytes":-1},{"t":1798477595792,"kind":"changed","id":2,"delta":{"state":"complete","exists":true}}]`
- Errors: `engine job never appeared | criteria: created=true interrupted=false cancel=null engine=none shaMatch=false`

### Row 03-github-jq-exe
- Trigger API response: `{"id":3}`; download id `3`
- Engine job: `null`
- Engine file: `none`
- Browser download directory files after row: `["BrowserDL\\10Mb.dat","BrowserDL\\1Mb.dat","BrowserDL\\jq-windows-amd64.exe"]` (takeover cancels the browser copy)
- Browser events (2): `[{"t":1798477763370,"kind":"created","id":3,"url":"https://github.com/jqlang/jq/releases/download/jq-1.7.1/jq-windows-amd64.exe","state":"in_progress","totalBytes":-1},{"t":1798477764123,"kind":"changed","id":3,"delta":{"state":"complete","exists":true}}]`
- Errors: `engine job never appeared | criteria: created=true interrupted=false cancel=null engine=none shaMatch=false`

### Row 04-thinkbroadband-10mb-zip
- Trigger API response: `{"id":4}`; download id `4`
- Engine job: `null`
- Engine file: `none`
- Browser download directory files after row: `["BrowserDL\\10Mb.dat","BrowserDL\\10MB.zip","BrowserDL\\1Mb.dat","BrowserDL\\jq-windows-amd64.exe"]` (takeover cancels the browser copy)
- Browser events (2): `[{"t":1798477913469,"kind":"created","id":4,"url":"https://download.thinkbroadband.com/10MB.zip","state":"in_progress","totalBytes":-1},{"t":1798477922163,"kind":"changed","id":4,"delta":{"state":"complete","exists":true}}]`
- Errors: `engine job never appeared | criteria: created=true interrupted=false cancel=null engine=none shaMatch=false`

### Row 05-unpkg-jquery
- Trigger API response: `{"id":5}`; download id `5`
- Engine job: `null`
- Engine file: `none`
- Browser download directory files after row: `["BrowserDL\\10Mb.dat","BrowserDL\\10MB.zip","BrowserDL\\1Mb.dat","BrowserDL\\jq-windows-amd64.exe","BrowserDL\\jquery.min.js"]` (takeover cancels the browser copy)
- Browser events (2): `[{"t":1798478153504,"kind":"created","id":5,"url":"https://unpkg.com/jquery@3.7.1/dist/jquery.min.js","state":"in_progress","totalBytes":-1},{"t":1798478153632,"kind":"changed","id":5,"delta":{"state":"complete","exists":true}}]`
- Errors: `engine job never appeared | criteria: created=true interrupted=false cancel=null engine=none shaMatch=false`

## Gates

| Gate | Result |
|---|---|
| Extension ID proof ({bd2f9483-8522-42f4-a849-9ae97a8a22d8} via install return, runtime.id, management.getSelf, manifest) | PASS |
| connectNative hello ready + popup "Connected" + engine version | FAIL |
| Real takeover rows pass (>= 3) / SHA-256 + bytes match | 0/5 pass, 0 SHA-256 matches |
| Post-run re-hash of archived engine files | 0/0 (FAIL) |
| HKCU Firefox native messaging key unchanged after run | PASS (`nmh\manifests\com.bloodidm.nmh.firefox.json` -> `nmh\manifests\com.bloodidm.nmh.firefox.json`) |
| Cleanup (Firefox tree + engine stopped, no Blood nmh from this run left) | FAIL |
| **Overall** | **FAIL** |

## Notes / limitations
- Temporary add-on install is required on release Firefox (unsigned persistent add-on is rejected; verified negative in development). Temporary add-ons are removed when the browser exits.
- WebDriver BiDi could not navigate to `moz-extension://`/about: pages directly (create/navigate returned about:blank or unsupported operation), and release Firefox would not load an unsigned persistent add-on. Workaround used only by the test: a tiny temporary observer extension calls `browser.tabs.create(popupUrl)` so the real product popup page is a normal tab context that BiDi can script (with `MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1`). No product code/manifest was changed for automation.
- This run executes engine, Firefox and nmh under the same (elevated) session token. Observed engine api.json ACL: `tests\fixtures\fx-run\LocalAppData\BloodIDM\api.json OWNER RIGHTS:(F)
                                                                                NT AUTHORITY\INTERACTIVE:(R)

Successfully processed 1 files; Failed processing 0 files`. Elevated engine + de-elevated browser remains G2 scope; G3 did not modify engine ACL or use an icacls workaround.
- Media badge (FR-43) was not exercised in this run; optional for G3.
- Files kept for evidence under `tests/fixtures/fx-run/`: evidence.json, downloaded engine copies in files/ and Downloads/, profile, logs. The run directory is wiped at the next script start.

## Cleanup
- Firefox PID 23068 tree killed: true; engine PID 14368 stopped: false; leftover blood-nmh.exe killed: `[]`.
- Registry after run: `nmh\manifests\com.bloodidm.nmh.firefox.json`.
- Firefox stderr tail: `*** You are running in headless mode.
Dynamically enable window occlusion 0
WebDriver BiDi listening on ws://127.0.0.1:62585
[ERROR shell_windows::limited_access_features] Error generating feature token: NS_ERROR_FAILURE
[WARN  glean_core::core] failed to clear internal client info storage: An Rkv error occurred: key/value pair not found
[WARN  glean_core::core] failed to clear internal client info storage: An Rkv error occurred: key/value pair not found
`
- Engine stderr tail: ``

