# Blood IDM — Functional Requirements Document (FRD)

**Status:** PB spec freeze · **FRD version:** 1.0 · **Date:** 2026-12-25
**Product:** Blood IDM 1.0 — free, open-source, IDM-class download manager for Windows
**Scope:** Windows 10/11 x64 · Chrome + Firefox · 100% Blood core · glassmorphism UI

| Companion document | Owns |
|---|---|
| `docs/specs/engine-spec.md` | engine module contracts (`bloodidm.*`), Job model, transfer policy, queue/scheduler/quota/categories/settings, `.bloodpart` store, local JSON-RPC API |
| `docs/specs/nmh-protocol.md` | browser ↔ native messaging host ↔ engine protocol, envelopes, error codes, host manifests/registration |
| `docs/specs/ui-spec.md` | screens, design tokens, motion, interaction/accessibility, UI performance |
| `docs/adr/0001-module-boundaries.md` | module ownership, data flow, FFI boundary |
| `docs/adr/0002-state-and-clean-room.md` | state store, API token auth, clean-room policy |

**Clean-room.** This document states behaviour only. Every requirement cites either a behaviour fact from
`docs/rea-evidence/*.md` or a public standard (or a frozen repo document that itself does so). No vendor
code, string, decompiler output, icon, layout, config format, field name or wire opcode is reproduced
(`AGENT.md:22-30`; `ADR 0002:61-77`). Where evidence and a standard disagree, the standard wins; where
both are silent, the requirement is marked `[choice]` and is ours to change.

## 0. How to read this document

- **MUST / MUST NOT / SHOULD** follow RFC 2119 meaning.
- Every requirement has a permanent id (`FR-nn`), a **Description**, numbered **Acceptance criteria**
  (`AC-n`, testable), a **Source** and a **Target**:
  - **v1.0** — in the frozen v1.0 contracts (`engine-spec.md`, `nmh-protocol.md`, `ui-spec.md`).
  - **v1.1** — in product scope and frozen here, but deferred out of the v1.0 engine contract
    (`engine-spec §0.6`); lands after the HTTP/HTTPS core ships.
- **Source notation:**
  - `E:<note>:<lines>` = `docs/rea-evidence/<note>`, line numbers in that note.
  - `S:<standard> §x` = a public standard clause.
  - `AGENT.md:<lines>`, `ADR 000x:<lines>`, `<spec> §x` = frozen repo documents.
  - `[choice]` = our product decision where evidence and standards are silent.
- **Freeze rule:** after gate PB an FR is never renumbered or deleted; a change is a new FR (or an ADR
  amending it) with its own AC.

## 1. Scope

### 1.1 In scope (v1.0 unless marked)

| Area | Covered by |
|---|---|
| Platform, 100% Blood core, browser scope, UI runtime | FR-01 – FR-04 |
| Download engine: connections, dynamic split, range/fallback, resume, retry, speed limit, assembly, states | FR-05 – FR-15 |
| Protocols: HTTP/HTTPS, redirects, auth, framing, encoding, TLS; FTP, HLS, DASH, media sniffing (v1.1) | FR-16 – FR-25 |
| Queues, scheduler, traffic quota, categories, naming/duplicates | FR-26 – FR-30 |
| State persistence, crash recovery, settings store | FR-31 – FR-33 |
| Local JSON-RPC API: transport, token auth, methods, UI progress sampling | FR-34 – FR-37 |
| Browser integration: native messaging host, protocol, bridge, takeover, menus, media detection, extension lifecycle/security | FR-38 – FR-45 |
| Desktop UI: screens, item states, dialogs, settings, glass design, accessibility, UI performance | FR-46 – FR-52 |
| Security: clean-room provenance, input hardening, secrets | FR-53 – FR-55 |
| Non-functional targets: 1 GiB @ 16 parts, crash/resume durability, scale, traceability | FR-56 – FR-59 |

### 1.2 Out of scope for v1.0 / never (with upgrade path)

| Feature seen in evidence or UI mock-ups | v1.0 | Add when |
|---|---|---|
| FTP, HLS, DASH, engine-side manifest sniffing, proxy modes, Digest/Basic challenge auth | **v1.1** (FR-21 – FR-25, FR-17 second half) | after the HTTP/HTTPS core passes gate PD (`engine-spec §0.6`) |
| HTTP/2, HTTP/3 | never in v1.x | when HTTP/1.1 perf target FR-56 passes and Blood TLS offers ALPN |
| RTMP / MMS / RTMPE streams, FLV parsing, site-specific extractors (video sites) | not planned | product decision |
| Encrypted/protected HLS-DASH (DRM, `EXT-X-KEY` ≠ NONE), live playlists | not planned | protected-content policy + key handling exists |
| HLS/DASH remux/mux to MP4, audio+video mixing | not planned | an ISO-BMFF muxer exists (v1.1 concatenates segments only) |
| SOCKS proxy, PAC script parsing (OS proxy = System mode), FTP-through-proxy | not planned | FR-21 lands |
| Site Grabber, sync queue | not planned | — |
| Clipboard URL monitoring | **v1.1** (shell) | UI switch exists (`ui-spec §2.6`); `engine-spec §0.6` defers it |
| Queue completion actions (open file, exit, shut down, hang up) | **v1.1** (shell) | `ui-spec §2.5` shows controls; engine emits queue state |
| Tray menu, minimised-progress window | **v1.1** (WebView2 shell) | shell feature, not HTML UI (`ui-spec §10`) |
| In-page video overlay panel | not in v1 | toolbar popup (FR-43) covers detection and download |
| Command-line add, wildcard URL batch expansion, tips, update check, dial-up/VPN, sounds | not in v1 | — |
| Whole-file hash/checksum | not required | optional integrity add-on; integrity rests on tiling + size check (`engine-spec §8.3 #6`) |
| Registry storage of state | rejected | JSON files under `%LOCALAPPDATA%\BloodIDM\` (ADR 0002) |
| Loopback WebSocket channel, page injection, browser-process hooking | not built | `nmh-protocol §15` |

### 1.3 Placeholder note for phase labels

FR-01..FR-59 are frozen in the FRD at PB. A v1.1 FR stays in the frozen set (it has source and AC) and is
not implemented as part of the v1.0 engine contract; the PD/PE/PF/PG test plans cover v1.0 FRs only.

---

## 2. Requirements

### 2.1 Platform, core language, browser and UI scope

#### FR-01 — Windows platform scope · v1.0

**Description.** Blood IDM runs on Windows 10 (22H2 or later) and Windows 11, x64 only. One per-user
installer, no administrator elevation for the default install; the WebView2 Evergreen Runtime is required
and the installer installs it when missing. Linux, macOS and ARM64 are not supported. A clean-VM install
must take under 5 minutes with no developer tools present.

**Acceptance criteria.**
- AC1: On a clean Windows 10 22H2 x64 VM and a clean Windows 11 x64 VM the installer completes without a
  UAC prompt and Blood IDM starts.
- AC2: Uninstall removes program binaries, the NMH host manifests and the Chrome/Firefox registry keys
  (`nmh-protocol §13.4`) and leaves user data unless "remove user data" is checked.
- AC3: On an ARM64 machine the installer exits non-zero and prints `Blood IDM requires Windows 10/11 x64.`; no Linux or macOS package is built.
- AC4: On a clean VM the time from starting the installer to the first window opening is < 5 minutes,
  recorded in `logs/install_<date>.md` by the PI fresh-VM run (VM image, installer start time,
  first-window time, elapsed seconds).

**Source.** `AGENT.md:46-47`, `AGENT.md:125-128`; `ADR 0001:17-18`; `E:protocols-and-media.md:3-4`
(reference binary is x86; our x64 scope is `[choice]`).

#### FR-02 — 100% Blood core · v1.0

**Description.** The download engine (`engine/`), native messaging host (`nmh/`) and WebView2 shell are
written in Blood only. No core logic is written in C, C#, Rust, Go, Python or Node. Foreign calls happen
only through Blood's FFI, only after the Blood Readiness Gate passes (`AGENT.md §4`), and only inside
`engine/os/`. `ext/` (JavaScript) and the `ui/` frontend (HTML/CSS/JS) are the only non-Blood sources,
because the browser and WebView2 require them. If Blood cannot carry the core, the only route is the
WAIT-mode ADR and a human decision (`AGENT.md:140-145`) — never a silent fallback language.

**Acceptance criteria.**
- AC1: A repo scan of `engine/` and `nmh/` finds only `.blood` source files; test-only data under `tests/` is excluded from the scan.
- AC2: A release artifact contains no C/Python/Node runtime for the core; foreign symbols appear only in
  `engine/os/`.
- AC3: The PC spike (`AGENT.md:100-102`) passes on Windows with the recorded Blood compiler commit before
  any PD task starts.

**Source.** `AGENT.md:36-39`, `AGENT.md:130-145`; `ADR 0001:24-33`, `ADR 0001:73-79`;
`engine-spec §0.1`.

#### FR-03 — Browser scope: Chrome and Firefox only · v1.0

**Description.** Supported browsers are exactly Chrome (MV3, version 109 or later) and Firefox
(WebExtension MV3, 115 ESR or later). One shared extension source tree produces both builds; only the
manifest and a small browser shim differ. Edge, Opera, Chromium clones and Safari are neither built nor
registered with a native messaging host.

**Acceptance criteria.**
- AC1: Both builds install and pass the smoke flow (`hello` → download takeover → job created → job complete)
  on the minimum supported version and on the current stable version of each browser.
- AC2: `ext/` holds one shared source tree; per-browser differences are limited to manifest fields and one
  shim module.
- AC3: Chrome Web Store and addons.mozilla.org lint pass with zero errors (gate PF; external — the store lint result is attached to the release checklist).
- AC4: The installer writes native-messaging registry keys for Chrome and Firefox only
  (`nmh-protocol §13.4`).

**Source.** `AGENT.md:46-47`, `AGENT.md:112-116`; `E:browser-integration.md:40-48`;
`nmh-protocol §13.4`.

#### FR-04 — UI runtime: WebView2 shell + static frontend · v1.0

**Description.** The desktop UI is a thin WebView2 host window (Blood) loading a static HTML/CSS/ES-module
frontend. No SPA framework, no bundler, no CDN, no web fonts; the single vendored dependency is
`anime.min.js`. The frontend is served by the engine's loopback listener as static files (`GET /ui/…`
from `ui_root`, no token, `GET` only, `/ui` and `/ui/` → `index.html`, CSP header on `.html` —
`engine-spec §6.1`), so the document origin is exactly the API origin
`http://127.0.0.1:<api-port>` (`<api-port>` = the `port` in `api.json`), the loopback origin the Origin
guard accepts (`FR-35`); the page calls `POST /rpc` same-origin and the shell injects the token at
runtime. The shell additionally exposes a small bridge (`window.bloodShell`) for actions the page cannot
do itself: open file, reveal in folder, path picker, shell preference get/set. The frontend reads and
changes all state exclusively through the local API (`FR-34` – `FR-37`), has a strict CSP
(`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:`; `connect-src 'self'`),
and never touches the file system or the network directly. **Origin/path decision:** the document is
served at `/ui/` on the **API port** (`engine-spec §6.1`); `ADR 0001 Amendment A` (revised) and
`ui-spec §1`/`AC-UI-13` now state the same route — a separate `<ui-port>`, `/app/`, `file://` or
virtual-host origin would be rejected by the guard or is not routed (`§5 #5`).

**Acceptance criteria.**
- AC1: `ui/` loads offline with the strict CSP (no `unsafe-inline`, no `unsafe-eval`); the only JS
  dependency is the vendored `anime.min.js`.
- AC2: The UI document is loaded from `http://127.0.0.1:<api-port>/ui/index.html` and every `fetch`/XHR
  is a same-origin `POST http://127.0.0.1:<api-port>/rpc`; a trace shows no request to any other
  origin; every `/rpc` request carries `Origin: http://127.0.0.1:<api-port>` and no request carries
  `Origin: null` or another port; a request from any other origin is rejected by the API guard
  (`FR-35`).
- AC3: The token is injected at runtime by the shell (config object); `/ui/…` needs no token and serves
  no file outside `ui_root`; the token appears in no HTML file, no committed source and no log.

**Source.** `AGENT.md:5-6`, `AGENT.md:117-120`; `ADR 0001:29`, `ADR 0001:37-66`; `ui-spec §1`;
`E:ui-behavior.md:19-28` (behaviour only, no layout copied).

### 2.2 Download engine

#### FR-05 — URL acceptance and normalization · v1.0

**Description.** URLs come from the UI, the local API or the browser extension. A URL is accepted when it
is an absolute `http` or `https` URL with valid host (domain, IPv4 or bracketed IPv6), optional port and
no userinfo; it is at most 8192 bytes; the fragment (`#…`) is stripped; scheme and host are lowercased;
the default port (80/443) is filled; the path always starts with `/`. Any other scheme (`ftp` in v1.0,
`file`, `javascript`, `data`, `mailto`, …), empty input, userinfo, an invalid host/port/path or bad
percent-encoding is rejected with a typed error that names the offending scheme without echoing the
input. Internationalized (non-ASCII) hosts are rejected in v1.0.

**Acceptance criteria.**
- AC1: Table test: URLs differing only in scheme case, host case, default port or fragment normalize to the
  same canonical text; normalization is idempotent (`engine-spec §1.3`, §1.8).
- AC2: `ftp://host/f`, `file:///C:/x`, `javascript:alert(1)`, `data:text/plain,x`, `mailto:a@b`, empty,
  > 8192 bytes, `user:pass@host`, port 0/70000, `%zz` are rejected; the error carries the scheme name and
  never echoes credentials.
- AC3: Via the NMH, a rejected URL answers `E_INVALID_PARAM` with `data.field = "url"` (and
  `data.scheme` when the scheme was the problem), per `nmh-protocol §9.1`.

**Source.** `E:protocols-and-media.md:23`, `E:protocols-and-media.md:28`; `E:browser-integration.md:68`;
`S:RFC 3986 §3, §3.5, §5`; `nmh-protocol §6.1`; `engine-spec §1.3`, `engine-spec §2.6`, `engine-spec §6.5.1`.

#### FR-06 — Effective connection cap · v1.0

**Description.** The setting `general.max_connections` (default 8, valid range 1–16) is the global cap.
Optional per-server overrides (`network.per_site_caps`: host, max connections 1–16) take precedence for
their host (`site_key` = lowercase host). The effective cap of a job is
`clamp(min(job.max_connections, per-site cap or global cap), 1, 16)`. A job never has more active
connections than its effective cap, and every active connection owns exactly one segment range.

**Acceptance criteria.**
- AC1: Fresh profile: effective cap is 8; `0`, `17` and non-integer values are rejected with
  `E_INVALID_PARAM`.
- AC2: With a per-site override of 3 and global 8, a job for that host never exceeds 3 active connections;
  a job for another host never exceeds 8.
- AC3: With cap 1 exactly one connection is ever opened (and no Range splitting occurs).
- AC4: At every moment `1 ≤ active ≤ effective cap ≤ 16` while a job is downloading
  (`engine-spec §3.5` invariant 3).

**Source.** `E:engine-segmentation.md:11-15`; `E:queue-and-state.md:75-79`; `engine-spec §0.5`,
`engine-spec §4.5`; `[choice]`: range 1–16 so the PD gate's 16-part target (`AGENT.md:107-109`) is
reachable.

#### FR-07 — Initial request, size and range capability · v1.0

**Description.** A new job first sends one `GET` with **no** `Range` header. From that response the engine
learns the total size (Content-Length or 206 `Content-Range` total), the explicit range support
(`Accept-Ranges: bytes` ⇒ yes; `none` ⇒ no; absent ⇒ unknown), the validators (ETag, Last-Modified) and
the content coding. A job is rangeable (can be split) only when the total is known and > 0, range support
is explicitly yes, the body is framed by Content-Length and the coding is identity: then it starts with
one segment `[0, total−1]` on that connection. Otherwise it downloads as a single stream from byte 0 to
EOF (no `Range` is ever sent, effective cap 1). A zero-byte response completes immediately. The file name
is resolved once, before the first body byte: `Content-Disposition` (RFC 8187 `filename*` then
`filename`), else the suggested name from the request, else the last path segment of the URL; then
sanitized (`FR-18`, `FR-30`).

**Acceptance criteria.**
- AC1: Server with `Content-Length: N`, `Accept-Ranges: bytes`, identity coding → after the probe the job
  is `downloading`, has one active connection, `bytesTotal = N`, and the first request had no `Range`.
- AC2: Chunked response, `Accept-Ranges: none`, no `Accept-Ranges`, unknown length, or a non-identity
  `Content-Encoding` → no `Range` header is ever sent, active connections stay 1, the saved file equals the
  body bytes, and the UI shows "size unknown".
- AC3: Zero-length 200 response → state `complete` and an empty destination file exists.
- AC4: A server that answers the probe with 206 whose `Content-Range` starts at 0 is accepted as a full
  response; any other start value is a malformed response (retry).
- AC5: Filename precedence and sanitizing follow `engine-spec §1.5`; the name never changes after the
  first accepted response.

**Source.** `E:engine-segmentation.md:16-18`, `:40-42`, `:47-48`, `:49-50`, `:60-62`;
`E:protocols-and-media.md:30`, `:36`; `S:RFC 9110 §8.6, §14.3, §15.3.1, §15.3.7`; `RFC 6266`;
`RFC 8187`; `engine-spec §3.3.2`.

#### FR-08 — Dynamic split (connection growth) · v1.0

**Description.** While a job is downloading, not paused or stopped, active connections < effective cap,
more than 1 second has passed since the last growth and some segment has at least 2 MiB remaining, the
engine splits the segment with the largest remaining bytes at the midpoint of its remaining range: the
original segment keeps `[start, split−1]` and its progress; a new segment `[split, end]` starts at 0
progress and gets a new connection. When a connection finishes its segment and active < cap and a
splittable segment exists, the engine splits immediately without waiting for the 1 s gate. A segment is
never split when its remaining bytes are below 2 MiB, so every segment is at least 1 MiB.

**Acceptance criteria.**
- AC1: 64 MiB loopback download, cap 16, no speed cap: active connections grow 1 → 2 → … → 16, by the time
  path at most one growth per ≥ 1 s interval; reaching 16 connections takes ≤ 16 s from the first growth.
- AC2: Segments are non-empty, pairwise disjoint, at least 1 MiB, and tile `[0, total)` exactly at all
  times; the union of all requested ranges never overlaps (`engine-spec §3.5` invariant 1).
- AC3 (pure planning-rule unit test, independent of network timing): starting from a 4 MiB plan, repeated
  `grow` calls yield 4 segments of 1 MiB; from a 5 MiB plan, 4 segments of 1.25 MiB; `split_candidate`
  returns none when no segment has ≥ 2 MiB remaining. Consequently no segment is ever < 1 MiB, and an
  end-to-end run opens at most `floor(size / 1 MiB)` connections (the exact count reached depends on timing
  and speed).
