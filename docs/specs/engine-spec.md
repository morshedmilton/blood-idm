# Blood IDM — Core Engine Specification (Blood)

Status: PB spec freeze · Engine version: `1.0.0` · Target: Windows 10/11 x64 · Language: 100% Blood (AGENT.md §1 rule 3)

This document is the contract for `engine/` — the Blood core of Blood IDM. It defines the URL parser and
normalized Job model, the protocol stack (HTTP/HTTPS first), the segmented transfer engine, the
queue/scheduler/limits layer, the `.bloodpart` state store, the local JSON-RPC API (the contract the
native-messaging host and the desktop UI both call), and the extension-visible settings catalogue.
`docs/specs/nmh-protocol.md` owns the browser↔NMH leg; `docs/specs/ui-spec.md` owns the desktop UI.

**Clean-room.** Every rule below comes from a behaviour fact in `docs/rea-evidence/*.md` or from a public
standard (RFC 9110, 9112, 3986, 6266, 6265, 8187, 9111, 9112, 6266; RFC 8259; JSON-RPC 2.0; RFC 8216;
RFC 959; RFC 3659). No vendor code, string, format, field name or opcode is reproduced. Our identifier
names, file format (`.bloodpart`), wire method names and error codes are defined here for the first time.
Citations: `file:line` means `docs/rea-evidence/<file>:<line>`; `ADR 000x:line` means
`docs/adr/000x-*.md:<line>`; `nmh-protocol.md §x` means `docs/specs/nmh-protocol.md`. **`[choice]` marks a
spec decision that evidence and standards leave open** — it is ours to change, and the evidence's open
question is listed in §8.

Conformance words: MUST / MUST NOT / SHOULD follow RFC 2119 meaning.

## 0. Reading guide

### 0.1 Module map (folders per ADR 0001:25-33)

| Folder | Namespace | Section | Owns |
|---|---|---|---|
| `engine/engine/url.blood` | `bloodidm.url` | §1 | parse / resolve / normalize URLs |
| `engine/engine/job.blood` | `bloodidm.job` | §1 | Job, JobState, JobSpec/DownloadSpec, filename + header sanitising |
| `engine/protocols/http.blood` | `bloodidm.http` | §2 | one HTTP/1.1 exchange (request encode, response head, body framing) |
| `engine/engine/transfer.blood` | `bloodidm.transfer` | §3 | segmented transfer: plan, split, retry, pacing, resume, redirect/auth policy |
| `engine/queue/*.blood` | `bloodidm.queue` | §4 | Registry, queues, scheduler, quota, categories, settings, media table, runner |
| `engine/statestore/*.blood` | `bloodidm.store` | §5 | `.bloodpart` job record, `part-<n>`, `state.json`, atomic writes, assembly |
| `engine/api/*.blood` | `bloodidm.api` | §6 | loopback HTTP + JSON-RPC 2.0 server, API descriptor, method dispatch |
| `engine/os/` | `bloodidm.os` | §0.4 | the only FFI wrapper (free disk space, owner-only DACL, pid, known folders) |

`engine/` is the only module that opens network sockets or writes downloaded files (ADR 0001:24-29).

### 0.2 Data flow

```mermaid
flowchart LR
  NMH["nmh/ (Blood)"] -- "HTTP POST 127.0.0.1 /rpc<br/>JSON-RPC 2.0 + Bearer token" --> API
  UI["ui/ WebView2 shell"] -- "same endpoint + token" --> API
  subgraph ENGINE["engine/ (100% Blood)"]
    API["engine/api<br/>bloodidm.api"] --> Q["engine/queue<br/>bloodidm.queue<br/>Registry · pump · schedule · quota"]
    Q -- "fork transfer.run" --> T["engine/engine<br/>bloodidm.transfer"]
    T -- "open / read" --> P["engine/protocols<br/>bloodidm.http"]
    T -- "parts + job.bloodpart" --> S["engine/statestore<br/>bloodidm.store"]
    Q -- "state.json · index" --> S
    T -- "Progress (Channel)" --> Q
    Q -- "RunRecord (Channel)" --> Q
  end
  P -- "std.sys.Net" --> NET[("network")]
  S -- "std.sys.Fs" --> DISK[("disk")]
```

### 0.3 Blood rules this spec relies on

- **No GC, ownership-based memory.** Every buffer is owned; large buffers have a fixed cap from §0.5
  (read chunk 64 KiB, assembly copy 1 MiB, header block 64 KiB, API body 2 MiB). No function allocates
  in proportion to an unvalidated length read off the wire.
- **Linear resources.** A socket/TLS connection (`Conn`) is `linear` and is consumed exactly once by
  `close`; a `std.sync.Sink`/`Channel` is linear and is closed before the task that owns it ends.
- **Effects.** `needs { S }` names the services a function uses — `std.sys.Net`, `std.sys.Fs`,
  `std.sys.Clock`, `std.sys.Random`, `std.tasks.Tasks`. Pure decision functions (plans, delays, verdicts,
  quota arithmetic, transitions) have empty `needs` so tests call them directly.
- **Failures.** Expected failures are `fails { E }` rows over `Discard` struct/enum error types. Logical
  API errors (unknown id, bad state, invalid param) are `ApiError`; transport failures are `ProtoError`;
  storage failures are `StoreError` + `std.sys.IoError`. `catch` maps errors to API bodies at the boundary.
- **Structured concurrency.** All tasks live in a `scope` and are joined before the enclosing function
  returns: per-job connections are `fork`s inside one `scope(max_concurrency = max_connections)` (§3.5);
  the runner owns one `scope` for the engine's lifetime (§4.6); the API server owns one `scope` that
  joins every connection handler on shutdown (§6.4). Coordination uses `std.sync.Channel<T>` (events and
  progress snapshots), `Channel.recv_timeout` (tick), `std.tasks.CancelToken` (stop), no detached tasks.
- **Shared state.** `Registry` lives behind `std.sync.Shared<std.sync.Mutex<Registry>>` and is only
  touched inside `Shared.with_mutex`. The mutex is never held across a socket read/write, a sleep, or a
  part-file write. Tests provide `std.tasks.Tasks.Deterministic`, `std.sys.Clock.Fixed`, `std.test.TempDir`
  and the `std.sim` network/disk environment.
- **Signed sizes.** Every offset, length and timestamp is `u64` (Blood has no `usize`); the wire limit is
  `2^53 - 1` for JSON integers. `start..end` segment ranges are **inclusive** at both ends, matching
  `Content-Range` and `Range: bytes=first-last` (RFC 9110 §14.1.2, §14.4). Subtractions are only made
  after the invariant that makes them non-negative (`end >= start`, `done <= len`).

### 0.4 OS seam (`bloodidm.os`, the only FFI wrapper)

The engine calls OS facilities through `bloodidm.os` only (ADR 0001:82-90); the rest of the core never
names a foreign symbol. What the engine needs in v1:

| Function | Why | Standard / rule |
|---|---|---|
| `free_space(path: str) -> u64 needs { bloodidm.os } fails { std.sys.IoError }` | disk-full preflight (§3.3.7, §5.3.5) | evidence engine-segmentation.md:129-132 |
| `write_owner_only(path: str, bytes: [u8]) -> ()` | API descriptor + credential file DACL = current user only | ADR 0002:49-59, nmh-protocol.md §10.1 |
| `current_pid() -> u32` | descriptor `pid`, diagnostics | nmh-protocol.md §10.1 |
| `known_downloads_dir() -> str` | default category folders | evidence queue-and-state.md:20-24 |

If the Blood Readiness Gate finds a `std.sys` facility for one of these, `bloodidm.os` forwards to it and
the FFI entry is deleted (ponytail). Until then these are the only foreign calls in the engine.

### 0.5 Constants

| Constant | Value | Source |
|---|---|---|
| `ENGINE_VERSION` | `"1.0.0"` | own |
| `DEFAULT_MAX_CONNECTIONS` | `8` | engine-segmentation.md:11-13, queue-and-state.md:75-78 |
| `MIN_CONNECTIONS`, `MAX_CONNECTIONS` | `1`, `16` | [choice]; PD gate needs 16 parts (AGENT.md:107) |
| `MAX_URL_BYTES` | `8192` | nmh-protocol.md §6.1 |
| `MAX_FILENAME_BYTES` | `255` | Windows name limit; nmh-protocol.md §6.1 |
| `MAX_HEADER_BYTES`, `MAX_HEADERS` | `65_536`, `100` | [choice], bounds the response head buffer |
| `MAX_REQUEST_HEADERS` | `64` | nmh-protocol.md §6.1 |
| `MAX_COOKIES` | `500` | nmh-protocol.md §6.1 |
| `READ_CHUNK_BYTES` | `65_536` | [choice]; one read buffer per connection |
| `ASSEMBLY_BUF_BYTES` | `1_048_576` | evidence caps its copy buffer at 6 MiB (engine-segmentation.md:124-127); ours is 1 MiB |
| `PREFIX_FINGERPRINT_BYTES` | `2048` | engine-segmentation.md:103-107 |
| `STATE_SAVE_INTERVAL_NS` | `1_000_000_000` | ADR 0002:31-33 (≤ 1 s) |
| `PROGRESS_INTERVAL_NS` | `250_000_000` | [choice] |
| `CAPTURE_FINGERPRINT_BYTES` | `2048` | same as prefix fingerprint |
| `CONNECT_TIMEOUT_NS`, `HEAD_TIMEOUT_NS` | `30_000_000_000` | engine-segmentation.md:74-77 |
| `IDLE_TIMEOUT_NS` | `30_000_000_000` | engine-segmentation.md:77 |
| `SLOW_IDLE_TIMEOUT_NS` | `90_000_000_000` | engine-segmentation.md:78 (after > 2 failures) |
| `FAILURES_BEFORE_SLOW_IDLE` | `2` | engine-segmentation.md:78 |
| `BASE_RETRY_DELAY_NS`, `MAX_RETRY_DELAY_NS` | `1_000_000_000`, `60_000_000_000` | [choice]; evidence found no exponential backoff (engine-segmentation.md:86-88) |
| `MAX_RETRY_AFTER_NS` | `300_000_000_000` | RFC 9110 §10.2.3; [choice] cap |
| `MAX_REDIRECTS` | `10` | [choice]; RFC 9110 §15.4 |
| `GROWTH_INTERVAL_NS` | `1_000_000_000` | engine-segmentation.md:22-23 (growth requires > 1 s) |
| `MIN_SPLIT_REMAINING` | `1_048_576` | [choice]; evidence first-split threshold unresolved (engine-segmentation.md:181-183) |
| `QUEUE_DEFAULT_CONCURRENCY`, `QUEUE_MAX_CONCURRENCY` | `1`, `10` | queue-and-state.md:72 |
| `MAIN_QUEUE_ID`, `MAIN_QUEUE_NAME` | `QueueId { raw: 1 }`, `"Main"` | queue-and-state.md:40-43; name is ours |
| `TICK_NS` | `30_000_000_000` | queue-and-state.md:86-87 |
| `QUEUE_RETRY_DELAY_S` | `30` | ui-behavior.md:65 |
| `SCHED_DEFAULT_START_MINUTE`, `SCHED_DEFAULT_STOP_MINUTE` | `1380` (23:00), `450` (07:30) | queue-and-state.md:82-84 |
| `QUOTA_BYTES_PER_MB` | `1_000_000` | [choice]; evidence says "MB" (queue-and-state.md:93) |
| `QUOTA_MAX_WINDOW_HOURS` | `24` | queue-and-state.md:93-96 (~1441 one-minute buckets) |
| `CATCH_ALL_CATEGORY` | `"Other"` | queue-and-state.md:35-37; name is ours |
| `MEDIA_TABLE_MAX` | `512` | [choice]; nmh-protocol.md §6.6 says in-memory, bounded |
| `API_MAX_BODY_BYTES` | `2_097_152` | [choice]; nmh native frame ≤ 1 MiB |
| `API_IDLE_TIMEOUT_NS` | `60_000_000_000` | [choice] |
| `EXIT_ALREADY_RUNNING` | `3` | [choice]; FR-31 AC4 requires a non-zero exit |
| `UI_PATH_PREFIX` | `"/ui/"` | FR-04 (`GET /ui/…` static UI, §6.1) |
| `ENGINE_LOG_FILE` | `"engine.log"` under `data_dir` | FR-32 AC4 (`orphan <path>` lines), §5.3.8 |
| `API_REQUEST_LINE_MAX` | `8192` | [choice] |

### 0.6 Scope deferred (explicitly not in v1)

- **Protocols:** FTP, HLS, DASH, FLV, media sniffing, HTTP/2, HTTP/3, proxies (HTTP/SOCKS/PAC), Digest/NTLM
  auth, cookie jar / `Set-Cookie` handling, content-decoding (gzip/deflate/br/zstd), IDN hosts.
  `Url` keeps the scheme field so these slot in without a model change (§2.7).
- **Product features seen in evidence but not built now:** duplicate/alternative chunk records, the
  65-byte chunk-reassignment heuristic, the 2→3→4→6→8 growth ladder, the 85 % growth gate, batch URL
  expansion, clipboard monitoring, scheduler wake-from-sleep, completion actions (open file, exit,
  shutdown, hibernation) — those belong to UI/settings, not the engine contract.
- **Out of engine:** categories' `remember-last-path` presentation, browser extension capture rules UX,
  per-job connection overrides set outside `job.set_limits`, site-credential management UI.
- **v1.1 job-model extensions (not modelled in v1.0, FR-30/FR-23/FR-24 v1.1):** the file conflict policy
  (numbered copy / Ask / per-add choice — v1.0 replaces the destination only at the final rename,
  §5.3.5); multi-output jobs for DASH video + audio (a v1.0 `Job` has exactly one destination path);
  per-job HLS variant selection (none in v1.1; highest `BANDWIDTH` only).

---

## 1. URL parser + normalized Job model (`bloodidm.url`, `bloodidm.job`)

### 1.1 Responsibility

- Parse a user-supplied URL into a canonical `Url` for HTTP/HTTPS; reject everything else with a typed error.
- Resolve redirect `Location` values (RFC 3986 §5) against the current URL.
- Own the `Job` record: identity, canonical state enum + legal transition table, sanitized filename and
  headers, and the wire-serialisable `Job` view used by the API.

### 1.2 Types — `bloodidm.url`

```blood
namespace bloodidm.url

@derive(Copy, Eq, Show)
pub enum Scheme {
    Http
    Https
}

/// Canonical http(s) URL. `host` is lowercase ASCII (IPv6 keeps its brackets), `port` is the
/// effective port (80/443 filled in), `path` always begins with '/', `query` excludes '?'.
pub struct Url {
    pub scheme: Scheme
    pub host: str
    pub port: u16
    pub path: str
    pub query: Option<str>
}

@derive(Eq, Show)
pub enum UrlError {
    Empty
    TooLong { max: u64 }
    UnsupportedScheme { scheme: str }
    MissingAuthority
    UserInfoNotAllowed
    InvalidHost { reason: str }
    InvalidPort
    BadPath
    BadPercentEncoding
}
```

### 1.3 Functions — `bloodidm.url`

```blood
pub fn parse(input: str) -> Url fails { UrlError }
pub fn resolve(base: Url, reference: str) -> Url fails { UrlError }
pub fn request_target(u: Url) -> str
pub fn site_key(u: Url) -> str
pub fn to_text(u: Url) -> str
pub fn is_https(u: Url) -> bool
```

| Function | Behaviour |
|---|---|
| `parse` | Trim ASCII SP/HTAB/CR/LF at both ends; length > `MAX_URL_BYTES` → `TooLong`. Strip `#…` fragment (browser-integration.md:68; RFC 3986 §3.5). Read scheme up to `:`; ASCII-lowercase it; `http`/`https` only, anything else → `UnsupportedScheme { scheme }`. Require `//` after the colon (else `MissingAuthority`). Reject `userinfo@` before the host with `UserInfoNotAllowed` (credentials travel as headers, §1.6). Host = reg-name (RFC 3986 §3.2.2, lowercased), dotted-quad IPv4, or `[…]` IPv6 literal (RFC 3986 §3.2.2); non-ASCII or invalid characters → `InvalidHost`. Optional `:port`: 1..=65535 decimal digits only, else `InvalidPort`; absent → 80 for http, 443 for https. Path: empty → `/`; extra `/` after authority is kept as part of the path; reject SP, CTL and `\` → `BadPath`; every `%` must be followed by two hex digits → `BadPercentEncoding`. Query kept verbatim (minus `#…`). |
| `resolve` | RFC 3986 §5.2 reference resolution against `base` (scheme-relative `//host/…`, absolute path, relative path, `.`/`..` removal via §5.2.4, empty reference = base without fragment). The result must still be `http`/`https`; any other scheme → `UnsupportedScheme`. Used for `Location` (§3.6) only. |
| `request_target` | `path` + (`"?" + query` when `query` is `.Some`). Used for the HTTP request line (RFC 9112 §3.2). |
| `site_key` | `host` only (lowercase, brackets kept) — the key for per-site connection caps and site credentials. `[choice]` (evidence keyed caps by "server"; queue-and-state.md:75-78). |
| `to_text` | `scheme + "://" + host + (":" + port when non-default) + path + ("?" + query)`. Canonical text used for duplicate detection (§6.3), state files and `Job.url` on the wire. |
| `is_https` | `u.scheme is .Https`. |

### 1.4 Types — `bloodidm.job`

```blood
namespace bloodidm.job

@derive(Copy, Eq, Hash, Show)
pub struct JobId { pub raw: u64 }

@derive(Copy, Eq, Hash, Show)
pub struct QueueId { pub raw: u32 }

pub struct Header { pub name: str, pub value: str }
pub struct Cookie { pub name: str, pub value: str }

@derive(Copy, Eq, Show)
pub enum JobState {
    Queued
    Connecting
    Downloading
    Paused
    Assembling
    Complete
    Error
    Cancelled
}

@derive(Copy, Eq, Show)
pub enum FailCode {
    Http
    Auth
    Network
    NoSpace
    Storage
    Unsupported
    Protocol
    Internal
}

pub struct JobFail { pub code: FailCode, pub message: str }

@derive(Copy, Eq, Show)
pub enum StopReason {
    Pause
    Cancel
    StopQueue
    Quota
}

/// Why a job is `Paused`; meaningful only in `Paused` (cleared on any transition out).
@derive(Copy, Eq, Show)
pub enum PauseOrigin {
    User
    QueueStop
    Quota
}

pub struct Validator { pub etag: Option<str>, pub last_modified: Option<str> }

/// Normalized job. Not Copy: owns strings and vectors.
pub struct Job {
    pub id: JobId
    pub url: Url                     // current URL (after redirects)
    pub origin_url: Url              // URL as added; never changes
    pub category: str                // category name at add time
    pub dest_dir: str                // snapshot of the category folder at add time
    pub suggested_filename: Option<str>
    pub filename: Option<str>        // resolved on the first 200/206 (§3.3)
    pub state: JobState
    pub total_size: Option<u64>
    pub downloaded: u64
    pub ranges_supported: bool       // true iff the job is being split with ranged requests; false = single stream (FR-07, FR-47)
    pub validator: Validator
    pub connections: u32             // active connection count (live, not persisted)
    pub speed_bps: u64               // current rate from Progress, 0 when idle (not persisted)
    pub max_connections: u32         // requested cap, 1..=16
    pub speed_cap_bps: Option<u64>
    pub queue_id: QueueId
    pub headers: Vec<Header>         // sanitized; includes secret headers in memory only
    pub attempts: u32                // failed runs counted against the queue retry cap
    pub retry_at_s: u64              // 0 = now; else auto-retry not before this unix second
    pub stop_requested: Option<StopReason>
    pub pause_origin: Option<PauseOrigin>   // meaningful only in Paused; None otherwise
    pub fail: Option<JobFail>        // set exactly when state is .Error
    pub created_at_s: u64
    pub updated_at_s: u64
    pub next_segment_id: u32         // monotonic per job; never reused (part-<id> names)
}

/// Everything the API layer validated from a DownloadRequest (nmh-protocol.md §6.1).
pub struct DownloadSpec {
    pub url: Url
    pub filename: Option<str>        // already validated as Filename
    pub headers: Vec<Header>         // validated, deny-listed names already dropped
    pub cookies: Vec<Cookie>
    pub referer: Option<Url>
    pub category: Option<str>        // requested name; None = auto-assign
    pub queue: Option<str>           // requested name; None = Main
    pub start: bool
}

@derive(Copy, Eq, Show)
pub enum JobError {
    IllegalTransition { from: JobState, to: JobState }
}
```

### 1.5 Functions — `bloodidm.job`

```blood
pub fn JobId.to_wire(id: JobId) -> str
pub fn JobId.from_wire(s: str) -> Option<JobId>
pub fn JobState.wire(s: JobState) -> str
pub fn JobState.is_terminal(s: JobState) -> bool
pub fn can_transition(from: JobState, to: JobState) -> bool
pub fn Job.transition(mut j: Job, to: JobState, now_s: u64) -> () fails { JobError }
pub fn begin_job(id: JobId, spec: DownloadSpec, category: str, dest_dir: str, queue_id: QueueId, max_connections: u32, speed_cap_bps: Option<u64>, now_s: u64) -> Job
pub fn Job.dest_path(j: Job) -> Option<str>
pub fn sanitize_filename(raw: str) -> str
pub fn filename_from_url(u: Url) -> str
pub fn response_filename(disposition: Option<str>, suggested: Option<str>, url: Url) -> str
pub fn sanitize_headers(hs: Vec<Header>) -> Vec<Header>
pub fn default_user_agent() -> str
```

