# PK-1 — Real browser extension IDs + native messaging config

Date: 2026-12-28. Owner: pkbrowser (task tree-5bb902660fa67f5f / pk). No git commit made (root owns git).
Environment: Windows, Node v24.22.3, pnpm NOT installed (ran the npm scripts directly with node),
Google Chrome 159.0.8154.113 (C:\Program Files\Google\Chrome\Application\chrome.exe),
Firefox NOT installed, Blood compiler v0.0.24/0.0.25 on PATH, Inno Setup (iscc) NOT on PATH.

## Result

| Item | Value |
|---|---|
| Real Chrome extension ID (unpacked, from real Chrome 159) | `caggjiglglibaojhnehgfphmopcmapab` |
| Chrome manifest `key` (public SPKI DER, base64, 392 chars) | `CHROME_EXTENSION_KEY` in `ext/scripts/build.mjs` |
| SHA-256 of decoded key DER | `2066986b6b810e97d4765f7cef2c0f01021eb9b5910880574734e414926020f9` |
| ID derivation | first 32 hex digits of SHA-256(DER), 0-f mapped to a-p = `caggjiglglibaojhnehgfphmopcmapab` |
| Firefox permanent add-on ID | `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` (generated UUID; `FIREFOX_ADDON_ID` in `ext/scripts/build.mjs`) |
| Firefox runtime check | NOT RUN — Firefox is not installed on this machine; ID is verified deterministically from built `ext/dist/firefox/manifest.json` and tests only |

Why a manifest `key` for Chrome: an unpacked Chrome extension without a key gets an ID derived from its
absolute folder path, so the ID changes per checkout/machine. The public key in the manifest pins the ID
everywhere (same scheme Chrome uses for store/packed extensions). Only the public key is committed; no private
key is needed for unpacked loading. Before the key, real Chrome 159 (CDP `Extensions.loadUnpacked` on
`E:\! Don't Sleep\Blood IDM\ext\dist\chrome`) returned the path-derived ID `hbjhfpaimlnggmhloffgmcegogodbgnh`;
after adding the key the same command returns `caggjiglglibaojhnehgfphmopcmapab`.

## How the real Chrome ID was read (evidence)

Headless real Chrome, isolated profile, remote debugging + CDP:

```
chrome.exe --headless=new --remote-debugging-port=9227 --user-data-dir=C:\pk-ext-id-test5 \
  --no-first-run --no-default-browser-check --disable-gpu --no-sandbox \
  --enable-unsafe-extension-debugging --load-extension=<repo>\ext\dist\chrome about:blank
```

Chrome 137+ ignores `--load-extension` for branded Chrome, so the unpacked extension was loaded through the
CDP `Extensions.loadUnpacked` command (browser websocket) with `--enable-unsafe-extension-debugging`:

```
Extensions.loadUnpacked {path:"E:\\! Don't Sleep\\Blood IDM\\ext\\dist\\chrome"}
  -> {"id":1,"result":{"id":"caggjiglglibaojhnehgfphmopcmapab"}}
Target list:
  service_worker  chrome-extension://caggjiglglibaojhnehgfphmopcmapab/background.js
Runtime.evaluate in that service worker:
  {"id":"caggjiglglibaojhnehgfphmopcmapab","name":"Blood IDM","hasKey":true,"version":"1.0.0"}
```

Raw capture: `logs/pk-chrome-load.json`, `logs/pk-native-handshake.json`.

## Native messaging end-to-end (real Chrome + rebuilt host)

1. Rebuilt `blood-nmh.exe` from the updated `nmh/caller.blood`:

   ```
   blood build bloodidm.nmh.main -o build\blood-nmh.exe
   -> ok: built bloodidm.nmh.main -> build\blood-nmh.exe   (616448 bytes, sha256 aaa29db5b00a9c65...)
   ```

   The binary contains `caggjiglglibaojhnehgfphmopcmapab` and no longer contains `bloodidmbloodidmbloodidmbloodidm`.
   Built with `BLOOD_CC=C:\Program Files\LLVM\bin\clang.exe`, `BLOOD_TEST_COHORT=0`, `BLOOD_NO_VERDICT_CACHE=1`
   and `LIB=D:\Softwares\Visual Studio\SDK\ScopeCppSDK\vc15\VC\lib;C:\Program Files (x86)\Windows Kits\10\Lib\10.0.26100.0\ucrt\x64;C:\Program Files (x86)\Windows Kits\10\Lib\10.0.26100.0\um\x64`. The repo's
   `scripts\native.cmd` points at `C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools` which does not
   exist on this machine, so the same compiler flags were supplied directly via env (wrapper not edited).

2. Copied the rebuilt host next to the checked-in manifests (the manifests use relative `"path": "blood-nmh.exe"`):
   `build\blood-nmh.exe` -> `nmh\manifests\blood-nmh.exe` (same sha256 `aaa29db5b00a9c65...`).