- AC4: A non-rangeable or unknown-size job never grows (active stays 1).
- AC5: A growing job's new segment's first request is `Range: bytes=split-end` (start equals the split
  point, not 0).

**Source.** `E:engine-segmentation.md:19-24`, `:30-33`, `:181-186` (open questions);
`engine-spec §0.5`, `engine-spec §3.3.1`, `engine-spec §3.3.5` (the "halve the largest remaining range"
rule is `[choice]`); `S:RFC 9110 §14.2`.

#### FR-09 — Single-range requests and range-ignore fallback · v1.0

**Description.** Every ranged request carries exactly one `Range: bytes=start-end` (or `bytes=start-` to
the end of the resource); one request per connection, `Connection: close`, no multi-range requests and no
pipelining. A 206 must carry a `Content-Range` whose first byte equals the requested start; otherwise the
response is malformed and the attempt is retried. A 200 answering a ranged request means the server
ignored the range: the engine discards all parts, switches to one single stream from byte 0 and keeps
effective cap 1 for the rest of the run. A 416 on a ranged request is reconciled with the advertised
total: if the total changed, the plan is clipped to `[0, total)` (total 0 ⇒ complete empty); if the server
contradicts a consistent plan three times on the same segment, the job fails with an HTTP 416 error.

**Acceptance criteria.**
- AC1: A wire trace shows at most one `Range` per request and no `Range` on the probe; no request asks for
  multiple ranges.
- AC2: A server that ignores `Range` (always 200): the job restarts from 0 on one connection and completes
  with byte-identical content; old part files are removed.
- AC3: A 206 with `Content-Range` first ≠ requested start is retried; no byte is written from it.
- AC4: 416 cases: shrunk total → plan clipped and download finishes at the new size; `bytes */0` → job
  completes empty; three 416s with an unchanged total → job `error` (HTTP 416).

**Source.** `E:engine-segmentation.md:43-46`, `:47-48`, `:63-68`, `:148-150`;
`E:protocols-and-media.md:29`, `:31`; `S:RFC 9110 §14.1.1, §14.1.2, §14.2, §14.4, §15.3.1, §15.3.7,
§15.5.17`; `RFC 9112 §6.3`; `engine-spec §3.3.4`, `engine-spec §3.3.5`.

#### FR-10 — Resume validation and change detection · v1.0

**Description.** Resuming a job (after pause, restart or a failed run) first sends a probe
`Range: bytes=0-0`. The engine compares the stored total size, ETag and Last-Modified with the probe:
- any mismatch, or a stored unknown size → discard parts and restart from 0 (a server that reports no
  range support or answers the probe with a full 200 restarts as one single stream);
- otherwise → resume: each segment's next request starts at `start + committed`; segments already full
  are done; when none is left the job goes to assembly.
When neither the stored record nor the probe has an ETag or Last-Modified and the segment covering
offset 0 has at least 2048 committed bytes, the engine fetches `bytes=0-2047` and compares that with the
first 2048 bytes of the stored part; a mismatch restarts from 0. A resumed probe answered `416 */0`
completes the job as an empty file; other `416` restarts it. A 304 to a non-conditional request is treated
as a malformed response (retried).

**Acceptance criteria.**
- AC1 (unchanged resource, strong ETag): probe 206, then every request continues at `start + done`;
  byte-identical result; committed bytes are not re-fetched.
- AC2 (changed resource): changed total, changed ETag or changed Last-Modified each cause a restart from
  0; the old parts are deleted.
- AC3 (no validators): altered first 2048 bytes → restart; unchanged prefix → resume.
- AC4: Probe answered 200 → single-stream restart; `Accept-Ranges: none` → single-stream restart; stored
  unknown size → single-stream restart.
- AC5: After `job.resume` (or queue start) a job whose `.bloodpart` is intact completes without user
  re-entry of the URL or its non-secret headers.

**Source.** `E:engine-segmentation.md:98-111`, `:154-156`; `engine-spec §3.3.3`, `engine-spec §3.3.4`;
`ADR 0002:29-38`; `S:RFC 9110 §8.8.2, §8.8.3, §14.2, §14.4`.

#### FR-11 — Progress commit and resume offsets · v1.0

**Description.** Every segment has its own part file `part-<id>`; its on-disk length is the committed
byte count of that segment. Bytes are appended per completed read (at most 64 KiB), and a segment's
progress advances only after the append succeeded; a failed write truncates the part back to the previous
length and a failed read commits nothing. The resume record (`job.bloodpart`) is saved on every state
change, on every segment-set change and at most once per 1 s while bytes are landing. On load, a
segment's committed offset is `min(recorded done, part file length)`; a part longer than the recorded
commit is truncated to the recorded value.

**Acceptance criteria.**
- AC1: After a kill/restart at any moment, each segment's `done` equals `min(recorded, part length)` and
  the next request for that segment starts at `start + done`.
- AC2: No byte is counted twice: `downloaded = Σ segment.done` never exceeds the bytes received, and the
  final file size equals the sum of part sizes (`engine-spec §3.5` invariants 4, 8).
- AC3: A reader (or crash) never sees a half-written `job.bloodpart`: only the old or the new valid
  document exists; while downloading, the file is rewritten at most once per second.
- AC4: A simulated partial write does not advance `done`; the retry re-reads from the previous committed
  offset.

**Source.** `E:engine-segmentation.md:78-83`, `:93-100`, `:116-118`, `:132-133`;
`engine-spec §3.3.5`, `engine-spec §5.3.2`, `engine-spec §5.3.4`; `ADR 0002:29-33`;
`S:RFC 9110 §14.4`.

#### FR-12 — Retry, backoff, timeouts and terminal errors · v1.0

**Description.** Transient failures (connection reset, timeout, truncated body, malformed response head,
retryable TLS/network error, HTTP 408, 429 and 5xx) retry the affected segment from its committed offset
after a delay: 1 s, 2 s, 4 s, 8 s, 16 s, 32 s, then 60 s (cap) for consecutive failures of that
connection attempt. A server `Retry-After` (delta-seconds) replaces the backoff when it is larger, capped
at 300 s. Timeouts: connect 30 s, response head 30 s, body idle 30 s, and 90 s once a connection has more
than two consecutive failures. Transient retries continue until the job is paused, cancelled or its queue
is stopped — there is no job-level attempt limit. Permanent outcomes fail the job immediately (`error`
state) and are never retried: 401 (`Auth`), 403/404/407/410 and other 4xx except 408/416/429 (`Http`),
too many redirects (> 10) or an unsupported transfer coding (`Protocol`), out of disk space (`NoSpace`),
storage errors (`Storage`). An `error` job keeps its parts and can be resumed (`FR-15`).

**Acceptance criteria.**
- AC1: Fault-injecting mock that drops the connection at 30 %: the retry resumes at the committed offset;
  reconnect timestamps follow 1, 2, 4, 8, 16, 32, 60, 60 s within ±10 %.
- AC2: 503 with `Retry-After: 120` → next attempt ≥ 120 s after the response; `Retry-After: 600` → ≥ 300 s.
- AC3: 404, 403, 410 → `error` at once with no retry; 401 → `error` with `Auth`; an 11-hop redirect chain →
  `error` with `Protocol`; `Transfer-Encoding` with an unsupported final coding → `error`.
- AC4: Pausing while a retry delay is pending takes effect within 250 ms; a resumed job continues from the
  committed offset.
- AC5: The job-level retry volume is bounded only by pause/cancel/queue-stop (evidence shows indefinite
  retry); the queue-level retry cap (`FR-26`) bounds automatic re-runs.
- AC6: Timeout fixtures: a server that accepts the connection and never sends a response head → the
  attempt is aborted at 30 s (±0.5 s) and retried; a body that stalls for 30 s → the attempt is aborted
  and retried; after a third consecutive failure the idle limit becomes 90 s (±0.5 s).

**Source.** `E:engine-segmentation.md:74-90`, `:157-159`, `:190-191`; `E:protocols-and-media.md:34`;
`E:ui-behavior.md:65`; `engine-spec §0.5`, `engine-spec §2.3`, `engine-spec §3.3.4`, `engine-spec §3.3.5`,
`engine-spec §3.4`; `S:RFC 9110 §9.2.2, §10.2.3, §15.5.9, §15.5.17, §15.6.4`.

#### FR-13 — Speed limit · v1.0

**Description.** There is a global speed cap (`general.speed_cap_bps`, `null` = off) and an optional
per-job cap (`speedCapBps` on the job; UI shows it in KB/s where 1 KB/s = 1000 B/s). Each job is paced on
its own: a job's effective cap is the smaller of its own cap and the global cap (the one that is set, if
only one is; none = uncapped). The global cap is therefore a per-job ceiling, not a shared bucket:
N jobs under a global cap C can together use up to N × C. Pacing uses one leaky-bucket limiter entry per
job over all of that job's connections: after any 1 s interval a job has committed at most
`cap × 1 s + 64 KiB`; with no cap there is no wait. A changed cap takes effect within 1 s (on the next
read). Per-job caps survive pause/resume (`speedCapBps` is job state); the UI's "keep cap after
pause/resume" toggle only decides whether the UI clears the cap on pause.

**Acceptance criteria.**
- AC1: Uncapped 1 Gbps loopback server, global cap 512 KB/s, three active jobs: EACH job averages
  512 KB/s ±10 % over 30 s after a 5 s warm-up, and no job has a 1 s window above 512 KB/s + 64 KiB (the
  aggregate may be up to 3 × 512 KB/s — there is no shared bucket).
- AC2: Per-job cap 100 KB/s under a global cap of 1 MB/s: that job averages 100 KB/s ±10 %; each other
  job averages ≤ 1 MB/s ±10 % and > 100 KB/s (the global cap raises its limit; it is not shared with the
  first job).
- AC3: Cap `null` = unlimited; setting a cap on a running job via `job.set_limits` takes effect within 1 s;
  clearing it restores full speed within 1 s.
- AC4: Removing or pausing one capped job does not change the speed of the other jobs (each is paced only
  by its own effective cap).

**Source.** `E:engine-segmentation.md:112-114`; `E:ui-behavior.md:57`; `engine-spec §3.3.1`
(`effective_cap_bps`, `Limiter.pace`), `engine-spec §3.5` invariant 10; `[choice]`: enforcement point and
the KB/s unit.

#### FR-14 — Assembly and finalization · v1.0

**Description.** Before the first body byte of a run the engine checks free disk space (needed = remaining
bytes; on the destination volume too when it differs from the temp volume) and fails with a `NoSpace`
error that keeps the parts if space is short. When every segment is complete (or the plan is empty) the
job enters `assembling`: the engine verifies that the sum of part lengths equals the known total (else
`FinalSizeMismatch` → `error`), then either renames the single completed part to the destination
(single-segment fast path, same volume) or appends the parts in segment-id order through a bounded 1 MiB
buffer into a staging file next to the destination, fsyncs and atomically renames it onto the final name.
On success the parts and `job.bloodpart` are deleted. On any error the staging file is removed, the
previous destination file stays untouched and the parts are kept. An unknown-size single stream ends at
EOF and is finalized the same way. No whole-file hash is computed in v1.0; size consistency comes from
segment tiling and the final size check.

**Acceptance criteria.**
- AC1: A 64 MiB download split into 16 segments assembles byte-identically (SHA-256) to the source; after
  completion the job's temp folder contains no `part-*` and no `job.bloodpart`.
- AC2: Destination already exists: the old file stays intact until the final atomic rename; a failed or
  cancelled download leaves it untouched (a successful completion replaces it — file conflict policy in
  FR-30).
- AC3: Free space below the remaining bytes → job `error` (`no_space`) before any part file is created (a
  fresh job) or with the existing parts kept (a resumed job).
- AC4: A simulated I/O error during assembly → job `error` (`Storage`), no staging file survives, parts
  kept, destination unchanged, and `job.resume` re-assembles without re-downloading.
- AC5: A single-stream (unknown-size) download completes with the exact body bytes; no staging file
  `.<name>.bloodpart-tmp` remains in the destination folder; when the temp volume equals the destination
  volume the part is renamed into place (no copy).

**Source.** `E:engine-segmentation.md:120-138`; `engine-spec §3.3.6`, `engine-spec §3.3.7`,
`engine-spec §5.3.5`; `ADR 0002:36-38`; `S:RFC 9110 §8.6`.

#### FR-15 — Job states and user actions · v1.0

**Description.** A job has exactly one of eight states, with these wire names: `queued`, `connecting`,
`downloading`, `paused`, `assembling`, `complete`, `error`, `cancelled`. Legal transitions are exactly the
table in `engine-spec §1.5` (queued→connecting/paused/cancelled; connecting→downloading/assembling/paused/
complete/error/cancelled; downloading→assembling/paused/complete/error/cancelled; assembling→downloading/
complete/error; paused→queued/cancelled; error→queued; complete and cancelled are terminal; an illegal
action answers `E_STATE` with the current state). User actions: **Add** (start now or add to a queue
stopped), **Pause** (queued/connecting/downloading → paused; takes effect within 250 ms plus at most one
in-flight 64 KiB chunk write; committed bytes kept), **Resume** (paused/error → queued), **Cancel** (queued/connecting/downloading/paused → cancelled;
deletes the job's parts and `job.bloodpart`), **Remove** (only complete/error/cancelled; removes the record;
optionally deletes the finished file when `deleteFile` is true), **Retry** (= Resume from error, resets the
queue attempt count), **Set limits** (per-job speed cap and connection cap), plus **Pause all / Resume
all / Stop queue** (via the queues, `FR-26`). Errors carry a code (`http`, `auth`, `network`, `no_space`,
`storage`, `unsupported`, `protocol`, `internal`) and a short message shown verbatim to the user.

**Acceptance criteria.**
- AC1: Table-driven test: every allowed edge succeeds; the idempotent source states answer ok with the job
  unchanged — `pause` on `paused`, `resume` on `queued`/`connecting`/`downloading`, `cancel` on
  `cancelled`; every other source state answers `E_STATE` with `data.state` = the current state
  (`nmh-protocol §6.8`, `engine-spec §4.3`).
- AC2: Pause during a download: the state becomes `paused` within 250 ms plus at most one in-flight
  64 KiB chunk write; after that no further bytes are read or written and progress advanced by at most one
  chunk; resume continues from the committed offsets and the file completes byte-identically.
- AC3: Cancel during a download: state `cancelled` and the job's temp folder is gone; the job's record
  stays listed as cancelled until removed.
- AC4: Remove a complete job with `deleteFile: false` keeps the file; with `true` deletes it; removing a
  job in a non-terminal state answers `E_STATE`.
- AC5: `error` state is reachable only with a non-null error object and vice versa; a retry from `error`
  re-queues the job and clears the error.

**Source.** `E:ui-behavior.md:43-50`, `:107-110`; `E:queue-and-state.md:100-110`; `nmh-protocol §6.8, §7`;
`engine-spec §1.4`, `engine-spec §1.5`, `engine-spec §4.3`; `engine-spec §6.5.2`.

### 2.3 Protocols and media

#### FR-16 — HTTP redirects · v1.0

**Description.** Responses 301, 302, 303, 307 and 308 with a `Location` are followed by resolving
`Location` against the current URL (RFC 3986 §5) and re-issuing the same `GET` (with the same range) on a
new connection. At most 10 redirects are followed per attempt, then the job fails (`protocol`); a missing
`Location` is a malformed response. `job.url` becomes the resolved URL; the URL the user added
(`origin_url`) never changes. When the redirect crosses a different scheme, host or port, the engine drops
`Authorization` and `Cookie` (and does not forward any other secret header) for the rest of the run. v1
sends only `GET`, so no method rewriting is needed.

**Acceptance criteria.**
- AC1: Mock chain 302 → 301 → 307 → 200/206 downloads the final resource; `job.url` is the final URL and
  the destination filename follows the final filename rules.
- AC2: An 11th redirect fails the job with `protocol`; a 302 without `Location` is a malformed response
  and, like every other transient protocol error, is retried under FR-12 indefinitely until paused or
  cancelled (it never becomes terminal by itself).
- AC3: On a cross-origin redirect a captured request to the new origin contains no `Authorization` and no
  `Cookie` header; a same-origin redirect keeps them.
- AC4: A relative `Location: /files/a.zip` resolves against the current URL.

**Source.** `E:protocols-and-media.md:33-34`; `E:engine-segmentation.md:69-71`;
`engine-spec §2.3` (`classify`), `engine-spec §3.3.4`; `S:RFC 9110 §10.2.2, §15.4`; `S:RFC 3986 §5`.

#### FR-17 — HTTP authentication and credentials · v1.0 (pass-through) / v1.1 (challenge-response)

**Description.** *v1.0:* a browser- or UI-supplied `Authorization` header is passed through unchanged on
requests to the URL's own host; a 401 response fails the job with the `auth` error code (no interactive
prompt and no challenge-response in v1.0), and a 407 fails it with the `http` code. Secrets are never
logged and never written to `job.bloodpart` or `state.json`. *v1.1:* the engine answers a `Basic` 401
challenge itself (once per request) using the stored credential for the host, and `Digest`
(MD5 / md5-sess, qop=auth, stale=true retry once); a wrong credential fails with `auth` after one retry
and never loops; credentials are managed via the site-credential store (`credentials.json`, `FR-55`).

**Acceptance criteria.**
- AC1 (v1.0): A request carrying `Authorization` reaches the server unchanged; a 401 fails the job with
  `error.code = "auth"` and no retry loop; a 407 fails with `error.code = "http"`.
- AC2 (v1.0): After an authenticated 401 failure, neither log lines, API responses nor `.bloodpart` /
  `state.json` contain the `Authorization` value.
- AC3 (v1.1): A Basic-protected fixture: 401 → exactly one retry with a computed `Basic` header → 200;
  wrong password → one retry → `error` (`auth`); Digest fixture with a stale nonce → one retry with the
  new nonce → 200.

**Source.** `E:protocols-and-media.md:40-43`; `engine-spec §0.6`, `engine-spec §1.6`,
`engine-spec §3.3.4`, `engine-spec §5.3.7`; `S:RFC 9110 §11.6, §11.7`; `S:RFC 7617`; `S:RFC 7616`.

#### FR-18 — Response parsing, framing, filename and status mapping · v1.0

**Description.** The engine parses the status line and response headers with hard limits (≤ 100 header
lines, ≤ 64 KiB of head); obs-fold and lines without `:` are rejected; duplicate `Content-Length`,
`Location`, `Content-Range` or `Transfer-Encoding` with different values are rejected. Body framing is
`chunked` when `Transfer-Encoding`'s final coding is chunked, else `Content-Length`, else until close; a
truncated body is an error. Status handling: 200 = full, 206 = partial (must carry `Content-Range`),
301/302/303/307/308 = redirect (FR-16), 401 = auth (FR-17), 407 = permanent, 416 = range not satisfiable
(FR-09), 408/429/5xx = retry (FR-12), any other status = permanent error. File name: `Content-Disposition`
`filename*` (UTF-8) then `filename`, else the suggested name, else the URL's last path segment
(percent-decoded); then `sanitize_filename` (replaces `<>:"/\|?*` and control characters with `_`, trims
trailing dots/spaces, prefixes Windows device names, ≤ 255 UTF-8 bytes keeping a ≤ 16-byte extension).
Secret header values never appear in errors or logs.