| Function | Behaviour |
|---|---|
| `JobId.to_wire` / `from_wire` | Wire id = decimal digits, 1..=20 chars, value ≥ 1 (`"1"`, `"2"`, …; nmh-protocol.md §6.4 allows any 1–64 char opaque string). `from_wire` accepts only ASCII digits with value ≥ 1 and ≤ `2^53 - 1`; otherwise `.None` (API maps to `E_NOT_FOUND`, §6.3). |
| `JobState.wire` | `"queued"`, `"connecting"`, `"downloading"`, `"paused"`, `"assembling"`, `"complete"`, `"error"`, `"cancelled"` — exactly the nmh-protocol.md §7 state set. |
| `JobState.is_terminal` | true for `Complete`, `Cancelled`; and `Error` is terminal *for the queue* (it is not picked by the pump except through auto-retry, §4.3.4). Note `Error` can still be resumed (nmh-protocol.md §6.8). |
| `can_transition` | Exactly the edges in the table below; everything else is false. |
| `Job.transition` | If `can_transition(j.state, to)` is false → `fail JobError.IllegalTransition { from, to }`. Otherwise set `state = to`, `updated_at_s = now_s`; on entering `Complete`, set `downloaded = total_size ?? downloaded` and `retry_at_s = 0`; on entering `Queued` clear `fail`; on entering any state other than `Error` clear `fail`; on entering `Error` require `fail` already set by the caller; on leaving `Paused` clear `pause_origin` (the caller sets `pause_origin` when entering `Paused`, §4.3.4). |
| `begin_job` | Builds a `Job` in `Queued` with `total_size = .None`, `downloaded = 0`, `ranges_supported = false`, `connections = 0`, `speed_bps = 0`, `attempts = 0`, `retry_at_s = 0`, `pause_origin = .None`, `next_segment_id = 0`, `filename = .None`, `suggested_filename = spec.filename`, `origin_url = url`, `headers = sanitize_headers(spec.headers) + Cookie + Referer` (see §1.6), timestamps = `now_s`. |
| `Job.dest_path` | `.Some(std.path.join(j.dest_dir, name))` when `filename` is resolved, else `.None`. `join` is only ever called with the sanitized basename, so the result cannot leave `dest_dir`. |
| `sanitize_filename` | Total. Replace any of `< > : " / \ \| ? *`, C0 controls and DEL with `_`; trim trailing spaces and dots; if the result is empty, `.` or `..` → `"download"`. If the stem before the first `.` is a Windows device name (`CON`, `PRN`, `AUX`, `NUL`, `COM1`–`COM9`, `LPT1`–`LPT9`, case-insensitive) prefix `_`. Truncate to ≤ 255 UTF-8 bytes at a char boundary, keeping a trailing extension of ≤ 16 bytes when one exists. |
| `filename_from_url` | Last path segment, percent-decoded (UTF-8, replacement on bad bytes), then `sanitize_filename`; empty → `"download"`. |
| `response_filename` | Order: `Content-Disposition` filename (parsed in §2.5) → `suggested` (already a valid `Filename`) → `filename_from_url(url)`; the chosen value goes through `sanitize_filename`. |
| `sanitize_headers` | Drops a header when its name is not an HTTP token (RFC 9110 §5.6.2), its value contains CR, LF or NUL, or its lowercase name is in the engine-managed set: `host`, `content-length`, `range`, `if-range`, `connection`, `keep-alive`, `proxy-connection`, `te`, `trailer`, `transfer-encoding`, `upgrade`, `cookie`, `referer`, `accept-encoding`. (The first twelve are the nmh-protocol.md §6.1 deny list; `accept-encoding` is added because the engine owns it, §2.3.) Keeps the first `MAX_REQUEST_HEADERS` survivors. Total, never fails. |
| `default_user_agent` | `"BloodIDM/1.0"` (our own string; the product's UA is not copied). |

**Legal state transitions** (`can_transition` is exactly this table):

| From | Allowed `to` | Why |
|---|---|---|
| `Queued` | `Connecting`, `Paused`, `Cancelled` | pump starts; pause a waiting job; cancel (§4.3, nmh-protocol.md §6.8) |
| `Connecting` | `Downloading`, `Assembling`, `Paused`, `Complete`, `Error`, `Cancelled` | first response; empty file completes; resume validation; stop/error |
| `Downloading` | `Assembling`, `Paused`, `Complete`, `Error`, `Cancelled` | all bytes in → assembly; single-stream EOF → complete |
| `Assembling` | `Downloading`, `Complete`, `Error` | validation says restart; assembly done; I/O error. Pause/cancel are `E_STATE` (nmh-protocol.md §6.8) |
| `Paused` | `Queued`, `Cancelled` | resume; cancel |
| `Error` | `Queued` | resume or queue auto-retry; cancel is `E_STATE` (nmh-protocol.md §6.8) |
| `Complete` | — | terminal |
| `Cancelled` | — | terminal |

### 1.6 Header assembly from a `DownloadRequest`

Order of headers the engine builds for a job (all come from validated `DownloadSpec`):

1. `sanitize_headers(spec.headers)` in input order.
2. `Cookie: n1=v1; n2=v2; …` from `spec.cookies` (RFC 6265 §5.4; `; `-separated, input order) when non-empty.
3. `Referer: <referer text>` when `spec.referer` is `.Some` (RFC 9110 §10.1.3).

`Authorization` (supplied by the browser or UI as a header) and `Cookie` are **secret headers**: they are
never written to `.bloodpart` or `state.json`. On resume they are re-attached from the site-credential
file keyed by `site_key` (ADR 0002:39-41; §5.2). The request-line headers `Host`, `Range`,
`Accept-Encoding`, `Connection`, `User-Agent` are added by `bloodidm.http` (§2.3), never from here.

### 1.7 Failure cases (`fails { E }`)

| Function | `fails` | Raised when | API mapping |
|---|---|---|---|
| `url.parse`, `url.resolve` | `UrlError` | empty, too long, non-http(s) scheme, missing `//`, userinfo, bad host/port/path/percent | `E_INVALID_PARAM` (`field: "url"` / `"referer"`; `data.scheme` for `UnsupportedScheme`) |
| `Job.transition` | `JobError` | edge not in the table | `E_STATE` (`data.state` = current state) |

`UrlError.user` messages are short English; they never echo the input beyond the offending scheme name.

### 1.8 Invariants

1. `parse` output is canonical: lowercase scheme and host, default port filled, path starts with `/`, no
   fragment, no userinfo. Two URLs that differ only in scheme case, host case, default port or fragment
   produce the same `to_text`.
2. `to_text(parse(t))` is itself accepted by `parse` and produces the same `Url` (idempotent).
3. `resolve` never returns a non-http(s) URL and never returns a userinfo URL.
4. `Job.id` is unique for the engine's lifetime and never reused, even after `job.remove` (ids come from
   the persisted `next_job_id`, §4.2).
5. `Job.state` only moves along the §1.5 table. `FailCode` is present iff state is `.Error`.
6. `downloaded <= total_size` whenever `total_size` is `.Some`; `downloaded == Σ segment.done` (§3).
7. `filename`, once resolved, is `sanitize_filename`-clean, non-empty, ≤ 255 bytes, contains no `/` or `\`;
   `dest_path` is `dest_dir` + that basename.
8. `origin_url` is never mutated. `url` changes only through `url.resolve` on redirects (§3.6).
9. `headers` in memory are `sanitize_headers`-clean; `Cookie`/`Referer` appear at most once each; a
   header from the engine-managed set can never reach the wire.
10. `max_connections` is clamped to `1..=16` by the caller before `begin_job`.
11. `pause_origin` is `.Some` exactly when `state` is `Paused` (`.User` after `job.pause`, `.QueueStop`
    after a queue stop or for a job loaded as interrupted at boot, `.Quota` after a quota stop); any
    transition out of `Paused` clears it.

### 1.9 Test seams

Pure (no `needs`): `parse`, `resolve`, `request_target`, `site_key`, `to_text`, `can_transition`,
`sanitize_filename`, `filename_from_url`, `response_filename`, `sanitize_headers`, `JobId.from_wire`.
A table-driven test per rule in §1.3 and §1.5 is the PD unit suite for this module.

---

## 2. Protocol stack — HTTP/HTTPS (`bloodidm.http`)

### 2.1 Responsibility

- Encode one HTTP/1.1 `GET` request for a URL, an optional single byte range, and sanitized extra headers.
- Open a TCP (or TLS, for `https`) connection, send the request, parse the response head, and expose the
  body as a bounded reader with correct framing (Content-Length, chunked, until-close).
- Classify the response head into an `Outcome` the transfer engine acts on (partial, full, redirect,
  auth, retry, permanent, not-modified).
- This module does **not** follow redirects, retry, choose retries or handle auth — that is policy in §3.
  It performs one exchange per connection (`Connection: close`, one range per request —
  evidence engine-segmentation.md:43-46, RFC 9112 §6.3).

### 2.2 Types — `bloodidm.http`

```blood
namespace bloodidm.http

@derive(Copy, Eq, Show)
pub enum Phase { Connect, Tls, Send, Head, Body }

/// Inclusive byte range, `end: .None` = open-ended (to the end of the resource).
pub struct ByteRange { pub start: u64, pub end: Option<u64> }

pub struct Request {
    pub url: Url
    pub range: Option<ByteRange>
    pub headers: Vec<Header>     // sanitized extras, incl. Cookie / Authorization / Referer
    pub user_agent: Option<str>  // .None → default_user_agent()
}

@derive(Copy)
pub struct Timeouts {
    pub connect_ns: u64
    pub write_ns: u64
    pub head_ns: u64
}

@derive(Copy, Eq, Show)
pub enum RangeSupport { Yes, No, Unknown }

@derive(Copy, Eq, Show)
pub enum ContentRange {
    Bytes { first: u64, last: u64, total: Option<u64> }
    Unsatisfied { total: Option<u64> }
}

@derive(Copy, Eq, Show)
pub enum Encoding { Identity, Gzip, Deflate, Brotli, Zstd, Other }

@derive(Copy, Eq, Show)
pub enum BodyFraming { Length(u64), Chunked, UntilClose }

pub enum AuthChallenge {
    Basic { realm: str }
    Bearer { realm: str }
    Other { scheme: str }
}

pub struct ResponseHead {
    pub status: u16
    pub framing: BodyFraming
    pub content_range: Option<ContentRange>
    pub range_support: RangeSupport
    pub etag: Option<str>
    pub last_modified: Option<str>
    pub content_disposition: Option<str>
    pub content_type: Option<str>
    pub content_encoding: Encoding
    pub location: Option<str>
    pub retry_after_s: Option<u64>
    pub challenge: Option<AuthChallenge>
}

/// Opaque, linear: owns the socket (and TLS state) positioned at the first body byte.
pub linear struct Conn { }

pub struct Response { pub head: ResponseHead, pub conn: Conn }

pub enum Outcome {
    Partial { range: ContentRange }
    Full { length: Option<u64> }
    NotModified
    Redirect { location: str }
    AuthRequired { challenge: AuthChallenge }
    RangeNotSatisfiable { total: Option<u64> }
    Retry { after_s: Option<u64> }
    Permanent { status: u16 }
}

pub enum ProtoError {
    BadStatusLine
    BadHeader { name: str }
    HeadersTooLarge { max: u64 }
    TooManyHeaders { max: u64 }
    BadContentRange
    MalformedResponse
    UnsupportedTransferCoding { coding: str }
    RedirectWithoutLocation
    TooManyRedirects { max: u64 }
    BadChunk
    Tls { reason: str }
    TimedOut { phase: Phase }
    ConnectionClosed
    BodyTruncated { expected: u64, got: u64 }
}
```

### 2.3 Functions — `bloodidm.http`

```blood
pub fn encode_request(req: Request) -> Vec<u8> fails { ProtoError }
pub fn parse_head(raw: [u8]) -> ResponseHead fails { ProtoError }
pub fn classify(head: ResponseHead) -> Outcome fails { ProtoError }
pub fn parse_content_disposition(value: str) -> Option<str>
pub fn open(req: Request, t: Timeouts) -> Response needs { std.sys.Net, std.sys.Clock } fails { ProtoError, std.sys.IoError }
pub fn read(mut c: Conn, mut out: std.bytes.Bytes, max: u64, idle_ns: u64) -> u64 needs { std.sys.Net, std.sys.Clock } fails { ProtoError, std.sys.IoError }
pub fn close(move c: Conn) needs { std.sys.Net }
```

**`encode_request`** — output is CRLF-terminated lines in this exact order:

1. `GET <request_target(url)> HTTP/1.1`
2. `Host: <host>[:<port>]` — port omitted for 80 (http) / 443 (https); always exactly one (RFC 9110 §7.2).
3. `User-Agent: <req.user_agent ?? default_user_agent()>`
4. `Accept: */*`
5. `Accept-Encoding: identity` — the engine never decodes content codings; asking for identity keeps
   byte offsets equal to file offsets (RFC 9110 §8.4). `[choice]` (the product advertises gzip/deflate and
   decodes — protocols-and-media.md:32; we trade that for range-safe offsets).
6. `Connection: close` — one request per connection; no keep-alive, no pipelining (RFC 9112 §6.3).
7. `Range: bytes=<start>-<end>` when `range.end` is `.Some`, else `Range: bytes=<start>-` when `.Some`
   (inclusive bounds; RFC 9110 §14.1.2). **No `Range` header at all** when `range` is `.None` (evidence
   engine-segmentation.md:40-42: a full request carries no Range; we never emit `bytes=0-` for a probe).
8. Extra headers in order, each `Name: value`.
9. Empty line.

Rules: a name that is not an HTTP token, a value containing CR, LF, NUL or a CTL other than HTAB, or a
name in the engine-managed set (`host`, `range`, `content-length`, `connection`, `keep-alive`,
`proxy-connection`, `te`, `trailer`, `transfer-encoding`, `upgrade`, `accept-encoding`) →
`fail ProtoError.BadHeader { name }`. Encoded head larger than `MAX_HEADER_BYTES` →
`HeadersTooLarge { max: MAX_HEADER_BYTES }`. `[choice]`: `GET` is the only method; `HEAD`/`POST` seen in
evidence (protocols-and-media.md:25) are not needed by any v1 flow.

**`parse_head`** — input: the status line and header block (ending with the blank line); pure.

- Status line: `HTTP/1.1` or `HTTP/1.0`, SP, three-digit status `100..=599`, optional SP + reason
  (RFC 9112 §4). Anything else (including an HTTP/2 preface or `HTTP/2`) → `BadStatusLine`. Interim `1xx`
  heads are skipped inside `open` (at most 2) before calling `parse_head`.
- Header lines: `name: OWS value OWS`; names are ASCII tokens, compared case-insensitively; obs-fold
  (line starting with SP/HTAB) → `BadHeader`; more than `MAX_HEADERS` lines → `TooManyHeaders`; more than
  `MAX_HEADER_BYTES` total (or a single line longer than it) → `HeadersTooLarge`. A line with no `:` →
  `BadHeader`.
- Duplicates: `Content-Length` repeated with different values, or `Location`/`Content-Range`/
  `Transfer-Encoding` repeated with different values → `BadHeader` (RFC 9110 §5.3). Other duplicates:
  first value wins `[choice]`.
- **Framing** (RFC 9112 §6.3): `Transfer-Encoding` present and its final coding is `chunked`
  (case-insensitive) → `Chunked` (earlier codings or a non-chunked final coding →
  `UnsupportedTransferCoding { coding }`); else `Content-Length` present → `Length(n)` (ASCII digits
  only, fits `u64`); else `UntilClose`. `304` always gets `Length(0)`. A response that has both TE and
  Content-Length uses TE (RFC 9112 §6.3).
- `Content-Range` (RFC 9110 §14.4): `bytes <first>-<last>/<total>` with `first <= last` and
  (`total` absent or `total > last`) → `Bytes { first, last, total }`; `bytes */<total>` →
  `Unsatisfied { total }`; any other shape → `BadContentRange`.
- `Accept-Ranges` (RFC 9110 §14.3): value `none` (case-insensitive) → `No`; any other non-empty value →
  `Yes`; absent → `Unknown`.
- `ETag`, `Last-Modified`, `Content-Type`, `Location`, `Content-Disposition`: trimmed raw field text,
  kept opaque (`Location` is resolved by the caller, `Content-Disposition` parsed by
  `parse_content_disposition`). `ETag`/`Last-Modified` compare by exact string equality in §3.3.3.
- `Content-Encoding` (RFC 9110 §8.4): lowercased single token — `identity` → `Identity`, `gzip`/`x-gzip`
  → `Gzip`, `deflate`/`x-deflate` → `Deflate`, `br` → `Brotli`, `zstd` → `Zstd`, anything else or a
  list → `Other`.
- `Retry-After` (RFC 9110 §10.2.3): delta-seconds `0..=2^31-1` → `.Some(n)`; HTTP-date form or junk →
  `.None` `[choice]` (the caller's backoff applies instead).
- `WWW-Authenticate` (RFC 9110 §11.6.1): first scheme token — `Basic` / `Bearer` → matching
  `AuthChallenge` with `realm` from the `realm="…"` parameter (empty when absent); other scheme →
  `Other { scheme }`; header absent → `.None`.

**`classify`** — pure mapping of the head (table is normative):

| `head.status` | `Outcome` | On inconsistency |
|---|---|---|
| `200` | `Full { length }` (length = `Length(n)` → `.Some(n)`; `Chunked`/`UntilClose` → `.None`) | — |
| `206` | `Partial { range }` when `content_range` is `.Some(.Bytes { .. })` | `fail MalformedResponse` (a 206 without `Content-Range` is malformed, RFC 9110 §15.3.7) |
| `304` | `NotModified` | — |
| `301`, `302`, `303`, `307`, `308` | `Redirect { location }` when `location` is `.Some` and non-empty | `fail RedirectWithoutLocation` |
| `401` | `AuthRequired { challenge }` when `head.challenge` is `.Some` | `Permanent { status: 401 }` when no challenge |
| `407` | `Permanent { status: 407 }` (no proxy support in v1) | — |
| `416` | `RangeNotSatisfiable { total }` — `total` from `.Unsatisfied { total }`, else `.None` | — |
| `408`, `429`, `500..=599` | `Retry { after_s: head.retry_after_s }` | — |
| any other `2xx`, `3xx`, `4xx` | `Permanent { status }` | — |

**`parse_content_disposition`** — RFC 6266 §4 + RFC 8187: prefer `filename*` (extended value
`charset'lang'pct-encoded`, only `UTF-8` charset; percent-decode; invalid → ignore the parameter); else
`filename` (quoted-string with `\` unescaping, or token). Returns the first usable non-empty value,
trimmed, verbatim otherwise (no path stripping here — `response_filename` sanitises).

**`open`** — resolve host (IPv4/IPv6 literal or DNS via `std.sys.Net`), TCP connect bounded by
`connect_ns`; for `https`, TLS handshake (SNI = host, certificate chain + hostname verification
mandatory, ALPN offers only `http/1.1`, minimum TLS 1.2) bounded by `connect_ns`; write the encoded
request (bounded by `write_ns`); read the head (bounded by `head_ns` and `MAX_HEADER_BYTES`); skip
interim `1xx` heads; return `Response`. `std.sys.IoError` is passed through as-is; timeouts become
`TimedOut { phase }`; TLS failures become `Tls { reason }` and are **never** retried as plaintext.
On any failure the socket is closed before returning.

**`read(c, out, max, idle_ns)`** — append up to `max` body bytes to `out`, return the count. `0` means
clean end of body and keeps returning `0` on later calls. Enforces `idle_ns` between bytes; a timeout
→ `TimedOut { phase: Body }` (the connection is unusable afterwards). Decoding:

- `Length(n)`: exactly `n` bytes then `0`; EOF earlier → `BodyTruncated { expected: n, got }`.
- `Chunked` (RFC 9112 §7.1): `<hex size>[;ext] CRLF <size bytes> CRLF … 0 CRLF trailer-lines CRLF`;
  trailers are read and discarded; malformed size/CRLF → `BadChunk`; EOF mid-chunk → `BodyTruncated`.
- `UntilClose`: `0` on EOF.

**`close(c)`** — consumes the linear `Conn`; closes the socket and any TLS state. Called on every path
(defer in `transfer`), including errors and cancellation.

### 2.4 Failure cases (`fails { E }`)

| Function | `fails` | Raised when | Transfer-layer treatment (§3) |
|---|---|---|---|
| `encode_request` | `ProtoError` | bad/forbidden header, head too large | programming/validation error → job `Error` with `FailCode.Protocol` |
| `parse_head` | `ProtoError` | bad status line/header, limits exceeded, bad Content-Range, unsupported TE | retryable except `UnsupportedTransferCoding` `[choice]`: a persistent malformed server response is retried with backoff until stopped (matches evidence's indefinite retry, engine-segmentation.md:88, 190-191); `UnsupportedTransferCoding` → `Error`/`FailCode.Protocol` |
| `classify` | `ProtoError` | 206 without Content-Range; 3xx without Location | retryable as `parse_head` |
| `open` | `ProtoError`, `std.sys.IoError` | connect/TLS/send/head failures, timeouts | retryable except `Tls` → `FailCode.Network`? see §3.5 mapping: `Tls` is retried (transient network) but never downgraded |
| `read` | `ProtoError`, `std.sys.IoError` | body timeout, premature EOF, bad chunk | rollback to last committed offset and retry (§3.5) |
| `close` | — | — | — |

### 2.5 Invariants

1. One request per `Conn`; `Connection: close`; no pipelining; no retry, redirect-follow or auth logic
   inside this module.
2. An encoded request has exactly one `Host`, at most one `Range` (none when `range` is `.None`), exactly
   one `Accept-Encoding: identity`, and no CR/LF/NUL inside a header value; the encoded head is ≤ 64 KiB.
3. `parse_head` never allocates in proportion to `Content-Length`; parsing buffers are bounded by
   `MAX_HEADER_BYTES`.
4. `read` never returns more than `max`; never returns bytes before verifying the head was parsed; returns
   `0` only at a clean body end; a declared `Content-Length` that is not fully delivered raises
   `BodyTruncated`.
5. Body bytes are delivered verbatim — no content decoding. If `head.content_encoding` is not `Identity`,
   the transfer layer treats the body as non-rangeable and stores it as served (§3.3).
6. HTTPS always verifies the certificate chain and hostname; TLS failure never falls back to HTTP.
7. `classify` maps every status `100..=599` to exactly one `Outcome` (or fails per the table).
8. No log line, error message or `ProtoError` carries a header value of `Authorization`, `Cookie` or
   `Proxy-Authorization`.

### 2.6 Later protocols (extension seam)

v1 ships only `bloodidm.http`. Later modules reuse the same model without changing it:
`bloodidm.ftp` (RFC 959: `USER`/`PASS`/`TYPE`/`PASV`/`REST`/`RETR`; RFC 3659: `SIZE`/`MDTM`, cf.
protocols-and-media.md:49) maps `REST`+`RETR` to the same `ByteRange`/`ContentRange` terms;
`bloodidm.hls` (RFC 8216 media/master playlists) and `bloodidm.dash` (DASH-IF IOP MPD) expand a manifest
into an ordered list of segment URLs, each fetched with `bloodidm.http`, and feed the same `Plan`
(§3) — they are segment sources, not a second transfer engine. `Url.Scheme` gains variants; until a
protocol exists, its scheme is rejected at `download.add` with `E_INVALID_PARAM` (`field: "url"`).
Ponytail: no protocol trait/interface with one implementation in v1.

v1.1 notes carried by this seam (FR-22 – FR-24): an FTP `SIZE` smaller than the bytes received fails
the job with `FailCode.Protocol` (message `"size mismatch"`, FR-22 AC4); HLS picks the highest-
`BANDWIDTH` variant only (no variant input exists); DASH with separate audio needs two outputs — a
v1.0 `Job` has one destination path, so the multi-output job model (output list in the job record,
`.bloodpart` and the `Job` view) is added with the DASH module, not in v1.0.
A segment request that answers 404 fails the job at once with `FailCode.Http` (404 is permanent per
FR-12/§3.3.4 — it is not retried); transient segment failures retry per FR-12, and completed segments
stay cached in the plan (FR-23 AC4).

### 2.7 Test seams

Pure: `encode_request`, `parse_head`, `classify`, `parse_content_disposition`. `open`/`read` are tested
against scripted local TCP fixtures and the `std.sim` network layer (timeouts via `std.sys.Clock.Fixed`
+ `Tasks.Deterministic`).

---

## 3. Segmented transfer engine (`bloodidm.transfer`)

### 3.1 Responsibility

- Drive one Job from its current state to `Complete` or `Stopped`: probe the resource, split it into
  segments, run up to N concurrent ranged connections in one `scope`, grow the connection count, retry
  failed connections with deterministic backoff, pace each job to its speed cap, resume from part files,
  and hand the finished plan to the store for assembly.
- Own the transfer **policy**: redirects, auth outcome, 416 reconciliation, 200-on-ranged fallback,
  resume verdict, retry delays, split thresholds.
- Never touch the queue or the API: it receives a `Job` snapshot, a `Store` handle, a `Control` token and
  a progress `Sink`, and returns one `RunOutcome` (or fails with a typed error the runner maps to
  `FailCode`, §4.3.4).

### 3.2 Types — `bloodidm.transfer`

```blood
namespace bloodidm.transfer

