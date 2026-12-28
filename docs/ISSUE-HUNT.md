# Blood IDM — beast-mode issue hunt (audit-v04)

Format per RULE-FOREVER-004: id, symptom, root cause, fix, test proof. Items found and fixed by
their owning teams are recorded with the proof that exists at audit time; items with no owner yet
go to docs/ROADMAP.md. Audit evidence log: logs/audit-v04.md.

## IH-001 (P0, owner-reported) — no automatic takeover on click

- Symptom: clicking a file link did not download with Blood IDM; right-click item grayed out.
- Root cause (v0.3.0): extension had no click net, no onDeterminingFilename interception, no
  engine auto-start, no toggle/exclusion settings, no queue. Proof: logs/t6-p0-repro.json
  scenario s1 — engine not running, click → browser downloaded jq-windows-amd64.exe (985,088 B,
  sha 7451fbbf...) with no Blood job; popup showed 'Blood IDM is not running', zero controls.
- Fix (owner: ext-takeover, in progress): content-script click net (ext/src/content/content.js),
  top-level chrome.downloads.onDeterminingFilename with suggest() then cancel (ext/src/core/takeover.js),
  settings toggle default ON + site exclusion (ext/src/core/settings.js), bounded pending queue
  (ext/src/core/queue.js), Referer/Cookie capture (ext/src/core/capture.js), redirect map
  (ext/src/core/redirect.js), NMH engine.start (nmh/engine_start.blood).
- Test proof (audit-verified 2026-12-29 05:20 +06): `node --test ext/tests` = 92/92 pass,
  `node ext/scripts/lint.mjs` clean. Includes background-v04.test.mjs (8 tests: top-level listeners,
  always-enabled menus, click-net handoff, toggle OFF, exclusion, ready cancel+add+flush, menu
  click queued when engine down). Real-browser E2E evidence: ext/scripts/t1a-browser-test.mjs
  (in progress by ext-takeover).

## IH-002 (P0, owner-reported) — context menu item grayed out

- Symptom: 'Download with Blood IDM' visible but disabled; click does nothing.
- Root cause (v0.3.0): background.js syncMenus() set enabled = (engine status === 'ready'), so the
  item was disabled whenever the NMH hello had not completed (cold browser, no popup opened).
  Also the page context was missing from contexts.
- Fix (owner: ext-takeover): menus created always enabled:true with contexts link/image/video/audio/
  selection/page; engine-down click queues the download instead of a dead end.
- Test proof: ext/tests/background-v04.test.mjs 'T1b menus are created always enabled with every
  context, never disabled later' PASS (audit run 92/92). Real-menu E2E: tester-v04 desktop menu
  shots (logs/tester-shots/menu-a*.png) — note the tester harness could not capture Chrome's native
  context menu via CDP (see IH-006).

## IH-003 (P1) — engine.download.add 'folder' parameter returns opaque E_INTERNAL

- Symptom: JSON-RPC download.add with a valid 'folder' string returns
  {"code":-32000,"message":"internal error","data":{"code":"E_INTERNAL"}}.
- Root cause: parse_download_request rejects/does not handle the folder field; the error is
  surfaced as generic internal error instead of E_INVALID_PARAM. Reproduced 2026-12-29 ~04:35
  (+06) against build\BloodIDM.exe (sha b864910d...) live loopback API: 15 request variants;
  only 'folder' triggered E_INTERNAL; missing/empty/invalid url and cookies give clean
  E_INVALID_PARAM. The extension never sends 'folder' (categories own the folder), so this is
  not a T1a blocker, but any third-party caller gets a misleading error.
- Fix (owner: engine team, not started): accept 'folder' as an explicit destination override OR
  return E_INVALID_PARAM with field 'folder'. One-line param handling.
- Test proof: logs/audit-v04.md §probe table (28 request/response pairs).

## IH-004 (P2) — checked-in NMH manifest uses a relative host path

- Symptom: nmh/manifests/com.bloodidm.nmh.chrome.json has "path": "blood-nmh.exe" (relative).
  Chrome NMH requires an absolute path; loading the repo manifest directly fails to launch the
  host. On this laptop the HKCU keys pointed at a dead D:\Softwares clone until ext-takeover
  repointed them to the E: repo manifests (heartbeat 05:25).