**Acceptance criteria.**
- AC1: Fixture table covers every status class: 200, 206, 206 without Content-Range (malformed), 301/302/
  303/307/308, 401, 407, 416, 408, 429, 500, 503, 403, 404, 410.
- AC2: Framing fixtures: Content-Length exact; chunked with extensions and trailers; until-close; a body
  shorter than Content-Length → truncated error; > 100 headers or > 64 KiB head → error with no large
  allocation.
- AC3: Filename table: `filename*=UTF-8''%E2%82%AC.txt` → `€.txt`; invalid `filename*` falls back to
  `filename`; `../../etc/passwd` → `.._.._etc_passwd` (each `/` replaced by `_`); `CON.txt` → `_CON.txt`;
  a 300-byte name is truncated to ≤ 255 bytes keeping the extension.
- AC4: Error messages, run logs and API responses contain no `Authorization`, `Cookie` or
  `Proxy-Authorization` value.

**Source.** `E:protocols-and-media.md:24-38`; `E:engine-segmentation.md:49-58`;
`engine-spec §1.5`, `engine-spec §2.3` – `§2.5`; `S:RFC 9110 §5.3, §5.6.2, §7.6, §8.3, §8.6, §15`;
`S:RFC 9112 §4, §6.3, §7.1`; `S:RFC 6266`; `S:RFC 8187`.

#### FR-19 — Content coding · v1.0

**Description.** Every request sends `Accept-Encoding: identity` (exactly one such header) because the
engine does not decode content codings. If a server nevertheless answers with any other
`Content-Encoding` (gzip, deflate, br, zstd, other), the job becomes a single stream from byte 0 and the
body is stored verbatim as served; no `Range` request is made for it and the job records the coding.

**Acceptance criteria.**
- AC1: Encoded request bytes contain exactly one `Accept-Encoding: identity` and never gzip/deflate/br.
- AC2: A gzip-encoded response is stored byte-for-byte as received (not decoded) on one connection; no
  `Range` header appears in the trace.
- AC3: A rangeable identity response keeps full splitting behaviour.

**Source.** `E:protocols-and-media.md:32` (the reference advertises gzip/deflate and decodes; our identity
choice is `[choice]`, range-safe offsets); `engine-spec §2.3` (`encode_request`), `engine-spec §2.5`
invariant 5, `engine-spec §3.3.2` step 5; `S:RFC 9110 §8.4, §12.5.3`.

#### FR-20 — HTTPS and TLS · v1.0

**Description.** HTTPS uses TLS 1.2 or 1.3 (whichever the Blood TLS stack and the server agree on), sends
SNI = host, verifies the certificate chain against the Windows trust store and verifies the hostname;
ALPN offers `http/1.1` only. A TLS failure (bad/expired/wrong-host certificate, handshake failure) is a
failed attempt and is retried according to FR-12 like any other transient network failure; it is never
downgraded to plain HTTP for the same URL and never accepted with validation disabled. There is no
"ignore certificate errors" option in v1.0.

**Acceptance criteria.**
- AC1: Self-signed, expired and wrong-hostname servers: every attempt fails at the TLS handshake — the
  test TLS server records a handshake attempt and receives no HTTP request bytes, and zero bytes are
  saved; the job stays in `connecting`/`downloading` and is retried per FR-12 (it never completes and
  never falls back to plain HTTP); the server's attempt log follows the backoff sequence of FR-12 AC1.
  Pausing or cancelling ends the retries.
- AC2: TLS 1.2-only and TLS 1.3 servers both succeed; a plain `http://` URL works without TLS.
- AC3: The ClientHello offers only `http/1.1` in ALPN; no HTTP/2 preface is sent.
- AC4: A TLS failure is classified as a transient network failure: it never sets the job to `error` on its
  own, the attempt counter increases, and no part file receives bytes on a failed handshake.

**Source.** `E:protocols-and-media.md:51`; `engine-spec §2.3` (`open`), `engine-spec §2.5` invariant 6,
`engine-spec §8.2` (TLS row); `S:RFC 8446`; `S:RFC 9110 §4.2.1`; `S:RFC 5280` (path validation);
`S:RFC 7301` (ALPN).

#### FR-21 — Proxy support · v1.1

**Description.** Modes selectable in settings: **Direct** (no proxy), **System** (the Windows per-user
proxy configuration, including a PAC script evaluated by the OS), **PAC URL**, **Manual** (HTTP proxy
host, port, optional credentials, bypass list of hosts/wildcards). HTTP requests sent through a proxy use
the absolute-form request target; HTTPS uses `CONNECT host:port` with `Proxy-Authorization` when
credentials are configured. A proxy failure is a failed attempt (retried per FR-12) and never silently
falls back to a direct connection. Proxy credentials use Basic in v1.1 and are stored with the other
credentials (FR-55). In v1.0 the Settings screen shows these controls disabled with the pending note
(FR-49); mode selection, persistence and engine enforcement all start in v1.1 (`engine-spec §0.6`).

**Acceptance criteria.**
- AC1 (v1.1): A mock HTTP proxy sees `GET http://host/path` for http URLs and `CONNECT host:443` for https
  URLs; a bypass-listed host goes direct.
- AC2 (v1.1): Wrong proxy credentials fail the job with `auth`; an unreachable proxy fails with `network`
  after FR-12 retries and no direct request is attempted.
- AC3 (v1.1): The selected mode and its fields persist across a UI/engine restart (settings round-trip,
  `FR-49`). (v1.0: the proxy fields are disabled pending controls and nothing is saved — FR-49 AC5.)

**Source.** `E:protocols-and-media.md:45-48`; `E:ui-behavior.md:73`; `engine-spec §0.6` (deferred);
`S:RFC 9110 §9.3.6, §11.7`; `S:RFC 9112 §3.2.2`.

#### FR-22 — FTP · v1.1

**Description.** `ftp://[user[:password]@]host[:port]/path` URLs (RFC 3986). One control connection
(port 21 by default): read the 220 greeting → `USER` / `PASS` (anonymous when no user is given) → `TYPE I`
→ `CWD` to the URL's directory → `PASV` for the data channel (or `EPSV` when offered; fall back to active
`PORT` if passive fails) → `SIZE` and `MDTM` (RFC 3659) for total size and modification time when the
server supports them (otherwise unknown size) → `REST <offset>` + `RETR` for download and resume → read
the data to EOF and the 226 reply → `QUIT`. Single connection only (no multi-connection FTP in v1.1).
Resume uses the same probe/validator rules as FR-10 (MDTM as the modification validator). 530 → `error`
(`auth`); 550 → `error` (`protocol`); timeouts and retries as FR-12.

**Acceptance criteria.**
- AC1 (v1.1): Local fixture FTP server: full download matches the source; a paused download resumes via
  `REST` at the committed offset and matches the source.
- AC2 (v1.1): A server without `SIZE` downloads as an unknown-size single stream and completes at EOF; a
  server refusing `PASV` falls back to `PORT` and completes.
- AC3 (v1.1): Wrong password (530) → `error` (`auth`); a missing file (550) → `error` (`protocol`).
- AC4 (v1.1): A `SIZE` smaller than the bytes received fails the job with `error` (`protocol`).

**Source.** `E:protocols-and-media.md:49`; `engine-spec §2.6` (extension seam); `S:RFC 959 §4.1.3, §4.2,
§5.2`; `S:RFC 3659 §5, §7`; `S:RFC 2428` (EPSV); `S:RFC 3986 §3.2`.

#### FR-23 — HLS · v1.1

**Description.** HLS is detected from the response `Content-Type` (`application/vnd.apple.mpegurl`,
`application/x-mpegURL`, `audio/mpegurl`) or a URL path ending in `.m3u8` (query ignored). The engine parses
an RFC 8216 master playlist (choosing the highest-`BANDWIDTH` variant) and the
media playlist (`EXT-X-MEDIA-SEQUENCE`, `EXTINF`, `EXT-X-BYTERANGE`, `EXT-X-MAP`, `EXT-X-KEY`,
`EXT-X-ENDLIST`, `EXT-X-DISCONTINUITY`, `EXT-X-PLAYLIST-TYPE`). VOD only: a playlist without `EXT-X-ENDLIST`
(live/event) fails with `error` (`unsupported`) and a clear message. Any `EXT-X-KEY` with a method other
than `NONE` fails with `error` (`unsupported`, "protected stream"); v1.1 does not decrypt. Segments (with
the `EXT-X-MAP` initialization segment first, when present) form a segment plan downloaded by the normal
transfer engine (same effective cap, retries, speed cap) and concatenated in playback order by assembly
into `<name>.ts`, or `<name>.mp4` when an initialization map is present. Relative segment URIs resolve
against the playlist URL (RFC 3986 §5). The variant is always the highest-`BANDWIDTH` one in v1.1 (no
per-job variant input exists in the API; user variant selection is deferred). Progress on the `Job` wire
object is byte-based: `bytesDone` = committed segment bytes, `bytesTotal` = sum of known segment lengths
or `null`; the segment plan is visible through `job.details.segments`.

**Acceptance criteria.**
- AC1 (v1.1): Fixture VOD playlist `vod20.m3u8` with 20 segments (`seg-0.ts` … `seg-19.ts`): the output
  equals the concatenation of the 20 segments in sequence order (SHA-256), and `bytesTotal` equals the sum
  of the 20 segment lengths.
- AC2 (v1.1): `EXT-X-BYTERANGE` segments use the given offset/length on the referenced resource;
  `EXT-X-MAP` is downloaded once and prepended; a playlist with `EXT-X-DISCONTINUITY` still concatenates
  in order.
- AC3 (v1.1): A live playlist (no ENDLIST) and a playlist with `EXT-X-KEY:METHOD=AES-128` each fail
  immediately with `error` (`unsupported`) and a message naming the reason; no partial output is left.
- AC4 (v1.1): A 404 segment fails the job at once with `error` (`http`) and no retry (404 is permanent,
  FR-12); segments already completed stay committed in their part files, so a later `job.resume`
  continues from them without re-downloading.
- AC5 (v1.1): A master playlist with 3 variants (`BANDWIDTH` 500000 / 2000000 / 800000) picks the 2000000
  variant and downloads its media playlist. (Per-job variant selection is not in v1.1.)

**Source.** `E:protocols-and-media.md:57-58`, `:63`, `:76` (inference: encrypted playlists refused);
`engine-spec §2.6`; `S:RFC 8216`; `S:RFC 3986 §5`; `S:RFC 9110 §8.3.1`.

#### FR-24 — DASH · v1.1

**Description.** DASH is detected from `Content-Type: application/dash+xml` or a URL path ending in `.mpd`.
The engine parses the MPD XML (ISO/IEC 23009-1 / DASH-IF IOP): a single `Period` (multi-Period fails with
`error` (`unsupported`)); it selects one `Representation`: the highest-`bandwidth` video one when video is
present, otherwise the highest-`bandwidth` audio one (a job has one output file). Supported addressing:
`SegmentTemplate` (`$Number$` with printf width, `$Time$`, `$RepresentationID$`, `$Bandwidth$`),
`SegmentList` (`SegmentURL@media`), `SegmentBase` (one resource) and `Initialization`
(template/segment). Any `ContentProtection` element fails with `error` (`unsupported`, "protected
stream"). The initialization segment(s) and media segments form a segment plan driven by the normal
transfer engine and are concatenated in timeline order into one output file `<name>.mp4` (video) or
`<name>.m4a` (audio-only); separate audio-track downloads and muxing are deferred. Relative `BaseURL`
values resolve against the MPD URL (RFC 3986 §5).

**Acceptance criteria.**
- AC1 (v1.1): Fixture MPDs: SegmentTemplate with `$Number$` (+width) and with `$Time$`; SegmentList;
  SegmentBase — each produces the expected segment URL list and a byte-identical concatenation
  (init + media).
- AC2 (v1.1): An MPD with only an audio `Representation` produces one `<name>.m4a` output; an MPD with both
  video and audio representations produces one `<name>.mp4` from the highest-bandwidth video
  representation (no second output).
- AC3 (v1.1): An MPD with `ContentProtection` and a multi-Period MPD each fail immediately with `error`
  (`unsupported`); no partial output is left.
- AC4 (v1.1): Relative `BaseURL`/media URLs resolve against the MPD URL.

**Source.** `E:protocols-and-media.md:59-61`, `:76`; `engine-spec §2.6`; `S:ISO/IEC 23009-1 (MPD,
SegmentTemplate, SegmentList, SegmentBase)`; `S:DASH-IF IOP`; `S:ISO/IEC 14496-12` (fragmented MP4);
`S:RFC 3986 §5`.

#### FR-25 — Media detection and classification · v1.0 (reporting) / v1.1 (engine classification)

**Description.** *v1.0:* the extension detects page media (element sources and manifest/media responses;
`FR-43`) and reports candidates to the engine with `media.found` (`url`, `pageUrl`, `kind` =
video/audio/hls/dash, optional title/mime/size); the engine keeps them in an in-memory, bounded,
deduplicated media table (`(url, pageUrl)` → same `mediaId`; dropped oldest when full; cleared on restart).
The v1.0 API has no media list method — the extension popup keeps its own list; a read method is v1.1.
*v1.1:* the engine classifies every added URL/response on its own: HLS manifest,
DASH manifest, direct media file (video/audio extension or `video/*`/`audio/*` Content-Type → flagged
media), other; a manifest URL creates an HLS/DASH job (FR-23/FR-24). Content-byte sniffing and
site-specific extractors are not in v1.1.

**Acceptance criteria.**
- AC1 (v1.0): `media.found` with the same `(url, pageUrl)` twice in one engine run returns the same
  `mediaId`; after `MEDIA_TABLE_MAX` distinct entries (`engine-spec §0.5`) the oldest is dropped, so
  re-reporting the dropped entry returns a new id. Ids are `m<decimal>` from a session counter that
  restarts at 1 on every engine start: after a restart the table is empty and the first `media.found`
  returns `m1` again — an id is valid only for the current engine run and must not be persisted or
  compared across restarts (`nmh-protocol §6.6`).
- AC2 (v1.0): A media entry with `kind: "hls"` and a `.m3u8` URL is accepted; an unknown `kind` answers
  `E_INVALID_PARAM`.
- AC3 (v1.1): Classification vectors (15 rows, expected kind): (1) URL `/a.m3u8`, no Content-Type → hls;
  (2) URL `/play`, `Content-Type: application/vnd.apple.mpegurl` → hls; (3) URL `/a.m3u8?token=x`, no
  Content-Type → hls; (4) URL `/a.mpd`, no Content-Type → dash; (5) URL `/manifest`,
  `Content-Type: application/dash+xml` → dash; (6) `Content-Type: video/mp4` → media; (7) `Content-Type:
  audio/mpeg` → media; (8) URL `/a.mp4`, `Content-Type: application/octet-stream` → media; (9) URL
  `/a.ts`, `Content-Type: video/mp2t` → media; (10) URL `/a.webm`, `Content-Type:
  application/octet-stream` → media; (11) URL `/a.m3u8`, `Content-Type: text/html` → other (server
  Content-Type is not a playlist); (12) URL `/a.zip`, `Content-Type: application/zip` → other;
  (13) URL `/a.pdf`, `Content-Type: application/pdf` → other; (14) URL `/img.png`, `Content-Type:
  image/png` → other; (15) URL `/page?file=a.m3u8`, `Content-Type: text/html` → other (query value is not
  a path suffix).
- AC4 (v1.1): Adding an HLS or DASH manifest URL creates a stream job whose progress is segment-based.

**Source.** `E:protocols-and-media.md:54-56`, `:64-67`; `nmh-protocol §6.6`; `engine-spec §4.2`
(`MediaTable`), `engine-spec §6.5.2`; `S:RFC 6838`; `S:RFC 8216`; `S:DASH-IF IOP`; `S:RFC 9110 §8.3.1`.

### 2.4 Queue, scheduler, traffic quota, categories, naming

#### FR-26 — Queues and the download pump · v1.0

**Description.** There is one built-in queue **Main** (id 1, cannot be deleted or removed from) and any
number of user queues (id ≥ 2, unique name 1–64 chars, case-insensitive). A queue holds an ordered list of
job ids, a concurrency 1–10 (default 1) and a schedule (FR-27). Rules: queue order is list order;
`start: true` on add inserts the job at the head of its queue and marks the queue active; `start: false`
appends it and leaves the queue's active flag unchanged. A queue pump runs for active queues in id order:
it starts `queued` jobs in list order while `running` (connecting + downloading + assembling) items are
below the queue's concurrency; it also restarts an `error` job whose 30 s retry time has come when the
queue's retry cap allows (`retryCap` null = unlimited, else at most N attempts). When a job ends in
`error`, its attempt counter increases, it moves to the end of its queue and the next item starts; it is
retried 30 s later while the queue is active (subject to the retry cap). A `complete` or `cancelled` job
leaves the queue's item list; an `error` job stays listed until removed. **Stop queue** pauses the queue's
active jobs (they become `paused`), **Start queue** resumes those queue-paused jobs; a job paused by the
user stays paused. Removing a queue is refused for Main; its non-terminal and error jobs move to Main.
"Remove from queue" moves a queued/paused job back to Main. Deleting a job record is only allowed for
complete/error/cancelled jobs. Queue completion actions (open file, exit, shut down, hang up —
`E:queue-and-state.md:74-75`) are shell-side and v1.1. Explicit item reordering (drag / Alt+↑/↓) has no
API in v1.0: only appending is supported — `start:true` puts a new job at the head, `start:false` and
`queue.add_job` append to the end of the target queue, `queue.remove_job` appends to Main. A reorder API
and the UI drag control are v1.1 (`§5 #15`).

**Acceptance criteria.**
- AC1: Five queued jobs in a running queue with concurrency 2 → exactly 2 jobs are running (`connecting`,
  `downloading` or `assembling`; a job in `assembling` still holds a slot) at any time; completing one
  starts the next within 1 s; `running` never exceeds concurrency.
- AC2: A failing job moves to the end of the queue, the next job starts, the failed job is retried exactly
  30 s later; with `retryCap = 2` it is retried once (after its first failure `attempts = 1 < 2`) and
  stays `error` after its second failure (`attempts = 2`).
- AC3: Stop queue: `connecting`/`downloading` jobs of that queue become `paused` within 1 s; a job in
  `assembling` finishes (it cannot be paused); Start queue resumes the queue-paused jobs; a job the user
  paused individually stays paused.
- AC4: Removing a user queue moves its queued/error jobs to Main in order; removing Main answers
  `E_INVALID_PARAM`; deleting a queue never deletes its jobs or files.
- AC5: `start:false` appends at the end without activating the queue; `start:true` activates the queue and
  puts the job at the front; moving a job to another queue appends it at that queue's end; queue order
  and membership persist across a restart. (Manual reorder is not an API operation in v1.0.)

**Source.** `E:queue-and-state.md:40-75`; `E:ui-behavior.md:62-66`; `engine-spec §0.5`,
`engine-spec §4.3`, `engine-spec §4.8`; `engine-spec §6.5.3`; `nmh-protocol §6.1` (`queue`, `start`);
`[choice]`: completed jobs always leave a queue in v1.0.

#### FR-27 — Scheduler · v1.0

**Description.** Each queue has a schedule: `enabledStart`, `enabledStop`, `startMinute` (0–1439, local
time), `stopMinute` (0–1439), `days` (bit 0 = Monday … bit 6 = Sunday), optional `oneTime` date, optional
`repeatMinutes` (0 = off, else 5–1440), and `retryCap` (null = unlimited, else 0–1000). Defaults for a new
queue: both triggers off, start 23:00, stop 07:30, all days, no one-time date, no repeat, no cap. The
engine evaluates the schedule once per 30 s tick and once at boot: Stop first (when enabled and the
minute equals `stopMinute`, the queue has items and it has not fired in this minute); then Start (enabled,
day/date matches, minute equals `startMinute`, not fired in this minute); then the repeat rule (enabled,
periodic, `repeatMinutes > 0`, minutes after start in steps of N and before stop). A one-time schedule
disables its start trigger after firing once. Scheduled queues require the engine to be running (no OS
task is registered). When the stop minute is not after the start minute the window crosses midnight
(handled per `engine-spec §4.3.1`).

**Acceptance criteria.**
- AC1: With a fake clock: weekday mask (fires only on selected days), one-time date (fires only on that
  date, then `enabledStart` becomes false), repeat 30 min between start and stop.
- AC2: Firing twice in the same minute is impossible (duplicate guard, including a restart inside the
  minute); stop is evaluated before start on the same tick.
- AC3: A start trigger activates the queue (its queued jobs start); a stop trigger pauses its active jobs.
- AC4: Defaults of a new queue equal the table above; invalid values
  (`startMinute` 1440, `days` bit 7, `repeatMinutes` 3, bad date) answer `E_INVALID_PARAM` with
  `data.field = "schedule.<field>"`.
- AC5: A queue with no schedule never starts on its own.

**Source.** `E:queue-and-state.md:80-92`; `E:ui-behavior.md:63-65`; `engine-spec §0.5`,
`engine-spec §4.3.1`, `engine-spec §4.3` (`queue_set_schedule`); `ui-spec §2.5`; `[choice]`: repeat rule
and overnight handling.

#### FR-28 — Traffic quota · v1.0

**Description.** A global quota: enabled flag, `megabytes` (0 = no limit), `window_hours` (1–24, default
24); 1 MB is 1,000,000 bytes. The engine keeps a rolling per-minute traffic meter for the window
(`window_hours × 60` + 1 one-minute buckets), fed by the committed progress deltas of every job, persisted
in `state.json` across restarts. While `used ≥ megabytes × 1,000,000`: running jobs stop with reason
quota and return to `queued` (if their queue is active) or `paused`; the pump starts nothing new; when the
window rolls past the limit the queued jobs resume automatically. Changing `window_hours` resets the
meter. `quota.status` returns enabled, used bytes, limit bytes and exceeded. A visual warning before the
limit is a UI concern.

**Acceptance criteria.**
- AC1: Fake clock: quota 50 MB per 6 h, a 100 MB download stops after 50 MB ± one 64 KiB read; with the
  job's queue active the state is `queued`, with the queue inactive it is `paused`; no active connection;
  it resumes automatically after the window rolls.
- AC2: While exceeded, newly added jobs and queued jobs do not start; after the window rolls they start.
- AC3: The meter persists across a restart: stopping and restarting mid-window does not reset usage;
  quota disabled (default) never blocks.
- AC4: `quota.status` used bytes equals the sum of committed progress over the window.

**Source.** `E:queue-and-state.md:93-97`; `E:ui-behavior.md:67`; `engine-spec §0.5` (`QUOTA_*`),
`engine-spec §4.3.2`, `engine-spec §4.5`; `ui-spec §2.1`, `ui-spec §2.5`.

#### FR-29 — Categories · v1.0

**Description.** On the first boot the engine seeds five built-in categories — Archives, Documents,
Audio, Programs, Video — plus the catch-all **Other** (built-in, never removable), each with a default
extension list (ours, see `engine-spec §4.4`), folder `<default downloads folder>\BloodIDM\<name>` and
`builtin = true`. A category has: name (1–64 chars, unique case-insensitive), absolute folder, extension
list (lowercase, without leading dot, `a–z0–9`, 1–16 chars), optional site allow list (exact host or
`*.suffix` patterns). Assignment: the hint's (or URL's) extension is matched case-insensitively against
categories in list order; the first category (excluding Other) whose extension list contains it and whose
site list is empty or matches the URL host wins; otherwise **Other**. Built-in categories cannot be
removed; user categories (≤ 64 total) can be added, updated and removed (files are never deleted). Later
category edits do not retarget existing jobs (the folder is captured when the job is added). There is no
free save-folder field and no "remember last path" switch in v1.0 (`ui-spec §2.4`): the category folder
is the destination, shown read-only after add.