@derive(Copy, Eq, Show)
pub enum SegmentState { Pending, Active, Done }

/// Inclusive [start, end]; end is .None only for the single unknown-length segment.
pub struct Segment {
    pub id: u32
    pub start: u64
    pub end: Option<u64>
    pub done: u64          // committed bytes, 0..=len (invariant)
    pub state: SegmentState
}

pub struct Plan {
    pub total: Option<u64>
    pub ranges_supported: bool
    pub segments: Vec<Segment>
}

@derive(Copy)
pub struct GrowthPolicy {
    pub max_connections: u32        // effective cap: min(job.max_connections, site cap, 16)
    pub interval_ns: u64            // GROWTH_INTERVAL_NS
    pub min_split_remaining: u64    // MIN_SPLIT_REMAINING
}

@derive(Copy)
pub struct RetryPolicy {
    pub connect_timeout_ns: u64
    pub write_timeout_ns: u64
    pub head_timeout_ns: u64
    pub idle_timeout_ns: u64
    pub slow_idle_timeout_ns: u64
    pub failures_before_slow_idle: u32
    pub base_delay_ns: u64
    pub max_delay_ns: u64
    pub max_retry_after_ns: u64
    pub max_redirects: u32
}

pub struct RunConfig {
    pub growth: GrowthPolicy
    pub retry: RetryPolicy
    pub global_speed_cap_bps: Option<u64>
}

/// Created in the runner's scope; `stop` is cancelled to pause, cancel, stop-queue or enforce quota.
pub struct Control { pub stop: std.tasks.CancelToken }

@derive(Copy)
pub struct Progress {
    pub job: JobId
    pub state: JobState
    pub downloaded: u64
    pub total: Option<u64>
    pub connections: u32       // active connections right now
    pub rate_bps: u64          // bytes committed in the trailing 1 s, 0 when idle
}

@derive(Copy, Eq, Show)
pub enum ResumeVerdict { Resume, Restart, RestartSingle }

pub enum RunOutcome {
    Complete { total: Option<u64> }
    Stopped { committed: u64 }
}

pub enum EngineError {
    PermanentHttp { status: u16 }
    AuthRequired
    NoSpace { needed: u64, free: u64 }
    FinalSizeMismatch { expected: u64, actual: u64 }
}

/// Opaque leaky-bucket state, one entry per job (see pace).
pub struct Limiter { }
```

### 3.3 Functions — `bloodidm.transfer`

```blood
pub fn plan_new(total: Option<u64>, ranges_supported: bool) -> Plan
pub fn split_candidate(p: Plan, min_split_remaining: u64) -> Option<u32>
pub fn grow(p: Plan, new_id: u32, min_split_remaining: u64) -> Option<(Plan, u32)>
pub fn can_grow(p: Plan, active: u32, since_last_growth_ns: u64, g: GrowthPolicy) -> bool
pub fn total_done(p: Plan) -> u64
pub fn Segment.len(s: Segment) -> Option<u64>
pub fn retry_delay_ns(failures: u32, retry_after_s: Option<u64>, p: RetryPolicy) -> u64
pub fn effective_cap_bps(job_cap: Option<u64>, global_cap: Option<u64>) -> Option<u64>
pub fn Limiter.new(global_cap_bps: Option<u64>) -> Limiter
pub fn Limiter.pace(mut l: Limiter, job: JobId, job_cap_bps: Option<u64>, bytes: u64, now_ns: u64) -> u64
pub fn resume_verdict(stored: Job, probe: ResponseHead, prefix_matches: Option<bool>) -> ResumeVerdict

pub fn run(
    job: Job,
    cfg: RunConfig,
    ctl: Control,
    store: Store,
    move progress: std.sync.Sink<Progress>,
) -> RunOutcome
    needs { std.sys.Net, std.sys.Fs, std.sys.Clock, std.tasks.Tasks }
    fails { ProtoError, StoreError, std.sys.IoError, EngineError }
```

#### 3.3.1 Planning and growth (pure)

| Function | Behaviour |
|---|---|
| `plan_new` | `ranges_supported && total == .Some(n)` and `n > 0` → one `Pending` segment `{ id: 0, start: 0, end: .Some(n-1), done: 0 }`, `ranges_supported: true`. `total == .Some(0)` → **zero segments**, `ranges_supported` as given. Otherwise (unknown length, no range support, or `ranges_supported` false) → one segment `{ id: 0, start: 0, end: total.map(\|n\| n - 1), done: 0 }`, `ranges_supported: false`. Matches the observed start "1 connection, 1 chunk covering `[0, size-1]`" (engine-segmentation.md:16-18). |
| `Segment.len` | `.Some(end - start + 1)` when `end` is `.Some`; `.None` when open-ended. |
| `total_done` | Σ `done` over segments (0 for empty plan). |
| `split_candidate` | Segments with `end` `.Some`, `remaining = len - done >= 2 * min_split_remaining`; returns the id of the one with the largest `remaining` (tie: lowest id); `.None` if none. |
| `grow(p, new_id, min_split_remaining)` | Uses `split_candidate`; `cur = start + done`, `remaining = end + 1 - cur`, `split_at = cur + remaining / 2`. Original segment keeps `id`, `start`, `done`, and `end` becomes `split_at - 1`; new segment `{ id: new_id, start: split_at, end: old_end, done: 0, state: Pending }` is appended. Returns `(plan, new_id)`. `.None` when no candidate. The new segment starts at 0 progress and gets the tail of the remaining range — the observed "new slots start at 0 progress and get the remaining range" (engine-segmentation.md:19-24) — and its `done = 0` means the first request starts at `split_at`. |
| `can_grow` | `active < g.max_connections && since_last_growth_ns > g.interval_ns && split_candidate(p, g.min_split_remaining) is .Some(_)`. Time gate `> 1 s` is the observed growth gate (engine-segmentation.md:22-23). `[choice]`: target stays `min(max, active + 1)` per split; the evidence's "2× active" doubling bound is reached by repeated splits on successive ticks and needs no separate counter. The product's 2→3→4→6→8 ladder and 85 % gate are not adopted (evidence open questions, engine-segmentation.md:181-186). |
| `retry_delay_ns` | `failures` is the 1-based count of consecutive failures of this connection: `exp = min(failures - 1, 16)`; `backoff = min(p.base_delay_ns << exp, p.max_delay_ns)` (saturating); `ra = min((retry_after_s ?? 0) * 1_000_000_000, p.max_retry_after_ns)` (saturating); result `min(max(backoff, ra), p.max_retry_after_ns)`. With defaults: 1→1 s, 2→2 s, 3→4 s … 7+→60 s; `Retry-After: 5` at failure 1 → 5 s; `Retry-After: 600` → 300 s. RFC 9110 §10.2.3, §9.2.2 (GET is idempotent, safe to retry). `[choice]`: the evidence found no uniform backoff (engine-segmentation.md:86-88). |
| `effective_cap_bps` | Leave-one-out minimum: both `.Some` → `.Some(min(a, b))`; one `.Some` → that; both `.None` → `.None`. A cap is always ≥ 1 (validated at the API). The global cap is a **per-job ceiling, not a shared pool**: three jobs under a 512 000 B/s global cap may together reach 3 × 512 000 B/s, and pausing one changes no other job's pacing (FR-13). |
| `Limiter.new` | Builds the bucket table with the global cap. |
| `Limiter.pace` | Consumes `bytes` from job `job`'s budget at rate `effective_cap_bps(job_cap_bps, global_cap_bps)`, given `now_ns`; returns the nanoseconds the caller must wait **before** the next read of `bytes` (0 when uncapped or within budget). Per-job virtual clock: `t[job] = max(t[job], now_ns) + bytes * 1_000_000_000 / cap`; return `max(0, t[job] - now_ns)`. Initial budget: one `READ_CHUNK_BYTES` of credit (burst ≤ one chunk). Pure in `(l, job, caps, bytes, now_ns)` so tests pin the clock. `[choice]`: evidence only shows the limiter config (engine-segmentation.md:112-114), not the enforcement point. |
| `resume_verdict` | See §3.3.3 rules 1–7. Pure. |

#### 3.3.2 `run` — fresh start

1. **Resume or fresh:** `store.load_resume(job.id)` returns `.Some(record)` when a `job.bloodpart` with
   parts exists → resume path (§3.3.3). Otherwise fresh.
2. **Probe:** send `Request { url: job.url, range: .None, headers: job.headers, user_agent: .None }`
   through the outcome loop (§3.3.4). The probe request carries **no** `Range` header.
3. **`Full { length }` (200):**
   - `job.total_size = length`; `ranges_supported = length.is_some() && length > 0 && head.range_support is .Yes && head.content_encoding is .Identity && head.framing is .Length(_)`.
   - `Plan = plan_new(total, ranges_supported)`.
   - This probe connection's body is the first connection: it streams into segment 0 (starting at offset
     0). The first-response resolution of step 6 runs first; if `length == Some(0)` there are no
     segments: transition `Connecting → Complete`, create the empty destination file (assembly of an
     empty plan), emit progress, return `Complete`.
4. **`Partial { range }` on a probe** (server answered 206 to a rangeless GET): accept only
   `Bytes { first: 0, .. }`; treat as `Full` with `total = range.total`, and stream this body from 0 as
   segment 0; `ranges_supported` needs `total.is_some()` as above. Any other `first` →
   `ProtoError.MalformedResponse` (probe retry).
5. **Encoding guard:** if `head.content_encoding` is not `.Identity`, force the single-stream plan
   (`plan_new(total, false)`), stream the body verbatim as served (no decoding), store it as the file.
6. **First-response resolution:**
   - `job.filename = response_filename(parse_content_disposition(head.content_disposition), job.suggested_filename, job.url)` when `job.filename` is `.None`. Set **before** the first part byte is written; a later response (child connection, redirect) never changes it.
   - `job.validator = Validator { etag: head.etag, last_modified: head.last_modified }`;
     `job.ranges_supported`, `job.total_size` as above; `job.state` moves `Connecting → Downloading` (or
     `Connecting → Complete` for the zero-length file of step 3).
   - Persist the resume record with `store.save_resume`.
7. **Downloading** follows §3.3.5.

#### 3.3.3 `run` — resume path

1. **Resume probe:** `Request` with `range: Some(ByteRange { start: 0, end: .Some(0) })`
   (`Range: bytes=0-0`), same headers. Runs through the outcome loop (§3.3.4).
2. **Probe outcomes:**
   - `Partial { range: Bytes { first: 0, total, .. } }` → close the probe connection (the 1 body byte is
     discarded). `prefix_matches` is computed only when **neither** the stored validator nor the probe
     has an `ETag` or `Last-Modified`: if a segment covers offset 0 with `done >= PREFIX_FINGERPRINT_BYTES`,
     fetch `Range: bytes=0-2047` on a second connection, read exactly 2048 bytes, compare with the first
     2048 bytes of the part file of the segment containing offset 0 → `.Some(true/false)`; otherwise
     `.None`. Then `resume_verdict(stored_job, probe_head, prefix_matches)`.
   - `Full { length }` (server ignored the range) → `RestartSingle`; this connection can straight away
     stream the body from 0 as the single segment if the plan is reset to `plan_new(length, false)`.
   - `RangeNotSatisfiable { total }` → `total == .Some(0)` means the resource is now empty → delete
     parts, complete empty; otherwise `Restart` (or `RestartSingle` when `ranges_supported` is false).
   - `NotModified` / `Permanent` / `Retry` → per §3.3.4.
3. **Verdict execution:**
   - `Resume`: state `Assembling` while validating → then `Downloading`. `store.load_resume` has already
     clamped each segment's `done` to `min(recorded done, part length)` (ADR 0002:29-30). Segments with
     `done == len` (or `done` equal to the open-ended part length for an unknown-length single stream) are
     set `Done`; the rest `Pending`. If every segment is `Done` → assembly (§3.3.6). `job.next_segment_id`
     is restored to `max(id) + 1`.
   - `Restart`: `store.clear_parts(job.id)`; restart validation state → `Downloading`; probe again for
     plan data (the fresh-start probe rules of §3.3.2 steps 2–6, same connection flow).
   - `RestartSingle`: `store.clear_parts`; `Plan = plan_new(probe total, false)`; single connection from
     offset 0; `ranges_supported = false`; effective max connections 1 for this run.
4. **Verdict rules** (`resume_verdict`, pure):
   1. Stored `total_size == .Some(n)` and probe total `== .Some(t)` with `n != t` → `Restart`.
   2. Stored and probe both have `etag` and they differ → `Restart`.
   3. Else stored and probe both have `last_modified` and they differ → `Restart`.
   4. `prefix_matches == .Some(false)` → `Restart`.
   5. Probe `range_support is .No` → `RestartSingle`.
   6. Stored `total_size is .None` → `RestartSingle` `[choice]` (an unknown-length stream has no valid
      ranged resume point).
   7. Otherwise → `Resume`.
   Rationale: validators are advisory in the reference product (engine-segmentation.md:51-58, 154-156);
   we use the validator when present and otherwise fall back to the 2048-byte prefix fingerprint
   (engine-segmentation.md:103-107). A mismatch restarts; nothing is half-trusted (ADR 0002:34-38).

#### 3.3.4 Outcome loop (shared by probe and every connection attempt)

One connection attempt = `http.open` → `http.classify` → act on `Outcome`. Rules:

| Outcome / error | Action |
|---|---|
| `Partial`, `Full` for the expected request | proceed to body reading; reset `failures = 0` |
| `Redirect { location }` | `hop += 1`; `hop > max_redirects` → fail `ProtoError.TooManyRedirects { max }` (terminal, `FailCode.Protocol`). `url.resolve(current, location)`; resolve error → `ProtoError.MalformedResponse` (retryable). If `(scheme, host, port)` differs from the previous origin → drop `Authorization` and `Cookie` headers for this run. Set `job.url` to the resolved URL and re-issue the same range on a fresh connection (max redirect chain is per attempt). Evidence: redirects replace the location (engine-segmentation.md:69-71; protocols-and-media.md:33; RFC 9110 §15.4). |
| `AuthRequired { .. }` | fail `EngineError.AuthRequired` (terminal → job `Error`, `FailCode.Auth`). v1 passes `Authorization` from the request headers through unchanged and never performs challenge-response (Digest/NTLM deferred). |
| `NotModified` | only valid after a conditional request, which v1 does not send → `ProtoError.MalformedResponse` (retryable). |
| `Retry { after_s }` | connection failure with `retry_after_s` (§3.3.5) |
| `Permanent { status }` | fail `EngineError.PermanentHttp { status }` (terminal) — e.g. 403/404/410 |
| `RangeNotSatisfiable { total }` on a ranged request | §3.3.5 step 7 (416 reconciliation) |
| `Full` on a ranged request with intended `start > 0` | the server ignored `Range`: `store.clear_parts`, plan := `plan_new(Full.length, false)`, `ranges_supported = false`, effective max := 1, and stream this connection's body from byte 0 as the single segment. Evidence: non-206 at non-zero start resets to 0 as a single connection (engine-segmentation.md:63-66, 148-150). |
| `Full` on a ranged request with intended `start == 0` | the server ignored the end bound: adopt the body from 0 as the single stream (same reset as above, total from `length`). |
| `Partial` with `range.first != intended start` | `ProtoError.MalformedResponse` → connection failure |
| `ProtoError` other than `TooManyRedirects` | connection failure (retry, §3.3.5) |
| `std.sys.IoError` | connection failure (retry) |

`TooManyRedirects` is the only terminal `ProtoError`; every other `ProtoError` is transient and retried
under the backoff policy until the job is stopped `[choice]` (the product retries indefinitely;
evidence open question engine-segmentation.md:190-191).

#### 3.3.5 Connection tasks, growth, retry, stop, pacing

- **Scope:** `run` opens `scope(max_concurrency = growth.max_connections)`; every connection task is a
  `fork`; a finished segment sends `SegmentDone { id }` on a `std.sync.Channel<ConnEvent>`; retries stay
  inside the connection task (step 6). The coordinator loop uses `events.recv_timeout(250 ms)`. The
  scope is joined before `run` returns — no task outlives the call.
- **Connection task (one segment):**
  1. `next = seg.start + seg.done`; build the request: fresh probe connection if it is segment 0 of a
     fresh start, else `Request { url: job.url, range: .Some(ByteRange { start: next, end: seg.end }), headers: job.headers, user_agent: .None }`. `next > seg.start` only after a failure or split.
  2. Outcome loop (§3.3.4) until `Partial`/`Full` is accepted.
  3. Read loop: before each read `wait = limiter.pace(job.id, job.speed_cap_bps, READ_CHUNK_BYTES, now_ns)`; if `wait > 0`, sleep with `ctl.stop.wait_timeout(wait)` (cancelled → stop). Read at most
     `READ_CHUNK_BYTES` with `http.read(conn, buf, max, idle_ns)` where `idle_ns = slow_idle_timeout_ns` once `failures > failures_before_slow_idle`, else `idle_timeout_ns` (evidence
     engine-segmentation.md:74-79). Cancellation is also checked between reads; reads are polled so a
     stop takes effect within 250 ms.
  4. After `read` returns `n > 0`: `store.append_part(job.id, seg.id, bytes[..n])`; on success
     `seg.done += n`; if the write fails or only partially lands → `store.truncate_part(job.id, seg.id, prev_len)`
     and treat the attempt as a connection failure (evidence engine-segmentation.md:132-133). If the
     read fails, the buffer is simply dropped (rollback of uncommitted bytes, engine-segmentation.md:78-79).
  5. Segment complete when `done == len` (or `read == 0` on an open-ended segment); send `SegmentDone`.
     If `read == 0` before `len` → `ProtoError.BodyTruncated` → connection failure.
  6. **Connection failure:** close `conn`; `failures += 1`; `delay = retry_delay_ns(failures, retry_after_s,
     retry)`; sleep via `ctl.stop.wait_timeout(delay)`; on wake retry from `seg.start + seg.done`
     (committed bytes are kept; evidence: retry restarts from last committed offset,
     engine-segmentation.md:157-159). `failures` resets to 0 as soon as a response head is accepted
     (`Partial`/`Full`), so backoff applies only to consecutive failures.
  7. **416 reconciliation:** `RangeNotSatisfiable { total }` where `total == .Some(t)` and `plan.total != .Some(t)`:
     - `t == 0` → mark the plan empty (zero segments) and finish as complete-empty.
     - else clip the plan to `[0, t)`: drop segments with `start >= t`, set `end = t - 1` for a segment
       with `end >= t`; `job.total_size = .Some(t)`; if all segments are `Done` → assemble; otherwise
       continue (the connection retries from `start + done`).
     - If `total == .None` or `t == plan.total` (the server contradicts a consistent plan): connection
       failure; after 3 such failures on the same segment, fail `EngineError.PermanentHttp { status: 416 }`.
- **Coordinator:**
  - Treatment of `SegmentDone { id }`: mark `Done`; the slot is free; if `active < max` and
    `split_candidate` exists → `grow(plan, job.next_segment_id, min_split)` and fork a connection for the new
    segment immediately (no interval gate) — evidence: a finishing connection immediately picks up more
    work (engine-segmentation.md:30-33). `since_last_growth = now`.
  - On the 250 ms tick: if `can_grow(plan, active, now - since_last_growth, growth)` → `grow` + fork;
    `since_last_growth = now`. Emit `Progress` at most every `PROGRESS_INTERVAL_NS`; call
    `store.save_resume` at most every `STATE_SAVE_INTERVAL_NS` while bytes are landing and on every state
    or segment-set change (ADR 0002:31-33).
  - Stop: `ctl.stop.is_cancelled()` → tell connection tasks to stop (they observe the same token), join
    them through the scope, emit a final `Progress` with the current state, return
    `Stopped { committed: total_done(plan) }`. Committed bytes stay in the part files; the state file
    records the segment table so a later run resumes. **Pause bound (FR-15 AC2):** the state becomes
    `Paused` within 250 ms plus at most one in-flight chunk write (`≤ READ_CHUNK_BYTES` = 64 KiB); after
    that no byte is read or written. A stop while a retry delay is pending takes effect at once
    (`CancelToken.wait_timeout` wakes immediately; FR-12 AC4).
- **Pacing:** each job has one `Limiter` entry; the per-job rate is `effective_cap_bps(job.speed_cap_bps,
  cfg.global_speed_cap_bps)`. `Limiter.pace` is called for every read; with no cap it returns 0 and no
  sleep happens.
- **Rate:** `Progress.rate_bps` = bytes committed by this job in the trailing 1 000 ms window divided by
  1 s (integer), 0 when no connection has committed in that window.

#### 3.3.6 Completion and assembly

1. All segments `Done` (or empty plan) → `job.state` moves to `Assembling` (transition §1.5).
2. Known total: Σ `done` must equal `total`, else fail `EngineError.FinalSizeMismatch { expected, actual }`.
   Unknown total: the single open-ended segment ends at EOF; complete with `total = .None`.
3. `store.assemble(store, ResumeRecord { … })` (§5.3.5): verifies part sizes, concatenates parts in
   ascending `start` order into a staging file next to the destination, fsyncs, atomically renames to
   `dest_path`, and removes the parts and `job.bloodpart` (ADR 0002:36-38; evidence
   engine-segmentation.md:124-129). No whole-file hash is required (the product has none; evidence
   engine-segmentation.md:134-138); size consistency is enforced by the segment tiling and the final
   size check. The record carries the final `filename`, `dest_dir`, `total_size`, segments and `state = Assembling`.
4. Emit final `Progress { state: Complete }`, close the progress sink, return `Complete { total }`.

#### 3.3.7 Disk-space preflight

Runs **before any part byte is written and before any part file or `<temp>/<job-id>/` folder is
created**: a fresh job fails before creating anything; a resumed job keeps its existing parts untouched.
With `total` known, the bytes required at that moment are:

- temp volume only (destination on another volume): `total - total_done`;
- destination volume when it differs from the temp volume: `total` (the staging copy);
- temp and destination on the **same** volume: `total - total_done` when the plan is a single segment
  (the fast-path rename of §5.3.5 step 5 copies nothing), else `2 * total - total_done` (parts plus the
  staging copy share the volume).

If `bloodidm.os.free_space` is short on any required volume → `fail EngineError.NoSpace { needed, free }`.
The destination-volume check is repeated before assembly (skip it when the single-segment rename
applies). Unknown totals skip preflight and rely on write errors (mapped to `NoSpace` when
`std.sys.IoError.kind` names `NoSpace`, else `FailCode.Storage`). Evidence: free-space preflight and
disk-full errors (engine-segmentation.md:124-132); FR-14 AC3/AC5.

### 3.4 Failure cases (`fails { E }`)

| Source | Error | Treatment | `FailCode` (runner mapping, §4.3.4) |
|---|---|---|---|
| protocol (transient) | `ProtoError` except `TooManyRedirects` | retried with backoff | — (job stays Connecting/Downloading) |
| protocol | `ProtoError.TooManyRedirects`, `UnsupportedTransferCoding` | terminal | `Protocol` |
| HTTP status | `EngineError.PermanentHttp { status }` (4xx other than 408/416/429; 407; 3xx outside the redirect set; 416 after 3 bad attempts) | terminal | `Http` (detail = status) |
| HTTP auth | `EngineError.AuthRequired` (401) | terminal | `Auth` |
| space | `EngineError.NoSpace { needed, free }` | terminal; parts kept | `NoSpace` |
| integrity | `EngineError.FinalSizeMismatch { expected, actual }` | terminal; parts kept | `Protocol` |
| storage | `StoreError`, `std.sys.IoError` from the store or disk writes | terminal; parts kept (if possible) | `Storage` |
| redirect URL | `url.resolve` failure | converted to `ProtoError.MalformedResponse` (retryable) | — |
| cancellation | `ctl.stop` | not an error: `Stopped { committed }` | — |

`progress` sink is closed on every return path (including failure) before `run` returns.

### 3.5 Invariants

1. **Tiling.** When `total` is `.Some(n)`: segments are non-empty, pairwise disjoint, and exactly cover
   `[0, n)` (`Σ len == n`); when `total` is `.None`: exactly one segment with `end == .None` and
   `start == 0`. `grow`, 416 clipping, split and resume all preserve tiling.
2. **Ids.** Segment ids are unique within a job and never reused (new id = `job.next_segment_id`); the
   part file is `part-<id>`.
3. **Connections.** `1 <= active <= effective max <= MAX_CONNECTIONS (16)` while downloading; `active == 0`
   only when complete, stopped or failed. Every active segment has at most one connection.
4. **Commit accounting.** `done <= len`; `done == part file length` after each commit; a failed read
   commits nothing; a failed/partial write truncates the part back to the previous committed length.
   No byte is committed twice or counted in two segments.
5. **Resume.** The first request for a resumed segment starts at `start + done`; committed bytes are never
   re-fetched except after an explicit `Restart`/`RestartSingle` verdict.
6. **Range-ignore fallback.** A `200` answering a request intended for `start > 0` ⇒ parts cleared, plan
   replaced by one single-stream segment from 0, `ranges_supported = false`, effective max = 1 for the
   rest of the run.
7. **No Range without support.** `ranges_supported == false` ⇒ no `Range` header is ever sent and the
   effective max connections is 1.
8. **Completion.** `Complete` with known total ⇒ Σ part sizes == total == final file size; with unknown
   total ⇒ the file is exactly the until-close body. The destination path is only ever written by
   assembly's atomic rename.
9. **Retry.** Every retry is preceded by `retry_delay_ns(...)`; no retry without a delay ≥ `base_delay_ns`;
   `Retry-After` larger than backoff wins up to `max_retry_after_ns`.
10. **Pacing.** With effective cap `C = effective_cap_bps(job, global)`, a job commits at most
    `C * 1 s + READ_CHUNK_BYTES` in any 1 s interval after its first read. The global cap applies to each
    job on its own (no shared bucket; N capped jobs may reach N × global, FR-13).
11. **No leaks / no detached work.** Every `Conn` is closed (linear), every fork is joined by the scope,
    the progress sink is closed, and the state file is saved before `run` returns.
12. **Redirect safety.** `job.url` changes only via `url.resolve`; crossing origin drops `Authorization`
    and `Cookie` for the remainder of the run; per-attempt redirect chain never exceeds `max_redirects`.
13. **Single response resolution.** `filename` and `validator` are fixed from the first accepted 200/206
    head and never changed afterwards in the job's life.

### 3.6 Test seams

Pure: `plan_new`, `split_candidate`, `grow`, `can_grow`, `total_done`, `Segment.len`, `retry_delay_ns`,
`effective_cap_bps`, `Limiter.pace` (explicit `now_ns`), `resume_verdict`. `run` is exercised against a
scripted fixture HTTP server (Range/200/206/416/redirect/retry/chunked cases) plus `std.test.TempDir`,
`std.sys.Clock.Fixed`, `std.tasks.Tasks.Deterministic`; the PD gate scenario ("1 GB HTTPS, 16 parts,
resume mid-transfer, pause/resume, speed cap holds", AGENT.md:107-109) is the integration check.

**Progress seam (FR-37 AC2).** The engine's Progress stream is the `move progress: Sink<Progress>`
parameter of `transfer.run` (§3.3): `transfer.run` sends one `Progress` on every state change and at
most every `PROGRESS_INTERVAL_NS` (250 ms) while bytes land, with `downloaded = Σ done`, `connections`
and `rate_bps`; its monitor folds each item with `apply_progress` under the registry lock, so
`job.list` / `job.details` (which read the registry) never return a value older than the last sent
item. Tests capture the stream with `std.sync.Channel<Progress>.sink()` and a fixed clock
(`std.sys.Clock.Fixed`, `Tasks.Deterministic`): while bytes are landing, polling at 10 Hz sees ≥ 4
distinct `bytesDone` values per second and never a decreasing value.

---

## 4. Queue, scheduler and limits (`bloodidm.queue`)

### 4.1 Responsibility

- Own the `Registry`: every Job, every queue (ordered membership, concurrency, schedule, active flag),
  categories, global settings, the rolling traffic meter and the in-memory media table.
- Serialize state changes (add / pause / resume / cancel / remove / queue and category edits / settings)
  behind one mutex so the API and the runner never race.
- Pump eligible jobs under per-queue concurrency, resume policy and quota; run the 30 s scheduler tick;
  hold the runner loop that starts `transfer.run` tasks, applies `Progress` and `RunRecord` events, and
  persists index changes.

### 4.2 Types — `bloodidm.queue`

```blood
namespace bloodidm.queue

