# Blood IDM — Test Plan (PB gate, re-run 3 after spec fix `e8069e1`)

**Status:** derived from the frozen specs only. No code, binary, test file or benchmark exists yet — **nothing in this plan has been executed**. Every row is a test to be built.

**Sources read for this plan (current line counts)**

| File | Lines | Used for |
|---|---|---|
| `docs/specs/FRD.md` | 1905 | requirement of record; ACs `T-*` are keyed to it (FRD §5: "the FRD is the requirement of record") |
| `docs/specs/engine-spec.md` | 2369 | engine contracts, constants (`§0.5`), invariants, error shapes, `/ui/` route, `engine.log` |
| `docs/specs/nmh-protocol.md` | 655 | framing, envelope, error codes, method mapping, duplicate replacement recipe (§6.4), manifests |
| `docs/specs/ui-spec.md` | 734 | screens, tokens, motion, a11y, perf, settings mapping |
| `docs/adr/0001-module-boundaries.md` (incl. revised **Amendment A**) | 130 | module ownership, UI origin, Progress stream |
| `docs/adr/0002-state-and-clean-room.md` | 87 | `.bloodpart`, token, clean-room |

Not read (out of this ask's scope): any code, `docs/rea-evidence/*`, `AGENT.md`, `ui/assets/LOGO.md`.

**What changed since gate 2 (commit `e8069e1`)**

- **Resolved (12 prior gaps):** G-01 (single listener on the API port serves `POST /rpc` + `GET /ui/…`; ADR 0001 Amendment A revised, FR-04, engine-spec §6.1, ui-spec §1, AC-UI-13), G-03 (`mediaId` = `m<decimal>` from a session counter that restarts at 1 — §4.3 `MediaTable.found`, FR-25 AC1), G-08 (FR-47 actions match ui-spec §3), G-09 (FR-34 two routes + Content-Type + request-line rows + AC5), G-10 (FR-42 description matches AC2), G-11 (FR-26 AC1 counts `assembling` as running), G-12 (FR-48 has no save-folder field), G-15 (FR-33 AC4: missing key → default; corrupt/schema violation → whole index quarantined with `quarantined` log line), G-16 (FR-20 AC1 uses the test TLS server's attempt log), G-18 (FR-01 AC4: `logs/install_<date>.md`), G-19 (FR-23 AC4: 404 → `error` `http` at once), G-20 (FR-54 AC4: bounded buffers, RSS within 32 MiB of baseline after 1,000 rejections).
- **Still open, several flipped to the other document:** G-02 (Overwrite: FR-30/FR-48 now say disabled + pending note in v1.0; ui-spec §2.2 / §10 Q2 still say Overwrite adds the job), G-04 (shell prefs file: FRD `ui-prefs.json` vs ui-spec `ui-settings.json`), G-05 (pending label: FRD `Not enforced yet (v1.1)` vs ui-spec `Coming in v1.1`), G-06 (duplicate dialog: FRD three choices + "Remember this choice" with two disabled; ui-spec two choices + Cancel, numbered copy and Remember not shown), G-07 (default save folder & capture toggle: FR-49 pending v1.1; ui-spec active shell prefs; duplicate-address default: FR-49 active shell pref; ui-spec v1.1 disabled field), G-13 (error text: FR-46 AC4 80 chars + "…" / toast 300 chars + "…"; ui-spec CSS ellipsis / full wrapped toast), G-14 (dropped frames: FR-52 delta > 25 ms; ui-spec Chromium `DroppedFrames` trace counter), G-17 (speed cap off: FR-49 blank = off; ui-spec 0 = off), G-21 (external PC spike), G-22 (freeze manifest not yet in `docs/specs/README.md`), G-23 (manual items), G-26 (FR-21 AC3 proxy persistence vs FR-49 pending-v1.1 proxy fields).
- **New:** G-24 (`job.details` has no rangeability field for the FR-47 AC3 restart notice; ui-spec §10 Q1 still open), G-25 (stale cross-references: ui-spec §10 Q3 says the ADR still has `<ui-port>`; ADR Amendment A says ui-spec §1's `/app/` is "aligned at PG" although ui-spec §1 already uses `/ui/`).
- **Testability verdict:** 248 of 249 ACs have a determinate reading in the FRD (requirement of record); the conflicts above are with the companion specs/ui and are reported as gaps (the FRD reading is tested). **One AC is blocked: FR-21 AC3** (v1.0 proxy persistence) contradicts FR-49 inside the FRD itself (proxy fields are pending-v1.1 disabled) — **G-26**.

---

## 1. How to read this plan

- **Test id** = `T-<FR>-AC<n>` (one row per FRD acceptance criterion); sub-cases get a letter suffix.
- **Kinds:** `[U]` unit / table test on pure functions with `std.sim` + `Clock.Fixed`; `[I]` integration (engine + local API + mock server, real files, `engine.log` readable); `[P]` protocol conformance (wire-level fixture); `[E]` UI end-to-end (Playwright on the page served from the loopback listener); `[B]` browser matrix (extension in real Chrome/Firefox); `[BM]` benchmark on the reference machine; `[FZ]` fuzz; `[S]` static scan / review; `[M]` manual; `[R]` review-based check.
- **Pass condition** is an observable and a threshold. "±10 %" means `0.90 × value ≤ measured ≤ 1.10 × value`.
- **DEFERRED** = v1.1 criterion (FRD §1.3: frozen, not part of the v1.0 engine contract, not run in the PD/PE/PF/PG v1.0 gate).
- **Manual / review-only ACs:** T-FR01-AC1/AC2/AC3/AC4, T-FR02-AC3, T-FR03-AC3, T-FR35-AC5 (review half), T-FR44-AC1/AC3, T-FR53-AC3, T-FR56-AC3, T-FR59-AC2/AC3/AC4.
- **Decisions this plan records where two specs disagree** (FRD §5: the FRD wins; each row names the conflict):
  - **D-1 (G-02, G-06):** FR-48 AC3 / FR-30 AC2 are tested as written in the FRD — dialog shows the three choices + "Remember this choice"; only Resume existing item is functional (resumes a `paused`/`error` job); Save as numbered copy and Overwrite existing file are disabled with the note `Not enforced yet (engine conflict policy pending)`; no API call creates a second job for an active duplicate URL (the engine-level replacement path is `job.cancel` then `download.add`, `nmh-protocol §6.4`).
  - **D-2 (G-13):** FR-46 AC4 truncation is tested per the FRD: inline row/field error = first 80 characters + `…` when longer; toast up to 300 characters + `…`; full `error.message` verbatim in the inspector and `title`.
  - **D-3 (G-14):** FR-52 AC1 dropped-frame ratio is measured per the FRD: frames with delta > 25 ms / total frames < 5 %; frame deltas from the in-page rAF probe; `longtask` from `PerformanceObserver`; DOM = `getElementsByTagName('*').length`; blur from computed `backdrop-filter`.
  - **D-4 (G-17):** FR-49 speed cap: blank = off (sent as `null`); `0` is rejected; range 1–10⁹ KB/s.
  - **D-5 (G-04, G-05):** FR-49 shell preferences persist in `%LOCALAPPDATA%\BloodIDM\ui-prefs.json`; pending fields carry the visible note `Not enforced yet (v1.1)` and `data-enforcement="pending"`.
  - **D-6 (G-07):** "Active" and "pending" fields follow the FR-49 description / AC5 lists (default save folder, clipboard monitoring, proxy, capture-enabled toggle, completion actions = pending; `duplicateDefault` = active shell preference).

---

## 2. Shared test harness (to build)

| Harness | What it is | Used by |
|---|---|---|
| `mock-http` | loopback HTTP/1.1 server: scripted responses per request, records raw request bytes + connection open/close times, counts concurrent connections, can drip/stall/truncate/reset, answer 200 to ranged requests | most `[I]`/`[P]` rows |
| `mock-tls` | TLS fixture: TLS 1.2-only, TLS 1.3, self-signed, expired, wrong hostname; records each handshake attempt + ClientHello ALPN; plaintext listener on the same host to catch downgrade | FR-20 |
| `mock-engine` | JSON-RPC endpoint that records calls and can stall (for in-flight / `E_BUSY`) | FR-39, FR-40 |
| `fake-clock` | `std.sys.Clock.Fixed` + `std.tasks.Tasks.Deterministic` (`engine-spec §0.3`, §3.6, §4.9) | backoff, timeouts, scheduler, quota, progress cadence |
| `sim-disk` | `std.sim` disk faults: partial write, disk-full, I/O error during assembly | FR-11, FR-14, FR-32 |
| `api` | reads `%LOCALAPPDATA%\BloodIDM\api.json`, sends requests to `http://127.0.0.1:<port>` (`/rpc`, `/ui/…`) | FR-04, FR-34 – FR-37 |
| `nmh-pipe` | spawns `blood-nmh.exe` with pipe stdio; writes 4-byte LE length + payload; argv set to Chrome/Firefox caller shapes; captures exit code, stdout bytes, stderr | FR-38, FR-39, FR-40, FR-54 |
| `ext-harness` | Playwright with Chrome (MV3) / Firefox (MV3) persistent context with the built extension and a local fixture site | FR-03, FR-41 – FR-45 |
| `ui-harness` | Playwright on `http://127.0.0.1:<port>/ui/index.html` with the shell stub injecting endpoint + token, real engine API behind it; perf probe + trace recorder | FR-46 – FR-52 |
| `logreader` | reads `%LOCALAPPDATA%\BloodIDM\engine.log` lines: `orphan <path>`, `refused <path> <reason>`, `quarantined <path> -> <new path>` (`engine-spec §5.3.8`) | FR-31, FR-32, FR-33, FR-14 |
| `ref-machine` | Windows 11 x64, ≥ 4 cores, SSD, 16 GB RAM (FR-56) | FR-56, FR-57, FR-58 |
| `scan` | static checks (languages, secrets, hard-coded hex, deps, CSP, `/ui/` vs `/app/`, MAIN-world scripts) | FR-02, FR-04, FR-43, FR-50, FR-53, FR-55 |

---

## 3. Matrices

### 3.1 Browser matrix (FR-03 AC1, FR-38, FR-41 – FR-45)

| # | Browser | Version | OS | Flows run |
|---|---|---|---|---|
| B1 | Chrome (MV3) | 109 (minimum, FR-03) | Win 11 | install, `connectNative` hello, takeover, popup, context menu, SMOKE |
| B2 | Chrome (MV3) | current stable | Win 11 + Win 10 22H2 | all of FR-41 – FR-44 |
| B3 | Firefox (MV3) | 115 ESR (minimum) | Win 11 | as B1 |
| B4 | Firefox (MV3) | current stable | Win 11 + Win 10 22H2 | all of FR-41 – FR-44 |
| B5 | Edge / Opera | current | Win 11 | negative: no NMH registry key written (FR-03 AC4, FR-38 AC4) |

### 3.2 Protocol matrix

| Scheme | Status | Fixtures |
|---|---|---|
| HTTP | v1.0 | 200, 206, 200 with Content-Length, chunked (ext + trailers), until-close, 301/302/303/307/308, 302 without Location, 401, 407, 416, 408, 429, 500/503, 403/404/410, gzip body, 0-byte body, 304, interim 1xx |
| HTTPS | v1.0 | TLS 1.2-only, TLS 1.3, self-signed, expired, wrong hostname, stalled handshake, plaintext listener for downgrade check |
| FTP | v1.1 | fixture FTP server (PASV/EPSV/PORT, SIZE/MDTM, 530/550) — DEFERRED |
| HLS | v1.1 | `vod20.m3u8` (20 segments), byte-range / map / discontinuity fixtures, live, AES-128, 404 segment, 3-variant master — DEFERRED |
| DASH | v1.1 | SegmentTemplate (`$Number$`+width, `$Time$`), SegmentList, SegmentBase, audio-only, video+audio, ContentProtection, multi-Period, relative BaseURL — DEFERRED |

### 3.3 Resume matrix (FR-10, FR-32)

| # | Stored state | Probe answer | Expected verdict | Test |
|---|---|---|---|---|
| R1 | total + ETag, parts intact | 206, total/ETag equal | Resume at `start+done` | T-FR10-AC1 |
| R2 | total changed | 206 new total | Restart (parts cleared) | T-FR10-AC2 |
| R3 | ETag changed | 206 new ETag | Restart | T-FR10-AC2 |
| R4 | Last-Modified changed | 206 new LM | Restart | T-FR10-AC2 |
| R5 | no validators, prefix 2048 B altered | 206 | Restart | T-FR10-AC3 |
| R6 | no validators, prefix unchanged | 206 | Resume | T-FR10-AC3 |
| R7 | any | 200 (range ignored) | RestartSingle | T-FR10-AC4 |
| R8 | any | 206 `Accept-Ranges: none` | RestartSingle | T-FR10-AC4 |
| R9 | stored unknown size | 206 | RestartSingle | T-FR10-AC4 |
| R10 | any | 416 `bytes */0` | complete empty | T-FR10-AC4 |
| R11 | any | other 416 | Restart | T-FR10-AC4 |
| R12 | any | 304 | malformed → retry | T-FR10-AC4 |
| R13 | part longer than recorded `done` | — | truncate to recorded | T-FR32-AC2 |
| R14 | part shorter than recorded | — | `done = part len`, continue | T-FR32-AC2 |
| R15 | missing part with `done > 0` | — | recover: restart from zero | T-FR32-AC3 |

### 3.4 Pause / resume / stop / kill matrix (FR-15, FR-26, FR-57)

| # | Action | Engine state at the time | Expected | Test |
|---|---|---|---|---|
| P1 | `job.pause` | queued | `paused`, `pauseOrigin = user` | T-FR15-AC1 |
| P2 | `job.pause` | connecting / downloading | `paused` within 250 ms + ≤ one in-flight 64 KiB chunk; after that no read/write | T-FR15-AC2 |
| P3 | `job.resume` | paused (any origin) | `queued` → continues at `start+done` | T-FR15-AC2 |
| P4 | `job.resume` | error | `queued`, error cleared, `attempts = 0` | T-FR15-AC5 |
| P5 | `job.cancel` | queued / connecting / downloading / paused | `cancelled`, temp dir gone | T-FR15-AC3 |
| P6 | `job.remove` | complete (`deleteFile` false / true) | record removed; file kept / deleted | T-FR15-AC4 |
| P7 | `queue.stop` | queue active, jobs connecting/downloading | `paused` within 1 s, `pauseOrigin = queue_stop`; assembling finishes; user-paused untouched | T-FR26-AC3 |
| P8 | `queue.start` | after P7 (and a quota-paused job) | queue-paused and quota-paused jobs → `queued`; user-paused stays `paused` | T-FR26-AC3 |
| P9 | Pause all / Resume all / Stop all (Dashboard) | mixed | Pause all = `job.pause` on queued/connecting/downloading; Resume all = `job.resume` on paused/error; Stop all = `queue.stop` on every active queue | T-FR46-AC3 |
| P10 | `job.pause` while retry delay pending | downloading, in backoff | `paused` immediately (CancelToken wakes) | T-FR12-AC4 |
| P11 | pause at 50 %, wait 10 s, resume | downloading | completes, committed bytes not re-fetched | T-FR57-AC1 |
| P12 | TerminateProcess at 25 / 50 / 75 % | downloading | restart → `paused` (`pauseOrigin = queue_stop`), resume → byte-identical | T-FR32-AC1, T-FR57-AC2 |
| P13 | quota stop | downloading | active queue → `queued`; inactive queue → `paused` with `pauseOrigin = quota` | T-FR28-AC1 |
| P14 | crash between assembly rename and state save | assembling | re-download, unrelated file untouched | T-FR32-AC5 |
| P15 | idempotent no-ops | pause on paused; resume on queued/connecting/downloading; cancel on cancelled | `ok: true`, job unchanged (never `E_STATE`) | T-FR15-AC1 |
| P16 | "Keep speed cap after pause/resume" = off | job with `speedCapBps` | UI sends `job.set_limits {speedCapBps:null, maxConnections:…}` when the user pauses | T-FR47-AC5 |

### 3.5 Speed cap matrix (FR-13 — per-job ceiling, **no shared bucket**)

| # | Global cap | Job cap | Expected | Test |
|---|---|---|---|---|
| S1 | null | null | unlimited | T-FR13-AC3 |
| S2 | 512 000 B/s | null | **each** of 3 jobs averages 512 KB/s ±10 % over 30 s after 5 s warm-up; no job has a 1 s window > 512 000 + 65 536 B; aggregate may reach 3 × 512 KB/s | T-FR13-AC1 |
| S3 | 1 000 000 B/s | 100 000 B/s on job A | A averages 100 KB/s ±10 %; each other job averages ≤ 1 MB/s ±10 % and > 100 KB/s | T-FR13-AC2 |
| S4 | set mid-run via `job.set_limits` | — | takes effect ≤ 1 s | T-FR13-AC3 |
| S5 | cleared mid-run | — | full speed ≤ 1 s | T-FR13-AC3 |
| S6 | cap survives pause/resume | job cap | `speedCapBps` kept on the job | T-FR13-AC3, T-FR47-AC5 |
| S7 | burst bound | any cap C | no 1 s window > C + 65 536 B (per job) | T-FR13-AC1 |
| S8 | pause or remove one capped job | 2+ capped jobs | the other jobs' rates do not change (±10 % of their pre-pause average) | T-FR13-AC4 |

### 3.6 1 GiB @ 16 parts benchmark (FR-56, FR-57)

| # | Setting | Expected |
|---|---|---|
| BM1 | `general.max_connections=16`, no cap, 1 GiB random file over loopback HTTPS (range-capable, 1 Gbps), median of 3 | ≤ 30 s, 16 concurrent connections observed, 16 segments each ≥ 1 MiB, SHA-256 equal, log in `logs/bench_<date>.md` |
| BM2 | `max_connections=8` | correct, at most 8 concurrent |
| BM3 | `max_connections=1` | single stream, correct |
| BM4 | global `speed_cap_bps=512000`, 30 s after 5 s warm-up | 512 KB/s ±10 %; no 1 s window > cap + 64 KiB |
| BM5 | kill at 25 / 50 / 75 % then resume | `paused`, progress ≥ last save, ≤ 64 KiB per segment re-fetched beyond commit, SHA-256 equal |
| BM6 | no-range server | one stream from 0; resumed job restarts as one stream, output correct |

### 3.7 Crash-recovery matrix (FR-32, FR-11, FR-33)

| # | Fault injected | Expected |
|---|---|---|
| C1 | kill at 25 / 50 / 75 % of 1 GiB, restart | `paused`; `done = min(recorded, part len)`; resume SHA-256 equal; ≤ 64 KiB per segment re-fetch |
| C2 | truncate one `part-n` | only that segment continues from the new length |
| C3 | extend one `part-n` beyond recorded | truncated back on load |
| C4 | corrupt one `job.bloodpart` (bad JSON, version 2, wrong jobId, broken tiling, missing part with done>0) | that job restarts from zero; others unaffected; `engine.log` line `refused <path> <reason>` |
| C5 | corrupt `state.json` (bad JSON, version 2, schema violation incl. wrong-typed/out-of-range settings value) | `state.json.corrupt-<unix>`; `engine.log` line `quarantined <path> -> <new path>`; `.bloodpart` jobs re-listed with original ids; `nextJobId = highest known id + 1` |
| C6 | orphan dir under temp root | `engine.log` line `orphan <path>` (exactly one per folder); not deleted; no API/UI removal |
| C7 | crash between assembly rename and state save | job loads paused, restarts from zero, unrelated files untouched |
| C8 | simulated partial `append_part` | `done` not advanced; retried from previous commit; part truncated back |
| C9 | kill loop during `state.json` / `job.bloodpart` writes | reader always sees old or new valid JSON, never partial |
| C10 | `state.json` with one settings key absent (otherwise valid) | key filled with its catalogue default on load; index NOT quarantined |

### 3.8 NMH fuzz & malformed-frame matrix (FR-39 AC2, FR-54 AC1)

| # | Class | Count | Expected |
|---|---|---|---|
| F1 | unparseable JSON / invalid UTF-8 / non-object / no usable `id` | 2 500 | port closed, exit 0, nothing written to stdout |
| F2 | valid JSON object, usable `id`, bad envelope field (`v` wrong type, `type` unknown, `method` missing) | 2 500 | `E_BAD_MESSAGE` or documented error; port stays open |
| F3 | nesting depth 9 (and 100) | 1 000 | `E_BAD_MESSAGE`, bounded memory |
| F4 | random bytes with random 4-byte lengths (incl. 0, 1, > 1 048 576 declared), truncated mid-payload | 2 500 | never crashes; > 1 MiB declared → exit 0 without reading payload; 0/1 byte → §3.1 bad-message exit; mid-payload EOF → exit 0 |
| F5 | valid envelope, wrong-typed params (one `DownloadRequest` field at a time) | 1 000 | `E_INVALID_PARAM` with `data.field` |
| F6 | request before `hello`, duplicate `hello`, wrong `v` | 500 | `E_HANDSHAKE` / `E_HANDSHAKE` / `E_VERSION`; port stays open |
| Total | | 10 000 | no host crash, stdout contains only valid frames |
| F7 | API fuzz: 10 000 malformed `POST /rpc` requests (bad JSON, wrong method, huge body, deep nesting, bad headers, bad framing) | 10 000 | documented code each, no crash/hang, `ping` still ok, RSS bounded (engine-spec §6.7 inv 11) |
| F8 | FR-54 AC4 memory: 1 000 oversized requests (nesting 9, > 1 MiB NMH frame, > 2 MiB body) | 1 000 | rejected/closed at the bounded buffer; engine RSS after ≤ baseline + 32 MiB |

### 3.9 State × action matrix (FR-15 AC1; source `nmh-protocol §6.8`, `engine-spec §4.3`, §1.5)

| State | pause | resume | cancel | remove |
|---|---|---|---|---|
| queued | → paused (user) | ok, unchanged | → cancelled | `E_STATE` |
| connecting | → paused (within P2 bound) | ok, unchanged | → cancelled | `E_STATE` |
| downloading | → paused (within P2 bound) | ok, unchanged | → cancelled | `E_STATE` |
| paused | ok, unchanged | → queued | → cancelled | `E_STATE` |
| assembling | `E_STATE` (state=assembling) | `E_STATE` | `E_STATE` | `E_STATE` |
| complete | `E_STATE` | `E_STATE` | `E_STATE` | ok (`deleteFile` honoured) |
| error | `E_STATE` | → queued, error cleared, attempts = 0 | `E_STATE` | ok |
| cancelled | `E_STATE` | `E_STATE` | ok, unchanged | ok |

### 3.10 Local API listener routes (`engine-spec §6.1`, §6.3; FR-04, FR-34, FR-35)

| Route | Method / header | Auth | Host guard | Origin | Expected | Test |
|---|---|---|---|---|---|---|
| `/rpc` | POST `application/json` | Bearer ok | `127.0.0.1:<port>` | absent or loopback origin | 200 JSON-RPC | T-FR34-AC1, T-FR35-AC2 |
| `/rpc` | POST | Bearer ok | `evil.example` | — | 403, `-32001` forbidden | T-FR35-AC2 |
| `/rpc` | POST | Bearer ok | ok | `http://evil.example`, `null`, or `http://127.0.0.1:<other-port>` / `localhost:<other-port>` | 403 | T-FR35-AC2 |
| `/rpc` | POST | Bearer ok | ok | `http://127.0.0.1:<port>` or `http://localhost:<port>` | 200 | T-FR35-AC2 |
| `/rpc` | POST | missing / wrong | ok | ok | 401 | T-FR35-AC1 |
| `/rpc` | POST `text/plain` | Bearer ok | ok | ok | 200 with `-32600` body, nothing dispatched | T-FR34-AC1 |
| `/rpc` | GET | — | ok | — | 405 | T-FR34-AC1 |
| `/rpc` | POST, body 2 MiB + 1 | Bearer ok | ok | ok | 413 with `-32600` body | T-FR34-AC1 |
| `/rpc` or `/ui/…` | request line > 8192 bytes | — | — | — | 400, nothing dispatched | T-FR34-AC1 |
| `/ui`, `/ui/`, `/ui/index.html` | GET | none | ok | any / absent | 200, Content-Type whitelist, Content-Length, `Cache-Control: no-store`, CSP on `.html` | T-FR34-AC5, T-FR04-AC2 |
| `/ui/..`, `/ui/%2e%2e/state.json`, `/ui/..\x`, `/ui/\0`, `/ui//abs` | GET | none | ok | — | 404 (no traversal, no listing) | T-FR34-AC5, T-FR04-AC3 |
| `/ui/…` | POST / PUT | — | ok | — | 405 | T-FR34-AC5 |
| `/ui/…`, `/rpc` | any | — | wrong Host | — | 403 | T-FR35-AC2 |
| `/other` | any | — | ok | — | 404 | T-FR34-AC1 |
| any | malformed HTTP framing | — | — | — | 400, empty body | T-FR54-AC1 |

CORS: no `Access-Control-Allow-*` header on any response, either route (FR-34 AC5, FR-35 AC3).

---

## 4. Test cases, FR by FR

### FR-01 — Windows platform scope (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR01-AC1 | [M] | Clean Windows 10 22H2 x64 VM and clean Windows 11 x64 VM (no dev tools); run installer as standard user; launch | No UAC prompt; Blood IDM starts |
| T-FR01-AC2 | [M] | Install, create a job, uninstall without "remove user data"; then repeat with it checked | Without: program binaries, NMH manifests and both Chrome/Firefox registry keys gone, `%LOCALAPPDATA%\BloodIDM\` intact. With: user data gone |
| T-FR01-AC3 | [M] | Run installer on ARM64 Windows; list release artifacts | Exits non-zero and prints `Blood IDM requires Windows 10/11 x64.`; no Linux or macOS package listed |
| T-FR01-AC4 | [M] | Clean VM: run the PI fresh-VM run; read `logs/install_<date>.md` | Elapsed seconds (installer start → first window opening) < 300; the file records VM image, installer start time, first-window time, elapsed seconds |

### FR-02 — 100 % Blood core (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR02-AC1 | [S] | Scan `engine/` and `nmh/` for file types; `tests/` excluded | Every source file is `.blood`; zero other-language sources |
| T-FR02-AC2 | [S] | Inspect release artifact: bundled runtimes; foreign-symbol scan | No C/Python/Node runtime for the core; foreign symbols only in `engine/os/` |
| T-FR02-AC3 | [M] | Check the recorded PC spike for the recorded Blood compiler commit (`AGENT.md:100-102`, not in these specs) | Recorded pass exists before any PD task (external document — G-21) |

### FR-03 — Browser scope: Chrome and Firefox only (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR03-AC1 | [B] | Matrix B1–B4: SMOKE = `hello` → download takeover → job created → job complete | Passes on all 4 configurations |
| T-FR03-AC2 | [S] | Diff Chrome build vs Firefox build of `ext/` | Differences limited to manifest fields + one shim module |
| T-FR03-AC3 | [M] | Chrome Web Store + addons.mozilla.org lint; result attached to release checklist | Zero errors each (external, manual) |
| T-FR03-AC4 | [I]/[M] | After per-user install: export both `NativeMessagingHosts\com.bloodidm.nmh` keys (64-bit view); B5 | Two keys only (Chrome, Firefox); no Edge/Opera key |

### FR-04 — UI runtime: WebView2 shell + static frontend (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR04-AC1 | [E] | Load the page offline via `ui-harness`; read the CSP response header; dependency scan | Loads offline; CSP = `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'`; no `unsafe-inline`/`unsafe-eval`; only JS dependency is `ui/vendor/anime.min.js` |
| T-FR04-AC2 | [E]/[P] | Read `window.location`; record every request during a full screen tour; `GET /ui/index.html`, `/ui`, `/ui/` raw; `fetch` from an `http://evil.example` page | Document URL is `http://127.0.0.1:<api-port>/ui/index.html`; every `fetch`/XHR is same-origin `POST http://127.0.0.1:<api-port>/rpc`; every `/rpc` request carries `Origin: http://127.0.0.1:<api-port>`; trace has no other origin, no `Origin: null`, no other port; foreign-origin request → 403 |
| T-FR04-AC3 | [S]/[E] | Search HTML/JS/CSS for token literals; capture DOM + console + logs; request `/ui/../api.json`, `/ui/%2e%2e/api.json` | Token only in the shell-injected config object; not in any file, attribute, source or log; `/ui/…` needs no token and never serves a file outside `ui_root` (404) |

### FR-05 — URL acceptance and normalization (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR05-AC1 | [U] | `parse`/`to_text` table: `HTTP://Example.COM:80/a#x`, `https://example.com:443`, `https://example.com`, `http://example.com/?q=1#f` … | Differing only in scheme case, host case, default port, fragment → same `to_text`; `parse(to_text(parse(t))) == parse(t)` for every accepted vector |
| T-FR05-AC2 | [U] + [P] | Rejected: `ftp://host/f`, `file:///C:/x`, `javascript:alert(1)`, `data:text/plain,x`, `mailto:a@b`, `""`, 8 193-byte URL, `user:pass@host/f`, `http://host:0/`, `http://host:70000/`, `http://host/%zz`, non-ASCII host; via API and NMH `download.add` | Each rejected; error names the scheme for scheme errors; no echo of `user:pass`; API: `E_INVALID_PARAM`, `data.field="url"`, `data.scheme="ftp"` for ftp |
| T-FR05-AC3 | [P] | NMH `download.add {url:"ftp://host/f"}` | `ok:false`, `error.code:"E_INVALID_PARAM"`, `data.field:"url"`, `data.scheme:"ftp"` |

### FR-06 — Effective connection cap (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR06-AC1 | [U]/[I] | Fresh data dir → `settings.get ["general.max_connections"]`; `settings.set` with 0, 17, 8.5, "8", -1 | Default 8; each invalid → `E_INVALID_PARAM`, `data.field="values.general.max_connections"` |
| T-FR06-AC2 | [I] | `network.per_site_caps=[{site:"example.com", maxConnections:3}]`, global 8; 32 MiB ranged job on `example.com`, another on `other.test`; `mock-http` counts concurrent sockets | example.com max concurrent ≤ 3 at every sample; other.test ≤ 8 |
| T-FR06-AC3 | [I] | `general.max_connections=1`, 16 MiB ranged job | Exactly 1 connection over the run; no `Range` after the probe |
| T-FR06-AC4 | [U]/[I] | Property check of `effective_max_connections`; sample active count during a cap-16 run | `1 ≤ active ≤ effective ≤ 16` at every sample and for every generated settings/job combination |

### FR-07 — Initial request, size and range capability (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR07-AC1 | [P] | `mock-http`: 200, `Content-Length: N`, `Accept-Ranges: bytes`, identity; default settings | First request has no `Range`; job `downloading`; 1 active connection right after the probe; `bytesTotal = N` |
| T-FR07-AC2 | [P] | Five servers: chunked; `Accept-Ranges: none`; no `Accept-Ranges`; until-close; `Content-Encoding: gzip` | No request ever carries `Range`; active connections stay 1; saved file == body bytes; `bytesTotal=null`; UI "size unknown" |
| T-FR07-AC3 | [I] | 200 with `Content-Length: 0` | State `complete`; destination file exists, size 0 |
| T-FR07-AC4 | [P] | Probe answered 206 `bytes 0-N-1/N`; separately 206 `bytes 5-N-1/N` | First accepted as full and completes; second is malformed → retried, zero bytes written from it |
| T-FR07-AC5 | [U] + [I] | `response_filename` table; first response `Content-Disposition: attachment; filename="a.bin"`, later responses say `b.bin` | Precedence `filename*` → `filename` → suggested → URL last segment, each sanitized; name never changes after the first accepted response |

### FR-08 — Dynamic split / connection growth (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR08-AC1 | [I] | 64 MiB loopback ranged, cap 16, no speed cap; `mock-http` logs connection open times | Active connections grow 1→2→…→16; timer-driven growths ≥ 1 s apart (finish-triggered splits exempt); 16 reached ≤ 16 s after first growth |
| T-FR08-AC2 | [U] + [I] | Property check on the plan after every grow/clip/resume; parse all `Range` headers | Segments non-empty, disjoint, ≥ 1 MiB, tile `[0,total)`; requested ranges never overlap |
| T-FR08-AC3 | [U] | Pure planning rule: `plan_new(4 MiB)` + repeated `grow`; `plan_new(5 MiB)` + repeated `grow`; `split_candidate` on 1.99 MiB remaining; e2e connection count on 4 MiB run | 4 MiB → 4 segments of 1 MiB (1 048 576 B each); 5 MiB → 4 segments of 1 310 720 B; `split_candidate` = none when no segment has ≥ 2 MiB remaining; no segment < 1 MiB; e2e opens at most `floor(size / 1 MiB)` connections |
| T-FR08-AC4 | [P] | Non-rangeable and unknown-size servers | Active stays 1 |
| T-FR08-AC5 | [P] | Trace of a growing job | First request of each new segment is `Range: bytes=<split>-<end>` where `<split>` is the split point (not 0) |

### FR-09 — Single-range requests and range-ignore fallback (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR09-AC1 | [P] | Wire trace of a multi-segment run | Probe has no `Range`; every ranged request has exactly one `Range: bytes=a-b` (or `a-`); no comma, no second `Range`, `Connection: close`, one request per connection |
| T-FR09-AC2 | [P] | Server always answers 200 with the full body; split already happened (slow start) | Restarts from 0 on 1 connection, completes byte-identical; old `part-*` gone |
| T-FR09-AC3 | [P] | 206 with `Content-Range` first = requested start + 1 | Retried; no bytes from that response written |
| T-FR09-AC4 | [P] | 416 matrix: (a) total shrinks to 2 MiB; (b) `bytes */0`; (c) total unchanged, 3 × 416 on the same segment | (a) clipped, completes at new size; (b) completes empty; (c) `error`, `error.code="http"` (416) |

### FR-10 — Resume validation and change detection (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR10-AC1 | [P] | R1: paused 16 MiB job with strong ETag; resume against unchanged server | Probe `Range: bytes=0-0` → 206; every later request starts at `start+done`; byte-identical; bytes served ≤ total + 1 |
| T-FR10-AC2 | [P] | R2, R3, R4 separately | Each mismatch restarts from 0; old parts deleted |
| T-FR10-AC3 | [P] | R5, R6: no ETag/Last-Modified; first 2048 bytes of `part-0` altered / unchanged | Altered → restart from 0; unchanged → resume; `Range: bytes=0-2047` probe seen only in this case |
| T-FR10-AC4 | [P] | R7–R12 | R7–R9 → single-stream restart; 416 `*/0` → `complete` empty; other 416 → restart; 304 → retried then restart per verdict |
| T-FR10-AC5 | [I] | Pause, restart engine, `job.resume` (queue active); no request parameters | Completes without re-entering URL or headers (`.bloodpart` supplies URL + non-secret headers) |

### FR-11 — Progress commit and resume offsets (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR11-AC1 | [I] | Kill at random instants (≥ 20, mid-chunk); restarted engine loads `.bloodpart` + parts | Every segment: `done == min(recorded, part length)`; next `Range` starts at `start+done` |
| T-FR11-AC2 | [U]/[I] | `sim-disk` counts bytes received; compare at completion | `downloaded == Σ segment.done` never exceeds bytes received; final file size == Σ part sizes |
| T-FR11-AC3 | [I] | Reader loop opens `job.bloodpart` during a 30 s download | Only complete valid JSON observed; rewrites ≤ 1 per second while bytes land (plus state-change saves) |
| T-FR11-AC4 | [U] | `sim-disk` partial write in `append_part` | `done` not advanced; retry re-reads from previous committed offset; part truncated to previous length |

### FR-12 — Retry, backoff, timeouts, terminal errors (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR12-AC1 | [U] + [I] | `retry_delay_ns` table (failures 1..8); `mock-http` drops connection at 30 %; fake clock records retry times | Delays 1, 2, 4, 8, 16, 32, 60, 60 s ±10 %; retry resumes at the committed offset |
| T-FR12-AC2 | [P] | 503 with `Retry-After: 120`; `Retry-After: 600` | Next attempt ≥ 120 s after the response; with 600 → ≥ 300 s (cap) |
| T-FR12-AC3 | [P] | 404, 403, 410; 401; 11-hop redirect chain; `Transfer-Encoding: foo`; control 408/429/500/503 | 404/403/410 → `error` `http` after 1 request; 401 → `error` `auth`; redirects → `error` `protocol`; TE → `error` `protocol`; controls retried |
| T-FR12-AC4 | [I] | 503 retry delay pending (1 s), `job.pause` | Pause observed within 250 ms; `job.resume` continues from committed offset |
| T-FR12-AC5 | [I] | Server always resets; job left for 10 retries; then pause; separate: queue `retryCap` bounds error re-runs | Transient retries continue past 8 attempts until paused; queue auto-retry obeys `retryCap` (FR-26) |
| T-FR12-AC6 | [U]/[P] | Fake clock: server accepts and never sends a head; server sends head then stalls the body; a connection with 3 consecutive failures | Attempt aborted at 30 s ±0.5 s and retried; body stall aborted at 30 s ±0.5 s and retried; from the 3rd consecutive failure the idle limit is 90 s ±0.5 s |

### FR-13 — Speed limit (v1.0) — per-job ceiling, no shared bucket

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR13-AC1 | [BM]/[I] | Loopback 1 Gbps, global `speed_cap_bps=512000`, three active jobs, 35 s (5 s warm-up + 30 s) | Each job averages 512 KB/s ±10 %; no job's 1 s window > 512 000 + 65 536 B; aggregate may be up to 3 × 512 KB/s |
| T-FR13-AC2 | [BM]/[I] | Global 1 MB/s; job A cap 100 KB/s; other jobs uncapped | A averages 100 KB/s ±10 %; each other job averages ≤ 1 MB/s ±10 % and > 100 KB/s |
| T-FR13-AC3 | [U]/[I] | `effective_cap_bps` table; `Limiter.pace` with fixed clock; `job.set_limits` cap on a running job; clear it; pause/resume with `speedCapBps` kept | null = unlimited; change ≤ 1 s; clear restores full speed ≤ 1 s; `speedCapBps` survives pause/resume |
| T-FR13-AC4 | [BM]/[I] | Two or three capped jobs; pause one; separately remove one | Remaining jobs' average rates unchanged (±10 % vs before) |

### FR-14 — Assembly and finalization (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR14-AC1 | [I] | 64 MiB, 16 segments, complete; SHA-256 + temp dir | SHA-256 equal; no `part-*`, no `job.bloodpart` in the temp dir |
| T-FR14-AC2 | [I] | Destination exists; (a) completes, (b) cancelled mid-run, (c) server 404 mid-run | Old file intact until the final rename (content/mtime watched); (b)/(c) byte-identical to old; (a) replaced atomically with complete new content |
| T-FR14-AC3 | [U]/[I] | `sim-disk` free space below required at run start: fresh job; resumed job; same-volume multi-segment needs `2*total − total_done`, single segment `total − total_done`, other volume per `engine-spec §3.3.7` | Fresh: `error` `no_space`, no part file and no job dir created; resumed: `error` `no_space`, existing parts kept |
| T-FR14-AC4 | [U] | `sim-disk` I/O error mid-copy in `assemble`; then `job.resume` | `error` `storage`; no staging file; parts + `job.bloodpart` kept; destination unchanged; resume re-assembles with zero network requests |
| T-FR14-AC5 | [P] | Unknown-size until-close stream; temp root on the destination volume; watch for `.<name>.bloodpart-tmp` | File == body bytes; staging file never created; `part-0` renamed into place (no copy) |

### FR-15 — Job states and user actions (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR15-AC1 | [U]/[I] | Table-driven over §3.9 (8 states × 4 actions) via API and pure `can_transition`/`pause`/`resume`/`cancel`/`remove_job` | Allowed edges succeed; idempotent rows return ok with the job unchanged (P15); every other source state → `E_STATE`, `data.state` = current state |
| T-FR15-AC2 | [I] | 32 MiB ranged download; `job.pause` at ~30 %; sample state/connections/part sizes; `job.resume` | State `paused` within 250 ms + ≤ one in-flight 64 KiB chunk; progress advanced by ≤ 1 chunk; no further read/write; resume continues at committed offsets; final SHA-256 equal |
| T-FR15-AC3 | [I] | `job.cancel` during download; `job.list` | `cancelled`; temp dir gone; record still listed until `job.remove` |
| T-FR15-AC4 | [I] | `job.remove` complete with `deleteFile:false` then `true`; on a downloading job | File kept / deleted; downloading → `E_STATE` |
| T-FR15-AC5 | [U]/[I] | 404 job → `error`; check `error`; `job.resume` | `error != null` iff `state=="error"`; resume → `queued`, `error` null, `attempts = 0` |

### FR-16 — HTTP redirects (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR16-AC1 | [P] | Chain 302 → 301 → 307 → 200 (and → 206 for a ranged request); final has `Content-Disposition: filename="z.bin"` | Final resource downloaded; `job.url` = final URL; filename from final rules; `origin_url` unchanged |
| T-FR16-AC2 | [P] | 11-redirect chain; 302 without `Location` served for 6+ attempts; then pause | 11th redirect → `error` `protocol`; missing `Location` retried with FR-12 delays (1, 2, 4, 8, 16, 32 s), job never becomes terminal by itself; pause ends it |
| T-FR16-AC3 | [P] | Same-origin and cross-origin redirect (host; separately port; separately scheme) with `Authorization` + `Cookie` | Cross-origin: neither header on the new origin, also on later segment requests; same-origin: both present |
| T-FR16-AC4 | [P] | `Location: /files/a.zip` and `Location: ../b.zip` from `/x/y/` | Resolve per RFC 3986 §5 (path seen on the fired request) |

### FR-17 — HTTP authentication and credentials (v1.0 pass-through / v1.1 challenge)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR17-AC1 | [P] | `download.add` with `Authorization: Bearer abc123`; 401 answer; 407 answer | Header unchanged on the wire; 401 → `error.code="auth"`, exactly 1 request; 407 → `error.code="http"` |
| T-FR17-AC2 | [S]/[I] | After the 401 failure scan logs, API responses, `job.bloodpart`, `state.json`, `engine.log` | Sentinel `abc123` absent everywhere (except `credentials.json`) |
| T-FR17-AC3 | [P] | Basic fixture: 401 → one retry with `Basic` → 200; wrong password → one retry → `error` `auth`; Digest stale nonce → one retry with new nonce → 200 | DEFERRED (v1.1) |

### FR-18 — Response parsing, framing, filename, status mapping (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR18-AC1 | [U]/[P] | `classify`/`parse_head` fixture for every status in the AC (200, 206, 206 w/o Content-Range, 301/302/303/307/308, 401, 407, 416, 408, 429, 500, 503, 403, 404, 410) | Each maps to the `engine-spec §2.3` outcome; 206 w/o Content-Range → malformed |
| T-FR18-AC2 | [U]/[P] | Content-Length exact; chunked with extensions + trailers; until-close; body shorter than Content-Length; 101 headers; head > 64 KiB | Exact bytes; truncated → `BodyTruncated`; >100 headers → `TooManyHeaders`; >64 KiB → `HeadersTooLarge`; RSS bounded |
| T-FR18-AC3 | [U] | `filename*=UTF-8''%E2%82%AC.txt` → `€.txt`; invalid `filename*` → `filename`; `../../etc/passwd` → `.._.._etc_passwd`; `CON.txt` → `_CON.txt`; 300-byte name; trailing dots/spaces; control chars | Outputs per `engine-spec §1.5`; truncation ≤ 255 bytes keeping ≤ 16-byte extension |
| T-FR18-AC4 | [S]/[I] | Error messages, run logs, `engine.log`, API responses after requests with `Authorization`, `Cookie`, `Proxy-Authorization` sentinels | No header value appears anywhere |

### FR-19 — Content coding (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR19-AC1 | [U] | `encode_request` with extra headers incl. a caller `Accept-Encoding` | Exactly one `Accept-Encoding: identity`; never gzip/deflate/br/zstd |
| T-FR19-AC2 | [P] | Server answers `Content-Encoding: gzip` with gzip bytes | Stored byte-for-byte as sent; 1 connection; no `Range` in trace |
| T-FR19-AC3 | [P] | Identity rangeable 16 MiB | Grows to multiple segments and completes |

### FR-20 — HTTPS and TLS (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR20-AC1 | [P] | `mock-tls`: self-signed, expired, wrong hostname; plaintext listener on the same host; run ≥ 5 s then pause/cancel | Each attempt fails at the handshake: the test TLS server records a handshake attempt and receives 0 HTTP request bytes; 0 bytes saved; job stays `connecting`/`downloading` (never `complete`, never `error`); the server's attempt log follows FR-12 AC1 backoff (1, 2, 4, 8, 16, 32 s ±10 %); no plain-HTTP request; pause/cancel ends the retries |
| T-FR20-AC2 | [P] | TLS 1.2-only server; TLS 1.3 server; `http://` URL | Both TLS servers complete; plain http completes without TLS |
| T-FR20-AC3 | [P]/[U] | Capture ClientHello ALPN list; inspect first bytes after handshake | ALPN only `http/1.1`; no `PRI * HTTP/2.0` preface |
| T-FR20-AC4 | [P] | TLS failure fixture (handshake reset / stall); watch job state, attempts, part files | Job never set to `error` by the TLS failure itself; attempts counter increases; no `part-*` receives bytes |

### FR-21 — Proxy support (v1.1)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR21-AC1 | [P] | DEFERRED (v1.1): mock HTTP proxy; http and https URLs; bypass-listed host | `GET http://host/path` and `CONNECT host:443`; bypass host goes direct |
| T-FR21-AC2 | [P] | DEFERRED: wrong proxy credentials; unreachable proxy | `auth`; `network` after FR-12 retries, no direct request |
| T-FR21-AC3 | [E] | v1.0: select each proxy mode + fields in Settings, restart UI/engine, reopen | **BLOCKED — G-26** (intra-FRD contradiction): FR-21 AC3 (v1.0) requires the selected mode and fields to persist across restart, but FR-49 (1520-1521, 1552-1556) and ui-spec §2.6 (234) make the proxy fields pending-v1.1 disabled and not saveable. Under the FRD's FR-49 reading: controls are disabled and nothing can be selected or saved (test asserts disabled + pending note). Under FR-21 AC3: round-trip persistence of `proxy.*` shell prefs |

### FR-22 — FTP (v1.1)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR22-AC1 | [P] | DEFERRED: fixture FTP server; full download; pause + resume | Matches source; resume via `REST` at committed offset; matches source |
| T-FR22-AC2 | [P] | DEFERRED: server without `SIZE`; server refusing `PASV` | Unknown-size single stream completes at EOF; `PORT` fallback completes |
| T-FR22-AC3 | [P] | DEFERRED: 530; 550 | `error` `auth`; `error` `protocol` |
| T-FR22-AC4 | [P] | DEFERRED: `SIZE` smaller than bytes received | `error` `protocol` |

### FR-23 — HLS (v1.1)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR23-AC1 | [P] | DEFERRED: `vod20.m3u8` with `seg-0.ts` … `seg-19.ts` | Output SHA-256 == concatenation of the 20 segments in sequence order; `bytesTotal` == sum of the 20 segment lengths |
| T-FR23-AC2 | [P] | DEFERRED: `EXT-X-BYTERANGE`, `EXT-X-MAP`, `EXT-X-DISCONTINUITY` fixtures | Byte-range offset/length honoured; map downloaded once and prepended; discontinuity concatenates in order |
| T-FR23-AC3 | [P] | DEFERRED: no `EXT-X-ENDLIST`; `EXT-X-KEY:METHOD=AES-128` | Both → `error` `unsupported` immediately, message names the reason; no partial output |
| T-FR23-AC4 | [P] | DEFERRED: segment 5 returns 404; then fix the server and `job.resume` | `error` `http` at once, no retry (404 is permanent); segments 0–4 stay committed in their part files; `job.resume` downloads only the missing segments (no re-download of 0–4) |
| T-FR23-AC5 | [P] | DEFERRED: master with `BANDWIDTH` 500000 / 2000000 / 800000 | Picks 2000000 and downloads its media playlist |

### FR-24 — DASH (v1.1)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR24-AC1 | [P] | DEFERRED: SegmentTemplate (`$Number$` + width, `$Time$`), SegmentList, SegmentBase fixtures | Expected URL list; byte-identical init + media concatenation |
| T-FR24-AC2 | [P] | DEFERRED: audio-only MPD; MPD with video + audio representations | Audio-only → one `<name>.m4a`; video + audio → one `<name>.mp4` from the highest-bandwidth video representation, no second output |
| T-FR24-AC3 | [P] | DEFERRED: `ContentProtection` MPD; multi-Period MPD | Both → `error` `unsupported`; no partial output |
| T-FR24-AC4 | [P] | DEFERRED: relative `BaseURL` / media URLs | Resolve against the MPD URL |

### FR-25 — Media detection and classification (v1.0 reporting / v1.1 engine)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR25-AC1 | [I] | (a) `media.found` twice with same `(url, pageUrl)` in one run; (b) push `MEDIA_TABLE_MAX` (512) distinct entries, then re-report the oldest; (c) restart engine, then `media.found` for the first entry of the previous run | (a) same `mediaId`; (b) dropped entry → a new id (≠ the old one); (c) after restart the table is empty and the first call returns `m1` again — ids are `m<decimal>` from a session counter restarting at 1, valid only for the current run (not persisted, never compared across restarts) |
| T-FR25-AC2 | [P] | `media.found` with `kind:"hls"`, `.m3u8` URL; then `kind:"bogus"` | First accepted (`mediaId`); second → `E_INVALID_PARAM`, `data.field="kind"` |
| T-FR25-AC3 | [P] | DEFERRED: the 15 vectors of FR-25 AC3 (table-driven) | Each row's kind: (1) `/a.m3u8` → hls; (2) `application/vnd.apple.mpegurl` → hls; (3) `/a.m3u8?token=x` → hls; (4) `/a.mpd` → dash; (5) `application/dash+xml` → dash; (6) `video/mp4` → media; (7) `audio/mpeg` → media; (8) `/a.mp4` + octet-stream → media; (9) `/a.ts` + `video/mp2t` → media; (10) `/a.webm` + octet-stream → media; (11) `/a.m3u8` + `text/html` → other; (12) `/a.zip` → other; (13) `/a.pdf` → other; (14) `/img.png` → other; (15) `/page?file=a.m3u8` + `text/html` → other |
| T-FR25-AC4 | [P] | DEFERRED: add `.m3u8` / `.mpd` manifest URL | Stream job; `bytesDone` = committed segment bytes, `bytesTotal` = sum of known lengths or null; segment plan in `job.details.segments` |

### FR-26 — Queues and the download pump (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR26-AC1 | [I] | Queue, concurrency 2, 5 jobs (4 MiB ranged each); sample states; let one finish | Exactly 2 jobs are running (`connecting`, `downloading` or `assembling`; an `assembling` job holds a slot) at any time; `running` never > 2; next starts within 1 s of a completion |
| T-FR26-AC2 | [I] | Queue, concurrency 1: job A fails (404), job B queued; fake clock; then `retryCap=2` | A → `error`, moved to end, B starts; A re-run exactly 30 s later. `retryCap=2`: retried once (attempts 1 < 2); after the second failure attempts = 2, no third run, stays `error` |
| T-FR26-AC3 | [I] | Queue Q: two downloading jobs + one user-paused job + one assembling job; `queue.stop` Q; `queue.start` Q | connecting/downloading → `paused` within 1 s (`pauseOrigin = queue_stop`); assembling finishes; `queue.start` resumes queue-paused (and quota-paused) jobs; user-paused stays `paused` |
| T-FR26-AC4 | [I] | User queue Q with queued + error jobs; `queue.remove` Q; `queue.remove` Main; check files | Jobs move to Main in order; Main → `E_INVALID_PARAM` `field:"queue"`; no job record or file deleted |
| T-FR26-AC5 | [I] | `download.add {start:false}`; `download.add {start:true}`; `queue.add_job` to another queue; restart engine | `start:false` appends without activating; `start:true` activates and inserts at index 0; move appends at target's end; order and membership persist across restart (no reorder API exists — out of v1.0 by design) |

### FR-27 — Scheduler (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR27-AC1 | [U] | `due` table with fake clock: weekday mask; `one_time` date; `repeat_minutes=30` between start and stop | Fires only on selected days; one-time fires only on its date then `enabledStart=false`; repeats every 30 min strictly between start and stop |
| T-FR27-AC2 | [U] | Same `now_key` twice; restart with persisted `fireLogs`; stop+start minute | Second evaluation → `None`; persisted log still blocks; stop returned before start |
| T-FR27-AC3 | [I] | Fake clock at start minute with queued jobs; at stop minute with downloading jobs | Start activates queue and jobs start; stop pauses active jobs |
| T-FR27-AC4 | [I] | New-queue defaults; `queue.set_schedule` with `startMinute:1440`, `days:255`, `repeatMinutes:3`, `oneTime:"2026-02-30"`, `stopMinute:-1`, `retryCap:1001` | Defaults off/off/1380/450/127/null/0/null; each invalid → `E_INVALID_PARAM`, `data.field="schedule.<field>"` |
| T-FR27-AC5 | [I]/[U] | Queue with both triggers disabled; 48 h fake clock | Never starts by itself |

### FR-28 — Traffic quota (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR28-AC1 | [I] | Fake clock: quota enabled, 50 MB, 6 h; 100 MB job: (a) active queue, (b) inactive queue | Stops after 50 MB ± 64 KiB; (a) `queued`, (b) `paused` with `pauseOrigin = quota`; no active connection; resumes automatically after the window rolls |
| T-FR28-AC2 | [I] | While exceeded: add a new job; queue a job; roll the window | Nothing starts while exceeded; both start after the roll |
| T-FR28-AC3 | [I] | Stop/restart engine mid-window; quota disabled default | Meter persists; disabled quota never blocks |
| T-FR28-AC4 | [U]/[I] | `QuotaMeter` unit table (add/used/exceeded, roll-off, clock step back, window change resets); compare `quota.status.usedBytes` | `usedBytes` == Σ committed progress deltas inside the window |

### FR-29 — Categories (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR29-AC1 | [I] | Fresh data dir → `category.list` | Archives, Documents, Audio, Programs, Video, Other; `builtin=true`; folders `<downloads>\BloodIDM\<name>`; extensions per `engine-spec §4.4` |
| T-FR29-AC2 | [U]/[I] | `assign_category` table: `x.mp4` → Video; `x.pdf` → Documents; `x.xyz` → Other; site-restricted hit/miss; two matching categories | Results as listed; site list gates; first match in list order wins |
| T-FR29-AC3 | [I] | `category.add`/`update`/`remove`, restart; remove builtin; remove user category with an existing job | Round-trips and survives restart; builtin → `E_INVALID_PARAM` `field:"name"`; user-category removal leaves jobs' folders/files |
| T-FR29-AC4 | [I] | Add job in category C; edit C's folder; `job.details` | Job's category/folder unchanged (snapshot at add time) |

### FR-30 — Target naming, conflicts, duplicate addresses (v1.0: duplicate URL, atomic replace / v1.1: conflict policy)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR30-AC1 | [I] | Existing `a.zip` at destination: (a) successful download of `a.zip`, (b) failed (404) download, (c) cancelled download | (a) replaced atomically — complete new content, never a partial file, old intact until the final rename; (b)+(c) old `a.zip` byte-identical |
| T-FR30-AC2 | [I]/[E] | Add same canonical URL (case / default port / fragment differ) while first is active; again after complete or cancelled; engine-level replacement: `job.cancel` the existing job then `download.add` again; UI dialog: Resume existing item (on a paused/error existing job); check numbered copy / Overwrite | Active → `E_DUPLICATE` with `data.jobId`; after complete/cancelled (or after `job.cancel`) the add succeeds; UI Resume selects the existing job and resumes it when paused/error, adds nothing; Save as numbered copy and Overwrite existing file are disabled with the note `Not enforced yet (engine conflict policy pending)`; no API call creates a second job for an active duplicate URL (D-1; ui-spec §2.2 conflicts — G-02/G-06) |
| T-FR30-AC3 | [U]/[I] | Names `..`, `a/b`, `a\b`, `CON`, `NUL.txt`, `..\..\x` as `filename` in `download.add` and in `Content-Disposition`; watch the filesystem during the run | Sanitized per FR-18 before any write; destination always inside the job folder |
| T-FR30-AC4 | [I]/[E] | DEFERRED (v1.1): numbered-copy mode; explicit Overwrite conflict choice in `download.add` allowing a second job for an active duplicate URL; "Ask" default; remembered choice | `a (1).zip`, `a (2).zip`; Overwrite choice adds the job; Ask opens the dialog; remembered choice applied |
| T-FR30-AC5 | [U]/[I] | DEFERRED (v1.1): destination through conflict-policy input | Single sanitized file name inside the job folder |

### FR-31 — State store layout and atomicity (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR31-AC1 | [I] | Create jobs, queues, categories, settings; clean restart; compare snapshots; remove a job and add another | All identical; ids not reused (`nextJobId` never decreases) |
| T-FR31-AC2 | [I] | Kill loop during `state.json` / `job.bloodpart` writes (C9) | Only old or new valid JSON observed |
| T-FR31-AC3 | [S]/[I] | Job with `Authorization` and `Cookie: sentinel=…`; scan `job.bloodpart`, `state.json`, `engine.log`, `credentials.json`; check DACL | First three clean; `credentials.json` holds the value, current-user-only ACL |
| T-FR31-AC4 | [I] | Start a second engine while one is live; then kill -9 (stale descriptor, dead pid) and start | Second: exit code 3 (`EXIT_ALREADY_RUNNING`), stderr exactly one line `Blood IDM is already running (pid <pid>)`, no new port bound, `api.json` not rewritten, `state.json` unchanged (hash); after a crash the next start proceeds normally and replaces `api.json` |
| T-FR31-AC5 | [U]/[I] | `job.bloodpart` with `"version": 2`; structurally invalid `.bloodpart` | Recovered per `engine-spec §5.3.3`: parts cleared, file removed best-effort, job restarts from zero, no crash; `engine.log` line `refused <path> <reason>` |

### FR-32 — Crash recovery (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR32-AC1 | [I] | C1: 1 GiB download; TerminateProcess at 25 / 50 / 75 %; restart; `job.resume` | Listed `paused` (`pauseOrigin` queue_stop); progress ≥ last saved; resume SHA-256 equal; per segment re-fetch ≤ 64 KiB beyond committed; no URL re-entry |
| T-FR32-AC2 | [I] | C2 truncate one `part-n`; C3 extend one `part-n` beyond recorded | Truncated: only that segment continues from the new length; extended: truncated back on load |
| T-FR32-AC3 | [I] | C4 corrupt one `.bloodpart` (bad JSON / version / jobId / tiling / missing part with done>0); C5 corrupt `state.json` | C4: only that job restarts from zero, others unaffected. C5: quarantined as `state.json.corrupt-<unix>`, `engine.log` line `quarantined <path> -> <new path>`; `.bloodpart` jobs re-listed with original ids from directory names; `nextJobId` = highest known id + 1; adding a job never reuses an id |
| T-FR32-AC4 | [I] | C6: orphan folder under temp root; start engine; inspect `engine.log` and any API | Exactly one `orphan <path>` line per orphan folder (`<path>` absolute under temp root); folder not deleted; no API/UI removal exists |
| T-FR32-AC5 | [I] | C7: kill between the final rename and the `state.json` save; unrelated file next to it | Job loads `paused`, restarts from zero; unrelated file unchanged; destination not corrupted |

### FR-33 — Settings store and defaults (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR33-AC1 | [U]/[I] | Table over every catalogue key (`engine-spec §4.5`): default, min, max, wrong type, out-of-range; `settings.get` with an unknown key | Defaults/bounds per table; `settings.set` invalid → `E_INVALID_PARAM`, `data.field="values.<key>"`; `settings.get` unknown key → `data.field="<key>"` |
| T-FR33-AC2 | [I] | `settings.set` one valid + one invalid key; valid batch; restart | First: nothing applied; valid batch applied and survives restart |
| T-FR33-AC3 | [I] | `settings.get {}` | Exactly `capture.file_types` and `capture.excluded_sites` |
| T-FR33-AC4 | [U]/[I] | (a) `state.json` with one settings key absent (C10); (b) `state.json` with a wrong-typed or out-of-range settings value; (c) corrupt JSON | (a) key gets its catalogue default on load, index not quarantined; (b)+(c) whole index quarantined as `state.json.corrupt-<unix>`, `engine.log` line `quarantined <path> -> <new path>`, defaults seeded, engine keeps running — no partial or per-section recovery |

### FR-34 — Local API transport and descriptor (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR34-AC1 | [P] | §3.10 rows for `/rpc`: valid call; `-32700`; batch array; missing `id`; wrong `jsonrpc`; `-32601`; `params` array → `-32602`; every `-32000` + `data.code`; `Content-Type: text/plain` → HTTP 200 with `-32600` and nothing dispatched; `POST /other` → 404; `GET /rpc` → 405; 2 MiB + 1 body → 413 with `-32600` body; batch/no `id` → `-32600`; request line > 8192 bytes → rejected (400) | Every row matches `engine-spec §6.4` / §6.1; other JSON-RPC responses HTTP 200 |
| T-FR34-AC2 | [I] | Connect to the LAN address :port; inspect listening sockets; check outbound connections | LAN connect fails; listener `127.0.0.1` only; no outbound connection from the API |
| T-FR34-AC3 | [I] | While running read `api.json` (fields, token `^[0-9a-f]{64}$`, port, live pid); clean exit; kill -9 then restart | Exactly 4 fields; port accepts; file gone after clean exit; stale file replaced at next start with a new token |
| T-FR34-AC4 | [I] | `download.add` against a blackhole server | Returns `{jobId}` within 30 s; transfer runs in background; every method < 30 s |
| T-FR34-AC5 | [P] | Same listener: `GET /ui/index.html`; `GET /ui/../api.json`; `GET /ui/%2e%2e/api.json`; `GET /ui/nope`; `POST /ui/index.html`; `GET /ui` and `GET /ui/`; `POST /rpc` response headers | `GET /ui/index.html` → 200 without any token, with the CSP header; both traversal paths → 404; `GET /ui/nope` → 404; `POST /ui/index.html` → 405; `/ui` and `/ui/` → 200 serving `index.html`; no CORS header on either route |

### FR-35 — Local API token auth and origin guard (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR35-AC1 | [P] | No token; wrong token; token from a previous run; then `job.list` | Each → 401, body `{"jsonrpc":"2.0","id":null,"error":{"code":-32001,"message":"unauthorized"}}`; no state change |
| T-FR35-AC2 | [P] | `/rpc`: `Host: evil.example`; `Origin: http://evil.example`; `Origin: null`; `Origin: http://127.0.0.1:<other-port>`; `Origin: http://localhost:<other-port>`; `Host: 127.0.0.1:<port>` with no Origin / with `Origin: http://127.0.0.1:<port>` / with `Origin: http://localhost:<port>`. `/ui/…`: `Host: evil.example` (403); correct Host with no Origin (200) | 403 for `evil.example` Host on either route and for the five non-accepted origins; 200/accepted for no Origin (NMH), `http://127.0.0.1:<port>` (the `/ui/` page), `http://localhost:<port>` |
| T-FR35-AC3 | [P]/[B] | Response headers; `fetch` from an `http://evil.example` page to the API | No `Access-Control-Allow-*`; browser cannot read a response |
| T-FR35-AC4 | [S]/[I] | Scan responses, errors, `engine.log`, console for the token; check `api.json` DACL; compare tokens across two starts | Token absent; owner-only DACL; tokens differ |
| T-FR35-AC5 | [U]/[R]/[P] | Unit: `token_matches` equal, one byte different (position 0 and 63), 63 chars, 65 chars, uppercase hex, non-hex; HTTP: those Bearer values → 401; review the XOR loop | `true` only for equal valid tokens; malformed → 401; review confirms all 64 positions are XORed with no early exit (`engine-spec §6.8`) |

### FR-36 — Local API method set (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR36-AC1 | [I] | Contract test per method in `engine-spec §6.5.2` + `§6.5.3`: happy path and every listed error row | All pass; unknown method → `-32601` |
| T-FR36-AC2 | [I] | `download.batch` 3 items, middle invalid; 201 items | 3 results, same order; item 2 `ok:false` with `code` + `message` only; items 1, 3 created; 201 → `E_TOO_LARGE` `field:"items"` `limit:200` |
| T-FR36-AC3 | [I] | `job.list` id order; unknown `queue`/`state` filters; `job.details` vs its `segments` | Id order; unknown filter → `[]`; segments match the plan |
| T-FR36-AC4 | [I] | `job.remove` complete `deleteFile` true/false; on a downloading job; `job.set_limits` bad `speedCapBps` / `maxConnections` | File deleted / kept; `E_STATE`; `E_INVALID_PARAM` `field` = offending key |
| T-FR36-AC5 | [I] | Every mutating call; kill engine right after the answer and restart; inspect returned `Job` | Change present after restart; `Job` has exactly 8 keys: `id, state, url, filename, bytesTotal, bytesDone, speedBps, error` |

### FR-37 — UI progress sampling (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR37-AC1 | [I] | 100 active jobs; poll `job.list` at 10 Hz for 10 s | 100 `Job` objects; p95 service time ≤ 50 ms; ids neither lost nor duplicated |
| T-FR37-AC2 | [I] | Long ranged job against a slow `mock-http`; poll `job.list` at 10 Hz for 5 s; compare with `job.details` for the same job; fixed-clock seam `transfer.run` `Sink<Progress>` (`engine-spec §3.6`) | ≥ 4 distinct `bytesDone` values per second; `bytesDone` never decreases; `bytesDone`/`speedBps` from `job.list` equal those from `job.details` |
| T-FR37-AC3 | [I] | Idle poll (nothing changing); then pause/complete/error a job | Idle poll mutates nothing; new state visible on the next poll (≤ 1 s) |
| T-FR37-AC4 | [E] | Network trace of the UI over 10 s | Only requests to `127.0.0.1:<port>` (`/rpc`, `/ui/…`) |

### FR-38 — NMH installation, manifests, stdio framing (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR38-AC1 | [B]/[I] | B1–B4; read both manifests and registry export; `connectNative("com.bloodidm.nmh")` → `hello` | `hello` round-trips; manifests == `nmh-protocol §13.2/§13.3`; keys == `§13.4` (64-bit view, HKCU per-user) |
| T-FR38-AC2 | [I] | `nmh-pipe`: declared length 1 048 577 (header only, no payload); 0-byte; 1-byte; normal frames | > 1 MiB: exit 0 within 2 s without waiting for payload; 0/1 byte: §3.1 bad-message handling; stdout only length-prefixed valid JSON frames |
| T-FR38-AC3 | [I] | argv: wrong extension id; wrong add-on id; no positional arg; Chrome shape with `--parent-window=123` | Foreign → exit 2, empty stdout; `--parent-window` ignored, valid shape accepted |
| T-FR38-AC4 | [M]/[I] | Uninstall; export registry; list manifests; check Edge/Opera keys | Both manifests + both keys gone; no Edge/Opera key ever written |

### FR-39 — NMH protocol v1 (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR39-AC1 | [P] | Contract test per method (`hello`, `ping`, `download.add`, `download.batch`, `media.found`, `job.status`, `job.pause`, `job.resume`, `job.cancel`, `settings.get`, `settings.set`) against `mock-engine`; two requests answered out of order; duplicate replacement recipe (`job.cancel` + `download.add`, `nmh-protocol §6.4`) | Happy path + each error row (`nmh-protocol §9.1`); `id` echoed verbatim; correlation by `id` works out of order; `E_DUPLICATE` then `job.cancel {jobId}` then same `download.add` → `{jobId}` |
| T-FR39-AC2 | [FZ] | Matrix F1–F6 (10 000 frames) via `nmh-pipe` | No host crash; stdout only valid frames; F1/F4 → port closed, exit 0; F2/F3/F5/F6 → documented error, port stays open |
| T-FR39-AC3 | [P] | 8 193-char URL; 65 headers; 4 097-B header value; 501 cookies; 201 batch items; 65 settings keys; 17 in-flight requests against a stalled `mock-engine` | `E_TOO_LARGE` / `E_INVALID_PARAM` with the right `data.field` (+ `limit`); 17th in-flight → `E_BUSY` |
| T-FR39-AC4 | [P]/[S] | Drive every method with cookie/Authorization sentinels against a running engine; scan all host messages and events | Token, cookie value and Authorization value absent from every response, error and event |
| T-FR39-AC5 | [P] | Request before `hello`; duplicate `hello`; proper `hello` with engine up and down | `E_HANDSHAKE` for the first two; `hello` result has `protocol:1`, `host`, `engine.status` ready/unavailable |
| T-FR39-AC6 | [P] | After `hello`: create job on port P; change state and progress; create 51 jobs; job on another port P2; close P | State change emitted immediately (≤ 1 s); progress-only ≤ 1 event per job per 1000 ms; only the 50 most recent non-terminal jobs of P watched (job 1 silent); no event before the `hello` response; events have no `id`; P2's job produces no event on P; after P closes the engine keeps running the job |

### FR-40 — NMH ↔ engine bridge (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR40-AC1 | [I] | Engine stopped: `hello`, `ping`, `download.add`; start engine; `download.add` again on the same port | `hello` ok with `engine.status:"unavailable"`, `version:null`; `ping` → `{"engine":"unavailable"}`; `download.add` → `E_ENGINE_UNAVAILABLE`; after engine start the call succeeds without reopening the port |
| T-FR40-AC2 | [I] | Restart engine (new token, new port); next call on the same port; replay old token against the new engine | Call succeeds by re-reading `api.json`; old token → 401 |
| T-FR40-AC3 | [P] | `mock-engine` records every request | `Authorization: Bearer <token>` on every call; method/params match `nmh-protocol §10.4`; no method outside it; no pipelining on one connection; the NMH never requests `/ui/…` |
| T-FR40-AC4 | [P] | System proxy configured pointing at a capturing proxy; run NMH calls | No connection to the proxy or any host other than `127.0.0.1:<port>` |

### FR-41 — Browser download takeover (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR41-AC1 | [B] | B2 and B4: click a file link on the fixture site (with cookies) | Engine job with same URL + page cookies + referer + UA; browser download cancelled; file lands in the category folder |
| T-FR41-AC2 | [B] | Engine stopped: click link. Engine killed mid-hand-off (3 s timeout and error paths): click link | Stopped: browser download completes normally, no takeover. Killed: browser download resumes and completes |
| T-FR41-AC3 | [B] | Click `blob:` and `data:` links; link to `http://127.0.0.1:8000/f`, `http://localhost/f` | Never handed off (no `download.add` seen by the NMH); browser completes them |
| T-FR41-AC4 | [B] | Click the same active URL twice | Browser download cancelled; existing job id shown; only one job exists |

### FR-42 — Context menus and batch link download (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR42-AC1 | [B] | Fixture page: right-click link, image, video element, selected text with URLs, page | `download.add` (or batch) payloads contain URL, referer = page URL, cookies for the URL host, suggested name where present |
| T-FR42-AC2 | [B] | Page with 50 links (with duplicates); page with 300 links | 50 links → 50 results in order after dedupe; 300 links → confirm list shows the first 200 and the text `showing first 200 of 300`; confirming sends one `download.batch` with 200 items, 200 per-item results; remaining 100 not sent |
| T-FR42-AC3 | [B] | `javascript:`, `mailto:`, `ftp:` links; page with 0 links | Never sent; empty message, nothing sent |
| T-FR42-AC4 | [B] | Batch with one invalid URL among valid ones | Other jobs created; per-item results returned |

### FR-43 — Page media detection and toolbar popup (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR43-AC1 | [B] | Fixture page with `<video>`, `<audio>`, a fetched `.m3u8`, an `.mpd` | Badge 3 for the first page (video, audio, hls); `.mpd` reported as dash; `media.found` seen at the engine |
| T-FR43-AC2 | [B] | Popup: Download; Copy URL | Job with entry URL, referer, cookies; clipboard equals the exact URL |
| T-FR43-AC3 | [B] | Same URL twice in a tab; navigate the tab | Listed once; candidates reset on navigation |
| T-FR43-AC4 | [S]/[B] | Static scan: `world: "MAIN"` content scripts, `<script>` insertion; B2 and B4 fixture run | No page-world injected script found; detection works from DOM + response observation in both browsers |

### FR-44 — Extension lifecycle, permissions, builds (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR44-AC1 | [I]/[M]/[B] | `pnpm --dir ext test && pnpm --dir ext lint`; load both manifests on min + current browsers; store lints (external, release checklist) | Commands pass; zero load warnings; store lints clean |
| T-FR44-AC2 | [B] | Let the Chrome service worker go idle, then create a download | Worker wakes and takeover completes |
| T-FR44-AC3 | [M]/[S] | Review manifest permissions against features used | No permission unused; host permissions only all-sites interception |
| T-FR44-AC4 | [S] | Inspect CSP; static scan for token / engine URL / eval / remote script | `script-src 'self'`; no `eval`, no remote script; no token; no engine URL/port |

### FR-45 — Extension security boundary (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR45-AC1 | [S]/[B] | Scan extension files for token/port; inspect content-script APIs; send bad-schema message from content script to background | No token/port; no `connectNative` reachable from the content script; unknown type/bad schema rejected |
| T-FR45-AC2 | [B] | Download from host A with cookies for host A and host B | `download.add.cookies` contains only host A's cookies |
| T-FR45-AC3 | [B] | Click links to `http://192.168.1.10/x.zip`, `http://127.0.0.1:8000/f`, `http://localhost/f`, `http://[::1]/f`, `file:///C:/x`; type the first into the Add URL dialog | None handed off (browser handles); Add URL dialog → engine job created |
| T-FR45-AC4 | [S] | Search extension for blocking `webRequest` header-rewrite listeners | None present |

### FR-46 — Six screens and their actions (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR46-AC1 | [E] | Walk all six screens against a seeded engine; map every engine action (`engine-spec §6.5`) to a UI control; read the Add URL dialog, Categories and duplicate dialog fields | Six screens with the content, fields and actions of `ui-spec §2` as restated in FR-46: Completed lists `complete` + `cancelled` records; Categories has no remember-last-path switch / item count; Scheduler has no leave-queue toggle, completion-action controls pending; every engine action reachable by pointer and keyboard; Add URL has no save-folder, username/password or description field |
| T-FR46-AC2 | [E] | Per screen force: slow first response (> 150 ms), empty data, API error, 3 consecutive failed polls / engine stopped | Skeleton after 150 ms with `aria-busy="true"`; empty state; error panel + Retry; offline banner after 3 failed polls, reconnect 1→10 s, manual Retry, `role="status"` |
| T-FR46-AC3 | [E] | Playwright flow: Add URL → starts → pause → resume → complete → toast → Open folder; search/sort/filter; Dashboard quick actions | Each step visible; toast has Open / Open folder; rows match query and sort; Pause all / Resume all / Stop all map per P9 (`ui-spec §2.1`) |
| T-FR46-AC4 | [E] | Make `settings.set` reject a value; make a job fail with a long error message (> 400 chars) | Control rolls back + error toast; inline row/field error text is the first 80 characters + `…`; full `error.message` verbatim in the inspector and `title`; error toast shows up to 300 characters + `…` (D-2; ui-spec §3/§4 conflict — G-13) |
| T-FR46-AC5 | [E] | Change quota and schedule on the engine side; reload screens | Dashboard quota bar (`usedBytes`/`limitBytes`) and Scheduler cards equal engine `quota.status` and queue/schedule state; no invented values |

### FR-47 — Item states, progress and inspector (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR47-AC1 | [E] | Drive the engine through queued, connecting, downloading, paused, assembling, complete, error, cancelled; sample rows and action buttons | Badge glyph + text, progress behaviour and enabled action set within 1 s: queued (sub-label Waiting for queue slot / Stopped; Start = `queue.start` on its queue, Pause, Cancel, Move to queue…, Properties), Downloading (Connecting / Downloading / Finishing parts; Pause, Cancel, Properties), Paused (Resume, Cancel, Move to queue…, Properties), Complete (Open file, Open folder, Re-download, Properties, Remove), Error (Retry = `job.resume`, Remove, Properties), Cancelled on Completed (Remove); Pause and Cancel disabled/`aria-disabled` while wire state is `assembling`; no item "Stop"; no state not reported by the engine |
| T-FR47-AC2 | [E] | Known-size job at 50 %; unknown-size job | `aria-valuenow` integer 0–100, refreshed at most 1 Hz, equals engine percentage; unknown size → indeterminate bar, `aria-valuetext="size unknown"` |
| T-FR47-AC3 | [E] | Inspector on a multi-segment job; on a range-refused job (server ignores `Range`) | Segment list equals `job.details.segments` (count, ranges, progress); the range-refused job shows the inline notice that the file will restart from the beginning (the data source for "range-refused" is not in `job.details` — G-24) |
| T-FR47-AC4 | [E] | Select rows; press `P` twice; press `Delete` on a complete row and on a downloading row; confirm | `P` pauses then resumes where legal; `Delete` on a terminal row → `job.remove` after confirmation; on an unfinished row → `job.cancel` after confirmation (`ui-spec §7.2`) |
| T-FR47-AC5 | [E]/[I] | Inspector: set speed cap 100 KB/s and max connections; read `job.set_limits`; clear both by blanking; pause a capped job with "Keep speed cap" off | Both values sent together in one `job.set_limits`; blank clears the field to `null`; takes effect per FR-13; with the toggle off the UI sends `speedCapBps:null` on pause |

### FR-48 — Add URL and duplicate/conflict dialogs (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR48-AC1 | [E] | Paste three valid URLs; Start now; then Add to queue with a chosen user queue; inspect dialog fields | Three jobs with auto-assigned categories; Start now → `start:true` at the head of the selected queue (default Main; queue active); Add to queue → `start:false` in the chosen queue, at its end, stopped; destination path shown read-only; no save-folder input; category select defaults to "Auto" |
| T-FR48-AC2 | [E] | One valid + one invalid line; 201 lines; then Cancel | Invalid line: inline `code` + `message` under the box, nothing created for it; the valid line still creates a job; 201 lines → inline `E_TOO_LARGE` and nothing sent; Cancel creates nothing |
| T-FR48-AC3 | [E] | Active duplicate → dialog: inspect the three choices and the "Remember this choice" checkbox; choose Resume existing item (existing job paused, then error); Cancel | Dialog shows Resume existing item / Save as numbered copy / Overwrite existing file + "Remember this choice"; only Resume is functional — selects the existing job, calls `job.resume` when it is `paused`/`error`, creates no new job; numbered copy and Overwrite are disabled and show `Not enforced yet (engine conflict policy pending)`; Cancel adds nothing; no API call creates a second job for the active URL (D-1; ui-spec §2.2 conflicts — G-02/G-06) |
| T-FR48-AC4 | [E] | Drop a URL on the window; press Ctrl+N | Dialog prefilled with the URL; Ctrl+N opens with focus in the URL box |

### FR-49 — Settings, categories, scheduler, quota screens (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR49-AC1 | [E] | Edit every active Settings field from the FR-49 list (temp folder, default connections, default speed cap, start-after-add, keep-speed-cap, per-site overrides, capture file types, capture excluded sites, appearance, 90 % quota-warning); restart; enter out-of-bounds values | Round-trips and survives restart; connections 1–16; speed cap 1–10⁹ KB/s, `0` rejected, blank → `null` (D-4); category/queue edits per AC3/AC4 (active/pending split per D-6; ui-spec §2.6 conflicts — G-07) |
| T-FR49-AC2 | [E] | Submit a bad schedule / an out-of-range speed cap (0) | Control rolled back with the engine's error message |
| T-FR49-AC3 | [E]/[I] | Edit schedule, concurrency (1–10), quota on the screen; fake-clock integration; retry cap blank / 0 / N | Schedule fires per FR-27; concurrency enforced; quota card equals `quota.status`; blank → `null`, `0` → no auto-retry, N → N attempts |
| T-FR49-AC4 | [E] | Category add/edit/delete; New queue / Delete queue | Built-ins (incl. Other) have no edit/delete action; Main has no delete action; behaviour follows FR-29 / FR-26 |
| T-FR49-AC5 | [E] | Inspect each pending field (default save folder, clipboard monitoring, proxy mode/address/port/bypass, capture-enabled toggle, completion actions) and the two non-resume duplicate-dialog choices; try to edit/save; change active shell prefs (`reduceMotion`, `glassIntensity`, `startAfterAdd`, `keepSpeedCap`, `duplicateDefault`, 90 % quota-warning) and restart | Pending fields disabled, cannot be edited/saved, visible note `Not enforced yet (v1.1)` and `data-enforcement="pending"`; the two duplicate-dialog choices show `Not enforced yet (engine conflict policy pending)`; active shell prefs persist across restart in `%LOCALAPPDATA%\BloodIDM\ui-prefs.json` via `window.bloodShell` (D-5, D-6; ui-spec §2.6 conflicts — G-04, G-05, G-07; proxy status — G-26) |

### FR-50 — Glassmorphism design system and motion (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR50-AC1 | [S] | Scan component CSS for hard-coded colours outside `tokens.css`; sample computed styles | Zero hard-coded colours; spacing, radius, blur, shadow, type, motion values from CSS variables |
| T-FR50-AC2 | [E]/[S] | Check C1 contrast script over the `ui-spec §5.3` pairs; axe-core scan on all six screens | All pairs meet 4.5:1 text / 3:1 focus-UI; `#FFFFFF` on `#E5383B` flagged large-text-only; axe zero serious/critical |
| T-FR50-AC3 | [E] | Emulate `prefers-reduced-motion: reduce`, and set Reduce motion = Always on | M4, M6 draw, M11, M12, M13 do not run; transitions complete synchronously |
| T-FR50-AC4 | [S]/[M] | Dependency scan; CSP check; asset list; logo clear-space / minimum-size measurement vs `LOGO.md` | Only vendored anime.js; no `unsafe-inline`/`unsafe-eval`; three original SVGs; logo rules met (manual measurement) |
| T-FR50-AC5 | [E] | On every screen count elements with computed `backdrop-filter` not `none` | At most 3 |

### FR-51 — Accessibility (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR51-AC1 | [E] | Keyboard-only run (`ui-spec AC-UI-6`): navigate (Alt+1..6, Tab), Ctrl+N add URL, pause/resume, delete with confirm, edit category, start/stop queue, edit settings | Every task completes with a visible focus ring at every step |
| T-FR51-AC2 | [E] | Right-click and Shift+F10 on one row, then on a multi-selection; Esc | `role="menu"` opens; only actions legal for every selected item (no item "Stop"); focus returns to the row on Esc |
| T-FR51-AC3 | [E] | axe-core scan on all six screens (same run as FR-52) | Zero serious or critical violations |
| T-FR51-AC4 | [E] | Zoom/text scale 200 %; viewport 960×600; emulate `forced-colors: active` | No content or action lost (scrolling allowed); forced colours use system colours and no blur |

### FR-52 — UI performance (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR52-AC1 | [E] | `playwright test tests/ui`, incl. `tests/ui/perf-100-items.spec.ts`: fixture API serves 100 `downloading` jobs advancing 1/10 of remaining bytes per 100 ms through the real `js/api.js` poll loop; 10 s window after 2 s warm-up | In-page rAF probe: ≥ 95 % of frame deltas ≤ 16.7 ms; `PerformanceObserver` `longtask`: none > 50 ms; dropped frames (delta > 25 ms) / total < 5 %; `document.getElementsByTagName('*').length` < 4 000; computed `backdrop-filter` ≠ `none` ≤ 3 per viewed screen (D-3; ui-spec §8.9 `DroppedFrames` conflict — G-14) |
| T-FR52-AC2 | [E] | Same run: axe scan; test report | Axe passes (FR-51 AC3); Chromium trace (`Tracing.start`, `devtools.timeline` + `disabled-by-default-devtools.timeline.frame`) for the same window attached to the report |
| T-FR52-AC3 | [E] | Same spec run once against a live engine fixture with 100 active jobs polled at 10 Hz | `job.list` p95 ≤ 50 ms and the AC1 frame thresholds hold |

### FR-53 — Clean-room provenance (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR53-AC1 | [S]/[M] | Script: every FR-01..FR-59 has ≥ 1 Source pointing to an evidence note, standard or frozen repo document | All 59 pass; no source cites vendor code or strings |
| T-FR53-AC2 | [S] | Scan release artifact strings/resources for reference-product name, paths, registry keys, icon hashes, literals | Zero hits |
| T-FR53-AC3 | [M] | Check the counsel-reviewed clean-room summary exists before PI; signed checklist for the FRD + 3 companion specs | Exists and signed (manual, pre-release) |
| T-FR53-AC4 | [S] | Inspect formats: our JSON state files, NMH JSON envelope, API JSON-RPC 2.0; installer-only registry writes | Structural match; engine writes nothing to the registry |

### FR-54 — Input validation and hardening (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR54-AC1 | [FZ] | Matrix F1–F7: 10 000 malformed NMH frames + 10 000 malformed API requests | No crash, no hang, documented code each; engine still answers `ping` |
| T-FR54-AC2 | [U]/[P] | CR/LF in a header value; headers named `Range`, `Host`, `Accept-Encoding`, `Cookie`; filename `..`, `a\b`; 300-byte name | Rejected or sanitized per `engine-spec §1.5`; no injected line in the encoded request bytes |
| T-FR54-AC3 | [I] | Path traversal in `filename`; category folder relative or `..`; temp path | Rejected (`E_INVALID_PARAM`) or confined; nothing read/written outside the chosen directory |
| T-FR54-AC4 | [FZ] | Matrix F8: 1,000 requests each with nesting depth 9, a > 1 MiB NMH frame, or a > 2 MiB API body; measure engine RSS before and after | Each rejected/closed at the bounded buffer (`MAX_HEADER_BYTES` 64 KiB, NMH 1 MiB, `API_MAX_BODY_BYTES` 2 MiB; engine-spec §6.7 inv 11); RSS after ≤ baseline + 32 MiB |

### FR-55 — Credentials, secrets, local data protection (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR55-AC1 | [S]/[I] | After an authenticated, cookie-bearing download scan `%LOCALAPPDATA%\BloodIDM\` (except `credentials.json`), `engine.log` and `logs/` for sentinels + token | Zero hits |
| T-FR55-AC2 | [I] | DACLs of `api.json` and `credentials.json`; restart and compare tokens | Current user only; token changes every start |
| T-FR55-AC3 | [P] | Pause a job that used a stored secret; resume; separately redirect it to another host | Secret re-attached on the same host; cross-host request carries none |
| T-FR55-AC4 | [I] | `job.remove {deleteFile:true}` on a complete job; on a job whose file is already deleted; watch child processes | Only the job's own destination file deleted; missing file ignored; nothing executed |

### FR-56 — Throughput target: 1 GiB over HTTPS with 16 parts (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR56-AC1 | [BM] | `tests/bench_1gb_16parts.ps1` on the reference machine: BM1 ×3 | Median wall time ≤ 30 s; 16 concurrent connections; 16 non-empty segments each ≥ 1 MiB; SHA-256 equal; log written to `logs/bench_<date>.md` |
| T-FR56-AC2 | [BM] | BM2 (`max_connections=8`) and BM3 (`=1`) | Correct output; ≤ 8 concurrent; cap 1 = single stream |
| T-FR56-AC3 | [M] | Check the log is committed under `logs/` and referenced in the PD gate report | Present and referenced |

### FR-57 — Durability target (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR57-AC1 | [BM] | BM4, BM5, BM6: pause/resume at 50 % (wait 10 s); kill/resume at 50 %; speed cap 512 KB/s; no-range server | All four pass on the reference machine; each log has start/end time, bytes transferred, segments, SHA-256 outcome |
| T-FR57-AC2 | [BM] | Kill/restart at 25 %, 50 %, 75 % | Same outcome at all three points |
| T-FR57-AC3 | [BM] | Speed-cap run (BM4) | Average 512 KB/s ±10 % over 30 s after 5 s warm-up; no 1 s window > cap + 64 KiB |

### FR-58 — Scale, 64-bit sizes and resource budget (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR58-AC1 | [I] | 100 concurrent ranged jobs; poll `job.list`; read engine working set | All complete; `job.list` p95 ≤ 50 ms during the run; RSS ≤ 300 MB (logged) |
| T-FR58-AC2 | [U]/[BM] | Unit tests with offsets > 2^32 (simulated 5 GiB segment plan; `plan_new`, `grow`, `total_done`, `JobId`); nightly 4 GiB+ download | No overflow; checksum matches (nightly) |
| T-FR58-AC3 | [I] | Start with 1 000 stored job records → `ping`; load 10 000 records | `ping` within 3 s; 10 000 records loaded ≤ 5 s |
| T-FR58-AC4 | [I] | Engine idle for 60 s, no active jobs; measure CPU | Average ≤ 1 % (logged) |

### FR-59 — Traceability, testability and freeze control (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR59-AC1 | [S] | Checklist review of FR-01..FR-59 ids, description, ≥ 1 AC, ≥ 1 Source | All 59 present; no empty or "TBD" AC/source |
| T-FR59-AC2 | [M] | QA dry-run by someone who did not write the specs | Every FR id maps to ≥ 1 test; the remaining conflicts are doc contradictions (G-02, G-04 … G-07, G-13, G-14, G-17) resolved by the FRD-as-requirement-of-record reading (D-1 … D-6); **one blocking question remains: FR-21 AC3 (G-26)** — the dry run passes only after G-26 is fixed |
| T-FR59-AC3 | [M] | Review each AC for input, observable, threshold; confirm manual ACs are flagged | Passes; manual/review-only ACs are tagged `[M]`/`[R]` in §4 |
| T-FR59-AC4 | [S] | Check `docs/specs/README.md` for the freeze manifest (four spec files + two ADRs with commit hashes) | **Not present yet** — `docs/specs/README.md` is 4 lines, no hashes (recorded by the gate owner at sign-off — G-22) |

---

## 5. Gaps remaining after spec fix `e8069e1`

One AC is blocked inside the FRD itself: **FR-21 AC3** (G-26). Every other criterion has a determinate pass/fail in the FRD (requirement of record, FRD §5). What remains: **contradictions between the FRD and `ui-spec.md`** (the FRD reading is tested per D-1 … D-6 in §1 and the row names the gap), an implementation seam gap, stale cross-references, one external, one gate artifact and the expected manual items.

| ID | Class | Spec sections | What is wrong | Needed to unblock |
|---|---|---|---|---|
| G-02 | Contradicting | FRD FR-30 description (869-872), AC2 (890-894), FR-48 description (1485-1489), AC3 (1500-1503) vs `ui-spec §2.2` (133-139), §10 Q2 (728-731); `nmh-protocol §6.4` (215-226) | FRD: dialog shows three choices + "Remember this choice"; only Resume existing item is functional; Save as numbered copy and Overwrite existing file are **disabled** with `Not enforced yet (engine conflict policy pending)`; no API path adds a second job for an active duplicate URL (engine recipe: `job.cancel` + `download.add`). ui-spec §2.2: dialog offers Resume / **Overwrite (adds the job)** / Cancel, numbered copy and Remember not shown; §10 Q2 says the engine needs an override so Overwrite adds the job. | Align ui-spec §2.2 / Q2 to the FRD (Overwrite disabled in v1.0) or add the override to `download.add` |
| G-04 | Contradicting | FRD FR-33 (999), FR-49 description (1529), FR-49 AC5 (1557) vs `ui-spec §2.6` (215), `AC-UI-14` (686) | Shell-preference file: FRD says `%LOCALAPPDATA%\BloodIDM\ui-prefs.json`; ui-spec says `<data_dir>\ui-settings.json`. (The conflict flipped since gate 2.) | Pick one file name |
| G-05 | Contradicting | FRD FR-49 description (1531), AC5 (1553-1554) vs `ui-spec §2.5` (199), §2.6 (220, 232, 234), `AC-UI-14` (687), §10 (720) | Pending-field label: FRD `Not enforced yet (v1.1)`; ui-spec `Coming in v1.1`. (Both use `data-enforcement="pending"`.) | Pick one label |
| G-06 | Contradicting | FRD FR-30 description (869-872), FR-48 description (1485-1489), AC3 (1500-1503) vs `ui-spec §2.2` (133-139) | Dialog contents: FRD shows three choices + "Remember this choice" (numbered copy and Overwrite disabled); ui-spec shows Resume / Overwrite / Cancel and says numbered copy and Remember are not shown in v1.0. Also FRD: Resume calls `job.resume` when the existing job is paused/error; ui-spec: "opens and selects the existing job; adds nothing". | Align ui-spec §2.2 with FR-48 |
| G-07 | Contradicting | FRD FR-49 description (1515-1518, 1523), AC5 (1552-1557) vs `ui-spec §2.6` table (230, 231, 237) | "Default save folder" and "Capture enabled toggle": FR-49 marks both **pending v1.1**; ui-spec marks both **active** shell preferences (`defaultSaveFolder`, `captureEnabled`). "Duplicate-address default": FR-49 makes `duplicateDefault` an **active** shell preference; ui-spec marks it a **v1.1 disabled** field. (Flipped since gate 2.) | Decide active vs pending for these three |
| G-13 | Contradicting | FRD FR-46 AC4 (1422-1424) vs `ui-spec §3` (261), §4 (304), `AC-UI-12` (677-680) | Error text: FRD = inline first 80 characters + `…`, toast up to 300 characters + `…`; ui-spec = row badge single-line CSS ellipsis (`text-overflow: ellipsis`), toast full message wrapped (max width 420 px), no character limits. (Flipped since gate 2.) | Pick one truncation rule |
| G-14 | Contradicting | FRD FR-52 AC1 (1634-1640) vs `ui-spec §8.9` (639-640), `AC-UI-9` (670-671) | Dropped frames: FRD = frames with delta > 25 ms / total < 5 %, measured by the in-page rAF probe; ui-spec = Chromium `DroppedFrames` trace counter, frame intervals from trace timestamps. (Flipped since gate 2.) | Pick one measurement |
| G-17 | Contradicting | FRD FR-49 description (1513-1514), AC1 (1543-1545) vs `ui-spec §2.2` inspector (104), §2.6 (227) | Speed-cap off value: FR-49 = blank means off, `0` is rejected; ui-spec = `0` means off (sent as `null`). | Pick one (`blank` vs `0`) |
| G-24 | Vague (seam) | FRD FR-47 AC3 (1460-1462), FR-47 description ("A non-rangeable (single-stream) job shows an inline notice…"); `ui-spec §10` Q1 (725-727); `engine-spec §6.5.3` `JobDetailsView` | The observable is testable (notice appears for a range-refused job), but `job.details` has no `rangesSupported` / range-refused field, so how the UI learns it is undefined. | Add `rangesSupported: bool` to `job.details` or state how to derive it |
| G-25 | Stale text | `ui-spec §10` Q3 (732-734); ADR 0001 Amendment A (107-130, line 121) | ui-spec §10 Q3 says ADR 0001 lines 112-119 still describe a separate `<ui-port>` listener — the ADR is already revised to the API-port `/ui/` route; ADR line 121 still says ui-spec §1's `/app/` "is aligned to `/ui/` at PG" although ui-spec §1 now already uses `/ui/`. | Remove / refresh the stale notes |
| G-26 | BLOCKING / contradicting (intra-FRD) | FRD FR-21 AC3 (611-612) vs FR-49 description (1521), AC5 (1552-1556), `ui-spec §2.6` (234) | **BLOCKING for T-FR21-AC3.** FR-21 AC3 (v1.0) requires the selected proxy mode and its fields to persist across a UI/engine restart; FR-49 and ui-spec §2.6 make the proxy fields pending-v1.1 **disabled** and not saveable, so no mode can be selected and the AC cannot pass as written. | Make FR-21 AC3 v1.1 too, or keep the proxy fields as active shell preferences |
| G-21 | External | FRD FR-02 AC3 (118-119) | PC spike cites `AGENT.md:100-102`, outside `docs/specs` and `docs/adr`. | Point to the recorded spike evidence |
| G-22 | Gate artifact | FRD FR-59 AC4 (1816-1818) | The freeze manifest is to be recorded in `docs/specs/README.md` by the gate owner at sign-off; the file is currently 4 lines with no hashes. | Record the manifest at sign-off |
| G-23 | Manual (expected) | FRD FR-53 AC3 (1665-1666), FR-03 AC3 (136), FR-44 AC1 (1338-1339) | Counsel clean-room review and store lint results are external/manual — tagged `[M]` in §4. | Keep as release-checklist evidence |

**Closed in this pass (12):** G-01 (UI origin — single API-port listener with `GET /ui/…`; ADR 0001 Amendment A, FR-04, engine-spec §6.1, ui-spec §1, AC-UI-13), G-03 (`mediaId` session counter, FR-25 AC1), G-08 (FR-47 actions), G-09 (FR-34 routes + AC5), G-10 (FR-42 description), G-11 (FR-26 AC1 running includes assembling), G-12 (FR-48 field list), G-15 (FR-33 AC4 quarantine semantics), G-16 (FR-20 AC1 server attempt log), G-18 (FR-01 AC4 `logs/install_<date>.md`), G-19 (FR-23 AC4), G-20 (FR-54 AC4 memory bound).

---

## 6. Coverage summary

| Check | Result |
|---|---|
| FRs covered | FR-01 – FR-59 (all 59 have a subsection) |
| ACs mapped | 249 ACs in the current FRD → 249 `T-…` rows (count check in §7) |
| Blocked rows | T-FR21-AC3 (G-26) |
| Rows carrying a documented conflict (FRD reading tested) | T-FR30-AC2, T-FR48-AC3 (G-02, G-06); T-FR49-AC1, T-FR49-AC5, T-FR21-AC3 (G-04, G-05, G-07, G-26); T-FR46-AC4 (G-13); T-FR52-AC1 (G-14); T-FR49-AC1 (G-17); T-FR47-AC3 (G-24) |
| v1.1 ACs | FR-17 AC3, FR-21 AC1–2, FR-22 AC1–4, FR-23 AC1–5, FR-24 AC1–4, FR-25 AC3–4, FR-30 AC4–5 — listed, marked DEFERRED |
| Matrices required by the ask | browser §3.1, HTTP/HTTPS/FTP/HLS/DASH §3.2, resume §3.3, pause/resume §3.4, speed cap §3.5, 1 GB 16-part §3.6, crash recovery §3.7, NMH fuzz §3.8, plus state×action §3.9 and API routes §3.10 |

---

## 7. What was verified in this run

- Read the four specs and both ADRs at commit `e8069e1` (line counts in the source table) and reviewed the `e8069e1` diff (ADR 0001, FRD, engine-spec, nmh-protocol, ui-spec) to see which prior gaps were addressed and which flipped.
- AC-to-row check run against the current FRD (command and result in the gate report).
- `docs/specs/README.md` read: 4 lines, no freeze manifest (G-22).
- **No test in this plan was executed** — no code, binary or harness exists yet.
