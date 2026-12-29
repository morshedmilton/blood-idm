# T1c — overlay icon, YouTube format menu, any-site fetch (v0.4.0)

Branch: `v04-ext-overlay` (rebased onto main after ext-takeover 70a4370 and logo 9b50b8e).
Commits: `d3c1fbb` add overlay icon and YouTube format menu; final commit on top adds tests/SABR handling/docs.

## Commands and results (rebased tree)

- `node ext/scripts/build.mjs` — built chrome, built firefox
- `node ext/scripts/lint.mjs` — lint: clean
- `node --test ext/tests` — tests 100, pass 100, fail 0
- `node tests/overlay-e2e.mjs --browser=chrome` — pass:true (rebased tree, see tests/fixtures/overlay-evidence/chrome-evidence.json)
- `node tests/overlay-e2e.mjs --browser=edge --only=youtube,generic` — pass:true (tests/fixtures/overlay-evidence/edge-evidence.json)
- `node tests/overlay-e2e.mjs --browser=edge` — live YouTube + generic pass; fixture interception only failed on Edge
  (Edge did not fulfill the CDP Fetch interception in the time-box; deterministic fixture passes on Chrome).

## Chrome E2E (real Chrome 159.0.8154.113, headless, real extension ID caggjiglglibaojhnehgfphmopcmapab)

Live YouTube `https://www.youtube.com/watch?v=aqz-KE-bpKQ`:
- overlay host created automatically for the video; icon rect inside the video rect; real CDP mouse click opened the menu.
- panel title: "Big Buck Bunny 60fps 4K - Official Blender Foundation Short Film".
- panel labels: none (SABR-only response); note: "YouTube is delivering this video through its SABR streaming protocol;
  no direct download URL is exposed to the page. Direct video and audio downloads are unavailable for this video."
- no fake MP3 labels, no broken 4K/1440p buttons.

YouTube fixture (CDP-fulfilled `https://www.youtube.com/watch?v=t1c-fixture`, real public media URLs; tests the same
page-bridge -> background -> overlay path):
- labels: "360p MP4 (H.264) — video + audio · 770 KB"; "1080p60 MP4 (H.264) — video only (no audio) · 770 KB";
  "Audio only — WebM (Opus) · 144 kbps · 9.7 MB"; "Audio only — M4A (AAC) · 131 kbps · 9.8 MB".
- note: "2160p60 exist only as separate video streams. Merging audio is not available in this build, so those formats are not offered."
- real mouse click on the 360p item -> "Started in Blood IDM — job 1" -> engine job complete 788493/788493 bytes ->
  file `tests/fixtures/overlay-run/chrome/Downloads/BloodIDM/Video/T1c YouTube fixture [360p].mp4` (isolated run dir,
  removed after run) -> ffprobe streams video:h264, audio:aac, format mov/mp4 -> SHA-256 3bb938fb70049e3e45f533b37ccae995ae96516e04c2f35b0c1142e47b2a39c1 matches reference.

Generic site `https://www.w3schools.com/html/html5_video.asp`:
- overlay icon appeared automatically inside the mov_bbb video; real click opened menu "Video — mov_bbb.mp4", "Video — mov_bbb.ogg".
- real click on "Video — mov_bbb.mp4" -> job 2 complete 788493 bytes -> ffprobe video:h264 + audio:aac -> SHA-256 matches reference 3bb938fb....
- HLS/DASH manifest URLs are listed as "saved as-is"; SABR googlevideo URLs are filtered out (unit test).

## Edge E2E (real Edge, headless, same extension build)

- live YouTube: icon appeared inside video, real click opened menu, SABR-only honest note (same as Chrome).
- generic w3schools page: icon appeared, menu listed both videos, real click downloaded mov_bbb.mp4 via Blood IDM,
  job complete 788493 bytes, ffprobe video:h264+audio:aac, SHA-256 matches reference.

## YouTube alternate-client extraction attempts (lead-requested, exact evidence)

The extension ships no network fetch itself (ADR 0001; lint forbids fetch/XHR in extension code). Equivalent clean-room
requests from Node on this network on 2026-12-29:

1. Current live page player response (Chrome + Edge, fresh profiles; curl):
   `streamingData` keys = `expiresInSeconds, adaptiveFormats, serverAbrStreamingUrl`; 40 adaptive formats, 0 with `url`,
   0 with `signatureCipher`; `formats` = 0. Only SABR URL is exposed.
2. Deriving a direct GET from `serverAbrStreamingUrl` (plain, with `itag=140`/`mime=audio/mp4`, with Range and browser
   Origin/Referer headers): HTTP 403 `application/vnd.yt-ump` (or 403 text/plain with itag added). Not a downloadable file URL.
3. Alternate Innertube clients (`POST https://www.youtube.com/youtubei/v1/player`, full client contexts):
   - ANDROID 19.44.38 / 19.09.37: HTTP 400 FAILED_PRECONDITION "Precondition check failed." (0 formats)
   - IOS 19.45.4: HTTP 400 FAILED_PRECONDITION (0 formats)
   - TVHTML5_SIMPLY_EMBEDDED_PLAYER 2.0: HTTP 403 PERMISSION_DENIED "The caller does not have permission"
   - WEB_EMBEDDED_PLAYER: HTTP 200 playability ERROR "This video is unavailable" (0 formats)
   - ANDROID_VR 1.60.19 / TVHTML5 7.x: HTTP 200 LOGIN_REQUIRED "Sign in to confirm you're not a bot" (0 formats)
4. Reference external `yt-dlp -F` (not shipped; research only): web client skipped as missing URL because "YouTube is
   forcing SABR streaming for this client"; tv_samsung and visionos player responses LOGIN_REQUIRED; final error
   "Sign in to confirm you're not a bot."
5. Embed/mobile HTML probes (`/embed/`, youtube-nocookie embed, m.youtube.com): no `ytInitialPlayerResponse` embedded (no data).

Result: no direct YouTube stream URL can be obtained for this network without SABR protocol support and/or a signed-in
bot-check bypass, which is out of scope. Per the task's honest-fallback rule, the overlay ships the real icon + menu and
shows the SABR notice instead of broken buttons. The full menu/download pipeline is verified with the fixture above.
A one-off anonymous HTML fetch at ~03:58 UTC on 2026-12-29 did return direct URLs; YouTube switched the same video to SABR
within the hour, so this is a server-side protocol change, not a code regression.

## Limitations recorded

- docs/KNOWN-LIMITATIONS.md updated: YouTube SABR/direct-URL limitation and 4K merge limitation (no engine muxer; >1080p
  video-only omitted; audio labels honest).
- Firefox runtime overlay pass not completed in this time-box (same source/manifest; existing portable harness).
- Edge deterministic CDP fixture interception failed (fetch fulfillment), live YouTube + generic download flew and passed.

## Files

- `ext/src/content/page-bridge.js`, `ext/src/content/overlay.js`, `ext/src/core/youtube-format.js`
- `ext/src/background.js`, `ext/src/core/protocol.js`, `ext/src/core/media-kind.js`, `ext/src/manifest.json`
- `ext/scripts/build.mjs`, `ext/scripts/lint.mjs`, `ext/dist/**` (built)
- `ext/tests/overlay.test.mjs`, `ext/tests/background-overlay.test.mjs`, `ext/tests/build-lint.test.mjs`
- `tests/overlay-e2e.mjs`, `tests/fixtures/overlay-evidence/*`
- `docs/ext-overlay.md`, `docs/KNOWN-LIMITATIONS.md`, `logs/t1c-overlay.md`