@derive(Copy, Eq, Show)
pub struct Date { pub year: u16, pub month: u8, pub day: u8 }

@derive(Copy, Eq, Show)
pub enum Trigger { Start, Stop }

/// Duplicate-fire guard: the `now_key` (unix minute) of the last Start and Stop fired per queue.
@derive(Copy)
pub struct FireLog { pub start_key: Option<u64>, pub stop_key: Option<u64> }

pub struct Schedule {
    pub start_enabled: bool
    pub stop_enabled: bool
    pub start_minute: u16          // 0..=1439 local time; default 1380 (23:00)
    pub stop_minute: u16           // default 450 (07:30)
    pub days: u8                   // bit 0 = Monday .. bit 6 = Sunday; default 0x7f (every day)
    pub one_time: Option<Date>     // .Some(d) → one-time start on date d (days mask ignored)
    pub repeat_minutes: u32        // 0 = off; else repeat Start every N minutes after start_minute
    pub retry_cap: Option<u32>     // .None = auto-retry a failed job indefinitely
}

pub struct Queue {
    pub id: QueueId
    pub name: str
    pub items: Vec<JobId>          // ordered; never contains Complete/Cancelled jobs
    pub concurrency: u32           // 1..=10; default 1
    pub active: bool               // pump started
    pub schedule: Schedule
}

pub struct Category {
    pub name: str                  // 1..=64 chars, case-insensitive unique
    pub folder: str                // absolute directory
    pub extensions: Vec<str>       // lowercase, no leading dot; empty = no extension rule
    pub sites: Vec<str>            // host patterns: exact host or "*.suffix"; empty = any site
    pub builtin: bool              // seeded category; cannot be removed
}

pub struct SiteCap { pub site: str, pub max_connections: u32 }

pub struct Quota { pub enabled: bool, pub megabytes: u64, pub window_hours: u16 }

pub struct QuotaMeter {
    pub window_minutes: u64        // window_hours * 60; bytes.len() = window_minutes + 1
    pub head_minute: u64           // unix minute of the most recently added bucket
    pub bytes: Vec<u64>            // ring: slot i holds minute k with k % len == i
}

pub struct Settings {
    pub max_connections: u32       // default 8, validated 1..=16
    pub speed_cap_bps: Option<u64> // default .None
    pub temp_dir: str              // default <data_dir>\tmp
    pub per_site_caps: Vec<SiteCap>
    pub quota: Quota
    pub capture_file_types: Vec<str>
    pub capture_excluded_sites: Vec<str>
}

pub struct MediaEntry {
    pub url: str
    pub page_url: str
    pub kind: str                  // "video" | "audio" | "hls" | "dash"
    pub title: Option<str>
    pub mime: Option<str>
    pub size: Option<u64>
    pub headers: Vec<Header>
    pub cookies: Vec<Cookie>
}

/// In-memory only (nmh-protocol.md §6.6); never persisted.
pub struct MediaTable { }

pub struct RunSlot { pub job: JobId, pub stop: std.tasks.CancelToken }

pub struct Registry {
    pub jobs: Vec<Job>
    pub queues: Vec<Queue>
    pub categories: Vec<Category>
    pub settings: Settings
    pub meter: QuotaMeter
    pub fire_logs: Vec<(QueueId, FireLog)>
    pub media: MediaTable
    pub runs: Vec<RunSlot>         // jobs with a live run task
    pub next_job_id: u64           // starts at 1, monotonic, persisted
    pub next_queue_id: u32         // starts at 2 (1 = Main), persisted
}

@derive(Copy, Eq, Show)
pub enum OutcomeTag { Complete, Stopped, Failed }

@derive(Copy)
pub struct RunRecord {
    pub job: JobId
    pub outcome: OutcomeTag
    pub fail: FailCode             // valid when outcome is .Failed
    pub detail: u16                // HTTP status, or 0
}

@derive(Copy)
pub enum RecordEffect { None, DeleteParts { job: JobId } }

@derive(Copy, Eq, Show)
pub enum RunnerEvent { Wake, Record(RunRecord), Shutdown }

pub struct BootConfig {
    pub data_dir: str              // %LOCALAPPDATA%\BloodIDM
    pub downloads_dir: str
    pub temp_dir: Option<str>      // .None → saved setting, else <data_dir>\tmp
}

/// Opaque engine handle: shared registry (Shared<Mutex<Registry>>), runner wake sink, store handle.
pub struct EngineHandle { }

/// boot found a live engine: the descriptor is valid, its pid is alive and `ping` answered (§4.3, FR-31).
pub struct AlreadyRunning { pub pid: u32 }
```

### 4.3 Functions — `bloodidm.queue`

Failure type: `ApiError` (declared in §6.3: `InvalidParam { field }`, `TooLarge { field, limit }`,
`NotFound { field }`, `Duplicate { job_id }`, `BadState { state }`, `Internal`). Queue functions reuse it
so the whole engine has one logical-error vocabulary; the API layer turns it into the wire body.

```blood
// lifecycle
pub fn boot(cfg: BootConfig) -> EngineHandle needs { std.sys.Fs, std.sys.Net, std.sys.Clock, bloodidm.os } fails { AlreadyRunning, StoreError, std.sys.IoError }
pub fn run_engine(h: EngineHandle, ctl: Control) -> () needs { std.sys.Net, std.sys.Fs, std.sys.Clock, std.tasks.Tasks } fails { StoreError, std.sys.IoError }
pub fn EngineHandle.wake(h: EngineHandle) -> ()

// jobs
pub fn add_job(mut reg: Registry, spec: DownloadSpec, now_s: u64) -> Job fails { ApiError }
pub fn batch_add(mut reg: Registry, specs: Vec<DownloadSpec>, now_s: u64) -> Vec<BatchItem>
pub fn job_status(reg: Registry, id: JobId) -> Job fails { ApiError }
pub fn job_list(reg: Registry, queue: Option<str>, state: Option<str>) -> Vec<Job>
pub fn pause(mut reg: Registry, id: JobId, now_s: u64) -> Job fails { ApiError } needs { std.tasks.Tasks }
pub fn resume(mut reg: Registry, id: JobId, now_s: u64) -> Job fails { ApiError }
pub fn cancel(mut reg: Registry, id: JobId, now_s: u64) -> Job fails { ApiError } needs { std.tasks.Tasks }
pub fn set_limits(mut reg: Registry, id: JobId, speed_cap_bps: Option<u64>, max_connections: Option<u32>, now_s: u64) -> Job fails { ApiError }
pub fn remove_job(mut reg: Registry, id: JobId, delete_file: bool, store: Store) -> () fails { ApiError, StoreError, std.sys.IoError }

// queues
pub fn queue_list(reg: Registry) -> Vec<Queue>
pub fn queue_create(mut reg: Registry, name: str) -> Queue fails { ApiError }
pub fn queue_remove(mut reg: Registry, name: str, now_s: u64) -> () fails { ApiError }
pub fn queue_start(mut reg: Registry, name: str, now_s: u64) -> Queue fails { ApiError }
pub fn queue_stop(mut reg: Registry, name: str, now_s: u64) -> Queue fails { ApiError } needs { std.tasks.Tasks }
pub fn queue_add_job(mut reg: Registry, queue: str, id: JobId, now_s: u64) -> Job fails { ApiError }
pub fn queue_remove_job(mut reg: Registry, queue: str, id: JobId, now_s: u64) -> Job fails { ApiError }
pub fn queue_set_concurrency(mut reg: Registry, queue: str, concurrency: u32) -> Queue fails { ApiError }
pub fn queue_set_schedule(mut reg: Registry, queue: str, s: Schedule) -> Queue fails { ApiError }

// categories
pub fn category_list(reg: Registry) -> Vec<Category>
pub fn category_add(mut reg: Registry, name: str, folder: str, extensions: Vec<str>, sites: Vec<str>) -> Category fails { ApiError }
pub fn category_update(mut reg: Registry, name: str, folder: Option<str>, extensions: Option<Vec<str>>, sites: Option<Vec<str>>) -> Category fails { ApiError }
pub fn category_remove(mut reg: Registry, name: str) -> () fails { ApiError }
pub fn assign_category(cats: Vec<Category>, url: Url, hint: Option<str>) -> str

// settings and media
pub fn settings_get(reg: Registry, keys: Option<Vec<str>>) -> Vec<(str, str)> fails { ApiError }
pub fn settings_set(mut reg: Registry, values: Vec<(str, str)>, now_s: u64) -> Vec<(str, str)> fails { ApiError }
pub fn quota_status(reg: Registry, now_s: u64) -> QuotaView
pub fn MediaTable.found(mut t: MediaTable, e: MediaEntry) -> str

