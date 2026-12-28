# Blood IDM vs IDM 6.43 — clean-room parity matrix

Status: v0.4.0 phase (audit-v04, 2026-12-29). Clean-room behavioural study only: the installed
IDM 6.43.19 components on this laptop were observed by file names, registry values and vendor
documentation. No IDM code, strings, assets, icons or UI layout were copied into Blood IDM.
Every Blood IDM cell points at a repo path or log. Gaps not scheduled in v0.4.0 are in
docs/ROADMAP.md.

| # | IDM 6.43 capability (observed behaviour) | IDM evidence (installed files / docs) | Blood IDM status | Blood evidence | Gap / action |
|---|---|---|---|---|---|
| 1 | Browser integration: Chrome, Edge, Firefox + Opera/Brave etc. | idmbrbtn*.dll, IDMGCExt*.crx, IDMEdgeExt.crx, idmmzcc*.xpi, IDMMsgHost*.json | Yes (Chrome/Edge/Firefox; others via Load unpacked + same NMH) | ext/, nmh/, logs/browser-matrix.md (19/20), logs/firefox-runtime.md (5/5) | Broader browser list: roadmap |
| 2 | Automatic download takeover on click (no dialog) | downlWithIDM*.dll, IEMonitor.exe, IDMNetMon*.dll, IDMGetAll*.dll | v0.3: NO (owner P0). v0.4 in progress: click net + onDeterminingFilename + auto engine.start | ext/src/content/content.js (click net), ext/src/core/takeover.js, ext/src/background.js; logs/t6-p0-repro.json s1/s2 | T1a/T1b in progress; needs E2E proof logs |
| 3 | Right-click 'Download with ...' menu, always enabled | IDMShellExt*.dll, context-menu integration | v0.3: grayed unless engine ready (owner P0). v0.4: always enabled:true, all contexts | ext/src/background.js createMenus(); ext/tests/background-v04.test.mjs | T1b in progress; needs real-browser proof |
| 4 | Site grabber / grab all links on page | grabber.chm, IDMGetAll*.dll | Yes: 'Download all links…' (bounded 200, confirm page) | ext/src/core/batch.js, ext/src/confirm.js | Parity OK; IDM grabber is deeper (site crawling): roadmap |
| 5 | Video detection + floating download panel over players | idmvconv.dll, IDMVMPrs*.dll, IEMonitor.exe | v0.3: NO overlay (owner P0). v0.4: YouTube format listing + overlay in progress | ext-overlay worktree (heartbeat 04:41/04:50) | T1c in progress; 4K needs muxer (roadmap) |
| 6 | Format/quality menu (up to 4K, MP3 etc.) | IDM behaviour (vendor docs) | v0.3: NO. v0.4: YouTube adaptive listing planned; honest audio labels | ext-overlay worktree | T1c; muxer is roadmap |
| 7 | Multi-connection segmented download (up to 32) | MaxConnectionsNumber registry (was 32 on this laptop) | Yes: up to 16, dynamic splitting | engine/engine/transfer.blood, README benchmark | Parity OK; IDM measured faster on this fixture (8.28 vs 3.89 MiB/s @16): docs/comparison-v04.md |
| 8 | Resume after interruption / crash | vendor behaviour | Yes: .bloodpart + parts, ETag/Last-Modified, state.json recovery | engine/statestore/store.blood, engine-spec.md | Parity OK |
| 9 | Download queue + scheduler | scheduler.chm, idmindex.dll | Yes: queues, concurrency, start/stop time, weekday mask, one-time, repeat, retry cap | engine/queue/*, api queue.* methods | Parity OK |
| 10 | Categories (by extension/site, auto-move files) | vendor behaviour | Yes: builtin + user categories | engine/queue/categories.blood, category.* methods | Parity OK |
| 11 | Speed limiter (global + per job) | vendor behaviour | Yes: general.speed_cap_bps, job.set_limits | engine/queue/settings.blood, api job.set_limits | Parity OK |
| 12 | Download history / list | vendor behaviour | Yes: job.list/job.status + UI | engine/api, ui/js/app.js | Parity OK |
| 13 | Clipboard monitor (auto-capture URLs) | vendor behaviour | NO | — | Roadmap (high impact, small) |
| 14 | Proxy support | vendor behaviour | NO (TLS 1.3 direct only; proxy ignored) | docs/KNOWN-LIMITATIONS.md | Roadmap |
| 15 | File-type association / integration (double-click) | idmftype.dll, IDMFType*.dll | NO (engine downloads via browser/API only) | — | Roadmap |
| 16 | Browser download pause/resume integration | vendor behaviour | Yes: pause/resume/cancel via API + UI | engine/api job.pause/resume/cancel | Parity OK |
| 17 | Antivirus / scan integration | vendor behaviour | NO (Defender clean, unsigned) | logs/av-scan.md | Code signing = owner option |
| 18 | HTTPS/TLS breadth | vendor behaviour | TLS 1.3 only; no 1.2/resumption/H2 | docs/KNOWN-LIMITATIONS.md | Roadmap (TLS 1.2 first) |
| 19 | Streaming media capture (HLS/DASH) | vendor behaviour | v0.3: media candidates detected; NO muxing | engine (no muxer), ext media-kind | Roadmap (muxer enables 4K) |
| 20 | Price / licensing / ads | vendor (paid) | $0 Apache-2.0, no ads, no telemetry | LICENSE, README | Permanent win |

## Method

- IDM side: installed file inventory of C:\Program Files (x86)\Internet Download Manager
  (IDMan.exe 6,724,096 B; grabber.chm; idmvconv.dll; IDMNetMon*.dll; scheduler.chm; etc.),
  registry HKCU\Software\DownloadManager\MaxConnectionsNumber, vendor documentation pages.
  Behaviour-level observation only (clean-room law).
- Blood side: repo source, engine API probes on build\BloodIDM.exe (sha256 b864910d...),
  logs/t0-reverify-v04.md, logs/browser-matrix.md, logs/firefox-runtime.md,
  docs/comparison-v04.md (measured 2026-12-29).
- This matrix is the issue-hunt source list: every 'Gap' row is tracked in docs/ISSUE-HUNT.md
  or docs/ROADMAP.md.