- Root cause: the installer rewrites absolute paths at install time (installer/bloodidm-v03.iss
  WriteHostManifests), so the shipped product is fine; the repo copy and any manual registration
  are broken. Also nmh/manifests/registry.json omits the Edge key even though the installer
  registers HKCU\Software\Microsoft\Edge\NativeMessagingHosts\com.bloodidm.nmh.
- Fix (owner: nmh/size team): make registry.json document the Edge key; document that repo-side
  manifests need path rewriting (or generate absolute-path dev manifests).
- Test proof: logs/audit-v04.md §registry; installer/bloodidm-v03.iss lines 59-61, 77.

## IH-005 (P2) — repo hygiene: literal %SystemDrive% tree and test scratch untracked

- Symptom: untracked E:\! Don't Sleep\Blood IDM\%SystemDrive%\ProgramData\Microsoft\Windows\Caches
  (a script expanded an unexpanded %SystemDrive% into a literal path), .wg-tmp-test/,
  .wg-tmp-test2/, .workflow/, ext/fixtures/, tests/fixtures/tester-v04/run (full Chrome profile
  with LevelDB/GPUCache), scripts/tester-*.mjs, nmh/_spawn_probe.blood.
- Root cause: test harnesses write scratch inside the repo; .gitignore lacks patterns.
- Fix: owner/lead decision — delete scratch (audit will not delete without approval) and add
  .gitignore entries (tests/fixtures/tester-v04/run/, .wg-tmp-test*/, %SystemDrive%/).
- Test proof: git status --short (logs/audit-v04.md §hygiene).

## IH-006 (P2, test harness) — tester cannot capture Chrome native context menu

- Symptom: logs/t6-menu-repro.json a1/a2 show menu: null and OCR of the Chrome UI instead of the
  context menu; a4 shows Chrome's own link menu (Open link in new tab / Copy link address) with
  no Blood IDM item captured.
- Root cause: Chrome native context menus are not in the DOM/CDP tree; the harness relied on
  screen OCR of a de-elevated task and window focus races ('could not foreground Chrome').
- Fix (owner: tester-v04): drive menu state via the extension side instead — assert
  contextMenus.create/update calls through a stubbed chrome.contextMenus in the service worker
  (already covered by unit tests), and capture menu visuals with a headed browser + UIA OCR in a
  dedicated quiet slot (app-team desktop access).
- Test proof: logs/t6-menu-repro.json; ext/tests/background-v04.test.mjs (menu wiring PASS).

## IH-007 (P3) — v0.3.0 installer size 350 MB vs 11.98 MB cap

- Symptom: shipped installer 350,238,672 B (.NET 10 self-contained + WebView2 Fixed Version).
- Root cause: v0.3 bundling decision; owner reversed it for v0.4.
- Fix (owner: size-team, in progress): slim native-ish shell + system Evergreen WebView2,
  hard cap < 11.98 MB (12,565,904 B). Heartbeat 04:46: approach set (net10 desktop-app
  single-file+trimmed+compressed).
- Test proof: pending size-team logs; cap recorded in logs/v04-baseline-facts.json.

## IH-008 (P3) — README/installer stale facts

- Symptom: (found by verify-team T0, recorded here for traceability) README build-script line and
  Edge-registration claim were stale; fixed by readme-team (docs/comparison-v04.md + README now
  say Chrome/Edge/Firefox registration).
- Test proof: logs/t0-reverify-v04.md §5; README diff in working tree.

## Not issues (verified clean)

- API auth: loopback-only listener, exact Host check, loopback Origin guard, constant-time 64-hex
  bearer token, CSP on UI responses, UI static path traversal guards (engine/api/dispatch.blood,
  http.blood; api_it_tests.blood host/origin/token cases).
- Secrets: no tokens/keys in tracked files (git grep ghp_/github_pat_/AKIA = 0); .gitignore
  blocks .env/credentials; api.json ACL owner+INTERACTIVE read by design (logs/g2-acl.md).
- Extension address guard: loopback/private/localhost/6to4/multicast/reserved blocked
  (ext/src/core/url-guard.js + tests); click net skips the same ranges.
- Engine download pipeline end-to-end: ping/job.list/download.add/download.batch all work on the
  live build (logs/audit-v04.md §probe); 32 MiB loopback comparison already measured
  (docs/comparison-v04.md).