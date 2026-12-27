# PK-2 browser takeover matrix - 20 real sites

Status: complete - updated 2026-12-27T19:39:43.098Z

Command: `node tests/browser_matrix.mjs --skip-ref`

## Environment and isolation

- Browser: Chrome/159.0.8154.113 (headless=new, real Chrome from `C:\Program Files\Google\Chrome\Application\chrome.exe`), isolated `--user-data-dir` under `tests/fixtures/pk-matrix/run/chrome-profile` (removed after the run unless `--keep-profile`).
- Extension: unpacked `ext/dist/chrome`, loaded with CDP `Extensions.loadUnpacked` (required on Chrome 137+: `--load-extension` is ignored by branded Chrome). Manifest key derived ID `caggjiglglibaojhnehgfphmopcmapab`; CDP returned `caggjiglglibaojhnehgfphmopcmapab`.
- Native host: `E:\! Don't Sleep\Blood IDM\nmh\manifests\blood-nmh.exe` (sha256 `aaa29db5b00a9c652b5b41930c7c7231101924546589be15ab887fa223b8d906`, 616448 bytes) - the copy the HKCU manifest resolves to.
- Engine: `E:\! Don't Sleep\Blood IDM\build\BloodIDM.exe` (sha256 `a071b4ec6fee53bc64a7881115348ccaf7f806349047a769996ea837ab546ff8`, 2620416 bytes), started with LOCALAPPDATA=<run>/LocalAppData and USERPROFILE=<run>, so engine data and downloads (<run>/Downloads/BloodIDM/...) are isolated.
- HKCU registry: during the run `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh` points to a harness manifest (<run>/bin/pk-nmh-manifest.json) whose host is a tiny C# proxy (<run>/bin/pk-nmh-proxy.exe). The proxy relays stdin/stdout byte-for-byte to the real nmh with only LOCALAPPDATA overridden to <run>/LocalAppData. Original value `C:\Program Files\Blood IDM\nmh\manifests\com.bloodidm.nmh.chrome.json` is restored in the finally block.
- Why the proxy: (a) Chrome launched from this elevated session relaunches itself de-elevated and resets its environment - an envdump native host confirmed the Chrome-spawned host received the real LOCALAPPDATA=C:\Users\morsh\AppData\Local, not the launch override; (b) the engine running elevated writes api.json owned by BUILTIN\Administrators with a single OWNER RIGHTS:(F) ACE, which the de-elevated Chrome host cannot read (UnauthorizedAccessException in envdump). The harness grants the logged-in user read on the isolated api.json (icacls) and uses the proxy for env isolation. Both are test-environment artefacts of running elevated; see Findings.

## Gate summary

| Gate | Target | Result |
|---|---|---|
| Takeover pass (browser DL paused/handed off/cancelled -> engine complete -> SHA-256 match) | >= 16/20 | 20/20 |
| Files with engine SHA-256 == independent Node fetch SHA-256 | >= 5 | 20 |
| Media badge on media sites | >= 4/5 | 5/5 |
| E_DUPLICATE on duplicate add | pass | PASS |
| Extension / native host crashes | 0 | engineAlive=true, swResponsive=true, appErrorEvents=0 |
| Post-run re-hash of archived files | all match | 20/20 |
| Registry restored to pre-run value | yes | yes (C:\Program Files\Blood IDM\nmh\manifests\com.bloodidm.nmh.chrome.json) |

## Matrix rows