// scheduling, quota arithmetic, pumping, record folding
pub fn due(s: Schedule, day: u8, minute: u16, date: Date, now_key: u64, log: FireLog) -> Option<Trigger>
pub fn QuotaMeter.new(window_hours: u16, now_min: u64) -> QuotaMeter
pub fn QuotaMeter.add(mut m: QuotaMeter, now_min: u64, n: u64) -> ()
pub fn QuotaMeter.used(m: QuotaMeter, now_min: u64) -> u64
pub fn QuotaMeter.exceeded(m: QuotaMeter, now_min: u64, q: Quota) -> bool
pub fn pump(mut reg: Registry, now_s: u64) -> Vec<JobId>
pub fn record(mut reg: Registry, rec: RunRecord, now_s: u64) -> RecordEffect
pub fn apply_progress(mut reg: Registry, p: Progress, now_s: u64) -> ()
pub fn enforce_quota(mut reg: Registry, now_s: u64) -> () needs { std.tasks.Tasks }
pub fn effective_max_connections(reg: Registry, job: Job) -> u32
pub fn fail_message(code: FailCode, detail: u16) -> str
```

```blood
pub enum BatchItem {
    Ok { id: JobId }
    Err { code: str, message: str }
}
```

| Function | Behaviour |
|---|---|
| `boot` | **Single instance first (FR-31, FRD §5 #7):** read `<data_dir>/api.json`; if it is a valid descriptor (`version` 1, port 1–65535, 64-hex token) and its `pid` is alive (OS process check via `bloodidm.os`) and a loopback `ping` to it with that token answers within 1 s → `fail AlreadyRunning { pid }` — no port is bound, no file is written, `state.json` is not touched. A stale descriptor (missing, invalid, dead pid or no answer) is ignored and later replaced by `serve`. `main` maps `AlreadyRunning { pid }` to: one line `Blood IDM is already running (pid <pid>)` + newline on **stderr**, empty stdout, exit status `EXIT_ALREADY_RUNNING` (3). **Load:** resolve `data_dir` / `downloads_dir` / `temp_root`; read `state.json` (`Store.read_state`); a corrupt or unsupported-version index is quarantined (`state.json.corrupt-<unix>`, log line `quarantined <path> -> <new-path>`) and the engine continues with defaults. Seed defaults on first boot (§4.4, §4.5). A `settings` key that is simply absent is filled with its catalogue default on load; a wrong-typed or out-of-range value is a schema violation and quarantines the whole index like any other (FR-33 AC4, §5.3.6). **Re-derive from the temp root:** scan `<temp_root>/<job-id>/` directories; a valid `job.bloodpart` whose id is not in the loaded index becomes a job record (id = directory name; URL, filename, dest_dir, validators, total_size, ranges_supported, queue from the record; `category = CATCH_ALL_CATEGORY`; `state = Paused`; `pause_origin = .QueueStop`; `attempts = 0`), attached to the record's queue when it exists, else Main (appended in id order). Index jobs saved in `Connecting`/`Downloading`/`Assembling` load as `Paused` with `pause_origin = .QueueStop` ("interrupted"); `job.resume` or `queue.start` resumes them. `next_job_id = max(nextJobId_loaded - 1, every loaded id, every temp-root job id) + 1` (with `nextJobId_loaded` = 1 when there is no index), so ids are never reused after a quarantine. **Orphan sweep (FR-32 AC4):** `Store.sweep_orphans(s, live_ids)`; for each orphan append the log line `orphan <path>` (`<temp_root>\<name>`) to `engine.log` (§5.3.8); nothing is deleted and there is no API/UI removal method in v1.0. Open the runner event channel; return the handle. |
| `add_job` | Resolve `category` (given → case-insensitive match, unknown → `InvalidParam { field: "category" }`; absent → `assign_category`) → `dest_dir` = category folder. Resolve `queue` (given → match, unknown → `InvalidParam { field: "queue" }`; absent → Main). **Duplicate check:** any existing job whose `to_text(origin_url) == to_text(spec.url)` and whose state is not in `{Complete, Error, Cancelled}` → `Duplicate { job_id: <existing wire id> }` (nmh-protocol.md §6.4). `id = next_job_id`; `next_job_id += 1`. `max_connections = min(settings.max_connections, cap_for(settings, url))`, clamped `1..=16`; `speed_cap_bps = .None` (the global cap applies through `effective_cap_bps`). `begin_job(...)` with state `Queued`. Placement: `spec.start` true → insert at index 0 of the queue and set `queue.active = true`; false → append to the end, queue flag unchanged (nmh-protocol.md §6.1 `start`). **Active duplicates / replacement:** there is no overwrite flag and no API path creates a second job while a duplicate is active — the v1.0 UI shows Save as numbered copy / Overwrite existing file disabled (FR-30 AC2, FR-48). `job.cancel` turns the duplicate `Cancelled` (parts cleared) and `Cancelled` jobs are not duplicates, so a caller may cancel and send `download.add` again (nmh-protocol.md §6.4); an explicit Overwrite conflict-policy input is v1.1 (FR-30 AC4). A destination file is still replaced only at the new job's final atomic rename (§5.3.5). Wake the runner. |
| `batch_add` | `specs.len() > 200` → the API returned `TooLarge { field: "items", limit: 200 }` before calling; here each spec is added in order; an item that fails becomes `BatchItem.Err { code, message }` and the others continue (nmh-protocol.md §6.5). |
| `job_status` | Find id → copy of the job, else `NotFound { field: "jobId" }`. |
| `job_list` | Jobs in id order; optional `queue` (name, case-insensitive) and `state` (wire name, §1.5) filters; unknown filter values → empty list (not an error) `[choice]`. |
| `pause` | `NotFound` if absent. `Queued` → `transition(Paused)`, `pause_origin = .Some(.User)`. `Connecting`/`Downloading` → `stop_requested = .Some(.Pause)` and cancel the run slot token (the runner applies the `Paused` transition with `pause_origin = .User` on the `Stopped` record). `Paused` → unchanged, ok. `Assembling`/`Complete`/`Error`/`Cancelled` → `BadState { state }`. Returns the job. (nmh-protocol.md §6.8) |
| `resume` | `Paused` → `transition(Queued)`, `retry_at_s = 0`, `pause_origin = .None`. `Error` → `transition(Queued)`, `attempts = 0`, `retry_at_s = 0`. `Queued`/`Connecting`/`Downloading` → unchanged, ok. `Assembling`/`Complete`/`Cancelled` → `BadState`. Does not change `queue.active`: a job whose queue is inactive waits in `Queued` until the queue starts. Wake. (nmh-protocol.md §6.8) |
| `cancel` | `Queued`/`Paused` → `transition(Cancelled)`, remove id from queue items; caller deletes parts (§4.6 step 2). `Connecting`/`Downloading` → `stop_requested = .Some(.Cancel)`, cancel token; the runner transitions on the `Stopped` record and deletes parts. `Cancelled` → unchanged, ok. `Assembling`/`Complete`/`Error` → `BadState`. (nmh-protocol.md §6.8) |
| `set_limits` | Validate `speed_cap_bps`: `.None` or `1..=1_000_000_000_000`; `max_connections`: `.None` (→ `min(settings.max_connections, cap_for)`) or `1..=16`; else `InvalidParam { field }`. Sets the fields; a running job reads the new speed cap on its next read and the new connection cap on its next growth decision. Returns the job. |
| `remove_job` | Only `Complete`/`Cancelled`/`Error` → otherwise `BadState`. Remove from `jobs` and from any queue items; `store.remove_job_data(id)` (removes `<temp>/<id>/`); when `delete_file` and state is `Complete` and `dest_path` is `.Some`, delete the destination file (missing file is ignored) `[choice]`. |
| `queue_create` | Validate `name` (1–64 chars, no control chars, case-insensitive unique) else `InvalidParam { field: "name" }`. `id = next_queue_id`; `next_queue_id += 1`; `concurrency = 1`; `active = false`; schedule defaults. |
| `queue_remove` | Main cannot be removed → `InvalidParam { field: "queue" }`; unknown → `NotFound`. Non-terminal or `Error` jobs in the queue move to Main (appended in order, `queue_id` updated); running jobs are unaffected apart from their `queue_id`. Remove the queue and its `fire_logs` entry. |
| `queue_start` | `active = true`; then, in `items` order, every job in this queue that is `Paused` with `pause_origin` `.QueueStop` or `.Quota` transitions `Queued` (`retry_at_s = 0`, `pause_origin = .None`) — the queue-paused jobs resume; a job with `pause_origin == .User` (paused by the user) stays `Paused` (FR-26 AC3). Wake the runner; return the queue. |
| `queue_stop` | `active = false`; for every job in this queue in `Connecting` or `Downloading`: `stop_requested = .Some(.StopQueue)` and cancel its token → `Paused` with `pause_origin = .QueueStop` on the `Stopped` record. `Assembling` runs finish (they cannot be paused, FR-26 AC3); `Queued`/`Paused` items are untouched. Returns the queue. (queue-and-state.md:73; ui-behavior.md:65) |
| `queue_add_job` / `queue_remove_job` | Target must exist (`NotFound { field: "queue" }`). Job must be `Queued`/`Paused` (not active, not terminal) → else `BadState`. `add_job`: remove the id from its current queue and append to the target. `remove_job`: target must not be Main (`InvalidParam { field: "queue" }`); remove from the user queue and append to Main (queue-and-state.md:57-60). `queue_id` follows. |
| `queue_set_concurrency` | `1..=10` else `InvalidParam { field: "concurrency" }` (queue-and-state.md:72). |
| `queue_set_schedule` | Validate: minutes `0..=1439`, `days & !0x7f == 0`, `one_time` a real calendar date, `repeat_minutes == 0` or `5..=1440`, `retry_cap` `.None` or `0..=1000`; violation → `InvalidParam { field: "schedule.<field>" }`. Replace and return the queue. |
| `category_add` / `update` / `remove` | Name validation as queue names; `folder` must be an absolute path (`std.path`); extensions normalised (lowercase ASCII, leading `.` stripped, 1..=16 chars, `a–z0–9`); sites normalised (lowercase host pattern: letters, digits, `.`, `-`, and a single leading `*.`). Duplicate name → `InvalidParam { field: "name" }`. `remove` of a `builtin` category → `InvalidParam { field: "name" }`. At most 64 categories `[choice]`. Folders are created on demand at assembly time (`make_dir_all`). |
| `assign_category` | Extension = lowercase extension (text after the last `.` of the basename) of `hint` when `.Some` and non-empty, else of the last segment of `url.path`; no extension → catch-all. First category in list order (excluding the catch-all) whose `extensions` contains it **and** (`sites` is empty or the URL's host matches a site pattern, §4.4) wins; otherwise `CATCH_ALL_CATEGORY` (`"Other"`). `[choice]`: evidence precedence is unresolved (queue-and-state.md:193-194). |
| `settings_get` | `keys == .None` → the extension-visible keys only (§4.8); `keys == .Some(ks)` → every requested known key in request order (`InvalidParam { field: key }` for unknown) — this is how the UI reads UI-only keys without a second API. Values are JSON text. |
| `settings_set` | 1..=64 entries; every key known and the value valid for its catalogue type, else `InvalidParam { field: "values.<key>" }` with **no** entry applied (atomic, nmh-protocol.md §6.9). Apply in order; changing `limits.quota_window_hours` resets the meter with the new width; changing `general.temp_dir` affects jobs added afterwards. Wake. |
| `quota_status` | `{ enabled, used_bytes, limit_bytes, exceeded }` where `used_bytes = meter.used(now_min)` and `limit_bytes = quota.megabytes * QUOTA_BYTES_PER_MB` (0 when disabled). |
| `MediaTable.found` | If an entry with the same `(url, page_url)` exists → return its id. Else assign `"m" + decimal` from a session counter that starts at 1 on every engine start (1..=64 chars), store it; when `len == MEDIA_TABLE_MAX` drop the oldest entry first. In memory only, never persisted: an id is valid only for the current engine run — after a restart the table is empty and the first entry is `m1` again (FR-25 AC1; nmh-protocol.md §6.6). `[choice]` for the id shape. |

#### 4.3.1 Scheduler (`due`, pure)

Inputs: `day` 0..=6 (Monday..Sunday), `minute` 0..=1439 (local civil time), `date` (local civil date),
`now_key` = `now_s / 60` (unix minute of this tick), `log` = last fired keys for this queue.
Evaluation order:

1. `s.stop_enabled && minute == s.stop_minute && log.stop_key != .Some(now_key)` → `.Some(Trigger.Stop)`.
2. `periodic = s.one_time is .None`; `day_ok = if periodic { (s.days & (1 << day)) != 0 } else { date == s.one_time.unwrap() }`.
3. `s.start_enabled && day_ok && minute == s.start_minute && log.start_key != .Some(now_key)` → `.Some(Trigger.Start)`.
4. Repeating: `periodic && s.start_enabled && s.repeat_minutes > 0 && day_ok && minute > s.start_minute && (minute - s.start_minute) % s.repeat_minutes == 0 && (if s.stop_enabled { minute < s.stop_minute } else { true }) && log.start_key != .Some(now_key)` → `.Some(Trigger.Start)`.
5. else `.None`.

Note (overnight window): when `stop_minute <= start_minute` the repeating rule only matches before
midnight; the overnight part belongs to the next civil day with the same `day_ok` rule `[choice]`
(evidence: repeating starts at start + N minutes bounded by stop time, queue-and-state.md:86-91).

Caller (runner, once per `TICK_NS` and once at boot): compute local `day`/`minute`/`date`, call `due`; on
`Stop` run `queue_stop` and set `log.stop_key = Some(now_key)`; on `Start` run `queue_start`, set
`log.start_key = Some(now_key)`, and if `one_time` is `.Some` set `start_enabled = false` (one-time
schedule disables itself after firing) `[choice]`. Defaults from evidence: triggers off, start 23:00,
stop 07:30, all days (queue-and-state.md:82-84).

#### 4.3.2 Quota meter and enforcement

| Function | Behaviour |
|---|---|
| `QuotaMeter.new` | `window_minutes = window_hours * 60`; `bytes = [0; window_minutes + 1]`; `head_minute = now_min`. The +1 slot keeps the boundary minute of the rolling window (evidence: ~1441 buckets for 24 h, queue-and-state.md:93-97). |
| `QuotaMeter.add` | `now_min < head_minute` → ignore `[choice]` (clock stepped back). Advance head to `now_min`, zeroing every crossed slot (if the jump ≥ `len`, zero all); then `bytes[now_min % len] += n` (saturating). |
| `QuotaMeter.used` | Sum of slots whose minute `k` (the latest minute ≤ `head_minute` with `k % len == i`) satisfies `k >= now_min - window_minutes` and `k <= now_min`. Bytes older than the trailing window are excluded. |
| `QuotaMeter.exceeded` | `q.enabled && q.megabytes > 0 && used(m, now_min) >= q.megabytes * QUOTA_BYTES_PER_MB` (saturating). `megabytes == 0` means no limit `[choice]`. |

The meter is fed from `apply_progress`: `delta = p.downloaded - job.downloaded` (saturating), and when
`delta > 0` → `meter.add(now_s / 60, delta)`. It is persisted in `state.json` and survives restart
(evidence: a state file holds the per-minute counters, queue-and-state.md:93-97). Changing
`limits.quota_window_hours` resets it.

**Quota enforcement** (`enforce_quota`): run under the registry lock after **every** folded `Progress`
(§4.3.5), by the runner before each pump and after each `record`. If `exceeded(now_s / 60, meter, quota)`
is true → for every job in `runs` whose state is `Connecting` or `Downloading` (with `stop_requested`
`.None`): set `stop_requested = .Some(.Quota)` and cancel its token (`Assembling` finishes — it cannot
be paused, FR-26); `pump` starts nothing while exceeded. On the `Stopped` record the job becomes `Queued`
when its queue is active (else `Paused` with `pause_origin = .Quota`) and the pump restarts it once the
window rolls past the limit — the automatic resume the evidence describes (queue-and-state.md:93-97;
ui-behavior.md:67). **Overshoot bound (FR-28 AC1):** because the check runs in the same fold that
crosses the limit and cancellation wakes the connection waits, a running job commits at most one
further read chunk (`≤ READ_CHUNK_BYTES` = 64 KiB) after the crossing.

#### 4.3.3 Pump (`pump`, pure over `Registry`)

1. If `quota.enabled && quota.megabytes > 0 && meter.exceeded(now_s / 60, quota)` → return `[]`.
2. For each queue in ascending `id` order with `active == true`:
   - `running` = number of items whose state is `Connecting`, `Downloading` or `Assembling` (a job in `Assembling` still holds a slot — FR-26 AC1).
   - `slots = queue.concurrency - running` (0 if negative); walk `items` in list order
     (queue-and-state.md:54-56, 68-71):
     - `Queued` and `retry_at_s <= now_s` → eligible.
     - `Error` and retry allowed (`schedule.retry_cap` is `.None` or `attempts < cap`) and
       `retry_at_s > 0` and `retry_at_s <= now_s` → eligible (`Error → Queued` then start; the fresh
       `fail` is cleared by the transition).
     - Eligible → `transition(Connecting)`, `stop_requested = .None`, append id to the result, `slots -= 1`; stop when `slots == 0`.
     - Anything else (`Paused`, `Assembling`, `Error` not yet due / cap reached, `Queued` waiting for
       `retry_at_s`) is skipped.
3. Return the started ids; the runner creates a run slot and forks `transfer.run` for each (job snapshot,
   effective `RunConfig`).

#### 4.3.4 Folding a run result (`record`, pure over `Registry`)

Remove the job's `RunSlot`; read `reason = job.stop_requested` (clear it). `None` when the job is missing
→ no-op `[choice]`.

| `rec.outcome` | `reason` | Transition | Side effects | Effect |
|---|---|---|---|---|
| `Complete` | — | → `Complete` | `attempts = 0`, `retry_at_s = 0`, remove id from queue items | `None` (transfer/store already assembled and removed parts) |
| `Stopped` | `Pause` | → `Paused`, `pause_origin = .Some(.User)` | — | `None` |
| `Stopped` | `StopQueue` | → `Paused`, `pause_origin = .Some(.QueueStop)` | — | `None` |
| `Stopped` | `Quota` | → `Queued` when the queue is active; else `Paused`, `pause_origin = .Some(.Quota)` | `retry_at_s = 0` | `None` |
| `Stopped` | `Cancel` (or `None`) | → `Cancelled` | remove id from queue items | `DeleteParts { job }` |
| `Failed` | — | → `Error` with `fail = .Some(JobFail { code: rec.fail, message: fail_message(rec.fail, rec.detail) })` | `attempts += 1`; if the queue is active and retry is allowed (`retry_cap == .None` or `attempts < cap`) → `retry_at_s = now_s + QUEUE_RETRY_DELAY_S` and move the id to the end of its queue's items; else `retry_at_s = 0` | `None` |

Evidence: a failed item moves to the queue end and the next item starts; a lone failing item is retried
every 30 s indefinitely unless a retry cap is set (ui-behavior.md:65; queue-and-state.md:72). Failures
that are transient at the connection level never reach `record` — they stay in `Connecting`/
`Downloading` under the retry policy of §3.

**Runner error → `FailCode` mapping** (applied where the run task catches `transfer.run`'s `fails`):

| Caught failure | `rec.fail` | `rec.detail` |
|---|---|---|
| `EngineError.PermanentHttp { status }` | `Http` | `status` |
| `EngineError.AuthRequired` | `Auth` | 401 |
| `EngineError.NoSpace { .. }` | `NoSpace` | 0 |
| `EngineError.FinalSizeMismatch { .. }` | `Protocol` | 0 |
| `ProtoError.TooManyRedirects { .. }`, `ProtoError.UnsupportedTransferCoding { .. }` | `Protocol` | 0 |
| `StoreError`, `std.sys.IoError` (incl. `NoSpace` I/O kind → `NoSpace`) | `Storage` | 0 |
| any other escaping error | `Internal` | 0 |

`fail_message(code, detail)` returns short English text without secrets: e.g. `Http`+404 →
`"server answered 404"`, `Auth` → `"server requires authorization"`, `NoSpace` → `"not enough disk space"`,
`Storage` → `"storage error"`, `Protocol` → `"protocol error"`, `Network` → `"network error"`,
`Unsupported` → `"unsupported"`, `Internal` → `"internal error"`.

#### 4.3.5 Progress folding (`apply_progress`, then `enforce_quota`)

- `delta = p.downloaded - job.downloaded` (saturating) → `meter.add(p.downloaded's minute, delta)`.
- `job.downloaded = p.downloaded`; `job.connections = p.connections`; `job.speed_bps = p.rate_bps`;
  if `job.total_size is .None` and `p.total is .Some(t)` → `job.total_size = .Some(t)`.
- If `p.state != job.state` and `can_transition(job.state, p.state)` → `job.transition(p.state, now_s)`;
  transitions not allowed from the current state are ignored (the `RunRecord` is authoritative for
  terminal states).
- `p.downloaded <= job.total_size` when known (assert; a violation is an engine bug and traps).
- In the same lock section the progress monitor then calls `enforce_quota(reg, now_s)` (§4.3.2), which may
  cancel run tokens (`needs { std.tasks.Tasks }`); the fold and the cancellation happen together so the
  ≤ 64 KiB quota overshoot bound holds.

#### 4.3.6 Effective connection cap

`effective_max_connections(reg, job) = clamp(min(job.max_connections, cap_for(reg.settings, job.url)), 1, 16)` where
`cap_for(settings, url)` = the `per_site_caps` entry whose `site` equals `site_key(url)` (case-insensitive)
if present, else `settings.max_connections`. Evidence: global default 8 plus per-server overrides
(engine-segmentation.md:11-15; queue-and-state.md:75-78).

### 4.4 Categories

- Seeded on first boot (evidence: five default categories + catch-all, queue-and-state.md:20-37; the
  exact lists and names are ours `[choice]`): folders `<downloads_dir>\BloodIDM\<name>`, `builtin = true`.

| Name | Default extensions |
|---|---|
| `Archives` | `zip rar 7z tar gz tgz bz2 xz iso cab` |
| `Documents` | `pdf doc docx xls xlsx ppt pptx txt rtf odt ods epub` |
| `Audio` | `mp3 wav flac aac ogg m4a opus wma` |
| `Programs` | `exe msi msix appx msp bat cmd` |
| `Video` | `mp4 mkv avi mov webm wmv flv ts m4v mpg mpeg` |
| `Other` | (none — catch-all; cannot be removed) |

- Site pattern matching (`*.example.com` or exact host) is case-insensitive against `url.host` and only
  narrows a category: a category with a non-empty `sites` list applies only when the host matches.
- Later category edits never retarget existing jobs (`job.dest_dir` is a snapshot, §1.4).

### 4.5 Settings catalogue (owned here; extension-visible keys per nmh-protocol.md §6.9, §17.2)

| Key | Value type / domain | Default | Ext-visible | Maps to |
|---|---|---|---|---|
| `general.max_connections` | integer 1..=16 | `8` | no | `Settings.max_connections` |
| `general.speed_cap_bps` | integer 1..=1_000_000_000_000 or `null` | `null` | no | `Settings.speed_cap_bps` |
| `general.temp_dir` | absolute path string | `<data_dir>\tmp` | no | `Settings.temp_dir` |
| `network.per_site_caps` | array ≤ 256 of `{ "site": string 1..=253, "maxConnections": integer 1..=16 }` | `[]` | no | `Settings.per_site_caps` |
| `limits.quota_enabled` | boolean | `false` | no | `Settings.quota.enabled` |
| `limits.quota_megabytes` | integer 0..=10_000_000 | `0` | no | `Settings.quota.megabytes` |
| `limits.quota_window_hours` | integer 1..=24 | `24` | no | `Settings.quota.window_hours` |
| `capture.file_types` | array ≤ 256 of extension strings (`[a-z0-9]{1,16}`) | see below | **yes** | `Settings.capture_file_types` |
| `capture.excluded_sites` | array ≤ 256 of host patterns (`[a-z0-9.*-]{1,253}`) | `[]` | **yes** | `Settings.capture_excluded_sites` |

Default `capture.file_types`: `["zip","rar","7z","tar","gz","iso","exe","msi","msix","appx","pdf","doc","docx","xls","xlsx","ppt","pptx","mp3","flac","mp4","mkv","avi","mov","webm"]` `[choice]`. Every key is a plain
JSON value; serialised size ≤ 8192 chars (nmh-protocol.md §6.9). `settings.get` with no `keys` returns
only the **yes** rows; with explicit keys any known key. All keys are writable; keys not listed here are
unknown. New keys are additive within v1. Extension-visible capture rules are consumed by the extension
(ext/), not interpreted by the engine.

### 4.6 Runner loop and lifecycle (`run_engine`)

1. `boot` returns the handle — it has already enforced the single-instance rule (§4.3); `main` maps `AlreadyRunning { pid }` to the stderr line `Blood IDM is already running (pid <pid>)` and exit status 3. `main` then starts `run_engine(h, ctl)` and `api.serve(h, ui_root, ctl)` in one scope.
2. `run_engine` opens `scope { … }` for its lifetime and an unbounded `std.sync.Channel<RunnerEvent>`.
   Loop: `events.recv_timeout(TICK_NS)`; on `Wake`, `Record`, `Shutdown` or timeout:
   1. Lock the registry (short section): fold queued `RunRecord`s (`record`, collect `DeleteParts`
      effects), run `enforce_quota` (§4.3.2), the scheduler `due` check (§4.3.1, once per tick minute
      with `now_key = now_s / 60`), and `pump`.
   2. Unlock. For each `DeleteParts { job }` effect call `store.remove_job_data(job)`. For each started
      id: create `CancelSource`, insert `RunSlot { job, stop: token }` under the lock, fork a task that
      calls `transfer.run(job snapshot, RunConfig, Control { stop: token }, store, progress sink)`, and
      fork one monitor per job that receives `Progress` from a per-job `Channel<Progress>` and, under the
      lock, runs `apply_progress` then `enforce_quota` (§4.3.2, §4.3.5). When `run` returns the task
      sends `RunnerEvent.Record(...)` (outcome or mapped failure per §4.3.4) and cancels/releases its
      source.
   3. Persist `state.json` after any mutation of queues, jobs' states, settings, categories or queue
      order (the API handler persists its own mutation before returning; see §6.4).
3. `Shutdown` or `ctl.stop` cancelled: set every run slot's `stop_requested = .Some(.Pause)` and cancel
   its token, let the scope join (each job saves its `.bloodpart`), persist `state.json`, return.
4. The loop owns no socket and holds the registry mutex only for memory-side folding; part writes and
   network I/O happen in the forked tasks. `Channel<RunnerEvent>` carries only `Copy` values
   (`RunnerEvent` is `Portable`), so no linear resource crosses it.
5. `EngineHandle.wake(h)` does `try_send(.Wake)` — never blocks, safe to call from any API handler after
   releasing the lock.

### 4.7 Failure cases (`fails { E }`)

| Function | `fails` | Raised when | API code (§6.3) |
|---|---|---|---|
| `add_job`, `queue_*`, `category_*`, `settings_*`, `pause`, `resume`, `cancel`, `set_limits`, `job_status` | `ApiError` | see §4.3 rows | `InvalidParam`/`TooLarge`/`NotFound`/`Duplicate`/`BadState` |
| `remove_job` | `ApiError`, `StoreError`, `std.sys.IoError` | non-terminal job; storage failure while deleting | `BadState` / `Internal` |
| `boot` | `AlreadyRunning`, `StoreError`, `std.sys.IoError` | second engine start (stderr line + exit 3, §4.3); corrupt index is quarantined and recovered per §5; disk failure | aborts; exit `3` for `AlreadyRunning` |
| `run_engine` | `StoreError`, `std.sys.IoError` | persistence failure at shutdown | logged; process exits non-zero |

### 4.8 Invariants

1. **Ownership of lists.** Every job id appears in `Registry.jobs` exactly once. It appears in exactly one
   queue's `items` unless its state is `Complete` or `Cancelled`; `job.queue_id` equals that queue's id.
   `Queue.items` never contains `Complete`/`Cancelled`; `Error` stays in items (for auto-retry) until
   `job.remove`.
2. **Queue ordering.** `items` order is the list order; the pump walks head to tail (queue-and-state.md:54-56);
   `start: true` adds at index 0 and activates the queue; `start: false` appends. Failed jobs move to the end.
3. **Concurrency.** For every active queue, the number of its jobs in `Connecting|Downloading|Assembling`
   never exceeds `queue.concurrency`; a job has at most one `RunSlot`; `next_job_id` only increases.
4. **Main queue.** `QueueId { raw: 1 }` named `Main` always exists, is active-able, and cannot be removed;
   user queue ids are ≥ 2 and monotonically allocated.
5. **Scheduler.** `due` fires at most one `Trigger` per queue per `now_key` (duplicate guard); a one-time
   schedule disables itself after firing; `due` is pure.
6. **Quota.** While `exceeded` is true the pump starts nothing and `Connecting`/`Downloading` jobs stop
   with `StopReason.Quota` (`enforce_quota` runs inside the `Progress` fold that crosses the limit, so
   a job commits ≤ one further read chunk — 64 KiB — after the crossing); bytes counted per minute
   equal the committed `Progress.downloaded` deltas; the meter persists across restart and only rolls
   off after the full window.
7. **Retry.** `attempts` increments once per `Failed` record; a `Failed` job is auto-retried only when its
   queue is active, `retry_at_s > 0`, `retry_at_s <= now_s` and the cap (if any) allows; the retry delay is
   exactly `QUEUE_RETRY_DELAY_S`.
8. **State legality.** Every mutation goes through `Job.transition`; the API-visible `E_STATE` cases of
   nmh-protocol.md §6.8 are exactly the `BadState` rows of §4.3.
9. **Categories.** `CATCH_ALL_CATEGORY` exists, is `builtin`, and is the fallback of `assign_category`;
   every category folder is an absolute path; `assign_category` is total and never returns an unknown name.
10. **Settings.** The catalogue table is the complete key set; a failed `settings_set` changes nothing;
    `settings_get(None)` returns exactly the ext-visible rows.
11. **Mutex hygiene.** The registry mutex is never held across `std.sys.Net` I/O, `std.sys.Fs` part writes,
    sleeps, or channel receives; state-persisting I/O (`state.json` write) happens after the in-memory
    mutation, under the same lock in the API path only, never in the runner's fork.
12. **No detached work.** `run_engine` joins every run task through its scope before returning.
13. **Pause origin.** `pause_origin` is `.Some` exactly in `Paused`: `.User` from `job.pause`, `.QueueStop`
    from `queue_stop` or a boot-interrupted job, `.Quota` from a quota stop in an inactive queue.
    `queue_start` moves to `Queued` only this queue's `Paused` jobs with origin `.QueueStop`/`.Quota`; a
    user-paused job stays `Paused`; `job.resume` works on any paused job.
14. **Single instance and ids.** At most one engine per user session: a live descriptor (valid, pid alive
    and `ping` answering) makes a second `boot` fail `AlreadyRunning` without binding, writing `api.json`
    or touching `state.json`. After every boot (including a quarantine) `next_job_id = max(highest known
    job id from the index and the temp-root directories) + 1`, so an id is never reused.
15. **Engine log.** `engine.log` is append-only, one record per line; boot writes exactly one
    `orphan <path>` line per orphan folder (FR-32 AC4) and no line ever contains a token, cookie,
    password or `Authorization` value.

### 4.9 Test seams

Pure: `due`, `QuotaMeter.*`, `pump`, `record`, `apply_progress`, `enforce_quota` (with `Tasks.Deterministic`),
`assign_category`, `effective_max_connections`, `settings_get`/`settings_set` validation, `fail_message`,
all `queue_*`/`category_*`/`pause`/`resume`/`cancel`/`add_job` mutations on a hand-built `Registry`.
The runner loop is tested with `std.tasks.Tasks.Deterministic` + `std.sys.Clock.Fixed` and a fake transfer
outcome. Single instance: a fixture `api.json` with a live `ping` server → `boot` fails `AlreadyRunning`
with no `state.json`/`api.json` write and no listener; a dead pid or silent port → `boot` succeeds.

### 4.10 Settings/key helper rules (shared with the API)

- Wire names and Blood field names match 1:1 between `DownloadSpec`, `Schedule`, `Category`, `Quota` and
  the JSON documented in §6 (camelCase on the wire, snake_case in Blood).
- `state.json` (written by `store`, owned by the queue) persists: format `version: 1`, `nextJobId`,
  `nextQueueId`, `queues`, `categories`, `settings` (minus `temp_dir`? no — all), `meter`, `fireLogs`,
  and the ordered list of job records (the same `Job` fields as §1.4 except `connections`, `speed_bps`,
  `stop_requested`, `next_segment_id` which are runtime-only, plus `fail`). Detail in §5.3.

---

## 5. State store — `.bloodpart` (`bloodidm.store`)

### 5.1 Responsibility and layout (ADR 0002:22-45)

- Persist the resume state of each job (`.bloodpart` + part files) crash-safely; persist the engine index
  (`state.json`); keep secret headers out of both and in a user-only credentials file.
- Append committed bytes to part files; validate and clamp on resume; assemble parts into the final file
  by atomic rename; clean up exactly what is finished.
- **Clean-room:** `.bloodpart`, `state.json`, `credentials.json` and every field name below are our own
  format. Nothing is copied from the reference product's config/registry layout.

```
%LOCALAPPDATA%\BloodIDM\             data_dir
  api.json                           API descriptor, owner-only DACL (written by §6.1)
  state.json                         engine index (atomic, version 1)          §5.3
  credentials.json                   secret headers per host (owner-only)     §5.3.7
  engine.log                         append-only engine log (one record/line) §5.3.8
  tmp\                               default temp_dir (setting general.temp_dir)
    <job-id>\
      job.bloodpart                  resume state for one job (atomic)        §5.2
      part-<n>                       raw bytes of segment id n (no extension)
```

- `<job-id>` is the wire id of §1.5 (decimal string). `part-<n>` where `n` is the segment id.
- Temp parts live under the user's per-user temp area (ADR 0002:39-41); `general.temp_dir` moves the
  `tmp` root for jobs added afterwards.
- Parts are on disk before `job.bloodpart` says so: the file length is the commit record (ADR
  0002:29-30).
- `engine.log` carries the test-visible boot lines (`orphan <path>`), refusals and quarantine notices
  (§5.3.8); it never carries secrets (FR-55 AC1).

### 5.2 Types — `bloodidm.store`

```blood
namespace bloodidm.store

pub struct StoreConfig {
    pub data_dir: str
    pub temp_dir: str
}

pub struct Store {
    pub data_dir: str
    pub temp_root: str
}

/// In-memory shape of one `job.bloodpart` document.
pub struct ResumeRecord {
    pub job_id: JobId
    pub url: str
    pub dest_dir: str
    pub filename: Option<str>
    pub method: str                  // always "GET" in v1
    pub total_size: Option<u64>
    pub ranges_supported: bool
    pub validator: Validator
    pub queue_id: u32
    pub state: JobState
    pub headers: Vec<Header>         // non-secret headers only
    pub segments: Vec<Segment>       // ordered by start; {id, start, end, done}
    pub saved_at_s: u64
}

pub enum StoreError {
    Corrupt { path: str, reason: str }
    UnsupportedVersion { found: u32, expected: u32 }
    NotComplete { job: JobId }
    SizeMismatch { expected: u64, actual: u64 }
    PartMissing { job: JobId, id: u32 }
    BadPath { path: str }
}
```

### 5.3 Functions — `bloodidm.store`

```blood
pub fn Store.open(cfg: StoreConfig) -> Store needs { std.sys.Fs } fails { StoreError, std.sys.IoError }

// resume state: <temp>/<job-id>/
pub fn Store.load_resume(s: Store, id: JobId) -> Option<ResumeRecord> needs { std.sys.Fs } fails { std.sys.IoError }
pub fn Store.save_resume(s: Store, rec: ResumeRecord) -> () needs { std.sys.Fs } fails { StoreError, std.sys.IoError }
pub fn Store.ensure_part(s: Store, id: JobId, seg_id: u32) -> () needs { std.sys.Fs } fails { std.sys.IoError }
pub fn Store.part_len(s: Store, id: JobId, seg_id: u32) -> u64 needs { std.sys.Fs } fails { std.sys.IoError }
pub fn Store.append_part(s: Store, id: JobId, seg_id: u32, bytes: [u8]) -> () needs { std.sys.Fs } fails { StoreError, std.sys.IoError }
pub fn Store.truncate_part(s: Store, id: JobId, seg_id: u32, len: u64) -> () needs { std.sys.Fs } fails { std.sys.IoError }
pub fn Store.clear_parts(s: Store, id: JobId) -> () needs { std.sys.Fs } fails { std.sys.IoError }
pub fn Store.assemble(s: Store, rec: ResumeRecord) -> () needs { std.sys.Fs, bloodidm.os } fails { StoreError, std.sys.IoError }
pub fn Store.remove_job_data(s: Store, id: JobId) -> () needs { std.sys.Fs } fails { StoreError, std.sys.IoError }
pub fn Store.sweep_orphans(s: Store, live: Vec<JobId>) -> Vec<str> needs { std.sys.Fs } fails { std.sys.IoError }

// engine index: <data_dir>/state.json (JSON text; the queue owns the schema, §5.3.1)
pub fn Store.read_state(s: Store) -> Option<str> needs { std.sys.Fs } fails { StoreError, std.sys.IoError }
pub fn Store.write_state(s: Store, json: str) -> () needs { std.sys.Fs } fails { StoreError, std.sys.IoError }
pub fn Store.append_log(s: Store, line: str) -> () needs { std.sys.Fs } fails { std.sys.IoError }

// secret headers, per host: <data_dir>/credentials.json
pub fn Store.load_secrets(s: Store, host: str) -> Vec<Header> needs { std.sys.Fs } fails { std.sys.IoError }
pub fn Store.save_secrets(s: Store, host: str, hs: Vec<Header>) -> () needs { std.sys.Fs } fails { StoreError, std.sys.IoError }

// disk preflight
pub fn Store.free_bytes(s: Store, path: str) -> u64 needs { bloodidm.os } fails { std.sys.IoError }
```

#### 5.3.1 `job.bloodpart` document (JSON, `version: 1`)

```json
{
  "version": 1,
  "jobId": "12",
  "url": "https://example.com/files/archive.zip",
  "destDir": "C:\\Users\\me\\Downloads\\BloodIDM\\Archives",
  "filename": "archive.zip",
  "method": "GET",
  "totalSize": 1048576,
  "rangesSupported": true,
  "etag": "\"a1b2c3\"",
  "lastModified": "Wed, 21 Oct 2015 07:28:00 GMT",
  "queueId": 1,
  "state": "downloading",
  "headers": [{ "name": "Referer", "value": "https://example.com/" }],
  "segments": [
    { "id": 0, "start": 0, "end": 524287, "done": 524288 },
    { "id": 1, "start": 524288, "end": 1048575, "done": 131072 }
  ],
  "savedAt": 1700000000
}
```

Exactly the resume-relevant fields ADR 0002:27-28 asks for: job id, save path (`destDir` + `filename`),
source URL, non-secret request fields (`method`, validators `etag`/`lastModified`, `totalSize`),
`queueId`, `state`, and the ordered segment table `{id, start, end, done}`. It never contains downloaded
bytes. `headers` is the job's header list with every secret name removed (`authorization`,
`proxy-authorization`, `cookie`, case-insensitive). `filename` is `null` before resolution. `state` is
the wire name of §1.5.

