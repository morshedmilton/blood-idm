# T6 — Independent E2E tester (v0.4.0) — running log

Independent tester: `tester-v04`. Never edits product code. Real browsers, real extension, real native-messaging host, real engine, real public downloads, SHA-256 against independent Node reference fetches.

## Status (2026-12-29 06:25 +06:00)

| Area | Result so far | Evidence |
|---|---|---|
| P0 baseline repro (v0.3.0 pinned ext) | FAIL auto-takeover when engine not running; no popup toggle; menu state coupled to engine ready | `logs/t6-p0-repro.json`, `logs/t6-menu-repro.json` |
| Chrome human-flow E2E on pinned v0.4.0 ext + `build/blood-nmh-v04-start.exe` | 6/6 scenarios PASS (see below) | `logs/t6-e2e-chrome-v040.json` |
| Fresh-profile install v0.4.0 installer | pending | — |
| Headed Chrome native context menu (v0.4.0) | pending | — |
| YouTube overlay/menu/playability | pending | — |
| Firefox / Edge | pending | — |
| Full matrix rerun | pending | — |

## Chrome E2E — pinned v0.4.0 extension (6/6 PASS)

Binaries: extension snapshot `tests/fixtures/tester-v04/ext-v040` (v0.4.0; manifest sha256 89fdeba6…, background 975cc584…, content 99517ce0…); native host `build/blood-nmh-v04-start.exe` sha256 43dcef0d… (registry pointed at a fixture manifest for the run and restored afterwards); engine `build/BloodIDM.exe` sha256 b864910d…; Chrome 159.0.8154.113 headless (real extension via CDP `Extensions.loadUnpacked`).

Test page served at `http://localtest.me:<port>/page.html` (resolves to 127.0.0.1; the extension's content-script exclusion of literal localhost is real product behavior, so the test page uses a normal public-looking hostname). File links point to real public URLs. All clicks are real mouse events (`Input.dispatchMouseEvent`).

| # | Scenario | Result | Evidence |
|---|---|---|---|
| 1 | Cold start: engine not running at click, extension keepalive had auto-started then harness killed it; left-click jq.exe (GitHub 302) | PASS — NMH `engine.start` relaunched engine (new pid), engine job complete 985,088 B, SHA-256 == reference, browser download list empty (no browser takeover leak) | `logs/t6-e2e-chrome-v040.json` s1 |
| 2 | Engine running: left-click gh zip (GitHub 302) | PASS — engine job complete 13,149,392 B, browser downloads empty, file SHA-256 == reference | s2 |
| 3 | Toggle OFF in popup (`#enabled` uncheck → `bloodSettings.enabled=false`), click jq.exe | PASS — browser downloaded 985,088 B SHA-256 == reference, no new engine job; toggle ON restores `enabled=true` | s3 |
| 4 | Site exclusion `github.com` saved in popup, click gh zip | PASS — browser downloaded 13,149,392 B SHA-256 == reference, no engine job | s4 |
| 5 | Toggle ON again, click flower.mp4 | PASS — engine job complete 1,128,375 B, file SHA-256 == reference | s5 |
| 6 | Cookie + Referer forwarding: httpbingo cookie `token=e2e123`, click `https://httpbingo.org/anything/e2e-cookie.zip` | PASS — engine-downloaded JSON echo shows `Cookie: token=e2e123` and `Referer: http://localtest.me:<port>/page.html` | s6 + file `Downloads/BloodIDM/Archives/header echo .zip` |

Reference SHA-256 (independent Node https fetch): jq exe `7451fbbf37feffb9bf262bd97c54f0da558c63f0748e64152dd87b0a07b6d6ab`; gh zip `da7eaeb29cd9251cc477402681efc72ac2283ced94e63a69c1e3bc9aca99eb9b`; flower.mp4 `0cd83d944a6ca7822b4a8306cecc60a36e859b041f6702c6a1ad9ead78924451`; cookie echo SHA-256 `2a23aacb0f43268a922658797fbb3f725c01661caa1fc187fd07350e58902c2c`.

Notes:
- Engine saves downloads under the real user Downloads folder (`Downloads/BloodIDM/<Category>/...`), not the launcher's isolated USERPROFILE; harness scans that folder for files written after t0 and matches by SHA-256.
- `ext/dist` was rebuilt by ext-team several times during early WIP harness runs; those runs are not acceptance evidence. Acceptance runs pin a snapshot of the extension and record hashes.

## Baseline P0 reproduction on pinned v0.3.0 (kept for comparison)

- Files: `logs/t6-p0-repro.json`, `logs/t6-menu-repro.json`, screenshots `logs/tester-shots/p0-*.png`, `logs/tester-shots/menu-*.png`.
- v0.3.0 extension hashes: manifest bb440859…, background 24c7cd6a…, content a0ce0718… (extracted from `dist/BloodIDM-Extension-Chrome-v0.3.0.zip` to `tests/fixtures/tester-v04/ext-v030`).
- Left-click jq.exe with engine NOT running: browser download completed 985,088 B SHA-256 `7451fbbf…` == reference; no engine job; engine not auto-started. Header: `s1_click_engine_not_running`.
- Left-click gh zip with engine running (popup open): browser download paused then `USER_CANCELED`, engine job 1 downloading 12,236,800/13,149,392 B → takeover already worked when engine was ready.
- Popup has no ON/OFF toggle and no exclusion list (`controls: []`).
- Native context menu in headed Chrome on this fresh load showed `Download with Blood IDM` dark (enabled) even with popup opened while engine unavailable; direct `chrome.contextMenus.update('blood-download', {enabled:false})` returned ok and the rendered item stayed dark. Root cause code: `syncMenus` sets `enabled = (status==='ready')` from `onStatus`; `createMenus` only runs in `onInstalled`/`onStartup`, so enabled state depends on NMH hello timing and the update races item creation. Owner-reported grayed state is consistent with this coupling; visual gray could not be reproduced in the fresh CDP-loaded profile.

## Scripts (all tester-owned)

- `scripts/tester-p0-repro.mjs` — baseline v0.3 P0 repro (headless Chrome, public URLs, reference hashes).
- `scripts/tester-menu-repro.mjs` — headed Chrome context-menu repro (physical mouse, desktop screenshots, OCR/luminance).
- `scripts/tester-menu-check.mjs` — analyze saved menu screenshot (crop, OCR boxes, luminance).
- `scripts/tester-win-ui.ps1` — Windows UI helper (screenshot/crop/click/focus/topmost/pixels/foreground).
- `scripts/tester-headed-click-probe.mjs` — headed Chrome physical left-click probe.
- `scripts/tester-e2e-chrome-v04.mjs` — Chrome human-flow E2E suite (6 scenarios).