| Row | Trait | URL | Browser download (onChanged) | Engine job | Engine file SHA-256 | Reference SHA-256 | Match | Result |
|---|---|---|---|---|---|---|---|---|
| 01-direct-1mb | direct file link | `https://proof.ovh.net/files/1Mb.dat` | created; paused; interrupted (USER_CANCELED) | 1 complete (1048576 B) | `30e14955ebf1352266dc2ff8067e68104607e750abb9d3b36582b8af909fcb58` | `30e14955ebf1352266dc2ff8067e68104607e750abb9d3b36582b8af909fcb58` | yes | PASS |
| 02-direct-10mb-zip | direct file link (ZIP) | `https://download.thinkbroadband.com/10MB.zip` | created; paused; interrupted (USER_CANCELED) | 2 complete (10485760 B) | `d076d819249a9827c8a035bb059498bf49f391a989a1f7e166bc70d028025135` | `d076d819249a9827c8a035bb059498bf49f391a989a1f7e166bc70d028025135` | yes | PASS |
| 03-cdn-jsdelivr-json | CDN | `https://cdn.jsdelivr.net/npm/jquery@3.7.1/package.json` | created; paused; interrupted (USER_CANCELED) | 3 complete (3782 B) | `e0a7941d62e473baba3d7e470bbf232d56736a189369674d6353e001a562f33c` | `e0a7941d62e473baba3d7e470bbf232d56736a189369674d6353e001a562f33c` | yes | PASS |
| 04-cdnjs-chunked | CDN + chunked + no Content-Length | `https://cdnjs.cloudflare.com/ajax/libs/jquery/3.7.1/jquery.min.js` | created; paused; interrupted (USER_CANCELED) | 4 complete (87533 B) | `fc9a93dd241f6b045cbff0481cf4e1901becd0e12fb45166a8f17f95823f0b1a` | `fc9a93dd241f6b045cbff0481cf4e1901becd0e12fb45166a8f17f95823f0b1a` | yes | PASS |
| 05-unpkg-chunked | CDN + chunked + no Content-Length | `https://unpkg.com/jquery@3.7.1/dist/jquery.min.js` | created; paused; interrupted (USER_CANCELED) | 5 complete (87533 B) | `fc9a93dd241f6b045cbff0481cf4e1901becd0e12fb45166a8f17f95823f0b1a` | `fc9a93dd241f6b045cbff0481cf4e1901becd0e12fb45166a8f17f95823f0b1a` | yes | PASS |
| 06-github-jq-redirect | redirect chain + Content-Disposition filename | `https://github.com/jqlang/jq/releases/download/jq-1.7.1/jq-windows-amd64.exe` | created; paused; interrupted (USER_CANCELED) | 6 complete (985088 B) | `7451fbbf37feffb9bf262bd97c54f0da558c63f0748e64152dd87b0a07b6d6ab` | `7451fbbf37feffb9bf262bd97c54f0da558c63f0748e64152dd87b0a07b6d6ab` | yes | PASS |
| 07-github-cli-redirect | redirect chain + Content-Disposition filename | `https://github.com/cli/cli/releases/download/v2.63.2/gh_2.63.2_windows_amd64.zip` | created; paused; interrupted (USER_CANCELED) | 7 complete (13149392 B) | `da7eaeb29cd9251cc477402681efc72ac2283ced94e63a69c1e3bc9aca99eb9b` | `da7eaeb29cd9251cc477402681efc72ac2283ced94e63a69c1e3bc9aca99eb9b` | yes | PASS |
| 08-bingo-disposition | Content-Disposition filename | `https://httpbingo.org/response-headers?Content-Disposition=attachment%3B%20filename%3D%22bingo.txt%22&Content-Type=text%2Fplain` | created; paused; interrupted (USER_CANCELED) | 8 complete (118 B) | `f811856c225976d0bc96cbce924afe854958dc4fb50ed7c653b752838926a504` | `f811856c225976d0bc96cbce924afe854958dc4fb50ed7c653b752838926a504` | yes | PASS |
| 09-bingo-cookie | cookie-auth echo | `https://httpbingo.org/cookies` | created; paused; interrupted (USER_CANCELED) | 9 complete (48 B) | `c561e0947b82bd76002751b3b5f09fce35bc07298de75120ad48488bbdb26ea0` | `c561e0947b82bd76002751b3b5f09fce35bc07298de75120ad48488bbdb26ea0` | yes | PASS |
| 10-cloudflare-speed | CDN speed-test file (10 MB) | `https://speed.cloudflare.com/__down?bytes=10000000` | created; paused; interrupted (USER_CANCELED) | 10 complete (10000000 B) | `dd2881660e1039abe3380e6563cea3cd323487fa8e7c99b49d75a8f298617b51` | `dd2881660e1039abe3380e6563cea3cd323487fa8e7c99b49d75a8f298617b51` | yes | PASS |
| 11-alpine-iso | one big ISO (281 MB) | `https://dl-cdn.alpinelinux.org/alpine/v3.22/releases/x86_64/alpine-standard-3.22.0-x86_64.iso` | created; paused; interrupted (USER_CANCELED) | 11 complete (281018368 B) | `08283b76f95c0828f51c03ade5690eb4a4bda8e1c86f57567ae8cedaf4f04aae` | `08283b76f95c0828f51c03ade5690eb4a4bda8e1c86f57567ae8cedaf4f04aae` | yes | PASS |
| 12-example-tiny | one tiny file (577 B, chunked) | `https://www.example.com/` | created; paused; interrupted (USER_CANCELED) | 12 complete (577 B) | `25ddf2c883e0d1958ea971d279a7e4f0fd446724ee3db7db19dadabd4a62e484` | `25ddf2c883e0d1958ea971d279a7e4f0fd446724ee3db7db19dadabd4a62e484` | yes | PASS |
| 13-hls-mux | .m3u8 (HLS manifest) | `https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8` | created; paused; interrupted (USER_CANCELED) | 13 complete (752 B) | `f6cd6ff83097063b6ba86ab6dcb739fe55eff1c8402569448b2994f8e7a455f2` | `f6cd6ff83097063b6ba86ab6dcb739fe55eff1c8402569448b2994f8e7a455f2` | yes | PASS |
| 14-dash-akamai | .mpd (DASH manifest) | `https://dash.akamaized.net/akamai/bbb_30fps/bbb_30fps.mpd` | created; paused; interrupted (USER_CANCELED) | 14 complete (3060 B) | `aec9278b5494bc2a91a3659aa680e33f0c42111d179845baa92eadb562cf1e86` | `aec9278b5494bc2a91a3659aa680e33f0c42111d179845baa92eadb562cf1e86` | yes | PASS |
| 15-media-w3-video | media page + video download | `https://www.w3schools.com/html/mov_bbb.mp4` | created; paused; interrupted (USER_CANCELED) | 15 complete (788493 B) | `3bb938fb70049e3e45f533b37ccae995ae96516e04c2f35b0c1142e47b2a39c1` | `3bb938fb70049e3e45f533b37ccae995ae96516e04c2f35b0c1142e47b2a39c1` | yes | PASS |
| 16-media-w3-audio | media page + audio download | `https://www.w3schools.com/html/horse.mp3` | created; paused; interrupted (USER_CANCELED) | 16 complete (28915 B) | `228648cf11aedfacb3b3d22166aeab616a45afbef1c1ad702140563e74e39a62` | `228648cf11aedfacb3b3d22166aeab616a45afbef1c1ad702140563e74e39a62` | yes | PASS |
| 17-media-hlsjs-demo | media page (HLS) + chunked HTML download | `https://hlsjs.video-dev.org/demo/` | created; paused; interrupted (USER_CANCELED) | 17 complete (20963 B) | `9283e087b76222293c6be18e7d1b5422fb79796ed110a4da93a7714c0b75d0f3` | `9283e087b76222293c6be18e7d1b5422fb79796ed110a4da93a7714c0b75d0f3` | yes | PASS |
| 18-media-mdn-video | media page + video download | `https://mdn.github.io/shared-assets/videos/flower.mp4` | created; paused; interrupted (USER_CANCELED) | 18 complete (1128375 B) | `0cd83d944a6ca7822b4a8306cecc60a36e859b041f6702c6a1ad9ead78924451` | `0cd83d944a6ca7822b4a8306cecc60a36e859b041f6702c6a1ad9ead78924451` | yes | PASS |
| 19-media-soundhelix | media page + audio download | `https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3` | created; paused; interrupted (USER_CANCELED) | 19 complete (8945229 B) | `cadd2666c5571e12fafdb21697b26aef6f196a5a9c28e708129870167679991d` | `cadd2666c5571e12fafdb21697b26aef6f196a5a9c28e708129870167679991d` | yes | PASS |
| 20-dash-envivio | .mpd (DASH manifest) | `https://dash.akamaized.net/envivio/EnvivioDash3/manifest.mpd` | created; paused; interrupted (USER_CANCELED) | 20 complete (2726 B) | `202d93d712f1f79edb1a215ae33c5839883414326c083dc7a233d49fe041d376` | `202d93d712f1f79edb1a215ae33c5839883414326c083dc7a233d49fe041d376` | yes | PASS |