#### 5.3.2 `save_resume` rules

- Serialise; write `<job-dir>/job.bloodpart` through `std.sys.Fs.write_atomic` (temp file + flush +
  OS replace; ADR 0002:31-33). The reader never observes a half-written file.
- Called by `transfer.run` on every job state change, on every segment-set change (grow / 416 clip), and
  at most once per `STATE_SAVE_INTERVAL_NS` while bytes are landing (ADR 0002:31-33). `done` written in
  the table is the in-memory committed count at that moment (≤ part length).
- `headers` written are filtered to non-secret names; `throw`-on-secret never happens (filter is total).

#### 5.3.3 `load_resume` rules (recovery, ADR 0002:29-38)

1. `job.bloodpart` absent → `.None` (caller starts fresh).
2. JSON malformed, `version != 1`, missing/wrong-typed field, `jobId` mismatch with the directory name,
   `destDir` not absolute, or `url`/`method` invalid → **recover**: append one line `refused <path> <reason>`
   to `engine.log` (e.g. `unsupported version 2`, `invalid field segments`, `segment table does not
   tile`; the diagnostic channel for FR-31 AC5), `clear_parts`, best-effort delete `job.bloodpart`, return
   `.None` (restart from zero).
3. Segment table checks: ordered strictly ascending by `start`; no gaps, no overlaps; `totalSize` `.Some(n)`:
   `segments[0].start == 0`, every `end` is `.Some`, last `end + 1 == n`, and `id`s unique; `totalSize` `.None`:
   exactly one segment with `start == 0` and `end == .None`. Violation → recover as in step 2.
4. Per segment: `part = part_len(id)`; if the `part-<id>` file is missing and `done > 0` → recover;
   committed `done = min(recorded done, part)`; if `part > recorded done` → `truncate_part(id, recorded done)`
   (bytes beyond the recorded commit are untrusted and dropped). `[choice]` consistent with ADR 0002:29-30
   ("cut back to min(done, file size)").
5. Segment states: `done == len` → `Done`; else `Pending` with `done` as committed (a resumed segment
   continues at `start + done`). An empty plan (`totalSize == .Some(0)`) loads with zero segments.
6. Return the record; the caller (transfer) runs `resume_verdict` (§3.3.3) and may still restart.

#### 5.3.4 Part I/O rules

- `ensure_part` creates an empty `part-<id>` if missing.
- `append_part`: open the part append-mode; a single `write_all` at end-of-file of `bytes`; flush to the
  OS; return only after the write succeeded. The caller adds `bytes.len()` to `seg.done` only after
  `append_part` returns. A partial/failed write is the caller's cue to `truncate_part(prev_len)`.
- `append_part` fails `StoreError.SizeMismatch` if the resulting length would exceed 2 GiB beyond the
  segment's declared length? No — the segment length bound is enforced by the caller (it reads at most
  `len - done`); the store keeps only the guard `RecordedTooLarge` via `SizeMismatch { expected, actual }`
  when asked to append past `2^63 - 1` bytes or when the record's `totalSize` is `.Some(n)` and the sum of
  part lengths would exceed `n` `[choice]`.
- `truncate_part(len)`: if current part length > len → set file length to len (shrink only; never grows).
- `clear_parts`: delete every `part-*` file in the job dir; keep `job.bloodpart` (the caller rewrites the
  state or the caller is `remove_job_data`).
- `remove_job_data` (also used on cancel and after assembly): remove the whole `<temp>/<job-id>/`
  directory tree; missing directory is ok.
