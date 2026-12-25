# Blood IDM — Test Plan (PB first pass)

**Status:** derived from the frozen specs only. No code, binary, test file or benchmark exists yet — **nothing in this plan has been executed**. Every row below is a test to be built.

**Sources read for this plan**

| File | Lines | Used for |
|---|---|---|
| `docs/specs/FRD.md` | 1704 | requirement of record, ACs `T-*` are keyed to (the FRD is the requirement of record: FRD §5) |
| `docs/specs/engine-spec.md` | 2160 | engine contracts, constants (`§0.5`), invariants, error shapes |
| `docs/specs/nmh-protocol.md` | 625 | framing, envelope, error codes, method mapping, manifests |
| `docs/specs/ui-spec.md` | 578 | screens, tokens, motion, a11y, perf |
| `docs/adr/0001-module-boundaries.md`, `docs/adr/0002-state-and-clean-room.md` | 190 | module ownership, `.bloodpart`, token, clean-room |

Not read (out of this ask's scope): any code, `docs/rea-evidence/*`, `AGENT.md`, `ui/assets/LOGO.md`.

---

## 1. How to read this plan

- **Test id** = `T-<FR>-AC<n>` (one row per FRD acceptance criterion); sub-cases get a letter suffix (`T-FR05-AC2a`).
- **Kinds:** `[U]` unit / table test on pure functions with `std.sim` + `Clock.Fixed`; `[I]` integration (engine + local API + mock server); `[P]` protocol conformance (wire-level fixture); `[E]` UI end-to-end (Playwright on the frontend + shell stub); `[B]` browser matrix (extension in real Chrome/Firefox); `[BM]` benchmark on the reference machine; `[FZ]` fuzz; `[S]` static scan / review; `[M]` manual.
- **Pass condition** is written as an observable and a threshold. "±10 %" means `0.90 × value ≤ measured ≤ 1.10 × value`.
- **BLOCKED** in a row means the specs do not give a determinate pass/fail value; the row names its gap (`G-nn`, §5). A blocked row is not a passing test.
- **DEFERRED** = v1.1 criterion (FRD §1.3: frozen, not part of the v1.0 engine contract, not in the PD/PE/PF/PG v1.0 test run). Listed so every AC is accounted for.
- **Manual-only ACs** are tagged `[M]` (FR-59 asks that these be identifiable): FR-01 (installer), FR-02 AC3 (PC spike record), FR-03 AC3 / FR-44 AC1 (store lints), FR-53 AC3 (counsel review), FR-59 AC4 (freeze manifest).
- **Decisions this plan records where the spec delegates to it** (FR-48: "the chosen behaviour is recorded in the test plan"):
  - **D-1 (FR-48 batch):** the Add URL dialog submits the valid lines and reports each invalid line inline (per-item), matching `download.batch` / `engine-spec §4.3 batch_add` and FR-36 AC2; the "atomic at dialog level" option in FR-48's description is not used. See G-25.
  - **D-2 (FR-05 AC2, FR-18 AC3):** expected sanitizer output is taken from `engine-spec §1.5 sanitize_filename` (`../../etc/passwd` → `.._.._etc_passwd`), not "basename". See G-19.
  - **D-3 (FR-28 AC1):** the quota-stop target state is `queued` when the job's queue is active and `paused` otherwise (`engine-spec §4.3.4`).
  - **D-4 (FR-33 AC1):** `data.field` for `settings.set` is `values.<key>` per `engine-spec §4.3/§6.5.2`; the FRD wording conflicts (G-07).

---

## 2. Shared test harness (to build)

| Harness | What it is | Used by |
|---|---|---|
| `mock-http` | loopback HTTP/1.1 server (Python/Node test tooling allowed under `scripts/`, ADR 0001:90): scripted responses per request, records raw request bytes + connection open/close timestamps, counts concurrent connections, can drip bytes, truncate, reset, 200-instead-of-206, etc. | most `[I]`/`[P]` rows |
| `mock-tls` | TLS fixture: TLS 1.2-only, TLS 1.3, self-signed, expired, wrong-hostname, records ClientHello (ALPN) and any plaintext attempt on the same host:80 | FR-20 |
| `mock-engine` | minimal JSON-RPC endpoint that records calls and can stall (for in-flight/E_BUSY) | FR-39, FR-40 |
| `fake-clock` | `std.sys.Clock.Fixed` + `std.tasks.Tasks.Deterministic` (`engine-spec §0.3`, §3.6, §4.9) | backoff, scheduler, quota, timeouts |
| `sim-disk` | `std.sim` disk faults: partial write, disk-full, I/O error during assembly | FR-11, FR-14, FR-32 |
| `api` | reads `%LOCALAPPDATA%\BloodIDM\api.json`, sends `POST http://127.0.0.1:<port>/rpc` with Bearer token | FR-34 – FR-37 |
| `nmh-pipe` | spawns `blood-nmh.exe` with pipe stdio; writes 4-byte LE length + payload frames; argv set to Chrome/Firefox caller shapes; captures exit code, stdout bytes, stderr | FR-38, FR-39, FR-40, FR-54 |
| `ext-harness` | Playwright with Chrome (MV3) / Firefox (MV3) persistent context with the built extension and a local fixture site | FR-03, FR-41 – FR-45 |
| `ui-harness` | Playwright on `ui/index.html` with a shell stub that injects endpoint + token, real engine API behind it | FR-46 – FR-52 |
| `ref-machine` | Windows 11 x64, ≥ 4 cores, SSD, 16 GB RAM (FR-56) | FR-56, FR-57, FR-58 |
| `scan` | repo/artifact static checks (languages, secrets, hard-coded hex, deps) | FR-02, FR-04, FR-50, FR-53, FR-55 |

---

## 3. Matrices

### 3.1 Browser matrix (FR-03 AC1, FR-38, FR-41 – FR-45)

| # | Browser | Version | OS | Flows run |
|---|---|---|---|---|
| B1 | Chrome (MV3) | 109 (minimum, FR-03) | Win 11 | install, `connectNative` hello, takeover, popup, context menu, SMOKE |
| B2 | Chrome (MV3) | current stable | Win 11 + Win 10 22H2 | all of FR-41 – FR-44 |
| B3 | Firefox (MV3) | 115 ESR (minimum) | Win 11 | as B1 (add-on) |
| B4 | Firefox (MV3) | current stable | Win 11 + Win 10 22H2 | all of FR-41 – FR-44 |
| B5 | not-Chrome/Firefox | Edge/Opera | Win 11 | negative: no NMH registry key (FR-03 AC4, FR-38 AC4) |

### 3.2 Protocol matrix

| Scheme | Status | Fixtures |
|---|---|---|
| HTTP | v1.0 | 200, 206, 200-with-Content-Length, chunked (ext + trailers), until-close, 301/302/303/307/308, 401, 407, 416, 408, 429, 500/503, 403/404/410, gzip body, 0-byte body, 304, 100-continue interim |
| HTTPS | v1.0 | TLS 1.2-only server, TLS 1.3 server, self-signed, expired, wrong hostname, plaintext listener on 80 for downgrade check |
| FTP | v1.1 | local fixture FTP server (PASV/EPSV/PORT, SIZE/MDTM, 530/550) — DEFERRED |
| HLS | v1.1 | fixture VOD master+media playlists — DEFERRED |
| DASH | v1.1 | fixture MPDs — DEFERRED |

### 3.3 Resume matrix (FR-10, FR-32)

| # | Stored state | Probe answer | Expected verdict | Test |
|---|---|---|---|---|
| R1 | total + ETag, parts intact | 206 total/ETag equal | Resume at `start+done` | T-FR10-AC1 |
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
| R15 | missing part with `done > 0` | — | recover: restart from 0 | T-FR32-AC3 |

### 3.4 Pause / resume / stop / kill matrix (FR-15, FR-57)

| # | Action | Engine state at the time | Expected | Test |
|---|---|---|---|---|
| P1 | `job.pause` | queued | paused at once | T-FR15-AC1 |
| P2 | `job.pause` | downloading / connecting | `paused`, no active connection within 250 ms (see G-04) | T-FR15-AC2 |
| P3 | `job.resume` | paused | queued → continues at `start+done` | T-FR15-AC2 |
| P4 | `job.resume` | error | queued, error cleared, attempts reset | T-FR15-AC5 |
| P5 | `job.cancel` | queued / connecting / downloading / paused | cancelled, temp dir gone | T-FR15-AC3 |
| P6 | `job.remove` | complete (deleteFile false / true) | record removed; file kept / deleted | T-FR15-AC4 |
| P7 | queue stop | queue active, jobs downloading | paused within 1 s; user-paused stay paused | T-FR26-AC3 |
| P8 | queue start | after P7 | queue-paused jobs resume | T-FR26-AC3 |
| P9 | pause all / resume all / stop all (Dashboard) | mixed | same as per-queue stop/start per FR-46 | T-FR46-AC3 |
| P10 | pause while retry delay pending | downloading, in backoff | paused within 250 ms | T-FR12-AC4 |
| P11 | pause at 50 %, wait 10 s, resume | downloading | completes, committed bytes not re-fetched | T-FR57-AC1 |
| P12 | TerminateProcess at 25 / 50 / 75 % | downloading | restart → `paused`, resume → byte-identical | T-FR32-AC1, T-FR57-AC2 |
| P13 | quota stop | downloading | queued (active queue) or paused | T-FR28-AC1 |
| P14 | crash mid-assembly | assembling | re-download, no unrelated file touched | T-FR32-AC5 |

### 3.5 Speed cap matrix (FR-13)

| # | Global cap | Job cap | Expected | Test |
|---|---|---|---|---|
| S1 | null | null | unlimited | T-FR13-AC3 |
| S2 | 512 000 B/s | null | **BLOCKED — G-01** (AC1 says aggregate 512 KB/s over 3 jobs; engine-spec paces per job) | T-FR13-AC1 |
| S3 | 1 000 000 B/s | 100 000 B/s | that job 100 KB/s ±10 % | T-FR13-AC2 (blocked by G-01 for the "remaining budget" half) |
| S4 | set mid-run via `job.set_limits` | — | takes effect ≤ 1 s | T-FR13-AC3 |
| S5 | cleared mid-run | — | full speed ≤ 1 s | T-FR13-AC3 |
| S6 | cap survives pause/resume | job cap | kept across pause/resume | T-FR13-AC2 (description), T-FR47-AC5 |
| S7 | per-job 64 KiB burst bound | any cap C | no 1 s window > C + 65 536 B | T-FR13-AC1 |

### 3.6 1 GiB @ 16 parts benchmark (FR-56, FR-57)

| # | Setting | Expected |
|---|---|---|
| BM1 | `general.max_connections=16`, no cap, 1 GiB random file over loopback HTTPS (range-capable, 1 Gbps), median of 3 | ≤ 30 s, 16 concurrent connections observed, 16 segments each ≥ 1 MiB, SHA-256 equal, log in `logs/bench_<date>.md` |
| BM2 | `max_connections=8` | correct, at most 8 concurrent |
| BM3 | `max_connections=1` | single stream, correct |
| BM4 | 512 KB/s cap, 30 s after 5 s warm-up | 512 KB/s ±10 %, no 1 s window > cap + 64 KiB |
| BM5 | kill at 25 / 50 / 75 % then resume | paused, progress ≥ last save, ≤ 64 KiB per segment re-fetched beyond commit, SHA-256 equal |
| BM6 | no-range server | one stream from 0; resumed job restarts as one stream, output correct |

### 3.7 Crash-recovery matrix (FR-32, FR-11)

| # | Fault injected | Expected |
|---|---|---|
| C1 | kill at 25 / 50 / 75 % of 1 GiB, restart | `paused`; `done = min(recorded, part len)`; resume SHA-256 equal; ≤ 64 KiB per segment re-fetch |
| C2 | truncate one `part-n` | only that segment continues from new length |
| C3 | extend one `part-n` beyond recorded | truncated back on load |
| C4 | corrupt one `job.bloodpart` (bad JSON, wrong version, wrong jobId, broken tiling) | that job restarts from zero; others unaffected |
| C5 | corrupt `state.json` | quarantined as `state.json.corrupt-<unix>`; `.bloodpart` jobs listed paused and resumable |
| C6 | orphan dir under temp root | reported, not deleted |
| C7 | crash between assembly rename and state save | job loads paused, restarts from zero, unrelated files untouched |
| C8 | simulated partial `append_part` | `done` not advanced; retried from previous commit; part truncated back |
| C9 | crash during `state.json` / `job.bloodpart` write (every 100 ms kill loop) | reader always sees old or new valid JSON, never partial |

### 3.8 NMH fuzz & malformed-frame matrix (FR-39 AC2, FR-54 AC1)

| # | Class | Count | Expected |
|---|---|---|---|
| F1 | unparseable JSON / invalid UTF-8 / non-object / no usable `id` | 2 500 | port closed, exit 0, nothing written to stdout |
| F2 | valid JSON object, usable `id`, bad envelope field (`v` wrong type, `type` unknown, `method` missing) | 2 500 | `E_BAD_MESSAGE` or documented error; port stays open |
| F3 | nesting depth 9 (and 100) | 1 000 | `E_BAD_MESSAGE`, bounded memory |
| F4 | random bytes with random 4-byte lengths (incl. 0, 1, > 1 048 576 declared) | 2 500 | host never crashes; > 1 MiB declared → exit 0 without reading payload; 0/1 byte → §3.1 bad-message exit |
| F5 | valid envelope, wrong-typed params (every `DownloadRequest` field one at a time) | 1 000 | `E_INVALID_PARAM` with `data.field` |
| F6 | truncated frame mid-payload (stdin EOF) | 500 | exit 0 |
| Total | | 10 000 | no host crash, stdout contains only valid frames |
| F7 | API fuzz: 10 000 malformed `POST /rpc` requests (bad JSON, wrong method, huge body, deep nesting, bad headers) | 10 000 | documented code each, no crash/hang, engine responsive (`ping` ok), RSS within FR-58 bound |

### 3.9 State × action matrix (FR-15 AC1; source `nmh-protocol §6.8`, `engine-spec §4.3`, §1.5)

| State | pause | resume | cancel | remove |
|---|---|---|---|---|
| queued | → paused | ok, unchanged | → cancelled | `E_STATE` |
| connecting | → paused | ok, unchanged | → cancelled | `E_STATE` |
| downloading | → paused | ok, unchanged | → cancelled | `E_STATE` |
| paused | ok, unchanged | → queued | → cancelled | `E_STATE` |
| assembling | `E_STATE` (state=assembling) | `E_STATE` | `E_STATE` | `E_STATE` |
| complete | `E_STATE` | `E_STATE` | `E_STATE` | ok (`deleteFile` honoured) |
| error | `E_STATE` | → queued, error cleared | `E_STATE` | ok |
| cancelled | `E_STATE` | `E_STATE` | ok, unchanged | ok |

---

## 4. Test cases, FR by FR

### FR-01 — Windows platform scope (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR01-AC1 | [M] | Clean Windows 10 22H2 x64 VM and clean Windows 11 x64 VM (no dev tools); run installer as standard user; launch | No UAC prompt; Blood IDM starts. (The description's "under 5 minutes" has no AC — measure and record; G-35) |
| T-FR01-AC2 | [M] | Install, create a job (so user data exists), uninstall without "remove user data"; then repeat with it checked | Without: program binaries, NMH manifests and Chrome/Firefox registry keys gone, `%LOCALAPPDATA%\BloodIDM\` intact. With: user data gone |
| T-FR01-AC3 | [M] | Run installer on an unsupported platform (Win 10 < 22H2, x86, ARM64, or non-Windows) | Installer refuses, no files written. Message text unspecified — G-35 |

### FR-02 — 100 % Blood core (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR02-AC1 | [S] | Scan `engine/` and `nmh/` for file extensions, excluding an explicit fixture list | Every source file is `.blood`; zero C/C#/Rust/Go/Python/Node sources. (Fixture location is not named in the spec — note in G-34) |
| T-FR02-AC2 | [S] | Inspect release artifact: bundled runtimes; symbol/import scan | No C/Python/Node runtime for the core; foreign symbols only in `engine/os/` |
| T-FR02-AC3 | [M] | Check the recorded PC spike result for the recorded Blood compiler commit (`AGENT.md:100-102`, not in these specs) | Recorded spike passed on Windows before any PD task (external document — G-46) |

### FR-03 — Browser scope: Chrome and Firefox only (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR03-AC1 | [B] | Matrix B1–B4: install extension + NMH; run SMOKE = `hello` → download takeover → job created → job complete | Passes on all 4 configurations |
| T-FR03-AC2 | [S] | Diff the Chrome build vs Firefox build of `ext/` | Differences limited to manifest fields + one shim module; one shared source tree |
| T-FR03-AC3 | [M] | Submit both builds to Chrome Web Store and addons.mozilla.org lint | Zero errors each |
| T-FR03-AC4 | [I]/[M] | After per-user install: export `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh` and `HKCU\Software\Mozilla\NativeMessagingHosts\com.bloodidm.nmh` (64-bit view) and list | Two keys only; no Edge/Opera key (also B5) |

### FR-04 — UI runtime: WebView2 shell + static frontend (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR04-AC1 | [E] | Load `ui/index.html` via shell stub with network disabled; read CSP header/meta; dependency scan | Loads offline; CSP has no `unsafe-inline` / `unsafe-eval`; only JS dependency is `ui/vendor/anime.min.js`; zero CSP violations |
| T-FR04-AC2 | [E] | Record all requests during a full screen tour | Every request target is `http://127.0.0.1:<api-port>/rpc`; no other host; `connect-src` allows only the API origin |
| T-FR04-AC3 | [S]/[E] | Search HTML/JS/CSS for token literals; capture DOM + console + logs at runtime | Token appears only in the shell-injected runtime config; not in any file, DOM attribute, source or log |

### FR-05 — URL acceptance and normalization (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR05-AC1 | [U] | `parse`/`to_text` table: `HTTP://Example.COM:80/a#x`, `https://example.com:443`, `https://example.com`, `http://example.com/?q=1#f` … | Differing only in scheme case, host case, default port, fragment → same `to_text`; `parse(to_text(parse(t))) == parse(t)` for every accepted vector |
| T-FR05-AC2 | [U] + [P] | Rejected vectors: `ftp://host/f`, `file:///C:/x`, `javascript:alert(1)`, `data:text/plain,x`, `mailto:a@b`, `""`, 8 193-byte URL, `user:pass@host/f`, `http://host:0/`, `http://host:70000/`, `http://host/%zz`, non-ASCII host; then same via API `download.add` and NMH `download.add` | Each rejected; error names the scheme for scheme errors; no echo of `user:pass`; API: `E_INVALID_PARAM`, `data.field="url"`, `data.scheme="ftp"` for the ftp case (FR-05 AC3) |
| T-FR05-AC3 | [P] | NMH `download.add {url:"ftp://host/f"}` with mock/real engine | `ok:false, error.code:"E_INVALID_PARAM"`, `data.field="url"`, `data.scheme="ftp"` |

### FR-06 — Effective connection cap (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR06-AC1 | [U]/[I] | Fresh data dir → `settings.get ["general.max_connections"]`; `settings.set` with 0, 17, 8.5, "8", -1 | Default 8; each invalid → `E_INVALID_PARAM` (field per G-07: `values.general.max_connections`) |
| T-FR06-AC2 | [I] | `network.per_site_caps=[{site:"example.com", maxConnections:3}]`, global 8; 32 MiB ranged job on `example.com`, another on `other.test`; `mock-http` counts max concurrent sockets | example.com max concurrent ≤ 3 at every sample; other.test ≤ 8 |
| T-FR06-AC3 | [I] | `general.max_connections=1`, 16 MiB ranged job | Exactly 1 connection over the run; wire trace has no `Range` header after the probe (no splitting) |
| T-FR06-AC4 | [U]/[I] | Property check of `effective_max_connections` and sampled active count during a cap-16 run | `1 ≤ active ≤ effective ≤ 16` at every sample and for every generated settings/job combination |

### FR-07 — Initial request, size and range capability (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR07-AC1 | [P] | `mock-http`: 200, `Content-Length: N`, `Accept-Ranges: bytes`, identity; default settings | First request has no `Range`; job `downloading`; 1 active connection right after probe (before the 1 s growth gate); `bytesTotal = N` |
| T-FR07-AC2 | [P] | Five servers: chunked; `Accept-Ranges: none`; no `Accept-Ranges`; no length (until-close); `Content-Encoding: gzip` | No request ever carries `Range`; active connections stay 1; saved file == body bytes; `bytesTotal=null`; UI shows "size unknown" (T-FR47-AC2) |
| T-FR07-AC3 | [I] | 200 with `Content-Length: 0` | State `complete`; destination file exists with size 0 |
| T-FR07-AC4 | [P] | Probe answered 206 `Content-Range: bytes 0-N-1/N`; separately 206 `bytes 5-N-1/N` | First accepted as full, downloads and completes; second is malformed → retried, zero bytes written from it |
| T-FR07-AC5 | [U] + [I] | Unit table `response_filename(disposition, suggested, url)`; integration: first response has `Content-Disposition: attachment; filename="a.bin"`, later responses say `b.bin` | Precedence `filename*` → `filename` → suggested → URL last segment, each sanitized; filename after first accepted response never changes |

### FR-08 — Dynamic split / connection growth (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR08-AC1 | [I] | 64 MiB loopback ranged, cap 16, no speed cap; `mock-http` logs connection open times | Active connections grow 1→2→…→16; between timer-driven growths ≥ 1 s apart (finish-triggered splits exempt, FR-08 text); 16 reached ≤ 16 s after first growth |
| T-FR08-AC2 | [U] + [I] | Property check on plan after every grow/clip/resume; parse all `Range` headers in trace | Segments non-empty, pairwise disjoint, ≥ 1 MiB, tile `[0,total)`; requested ranges never overlap |
| T-FR08-AC3 | [I] | 4 MiB and 5 MiB ranged downloads, loopback, default settings; read `job.details.segments` at completion | **BLOCKED — G-08**: split point uses remaining bytes and a wall-clock gate, so segment sizes depend on speed; the stated "4 × 1 MiB" / "4 × 1.25 MiB" holds only if every split happens before any byte is committed |
| T-FR08-AC4 | [P] | Non-rangeable and unknown-size servers | Active stays 1 for the whole run |
| T-FR08-AC5 | [P] | Trace of a growing job | First request of each new segment is `Range: bytes=<split>-<end>` where `<split>` equals the split point (not 0) |

### FR-09 — Single-range requests and range-ignore fallback (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR09-AC1 | [P] | Wire trace of a multi-segment run | Probe has no `Range`; every ranged request has exactly one `Range: bytes=a-b` (or `a-`); no comma, no second `Range`, `Connection: close`, one request per connection |
| T-FR09-AC2 | [P] | Server always answers 200 with full body; split already happened (force via slow start) | Job restarts from 0 on 1 connection, completes byte-identical; old `part-*` gone after restart |
| T-FR09-AC3 | [P] | 206 with `Content-Range` first = requested start + 1 | Retried; no bytes from that response written (part lengths unchanged before retry) |
| T-FR09-AC4 | [P] | 416 matrix: (a) total shrinks to 2 MiB, (b) `bytes */0`, (c) total unchanged, 3 × 416 on the same segment | (a) plan clipped, completes at new size; (b) completes empty; (c) job `error`, `error.code="http"`, detail 416 |

### FR-10 — Resume validation and change detection (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR10-AC1 | [P] | R1: store a paused 16 MiB job with strong ETag; resume against unchanged server | Probe is `Range: bytes=0-0` → 206; every later request starts at `start+done`; byte-identical file; sum of bytes served ≤ total + 1 (no committed re-fetch) |
| T-FR10-AC2 | [P] | R2, R3, R4 separately | Each mismatch restarts from 0; old parts deleted (temp dir has no stale `part-*` beyond the new plan) |
| T-FR10-AC3 | [P] | R5, R6: server without ETag/Last-Modified, first 2048 bytes of `part-0` equal / altered | Altered → restart from 0; unchanged → resume at `start+done`; probe `Range: bytes=0-2047` seen only in this case |
| T-FR10-AC4 | [P] | R7–R12: probe 200; `Accept-Ranges: none`; stored unknown size; probe 416 `*/0`; other 416; 304 | R7–R9 → single-stream restart (no Range afterwards, 1 connection); 416 `*/0` → `complete` empty; other 416 → restart; 304 → retried then restart per verdict |
| T-FR10-AC5 | [I] | Pause a job, restart the engine, `job.resume` (queue active); no new request parameters | Job completes without re-entering URL or headers (`.bloodpart` supplies URL + non-secret headers) |

### FR-11 — Progress commit and resume offsets (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR11-AC1 | [I] | Kill at random instants (≥ 20 iterations, mid-chunk); restarted engine reads `.bloodpart` + parts | For every segment: `done == min(recorded, part length)`; next request `Range` starts at `start+done` |
| T-FR11-AC2 | [U]/[I] | `sim-disk` counts bytes received; compare at completion | `downloaded == Σ segment.done` never exceeds bytes received; final file size == Σ part sizes |
| T-FR11-AC3 | [I] | Reader loop opens `job.bloodpart` while a job downloads for 30 s | Only complete valid JSON ever observed; file mtime/rewrite count ≤ 1 per second while bytes land (plus state-change saves) |
| T-FR11-AC4 | [U] | `sim-disk` injects a partial write in `append_part` | `done` not advanced; retry re-reads from previous committed offset; part truncated to previous length |

### FR-12 — Retry, backoff, timeouts, terminal errors (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR12-AC1 | [U] + [I] | `retry_delay_ns` table (failures 1..8); `mock-http` drops connection at 30 %; fake clock records retry times | Delay sequence 1, 2, 4, 8, 16, 32, 60, 60 s ±10 %; retry resumes at committed offset; committed bytes intact |
| T-FR12-AC2 | [P] | 503 with `Retry-After: 120`; then `Retry-After: 600` | Next attempt ≥ 120 s after the response; with 600 → ≥ 300 s (cap) |
| T-FR12-AC3 | [P] | 404, 403, 410; 401; 11-hop redirect chain; `Transfer-Encoding: foo`; 408/429/500/503 (control) | 404/403/410 → `error` `http` after 1 request, no retry; 401 → `error` `auth`; redirects → `error` `protocol`; TE → `error` `protocol`; control statuses retried |
| T-FR12-AC4 | [I] | 503 retry delay pending (1 s), `job.pause` | Pause observed within 250 ms (no active connection); `job.resume` continues from committed offset |
| T-FR12-AC5 | [I] | Server always resets; job left alone for 10 retries; then pause; separate: queue `retryCap` bounds error re-runs | Transient retries continue past 8 attempts with no job-level limit until paused; queue auto-retry obeys `retryCap` (FR-26) |
| — | — | **Missing AC:** connect/head/idle 30 s and slow-idle 90 s timeouts (description + `engine-spec §0.5`) are not covered by any AC — **G-32** | — |

### FR-13 — Speed limit (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR13-AC1 | [BM] | Loopback 1 Gbps, `general.speed_cap_bps=512000`, three active jobs, 35 s | **BLOCKED — G-01**: AC expects aggregate 512 KB/s ±10 % after 5 s warm-up and no 1 s window > 512 KB/s + 64 KiB; `engine-spec §3.3.1 effective_cap_bps`/`Limiter.pace` gives each job its own 512 KB/s bucket (aggregate up to 3×). The per-window bound is testable per job only |
| T-FR13-AC2 | [BM] | Global 1 MB/s, job cap 100 KB/s on job A, job B uncapped | A averages 100 KB/s ±10 % (testable). "Others share the remaining budget" — **BLOCKED — G-01** |
| T-FR13-AC3 | [U]/[I] | `effective_cap_bps` table (`(null,null)`, `(x,null)`, `(null,y)`, `(x,y)`); `job.set_limits` cap on a running job; clear it | null = unlimited; change takes effect ≤ 1 s; clear restores full speed ≤ 1 s; `Limiter.pace` unit table with fixed clock returns expected wait |
| T-FR13-AC4 | [BM] | Two capped jobs; pause one | **BLOCKED — G-01** (same shared-budget assumption); record whether the remaining job's rate changes |

### FR-14 — Assembly and finalization (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR14-AC1 | [I] | 64 MiB, 16 segments, complete; check SHA-256 + temp dir | SHA-256 equal; temp dir has no `part-*`, no `job.bloodpart` (dir may be removed) |
| T-FR14-AC2 | [I] | Destination exists with `Content-Length` known; overwrite choice; (a) complete, (b) cancel mid-run, (c) server 404 mid-run | Old file intact until the final rename (watch mtime/content during the run); (b)/(c) leave it byte-identical |
| T-FR14-AC3 | [U]/[I] | `sim-disk` free space < remaining at run start (fresh job and resumed job) | Job `error` `no_space` before a part byte is written; on the resumed job existing parts kept (fresh job has none — G-36) |
| T-FR14-AC4 | [U] | `sim-disk` I/O error injected mid-copy in `assemble`; then `job.resume` | Job `error` `storage`; no staging file; parts + `job.bloodpart` kept; destination unchanged; resume re-assembles without any network request |
| T-FR14-AC5 | [P] | Unknown-size until-close stream, temp root on the same volume as destination | File equals body bytes exactly; single-segment path used (no staging file, `part-0` disappeared) — "no extra copy" is only observable as rename vs copy; see G-37 |

### FR-15 — Job states and user actions (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR15-AC1 | [U]/[I] | Table-driven over matrix §3.9 (8 states × 4 actions) via API and pure `can_transition`/`pause`/`resume`/`cancel`/`remove_job` | Every allowed edge succeeds; every illegal action → `E_STATE`, `data.state` = current state. **Note G-03:** idempotent cases (pause on paused, resume on queued/connecting/downloading, cancel on cancelled) return ok-unchanged, not `E_STATE`, per `engine-spec §4.3` / `nmh-protocol §6.8` — the test follows the table, not the "every other action" wording |
| T-FR15-AC2 | [I] | 32 MiB ranged download; at ~30 % `job.pause`; sample connections; `job.resume` | State `paused` and 0 active connections within 250 ms (tolerance per G-04); resume continues at committed offsets; final SHA-256 equal |
| T-FR15-AC3 | [I] | `job.cancel` during download; `job.list` | State `cancelled`; job temp dir gone; record still listed until `job.remove` |
| T-FR15-AC4 | [I] | `job.remove` complete with `deleteFile:false`, then `true`; and on a downloading job | File kept / deleted; downloading → `E_STATE` |
| T-FR15-AC5 | [U]/[I] | Drive a 404 job to `error`; check `error`; `job.resume` | `error != null` iff `state=="error"`; resume → `queued`, `error` null |

### FR-16 — HTTP redirects (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR16-AC1 | [P] | Chain 302 → 301 → 307 → 200 (and → 206 for a ranged request); final has `Content-Disposition: filename="z.bin"` | Final resource downloaded; `job.url` = final URL; `job.details`/filename follows final-frame rules; `origin_url` unchanged (via duplicate check / state) |
| T-FR16-AC2 | [P] | 11-redirect chain; 302 without `Location` | 11th → `error` `protocol`; missing `Location` → retried as malformed… **BLOCKED for "then failed if persistent" — G-05** (`engine-spec §3.3.4` retries it indefinitely) |
| T-FR16-AC3 | [P] | Redirect same-origin and cross-origin (host, and separately port, and scheme) with `Authorization` + `Cookie` present | Cross-origin: new-origin request has neither header, also on later segment requests; same-origin: both present |
| T-FR16-AC4 | [P] | `Location: /files/a.zip` and `Location: ../b.zip` from `/x/y/` | Resolves per RFC 3986 §5 (matches fired request path) |

### FR-17 — HTTP authentication and credentials (v1.0 pass-through / v1.1 challenge)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR17-AC1 | [P] | `download.add` with header `Authorization: Bearer abc123` to mock server; separately 401 answer, 407 answer | Request bytes carry the header unchanged; 401 → `error.code="auth"` with exactly 1 request (no loop); 407 → `error.code="http"` |
| T-FR17-AC2 | [S]/[I] | After the 401 failure scan logs, API responses, `job.bloodpart`, `state.json` | Value `abc123` absent everywhere (also `credentials.json` is excluded from the AC — it may hold it per FR-55) |
| T-FR17-AC3 | [P] | Basic fixture: 401 → exactly one retry with computed `Basic` → 200; wrong password → one retry → `error` `auth`; Digest stale nonce → one retry with new nonce → 200 | DEFERRED (v1.1) |

### FR-18 — Response parsing, framing, filename, status mapping (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR18-AC1 | [U]/[P] | `classify`/`parse_head` fixture table for every status in FR-18 AC1 (200, 206, 206 w/o Content-Range, 301/302/303/307/308, 401, 407, 416, 408, 429, 500, 503, 403, 404, 410) | Each maps to the `engine-spec §2.3` outcome; 206 w/o Content-Range → malformed |
| T-FR18-AC2 | [U]/[P] | Framing fixtures: Content-Length exact; chunked with extensions + trailers; until-close; body shorter than Content-Length; 101 headers; head > 64 KiB | Exact bytes delivered; truncated → `BodyTruncated`; >100 headers → `TooManyHeaders`; >64 KiB → `HeadersTooLarge`; process RSS stays bounded (no allocation by declared length) |
| T-FR18-AC3 | [U] | Filename table: `filename*=UTF-8''%E2%82%AC.txt` → `€.txt`; invalid `filename*` → `filename`; `../../etc/passwd`; `CON.txt` → `_CON.txt`; 300-byte name; trailing dots/spaces; control chars | Outputs per `engine-spec §1.5`. For `../../etc/passwd` the expected value is `.._.._etc_passwd` (D-2; the AC's "sanitized basename" is ambiguous — G-19). Truncation ≤ 255 bytes keeping ≤ 16-byte extension |
| T-FR18-AC4 | [S]/[I] | Error messages, run logs, API responses after requests with `Authorization`, `Cookie`, `Proxy-Authorization` | No header value appears anywhere (scan for unique sentinel values) |

### FR-19 — Content coding (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR19-AC1 | [U] | `encode_request` output for a request with extra headers | Exactly one `Accept-Encoding: identity`; never gzip/deflate/br/zstd value; extra `Accept-Encoding` from caller dropped |
| T-FR19-AC2 | [P] | Server answers `Content-Encoding: gzip` with gzip bytes | Stored byte-for-byte as sent (file == raw body); 1 connection; no `Range` in trace |
| T-FR19-AC3 | [P] | Identity rangeable 16 MiB | Grows to multiple segments and completes |

### FR-20 — HTTPS and TLS (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR20-AC1 | [P] | `mock-tls`: self-signed, expired, wrong-hostname; watch the plaintext listener on the same host | Zero body bytes saved; no plain HTTP request to that host; no `Range`/body ever written. "The request fails" — for job-level state see G-06 (TLS error is transient under FR-12, so the job retries, not `error`) |
| T-FR20-AC2 | [P] | TLS 1.2-only server; TLS 1.3 server; `http://` URL | Both TLS servers complete; plain http completes without TLS |
| T-FR20-AC3 | [P]/[U] | Capture ClientHello (ALPN list) and check first bytes after handshake | ALPN offers only `http/1.1`; no `PRI * HTTP/2.0` preface |
| T-FR20-AC4 | [P] | Server closes during handshake (or stalls handshake) | Attempt fails; no destination file and no `.bloodpart` written beyond job record/retry accounting |

### FR-21 — Proxy support (v1.1)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR21-AC1 | [P] | DEFERRED (v1.1): mock HTTP proxy; http and https URLs; bypass-listed host | Proxy sees `GET http://host/path` and `CONNECT host:443`; bypass host goes direct |
| T-FR21-AC2 | [P] | DEFERRED: wrong proxy credentials; unreachable proxy | `error` `auth`; `error` `network` after FR-12 retries, no direct request |
| T-FR21-AC3 | [E] | v1.0: set each proxy mode + fields in Settings, restart UI/engine, reopen | Values persist (shell preference). Storage location/format for shell preferences is unspecified — G-29 |

### FR-22 — FTP (v1.1)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR22-AC1 | [P] | DEFERRED: fixture FTP server; full download; pause + resume | Matches source; resume via `REST` at committed offset; matches source |
| T-FR22-AC2 | [P] | DEFERRED: server without `SIZE`; server refusing `PASV` | Unknown-size single stream completes at EOF; `PORT` fallback completes |
| T-FR22-AC3 | [P] | DEFERRED: 530; 550 | `error` `auth`; `error` `protocol` |
| T-FR22-AC4 | [P] | DEFERRED: `SIZE` smaller than bytes received | **BLOCKED wording — G-20** ("size/protocol error": code `protocol` assumed) |

### FR-23 — HLS (v1.1)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR23-AC1 | [P] | DEFERRED: VOD fixture with 20 segments and a 3-variant master | Highest `BANDWIDTH` chosen; output SHA-256 == concatenation in sequence order |
| T-FR23-AC2 | [P] | DEFERRED: `EXT-X-BYTERANGE`, `EXT-X-MAP`, `EXT-X-DISCONTINUITY` fixtures | Byte-range offset/length honoured; map downloaded once and prepended; discontinuity still concatenates in order |
| T-FR23-AC3 | [P] | DEFERRED: no `EXT-X-ENDLIST`; `EXT-X-KEY:METHOD=AES-128` | Both → `error` `unsupported` immediately, message names the reason; no partial output |
| T-FR23-AC4 | [P] | DEFERRED: segment 5 returns 404 persistently, then retry after fix | Retried per FR-12 then job fails; completed segments not re-downloaded on retry |
| T-FR23-AC5 | [P] | DEFERRED: master with 3 variants, no choice / with user choice | **BLOCKED for "user choice" — G-21**: no input mechanism defined. No-choice half: highest bandwidth picked |

### FR-24 — DASH (v1.1)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR24-AC1 | [P] | DEFERRED: fixture MPDs for SegmentTemplate (`$Number$` + width, `$Time$`), SegmentList, SegmentBase | Expected URL list; byte-identical init + media concatenation |
| T-FR24-AC2 | [P] | DEFERRED: MPD with separate audio representation | `.audio.m4a` produced next to video file. Job/output model for two files is undefined — G-22 |
| T-FR24-AC3 | [P] | DEFERRED: MPD with `ContentProtection`; multi-Period MPD | Both → `error` `unsupported`; no partial output |
| T-FR24-AC4 | [P] | DEFERRED: relative `BaseURL` / media URLs | Resolve against MPD URL |

### FR-25 — Media detection and classification (v1.0 reporting / v1.1 engine)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR25-AC1 | [I] | Call `media.found` twice with same `(url, pageUrl)`; push `MEDIA_TABLE_MAX` (=512, `engine-spec §0.5`) + 1 distinct entries; restart engine | Same `mediaId` for the duplicate pair; table never exceeds 512; "empty after restart" is **BLOCKED — G-11** (no API lists the table; only the write path exists) |
| T-FR25-AC2 | [P] | `media.found` with `kind:"hls"`, `.m3u8` URL; then `kind:"bogus"` | First accepted (returns `mediaId`); second → `E_INVALID_PARAM`, `data.field="kind"` |
| T-FR25-AC3 | [P] | DEFERRED: 15-vector classification table | Only 4 of the 15 vectors are named in the AC (G-43) |
| T-FR25-AC4 | [P] | DEFERRED: add `.m3u8` / `.mpd` manifest URL | Stream job with segment-based progress (progress mapping undefined, G-21) |

### FR-26 — Queues and the download pump (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR26-AC1 | [I] | Queue, concurrency 2, 5 jobs (each a 4 MiB ranged download); sample states; let one finish | Exactly 2 in `connecting`/`downloading` at all times (`assembling` counts as running); next starts within 1 s of a completion; `running` never > 2 |
| T-FR26-AC2 | [I] | Queue, concurrency 1: job A fails (404), job B queued; fake clock; then `retryCap=2` case | A → `error`, moved to end, B starts; A re-run exactly 30 s later. `retryCap=2`: **BLOCKED — G-02** (AC says "retried twice"; `engine-spec §4.3.4` with `attempts < cap` retries once after the first failure). Test records observed count against the engine-spec reading |
| T-FR26-AC3 | [I] | Two downloading jobs in queue Q + one user-paused job in Q; `queue.stop` Q; `queue.start` Q | Active jobs → `paused` within 1 s (assembling job is not paused — G-42); start resumes them; user-paused stays paused |
| T-FR26-AC4 | [I] | User queue Q with queued + error jobs; `queue.remove` Q; `queue.remove` Main; check files | Jobs move to Main in order; Main → `E_INVALID_PARAM` `field:"queue"`; no job record or file deleted |
| T-FR26-AC5 | [I] | Reorder items, restart engine; `download.add {start:false}`; `download.add {start:true}` | **BLOCKED for reorder — G-10** (no API method exists). `start:false` appends without activating; `start:true` activates queue and inserts at front (testable) |

### FR-27 — Scheduler (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR27-AC1 | [U] | `due(schedule, day, minute, date, now_key, log)` table with fake clock: weekday mask; `one_time` date; `repeat_minutes=30` between start and stop | Fires only on selected days; one-time fires only on date then `enabledStart=false`; repeats every 30 min strictly between start and stop |
| T-FR27-AC2 | [U] | Same `now_key` twice in one tick; restart with persisted `fireLogs`; stop+start on same minute | Second evaluation returns `None`; persisted fire log still blocks; stop returned before start |
| T-FR27-AC3 | [I] | Fake clock at start minute with queued jobs; at stop minute with downloading jobs | Start activates queue and jobs start; stop pauses active jobs |
| T-FR27-AC4 | [I] | New queue defaults; `queue.set_schedule` with `startMinute:1440`, `days:255` (bit 7), `repeatMinutes:3`, `oneTime:"2026-02-30"`, `stopMinute:-1`, `retryCap:1001` | Defaults = off/off/1380/450/127/null/0/null; each invalid → `E_INVALID_PARAM` with `data.field="schedule.<field>"` |
| T-FR27-AC5 | [I]/[U] | Queue with both triggers disabled, run engine 48 h (fake clock) | Never starts by itself |

### FR-28 — Traffic quota (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR28-AC1 | [I] | Fake clock: quota enabled, 50 MB, 6 h window; 100 MB job in an active queue | Stops at 50 MB ± 64 KiB; no active connection; state per D-3 (`queued` when queue active); resumes automatically after the window rolls |
| T-FR28-AC2 | [I] | While exceeded: add a new job; queue a job; then roll the window | Nothing starts while exceeded; after roll both start |
| T-FR28-AC3 | [I] | Stop/restart engine mid-window; quota disabled default | Meter persists; disabled quota never blocks |
| T-FR28-AC4 | [U]/[I] | `QuotaMeter` unit table (add/used/exceeded, roll-off, clock step back, window change resets); compare `quota.status.usedBytes` | `usedBytes` == Σ committed progress deltas inside the window |

### FR-29 — Categories (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR29-AC1 | [I] | Fresh data dir → `category.list` | Archives, Documents, Audio, Programs, Video, Other present; `builtin=true`; folders `<downloads>\BloodIDM\<name>`; extension lists per `engine-spec §4.4` |
| T-FR29-AC2 | [U]/[I] | `assign_category` table: `x.mp4` → Video; `x.pdf` → Documents; `x.xyz` → Other; site-restricted category hit/miss; two matching categories | Results as listed; site list gates the match; first match in list order wins |
| T-FR29-AC3 | [I] | `category.add`/`update`/`remove`, restart; `category.remove` builtin; remove a user category that has an existing job | Round-trips and survives restart; builtin → `E_INVALID_PARAM` `field:"name"`; removing the user category leaves jobs' folders/files |
| T-FR29-AC4 | [I] | Add job in category C; edit C's folder; `job.details` | Job's category/folder unchanged (snapshot taken at add time) |

### FR-30 — Target naming, conflicts, duplicate addresses (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR30-AC1 | [I] | Folder has `a.zip`; numbered-copy mode; download `a.zip`; then with `a (1).zip` present | `a (1).zip` then `a (2).zip`. **BLOCKED — G-09**: no engine contract for the conflict mode or numbered-copy naming (no API param/setting; FRD §5 #6) |
| T-FR30-AC2 | [I] | Overwrite mode: failed / cancelled / completed download | **BLOCKED — G-09** (same). The atomic-replace half is testable via T-FR14-AC2 |
| T-FR30-AC3 | [I] | Add same canonical URL (differs only in case / default port / fragment) while first is active; again after first completed or cancelled | Active → `E_DUPLICATE` with `data.jobId` of the existing job; after terminal → accepted |
| T-FR30-AC4 | [E] | Duplicate dialog: three options + "Remember this choice"; next duplicate | Dialog offers numbered copy / overwrite / resume + checkbox; remembered choice applied automatically. Engine side blocked behind G-09 |
| T-FR30-AC5 | [U]/[I] | Names `..`, `a/b`, `a\b`, `CON`, `NUL.txt`, `..\..\x` as `filename` in `download.add` and in `Content-Disposition` | Sanitized per FR-18; destination always inside the job folder |

### FR-31 — State store layout and atomicity (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR31-AC1 | [I] | Create jobs, queues, categories, settings; clean restart; compare snapshots; remove a job and add another | All state, queue order, categories, schedules, settings identical; ids not reused (`nextJobId` never decreases) |
| T-FR31-AC2 | [I] | Kill loop during `state.json` / `job.bloodpart` writes (C9) | Only old or new valid JSON observed by a concurrent reader |
| T-FR31-AC3 | [S]/[I] | Add job with `Authorization` and `Cookie: sentinel=…`; scan `job.bloodpart`, `state.json`, `credentials.json`; check DACL | First two clean; `credentials.json` holds the value and its ACL grants only the current user |
| T-FR31-AC4 | [I] | Start a second engine while one is running | Second exits; one engine, one API. **BLOCKED wording — G-13**: message text, stream and exit code unspecified; single-instance rule not yet in engine-spec (FRD §5 #7) |
| T-FR31-AC5 | [U]/[I] | Load `job.bloodpart` with `"version": 2`; load `state.json` with `"version": 2` | **BLOCKED wording — G-14**: `.bloodpart` → recovered as `.None` + parts cleared (no diagnostic defined); `state.json` → quarantined `state.json.corrupt-<unix>` + defaults |

### FR-32 — Crash recovery (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR32-AC1 | [I] | C1: 1 GiB download; TerminateProcess at 25 / 50 / 75 %; restart; `job.resume` | Listed `paused`; progress ≥ last saved; resume SHA-256 equal; per segment re-fetch ≤ 64 KiB beyond committed; no URL re-entry |
| T-FR32-AC2 | [I] | C2 truncate one `part-n`; C3 extend one `part-n` beyond recorded | Truncated: only that segment continues from the new length; extended: truncated back to recorded on load |
| T-FR32-AC3 | [I] | C4 corrupt one `.bloodpart` (bad JSON / version / jobId / tiling), missing part with `done>0`; C5 corrupt `state.json` | C4: only that job restarts from zero; others unaffected. C5: quarantined; `.bloodpart` jobs listed paused and resumable (id continuity after index loss unspecified — G-15) |
| T-FR32-AC4 | [I] | C6: create an orphan dir under the temp root; start engine | Report exists (observed where? **BLOCKED — G-16**: no API or log field carries the report); dir not deleted |
| T-FR32-AC5 | [I] | C7: kill between the final rename and the `state.json` save; put an unrelated file next to it | Job loads `paused`, restarts (`engine-spec §8.3 #5`); unrelated file unchanged; destination not corrupted |

### FR-33 — Settings store and defaults (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR33-AC1 | [U]/[I] | Table over every catalogue key (`engine-spec §4.5`): default, min, max, wrong type, out-of-range | Defaults and bounds per table; invalid → `E_INVALID_PARAM`; `data.field` = `values.<key>` per engine-spec (AC says "the key" — G-07) |
| T-FR33-AC2 | [I] | `settings.set` one valid + one invalid key; then a valid batch; restart | First: nothing applied; valid batch applied and survives restart |
| T-FR33-AC3 | [I] | `settings.get {}` | Returns exactly `capture.file_types` and `capture.excluded_sites` |
| T-FR33-AC4 | [U]/[I] | `state.json` with settings section missing / corrupt | Falls back to defaults; engine still starts. "with a warning" — warning observable unspecified (log line / API field) |

### FR-34 — Local API transport and descriptor (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR34-AC1 | [P] | Conformance: valid call; parse error → `-32700`; batch array; missing `id`; wrong `jsonrpc`; unknown method → `-32601`; `params` array → `-32602`; each `-32000` + `data.code`; `POST /other` → 404; `GET /rpc` → 405; 2 MiB + 1 body → 413 | Every row matches `engine-spec §6.4`; all others HTTP 200 |
| T-FR34-AC2 | [I] | Connect to the machine's LAN address :port; inspect listening sockets; check outbound connections | LAN connect fails; listener is `127.0.0.1` only; no outbound connection from the API |
| T-FR34-AC3 | [I] | While running: read `api.json` (fields, token regex `^[0-9a-f]{64}$`, port, pid live); clean exit; kill -9 then restart | Exactly 4 fields; port accepts; file gone after clean exit; stale file replaced at next start with a new token |
| T-FR34-AC4 | [I] | `download.add` timing with a blackhole server (no response) | Returns `{jobId}` within 30 s (typically immediate); transfer continues in background; every method < 30 s |

### FR-35 — Local API token auth and origin guard (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR35-AC1 | [P] | No token; wrong token; token from a previous run; then `job.list` to confirm | Each → HTTP 401, body `{"jsonrpc":"2.0","id":null,"error":{"code":-32001,"message":"unauthorized"}}`; no state change |
| T-FR35-AC2 | [P] | `Host: evil.example`; non-loopback `Origin: http://evil.example`; `Host: 127.0.0.1:<port>` with no Origin; loopback Origin (`127.0.0.1`, `localhost`) | 403 for the first two; 200 for the last two. (`Origin: null` from the real WebView2 page is unresolved — G-18) |
| T-FR35-AC3 | [P]/[B] | Response headers; `fetch` from a `http://evil.example` page to the API | No `Access-Control-Allow-*` header; the browser cannot read a response |
| T-FR35-AC4 | [S]/[I] | Scan logs, responses, errors for the token; check `api.json` DACL; compare tokens across two starts | Token absent; owner-only DACL; tokens differ |
| T-FR35-AC5 | [U] | `token_matches` unit: 63-char, 65-char, uppercase, non-hex, valid, one char different at position 0 and at 63 | `false` for malformed; `true` only for equal valid tokens. The constant-time "no early exit" property has no black-box observable — **BLOCKED — G-17** (code review or timing only) |

### FR-36 — Local API method set (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR36-AC1 | [I] | Contract test per method in `engine-spec §6.5.2` + `§6.5.3`: happy path and every listed error row | All pass; unknown method → `-32601`; (a queue-reorder method is missing — G-10) |
| T-FR36-AC2 | [I] | `download.batch` with 3 items, middle invalid; 201 items | 3 results, same order; item 2 `ok:false` with `code` + `message` only; items 1 and 3 created; 201 → `E_TOO_LARGE` `field:"items"` `limit:200` |
| T-FR36-AC3 | [I] | `job.list` id order; filters `queue`, `state` with unknown values; `job.details` vs `job.details.segments` | Id order; unknown filter → `[]`; details segment list matches the plan |
| T-FR36-AC4 | [I] | `job.remove` complete with `deleteFile` true/false; on a downloading job; `job.set_limits` with bad `speedCapBps` / `maxConnections` | File deleted / kept; `E_STATE`; `E_INVALID_PARAM` `field` = offending key |
| T-FR36-AC5 | [I] | Every mutating call; kill engine immediately after the answer and restart; inspect returned `Job` | Change present after restart (persisted before answer); `Job` has exactly 8 keys: `id, state, url, filename, bytesTotal, bytesDone, speedBps, error` |

### FR-37 — UI progress sampling (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR37-AC1 | [I] | 100 active jobs; poll `job.list` at 10 Hz for 10 s | 100 `Job` objects; p95 service time ≤ 50 ms; ids neither lost nor duplicated |
| T-FR37-AC2 | [U]/[I] | Compare `job.status` progress against the `Progress` stream with a fixture clock | **BLOCKED for "verified against a fixture clock" — G-39** (no seam exposes the Progress stream vs the API); a unit check of the 250 ms bound on `apply_progress` cadence is possible |
| T-FR37-AC3 | [I] | Idle poll (no job changing); then pause/complete/error a job | Idle poll mutates nothing (state hash equal); new state visible on the next poll (≤ 1 s) |
| T-FR37-AC4 | [E] | Network trace of the UI over 10 s | Only requests to `127.0.0.1:<port>/rpc` |

### FR-38 — NMH installation, manifests, stdio framing (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR38-AC1 | [B]/[I] | Matrix B1–B4; after install read both manifests and the registry export; `connectNative("com.bloodidm.nmh")` → `hello` | `hello` round-trips; manifests == `nmh-protocol §13.2/§13.3`; keys == `§13.4` (64-bit view, HKCU per-user) |
| T-FR38-AC2 | [I] | `nmh-pipe`: declared length 1 048 577 (send header only, no payload); 0-byte frame; 1-byte frame; normal frames | > 1 MiB: host exits 0 without waiting for the payload (exits within 2 s); 0/1 byte: §3.1 bad-message handling; stdout contains only length-prefixed valid JSON frames |
| T-FR38-AC3 | [I] | `nmh-pipe` argv: wrong extension id; wrong add-on id; no positional arg; Chrome shape with `--parent-window=123` | Foreign → exit 2, empty stdout; `--parent-window` ignored, valid Chrome shape accepted |
| T-FR38-AC4 | [M]/[I] | Uninstall; export registry; list manifest files; check Edge/Opera keys | Both manifests + both keys gone; no Edge/Opera key ever written |

### FR-39 — NMH protocol v1 (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR39-AC1 | [P] | Contract test per method (`hello`, `ping`, `download.add`, `download.batch`, `media.found`, `job.status`, `job.pause`, `job.resume`, `job.cancel`, `settings.get`, `settings.set`) against `mock-engine`; send two requests and answer out of order | Happy path + each error row (`nmh-protocol §9.1`); `id` echoed verbatim; correlation by `id` works out of order |
| T-FR39-AC2 | [FZ] | Matrix F1–F6 (10 000 frames) via `nmh-pipe` | No host crash; stdout only valid frames; F1/F4 → port closed, exit 0; F2/F3/F5 → documented error, port stays open |
| T-FR39-AC3 | [P] | Limits: 8 193-char URL; 65 headers; 4 097-B header value; 501 cookies; 201 batch items; 65 settings keys; 17 in-flight requests against a stalled `mock-engine` | `E_TOO_LARGE` / `E_INVALID_PARAM` with the correct `data.field` (+ `limit`); 17th in-flight → `E_BUSY` |
| T-FR39-AC4 | [P]/[S] | Drive every method with cookie/Authorization sentinels against a running engine; scan all host messages | Token, cookie value and Authorization value absent from every response, error and event |
| T-FR39-AC5 | [P] | First request not `hello`; second `hello`; proper `hello` with engine up and down | `E_HANDSHAKE` for the first two; `hello` result has `protocol:1`, `host`, `engine.status` ready/unavailable |
| — | — | **Missing AC:** `job.changed` event (poll 1 s, 50 most recent non-terminal jobs, progress coalesced to 1/s, state change immediate, no events before `hello`) — **G-12** | — |

### FR-40 — NMH ↔ engine bridge (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR40-AC1 | [I] | Engine stopped: `hello`, `ping`, `download.add`. Start engine; `download.add` again on the same port | `hello` ok with `engine.status:"unavailable"`, `engine.version:null`; `ping` → `{"engine":"unavailable"}`; `download.add` → `E_ENGINE_UNAVAILABLE`; after engine start the call succeeds without reopening the port |
| T-FR40-AC2 | [I] | Restart engine (new token, new port); next call on the same port; replay old token against the new engine | Call succeeds by re-reading `api.json`; old token → 401 |
| T-FR40-AC3 | [P] | `mock-engine` records every request | `Authorization: Bearer <token>` on every call; method/params match `nmh-protocol §10.4`; no method outside it |
| T-FR40-AC4 | [P] | System proxy configured in Windows pointing at a capturing proxy; run NMH calls | No connection to the proxy or any host other than `127.0.0.1:<port>` |

### FR-41 — Browser download takeover (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR41-AC1 | [B] | B2 and B4: click a file link on the fixture site (with cookies) | Engine job created with same URL + page cookies + referer + UA; browser download cancelled; file lands in the category folder |
| T-FR41-AC2 | [B] | Engine stopped: click link. Engine killed mid-hand-off (3 s timeout and error paths): click link | Stopped: browser download completes normally, no takeover. Killed: browser download resumes and completes |
| T-FR41-AC3 | [B] | Click `blob:` and `data:` links; link to `http://127.0.0.1:8000/f`, `http://localhost/f` | Never handed off (no `download.add` seen by the NMH); browser completes them |
| T-FR41-AC4 | [B] | Click the same active URL twice | Browser download cancelled; existing job id shown to the user; only one job exists |

### FR-42 — Context menus and batch link download (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR42-AC1 | [B] | Fixture page: right-click link, image, video element, selected text with URLs, page | `download.add` (or batch) payloads contain URL, referer = page URL, cookies for the URL host, suggested name where present |
| T-FR42-AC2 | [B] | Page with 50 links (with duplicates); page with 300 links | 50 links → 50 results in order after dedupe. 300 links: **BLOCKED — G-23** ("batches ≤ 200 or a limit error" — either passes; the cap is not documented) |
| T-FR42-AC3 | [B] | Page with `javascript:`, `mailto:`, `ftp:` links; page with 0 links | Never sent; empty message, nothing sent |
| T-FR42-AC4 | [B] | Batch with one invalid URL among valid ones | Other jobs created; per-item results returned |

### FR-43 — Page media detection and toolbar popup (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR43-AC1 | [B] | Fixture page with `<video>`, `<audio>`, a fetched `.m3u8`, an `.mpd` | Badge 3 for the first page (video, audio, hls); `.mpd` reported as dash; `media.found` seen at the engine |
| T-FR43-AC2 | [B] | Open popup, click Download; click Copy URL | Job created with entry URL, referer, cookies; clipboard equals the exact URL |
| T-FR43-AC3 | [B] | Same URL twice in a tab; navigate the tab | Listed once; candidates reset on navigation |
| T-FR43-AC4 | [B]/[S] | B2 and B4; source review for page-world script injection | Works in both browsers; no page-world script injection — **weak pass/fail (review only) — G-24** |

### FR-44 — Extension lifecycle, permissions, builds (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR44-AC1 | [M]/[B] | `pnpm --dir ext test && pnpm --dir ext lint`; load both manifests in min + current browsers; store lints | All pass; zero load warnings; store lints clean |
| T-FR44-AC2 | [B] | Let the Chrome service worker go idle, then create a download | Worker wakes and takeover completes |
| T-FR44-AC3 | [M]/[S] | Review manifest permissions against the features used | No permission unused; host permissions only all-sites interception |
| T-FR44-AC4 | [S] | Inspect CSP; static scan for token / engine URL / eval / remote script | `script-src 'self'`; no `eval`, no remote script; no token string; no engine URL/port |

### FR-45 — Extension security boundary (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR45-AC1 | [S]/[B] | Scan extension files for token/port; inspect content-script APIs; send bad-schema message from content script to background | No token/port; no `connectNative` reachable from the content script; unknown type/bad schema rejected |
| T-FR45-AC2 | [B] | Download from host A with cookies set for host A and host B | `download.add.cookies` contains only host A's cookies |
| T-FR45-AC3 | [B] | Click links to `http://192.168.1.10/x.zip`, `http://127.0.0.1:8000/f`, `http://localhost/f`, `http://[::1]/f`, `file:///C:/x`; type `http://192.168.1.10/x.zip` in the Add URL dialog | None handed off (browser handles); Add URL dialog → engine job created |
| T-FR45-AC4 | [S] | Search extension for blocking `webRequest` header-rewrite listeners | None present |

### FR-46 — Six screens and their actions (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR46-AC1 | [E] | Walk all six screens (Dashboard, Active, Completed, Categories, Scheduler, Settings) against a seeded engine; map every engine action (`engine-spec §6.5`) to a UI control | Six screens with the content, fields and actions of `ui-spec §2`; every engine action reachable by pointer and keyboard (the "Stop" and "Re-download" mappings are open — G-27) |
| T-FR46-AC2 | [E] | For each screen force: slow first response (> 150 ms), empty data, API error, engine stopped | Skeleton after 150 ms with `aria-busy="true"`; empty state; error panel + Retry; offline banner with reconnect 1→10 s |
| T-FR46-AC3 | [E] | Playwright flow: Add URL dialog → download starts → pause → resume → complete → toast → Open folder; search/sort/filter | Each step visible; toast has Open / Open folder; rows match the query and sort order (Open folder observed through the shell stub) |
| T-FR46-AC4 | [E] | Make `settings.set` reject a value; make the engine fail a job with a long error text | Control rolls back + error toast; engine message shown verbatim, truncated with full text in the inspector (truncation length unspecified — G-28) |
| T-FR46-AC5 | [E] | Change quota and schedule on the engine side; reload screens | Dashboard quota bar and Scheduler cards equal `quota.status` and queue state; no invented values |

### FR-47 — Item states, progress and inspector (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR47-AC1 | [E] | Drive the engine through all 8 engine states; sample the rows | Correct badge glyph + text, progress behaviour and enabled action set within 1 s; connecting/assembling appear as downloading sub-labels; no state not reported by the engine (Stop / Re-download per G-27) |
| T-FR47-AC2 | [E] | Download 50 % known size; then unknown-size job | `aria-valuenow` integer 0–100 refreshed at most 1 Hz and equal to the engine percentage; unknown size → indeterminate bar, `aria-valuetext="size unknown"` |
| T-FR47-AC3 | [E] | Open inspector on a multi-segment job; on a range-refused job | Segment list equals `job.details.segments` (count, ranges, progress); range-refused shows the restart notice |
| T-FR47-AC4 | [E] | Select rows; press `P` twice; press `Delete` then confirm | `P` pauses then resumes; `Delete` removes after confirmation only |
| T-FR47-AC5 | [E]/[I] | Set per-item speed cap 100 KB/s in the inspector; check `job.set_limits`; clear it | Cap appears in the request; takes effect per FR-13; clearing sends null |

### FR-48 — Add URL and duplicate/conflict dialogs (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR48-AC1 | [E] | Paste three valid URLs; radio Start now; then radio Add to queue | Three jobs created with auto-assigned categories/folders; Start now → `start:true`; Add to queue → `start:false` (target queue unspecified — G-26) |
| T-FR48-AC2 | [E] | One valid + one invalid line; then Cancel after a valid line | Inline error under the box for the invalid line; no job for that line; valid line creates a job per D-1; Cancel creates nothing (G-25) |
| T-FR48-AC3 | [E] | Duplicate active URL: each of the three choices; then tick "Remember this choice" and repeat | Numbered copy / overwrite / resume behave as named; remembered choice applied automatically. Engine conflict policy blocked — G-09 |
| T-FR48-AC4 | [E] | Drop a URL on the window; press Ctrl+N | Dialog prefilled with the URL; Ctrl+N opens with focus in the URL box |

### FR-49 — Settings, categories, scheduler, quota screens (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR49-AC1 | [E] | Edit every Settings field from `ui-spec §2.6`; restart; enter out-of-bounds numeric values | Round-trips UI → API/shell → engine → UI and survives restart; connections bounds are 1–16 (FRD §5 #1; ui-spec still says 1–32 — G-40); invalid input refused at the bound |
| T-FR49-AC2 | [E] | Submit a bad schedule via the Scheduler screen | Control rolled back with the engine's error message |
| T-FR49-AC3 | [E]/[I] | Edit schedule, concurrency (1–10), quota on the screen; fake-clock integration | Schedule fires per FR-27; concurrency enforced; quota card equals `quota.status` |
| T-FR49-AC4 | [E] | Category add/edit/delete; New queue / Delete queue | Built-ins have no delete action; Main has no delete action; behaviour follows FR-29 / FR-26 |
| T-FR49-AC5 | [E] | Shell-only and v1.1 fields (proxy, clipboard, completion actions, default save folder, duplicate default) across restart | Values persist and show a "not yet enforced" note (note text unspecified — G-29; "default save folder" has no engine key — FRD §5 #4) |

### FR-50 — Glassmorphism design system and motion (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR50-AC1 | [S] | Scan component CSS for hard-coded colours (hex/rgb) outside `tokens.css`; sample computed styles | Zero hard-coded colours; spacing, radius, blur, shadow, type, motion values from CSS variables |
| T-FR50-AC2 | [E]/[S] | Check C1 contrast script over the `ui-spec §5.3` pairs; axe-core scan on all six screens | All pairs meet 4.5:1 (text) / 3:1 (focus/UI) and `#FFFFFF` on `#E5383B` is flagged large-text-only; axe reports zero serious/critical |
| T-FR50-AC3 | [E] | Emulate `prefers-reduced-motion: reduce`, and set Reduce motion = Always on | M4, M6 draw, M11, M12, M13 do not run; transitions complete synchronously |
| T-FR50-AC4 | [S]/[M] | Dependency scan; CSP check; asset list; logo clear-space / minimum-size measurement vs `LOGO.md` | Only vendored anime.js; no `unsafe-inline`/`unsafe-eval`; exactly three original SVGs; clear-space and min-size rules met (manual measurement) |
| T-FR50-AC5 | [E] | On every screen, count elements with computed `backdrop-filter` not `none` (adjust once, not per tick) | At most 3 at any time |

### FR-51 — Accessibility (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR51-AC1 | [E] | Keyboard-only run (`ui-spec AC-UI-6`): navigate (Alt+1..6, Tab), Ctrl+N add URL, pause/resume, delete with confirm, edit category, start/stop queue, edit settings | Every task completes with a visible focus ring at every step |
| T-FR51-AC2 | [E] | Right-click and Shift+F10 on one row, then on a multi-selection; Esc | `role="menu"` opens; only actions valid for the selection; focus returns to the row on Esc |
| T-FR51-AC3 | [E] | axe-core scan on all six screens (same run as FR-52) | Zero serious or critical violations |
| T-FR51-AC4 | [E] | Zoom/text scale 200 %; viewport 960×600; emulate `forced-colors: active` | No content or action lost (scrolling allowed); forced colours use system colours and no blur |

### FR-52 — UI performance (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR52-AC1 | [E] | `playwright test tests/ui` incl. `tests/ui/perf-100-items.spec.ts`: 100 downloading items updated at 10 Hz for 10 s | ≥ 95 % frames ≤ 16.7 ms; no long task > 50 ms; dropped-frame ratio < 5 %; DOM nodes < 4 000; ≤ 3 elements with non-`none` `backdrop-filter`. (Frame-measurement method unspecified — rAF timestamps assumed) |
| T-FR52-AC2 | [E] | Same run: axe scan; store trace in the UI test report | Axe passes (FR-51 AC3); trace file present in the report |
| T-FR52-AC3 | [E] | 100 jobs against the real engine API at its 10 Hz polling rate (not fixture data) | Same thresholds as AC1 |

### FR-53 — Clean-room provenance (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR53-AC1 | [S]/[M] | Script: every FR-01..FR-59 has ≥ 1 Source pointing to an evidence note, standard or frozen repo document | All 59 pass; no source cites vendor code or strings |
| T-FR53-AC2 | [S] | Scan release artifact strings/resources for the reference-product name, paths, registry keys, icon hashes, literals from the banned list | Zero hits |
| T-FR53-AC3 | [M] | Check the counsel-reviewed clean-room summary exists before PI; signed review checklist for the FRD + 3 companion specs | Exists and signed (external, manual — G-44) |
| T-FR53-AC4 | [S] | Inspect formats: state files are our JSON, NMH JSON envelope, API JSON-RPC 2.0; registry writes by installer only | Structural match; engine writes nothing to the registry |

### FR-54 — Input validation and hardening (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR54-AC1 | [FZ] | Matrix F1–F7: 10 000 malformed NMH frames + 10 000 malformed API requests | No crash, no hang, every rejection has the documented code; engine still answers `ping` |
| T-FR54-AC2 | [U]/[P] | CR/LF in a header value; header named `Range`, `Host`, `Accept-Encoding`, `Cookie`; filename `..`, `a\b`; 300-byte name | Rejected or sanitized per `engine-spec §1.5`; no header can inject a new line into the wire request (inspect encoded bytes) |
| T-FR54-AC3 | [I] | Path traversal attempts in `filename`, category folder (`folder` relative or `..`), temp path | Rejected (`E_INVALID_PARAM`) or confined; nothing read/written outside the chosen directory |
| T-FR54-AC4 | [FZ] | Nesting depth 9; 1 MiB + 1 NMH frame; 2 MiB + 1 API body | Rejected with documented code; process RSS stays within the FR-58 bound (≤ 300 MB with 100 jobs; no unbounded allocation in the body/head readers) |

### FR-55 — Credentials, secrets, local data protection (v1.0)

| ID | Kind | Input / steps | Pass condition |
|---|---|---|---|
| T-FR55-AC1 | [S]/[I] | After an authenticated, cookie-bearing download scan `%LOCALAPPDATA%\BloodIDM\` (except `credentials.json`) and `logs/` for sentinel secrets and the API token | Zero hits |
| T-FR55-AC2 | [I] | Check DACLs of `api.json` and `credentials.json`; restart engine and compare tokens | Current user only; token changes on every start |
| T-FR55-AC3 | [P] | Pause a job that used a stored secret; resume; separately let it be redirected to another host | Secret re-attached on the same host; cross-host request carries none (ties FR-16 AC3) |
| T-FR55-AC4 | [I] | `job.remove {deleteFile:true}` on a complete job; on a job whose file was already deleted; watch child processes | Only the job's own destination file deleted; missing file ignored; engine executes no downloaded file. (UI credential management described in FR-55 has no API in v1 — G-41) |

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
| T-FR57-AC3 | [BM] | Speed-cap run (S2/BM4) | Average 512 KB/s ±10 % over 30 s after 5 s warm-up; no 1 s window > cap + 64 KiB |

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
| T-FR59-AC2 | [M] | QA dry-run by someone who did not write the specs | Every FR id maps to ≥ 1 test with zero blocking questions — **fails as of this plan** because of the blocking gaps in §5 (G-01, G-02, G-05, G-06, G-09, G-10, G-11, G-13, G-14, G-16, G-17, G-18, G-21, G-22, G-23, G-35, G-39) |
| T-FR59-AC3 | [M] | Review each AC for input, observable, threshold; confirm manual ACs are flagged | Passes except the rows marked BLOCKED/vague in §5 |
| T-FR59-AC4 | [S] | Look for the spec freeze manifest listing the four spec files + two ADRs with commit hashes | **Not found** — `docs/` contains only `README.md`, `adr/`, `rea-evidence/`, `specs/` (G-33) |

---

## 5. Gaps — vague, contradictory or undecidable criteria

"Blocking" = a test cannot be written with a determinate pass/fail until the spec is fixed. "Contradicting" = two spec texts disagree. "Vague" = no observable. "Coverage" = a description rule has no AC.

| ID | Class | Spec sections | What is wrong | Needed to unblock |
|---|---|---|---|---|
| G-01 | Blocking / contradicting | FRD FR-13 AC1, AC2, AC4 (lines 375-381) vs FRD FR-13 Description (366-372), `engine-spec §3.3.1` (`effective_cap_bps`, `Limiter.pace`), `§3.5` inv 10 | FR-13 says a job's effective cap is `min(job, global)` and pacing is per job (`cap × 1 s + 64 KiB` per job), but AC1 expects **aggregate** 512 KB/s with three jobs, AC2 says "others share the remaining budget", AC4 says the paused job's "share" returns. `Limiter.pace` has one virtual clock per job and no aggregate bucket; 3 jobs × 512 KB/s = 1.5 MB/s under the formula. | Decide: global cap is per-job (rewrite AC1/AC2/AC4) or an aggregate global bucket (change engine-spec §3.3.1) |
| G-02 | Contradicting | FRD FR-26 AC2 (709-711) vs `engine-spec §4.3.4` (`attempts < cap`), `§4.8` inv 7 | With `retryCap = 2` the AC expects the job "retried twice and then stays error". Engine-spec increments `attempts` on each Failed run and allows a retry only when `attempts < cap`: initial run (attempts=1) → 1 retry → after that attempts=2 → stop. One retry, not two. | State whether cap = number of runs or number of retries |
| G-03 | Contradicting | FRD FR-15 AC1 (431-433) vs `engine-spec §4.3` (`pause`, `resume`, `cancel`), `nmh-protocol §6.8` | AC1 says "every other action returns `E_STATE`"; engine-spec makes pause-on-paused, resume-on-queued/connecting/downloading and cancel-on-cancelled **ok, unchanged**. §6.8 is the stated source-state rule. | Reword AC1 to "every non-allowed, non-idempotent action" |
| G-04 | Contradicting | FRD FR-15 AC2 (434-435) vs `engine-spec §3.3.5` ("pause latency ≤ 250 ms + one chunk write") | AC2 demands no active connection and state `paused` within 250 ms; the engine spec allows 250 ms plus one in-flight 64 KiB write | Set one bound in both places |
| G-05 | Contradicting | FRD FR-16 AC2 (460-462) vs `engine-spec §3.3.4` end note, `§2.4` | AC2: a 302 without `Location` is "retried under FR-12, then failed if persistent". Engine-spec: `RedirectWithoutLocation` is a transient `ProtoError` retried **indefinitely**; only `TooManyRedirects` and `UnsupportedTransferCoding` are terminal. | Add a terminal rule/attempt cap or drop "then failed" |
| G-06 | Vague / contradicting | FRD FR-20 AC1, AC4 (549-554) vs FR-20 Description (543-545), `engine-spec §2.4` (`open`), `§3.3.4`, `§8.2` | TLS failure is "retried according to FR-12 like any other transient network failure", so the job stays in retry, yet AC1 says "the request fails, zero bytes are saved" and AC4 says "fails the attempt without writing any file or state beyond the job's error/retry accounting". Is the expected job state `error`, or still `connecting`/`downloading` retrying? | Define the observable: attempt-level failure only, or job-level state + when |
| G-07 | Contradicting | FRD FR-33 AC1 (913-914) vs `engine-spec §4.3` `settings_set`, `§6.5.2` (`data.field` = `values.<key>`), `nmh-protocol §6.9` (field = the key) | Three texts give two different `data.field` values for an invalid `settings.set` entry (`<key>` vs `values.<key>`). | Pick one (engine-spec's `values.<key>` is the API contract this plan assumes, D-4) |
| G-08 | Contradicting | FRD FR-08 AC3 (250-251) vs `engine-spec §3.3.1` `grow` / `split_candidate` / `can_grow` | "4 MiB → 4 segments of 1 MiB; 5 MiB → 4 × 1.25 MiB" assumes splits happen before any byte is committed and the >1 s gate is met; `grow` splits at `cur + remaining/2` (`cur = start + done`), so segment sizes depend on wall-clock progress at split time | State the test precondition (paused/slow server) or assert only bounds (≥ 1 MiB, tiling) |
| G-09 | Blocking | FRD FR-30 AC1, AC2, AC4 (815-822), FRD §5 #6 (line 1680) vs `engine-spec §4.3 add_job`, `§5.3.5` | No conflict policy exists in the engine contract: no parameter on `download.add`, no setting key, no numbered-copy naming. FR-30 AC1/AC2/AC4 cannot be tested through the API. | Add conflict policy + numbered-copy naming to engine-spec (FRD §5 #6 already says so) |
| G-10 | Blocking | FRD FR-26 AC5 (716-717), `ui-spec §2.2` (line 92 "reorderable list") vs `engine-spec §6.5.2/§6.5.3`, FRD FR-36 table (993-994) | No API method reorders queue items (`queue.add_job` appends, `queue.remove_job` sends to Main). "Reordering persists across a restart" is unreachable. | Add `queue.reorder` / move-up-down method |
| G-11 | Blocking | FRD FR-25 AC1 (674-675) vs `engine-spec §6.5` (no media read method) | "table never exceeds its bound and is empty after an engine restart" and "exposes it to the UI" have no read path: `media.found` returns an id only. | Add a `media.list` (or equivalent) method |
| G-12 | Coverage | FRD FR-39 description (1078-1079) vs FR-39 ACs (1086-1098); `nmh-protocol §8` | The `job.changed` event has no acceptance criterion (1 s poll, 50 most recent non-terminal jobs, 1/s coalescing, immediate state change, none before `hello`). | Add an AC |
| G-13 | Vague | FRD FR-31 AC4 (857-858), FRD §5 #7 (line 1681) | "prints the 'already running' message and exits": message text, stream (stdout/stderr) and exit code are unspecified; engine-spec has no single-instance rule. | Specify text, stream, exit code; add to engine-spec |
| G-14 | Vague | FRD FR-31 AC5 (859-860) vs `engine-spec §5.3.3` (recover = clear parts, best-effort delete) and `§5.3.6` (quarantine) | "refuses the record with a diagnostic": which file, and no diagnostic is defined for `.bloodpart` (it is deleted best-effort); `state.json` version error → `Corrupt` + quarantine | Define per-file expected result and the diagnostic channel |
| G-15 | Vague | FRD FR-32 AC3 (886-888) vs `engine-spec §5.3.6` | After `state.json` is quarantined, `nextJobId` restarts at default while old id dirs remain; "re-derived from job.bloodpart on demand" does not say how ids / `nextJobId` continue or avoid collision | Specify id recovery after index loss |
| G-16 | Blocking | FRD FR-32 AC4 (889-890) vs `engine-spec §5.3` `sweep_orphans` | "reported by the startup sweep" and "explicit user removal" have no API method, log field or UI surface | Define where the report is exposed and the removal call |
| G-17 | Vague | FRD FR-35 AC5 (979-980), `engine-spec §6.3` `token_matches` | "inspects all 64 positions (no early exit)" has no black-box observable and `token_matches` is not on the API; a timing test is flaky | Accept code review / instrumented unit test as the evidence |
| G-18 | Blocking | FRD FR-35 AC2 (973-974), FR-04 AC2 (153-154), FRD §5 #5 (line 1679) vs `engine-spec §6.1` | WebView2 page with a file-like origin sends `Origin: null` (or none); the guard only accepts `http://127.0.0.1:<port>` / `http://localhost:<port>` → the real UI could get 403 | Resolve per FRD §5 #5 (shell serves a loopback origin or engine whitelists the app origin) |
| G-19 | Vague | FRD FR-18 AC3 (512-514) vs `engine-spec §1.5 sanitize_filename` | "`../../etc/passwd` → sanitized basename": sanitize replaces `/` with `_` giving `.._.._etc_passwd`; "basename" would be `passwd`. Expected literal unstated | State the expected literal (D-2 assumes `.._.._etc_passwd`) |
| G-20 | Vague | FRD FR-22 AC4 (598-599) | "fails with a size/protocol error" — which `FailCode`? (`protocol` assumed) | Name the code |
| G-21 | Blocking (v1.1) | FRD FR-23 AC5 (629-630), FR-23 Description (616-617) | "with a user choice picks that variant" — no input exists on `DownloadRequest`/NMH/API/UI. "Progress is shown as completed segments of the total" has no mapping on the `Job` wire object (only bytes) | Define the choice input and the segment-progress representation |
| G-22 | Blocking (v1.1) | FRD FR-24 AC2 (652-653) vs `engine-spec §1.4` `Job`, `§6.2` `JobDetailsView` | Two output files (video `.mp4` + `.audio.m4a`) but a job has one `dest_path`/`filename`; one job or two is undefined | Specify the job/output model |
| G-23 | Blocking | FRD FR-42 AC2 (1174-1175), FR-42 Description (1165-1169) | "300 links is handled per the documented cap (batches ≤ 200 or a limit error), never silently truncated": either outcome passes and no cap is documented | Pick one behaviour and its threshold |
| G-24 | Vague | FRD FR-43 AC4 (1201) | "no page-world script injection is required for v1.0 detection" is a review statement, not a pass/fail observable | Restate as a checkable property (e.g. manifest content_scripts world = ISOLATED) |
| G-25 | Vague / contradiction | FRD FR-48 Description (1333-1336) vs FR-48 AC2 (1342-1343), `engine-spec §4.3 batch_add` | Batch is "atomic at dialog level … or creates every valid item with per-item errors — the chosen behaviour is recorded in the test plan", but AC2 says an invalid line creates no job for that line. Also the dialog's "username/password" field (1332) has no `DownloadRequest` field and URL userinfo is rejected (FR-05). | Fix the text to per-item (D-1) and drop or map the username/password field |
| G-26 | Vague | FRD FR-48 AC1 (1341-1342) | "Add to queue radio": which queue (Main? the selected/default queue?) is not stated | Name the target queue |
| G-27 | Vague | FRD FR-46 AC1 (1285-1287), FR-47 (1300-1306), FRD §5 #8, #9, #10 (lines 1682-1684) | The UI "Stop" row action and "Re-download" have unresolved engine mappings; "description" has no engine field | Resolve the §5 items (mapping documented at PG) |
| G-28 | Vague | FRD FR-46 AC4 (1292-1293), `ui-spec AC-UI-12` | "truncated with the full text in the inspector": truncation length/rule not stated | Give a length or a CSS-based rule |
| G-29 | Vague | FRD FR-49 AC5 (1376-1377), FR-33 (908-910) | "show a note when not yet enforced" — text/observable unspecified; shell preference storage (location/format) is unspecified, so "survives a restart" for shell-only fields has no defined owner | Define the note and where shell prefs live |
| G-30 | Contradicting | `ui-spec §2.5` (line 128 "retry cap (blank/0 = unlimited)") vs `engine-spec §4.3.4`/`§6.5.1` and FRD FR-27 (727) | UI says 0 = unlimited; engine treats `null` = unlimited and 0 as a real cap (no auto-retry) | Fix ui-spec |
| G-31 | Contradicting | `nmh-protocol §7` (line 280 "terminal states: complete, error, cancelled") vs `engine-spec §1.5` (error → queued allowed), FRD FR-15 (421-422) | `error` is called terminal in one doc and resumable in the other | Fix nmh-protocol §7 wording |
| G-32 | Coverage / vague | FRD FR-12 Description (342-343) has no AC; FR-28 AC1 (764-765) | Timeouts (connect 30 s, head 30 s, idle 30 s, 90 s after > 2 failures) have no acceptance criterion. FR-28 AC1 says "after ~50 MB (± one 64 KiB read), state queued/paused" — the state is conditional | Add a timeout AC; make the quota-stop state exact |
| G-33 | Missing artifact | FRD FR-59 AC4 (1621-1622) | "The spec freeze manifest lists the four spec files and the two ADRs with their commit hashes" — no manifest file exists under `docs/` (listed: `README.md`, `adr/`, `rea-evidence/`, `specs/`) | Commit the manifest or name its path |
| G-34 | Vague | FRD FR-02 AC1 (112-113), FR-59 AC2 (1617-1619) | "plus data fixtures" — where fixtures may live is not stated; the dry-run has blocking gaps (this §5) | Name the fixture folder; close blocking gaps |
| G-35 | Vague | FRD FR-01 AC3 (97), FR-01 Description (89-90) | "refuses with a clear message" — text unspecified; "install must take under 5 minutes" has no AC | Give the message / add the AC |
| G-36 | Vague | FRD FR-14 AC3 (406-407) | "before a part is written; parts kept" — a fresh job has no parts to keep | Limit "parts kept" to resumed jobs |
| G-37 | Vague | FRD FR-14 AC5 (409-410) | "no extra copy when on the same volume" has no observable (rename vs copy) | Accept "single-segment fast path taken (no staging file, `part-0` renamed)" as the check |
| G-38 | Vague | FRD FR-52 AC1 (1446-1449), `ui-spec §8.9` | Frame timing method (rAF timestamps / tracing / devtools) is not specified | Name the measurement method |
| G-39 | Blocking | FRD FR-37 AC2 (1032-1034) vs `engine-spec §6.8` | "never older than 250 ms relative to the engine's Progress stream (verified against a fixture clock)" — no API returns the Progress stream and no fixture-clock seam is specified | Define the seam or restate as a cadence test on `apply_progress` |
| G-40 | Contradicting (known) | `ui-spec §2.6` (line 145 "1–32"), `ui-spec §2.2` (line 90 "Sync queue"), `ui-spec §2.5` (line 125 "Leave queue when complete") vs `engine-spec §0.5`/`§4.3`, FRD §5 #1–#3 (lines 1675-1677) | Known UI/spec contradictions; FRD says the engine wins and ui-spec is fixed at PG | Fix ui-spec; tests use 1–16, Main only, no leave-queue toggle |
| G-41 | Contradicting | FRD FR-55 Description (1518-1519) vs `engine-spec §5.3.7` (credential API deferred), `§0.6` | FR-55 says site credentials are entered through the UI and listed without passwords; engine-spec has no credential API in v1 (`download.add` is the only writer) | Defer the sentence to v1.1 or add the API |
| G-42 | Contradicting | FRD FR-26 AC3 (712-713) vs `engine-spec §4.3` `queue_stop` | "active jobs of that queue become paused within 1 s" — an `assembling` job cannot be paused (`§1.5`) | Say "connecting/downloading jobs" |
| G-43 | Vague (v1.1) | FRD FR-23 AC1 (620-621), FR-25 AC3 (678-680) | "Fixture VOD playlists (20 segments)" and "15-vector classification table": only 4 of the 15 vectors are enumerated | List all vectors |
| G-44 | Manual | FRD FR-53 AC3 (1473-1474) | Counsel-reviewed summary — not testable in-repo | Keep as manual gate item |
| G-45 | Manual | FRD FR-03 AC3 (134), FR-44 AC1 (1222-1223) | Store lint results come from external store review | Record the lint output |
| G-46 | External | FRD FR-02 AC3 (116-117) | "The PC spike (`AGENT.md:100-102`) passes … with the recorded Blood compiler commit" — the referenced document is outside `docs/specs` and `docs/adr` | Point to the recorded spike evidence |

**Blocking gaps (must close before the affected tests can be built):** G-01, G-02, G-03, G-05, G-09, G-10, G-11, G-13, G-14, G-16, G-17, G-18, G-21, G-22, G-23, G-35, G-39.

---

## 6. Coverage summary

| Check | Result |
|---|---|
| FRs covered | FR-01 – FR-59 (all 59 have a subsection) |
| ACs mapped to a `T-…` row | every AC in FRD §2 is represented; rows marked **BLOCKED** are listed above |
| v1.1 ACs (FR-17 AC3, FR-21 AC1–2, FR-22, FR-23, FR-24, FR-25 AC3–4) | listed and marked DEFERRED |
| Manual-only ACs | T-FR01-AC1/AC2/AC3, T-FR02-AC3, T-FR03-AC3, T-FR44-AC1/AC3, T-FR53-AC3, T-FR56-AC3, T-FR59-AC2/AC3 |
| Matrices required by the ask | browser §3.1, HTTP/HTTPS/FTP/HLS/DASH §3.2, resume §3.3, pause/resume §3.4, speed cap §3.5, 1 GB 16-part §3.6, crash recovery §3.7, NMH fuzz §3.8 |

## 7. What was verified while writing this plan

- Specs and ADRs were read in full (line counts in the source table).
- `docs/` directory listing was checked for a freeze manifest: `README.md`, `adr/`, `rea-evidence/`, `specs/` — none found (G-33).
- **No test in this plan was executed** — no code, binary, or test harness exists yet.