## Media badge rows

| Row | Page | Badge text | ms | Tab title |
|---|---|---|---|---|
| 15-media-w3-video | `https://www.w3schools.com/html/html5_video.asp` | 1 | 533 | HTML Video |
| 16-media-w3-audio | `https://www.w3schools.com/html/html5_audio.asp` | 1 | 528 | HTML Audio |
| 17-media-hlsjs-demo | `https://hlsjs.video-dev.org/demo/` | 3 | 2086 | hls.js demo |
| 18-media-mdn-video | `https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/video` | 1 | 1535 | <video> HTML video embed element - HTML - MDN |
| 19-media-soundhelix | `https://www.soundhelix.com/audio-examples` | 17 | 3065 | Audio Examples - SoundHelix |

## E_DUPLICATE (duplicate add)

- Triggered while row `11-alpine-iso` job `11` was `connecting`: second chrome.downloads.download of the same URL (browser download id 26).
- Engine job count before/after: 11 / 11 (unchanged = no second job).
- Extension chrome.storage.session.lastDuplicate: `{"at":1798400288697,"jobId":"11","url":"https://dl-cdn.alpinelinux.org/alpine/v3.22/releases/x86_64/alpine-standard-3.22.0-x86_64.iso"}`.
- Second browser download events: `[{"t":1798400288691,"kind":"created","id":26,"url":"https://dl-cdn.alpinelinux.org/alpine/v3.22/releases/x86_64/alpine-standard-3.22.0-x86_64.iso","filename":"","state":"in_progress","totalBytes":281018368},{"t":1798400288691,"kind":"changed","id":26,"delta":{"canResume":true,"paused":true}},{"t":1798400288697,"kind":"changed","id":26,"delta":{"canResume":false,"error":"USER_CANCELED","filename":"E:\\! Don't Sleep\\Blood IDM\\tests\\fixtures\\pk-matrix\\run\\BrowserDL\\alpine-standard-3.22.0-x86_64.iso","state":"interrupted"}}]` -> interrupted=true, error=USER_CANCELED.
- Result: PASS