**Acceptance criteria.**
- AC1: Fresh profile seeds Archives, Documents, Audio, Programs, Video and Other with the default folders.
- AC2: `.mp4` → Video; `.pdf` → Documents; unknown `.xyz` → Other; a category with a site list applies only
  when the host matches; first match in list order wins.
- AC3: Category add/update/remove round-trips through the API and survives a restart; removing a built-in
  category answers `E_INVALID_PARAM`; removing a user category keeps existing jobs' folders and files.
- AC4: A job's category and folder never change after the job is added, even if its category is edited.

**Source.** `E:queue-and-state.md:19-37`; `E:ui-behavior.md:24`; `engine-spec §0.5`, `engine-spec §4.3`,
`engine-spec §4.4`; `ui-spec §2.4`.

#### FR-30 — Target naming, conflicts and duplicate addresses · v1.0 (duplicate URL, atomic replace) / v1.1 (file conflict policy)

**Description.** The destination path is the job's folder (captured at add time) plus the sanitized file
name (FR-18).
- **Duplicate address (v1.0).** Adding a URL that canonically equals (`scheme/host/port/path/query`,
  fragment ignored) an existing job whose state is not complete/error/cancelled is refused with
  `E_DUPLICATE` carrying `jobId` of the existing job (`nmh-protocol §6.4`, `engine-spec §4.3`). The UI
  duplicate dialog shows three choices plus a "Remember this choice" checkbox: **Resume existing item**
  (functional in v1.0 — selects the existing job and calls `job.resume` if it is `paused` or `error`;
  nothing is added), **Save as numbered copy** and **Overwrite existing file** (both shown disabled with
  the pending note `Not enforced yet (engine conflict policy pending)` in v1.0, because no API path
  creates a second job for an active duplicate URL). Cancel adds nothing.
- **File at the destination path (v1.0).** The engine never touches an existing file until the final
  atomic rename of a fully downloaded job (`engine-spec §5.3.5`): a failed, paused or cancelled download
  leaves the old file intact; a successful one replaces it (v1.0 behaviour is overwrite-on-success for a
  *new* job that is allowed — e.g. a different URL resolving to the same file name, or a re-download after
  the earlier job completed).
- **File conflict policy (v1.1).** Numbered copy (`name (1).ext`, `name (2).ext`, …), an "Ask" default
  and a per-add conflict choice need an engine input and numbered-name resolution that v1.0 does not
  have — including a way for **Overwrite existing file** to add a job for an active duplicate URL. They
  are v1.1 and require the engine-spec addition recorded in §5 #6.
No path supplied can leave the target folder: the file name is a single sanitized segment (no `/` or
`\`, no `..`) and the engine refuses a destination outside the folder.

**Acceptance criteria.**
- AC1 (v1.0): Existing `a.zip` at the destination: a successful download of the same name replaces it
  atomically (complete new content in place, never a partial file); a failed or cancelled download leaves
  the old `a.zip` byte-identical.
- AC2 (v1.0): Adding the same canonical URL (differing only in case/default port/fragment) while the first
  job is active returns `E_DUPLICATE` with the existing `jobId`; after the first is complete or cancelled
  the add succeeds. In the UI duplicate dialog, Resume existing item selects the existing job (resuming it
  when `paused`/`error`) and adds nothing; Save as numbered copy and Overwrite existing file are disabled
  with the pending note; no API call creates a second job for an active duplicate URL.
- AC3 (v1.0): File names with `..`, `/`, `\` or reserved device names are sanitized as in FR-18 and never
  escape the folder; a file name containing a path separator is sanitized before any write.
- AC4 (v1.1): Numbered-copy mode writes `a (1).zip`, then `a (2).zip`; an explicit Overwrite conflict
  choice in `download.add` allows a second job for an active duplicate URL; the "Ask" default opens the
  choose dialog; the remembered choice applies to later duplicates.
- AC5 (v1.1): A destination chosen through the conflict-policy input is always a single sanitized file
  name inside the job's folder.

**Source.** `E:ui-behavior.md:36`; `engine-spec §1.5`, `engine-spec §1.8` invariant 7,
`engine-spec §4.3` (`add_job` duplicate), `engine-spec §5.3.5`; `nmh-protocol §6.4`, `§6.1`
(`Filename`); `ui-spec §2.2`, `ui-spec §2.6`; `[choice]`: v1.0 overwrite-on-success matches
`engine-spec §5.3.5`; numbered copy / Ask is v1.1 (see §5 #6).

### 2.5 State persistence, crash recovery, settings

#### FR-31 — State store layout and atomicity · v1.0

**Description.** All persistent data lives per user under `%LOCALAPPDATA%\BloodIDM\`:
`api.json` (API descriptor, owner-only DACL, `FR-34`), `state.json` (engine index: settings, categories,
queues, queue schedules, fire log, quota meter, next ids, the ordered job list), `credentials.json`
(per-host secret headers, owner-only DACL, `FR-55`), and `tmp\<job-id>\job.bloodpart` + `part-<n>` per
job (temp root movable by setting). `job.bloodpart` is our JSON document (`version: 1`) holding only what
resume needs — job id, URL, destination folder, file name, method, total size, range support, ETag,
Last-Modified, queue id, state, non-secret headers and the ordered segment table `{id, start, end, done}`.
It holds no downloaded bytes and no secret header; `state.json` holds no secret header either. Every state
file write is atomic (temp file + flush + OS replace): a reader or crash sees the old or the new file,
never a torn one. `job.bloodpart` is written on every state/segment-set change and ≤ once per second while
bytes land. An unsupported `version` in `job.bloodpart` is recovered per `engine-spec §5.3.3` (parts
cleared, file removed best-effort, job restarts from zero); an unsupported or corrupt `state.json` is
quarantined per `engine-spec §5.3.6` (`state.json.corrupt-<unix>`). Only one engine process exists per
user session: a second engine start detects the live descriptor (pid alive and `ping` answers) and exits
without binding a port, writing `api.json` or touching `state.json`.

**Acceptance criteria.**
- AC1: After a normal restart every job's state, queue, category, schedule and settings are identical to
  before; ids are not re-used.
- AC2: A crash simulated during a `state.json`/`job.bloodpart` write leaves the old or the new valid file;
  no reader sees partial JSON.
- AC3: A `job.bloodpart` and `state.json` from a job with `Authorization`/`Cookie` headers contain no
  secret value; `credentials.json` is the only file holding them and it is readable by the current user
  only.
- AC4: Starting a second engine while one is live (pid alive and `ping` answers) exits with a non-zero
  exit code and writes the single line `Blood IDM is already running (pid <pid>)` to stderr; it binds no
  port, writes no `api.json` and does not modify `state.json`. Starting the engine after a crash (stale
  descriptor with a dead pid) proceeds normally.
- AC5: A `job.bloodpart` with `version` ≠ 1 (or otherwise structurally invalid) is recovered per
  `engine-spec §5.3.3`: its parts are cleared, the file is removed best-effort and the job restarts from
  zero (no half-loaded state, no crash).

**Source.** `E:queue-and-state.md:113-129`; `ADR 0002:20-45`; `engine-spec §5.1`, `engine-spec §5.3.1`,
`engine-spec §5.3.6`, `engine-spec §5.5`; `[choice]`: single-instance check (not yet in engine-spec —
see §5).

#### FR-32 — Crash recovery · v1.0

**Description.** On engine start the index is read (`state.json`); if it is missing or corrupt it is
quarantined as `state.json.corrupt-<unix>` and the engine continues with defaults, re-deriving job records
from the `job.bloodpart` files under the temp root. Jobs that were `connecting`, `downloading` or
`assembling` at exit are loaded as `paused` ("interrupted"); the user (or starting the queue) resumes
them. Per-job recovery: a valid `.bloodpart` is used only after its segment table is checked to be
strictly ascending, gap-free, overlap-free and to cover `[0, total)` (or one open-ended segment for an
unknown total); otherwise — missing/invalid JSON, wrong version, wrong job id, broken tiling, a missing
part file with recorded progress — the job's parts are cleared and the job restarts from zero. A part file
longer than the recorded `done` is truncated to the recorded value; a shorter one sets `done` to its
length. Orphan temp folders that belong to no known job are reported (not deleted automatically). After a
`state.json` quarantine the job ids are re-derived from the `job.bloodpart` directory names and
`nextJobId` is set to the highest known id + 1, so a new job never reuses an existing id. A graceful exit
(or shutdown) pauses running jobs and saves state first.

**Acceptance criteria.**
- AC1: Kill the engine process at 25 %, 50 % and 75 % of a 1 GiB download. After restart the job is listed
  `paused` with progress ≥ the last saved state; resuming completes with a matching SHA-256 and each
  segment re-fetches ≤ 64 KiB (one read chunk) beyond committed bytes; no user re-entry of the URL.
- AC2: Truncating one `part-<n>` → on resume only that segment restarts (or the job restarts from zero if
  the table no longer tiles); extending a part beyond its recorded size → it is truncated back.
- AC3: Corrupting one `job.bloodpart` → only that job restarts from zero; the other jobs are unaffected.
  Corrupting `state.json` → it is quarantined; jobs whose `job.bloodpart` exists are re-listed with their
  original ids (from the directory), `nextJobId` = highest known id + 1, and adding a job never reuses an
  existing id.
- AC4: The startup sweep writes one `orphan <path>` line to the engine log for every temp folder that
  belongs to no known job; the folder is not deleted; deleting it is a manual user action (no API/UI
  method in v1.0).
- AC5: An interrupted assembly (crash between the final rename and the state save) is recovered per
  `engine-spec §8.3 #5`: the job does not corrupt or overwrite an unrelated file.

**Source.** `E:engine-segmentation.md:103-111`; `E:queue-and-state.md:125-129`; `ADR 0002:29-38`;
`engine-spec §4.3` (`boot`), `engine-spec §5.3.3`, `engine-spec §8.3 #5`; `[choice]`: interrupted jobs
load as paused (engine-spec `boot`).

#### FR-33 — Settings store and defaults · v1.0

**Description.** Engine settings are one validated catalogue (`engine-spec §4.5`):
`general.max_connections` (1–16, default 8), `general.speed_cap_bps` (1–10^12 or null, default null),
`general.temp_dir` (absolute path, default `<data_dir>\tmp`), `network.per_site_caps` (array ≤ 256 of
`{site, maxConnections}`), `limits.quota_enabled` (false), `limits.quota_megabytes` (0),
`limits.quota_window_hours` (24), `capture.file_types` (default list), `capture.excluded_sites` (empty).
`settings.get` with no keys returns only the extension-visible keys (`capture.*`); with keys it returns
exactly the requested known keys; an unknown key is an error. `settings.set` is atomic (one invalid entry
applies nothing) and validates each value's type/domain. Settings persist in `state.json`; a missing key
inside a valid index uses its default; a corrupt or schema-violating `state.json` is quarantined as a
whole per `engine-spec §5.3.6` (written to `<data_dir>\engine.log` as `quarantined <path> -> <new path>`,
FR-32) and fresh defaults are seeded — there is no separate per-section recovery. UI/shell-only
preferences (appearance, reduce motion, glass intensity, duplicate-address default, start-after-add,
keep-speed-cap, proxy fields, clipboard switch, capture toggle, completion actions) are stored by the
shell in `<data_dir>\ui-prefs.json` (shell-owned, version 1 JSON object, atomic write, owner-only DACL;
`ui-spec §2.6`) and are not engine settings keys in v1.0.

**Acceptance criteria.**
- AC1: Every catalogue key's default and bounds are covered by a table test; out-of-range or wrong-typed
  values in `settings.set` answer `E_INVALID_PARAM` with `data.field = "values.<key>"` (for `settings.get`
  an unknown key reports the key itself), per `engine-spec §6.5.2`.
- AC2: `settings.set` with one valid and one invalid key applies neither; a valid batch applies all and
  survives a restart.
- AC3: `settings.get` without keys returns exactly `capture.file_types` and `capture.excluded_sites`.
- AC4: A `state.json` with a missing key loads the key's default; a `state.json` with a schema violation
  or corrupt JSON is quarantined per FR-32 (`quarantined <path> -> <new path>` in `engine.log`), defaults
  are seeded, and the engine keeps running — no partial or per-section recovery.

**Source.** `E:queue-and-state.md:76-79`, `:113-118`; `nmh-protocol §6.9`; `engine-spec §4.5`,
`engine-spec §5.3.6`, `engine-spec §6.5.2`; `ui-spec §2.6`.

### 2.6 Local JSON-RPC API

#### FR-34 — Local API transport and descriptor · v1.0

**Description.** The engine runs one loopback HTTP/1.1 listener, bound to `127.0.0.1` only on an
OS-chosen port (never `0.0.0.0`, never a LAN interface), with exactly two routes: `POST /rpc` (the
JSON-RPC 2.0 API) and `GET /ui/…` (the static desktop frontend, `FR-04`; no token, `GET` only, the path
stays inside `ui_root`, traversal/backslash/NUL/outside → 404, missing → 404, no directory listing). Any
other path → 404; any other method on either route → 405; malformed HTTP framing → 400. On `/rpc`: the
`Content-Type` media type must be `application/json` — anything else answers HTTP 200 with a `-32600`
body and nothing dispatched; the request line is ≤ 8192 bytes (`API_REQUEST_LINE_MAX`); the body is one
JSON-RPC 2.0 request object (no batch arrays, no notifications → `-32600`), at most 2 MiB (else HTTP 413
with a `-32600` body); a parse error answers `-32700`; an unknown method answers `-32601`; `params` must
be an object (`-32602`); every application error is JSON-RPC `-32000` with `error.data.code` =
`E_INVALID_PARAM` / `E_TOO_LARGE` / `E_NOT_FOUND` / `E_DUPLICATE` / `E_STATE` / `E_INTERNAL`
(`engine-spec §6.4`). Every JSON-RPC response is HTTP 200 except 401/403/404/405/413; every method
answers within 30 s and `download.add` / `download.batch` return as soon as the job record is persisted
and queued. After the listener is ready the engine writes the API descriptor
`%LOCALAPPDATA%\BloodIDM\api.json` atomically with an owner-only DACL:
`{"version":1,"port":<1–65535>,"token":"<64 lowercase hex>","pid":<int>}`, with a fresh token on every
start; the descriptor is deleted on clean shutdown and a stale descriptor is replaced at the next start.

**Acceptance criteria.**
- AC1: Conformance tests: valid JSON-RPC success and each error row (`-32700`, `-32600`, `-32601`,
  `-32602`, `-32000` with every `data.code`); `/other` → 404; `GET /rpc` → 405; `POST /rpc` with
  `Content-Type: text/plain` → HTTP 200 with a `-32600` body and no dispatch; a 2 MiB + 1 body → 413
  with a `-32600` body; a batch array or a request without `id` → `-32600`; a request line > 8192 bytes
  → rejected.
- AC2: The listener accepts connections only on `127.0.0.1` (a connection attempt to the machine's LAN
  address fails); no outbound connection is made by the API.
- AC3: While the listener lives, `api.json` exists with exactly the four fields, a 64-lowercase-hex token,
  the live port and pid; after a clean exit the file is gone; a crash leaves a stale file that the next
  start replaces.
- AC4: `download.add` returns `{jobId}` within 30 s (typically immediately) and transfer runs in the
  background; every method answers within 30 s.
- AC5: On the same listener: `GET /ui/index.html` → 200 without any token and with the CSP header;
  `GET /ui/../api.json` or `/ui/%2e%2e/api.json` → 404; `POST /ui/index.html` → 405; `GET /ui/nope` → 404.
  No CORS header is ever sent on either route.

**Source.** `AGENT.md:107`, `AGENT.md:110-111`; `ADR 0002:49-59`; `nmh-protocol §10.1`, `§10.2`, `§10.4`;
`engine-spec §0.5`, `engine-spec §6.1`, `engine-spec §6.4`, `engine-spec §6.7`; `S:JSON-RPC 2.0`;
`S:RFC 8259`; `S:RFC 9110 §7, §15.5.9, §15.5.10, §15.5.13`.

#### FR-35 — Local API token authentication and origin guard · v1.0

**Description.** Every request must carry `Authorization: Bearer <token>` where `<token>` is the current
descriptor token (32 random bytes from the OS source, 64 lowercase hex characters, held only in memory and
in the owner-only descriptor; minted anew at every engine start). The comparison is constant-time over
all 64 positions; a missing, malformed or wrong token is answered with HTTP 401 before any method
dispatches (`{"jsonrpc":"2.0","id":null,"error":{"code":-32001,"message":"unauthorized"}}`) and changes
no state. A request whose `Host` header is not exactly `127.0.0.1:<port>` is answered with HTTP 403 on
either route; on `/rpc` a present `Origin` header that is not `http://127.0.0.1:<port>` or
`http://localhost:<port>` is also answered with HTTP 403 (`-32001`, "forbidden") — the DNS-rebinding
guard (`/ui/…` is a same-origin `GET` and needs no `Origin`). The server sends no
`Access-Control-Allow-*` headers. The token is never logged, never returned in any response, and never
reaches the browser extension.

**Acceptance criteria.**
- AC1: No token → 401; wrong token → 401; a token from a previous engine run → 401; no state change and no
  method side effect occurs on any rejected request.
- AC2: `Host: evil.example` or a non-loopback `Origin` (including `null`, or a different loopback port
  such as a separate `<ui-port>`) → 403 on `/rpc`; `Host: 127.0.0.1:<port>` with no `Origin` (NMH) or
  with `http://127.0.0.1:<port>` (the `/ui/` page, FR-04) or `http://localhost:<port>` → accepted. On
  `/ui/…` the `Host` guard applies and no `Origin` is required (same-origin `GET`).
- AC3: No response contains an `Access-Control-Allow-Origin` or other CORS header; a `fetch` from a
  web page origin cannot read a response (blocked by the guard).
- AC4: The token appears in no log line, no API response body and no error message; the descriptor DACL
  grants access to the current user only; the token differs between two consecutive engine starts.
- AC5: A 63-char, 65-char, uppercase or non-hex `Authorization: Bearer` value → 401. Constant-time
  comparison is a property of `token_matches`, verified by its unit tests (`engine-spec §6.8`), not by a
  black-box timing test.

**Source.** `ADR 0002:49-59`; `nmh-protocol §10.1`, `§10.3`, `§14`; `engine-spec §6.1`, `engine-spec §6.3`
(`token_matches`), `engine-spec §6.7`; `AGENT.md:110-111`; `S:RFC 9110 §11.6.1, §10.1.1`; `S:RFC 6454`.

#### FR-36 — Local API method set · v1.0

**Description.** On the same endpoint, with the same auth and error envelope, the API exposes the methods
of `engine-spec §6.5`:

| Group | Methods |
|---|---|
| System | `ping` |
| Downloads | `download.add`, `download.batch` (1–200 items, per-item results), `media.found`, `job.status`, `job.list` (filters: queue name, state), `job.details` (destination path, category, queue, caps, attempts, timestamps, segments, `rangesSupported`), `job.pause`, `job.resume`, `job.cancel`, `job.remove` (`deleteFile`), `job.set_limits` (speed cap, max connections) |
| Queues | `queue.list`, `queue.create`, `queue.remove`, `queue.start`, `queue.stop`, `queue.add_job`, `queue.remove_job`, `queue.set_concurrency`, `queue.set_schedule` |
| Categories | `category.list`, `category.add`, `category.update`, `category.remove` |
| Settings | `settings.get`, `settings.set` |
| Quota | `quota.status` |

The method names, parameter shapes and error codes used by the NMH are exactly those of
`nmh-protocol §10.4` / `engine-spec §6.5.2`; the UI-only methods are `engine-spec §6.5.3`. Validation
follows the NMH limits (URL ≤ 8192, file name ≤ 255, headers ≤ 64, cookies ≤ 500, batch ≤ 200, settings
keys ≤ 64). `job.pause`/`resume`/`cancel` accept exactly the source states of `nmh-protocol §6.8`; others
answer `E_STATE`. A `jobId` that is not a valid wire id answers `E_NOT_FOUND`.

**Acceptance criteria.**
- AC1: Every method has a contract test (happy path + each documented error row); unknown method answers
  `-32601`.
- AC2: `download.batch` returns per-item results in the same order/length; one bad item does not fail the
  others; 201 items → `E_TOO_LARGE` (`field: "items"`, `limit: 200`).
- AC3: `job.list` returns jobs in id order; unknown filter values return an empty list; `job.details`
  returns the segment list matching the engine's plan.
- AC4: `job.remove` on a complete job with `deleteFile: true` deletes the destination file and with
  `false` keeps it; on an active job it answers `E_STATE`; `job.set_limits` validates both fields.
- AC5: Every mutating call persists `state.json` before answering; the `Job` object returned has exactly
  the eight wire fields (`nmh-protocol §7`).

**Source.** `AGENT.md:107`; `engine-spec §6.5.1` – `§6.5.3`, `engine-spec §6.4`, `engine-spec §6.7`;
`nmh-protocol §6.1`, `§6.4`, `§6.5`, `§6.6`, `§6.8`, `§6.9`, `§10.4`; `ui-spec §2` (actions needed);
`E:ui-behavior.md:45` (behaviour list of item actions).

#### FR-37 — UI progress sampling · v1.0

**Description.** There is no server-push channel in v1.0. The UI reads state by polling the local API
(`job.list` for the table at up to 10 Hz and `job.details` for the open inspector at 1 Hz) and
interpolates between samples; the engine recomputes each job's live progress (`bytesDone`, `speedBps`,
`connections`) from transfer progress at least every 250 ms, so every poll sees a value no older than
250 ms. The NMH does not use this path: it polls `job.status` per `nmh-protocol §8`. A UI poll of 100
active jobs must be answered within 50 ms (p95) so the UI stays inside its frame budget (`FR-52`).