3. HKCU registry values (written with `reg add`, queried back):

   ```
   HKCU\Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh
     (Default) REG_SZ E:\! Don't Sleep\Blood IDM\nmh\manifests\com.bloodidm.nmh.chrome.json
   HKCU\Software\Mozilla\NativeMessagingHosts\com.bloodidm.nmh
     (Default) REG_SZ E:\! Don't Sleep\Blood IDM\nmh\manifests\com.bloodidm.nmh.firefox.json
   ```

   (These keys did not exist before; no installation existed under `%LOCALAPPDATA%\Programs\BloodIDM`.)

4. From the loaded extension's service worker in real Chrome:

   ```
   chrome.runtime.connectNative('com.bloodidm.nmh')
   postMessage({v:1,id:'h1',type:'request',method:'hello',params:{client:{name:'blood-ext-chrome',version:'1.0.0'}}})
   <- {"v":1,"id":"h1","type":"response","ok":true,"result":{"protocol":1,"host":{"name":"blood-nmh","version":"1.0.0"},"engine":{"status":"unavailable","version":null}}}
   ```

   Host accepted the real Chrome caller (new allowlisted ID) and answered `hello`; `engine.unavailable` is expected
   because no engine was running for this PK-1 handshake check.

## Checks run

| Command | Result |
|---|---|
| `node ext\scripts\build.mjs` | exit 0, built dist/chrome + dist/firefox |
| `node --test ext\tests` | exit 0 — tests 62, pass 62, fail 0 (`logs/pk-ext-test.raw.txt`) |
| `node ext\scripts\lint.mjs` | exit 0 — `lint: clean` |
| `cmd /c scripts\native.cmd test nmh` (with LIB env above) | exit 0 — `listed=0 picked=33 executed=33 passed=33 failed=0 skipped=0 refused=0` (`logs/pk-nmh-test.raw.txt`) |
| `blood check nmh/caller.blood` | `ok: check` |
| Without LIB env, `scripts\native.cmd test nmh` | exit 2 — `lld-link: ... could not open 'msvcrt.lib' / 'vcruntime.lib' / 'legacy_stdio_definitions.lib'` (missing VS Build Tools paths on this machine; environmental) |

`npm/pnpm` are not installed, so the `package.json` scripts `test`/`lint`/`build` were invoked as the identical
node commands above.

## Files changed (before -> after)

| File | Change |
|---|---|
| `ext/scripts/build.mjs` | + `CHROME_EXTENSION_KEY`, `CHROME_EXTENSION_ID`, `chromeExtensionId()`; Chrome manifest gets `key`; `FIREFOX_ADDON_ID` = `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}`; validation checks the key derives `CHROME_EXTENSION_ID` and gecko id equals `FIREFOX_ADDON_ID` |
| `ext/tests/build-lint.test.mjs` | asserts Chrome key -> ID derivation, Firefox id, and nmh manifests match (`allowed_origins`, `allowed_extensions`) |
| `ext/dist/chrome/manifest.json`, `ext/dist/firefox/manifest.json` | rebuilt by `node ext\scripts\build.mjs` (Chrome now carries `"key"`; Firefox carries gecko id) |
| `nmh/manifests/com.bloodidm.nmh.chrome.json` | `allowed_origins`: `chrome-extension://bloodidmbloodidmbloodidmbloodidm/` -> `chrome-extension://caggjiglglibaojhnehgfphmopcmapab/` |
| `nmh/manifests/com.bloodidm.nmh.firefox.json` | `allowed_extensions`: `blood-idm@bloodidm.example` -> `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` |
| `nmh/caller.blood` | `CHROME_EXTENSION_ID` and `FIREFOX_ADDON_ID` constants + generated manifest strings updated; comment updated |
| `nmh/nmh_tests.blood` | allowlist / manifest test literals updated to the real IDs (incl. wrong-ID negative vector ending `...mapaa`) |
| `installer/bloodidm.iss` | `WriteHostManifests` generated JSON now uses the real Chrome ID and Firefox add-on ID |
| `README.md` | Firefox `allowed_extensions` example updated |
| `docs/specs/nmh-protocol.md` | Firefox add-on ID rows/examples updated |
| `docs/store-listing/firefox.md`, `docs/store-listing/README.md`, `docs/store-listing/owner-actions.md` | placeholder wording replaced with real IDs; PK-1 owner checklist item marked done |

`nmh/manifests/blood-nmh.exe` and `build/blood-nmh.exe` are gitignored build outputs (rebuilt binary).
`logs/install-smoke.md` is a historical record of the 0.1.0 installer run and still shows the old placeholder ID; it
was not rewritten (history). The old installer exe in `dist\BloodIDM-Setup-0.1.0.exe` was NOT rebuilt here
(Inno Setup `iscc` not on PATH); `installer/bloodidm.iss` source is updated and must be recompiled by the
release/installer step.

## Gaps / handoff

- Firefox runtime not verified (Firefox not installed); deterministic build/test check only.
- Installer exe not recompiled in this task (`iscc` not on PATH); installer .iss source updated.
- Edge native messaging registry/manifest support not added (not in PK-1 scope; unchanged).
- Registry HKCU keys point at this checkout's `nmh\manifests\` and the binary copied there; re-run the copy/build
  step if `blood-nmh.exe` is rebuilt after further nmh source changes.
- Build environment note for pkmatrix: native link needs the `LIB` env var above because the VS BuildTools path in
  `scripts\native.cmd` is absent here.