## Findings / notes

- Chrome 137+ branded build ignores --load-extension; the real extension was loaded via CDP Extensions.loadUnpacked on the browser websocket with --enable-unsafe-extension-debugging (PK-1 confirmed the same).
- Chrome launched from an elevated process de-elevates itself; the native host receives the real user environment and a medium-integrity token. Env override on Chrome did not reach the host; a proxy manifest was used only to force the isolated LOCALAPPDATA on the host process (byte-for-byte stdio relay).
- Engine write_owner_only writes api.json with a single OWNER RIGHTS:(F) ACE. When the engine runs elevated (owner = BUILTIN\Administrators), a normally-launched (de-elevated) browser native host cannot read the descriptor: hello works but engine.status=unavailable. The harness grants the current user read on the isolated descriptor; this is worth a product fix (explicit user SID ACE or inherit owner) when engine and browser run at different integrity levels.
- Engine naming: HTML/extensionless downloads are saved as the same basename (e.g. Other/download); a later HTML row overwrote the earlier file on disk. The harness archived each row completed file immediately under tests/fixtures/pk-matrix/files/<row>__<name>, recorded its SHA-256 at completion, and post-run re-hashes those archived copies only.
- Full raw evidence (headers, redirect chains, onChanged deltas, timelines, reference fetches): tests/fixtures/pk-matrix/evidence.json.
- Isolated downloads kept under tests/fixtures/pk-matrix/run/Downloads/BloodIDM/... for re-hashing. HKCU registry value restored to C:\Program Files\Blood IDM\nmh\manifests\com.bloodidm.nmh.chrome.json.