**Acceptance criteria.**
- AC1: With 100 active jobs, `job.list` returns all 100 `Job` objects; polling it at 10 Hz for 10 s has
  p95 service time ≤ 50 ms and no lost/duplicated ids.
- AC2: While bytes are landing, polling at 10 Hz returns at least 4 distinct `bytesDone` values per
  second (the engine's 250 ms progress cadence), never a decreasing value, and `bytesDone`/`speedBps`
  from `job.list` equal those from `job.details` for the same job.
- AC3: An idle UI poll does not mutate state; a paused/complete/error job's state changes are visible on
  the next poll (≤ 1 s).
- AC4: The UI network trace shows requests only to the loopback API endpoint (ties to FR-04 AC2).

**Source.** `ui-spec §7.3`, `ui-spec §8`; `engine-spec §0.5` (`PROGRESS_INTERVAL_NS`),
`engine-spec §6.5.3`; `nmh-protocol §8`; `AGENT.md:117-120`; `[choice]`: polling instead of a push
channel (ponytail: no second IPC surface).

### 2.7 Browser integration: native messaging host and extension

#### FR-38 — NMH installation, manifests and stdio framing · v1.0

**Description.** The native messaging host is the Blood binary `blood-nmh.exe` (`nmh/`), host name
`com.bloodidm.nmh`. The installer places the binary and two manifest files — `com.bloodidm.nmh.chrome.json`
(`allowed_origins`: the exact Chrome extension origin) and `com.bloodidm.nmh.firefox.json`
(`allowed_extensions`: the Firefox add-on id) — and writes the native-messaging registry keys for Chrome
(`HKCU\Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh`, or HKLM for an all-users install)
and Firefox (`HKCU\Software\Mozilla\NativeMessagingHosts\com.bloodidm.nmh`, or HKLM) in the 64-bit
registry view; uninstall removes files and keys. Transport is stdio: a 4-byte little-endian unsigned length
followed by one UTF-8 JSON envelope object, stdin/stdout in binary mode, diagnostics on stderr only, one
host process per `connectNative`, exit on stdin EOF or write failure. A frame whose declared length exceeds
1,048,576 bytes is not read (port closed, exit 0); a frame shorter than 2 bytes or unparseable closes the
port per `nmh-protocol §9.3`. Before reading stdin the host validates its caller from argv (Chrome
`chrome-extension://<id>`; Firefox manifest path + add-on id) and exits with code 2 on mismatch.

**Acceptance criteria.**
- AC1: Chrome and Firefox: after install, the extension's `connectNative("com.bloodidm.nmh")` round-trips
  `hello`; the manifest files and registry keys match `nmh-protocol §13`.
- AC2: A frame of 1,048,577 bytes declared length closes the host without reading the payload; a 0/1-byte
  frame is handled per `nmh-protocol §3.1`; stdout contains only valid frames.
- AC3: A foreign caller argument (wrong extension id / add-on id / no argument) makes the host exit 2 with
  empty stdout.
- AC4: Uninstall removes both manifests and both registry keys; no key is written for Edge/Opera.

**Source.** `E:browser-integration.md:30-38`, `:100-107`; `nmh-protocol §3`, `§11`, `§13`;
`S:Chromium "Native messaging"`; `S:MDN "Native messaging"`.

#### FR-39 — NMH protocol v1 · v1.0

**Description.** Every message is one JSON envelope (`v: 1`, `id`, `type` request/response/event, `method`,
`params`, `ok`, `result`, `error`, `event`, `data`) per `nmh-protocol §4`. Requests: `hello` (must be
first; repeats and pre-hello requests → `E_HANDSHAKE`), `ping`, `download.add`, `download.batch`,
`media.found`, `job.status`, `job.pause`, `job.resume`, `job.cancel`, `settings.get`, `settings.set`;
event: `job.changed` (host polls `job.status` every 1000 ms for the 50 most recent non-terminal jobs of
this port and emits on change, coalescing progress to 1/s, state changes immediately). Error codes:
`E_BAD_MESSAGE`, `E_VERSION`, `E_HANDSHAKE`, `E_UNKNOWN_METHOD`, `E_INVALID_PARAM`, `E_TOO_LARGE`,
`E_NOT_FOUND`, `E_DUPLICATE`, `E_STATE`, `E_BUSY` (more than 16 in-flight requests), `E_ENGINE_UNAVAILABLE`,
`E_INTERNAL`. Limits: message ≤ 1 MiB both directions, JSON depth ≤ 8, URL ≤ 8192 chars, file name
1–255 chars, headers ≤ 64, cookies ≤ 500, batch 1–200, settings keys ≤ 64. Unknown fields and unknown
event names are ignored; version negotiation and additive-only evolution follow `nmh-protocol §12`.

**Acceptance criteria.**
- AC1: Protocol contract test per method (happy path + error rows) against a mock engine; the `id` is
  echoed verbatim; responses may arrive out of order and are correlated by `id`.
- AC2: Fuzzing 10,000 malformed/random frames: the host never crashes and never writes a non-frame to
  stdout; invalid JSON closes the port as specified, a bad-but-parseable request answers `E_BAD_MESSAGE`
  or the appropriate error and the port stays open.
- AC3: Limits: an oversized URL, header count/value, cookie count, batch item count or settings-key count
  produces `E_TOO_LARGE`/`E_INVALID_PARAM` with the right `data.field`; more than 16 in-flight requests
  produce `E_BUSY`.
- AC4: No host message (result, error, event) contains the engine token, a cookie value or an
  `Authorization` value.
- AC5: `hello` answers with the negotiated protocol and `engine.status` = ready/unavailable; any other
  request before `hello` answers `E_HANDSHAKE`.
- AC6: After a successful `hello`, a job created on this port emits `job.changed` when it changes: state
  changes immediately; progress-only changes are coalesced to at most one event per job per 1000 ms; only
  the 50 most recently created non-terminal jobs of this port are watched; no event arrives before the
  `hello` response; an event has no `id`; when the port closes the watches stop and the engine keeps the
  job running. No `job.changed` arrives for jobs created on another port.

**Source.** `nmh-protocol §3` – `§12`, `§14`; `E:browser-integration.md:54-56`, `:64-65`, `:80-98`
(semantic message list only); `S:JSON-RPC-like envelope is our own design` (`nmh-protocol §16`).

#### FR-40 — NMH ↔ engine bridge · v1.0

**Description.** The NMH is a translator only: it holds no job state and opens no connection except HTTP
to `127.0.0.1:<port>` taken from `api.json`; it ignores system/browser proxy settings, never follows
redirects and performs no DNS lookup. Before every new engine connection it re-reads and validates the
descriptor (no cached token) and sends `Authorization: Bearer <token>` on each call; it maps protocol
methods to engine methods exactly as `nmh-protocol §10.4` and relays engine errors with `data.code` and
message unchanged. Timeouts: connect 1 s, `ping` 1 s, hello-time ping 2 s, other calls 30 s; a
connection loss, 401 or timeout re-reads the descriptor and retries the call once, else answers
`E_ENGINE_UNAVAILABLE`. The NMH does not start the engine in v1.0: when the engine is not running the
`hello` response reports `engine.status: "unavailable"` and engine-dependent methods answer
`E_ENGINE_UNAVAILABLE`; once the user starts the engine, the next call succeeds without a browser
restart (new token picked up).

**Acceptance criteria.**
- AC1: With the engine stopped: `hello` succeeds with `engine.status = "unavailable"`, `ping` reports
  unavailable, `download.add` answers `E_ENGINE_UNAVAILABLE`. Start the engine → the next `download.add`
  succeeds on the same port without restarting the browser.
- AC2: Restart the engine (new token, new port): the next call on the same port re-reads `api.json` and
  succeeds; a call using the old token never succeeds.
- AC3: A capturing mock engine sees the exact `Authorization: Bearer <token>` header on every request and
  the method/param mapping of `nmh-protocol §10.4`; the NMH never calls an engine method outside that
  table.
- AC4: The NMH sends nothing to any host other than `127.0.0.1:<port>` even when a system proxy is
  configured (traffic capture / injected proxy test).

**Source.** `ADR 0001:24-31`, `ADR 0001:37-71`; `nmh-protocol §1`, `§10`, `§15`;
`E:browser-integration.md:100-116`, `:121-135` (thin relay; auto-start via COM is **not** adopted).

#### FR-41 — Browser download takeover (hand-off) · v1.0

**Description.** While the engine is reachable (`hello` reports `engine.status: "ready"`), the extension
observes the browser's downloads. When the browser creates a download for an `http`/`https` URL, the
extension pauses it, collects the hand-off record — URL, final URL, page referer, suggested file name,
cookies for the URL host (only), User-Agent, and allow-listed request headers — and sends `download.add`
(`nmh-protocol §6.1`). If the engine answers with a `jobId`, the extension cancels the browser download.
If the engine answers `E_DUPLICATE`, the extension cancels the browser download and surfaces the existing
job id. On any other error or a 3 s timeout the extension resumes the browser download. `blob:`/`data:`
and any non-http(s) download, or a URL the extension does not hand off (`FR-45`), is left to the browser.
When the engine is unavailable the extension interferes with no download (normal browser behaviour) and
shows "Blood IDM is not running" in its popup/status.

**Acceptance criteria.**
- AC1: In Chrome and in Firefox, clicking a file link creates an engine job with the same URL and the
  page's cookies, referer and User-Agent; the browser download is cancelled and the file arrives in the
  category folder.
- AC2: With the engine stopped, the browser download completes normally and no takeover is attempted.
  If the engine dies mid-hand-off, the browser download resumes (no lost download).
- AC3: A `blob:` or `data:` download and a loopback/private-host URL (`FR-45`) are never handed off and
  complete in the browser.
- AC4: A duplicate active URL: the browser download is cancelled and the existing job id is shown to the
  user; no second job is created.

**Source.** `E:browser-integration.md:65-74`, `:80-82`; `nmh-protocol §6.1`, `§6.4`;
`S:Chromium downloads API`; `S:MDN downloads API`; `S:RFC 6265 §5.4`; `S:RFC 9110 §10.1.3`.

#### FR-42 — Context menus and batch link download · v1.0

**Description.** The extension adds context-menu items active while the engine is reachable:
"Download with Blood IDM" on links, images, video/audio elements and on selected text containing URLs,
and "Download all links…" on a page. A single target sends one `download.add` (URL, `pageUrl` as referer,
frame URL, suggested name from the `download` attribute / alt text / link text where present, cookies for
the URL host, User-Agent). A selection sends every `http`/`https` URL found in the selected text
(deduplicated, in order). "Download all links…" enumerates `a[href]`, `img[src]`, `area[href]`,
`audio/video/source[src]` in the document and same-origin frames, deduplicates by absolute URL, shows a
confirm list in the extension UI (pre-checked; at most 200 entries — when the page has more, the list
shows the first 200 with the text `showing first 200 of N` and the rest are not sent) and sends one
`download.batch` of at most 200 items (more → `E_TOO_LARGE`). Results are reported per item.

**Acceptance criteria.**
- AC1: On a fixture page each context (link, image, video, selection, page) produces the expected
  request(s) with URL, referer = page URL, cookies for the URL host and the suggested name.
- AC2: 50 links → 50 results in order after duplicates are removed. A page with 300 links: the confirm
  list shows the first 200 and the text `showing first 200 of 300`; confirming sends one
  `download.batch` with 200 items and shows 200 per-item results (the remaining 100 are not sent).
- AC3: No `javascript:`, `mailto:` or non-http(s) link is ever sent; a page with 0 links shows an empty
  message and sends nothing.
- AC4: A batch with one invalid URL still creates the other jobs (per-item results).

**Source.** `E:browser-integration.md:78-85`; `nmh-protocol §6.4`, `§6.5`; `E:ui-behavior.md:31-35`
(batch behaviour); `S:RFC 3986 §3`.

#### FR-43 — Page media detection and toolbar popup · v1.0

**Description.** A content script observes `<video>`, `<audio>` and `<source>` elements (current
`src`/`currentSrc`, mutations and visibility) in all frames and reports candidates to the background
context; the background context also observes manifest/media responses (URL path ending `.m3u8`/`.mpd`,
or `video/*`, `audio/*` Content-Type). Candidates are deduplicated per tab, classified as `video`,
`audio`, `hls` or `dash`, and reported to the engine with `media.found` (URL, page URL, kind, optional
title/mime/size, plus the headers/cookies needed to fetch it). The toolbar action's badge shows the number
of candidates on the active tab; clicking opens the extension popup listing them (title, kind, host,
size when known) with a Download action (`download.add`) and Copy URL. There is no in-page overlay panel
in v1.0.

**Acceptance criteria.**
- AC1: A fixture page with a `<video>`, an `<audio>` and a fetched `.m3u8` shows badge 3 and lists 3
  entries; kinds are `video`, `audio`, `hls`; an `.mpd` is reported as `dash`.
- AC2: Clicking Download creates the job with the entry's URL, referer and cookies; Copy URL copies the
  exact URL.
- AC3: Navigating the tab resets its candidates; the same URL seen twice in a tab is listed once.
- AC4: Works in Chrome and Firefox; the extension package contains no page-world injected script (no
  `world: "MAIN"` content script, no `<script>` insertion) — detection works from DOM observation and
  response observation only (static check + fixture run).

**Source.** `E:browser-integration.md:85-95`, `:138`; `E:protocols-and-media.md:64-67`, `:91-96`;
`nmh-protocol §6.6`; `S:RFC 8216`; `S:DASH-IF IOP`; `S:RFC 9110 §8.3.1`.

#### FR-44 — Extension lifecycle, permissions and builds · v1.0

**Description.** One shared extension source builds (a) Chrome MV3 — service-worker background; request
observation through `webRequest` (non-blocking) and, where a blocking hook is unavailable, session-scoped
`declarativeNetRequest` redirect rules to the extension's own capture page for manifest/main-frame
navigations — and (b) Firefox MV3 — blocking `webRequest` where granted, with the same declarative
fallback otherwise. Connection: `runtime.connectNative("com.bloodidm.nmh")` is opened lazily when a
feature needs the engine (takeover, popup, context action), sends `hello` first, reconnects with backoff
after a port disconnect, and may send `ping` while a popup is open; the port is closed when no feature is
active. Permissions are limited to those used: `downloads`, `cookies`, `contextMenus`, `storage`,
`nativeMessaging`, `tabs`, `activeTab`/`scripting`, `webRequest` (+`webRequestBlocking` where available),
`declarativeNetRequest` (Chrome), and host permissions for all sites (required to intercept and enumerate).
The package contains no remote code, no `eval`, no CDN script, no inline script outside the CSP; only the
background context calls native messaging.

**Acceptance criteria.**
- AC1: `pnpm --dir ext test && pnpm --dir ext lint` pass; both built manifests load with zero warnings on
  the minimum and current browser versions (store-lint results are external and attached to the release
  checklist).
- AC2: After the service worker goes idle and a new download is created, the worker wakes and the takeover
  flow completes.
- AC3: The permission list contains no permission unused by a feature (reviewed, recorded in the store
  listing); the extension has no host permission beyond all-sites interception.
- AC4: The CSP allows no remote script (`script-src 'self'`), no `eval`; a static scan finds no token
  string and no engine URL.

**Source.** `E:browser-integration.md:40-48`, `:50-62`, `:75-77`, `:95-98`; `AGENT.md:112-116`;
`nmh-protocol §13.6`; `S:Chromium "Extensions"`; `S:MDN WebExtensions`.

#### FR-45 — Extension security boundary · v1.0

**Description.** The extension is an untrusted-ish client of the engine:
- it forwards only `http` and `https` URLs (the engine rejects `ftp` in v1.0 with `E_INVALID_PARAM`);
- it sends cookies only for the download URL's host (`cookies.getAll({url})`);
- it never holds or receives the engine token, and content scripts talk only to the background context
  through the fixed message schema (never to native messaging directly);
- it never rewrites or injects request headers of normal browsing (no header-hook feature in v1.0);
- **browser-initiated hand-off address guard:** a browser hand-off (takeover, context menu, batch, media
  entry) whose URL host is `localhost` / `*.localhost`, or a literal IPv4/IPv6 address in a loopback,
  private, link-local or reserved range (`S:RFC 6890`), is not handed off — the browser keeps the
  download (or shows nothing for a menu action). The user can still add such a URL explicitly through
  the Add URL dialog, which is a direct user action. The engine itself stays address-class agnostic
  (`engine-spec §8.3 #7`).

**Acceptance criteria.**
- AC1: Static review + tests: no extension file contains the token or the API port; a content script has
  no access to `connectNative`; a message from a content script with an unknown type or bad schema is
  rejected.
- AC2: A cookie for another domain is never included in a `download.add` payload; cookies for the URL host
  are.
- AC3: Links to `http://192.168.1.10/x.zip`, `http://127.0.0.1:8000/f`, `http://localhost/f`,
  `http://[::1]/f`, `file:///C:/x` are not handed off (the browser downloads/handles them); the same URL
  typed into the Add URL dialog is accepted by the engine.
- AC4: An extension build has no request-header modification capability (no `webRequest` blocking
  header-rewrite listener).

**Source.** `nmh-protocol §6.1`, `§13.6`, `§14`; `E:browser-integration.md:68-71` (header hook not
adopted); `engine-spec §8.3 #7`; `S:RFC 6890` (special-purpose address ranges); `S:RFC 3986 §3.2`;
`[choice]`: the hand-off address guard is a product decision recorded in the FRD.

### 2.8 Desktop UI

#### FR-46 — Six screens and their actions · v1.0

**Description.** The UI has exactly six screens (`ui-spec §2`): **Dashboard** (KPI cards Active /
Total speed / Queued / Completed, optional quota bar, 60 s aggregate speed graph, up-to-5 active
preview, quick actions Add URL, Pause all, Resume all, Stop all, empty state); **Active / Queue** (list
with Name+state, Category, Progress, Speed, ETA, Queue; sortable columns; filter chips; text filter;
inspector; queues bar with per-queue item count, concurrency 1–10, Start/Stop (item reorder is v1.1,
§5 #15); Add URL dialog; duplicate dialog); **Completed** (the `complete` and `cancelled` records; columns Name, Category, Size, Completed at, Folder;
Open file, Open folder, Re-download, Properties, Remove from list; "Also delete the file from disk"
unchecked by default and offered only for `complete` rows; bulk Delete all completed; completion toast
with Open / Open folder); **Categories** (table: name, extensions, folder, site allow list, built-in
marker; built-ins including Other have no edit/delete, user categories add/edit/delete with confirmation;
Browse via the shell picker; no remember-last-path switch and no item count); **Scheduler** (per-queue
cards: Start/Stop, concurrency 1–10, schedule fields, "Next start" line; traffic quota card; New/Delete
queue; completion-action controls are pending v1.1 with `data-enforcement="pending"`); **Settings**
(sections Downloads, Network, Browser capture, Appearance, About; save-on-change with inline "Saved" and
rollback on error; see FR-49 for active vs pending fields). Every action the engine exposes is reachable
by pointer and keyboard; commands are enabled/disabled by selection and state. Every screen has loading,
empty, error and offline states (`ui-spec §4`).

Action mapping in v1.0 (`ui-spec §3`): there is no item-level "Stop" — item stop is **Pause** (`job.pause`,
state `paused`, partial data kept) or **Cancel** (`job.cancel`, state `cancelled`, parts deleted,
confirmed); Pause and Cancel are disabled while the wire state is `assembling`. The `queued` row's **Start**
calls `queue.start` on the item's queue (there is no per-job start call). **Move to queue…** calls
`queue.add_job`; "Remove from queue" calls `queue.remove_job`. **Remove** on a `complete`/`error`/
`cancelled` row calls `job.remove` (the "Also delete the file from disk" checkbox becomes `deleteFile`,
offered only for `complete`). **Stop queue** and Dashboard **Stop all** call `queue.stop` (every active
queue for Stop all). **Re-download** calls `download.add` with the same URL (a new job with a new id; the
old record stays until removed). The job `description` shown in older ui-spec text is not an engine field
in v1.0 (§5 #8).

**Acceptance criteria.**
- AC1: All six screens exist with the content, fields and actions of `ui-spec §2`; every engine action
  (`FR-36`) is reachable from the UI.
- AC2: Each screen shows loading (skeleton after 150 ms, `aria-busy`), empty, API-error (inline panel +
  Retry) and offline (banner + auto-reconnect 1→10 s) states as in `ui-spec §4`.
- AC3: A Playwright end-to-end run: add via dialog → download starts → pause → resume → complete → toast →
  Open folder; search/sort/filter produce the right rows.
- AC4: A failed settings save rolls the control back and shows an error toast; inline row/field error text
  is the first 80 characters + `…` when longer, with the full `error.message` verbatim in the inspector
  and `title`; error toasts show up to 300 characters + `…`.
- AC5: Dashboard and Scheduler reflect engine `quota.status` and queue/schedule state; no screen invents
  a state the engine did not report.

**Source.** `E:ui-behavior.md:19-29`, `:31-40`, `:43-59`, `:62-70`, `:71-82`; `ui-spec §2` – `§4`,
`ui-spec §9` (`AC-UI-1` – `AC-UI-3`, `AC-UI-12`); `engine-spec §6.5.3`.

#### FR-47 — Item states, progress and inspector · v1.0

**Description.** The five canonical UI states — **queued** (sub-labels Waiting for queue slot / Stopped),
**downloading** (sub-labels Connecting / Downloading / Finishing parts for `assembling`), **paused**,
**complete**, **error** — plus the terminal **cancelled** record (listed on the Completed screen) map the
engine states (`FR-15`) to a badge with glyph + text, a progress bar and the row actions of `ui-spec §3`:
queued → Start (`queue.start` on the item's queue), Pause (`job.pause`), Cancel (`job.cancel`, confirm),
Move to queue… (`queue.add_job`), Properties; connecting/downloading → Pause, Cancel (confirm),
Properties; paused → Resume (`job.resume`), Cancel, Move to queue…, Properties; complete → Open file,
Open folder, Re-download, Properties, Remove; error → Retry (`job.resume`), Remove, Properties;
cancelled → Remove. There is no item "Stop" action (item stop = Pause or Cancel; queue stop =
`queue.stop`, `FR-46`), and Pause/Cancel are disabled and `aria-disabled` while the wire state is
`assembling`. A non-rangeable (single-stream) job shows an inline notice that the file will restart from
the beginning; this notice is driven by `job.details.rangesSupported` (`false` ⇒ show the notice; the
value is the job's `ranges_supported`, `engine-spec §1.4` — see §5 #19). State is never shown by colour
alone. The progress bar uses `aria-valuenow` (integer
0–100, refreshed ≤ 1 Hz) and `aria-valuetext`; an unknown total shows an indeterminate bar with
`aria-valuetext="size unknown"`. The inspector shows: name, URL (copy), destination path, category,
`job.details` fields (queue, sizeKnown, rangesSupported, maxConnections, speedCapBps, attempts,
timestamps, segments);
editable: per-item speed cap in KB/s (blank = no cap → `speedCapBps: null`; 1 KB/s = 1,000 B/s) and max
connections (blank = default → `maxConnections: null`), both sent together via `job.set_limits`, plus a
shell-preference switch "Keep speed cap after pause/resume"; per-segment list (start / downloaded /
pending) from `job.details.segments`; error message block; per-state actions. URL, folder and category
are read-only after add.

**Acceptance criteria.**
- AC1: Driving the engine through every state (`FR-15`) renders the matching badge, progress behaviour and
  enabled action set within 1 s; no state appears that the engine did not report; Pause and Cancel are
  disabled while the wire state is `assembling`.
- AC2: `aria-valuenow` updates at most 1 Hz and matches the engine percentage; unknown size shows the
  indeterminate state.
- AC3: The inspector segment list equals `job.details.segments` (count, ranges, progress); a job whose
  `job.details.rangesSupported` is `false` shows the restart notice, and a job with `true` does not.
- AC4: Keyboard `P` pauses/resumes the focused/selected items and `Delete` removes them after confirmation.
- AC5: Setting a per-item speed cap or max connections through the inspector is sent via `job.set_limits`
  and takes effect per FR-13; a blank field clears the value (`null`).

**Source.** `E:ui-behavior.md:43-57`, `:109-110`; `E:engine-segmentation.md:93-100`; `ui-spec §2.2`,
`ui-spec §3`; `nmh-protocol §7`; `engine-spec §6.5.3` (`job.details`).

#### FR-48 — Add URL and duplicate/conflict dialogs · v1.0

**Description.** The Add URL dialog (also opened by Ctrl+N, a URL drop on the window, or the Dashboard /
Active empty state) contains: a multiline URL box (one URL per line = batch add of 1–200 items; a single
line uses `download.add`, several use `download.batch`; more than 200 lines shows `E_TOO_LARGE` inline),
category select (default "Auto" = auto-assign, or a named category, plus "New category…" which opens the
category form and selects the result), queue select (Main + user queues, default Main), Start now / Add
to queue radio, Cancel / Add. There is no free save-folder field, no description field and no
username/password field in v1.0: the folder comes from the chosen category (destination path shown
read-only after add), URL userinfo is rejected (FR-05), `DownloadRequest` has no credential field, and
the job model has no description (§5 #8, #16); the credential and description fields arrive with the v1.1
Basic/Digest work (FR-17). A submitted batch follows `download.batch` semantics (`engine-spec §4.3`):
every valid line creates a job, an invalid line shows its `code` + `message` inline under the URL box and
creates nothing for that line; the result is per line. `Start now` sends `start: true` (the job enters at
the head of the selected queue and the queue becomes active); `Add to queue` sends `start: false` with
the selected queue name (the job is appended stopped). An active duplicate (`E_DUPLICATE` with `jobId`)
opens the duplicate dialog: **Save as numbered copy** / **Overwrite existing file** / **Resume existing
item** plus a "Remember this choice" checkbox — in v1.0 only **Resume existing item** is functional
(selects the existing job; calls `job.resume` when it is `paused`/`error`; adds nothing), while
Save as numbered copy and Overwrite existing file are shown disabled with the pending note
`Not enforced yet (engine conflict policy pending)` (FR-30); Cancel adds nothing. Esc closes and returns
focus to the invoking control.

**Acceptance criteria.**
- AC1: Pasting three valid URLs creates three jobs with auto-assigned categories; Start now → `start:true`
  at the head of the selected queue (default Main, queue active); Add to queue → `start:false` in the
  chosen queue, the job appears at its end stopped; the destination path is shown read-only (no save-folder
  input).
- AC2: A batch with one invalid URL line shows an inline error under the box for that line and creates
  nothing for it; the other valid lines still create jobs (per-item results); more than 200 lines → an
  inline `E_TOO_LARGE` and nothing sent. Cancel creates nothing.
- AC3: An active duplicate opens the duplicate dialog with the three choices and "Remember this choice";
  Resume existing item selects the existing job (resuming it if `paused`/`error`) and creates no new job;
  Save as numbered copy and Overwrite existing file are disabled and show the pending note; Cancel adds
  nothing; no API call creates a second job for the active URL.
- AC4: Drag-and-drop of a URL opens the dialog prefilled; Ctrl+N opens it with focus in the URL box.

**Source.** `E:ui-behavior.md:31-40`; `ui-spec §2.2`, `ui-spec §7.2`; `nmh-protocol §6.5` (batch
semantics); `engine-spec §6.5.2` (`download.batch`), `engine-spec §4.3` (`add_job`).

#### FR-49 — Settings, categories, scheduler and quota screens · v1.0

**Description.** Settings sections per `ui-spec §2.6`:
- **Downloads:** temp folder (`general.temp_dir`, Browse via the shell picker); default connections 1–16
  default 8 (`general.max_connections`); default speed cap KB/s — blank = off, range 1–10⁹ KB/s, 1 KB/s =
  1,000 B/s, sent as `speed_cap_bps` = KB/s × 1,000 or `null` (0 is not a valid value); duplicate-address
  default Ask / Numbered copy / Overwrite / Resume (shell preference `duplicateDefault`, used as the
  pre-selected choice in the duplicate dialog; in v1.0 only Resume existing item is available — the two
  non-resume choices carry the pending note `Not enforced yet (engine conflict policy pending)`);
  "Start downloads automatically after Add" (`startAfterAdd`); "Keep speed cap after
  pause/resume" (`keepSpeedCap`, default on); **Default save folder** — pending v1.1; **Clipboard
  monitoring** — pending v1.1.
- **Network:** per-server connection overrides (host + max connections 1–16, `network.per_site_caps`);
  proxy mode (Direct / System / PAC URL / Manual), address, port, bypass list — pending v1.1.
- **Browser capture:** auto-capture file types (`capture.file_types`); site exclusion patterns
  (`capture.excluded_sites`); **Capture enabled toggle** — pending v1.1; integration status (display-only).
- **Appearance:** reduce motion Follow Windows / Always on (`reduceMotion`); glass intensity Normal /
  Solid (`glassIntensity`) — enforced by the UI.
- **About:** version (engine `ping`), Apache-2.0, logo wordmark — display-only.

Engine settings map to the `FR-33` catalogue and apply immediately. Shell preferences are read/written
through `window.bloodShell` in `%LOCALAPPDATA%\BloodIDM\ui-prefs.json` (shell-owned, version 1 JSON
object, atomic write, owner-only DACL; the engine never reads it, the frontend never touches the file).
**Pending** fields are shown disabled with the visible note **`Not enforced yet (v1.1)`** beside the label
and `data-enforcement="pending"` on the control wrapper. Categories and Scheduler screens: categories
follow `FR-29` (built-ins including Other read-only; user categories add/edit/delete; no remember-last-path
switch, no item count); scheduler queue cards: Start/Stop, concurrency 1–10, schedule fields
(`enabledStart`, `startMinute`, `stopMinute`, `days`, `oneTime`, `repeatMinutes`, `retryCap` — blank =
`null` = unlimited, `0` = no retries), "Next start" line, traffic quota card (`limits.quota_*` + a
UI-only "Warn when used reaches 90%" shell preference), New/Delete queue; completion-action controls are
pending v1.1 (`data-enforcement="pending"`). Every control saves immediately; a failed save rolls the
control back with an error toast carrying the engine message. The engine enforces every active value; the
UI only edits settings and issues Start/Stop.

**Acceptance criteria.**
- AC1: Every active settings field round-trips UI → API/shell → engine → UI and survives a restart;
  numeric controls enforce their bounds (connections 1–16; speed cap 1–10⁹ KB/s, 0 rejected, blank →
  `null`).
- AC2: An engine-rejected value (e.g. a bad schedule) leaves the control rolled back with the engine's
  error message.
- AC3: Schedule edited on the Scheduler screen fires as specified in FR-27 (fake-clock integration);
  concurrency 1–10 is enforced; quota card shows engine `quota.status`.
- AC4: Category add/edit/delete follows FR-29 (built-ins have no delete action); New queue / Delete queue
  follow FR-26 (Main has no delete action).
- AC5: Every pending field (default save folder, clipboard monitoring, proxy mode/address/port/bypass,
  capture-enabled toggle, completion actions) is disabled with the visible note `Not enforced yet (v1.1)`
  and `data-enforcement="pending"`; the two non-resume duplicate-dialog choices show the note `Not
  enforced yet (engine conflict policy pending)`; no pending field can be edited or saved in v1.0. Active
  shell preferences (`reduceMotion`, `glassIntensity`, `startAfterAdd`, `keepSpeedCap`, `duplicateDefault`,
  the 90 % quota-warning switch) persist in `%LOCALAPPDATA%\BloodIDM\ui-prefs.json` via `window.bloodShell`
  across restarts.

**Source.** `E:ui-behavior.md:62-82`; `ui-spec §2.4` – `§2.6`; `engine-spec §4.3` – `§4.5`,
`engine-spec §6.5.3`.

#### FR-50 — Glassmorphism design system and motion · v1.0

**Description.** All colours, typography, radii, spacing, shadows, glass surfaces, blur radii and motion
values come from the `ui-spec §5` – `§6` tokens only (the original crimson/ink palette derived from
`ui/assets/LOGO.md`); component CSS contains no hard-coded colour. Glass: translucent fill + 1 px border
+ top sheen; `backdrop-filter` is applied only to the sidebar, the top bar and the open overlay (at most
three live blurred surfaces), with solid fallbacks for no blur support, reduced transparency and forced
colours. Motion: anime.js is the single motion engine, called only through `js/motion.js`; only `transform`
and `opacity` are animated; the motion catalogue is `ui-spec §6.2`; under `prefers-reduced-motion: reduce`
or the "Reduce motion = Always on" setting the listed animations do not run and transitions complete
synchronously. Assets are only the three original SVG logos (`logo.svg`, `logo-wordmark.svg`,
`favicon.svg`); no layout, icon or text is copied from the reference product.

**Acceptance criteria.**
- AC1: `ui-spec AC-UI-4`: a scan finds no hard-coded hex colour outside `tokens.css`; spacing, radius,
  blur, shadow, type and motion values come from CSS variables.
- AC2: `ui-spec AC-UI-5`: the contrast pair table passes WCAG AA; automated axe scan reports zero
  serious/critical issues.
- AC3: `ui-spec AC-UI-8`: with reduced motion, M4, M6 draw, M11, M12 and M13 do not run; all transitions
  finish synchronously.
- AC4: `ui-spec AC-UI-10`, `AC-UI-11`: no framework/runtime dependency beyond vendored anime.js; CSP has
  no `unsafe-inline`/`unsafe-eval`; assets are the three original SVGs and follow `LOGO.md` clear-space
  and minimum-size rules.
- AC5: At any screen at most three elements have a non-`none` `backdrop-filter` (perf test, FR-52).

**Source.** `AGENT.md:5-6`, `AGENT.md:117-120`; `ui-spec §5` – `§6`, `ui-spec §9` (`AC-UI-4`, `AC-UI-5`,
`AC-UI-8`, `AC-UI-10`, `AC-UI-11`); `E:ui-behavior.md:19-29` (behaviour only); `ADR 0002:61-77`.

#### FR-51 — Accessibility · v1.0

**Description.** Full keyboard operation per `ui-spec §7.2` (Tab/Shift+Tab, Ctrl+N, Ctrl+F or `/`,
Alt+1…Alt+6, Esc, table ↑/↓/Home/End/Space/Enter/P/Ctrl+A/Delete, context menu Shift+F10/Menu,
queue Alt+↑/↓, dialog Enter/Esc, menu arrows); visible focus ring ≥ 3:1 that is never removed; focus
trap in dialogs/menus and focus return to the invoking element; roving `tabindex` (one tab stop per
widget); context menu opens by right-click and Shift+F10 and exposes only valid actions for the
selection. Semantics per `ui-spec §7.4` (nav/header/main/h1, native tables with `aria-sort`, progressbar
with `aria-valuenow`/`aria-valuetext`, state text not colour-only, `role="menu"`, native `<dialog>` with
`aria-labelledby`, switches, live regions, skip link, labels + `aria-describedby`/`aria-invalid`).
WCAG 2.2 AA contrast, 200 % text scaling without content loss, 960×600 minimum layout, forced-colours
support, no keyboard trap, no flashing above 3 Hz.

**Acceptance criteria.**
- AC1: `ui-spec AC-UI-6`: a keyboard-only run completes navigate, add URL, pause/resume, delete with
  confirm, edit a category, start/stop a queue and edit settings, with visible focus at every step.
- AC2: `ui-spec AC-UI-7`: the context menu opens by right-click and Shift+F10, exposes only valid
  actions, and returns focus on Esc.
- AC3: Axe-core scan (same run as FR-52) reports zero serious or critical violations on all six screens.
- AC4: At 200 % zoom and 960×600 no content or action is lost (scrolling allowed); `forced-colors: active`
  uses system colours and drops glass/blur.

**Source.** `AGENT.md:117-120`; `ui-spec §7`, `ui-spec §9` (`AC-UI-6`, `AC-UI-7`); `S:WCAG 2.2 AA`;
`S:WAI-ARIA 1.2`.

#### FR-52 — UI performance · v1.0

**Description.** With 100 concurrent downloading items each updating at 10 Hz: ≥ 95 % of frames ≤ 16.7 ms,
no long task > 50 ms, dropped-frame ratio < 5 %, DOM node count < 4 000, at most 3 elements with a
non-`none` `backdrop-filter` per viewed screen (`ui-spec §8`). Measurement method (`ui-spec §8.9`): the
test runs in the WebView2 Chromium runtime (or the same Chromium build via Playwright) against the
fixture API serving 100 `downloading` jobs whose `bytesDone` advances by 1/10 of the remaining bytes
every 100 ms through the real `js/api.js` poll loop; after a 2 s warm-up a 10 s window is measured with an
in-page probe that records `performance.now()` on every `requestAnimationFrame` callback — a frame is the
delta between consecutive callbacks, a dropped frame is a delta > 25 ms; long tasks come from
`PerformanceObserver` (`longtask`, buffered); DOM size is `document.getElementsByTagName('*').length`;
blur is counted from computed `backdrop-filter`. Implementation constraints: API results update a keyed
store and one `requestAnimationFrame` callback writes the DOM for dirty rows; progress uses
`transform: scaleX(var(--p))` with no layout reads; rate/ETA/percentages re-render at most 1 Hz per row;
offscreen rows use `content-visibility: auto`; the speed graph uses a fixed 60-sample ring in one SVG;
static assets total ≤ 120 KB excluding `anime.min.js`; no web fonts.

**Acceptance criteria.**
- AC1: `playwright test tests/ui` (including `tests/ui/perf-100-items.spec.ts`) passes with the
  `ui-spec §8.9` method: in-page rAF probe over 10 s after a 2 s warm-up → ≥ 95 % of frame deltas
  ≤ 16.7 ms; `longtask` entries → none > 50 ms; dropped frames (delta > 25 ms) / total < 5 %;
  `document.getElementsByTagName('*').length` < 4 000; elements with computed `backdrop-filter` ≠ `none`
  ≤ 3 per viewed screen.
- AC2: The run's axe scan passes (FR-51 AC3); a Chromium trace (`Tracing.start`, categories
  `devtools.timeline`, `disabled-by-default-devtools.timeline.frame`) for the same window is attached to
  the UI test report.
- AC3: The same spec runs once against a live engine fixture with 100 active jobs polled at 10 Hz: the
  `job.list` p95 is ≤ 50 ms and the frame thresholds above hold (FR-37 AC1).

**Source.** `AGENT.md:117-120`; `ui-spec §8`, `ui-spec §9` (`AC-UI-9`); `engine-spec §0.5`
(`PROGRESS_INTERVAL_NS`).

### 2.9 Security and clean-room

#### FR-53 — Clean-room provenance · v1.0

**Description.** The product is built from behaviour facts and public standards only. Never copied in any
form: code, decompiler output, literal strings, resource ids, icons, layouts, registry/config formats,
wire opcode numbers or field names of the reference product. Our identifiers and formats are our own
(`.bloodpart`, `state.json`, `api.json`, NMH message schema, API method names, category masks, UI design
tokens, original logos). `docs/rea-evidence/` stays behaviour-only; each FR in this document cites an
evidence note or a standard; a counsel-reviewed clean-room summary exists before release. The banner /
About screen uses only our own name and license (Apache-2.0).

**Acceptance criteria.**
- AC1: Traceability check: every FR-01 – FR-59 has at least one Source entry pointing to an evidence
  note, a public standard, or a frozen repo document; no FR cites vendor code or strings.
- AC2: A string/resource scan of the release artifact finds no reference-product name, path, registry
  key, icon hash or literal.
- AC3 (manual, pre-release): the clean-room summary page (counsel-reviewed) exists before the PI gate; the
  review checklist "behaviour, not expression" is signed for this FRD and the three companion specs.
- AC4: Our formats differ structurally from the reference: files are our JSON documents, the NMH speaks
  our JSON envelope, the API is JSON-RPC 2.0; nothing is stored in the registry by the engine.

**Source.** `AGENT.md:22-30`, `AGENT.md:92-94`; `ADR 0002:61-77`; `E:engine-segmentation.md:3-6`,
`E:queue-and-state.md:3-8`, `E:browser-integration.md:3-6`, `E:ui-behavior.md:15`.

#### FR-54 — Input validation and hardening · v1.0

**Description.** Every entry point is a trust boundary:
- **URLs** (UI, API, NMH, media entries, browser hand-off): absolute `http`/`https` only in v1.0, ≤ 8192
  chars, no CR/LF/NUL, fragment stripped (`FR-05`); the browser hand-off address guard applies (`FR-45`);
  the engine itself does not block LAN/local hosts (a user-chosen download source — `engine-spec §8.3 #7`).
- **Headers**: names must be HTTP tokens; values must not contain CR, LF or NUL; the engine-managed set is
  dropped (`host`, `content-length`, `range`, `if-range`, `connection`, `keep-alive`,
  `proxy-connection`, `te`, `trailer`, `transfer-encoding`, `upgrade`, `cookie`, `referer`,
  `accept-encoding`); ≤ 64 headers (`FR-18`, `nmh-protocol §6.1`).
- **File names and paths**: one sanitized segment (no `/`, `\`, `..`, device names); ≤ 255 bytes; the
  destination must stay inside the job's folder (`FR-18`, `FR-30`).
- **JSON messages**: NMH frames ≤ 1 MiB, depth ≤ 8; API bodies ≤ 2 MiB; strict type decode; unknown
  fields ignored; the engine never allocates in proportion to an untrusted length (bounded read buffers).
- **Request line**: method + target only; no CR/LF injection into the request (`engine-spec §2.3`).

**Acceptance criteria.**
- AC1: Fuzz suites: 10,000 malformed NMH frames and 10,000 malformed API requests → no crash, no hang,
  every rejection has the documented code; engine stays responsive.
- AC2: CR/LF in a header value, a header named `Range` or `Host`, a filename with `..`/`\` or an overlong
  name are rejected or sanitized exactly as specified; no header can be injected into the wire request.
- AC3: A path traversal attempt in `filename`, category folder or temp path never reads or writes outside
  the chosen directory.
- AC4: An oversized JSON (`nesting 9`, > 1 MiB frame, > 2 MiB body) is rejected/closed at the bounded
  buffer (`MAX_HEADER_BYTES` 64 KiB, NMH frame 1 MiB, `API_MAX_BODY_BYTES` 2 MiB) and after 1,000 such
  rejections the engine RSS is within 32 MiB of the pre-test baseline (no unbounded allocation, no leak).

**Source.** `E:protocols-and-media.md:26-28`; `E:engine-segmentation.md:55-58`; `nmh-protocol §3.2`, `§6.1`,
`§14`; `engine-spec §0.3`, `engine-spec §1.5` (`sanitize_filename`, `sanitize_headers`),
`engine-spec §2.3`, `engine-spec §6.1`; `S:RFC 9110 §5.5, §5.6.2`; `S:RFC 3986 §3`.

#### FR-55 — Credentials, secrets and local data protection · v1.0

**Description.** The API token lives only in engine memory and the owner-only `api.json` (current-user
DACL; deleted on clean exit; new token each start). Secret request headers (`Authorization`,
`Proxy-Authorization`, `Cookie`, case-insensitive) are stored per host in `credentials.json`
(owner-only DACL); they are never written to `job.bloodpart` or `state.json`, never logged, never
returned by the API/UI and never sent to the extension; on resume they are re-attached from
`credentials.json` for the same host only. In v1.0 `download.add` is the only writer of `credentials.json`
(the headers/cookies a browser hand-off or the UI sends); a dedicated credential-management API/list and
proxy credentials arrive with FR-17/FR-21 in v1.1 (`engine-spec §0.6`, `§5.3.7`). Logs redact header values
and URL userinfo. Removing a completed file from disk (`deleteFile: true`, "Also delete the file from
disk") requires an explicit user confirmation; nothing is auto-executed after download; the temp folder
is cleaned only for the job being cancelled/completed.

**Acceptance criteria.**
- AC1: After an authenticated download, a scan of `%LOCALAPPDATA%\BloodIDM\` (except `credentials.json`)
  and of `logs/` finds no secret value (password, cookie value, Authorization, token).
- AC2: `api.json` and `credentials.json` are readable by the current user only (DACL check); the token
  changes on every engine start.
- AC3: Resuming a job with a stored secret re-attaches it for the same host only; a redirected request to
  another host never carries it (ties to FR-16 AC3).
- AC4: `deleteFile: true` deletes only the job's own destination file; a missing file is ignored; no
  downloaded file is ever executed by the engine.

**Source.** `ADR 0002:39-59`; `nmh-protocol §10.1`, `§10.3`, `§14`; `engine-spec §5.3.7`,
`engine-spec §5.5` invariants 1, 10, `engine-spec §6.7` invariant 2; `E:protocols-and-media.md:40-43`;
`ui-behavior.md:47`; `S:RFC 9110 §11.6`.

### 2.10 Non-functional targets

#### FR-56 — Throughput target: 1 GiB over HTTPS with 16 parts · v1.0

**Description.** On the reference machine (Windows 11 x64, ≥ 4 cores, SSD, 16 GB RAM), against a local
HTTPS server on loopback (1 Gbps, supporting ranges, serving a 1 GiB random file), with
`general.max_connections = 16` and no speed cap, a job must finish in **≤ 30 s** (median of three runs),
with 16 concurrent connections observed, every one of the 16 segments carrying ≥ 1 MiB, and the output
SHA-256 equal to the source. The benchmark script writes its measured numbers to `logs/bench_<date>.md`
(per `AGENT.md §7`).

**Acceptance criteria.**
- AC1: `tests/bench_1gb_16parts.ps1` (or the recorded equivalent) runs on the reference machine and logs
  wall time, max concurrent connections, segment byte counts and SHA-256 comparison; median wall time
  ≤ 30 s; 16 connections; all 16 segments non-empty; checksum match.
- AC2: The same run with `general.max_connections = 8` completes correctly with at most 8 concurrent
  connections; with cap 1 as a single stream.
- AC3: The log is committed under `logs/` and referenced in the PD gate report; no target is claimed
  without that log.

**Source.** `AGENT.md:107-109`, `AGENT.md:204-217`; `engine-spec §3.6`; `E:engine-segmentation.md:16-33`;
`E:protocols-and-media.md:33-34`; `[choice]`: the ≤ 30 s threshold on the reference machine.

#### FR-57 — Durability target: pause/resume across a kill, speed cap holds · v1.0

**Description.** On the FR-56 reference setup, the following must all hold with the final SHA-256 equal
to the source:
1. **Pause/resume:** pause at 50 %, wait 10 s, resume → completes, committed bytes are not re-fetched.
2. **Kill/resume:** terminate the engine process (`kill -9` / TerminateProcess) at 50 % → restart, the job
   is `paused` with progress ≥ the last saved state → resume → completes with ≤ 64 KiB (one read chunk)
   per segment re-fetched beyond committed bytes.
3. **Speed cap:** with a cap of 512 KB/s the average over 30 s after a 5 s warm-up is 512 KB/s ±10 % and
   no 1 s window exceeds the cap + 64 KiB.
4. **No-range server:** a server that ignores `Range` completes as one stream from 0, and a resumed job
   on it restarts as one stream without corrupt output.
Each scenario logs its result under `logs/`.

**Acceptance criteria.**
- AC1: Scenarios 1–4 pass on the reference machine; each run records start/end time, bytes transferred,
  segments and SHA-256 outcome in `logs/`.
- AC2: The kill/restart scenario is repeated at 25 %, 50 % and 75 % with the same outcome.
- AC3: A speed-cap run (scenario 3) passes the ±10 % and the per-window bound.

**Source.** `AGENT.md:107-109`, `AGENT.md:204-217`; `engine-spec §3.3.3`, `engine-spec §3.3.5`,
`engine-spec §3.3.6`; `E:engine-segmentation.md:74-114`, `:132-133`; `ADR 0002:20-45`;
`S:RFC 9110 §14.2, §14.4`.

#### FR-58 — Scale, 64-bit sizes and resource budget · v1.0

**Description.** The engine supports at least **100 concurrent active jobs** and 64-bit file sizes and
offsets (`u64` throughout; files > 4 GiB); it starts and answers the API within 3 s with 1,000 stored job
records; loading 10,000 stored job records takes ≤ 5 s. With 100 active jobs the engine resident memory
stays ≤ 300 MB and idle CPU (no active job) averages ≤ 1 % over 60 s. The UI remains inside its frame
budget at 100 active items (`FR-52`).

**Acceptance criteria.**
- AC1: A fixture run of 100 concurrent jobs completes; the engine serves `job.list` within 50 ms (p95)
  during the run; RSS ≤ 300 MB (logged).
- AC2: Unit tests exercise offsets and sizes above 2^32 (e.g. a simulated 5 GiB segment plan) without
  overflow; a 4 GiB+ download is part of the nightly/long tests and matches its checksum.
- AC3: Startup with 1,000 records: API answers `ping` within 3 s; loading 10,000 records ≤ 5 s.
- AC4: Idle CPU (1 minute average, engine only) ≤ 1 %; measurements are logged.

**Source.** `AGENT.md:117-120`; `engine-spec §0.3` (all offsets/lengths are `u64`), `engine-spec §8.3 #4`;
`[choice]`: resource thresholds.

#### FR-59 — Traceability, testability and freeze control · v1.0

**Description.** Every requirement in this document has a unique id, a behaviour-only description,
testable acceptance criteria and at least one source (evidence note, public standard, or frozen repo
document; `[choice]` marks policy). A QA engineer who reads only `FRD.md`, `engine-spec.md`,
`nmh-protocol.md` and `ui-spec.md` can derive the complete test plan — unit, integration, end-to-end and
manual — without reading code and without blocking questions. After PB the FRD is frozen: an FR is never
renumbered or deleted; a change needs a new FR or an ADR amending the old one, with reference to the
affected test cases. Every acceptance criterion maps to a test id in the test plan.

**Acceptance criteria.**
- AC1: A checklist review finds all 59 FR ids present, each with description, ≥ 1 AC and ≥ 1 Source; no
  FR has an empty or "TBD" source or AC.
- AC2: A QA dry-run (person who did not write the specs) produces a test plan mapping every FR id to at
  least one test (unit / integration / e2e / benchmark / manual) with zero blocking questions; any
  remaining question is recorded as a PB open item in §5.
- AC3: Every AC is executable as written: it names an input, an observable and (where numeric) a
  threshold; manual-only ACs are flagged in the test plan.
- AC4: The freeze manifest is the PB gate record: the four spec files and the two ADRs with their commit
  hashes, recorded in `docs/specs/README.md` by the gate owner when the gate is signed.

**Source.** `AGENT.md:92-99`, `AGENT.md:204-217`; `ADR 0002:61-77`; `engine-spec §7` (test-plan
walkthrough); `ui-spec §9` (AC list).

---

## 3. Traceability summary (area → primary sources)

| Area | FRs | Primary evidence | Primary standards / specs |
|---|---|---|---|
| Platform & core | 01–04 | `E:protocols-and-media.md:3-4`; `E:browser-integration.md:40-48`; `E:ui-behavior.md:19-28` | `AGENT.md:36-47, 107-128`; `ADR 0001`; `ui-spec §1` |
| Engine | 05–15 | `E:engine-segmentation.md:11-138`, `:148-159`; `E:protocols-and-media.md:23-51`; `E:ui-behavior.md:43-59`; `E:queue-and-state.md:75-79` | RFC 9110 §8.6, §14, §15; RFC 9112 §6.3, §7.1; RFC 6266; RFC 8187; RFC 3986; `engine-spec §1` – `§3`, `§5` |
| Protocols & media | 16–25 | `E:protocols-and-media.md:33-76`; `E:engine-segmentation.md:43-71` | RFC 9110; RFC 9112; RFC 8446; RFC 5280; RFC 7301; RFC 7616/7617; RFC 959; RFC 3659; RFC 2428; RFC 8216; ISO/IEC 23009-1; DASH-IF IOP; ISO/IEC 14496-12; RFC 6838; JSON-RPC 2.0 |
| Queue / scheduler / quota / categories | 26–30 | `E:queue-and-state.md:19-97`; `E:ui-behavior.md:36, 62-67` | `engine-spec §4`; `ui-spec §2.2, §2.4, §2.5`; `nmh-protocol §6.1, §6.4` |
| State & crash recovery | 31–33 | `E:engine-segmentation.md:93-111`; `E:queue-and-state.md:113-129` | `ADR 0002:20-45`; `engine-spec §4.5`, `§5` |
| Local API | 34–37 | — (own design; `E:ui-behavior.md:45` actions) | `nmh-protocol §10`; `engine-spec §6`; `ADR 0002:47-59`; JSON-RPC 2.0; RFC 8259; RFC 9110 §7, §11.6.1, §10.1.1; RFC 6454 |
| Browser integration | 38–45 | `E:browser-integration.md:30-116`, `:121-135`; `E:protocols-and-media.md:64-67` | `nmh-protocol §3` – `§15`; Chromium "Native messaging"; MDN "Native messaging"; WebExtensions downloads/webRequest/declarativeNetRequest docs; RFC 6890 |
| UI | 46–52 | `E:ui-behavior.md:19-82`; `E:engine-segmentation.md:93-100` | `ui-spec §1` – `§10`; WCAG 2.2 AA; WAI-ARIA 1.2 |
| Security | 53–55 | `E:engine-segmentation.md:3-6`; `E:ui-behavior.md:15`; `E:protocols-and-media.md:26-28, 40-43` | `AGENT.md:22-30`; `ADR 0002:39-77`; `engine-spec §1.5, §2.3, §5.3.7, §6`; RFC 9110 §5.5, §5.6.2; RFC 3986 |
| Non-functional | 56–59 | `E:engine-segmentation.md:16-33, 74-114, 132-133` | `AGENT.md:92-99, 107-109, 117-120, 204-217`; `engine-spec §3.6, §8.3`; `ui-spec §8, §9` |

## 4. Defaults and limits (quick reference — authoritative copies in `engine-spec §0.5`, `§4.5` and `nmh-protocol §3.2`)

| Item | Default / limit | FR |
|---|---|---|
| Connections | global default 8, range 1–16; per-site overrides | FR-06 |
| Growth | interval > 1 s; split the largest remaining segment at its midpoint; minimum segment 1 MiB (split only when ≥ 2 MiB remains) | FR-08 |
| Probe | no `Range`; resume probe `Range: bytes=0-0`; 2048-byte prefix fingerprint fallback | FR-07, FR-10 |
| Timeouts | connect 30 s, head 30 s, idle 30 s, slow idle 90 s after > 2 failures | FR-12 |
| Retry backoff | 1, 2, 4, 8, 16, 32, 60 s (cap 60 s); `Retry-After` cap 300 s; transient retry until stopped | FR-12 |
| Redirects | max 10 per attempt | FR-16 |
| Header limits | ≤ 100 headers / 64 KiB head; request headers ≤ 64; cookies ≤ 500 | FR-18, FR-36 |
| Read buffer / assembly buffer | 64 KiB per read; 1 MiB assembly copy | FR-11, FR-14 |
| Speed caps | per job: effective = min(job cap, global cap); the global cap is a per-job ceiling, not a shared bucket; leaky bucket; ≤ cap + 64 KiB per 1 s per job | FR-13 |
| Queue | Main queue id 1 + user queues; concurrency 1–10 default 1; retry delay 30 s; retry cap null = unlimited | FR-26 |
| Scheduler | disabled; start 23:00, stop 07:30, all days; tick 30 s; repeat 0 or 5–1440 min; retry cap null or 0–1000 | FR-27 |
| Quota | disabled; 1 MB = 1,000,000 B; window 1–24 h (default 24); rolling 1-minute buckets | FR-28 |
| Categories | Archives, Documents, Audio, Programs, Video + Other (built-in); ≤ 64 categories | FR-29 |
| URL / filename | URL ≤ 8192 chars; filename ≤ 255 UTF-8 bytes; file name is one sanitized segment | FR-05, FR-18 |
| Local API | `POST 127.0.0.1:<port>/rpc`; body ≤ 2 MiB; token 32 random bytes = 64 lowercase hex, fresh per start; descriptor `api.json`; answer ≤ 30 s; UI poll ≤ 10 Hz, p95 ≤ 50 ms | FR-34 – FR-37 |
| NMH | message ≤ 1 MiB both directions; depth ≤ 8; batch ≤ 200; in-flight ≤ 16; `job.changed` ≤ 1/s per job; host name `com.bloodidm.nmh` | FR-38 – FR-40 |
| State | `%LOCALAPPDATA%\BloodIDM\{api.json,state.json,credentials.json,tmp\<job-id>\{job.bloodpart,part-<n>}}`; save ≤ 1/s while downloading | FR-31 |
| Performance | 1 GiB @ 16 parts ≤ 30 s on reference loopback (median of 3); UI 100 items at 10 Hz ≥ 95 % frames ≤ 16.7 ms | FR-52, FR-56 |
| Scale | 100 active jobs; RSS ≤ 300 MB; idle CPU ≤ 1 %; startup with 1,000 records ≤ 3 s; 10,000 records ≤ 5 s; 64-bit offsets | FR-58 |

## 5. Cross-spec notes and open items for the freeze review

These are inconsistencies or gaps noticed while writing the FRD against the three companion specs. The
FRD is the requirement of record; the companion spec or the UI is adjusted at the listed point.

| # | Observation | FR | Action / owner |
|---|---|---|---|
| 1 | **Resolved.** `ui-spec §2.6` now says default connections 1–16, matching FR-06 / `engine-spec §0.5`. | FR-06 | None. |
| 2 | **Resolved.** `ui-spec §2.2` now states there is no sync queue in v1; FR-26 has Main + user queues. | FR-26 | None. |
| 3 | **Resolved.** `ui-spec §2.5` now has no "Leave queue when complete" toggle; FR-26 / `engine-spec §4.3` behaviour is stated as a caption. | FR-26 | None. |
| 4 | **Partly resolved.** Proxy modes, clipboard monitoring and completion actions are pending-v1.1 in `ui-spec §2.5–2.6` as in FR-49; "Default save folder" differs — see row 23. | FR-21, FR-33, FR-49 | See row 23. |
| 5 | **Aligned.** The UI document is served at `http://127.0.0.1:<api-port>/ui/index.html` on the API port (the origin the guard accepts; `/ui` or `/ui/` → `index.html`). `ADR 0001 Amendment A` (revised), `ui-spec §1`/`AC-UI-13` and `engine-spec §6.1` all state `GET /ui/…` on the API port; there is no separate `<ui-port>` listener and no `/app/` path. | FR-04, FR-35 | None (stale `ui-spec §10 Q3` text is the ui-spec owner's to remove). |
| 6 | **Resolved here.** v1.0 follows `engine-spec §5.3.5`: a destination file is replaced only at the final atomic rename (failed download leaves it untouched); `add_job` answers `E_DUPLICATE` for an active duplicate URL, so no v1.0 API path adds a second job for it (`nmh-protocol §6.4` agrees: "No overwrite path in v1"). Numbered copy / Ask / a per-add conflict choice (including an Overwrite input that lets a second job for an active duplicate URL be added) is v1.1 and needs an engine input + numbered-name resolution; until then the two non-resume duplicate-dialog choices are shown disabled with `Not enforced yet (engine conflict policy pending)`. | FR-30, FR-48 | Add the v1.1 conflict input + numbered-name rule to `engine-spec` when FR-30 v1.1 starts; `ui-spec §2.2`/`§10 Q2` to align per row 20. |
| 7 | **Resolved.** `engine-spec §4.3` (`boot`) now enforces the single-instance rule (stderr line, exit 3) and FR-31 AC4 matches. | FR-31 | None. |
| 8 | **Resolved.** `ui-spec §2.2` now states there is no description field (`Job`/`DownloadRequest` have none), matching FR-46/FR-47/FR-48. | FR-46, FR-48 | None. |
| 9 | **Decided (aligned).** `ui-spec §2.3/§3` now maps Re-download to a new `download.add` with the same URL (new id), matching FR-15/FR-46. | FR-15, FR-46 | None. |
| 10 | **Decided (aligned).** `ui-spec §3` now has no item "Stop": Pause/Cancel/`queue.stop` per FR-15/FR-46. | FR-15, FR-46 | None. |
| 11 | **Aligned.** `ui-spec §2.2` now describes the "Keep speed cap after pause/resume" shell preference as in FR-13. | FR-13 | None. |
| 12 | `engine-spec §8.3 #7` leaves address-class blocking for browser hand-off as a product decision for the FRD. | FR-45 | Decided here: browser hand-off to loopback/private/link-local/reserved hosts is not handed off; UI-added URLs remain unrestricted (user action). |
| 13 | **Resolved.** `ui-spec §2.5` now: blank = `null` = unlimited, `0` = no retries, matching FR-27 / `engine-spec §4.3.4`. | FR-27 | None. |
| 14 | **Resolved.** `nmh-protocol §7` now states `error` is not terminal (resumable to `queued`), matching FR-15 / `engine-spec §1.5`. | FR-15, FR-26 | None. |
| 15 | **Resolved.** `ui-spec §2.2` now has no drag-reorder control in v1.0 (reorder v1.1), matching FR-26. | FR-26 | None. |
| 16 | **Partly resolved.** `ui-spec §2.2` now has no Add URL username/password, description or save-folder field; the duplicate-dialog visibility difference is rows 20 and 23. | FR-30, FR-48 | See rows 20, 23. |
| 17 | **Resolved.** `engine-spec §4.3` (`boot`) + `§5.3.8` now write `orphan <path>` to `engine.log`, matching FR-32 AC4. | FR-32 | None. |
| 18 | **Resolved.** `engine-spec §4.3` (`boot`) / `§5.3.6` now state the id-continuity rule (`nextJobId = highest known id + 1`), matching FR-32 AC3. | FR-32 | None. |
| 19 | `engine-spec §6.5.3` `JobDetailsView` has no `rangesSupported` field. FR-36 and FR-47 AC3 drive the range-refused restart notice from `job.details.rangesSupported` (= the job's `ranges_supported`, `engine-spec §1.4`). | FR-36, FR-47 | Add `rangesSupported: bool` to `JobDetailsView` / `job.details` in `engine-spec §6.5.3` before PD (this also closes `ui-spec §10 Q1`). |
| 20 | Duplicate-dialog contents — FRD (record): FR-30/FR-48 show **Save as numbered copy** / **Overwrite existing file** / **Resume existing item** + "Remember this choice"; in v1.0 only Resume is functional (selects the existing job and calls `job.resume` when `paused`/`error`), the other two are disabled with the pending note, and no v1.0 API path adds a second job for an active duplicate URL. `ui-spec §2.2`/`§10 Q2` currently show Resume / Overwrite / Cancel (Overwrite adds the job) and ask for an engine override. | FR-30, FR-48 | Align `ui-spec §2.2`/`§10 Q2` to FR-30/FR-48 (no v1.0 override; v1.1 conflict input per row 6). |
| 21 | Shell-preference file name — FRD (record): FR-33/FR-49 `%LOCALAPPDATA%\BloodIDM\ui-prefs.json` (shell-owned, `window.bloodShell`). `ui-spec §2.6`/`AC-UI-14` currently say `<data_dir>\ui-settings.json`. | FR-33, FR-49 | Align `ui-spec` to `ui-prefs.json`. |
| 22 | Pending-field label — FRD (record): FR-49 `Not enforced yet (v1.1)` (and `Not enforced yet (engine conflict policy pending)` for the two non-resume duplicate choices), with `data-enforcement="pending"`. `ui-spec §2.5`/`§2.6`/`AC-UI-14` currently use `Coming in v1.1`. | FR-49 | Align `ui-spec` to the FR-49 label. |
| 23 | Settings classification — FRD (record): FR-49 keeps **duplicate-address default** as an active shell preference (`duplicateDefault`, the duplicate dialog's pre-selected choice; only Resume is effective in v1.0) and marks **Default save folder**, **Capture enabled toggle**, clipboard, proxy and completion actions pending v1.1. `ui-spec §2.6` currently marks the duplicate default as a disabled v1.1 field and `defaultSaveFolder` / `captureEnabled` as active shell preferences. | FR-49 | Align `ui-spec §2.6` to FR-49. |
| 24 | Speed-cap off value — FRD (record): FR-49 blank = off (`speed_cap_bps: null`), range 1–10⁹ KB/s, `0` rejected (engine domain 1–10¹² B/s or null). `ui-spec §2.2`/`§2.6` currently say 0 = off (sent as null). | FR-49 | Align `ui-spec` to FR-49. |
| 25 | Error-text truncation — FRD (record): FR-46 AC4 inline row/field text = first 80 characters + `…` (full `error.message` in the inspector and `title`), error toasts up to 300 characters + `…`. `ui-spec §3`/`§4`/`AC-UI-12` currently use a CSS-ellipsised single-line row slot and a wrapped full-text toast. | FR-46 | Align `ui-spec` to FR-46 AC4. |
| 26 | Dropped-frame measurement — FRD (record): FR-52 AC1 measures with an in-page `requestAnimationFrame` probe over 10 s after a 2 s warm-up (frame delta = consecutive rAF `performance.now()`; ≥ 95 % ≤ 16.7 ms; dropped = delta > 25 ms; dropped/total < 5 %), `PerformanceObserver` `longtask`, `getElementsByTagName('*')`, computed `backdrop-filter`, plus a Chromium trace attached to the report. `ui-spec §8.9`/`AC-UI-9` currently use the Chromium `DroppedFrames` trace counter. | FR-52 | Align `ui-spec §8.9`/`AC-UI-9` to FR-52 AC1. |

## 6. Gate PB exit check

A reviewer can build a complete test plan from the specs when all of these hold (`AGENT.md:95-99`):

- [ ] **Coverage:** FR-01 – FR-59 are all present; the 59 ids are unique and stable.
- [ ] **Each FR:** has a description, ≥ 1 numbered acceptance criterion and ≥ 1 Source.
- [ ] **Traceability:** every Source is an evidence note line, a public standard clause, a frozen repo
      document, or a marker `[choice]`; no FR relies on vendor code, strings or formats.
- [ ] **Testability:** every AC names an input, an observable and, where numeric, a threshold; manual-only
      ACs are identifiable (FR-01 install, FR-51 screen-reader spot check).
- [ ] **Test-plan dry run:** the reviewer maps every FR id to unit / integration / e2e / benchmark / manual
      tests with zero blocking questions (FR-59 AC2).
- [ ] **Cross-spec items:** items 1–26 of §5 are either resolved or explicitly assigned to an owner.
- [ ] **Freeze manifest:** `FRD.md`, `engine-spec.md`, `nmh-protocol.md`, `ui-spec.md`, ADR 0001 and
      ADR 0002 are recorded with their commit hashes; later changes go through a new FR or an ADR.

*End of FRD.*