- Parts are flushed at least on state-change saves; the OS write is the commit point (a crash loses at
  most the un-flushed tail, which the resume clamp drops). `[choice]` — no fsync per chunk; fsync on
  `save_resume` (via `write_atomic`'s flush) and at stop/pause.

#### 5.3.5 `assemble` rules (ADR 0002:36-38; evidence engine-segmentation.md:124-129)

1. Preconditions: every segment is `Done` (otherwise `NotComplete { job }`); for known total, Σ `len` == total
   and every part length == its segment length (else `SizeMismatch { expected, actual }`); for unknown total,
   the single open-ended segment is `Done` at EOF and the part length is the file length.
2. `dest_dir` must be absolute (else `BadPath`), and created if missing (`make_dir_all`).
3. Destination path = `std.path.join(dest_dir, filename)`; `filename` must be present and
   `sanitize_filename`-clean (else `BadPath`).
4. Empty plan (`total == Some(0)`): create an empty staging file and rename it to the destination.
5. **Single-segment fast path:** when the plan has exactly one segment with `start == 0` and its part is
   complete (including an unknown-size single stream that ended at EOF), rename the part file itself onto
   the destination when the temp volume equals the destination volume — **no copy and no staging file**
   is written (FR-14 AC5); the rename is an atomic replace if the destination exists. If the rename fails
   with a cross-device error (different volumes), fall through to the copy path `[choice]` (evidence:
   single-chunk path renames its part to the final file, engine-segmentation.md:120-123).
6. **Copy path:** staging = `<dest_dir>\.<filename>.bloodpart-tmp`; for each segment in ascending `start`
   order, open `part-<id>` and append its bytes to the staging file through one bounded buffer of
   `ASSEMBLY_BUF_BYTES`; fsync the staging file; OS rename staging → destination (atomic replace of an
   existing destination). On any error: remove staging (errdefer), leave the destination untouched, keep
   parts and `job.bloodpart`, and fail. Ascending `start` order is the physical order: segment ids are
   allocation order and are not necessarily physical order after splits (ids 0, 1, 2 may have starts
   0, 2 MiB, 1 MiB).
7. On success: delete `job.bloodpart`, then all `part-*`, then the job dir if empty (ADR 0002:36-38).
   The caller records the job as `Complete` in `state.json` (the index is the only durable record of a
   finished job).

#### 5.3.6 `state.json` (engine index, `version: 1`)

```json
{
  "version": 1,
  "nextJobId": 42,
  "nextQueueId": 3,
  "settings": {
    "general.max_connections": 8,
    "general.speed_cap_bps": null,
    "general.temp_dir": "C:\\Users\\me\\AppData\\Local\\BloodIDM\\tmp",
    "network.per_site_caps": [],
    "limits.quota_enabled": false,
    "limits.quota_megabytes": 0,
    "limits.quota_window_hours": 24,
    "capture.file_types": ["zip", "exe"],
    "capture.excluded_sites": []
  },
  "categories": [
    { "name": "Archives", "folder": "C:\\Users\\me\\Downloads\\BloodIDM\\Archives",
      "extensions": ["zip"], "sites": [], "builtin": true }
  ],
  "queues": [
    { "id": 1, "name": "Main", "concurrency": 1, "active": true, "items": ["12", "13"],
      "schedule": { "enabledStart": false, "enabledStop": false, "startMinute": 1380,
        "stopMinute": 450, "days": 127, "oneTime": null, "repeatMinutes": 0, "retryCap": null } }
  ],
  "fireLogs": [{ "queueId": 1, "startKey": 28900123, "stopKey": null }],
  "meter": { "headMinute": 28900123, "windowMinutes": 1440, "bytes": [0] },
  "jobs": [ { "id": "12", "url": "https://example.com/a.zip", "originUrl": "https://example.com/a.zip",
      "category": "Archives", "destDir": "C:\\Users\\me\\Downloads\\BloodIDM\\Archives",
      "suggestedFilename": null, "filename": "a.zip", "state": "downloading",
      "totalSize": 1048576, "downloaded": 655360, "rangesSupported": true,
      "etag": "\"a1b2c3\"", "lastModified": null, "maxConnections": 8, "speedCapBps": null,
      "queueId": 1, "attempts": 0, "retryAtS": 0, "pauseOrigin": null, "fail": null,
      "createdAtS": 1700000000, "updatedAtS": 1700000010 } ]
}
```

- Field names are camelCase on the wire; the Blood mapping is the 1:1 snake_case of §1.4/§4.2. `fail` is
  `null` or `{ "code": "http", "message": "server answered 404" }` (code = §1.5 `FailCode.wire`).
- `read_state`: absent → `.None` (first boot); malformed JSON, wrong `version`, or a schema violation
  (missing or wrong-typed top-level section `jobs`/`queues`/`categories`/`settings`/`meter`/`fireLogs`, a
  wrong-typed entry, or a `settings` value of the wrong type or out of range) → `StoreError.Corrupt
  { path, reason }`; `boot` renames the file to `state.json.corrupt-<unix>`, logs `quarantined <path> ->
  <new path>` and continues with defaults (resume data in `.bloodpart` files still works — boot
  re-derives job records from `<temp_root>/<job-id>/`, §4.3). A `settings` key that is simply **absent**
  from an otherwise valid index is filled with its catalogue default on load — not a violation. FR-33
  AC4: missing key → default; corrupt JSON or schema violation → the whole index is quarantined (no
  partial or per-section recovery). Evidence: damaged settings detected on startup, leftovers reported
  (queue-and-state.md:126-129).
- `write_state`: `std.sys.Fs.write_atomic`; called by the API handler after each mutation of the index
  and by the runner after record/scheduler/quota/pump changes; a write failure is reported as
  `ApiError.Internal` (the in-memory change stands; the next save retries) `[choice]`.
- `meter.bytes` in the file is the ring of §4.3.2 with `windowMinutes + 1` entries.
- `pauseOrigin` is `null` or `"user" | "queue_stop" | "quota"`; it is `"queue_stop"` for a job loaded as
  interrupted at boot.
- **Id continuity after a quarantine / missing index (FR-32 AC3, FRD §5 #18):** after loading, `nextJobId`
  is set to `max(all known job ids) + 1`, where known = ids in the loaded index (if any) plus the job ids
  read from the `<temp_root>/<job-id>/` directory names (and their `job.bloodpart`). A job whose
  `job.bloodpart` exists but is absent from the index is re-listed with its original id (state `paused`,
  `pauseOrigin = .QueueStop`, `category = CATCH_ALL_CATEGORY`, queue from the record or Main). New jobs
  therefore never reuse an existing id (FR-32 AC3).
- The quarantine appends the log line `quarantined <state.json path> -> <state.json.corrupt-<unix>>`
  (§5.3.8).

#### 5.3.7 Secret headers (`credentials.json`)

- File `<data_dir>/credentials.json`, written with `bloodidm.os.write_owner_only` (current-user DACL,
  like the API descriptor). Shape: `{ "version": 1, "hosts": { "example.com": [ {"name":"Authorization","value":"Basic …"}, {"name":"Cookie","value":"a=b"} ] } }`.
- Secret names: `authorization`, `proxy-authorization`, `cookie` (case-insensitive).
- On `add_job`: the job's sanitized headers are scanned; secret headers are upserted into the store
  under `site_key(url)` (the complete set for that host replaces the stored set), and the job keeps them
  in memory only. On resume (`transfer.run` after `load_resume`), the engine merges
  `load_secrets(site_key(job.url))` into the job's headers for names the snapshot does not already have.
  `.bloodpart` and `state.json` never contain them (ADR 0002:39-41).
- `load_secrets` on a missing/corrupt file returns `[]` (the resume then simply has no secret header).
- A dedicated credential-management API is deferred (§0.6); `download.add` is the writer in v1.

#### 5.3.8 Engine log (`<data_dir>\engine.log`)

- Append-only UTF-8 text, one record per line, written by `Store.append_log(line)` (append + flush; no
  rotation in v1.0 `[choice]`). It never carries a token, cookie, password or `Authorization` value
  (FR-55 AC1), and URLs are logged without userinfo.
- Lines this spec fixes (test-observable):
  - `orphan <path>` — one per orphan folder found by the boot sweep (FR-32 AC4); `<path>` is the absolute
    folder path under the temp root; the folder is not deleted.
  - `refused <path> <reason>` — one per `job.bloodpart` refused by `load_resume` (§5.3.3, FR-31 AC5).
  - `quarantined <path> -> <new path>` — the `state.json` quarantine (§5.3.6, FR-32).
- Other diagnostic lines are free text in the same one-record-per-line form `[choice]`. The single
  stderr line `Blood IDM is already running (pid <pid>)` (§4.3) is not duplicated into the log.

### 5.4 Failure cases (`fails { E }`)

| Function | `fails` | Raised when | Caller handling |
|---|---|---|---|
| `Store.open` | `StoreError`, `std.sys.IoError` | `data_dir`/`temp_dir` unusable | boot aborts with a diagnostic |
| `save_resume` | `StoreError`, `std.sys.IoError` | bad path; disk full; write error | run fails → job `Error`/`Storage` (or `NoSpace`), parts kept |
| `append_part` | `StoreError`, `std.sys.IoError` | disk full (I/O kind `NoSpace`), write error | connection truncates to previous length, failure counted; no space → `EngineError.NoSpace` |
| `assemble` | `StoreError`, `std.sys.IoError` | `NotComplete`, `SizeMismatch`, `BadPath`, `NoSpace`, rename/copy failure | job `Error` (`Protocol` for size/complete, `NoSpace`, `Storage`); destination untouched; parts kept |
| `remove_job_data` | `StoreError`, `std.sys.IoError` | I/O error while deleting | reported as `Internal` |
| `read_state` / `write_state` | `StoreError`, `std.sys.IoError` | corrupt index (recovered to quarantine); write failure | quarantine / `ApiError.Internal` |
| `load_resume` | `std.sys.IoError` | I/O error while probing parts | run fails → `Storage`; structural problems recover to `.None`, never a failure |
| `sweep_orphans`, `part_len`, `ensure_part`, `truncate_part`, `clear_parts`, `load_secrets` | `std.sys.IoError` | I/O | reported as `Storage`/`Internal` |
| `append_log` | `std.sys.IoError` | the log file cannot be appended | best-effort: the line is dropped and the engine continues `[choice]` |

### 5.5 Invariants

1. `.bloodpart` holds no downloaded byte and no secret header; `state.json` holds no secret header;
   both contain only the fields of §5.3.1 / §5.3.6.
2. Every state write is atomic: a reader or a crash sees the old file or the new file, never a torn one.
3. Committed bytes of a segment always equal `min(recorded done, part file length)`; parts longer than
   the recorded commit are truncated on load; parts shorter set `done` to the file length.
4. `part-<id>` files are only ever appended to (until a rollback truncates them) and never exceed their
   segment length; no two jobs ever share a directory (ids are never reused).
5. `load_resume` is total: any structural violation yields `.None` and cleared parts — never a
   half-trusted resume (ADR 0002:34-38).
6. `assemble` replaces the destination only through one atomic rename at the end; on any failure the
   previous destination remains, no staging file survives, and the parts are kept.
7. After a successful `assemble`, the `part-*` files and `job.bloodpart` are gone; after
   `remove_job_data`, the job directory is gone.
8. `sweep_orphans` only reports directories; nothing is deleted without an explicit `remove_job_data`.
9. `state.json` `nextJobId` never decreases; after every boot `next_job_id = max(highest known job id from the
   index and the temp-root job directories) + 1`, so a job id is never re-issued, even after a `state.json`
   quarantine (FR-32 AC3).
10. Secret headers only ever leave the process inside an HTTP request to their own host; they are never
    written to `.bloodpart`, `state.json`, logs or error messages.
11. `engine.log` is append-only, one record per line, and contains no token, cookie, password or
    `Authorization` value; boot writes exactly one `orphan <path>` line per orphan folder (FR-32 AC4).

### 5.6 Test seams

Pure: JSON encode/decode of `ResumeRecord` and the index, the load/validation rules of §5.3.3 (hand-built
documents + temp dirs), `sanitize/secret-name` filtering. I/O: `std.test.TempDir`, a simulated disk
(`std.sim` `Disk` faults) for disk-full and torn-write cases, and a kill-and-reload test for the 1 s
commit window (ADR 0002:81-82).

---

## 6. Local JSON-RPC API (`bloodidm.api`)

### 6.1 Responsibility and transport (ADR 0002:47-59; nmh-protocol.md §10; ADR 0001 Amendment A)

- One loopback HTTP/1.1 endpoint serves both clients (ADR 0001:68-71): `nmh/` and the WebView2 UI shell.
- **Listens on `127.0.0.1:<port>` only** (never `0.0.0.0`, never a public interface); `port` is chosen
  by the OS at start (`bind` port 0, read `local_port`).
- **API descriptor** `<data_dir>/api.json`, written after the listener is ready, **fresh token on every
  engine start**, deleted on clean shutdown, written atomically with an owner-only DACL
  (`bloodidm.os.write_owner_only`, §0.4):
  `{ "version": 1, "port": 52134, "token": "<64 lowercase hex>", "pid": 4321 }` (nmh-protocol.md §10.1).
  The token is 32 bytes from `std.sys.Random` rendered as 64 lowercase hex characters; it is kept in
  memory only, never logged, never returned in any response.
- **Two routes on the same listener:** `POST /rpc` (the JSON-RPC API, §6.5) and `GET /ui/…` (the static
  desktop frontend, FR-04). `/ui/…` needs **no** token and accepts only `GET`; `/rpc` needs the Bearer
  token. Any other path → `404`; any other method on either route → `405`.
- **`POST /rpc`:** the `Content-Type` media type must be `application/json` (case-insensitive; parameters
  allowed) — anything else answers HTTP `200` with a `-32600` body and nothing is dispatched (FR-34).
  The body is one JSON-RPC 2.0 request object (RFC 8259). Request line ≤ `API_REQUEST_LINE_MAX` bytes
  (a longer request line is malformed HTTP → `400`, nothing dispatched); body limit `API_MAX_BODY_BYTES` —
  a larger body answers `413` with a `-32600` body; the server buffers at most `API_MAX_BODY_BYTES + 1`
  body bytes and `MAX_HEADER_BYTES` of head (FR-54 AC4).
- **Auth (`/rpc` only, before dispatch):** `Authorization: Bearer <token>`; compared with
  `token_matches` in constant time; missing, malformed or different → **HTTP 401** with body
  `{"jsonrpc":"2.0","id":null,"error":{"code":-32001,"message":"unauthorized"}}` and no state change.
- **DNS-rebinding guard (both routes):** reject a request whose `Host` header is not exactly
  `127.0.0.1:<port>`, or whose `Origin` header, when present on `/rpc`, is not a loopback origin
  (`http://127.0.0.1:<port>` or `http://localhost:<port>`; `null` is not a loopback origin and is
  rejected, FR-35 AC2) → **HTTP 403** with the same JSON-RPC body wording `"forbidden"` (`-32001`).
  `/ui/…` is a same-origin `GET` and needs no `Origin`.
- **`GET /ui/…` — static desktop frontend (FR-04, FRD §5 #5, ADR 0001 Amendment A G-01):** served from `ui_root` (passed to `serve`,
  default `<exe_dir>\ui`). `/ui` or `/ui/` maps to `index.html`. The path is percent-decoded,
  normalized and resolved inside `ui_root`; any `..` segment, backslash, NUL, leading `/` or resolved
  path outside `ui_root` → `404` (no traversal; no directory listing). Missing file → `404`; any
  method other than `GET` → `405`. A `200` response carries `Content-Type` from the `ui_content_type`
  whitelist (§6.3), `Content-Length`, `Cache-Control: no-store`, and on every `.html` response
  `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'`
  (FR-04). No `Authorization` header is read, no token is needed, and no CORS header is ever sent.
  The page's origin is then `http://127.0.0.1:<port>`, so its same-origin `fetch('/rpc')` sends
  `Origin: http://127.0.0.1:<port>` and `Host: 127.0.0.1:<port>` — exactly what the guards accept.
  `[choice]`: the header set beyond the CSP.
- **JSON-RPC rules:** `"jsonrpc":"2.0"` required; `method` a string; `params` absent or a JSON object
  (else `-32602`); `id` a number or string and is echoed verbatim; arrays (batch) and requests without
  `id` (notifications) are refused with `-32600` `[choice]`. Unknown method → `-32601`. A parse error →
  `-32700` with `id: null`. Every application error → `-32000` with `data.code` from §6.3
  (nmh-protocol.md §10.4). HTTP status is `200` for every JSON-RPC response (valid or error), except
  401/403/404/405/413 above. Static `/ui/…` responses are `200`/`404`/`405` with the headers above;
  malformed HTTP framing is answered `400` with an empty body.
- Every method answers within 30 s; `download.add` / `download.batch` return as soon as the job is
  recorded and queued — probing and transfer happen in the runner (nmh-protocol.md §10.4).
- One connection is served sequentially (request → response → next); connections are served concurrently
  in one `scope`; HTTP/1.1 persistent connections are supported (`Content-Length` on every response);
  idle connection timeout `API_IDLE_TIMEOUT_NS`; `Connection: close` is honoured.

### 6.2 Types — `bloodidm.api`

```blood
namespace bloodidm.api

pub struct HttpReq {
    pub method: str                  // "POST" (/rpc) or "GET" (/ui/…)
    pub path: str                    // "/rpc" or "/ui/…"
    pub host: str                    // Host header value
    pub origin: Option<str>          // Origin header value
    pub authorization: Option<str>   // Authorization header value
    pub content_type: Option<str>    // Content-Type header value (POST /rpc)
    pub body: str                    // request body (UTF-8 JSON; empty for GET)
}

pub struct HttpReply {
    pub status: u16
    pub headers: Vec<Header>         // Content-Type, Content-Length, Cache-Control, CSP
    pub body: Vec<u8>                // JSON-RPC response text, or static file bytes
}

/// Logical error shared with §4 (queue). One vocabulary for queue + API.
pub enum ApiError {
    InvalidParam { field: str }
    TooLarge { field: str, limit: u64 }
    NotFound { field: str }
    Duplicate { job_id: str }
    BadState { state: str }
    Internal
}

/// Wire `Job` object (nmh-protocol.md §7) — exactly these 8 fields.
pub struct JobView {
    pub id: str
    pub state: str                   // JobState.wire
    pub url: str
    pub filename: Option<str>        // null until resolved
    pub bytes_total: Option<u64>     // null when unknown
    pub bytes_done: u64
    pub speed_bps: u64
    pub error: Option<ApiFailView>   // non-null iff state == "error"
}

pub struct ApiFailView { pub code: str, pub message: str }

pub struct SegmentView { pub id: u32, pub start: u64, pub end: Option<u64>, pub done: u64, pub state: str }

pub struct JobDetailsView {
    pub dest_path: Option<str>
    pub category: str
    pub queue: str
    pub size_known: bool
    pub ranges_supported: bool      // false = single stream: show the restart notice (FR-47 AC3)
    pub max_connections: u32
    pub speed_cap_bps: Option<u64>
    pub attempts: u32
    pub created_at_s: u64
    pub updated_at_s: u64
    pub segments: Vec<SegmentView>
}
```

### 6.3 Functions — `bloodidm.api`

```blood
pub fn serve(h: EngineHandle, ui_root: str, ctl: Control) -> ()
    needs { std.sys.Net, std.sys.Fs, std.sys.Clock, std.sys.Random, bloodidm.os, std.tasks.Tasks }
    fails { StoreError, std.sys.IoError }

pub fn handle(req: HttpReq, h: EngineHandle, ui_root: str) -> HttpReply needs { std.sys.Clock, std.sys.Fs }
pub fn ui_file_path(ui_root: str, req_path: str) -> Option<str>
pub fn ui_content_type(path: str) -> str
pub fn token_matches(given: str, expected: str) -> bool
pub fn job_view(j: Job) -> JobView
pub fn job_details(j: Job, segments: Vec<Segment>) -> JobDetailsView

pub fn ApiError.jsonrpc_code(e: ApiError) -> i32
pub fn ApiError.wire_code(e: ApiError) -> str
pub fn ApiError.message(e: ApiError) -> str
pub fn ApiError.data_json(e: ApiError) -> str
```

| Function | Behaviour |
|---|---|
| `serve` | Only reached after `boot` succeeded (a second instance never binds). Bind `127.0.0.1:0`; generate the 32-byte token; write `api.json` (owner-only, atomic, §6.1); open `scope`; `fork` a handler per accepted connection (`serve_conn`: read the request line (≤ `API_REQUEST_LINE_MAX`) + headers (≤ 64, ≤ 64 KiB) + `Content-Length` body (≤ 2 MiB); malformed HTTP → `400` empty body; call `handle`; write status + headers + body with `Content-Length`; loop while the client keeps keep-alive, honour `Connection: close`, idle timeout `API_IDLE_TIMEOUT_NS`). On `ctl.stop` cancel: close the listener, join all handlers, delete `api.json`, return. |
| `handle` | Pure-ish dispatcher; holds no lock across I/O except the `write_state` write of §4.8 #11. Routing order: (1) `Host` guard (exactly `127.0.0.1:<port>`) → `403` `-32001` `"forbidden"` for either route; (2) path `/ui` or starting `/ui/` → only `GET` (else `405`): `ui_file_path(ui_root, path)`; `None` → `404`; read the file (`std.sys.Fs.read`) → `200` with the §6.1 headers (CSP on `.html`), no auth, no `Origin` check; (3) path `/rpc` → only `POST` (else `405`); `Origin` present and not a loopback origin (or `null`) → `403`; `Content-Type` media type not `application/json` → `200` with a `-32600` body, no dispatch; `Authorization: Bearer` + `token_matches` → `401`; body size `> API_MAX_BODY_BYTES` → `413`; (4) any other path → `404`. Then on `/rpc`: JSON parse → `-32700`; object with `jsonrpc == "2.0"`, string `method`, `id` number/string, object-or-absent `params` → else `-32600`; unknown method → `-32601`; dispatch to the typed handler (§6.5): decode params (strict types; unknown fields ignored), lock the registry, call the `bloodidm.queue` function, persist `state.json` (and credentials when changed) if the call mutated the index, unlock, `EngineHandle.wake`, encode the result → `200`; any `ApiError` → `-32000` + `data`. A trap inside a handler is caught at the connection boundary and answered `E_INTERNAL` without dropping the connection `[choice]`. |
| `ui_file_path` | Pure. `req_path` must be `/ui` or start with `/ui/`; strip the prefix; empty → `index.html`; percent-decode (bad `%` → `.None`); reject NUL, backslash, any `..` segment and a leading `/`; normalize with `std.path.normalize`; join to `ui_root`; `.None` unless the result lies inside the normalized `ui_root` (prefix + separator). No directory listing. |
| `ui_content_type` | Extension of `path` (lowercase) → `html` `text/html; charset=utf-8`, `css` `text/css; charset=utf-8`, `js`/`mjs` `text/javascript; charset=utf-8`, `json` `application/json`, `svg` `image/svg+xml`, `png` `image/png`, `ico` `image/x-icon`, `woff2` `font/woff2`; anything else `application/octet-stream`. Pure. |
| `token_matches` | Both inputs must be exactly 64 lowercase hex characters (else `false`); compare with `diff \|= a[i] ^ b[i]` over all 64 positions (no early exit) and equal lengths; accept only when `diff == 0` (nmh-protocol.md §10.3). |
| `job_view` | Maps §1.4 `Job` → §7 wire `Job`: `id = JobId.to_wire`, `state = JobState.wire`, `url = url.to_text(job.url)`, `filename`, `bytes_total = total_size`, `bytes_done = downloaded`, `speed_bps = job.speed_bps`, `error = job.fail.map(\|f\| ApiFailView { code: FailCode.wire(f.code), message: f.message })`. |
| `job_details` | UI-only view: `dest_path = Job.dest_path`, category name, queue name from `job.queue_id`, `size_known = total_size.is_some()`, `ranges_supported = job.ranges_supported`, caps, attempts, timestamps, segments (`state` = `"pending" \| "active" \| "done"`). `rangesSupported` is `true` only while the job is rangeable/split per FR-07 and §3.3.2 (total known and > 0, `Accept-Ranges` explicitly yes, `Length` framing, identity coding); it is `false` for a single-stream job (unknown size, no/absent range support, chunked or until-close framing, non-identity coding) and after a server ignored `Range` (200 on a ranged request → single-stream restart, §3.3.4) or resume forced `RestartSingle`. The UI shows the "will restart from the beginning" notice when it is `false` (FR-47 AC3, ui-spec §10 Q1). |
| `ApiError.jsonrpc_code` | `-32000` for every `ApiError` variant (nmh-protocol.md §10.4). |
| `ApiError.wire_code` | `InvalidParam` → `"E_INVALID_PARAM"`; `TooLarge` → `"E_TOO_LARGE"`; `NotFound` → `"E_NOT_FOUND"`; `Duplicate` → `"E_DUPLICATE"`; `BadState` → `"E_STATE"`; `Internal` → `"E_INTERNAL"`. |
| `ApiError.message` | Short English text, no secrets: e.g. `InvalidParam` `"invalid parameter"`, `TooLarge` `"value too large"`, `NotFound` `"not found"`, `Duplicate` `"an active job with this URL exists"`, `BadState` `"action not valid in this state"`, `Internal` `"internal error"`. |
| `ApiError.data_json` | `{"code":"E_…","field":"…"}` for `InvalidParam`/`NotFound`; `{"code":"E_TOO_LARGE","field":"…","limit":N}`; `{"code":"E_DUPLICATE","jobId":"…"}`; `{"code":"E_STATE","state":"…"}`; `{"code":"E_INTERNAL"}`. Invalid-URL errors add `"scheme"` when the scheme was the problem. |

### 6.4 Error envelope (normative shape)

```json
{"jsonrpc":"2.0","id":7,"result":{"job":{"id":"12","state":"downloading","url":"https://example.com/a.zip","filename":"a.zip","bytesTotal":1048576,"bytesDone":655360,"speedBps":524288,"error":null}}}
{"jsonrpc":"2.0","id":8,"error":{"code":-32000,"message":"invalid parameter","data":{"code":"E_INVALID_PARAM","field":"url","scheme":"ftp"}}}
{"jsonrpc":"2.0","id":9,"error":{"code":-32000,"message":"action not valid in this state","data":{"code":"E_STATE","state":"complete"}}}
{"jsonrpc":"2.0","id":null,"error":{"code":-32001,"message":"unauthorized"}}
```

| JSON-RPC `code` | HTTP | Meaning | `data.code` | `data` fields |
|---|---|---|---|---|
| `-32700` | 200 | body is not JSON | — | — |
| `-32600` | 200 (413 if body too large) | not a JSON-RPC 2.0 request object: batch array, missing/invalid `id`/`method`/`jsonrpc`, params not an object for `-32602` | — | — |
| `-32601` | 200 | unknown method | — | — |
| `-32602` | 200 | `params` present but not a JSON object | — | — |
| `-32000` | 200 | application error | `E_INVALID_PARAM` | `field`, optionally `scheme` |
| `-32000` | 200 | application error | `E_TOO_LARGE` | `field`, `limit` |
| `-32000` | 200 | application error | `E_NOT_FOUND` | `field` |
| `-32000` | 200 | application error | `E_DUPLICATE` | `jobId` |
| `-32000` | 200 | application error | `E_STATE` | `state` |
| `-32000` | 200 | application error | `E_INTERNAL` | — |
| `-32001` | 401 / 403 | missing/wrong token; forbidden `Host`/`Origin` | — | — |

`data.code` values are exactly those of nmh-protocol.md §9.1 that are emitted by the engine; `E_` codes
outside that table are never produced. Messages never carry tokens, cookies or `Authorization` values.

Rows with HTTP `200` and `413` carry this JSON-RPC body. Non-JSON responses exist only outside the JSON-RPC
path: static `/ui/…` answers `200`/`404`/`405` (§6.1), and malformed HTTP framing answers `400` with an
empty body.

### 6.5 Methods

#### 6.5.1 Shared param/result types

| Type | Wire shape |
|---|---|
| `Url` | string 1–8192 chars; scheme `http`/`https` only in engine v1 (nmh `Url` also allows `ftp`, which the engine rejects with `E_INVALID_PARAM`, `field:"url"`, `scheme:"ftp"` until FTP lands); fragment `#…` stripped defensively; no CR/LF/NUL |
| `HeaderName`, `HeaderValue` | nmh-protocol.md §6.1 |
| `Cookie` | `{ "name": …, "value": … }` (nmh-protocol.md §6.1) |
| `DownloadRequest` | `{ "url": Url, "filename"?: Filename, "headers"?: {HeaderName: HeaderValue}, "cookies"?: Cookie[], "referer"?: PageUrl, "category"?: Name, "queue"?: Name, "start"?: bool (default true) }` (nmh-protocol.md §6.1) |
| `Job` | nmh-protocol.md §7: `id`, `state`, `url`, `filename\|null`, `bytesTotal\|null`, `bytesDone`, `speedBps`, `error\|null` |
| `Schedule` | `{ "enabledStart": bool, "enabledStop": bool, "startMinute": 0..1439, "stopMinute": 0..1439, "days": 0..127, "oneTime": "YYYY-MM-DD"\|null, "repeatMinutes": u32, "retryCap": u32\|null }` |
| `QueueView` | `{ "id": u32, "name": str, "concurrency": u32, "active": bool, "items": [jobId], "schedule": Schedule }` |
| `CategoryView` | `{ "name": str, "folder": str, "extensions": [str], "sites": [str], "builtin": bool }` |

#### 6.5.2 Method list (nmh subset first — names and shapes exactly as nmh-protocol.md §10.4)

| Method | Params | Result | Errors (`data.code`) |
|---|---|---|---|
| `ping` | `{}` | `{ "ok": true, "engine": "1.0.0" }` | — (no params to reject) |
| `download.add` | `DownloadRequest` | `{ "jobId": str }` | `E_INVALID_PARAM` (`url`, `filename`, `headers`/`headers.<name>`, `cookies`, `referer`, `category`, `queue`), `E_TOO_LARGE` (`headers` 64, `cookies` 500), `E_DUPLICATE` (`jobId` of the active job with the same URL) |
| `download.batch` | `{ "items": DownloadRequest[1..200] }` | `{ "results": [ { "ok": true, "jobId": str } \| { "ok": false, "error": { "code": "E_…", "message": str } } ] }` — same length and order as `items`; one failing item never fails the others | whole request: `E_INVALID_PARAM` (`items` missing/not array/empty), `E_TOO_LARGE` (`items` 200). Per item: `E_INVALID_PARAM`, `E_TOO_LARGE`, `E_DUPLICATE` (no `data` on per-item errors — only `code` + `message`, nmh-protocol.md §6.5) |
| `media.found` | `{ "url": Url, "pageUrl": PageUrl, "kind": "video"\|"audio"\|"hls"\|"dash", "title"?: str ≤ 256, "mime"?: str ≤ 127, "size"?: int ≥ 0, "headers"?, "cookies"? }` | `{ "mediaId": str }` (same id for the same `(url, pageUrl)` during one engine run; ids restart at `m1` after a restart) | `E_INVALID_PARAM` (`url`, `pageUrl`, `kind`, `title`, `mime`, `size`, `headers`, `cookies`) |
| `job.status` | `{ "jobId": str }` | `{ "job": Job }` | `E_NOT_FOUND` (`jobId`) |
| `job.pause` | `{ "jobId": str }` | `{ "job": Job }` | `E_NOT_FOUND` (`jobId`), `E_STATE` (`state`) |
| `job.resume` | `{ "jobId": str }` | `{ "job": Job }` | `E_NOT_FOUND` (`jobId`), `E_STATE` (`state`) |
| `job.cancel` | `{ "jobId": str }` | `{ "job": Job }` | `E_NOT_FOUND` (`jobId`), `E_STATE` (`state`) |
| `settings.get` | `{ "keys"?: Key[1..64] }` (absent = extension-visible keys) | `{ "settings": { "<key>": <value>, … } }` | `E_INVALID_PARAM` (`field` = the unknown key), `E_TOO_LARGE` (`keys` 64) |
| `settings.set` | `{ "values": { "<key>": <value>, … } }` (1–64 keys) | `{ "settings": { "<key>": <applied value>, … } }` | `E_INVALID_PARAM` (`field` = `"values.<key>"`), `E_TOO_LARGE` (`values` 64); atomic — nothing applied on error |

`job.pause` / `job.resume` / `job.cancel` source-state rules are exactly nmh-protocol.md §6.8:
pause valid from `queued`, `connecting`, `downloading` (→ `paused`; already `paused` → ok unchanged);
resume valid from `paused`, `error` (→ `queued` for the pump; already `queued`/`connecting`/`downloading`
→ ok unchanged); cancel valid from `queued`, `connecting`, `downloading`, `paused` (→ `cancelled`; already
`cancelled` → ok unchanged); anything else → `E_STATE` with the current state. Cancel removes the job's
partial data (parts + `job.bloodpart`) and keeps its index record (nmh-protocol.md §6.8 "per engine
rules").

`download.add` validation order: `url` → `filename` → `headers` → `cookies` → `referer` → `category` →
`queue` → duplicate → quota is **not** an error (the job queues and waits, §4.3.2). `headers` is a JSON
object; duplicate keys are last-wins `[choice]`; names in the nmh-protocol.md §6.1 deny list are dropped
by `sanitize_headers` (§1.5), not rejected.

#### 6.5.3 UI-only methods (same endpoint, same auth, same error envelope)

| Method | Params | Result | Errors |
|---|---|---|---|
| `job.list` | `{ "queue"?: Name, "state"?: str }` | `{ "jobs": [Job] }` (id order; unknown filter value → empty list) | `E_INVALID_PARAM` (type mismatches only) |
| `job.details` | `{ "jobId": str }` | `{ "job": Job, "details": { "destPath": str\|null, "category": str, "queue": str, "sizeKnown": bool, "rangesSupported": bool, "maxConnections": u32, "speedCapBps": u64\|null, "attempts": u32, "createdAtS": u64, "updatedAtS": u64, "segments": [{ "id": u32, "start": u64, "end": u64\|null, "done": u64, "state": str }] } }` | `E_NOT_FOUND` (`jobId`) |
| `job.remove` | `{ "jobId": str, "deleteFile"?: bool }` | `{ "ok": true }` | `E_NOT_FOUND` (`jobId`), `E_STATE` (`state` when not `complete`/`error`/`cancelled`), `E_INTERNAL` (storage failure) |
| `job.set_limits` | `{ "jobId": str, "speedCapBps": u64\|null, "maxConnections": u32\|null }` (both keys required; `null` = clear/default) | `{ "job": Job }` | `E_NOT_FOUND`, `E_INVALID_PARAM` (`speedCapBps`, `maxConnections`) |
| `queue.list` | `{}` | `{ "queues": [QueueView] }` (id order) | — |
| `queue.create` | `{ "name": Name }` | `{ "queue": QueueView }` | `E_INVALID_PARAM` (`name`) |
| `queue.remove` | `{ "queue": Name }` | `{ "ok": true }` | `E_NOT_FOUND` (`queue`), `E_INVALID_PARAM` (`queue` for `Main`) |
| `queue.start` / `queue.stop` | `{ "queue": Name }` | `{ "queue": QueueView }` | `E_NOT_FOUND` (`queue`) |
| `queue.add_job` / `queue.remove_job` | `{ "queue": Name, "jobId": str }` | `{ "job": Job }` | `E_NOT_FOUND` (`queue`/`jobId`), `E_STATE` (`state`), `E_INVALID_PARAM` (`queue` for `Main` on remove) |
| `queue.set_concurrency` | `{ "queue": Name, "concurrency": u32 }` | `{ "queue": QueueView }` | `E_NOT_FOUND` (`queue`), `E_INVALID_PARAM` (`concurrency`) |
| `queue.set_schedule` | `{ "queue": Name, "schedule": Schedule }` | `{ "queue": QueueView }` | `E_NOT_FOUND` (`queue`), `E_INVALID_PARAM` (`schedule.<field>`) |
| `category.list` | `{}` | `{ "categories": [CategoryView] }` | — |
| `category.add` | `{ "name": Name, "folder": str, "extensions": [str], "sites": [str] }` | `{ "category": CategoryView }` | `E_INVALID_PARAM` (`name`, `folder`, `extensions`, `sites`) |
| `category.update` | `{ "name": Name, "folder"?: str, "extensions"?: [str], "sites"?: [str] }` | `{ "category": CategoryView }` | `E_NOT_FOUND` (`name`), `E_INVALID_PARAM` (changed field) |
| `category.remove` | `{ "name": Name }` | `{ "ok": true }` | `E_NOT_FOUND` (`name`), `E_INVALID_PARAM` (`name` for a builtin category) |
| `quota.status` | `{}` | `{ "enabled": bool, "usedBytes": u64, "limitBytes": u64, "exceeded": bool }` | — |

`queue`, `category`, `Name`, `Filename`, `Key`, `PageUrl` follow nmh-protocol.md §6.1 (`Name` 1–64
chars, no control characters; `Key` = `^[a-z][a-z0-9_.]{0,63}$`). Unknown ids/names map to `E_NOT_FOUND`
with `data.field` naming the parameter. `jobId` that is not a valid wire id (§1.5) is `E_NOT_FOUND`
(`field: "jobId"`) `[choice]`.

### 6.6 Failure cases (`fails { E }`)

| Function | `fails` | Raised when | Result |
|---|---|---|---|
| `serve` | `StoreError`, `std.sys.IoError` | cannot bind `127.0.0.1`, cannot write `api.json` | engine startup fails with a diagnostic (the UI reports it) |
| `handle` | — (all failures are response values) | any bad request, auth, JSON-RPC or `ApiError` | `HttpReply` with status per §6.1/§6.4 |
| `token_matches` | — | — | `false` for malformed input |

### 6.7 Invariants

1. The listener is bound to `127.0.0.1` and nothing else; `api.json` exists only while the listener is
   live and always carries a token minted at this start (a token from a previous run never authenticates).
2. No state change happens before the Host/Origin guard and the Bearer check succeed; no response body
   or log ever contains the token, a cookie value or an `Authorization` value.
3. `token_matches` inspects all 64 positions (no early exit) and accepts only 64-lowercase-hex tokens.
4. Every response is a valid JSON-RPC 2.0 object with the request's `id` echoed verbatim; application
   errors always use code `-32000` with a `data.code` from the nmh-protocol.md §9.1 engine subset; a
   logical error never changes engine state (validated before mutation).
5. `settings.set` is atomic; `download.batch` is per-item independent; `download.add`/`batch` return
   only after the job record is persisted (`state.json`) and the job is queued; transfer starts
   asynchronously.
6. `JobView` always has exactly the 8 wire fields of nmh-protocol.md §7; `error` is non-null iff
   `state == "error"`; `filename` and `bytesTotal` are `null` exactly when unknown.
7. Dispatch never holds the registry mutex across socket reads/writes, sleeps or channel receives; the
   only I/O under the lock is the `state.json` write after a mutation (§4.8 #11).
8. Connection handlers are joined when `serve` returns; the descriptor file is deleted on clean shutdown.
9. `GET /ui/…` requires no token, never serves anything outside `ui_root` (traversal → `404`), never
   lists a directory, and is the only route without Bearer auth; every `.html` it serves carries the CSP
   header of §6.1. `serve` binds and writes `api.json` only after `boot` succeeded (no binding on
   `AlreadyRunning`).
10. `/rpc` accepts the UI's own origin: with the page served from `http://127.0.0.1:<port>`, its
    `Origin` header is `http://127.0.0.1:<port>` and passes the guard; `Origin: null` and non-loopback
    origins are rejected with `403`.
11. **Memory bound per request (FR-54 AC4):** the server buffers at most `API_MAX_BODY_BYTES + 1` body
    bytes and `MAX_HEADER_BYTES` of head per request, independent of any declared or actual length; a
    larger body is answered `413` without buffering it (the remaining bytes are discarded in ≤ 64 KiB
    chunks or the connection is closed). No allocation is sized from an untrusted length.

### 6.8 Test seams

Pure: `handle` (with a fixture `EngineHandle` or a hand-built `Registry`), `token_matches`,
`ApiError.*`, `job_view`, `job_details`, `ui_file_path`, `ui_content_type`, request/response JSON
encoding. Integration: `serve` on an ephemeral loopback port with a real HTTP client: 401 without token,
403 with a foreign `Host`, 404/405, `-32601`, every method's happy path and each error row, and the 30 s
answer rule (nmh-protocol.md §10.4).

- **Constant-time compare (FR-35 AC5):** `token_matches` unit tests cover equal → `true`; one byte
  different, 63 chars, 65 chars, uppercase hex and non-hex → `false`; the implementation XORs all 64
  positions with no early exit. Constant time is a property of that one function verified by these unit
  tests (and review) — there is no black-box API observable and no timing test.
- **UI route:** `ui_file_path` table (`/ui/`, `/ui/index.html`, `..`, backslash, `%2e%2e`, absolute path,
  `/ui/../state.json` → `.None`), `ui_content_type` table, and HTTP tests: `GET /ui/index.html` → `200`
  with the CSP header and no auth; `POST /ui/index.html` → `405`; `GET /rpc` → `405`; `GET /ui/../api.json`
  → `404`.
- **Progress freshness (FR-37 AC2, ADR 0001 Amendment A G-39):** `job.list` / `job.details` read the
  Registry that `apply_progress` updates synchronously for every `Progress` item (§3.6); the ≤ 250 ms
  cadence is the `PROGRESS_INTERVAL_NS` emission bound of `transfer.run`. Fixture-clock test: with
  `std.sys.Clock.Fixed` / `Tasks.Deterministic`, advancing the clock emits `Progress` on the 250 ms
  cadence, `apply_progress` folds it with the same `now_s`, and the next `job.list` / `job.details`
  read-back returns those values.

---

## 7. Cross-module walkthrough (for test-plan authors)

**Scenario A — "download.add starts a 1 GB HTTPS file with 16 parts" (PD gate, AGENT.md:107-109).**
1. `api.handle` authenticates → `download.add` validates the `DownloadRequest` → `add_job` resolves
   category `Other` (no extension) and queue `Main`, checks duplicates, allocates id `"1"`, `begin_job`,
   inserts at index 0, sets `Main.active = true`, persists `state.json`, wakes the runner → `{"jobId":"1"}`.
2. Runner: `pump` moves the job `Queued → Connecting`; forks `transfer.run`.
3. `transfer.run`: probe GET (no Range) → `200`, `Accept-Ranges: bytes`, `Content-Length: 1 GiB` →
   `plan_new` (1 segment `[0, 1 GiB-1]`), filename resolved from `Content-Disposition`, `Connecting →
   Downloading`, saves `job.bloodpart`.
4. Every `GROWTH_INTERVAL_NS` and whenever a segment finishes: `can_grow`/`grow` split the largest
   remaining range until 16 forks are active; each new segment requests `Range: bytes=<split>-<end>`.
   `Progress` flows at ≤ 250 ms into the registry (downloaded, connections, rate, quota meter).
5. All segments `Done` → `Downloading → Assembling` → `store.assemble` (size check, staging copy in 1
   MiB chunks, fsync, rename, remove parts + `.bloodpart`) → `Complete`; `record` sets the job
   `Complete` and removes it from `Main.items`; `state.json` persists it.

**Scenario B — resume after process kill.** `job.bloodpart` holds the segment table; after restart
`boot` loads the job as `Paused`; `job.resume` (→ `Queued`) + active queue → `Connecting` →
`transfer.run` sees the record → `Range: bytes=0-0` probe → `resume_verdict` (validators or 2048-byte
prefix) → `Resume`: each segment continues at `start + done` where `done = min(recorded, part length)`.
**C — pause / resume:** `job.pause` → `stop_requested = Pause`, token cancelled → `transfer.run`
returns `Stopped` → `record` → `Paused`; `job.resume` puts it back in `Queued`. **D — speed cap:**
`settings.set {"general.speed_cap_bps": 1048576}` → `Limiter.pace` holds each job to
`≤ 1 MiB/s + one chunk`. **E — quota:** progress deltas reach the rolling meter; on exceed all running
jobs stop with `Quota`, `pump` blocks starts; when the window rolls the pump resumes them.

## 8. Traceability, open questions, risks

### 8.1 Evidence / standard → rule

| Rule | Source |
|---|---|
| single range per request, no Range on a full request, `start-end`/`start-` forms | engine-segmentation.md:40-46; protocols-and-media.md:29; RFC 9110 §14.1.2 |
| 200 trusts Content-Length from 0; 206 uses Content-Range; 304 recognised; other 3xx/4xx/5xx status map | engine-segmentation.md:49-62; protocols-and-media.md:33-34; RFC 9110 §15 |
| 200 answering a non-zero ranged request resets to one stream from 0 | engine-segmentation.md:63-66, 148-150; RFC 9110 §15.3.1 |
| 416 reconciliation | engine-segmentation.md:67-68; RFC 9110 §14.4, §15.5.17 |
| `Accept-Ranges: none` disables ranges | engine-segmentation.md:47-48; RFC 9110 §14.3 |
| ETag / Last-Modified / Date parsed; validators advisory; no If-Range sent | engine-segmentation.md:51-58, 154-156; RFC 9110 §8.8.2-3, §13.1 |
| redirects 301/302/303/307/308 with Location; missing Location is an error | protocols-and-media.md:33; engine-segmentation.md:69-71; RFC 9110 §10.2.2, §15.4 |
| `multipart/byteranges` not needed for single-range requests | engine-segmentation.md:43-46; RFC 9110 §14.6 |
| chunked transfer coding, Content-Length framing, until-close | protocols-and-media.md:30; RFC 9112 §6.3, §7.1 |
| Content-Disposition filename + RFC 5987 `filename*` on 200/206 only | protocols-and-media.md:36; RFC 6266 §4; RFC 8187 |
| Basic/Bearer/WWW-Authenticate scheme recognition; Digest/NTLM deferred | protocols-and-media.md:40-42; RFC 9110 §11.6; RFC 7617; RFC 6750 |
| default `Accept-Encoding: identity` (product advertised gzip/deflate and decoded) | protocols-and-media.md:32 (behaviour); our choice for range-safe offsets |
| header ingest, filter list, managed headers | protocols-and-media.md:27-28; engine-segmentation.md:55-58; nmh-protocol.md §6.1, §14; RFC 9110 §7.6.1 |
| URL schemes http/https only in v1; fragment stripped; max URL length | protocols-and-media.md:23; browser-integration.md:68; nmh-protocol.md §6.1, §14; RFC 3986 §3.5 |
| request-target sanitising / no CR LF injection | protocols-and-media.md:26; RFC 9112 §3.2; RFC 9110 §5.5, §5.6.2 |
| start 1 connection covering `[0, size-1]`; growth > 1 s apart; new slot starts at 0 progress with remaining range; reassign on finish | engine-segmentation.md:16-33, 141-144 |
| default max connections 8; per-site override | engine-segmentation.md:11-15; queue-and-state.md:75-78 |
| timeouts: connect/head/idle 30 s; slow idle 90 s after > 2 failures | engine-segmentation.md:74-79 |
| rollback of uncommitted bytes; retry from last committed offset | engine-segmentation.md:78-79, 83, 132-133, 157-159 |
| deterministic exponential backoff; Retry-After honoured; indefinite retry of transient errors | engine-segmentation.md:84-88, 190-191; ui-behavior.md:65; RFC 9110 §10.2.3, §9.2.2 |
| per-chunk part file; part size = progress; resume position = start + part size; 2048-byte fingerprint | engine-segmentation.md:93-107, 116-119; ADR 0002:22-38 |
| assembly: order, buffered copy (≤ 6 MiB cap; ours 1 MiB), free-space preflight, delete parts after copy, replace at the end, single-chunk rename | engine-segmentation.md:120-132; ADR 0002:36-38 |
| unknown-size completion (warn via `sizeKnown: false`) | engine-segmentation.md:134-138 |
| orphan temp data reported, not auto-deleted; damaged state quarantined | engine-segmentation.md:110-111; queue-and-state.md:126-129 |
| speed cap per job + global default; limiter config | engine-segmentation.md:112-114; ui-behavior.md:57 |
| no credential in `.bloodpart`; re-attach from the site-credential store | ADR 0002:39-41; browser-integration.md:80-85 |
| queues: main queue, order = list order, pump head→tail, concurrency default 1 (1..10), failed → queue end + 30 s retry, retry cap | queue-and-state.md:40-78; ui-behavior.md:65, 67 |
| scheduler: off by default, 23:00/07:30, all days, one-time date, weekday mask, ~30 s tick, duplicate guard, repeating start + N min (default 120) | queue-and-state.md:79-91 |
| quota: N MB per H hours, rolling ~24 h one-minute buckets, stop on exceed, auto-resume | queue-and-state.md:93-97; ui-behavior.md:67 |
| categories: 5 defaults + catch-all, extension masks, site allow-list, folder | queue-and-state.md:20-37 |
| job states (queued/connecting/downloading/paused/assembling/complete/error/cancelled), pause/resume/cancel table, `Job` wire object, `jobId` string | nmh-protocol.md §6.4, §6.8, §7; ui-behavior.md:43; queue-and-state.md:99-104 |
| `DownloadRequest` fields, duplicate rule, batch 1..200, media.found, settings get/set, error codes | nmh-protocol.md §6.1, §6.4-6.9, §9.1, §10.4 |
| loopback + Bearer token, descriptor `api.json`, fresh token per start, constant-time compare, Host/Origin guard, 401 rule | ADR 0002:47-59; nmh-protocol.md §10.1-10.3 |
| `.bloodpart` file layout, `state.json`, atomic writes, save ≤ 1/s | ADR 0002:22-45 |
| UI static files on the loopback listener (`GET /ui/…`, no auth, GET only, CSP header, loopback origin) | FR-04 AC2, FR-35 AC2, FRD §5 #5, ADR 0001 Amendment A |
| single instance: live descriptor + alive pid + `ping` → stderr `Blood IDM is already running (pid <pid>)`, exit 3 | FR-31 AC4, FRD §5 #7 |
| boot orphan sweep log line `orphan <path>` + `engine.log` | FR-32 AC4, FRD §5 #17 |
| id continuity after `state.json` quarantine (`nextJobId = highest known id + 1`) | FR-32 AC3, FRD §5 #18 |
| `queue.start` resumes queue-paused jobs; a user-paused job stays paused; `pause_origin` | FR-26 AC3 |
| quota stop inside the crossing progress fold → ≤ one 64 KiB chunk overshoot | FR-28 AC1 |
| Progress stream seam (`Sink<Progress>` of `transfer.run`) and 250 ms cadence | FR-37 AC2 |
| global cap is a per-job ceiling (no shared bucket) | FR-13 |
| active duplicate: no overwrite flag; `job.cancel` then `download.add` again (cancelled is not a duplicate); UI disables Overwrite/numbered copy in v1.0 | nmh-protocol.md §6.4; FR-30 AC2, FR-48 |
| `mediaId` = `m<decimal>` from a session counter restarting at 1; valid only for the current run | FR-25 AC1; nmh-protocol.md §6.6 |
| `Assembling` still holds a queue slot (`running` = connecting + downloading + assembling) | FR-26 AC1 |
| missing `settings` key → catalogue default on load; corrupt JSON/schema violation → whole index quarantined (no partial recovery) | FR-33 AC4 |
| v1.1: a 404 segment fails the job immediately with `FailCode.Http` (no retry) | FR-23 AC4; FR-12 |
| per-request memory bound: ≤ `API_MAX_BODY_BYTES + 1` body bytes buffered; 413 without buffering | FR-54 AC4; FR-58 |
| `job.details.rangesSupported` exposes rangeable vs range-refused / single-stream jobs for the restart notice | FR-07, FR-47 AC3; §3.3.2, §3.3.4; ui-spec §10 Q1 |
| engine serves `GET /ui/…` on the API listener; UI origin = `http://127.0.0.1:<port>` | ADR 0001 Amendment A (G-01); FR-04, FR-35 AC2 |
| clean-room: no vendor format/string/field names | AGENT.md:22-30; ADR 0002:61-77 |

### 8.2 Open questions inherited from evidence (and what this spec decided)

| Evidence open question | Decision here |
|---|---|
| first split threshold / adaptive chunk size (engine-segmentation.md:181-183) | `MIN_SPLIT_REMAINING = 1 MiB`, halve the largest remaining range `[choice]` |
| 85 % growth gate, 2→3→4→6→8 ladder, slowest-connection selector (engine-segmentation.md:183-186, 28-29) | not adopted; growth = split largest remaining every > 1 s while below max `[choice]` |
| 416 special case semantics (engine-segmentation.md:187) | reconcile plan to `bytes */total`; 3 contradictory 416s → `PermanentHttp 416` `[choice]` |
| when If-Modified-Since is sent / 304 handling (engine-segmentation.md:188) | no conditional requests in v1; 304 is malformed; validators are compared on resume `[choice]` |
| retry limit / terminal failure (engine-segmentation.md:190-191) | unlimited connection retries with capped backoff; only permanent errors make a job `Error`; queue auto-retry capped by `retry_cap` `[choice]` |
| speed limiter enforcement point (engine-segmentation.md:192-193) | per-read token bucket `Limiter.pace` `[choice]` |
| corruption → single connection fallback (engine-segmentation.md:194-195) | `resume_verdict` (validators → prefix) → `Restart`/`RestartSingle` `[choice]` |
| temp file layout (engine-segmentation.md:196) | `<temp>/<job-id>/{job.bloodpart, part-<n>}` per ADR 0002 |
| which 4xx/5xx are retried, TLS error mapping (engine-segmentation.md:199-200) | 408/429/5xx retry; other 4xx permanent; TLS error retried, never downgraded (§2.3, §3.3.4) |
| queue concurrency read path / state enum values (queue-and-state.md:183-187) | one registry, state names fixed by nmh-protocol.md §7 |
| category precedence (queue-and-state.md:193-194) | first matching category in list order, extension ∧ site, else `Other` `[choice]` |
| quota meter reset behaviour (queue-and-state.md:196-198) | rolling window persisted in `state.json`; reset only when `window_hours` changes `[choice]` |
| delete cleanup of partial data (queue-and-state.md:197-198) | cancel/remove deletes the job dir; remove deletes the final file only when `deleteFile: true` |
| single-instance detection (FRD §5 #7) | descriptor valid + pid alive + loopback `ping` (1 s) → `AlreadyRunning`; message fixed by FR-31 AC4, exit status 3 `[choice]` |
| orphan reporting channel (FRD §5 #17) | `engine.log` line `orphan <path>` at boot; no API/UI removal in v1.0 (FR-32 AC4) |
| id continuity after index loss (FRD §5 #18) | re-derive from `<temp_root>/<job-id>/`; `nextJobId = highest known id + 1` |
| UI served from the loopback listener (FRD §5 #5, ADR 0001 Amendment A) | `GET /ui/…` from `ui_root`, no auth, GET only, CSP header; prefix `/ui/`; UI origin = `http://127.0.0.1:<port>` (the API port) |
| active duplicate replacement (FR-30, FR-48) | no overwrite flag in v1.0 (UI disables Overwrite/numbered copy); `job.cancel` makes the job `Cancelled`, then `download.add` succeeds (nmh-protocol.md §6.4) |
| mediaId shape (FR-25 AC1) | `m<decimal>` from a session counter restarting at 1; valid only for the current run |
| queue slot vs `Assembling` (FR-26 AC1) | `running` counts `Connecting` + `Downloading` + `Assembling`; an assembling job still holds a slot |
| settings corruption (FR-33 AC4) | absent key → default on load; schema violation or corrupt JSON → whole index quarantined |
| oversized API body memory bound (FR-54 AC4) | buffer ≤ `API_MAX_BODY_BYTES + 1`; `413` without buffering the rest |

### 8.3 Risks and assumptions (for the PC/PD gates)

1. **TLS is the largest dependency.** HTTPS-first needs a TLS client in Blood; Blood's own skill notes
   flag `pkg/tls`/`pkg/crypto` as unaudited (Blood `SKILL.md:14`). The PC gate must prove TLS 1.2/1.3 +
   SNI + certificate/hostname verification before PD starts (`engine/protocols` is a no-go otherwise).
2. **FFI items in §0.4** (free space, owner-only DACL, pid, known folders) need the Blood Readiness Gate
   and `engine/os` (AGENT.md:130-146; ADR 0001:82-90). If a `std.sys` facility exists, the FFI entry goes.
3. **`std.sys.Fs` surface assumed by the store**: `write_atomic`, a durable/append file path
   (`write_durable` / open+write), directory remove-all, `lstat`/stat sizes, `list`. If a primitive is
   missing at PD, it lands in `engine/os` with a note in ADR 0001.
4. **Single mutex for `Registry`** (ponytail): a 250 ms progress update and an API mutation contend for
   microseconds; if 100 concurrent items (AGENT.md:119-121) show contention at PG, fold progress at
   ≥ 250 ms per job (already the contract) before adding finer locks.
5. **`state.json` carries the job list** while a finished job has no `.bloodpart` (ADR 0002:36-38 deletes
   it). A crash between "assembly rename" and "state.json write" leaves a file on disk and a job record
   still saying `assembling` → boot loads it as `Paused`; `store.load_resume` finds no `.bloodpart` and
   the run restarts from zero. Safe, at the cost of one re-download `[choice]`; a PH crash test should
   cover it.
6. **No checksum / no whole-file hash** (evidence engine-segmentation.md:134-138): integrity rests on
   segment tiling, part sizes and the final size check; Blood's `std.hash` is also flagged unaudited
   (Blood `SKILL.md:14`).
7. **URL policy note (Mimosa safety reminder):** the engine is a user-initiated download *client*, not a
   server-side proxy — it accepts only `http`/`https` URLs (`UrlError.UnsupportedScheme` otherwise) but
   deliberately does **not** block `localhost`/private/loopback addresses, because downloading from a LAN
   host or a local server is a legitimate user action (same as a browser). The API that receives URLs is
   bound to loopback and token-authenticated; it never accepts remote connections. The FRD decided the
   browser hand-off guard lives in the extension (FR-45: loopback/private/link-local/reserved hosts are
   not handed off from the browser; UI-added URLs remain unrestricted, FR-45 AC3).
8. **`engine/os`-free dev loop:** unit tests run with `std.sim`/`TempDir`/`Clock.Fixed`; only `serve`,
   `boot`'s single-instance ping and the preflight need the real OS seam, so PD modules can be built and
   tested before the FFI gate items land.
9. **`/ui/…` is unauthenticated by design (FR-04):** a local process can read the static UI assets (they
   are not secrets); only `/rpc` carries the token, the `Host` guard blocks DNS rebinding and the CSP
   header confines the page to the loopback origin.
