# NMH protocol — browser ↔ native messaging host ↔ engine (v1)

Status: PB spec freeze · Protocol version: `1` · Target: Windows 10/11 x64, Chrome (MV3) + Firefox WebExtension

The native messaging host (**NMH**, `nmh/`, binary `blood-nmh.exe`) is the only bridge between the Blood IDM
browser extensions and the Blood IDM engine. The browser starts it via `runtime.connectNative`; it talks to
the browser over stdin/stdout using the public Chromium/Mozilla native-messaging framing, and it talks to
the engine's local JSON-RPC API over loopback.

This document is normative for both hops the NMH touches: frame format, envelope, every request/response/
event, error codes, limits, versioning, the host↔engine auth handshake, the caller allowlist, and the
host manifest/registration contract. `engine-spec.md` owns the engine behind the API (job model, queue,
settings catalogue); `ui-spec.md` owns the desktop UI, which calls the same local API directly and is not
part of this protocol.

Clean-room note: the vendor's wire format, opcodes and record grammar are deliberately not reproduced.
Message kinds below are the semantic list from `docs/rea-evidence/browser-integration.md` §1.4–§1.5
re-expressed as our own JSON schema; the framing is the public Chromium/Mozilla native-messaging standard.

## 1. Topology

```
  browser extension (service worker / background page)
        │  stdin/stdout: 4-byte LE length + UTF-8 JSON  (native messaging, §3)
        ▼
  blood-nmh.exe  (one process per port; translator only)
        │  HTTP POST http://127.0.0.1:<port>/rpc  — JSON-RPC 2.0 + token  (§10)
        ▼
  blood engine: local JSON-RPC API (single source of truth for jobs, media, settings)
```

Rules:

- The NMH holds no download state. It never opens a network connection except to `127.0.0.1:<port>` taken
  from the API descriptor (§10.1), and it never fetches a URL received from the browser — URLs are data
  passed to the engine.
- One NMH process per browser port (`connectNative`). The process exits when the port closes.
- The engine is the source of truth. Jobs and media entries survive a port or host restart.
- The NMH and the engine are Blood programs (AGENT.md §1 rule 3); the NMH is a stdio relay only.

## 2. Conformance language

MUST / MUST NOT / SHOULD are requirements on the component named in the surrounding section.
"Extension" means the background context (Chrome MV3 service worker or Firefox background page) of
either browser extension.

## 3. Transport and framing

### 3.1 Browser ↔ NMH (native messaging over stdio)

Both directions use the Chromium native-messaging framing (public standard):

| Field  | Size | Encoding |
|---|---|---|
| length | 4 bytes | unsigned 32-bit, little-endian |
| payload | `length` bytes | UTF-8 JSON text — exactly one envelope object (§4), no trailing bytes |

- Chromium sends the length in native byte order; Windows (x86/x64/ARM64) is little-endian, so the
  wire order is always little-endian.
- The extension MUST pass the envelope **as an object**: `port.postMessage(envelope)`, never
  `JSON.stringify(envelope)`. The browser serialises the object; payloads are JSON objects, not JSON
  string literals.
- The host writes one frame per message and nothing else to stdout. Diagnostics go to stderr only.
- Windows: stdin and stdout MUST be in binary mode (`O_BINARY`); text mode rewrites `\n` to `\r\n` and
  corrupts the frame.
- Host on a frame whose length is 0 or 1 (< minimal JSON `{}`): treat as a bad message (§9.3) and exit.
- Host on a frame whose declared length exceeds 1,048,576 bytes: MUST NOT read or parse it; close the
  port and exit 0 (the extension violated §3.2).
- stdin EOF, or any stdout write failure (broken pipe / host killed): exit 0.
- Host exit code 2 = caller rejected before reading stdin (§11).

### 3.2 Limits

| Limit | Value | Enforced by |
|---|---|---|
| whole message (framed frame) | 1,048,576 bytes (1 MiB), both directions | extension before `postMessage`; host closes on violation |
| JSON nesting depth | 8 | host → `E_BAD_MESSAGE` |
| integers | 0 … 9007199254740991 (2^53−1), no fraction | field validation → `E_INVALID_PARAM` |
| `download.add` / `referer` / `pageUrl` string | ≤ 8192 chars | field validation |
| `filename` | 1–255 chars | field validation |
| `headers` | ≤ 64 entries; name ≤ 64 B; value ≤ 4096 B | field validation |
| `cookies` | ≤ 500 entries; name ≤ 128 chars; value ≤ 4096 chars | field validation |
| `download.batch.items` | 1–200 items | field validation |
| `settings` keys per call | 1–64 | field validation |
| in-flight requests per port | 16 (excess → `E_BUSY`) | host |
| watched jobs per port | 50 most recent non-terminal jobs created on the port | host |
| `job.changed` rate | ≤ 1 per job per 1000 ms; state changes are immediate | host |

Why 1 MiB on both sides: Chromium caps host→browser messages at 1 MB (Chrome docs; MDN says 1 MB
application→browser). Firefox allows 4 GB browser→app and Chromium 64 MiB browser→host, so our own
1 MiB sender check is the binding bound; one limit means no host reply can ever be rejected by the
browser.

## 4. Envelope

Every message is one JSON object. Receivers MUST ignore unknown fields (envelope, `params`, `result`,
`error.data`) — additive changes keep `v: 1` (§12).

| Field | Type | Present in | Rule |
|---|---|---|---|
| `v` | integer | all messages | protocol major version of this connection; `1` here |
| `id` | string (1–64 chars) or integer (0…2^53−1) | request, response | request id; the response echoes it exactly; unique among in-flight requests on the port |
| `type` | `"request"` \| `"response"` \| `"event"` | all | |
| `method` | string | request | one of §6 |
| `params` | object | request | optional; absent = `{}`; must be an object |
| `ok` | boolean | response | `true` → `result` present; `false` → `error` present |
| `result` | object | response with `ok: true` | |
| `error` | object | response with `ok: false` | `{ "code": string, "message": string, "data"?: object }` (§9) |
| `event` | string | event | one of §8 |
| `data` | object | event | |

Shapes:

```json
{"v":1,"id":"h1","type":"request","method":"hello","params":{"client":{"name":"blood-ext-chrome","version":"1.0.0"}}}
{"v":1,"id":"h1","type":"response","ok":true,"result":{"protocol":1,"host":{"name":"blood-nmh","version":"1.0.0"},"engine":{"status":"ready","version":"1.0.0"}}}
{"v":1,"id":3,"type":"response","ok":false,"error":{"code":"E_INVALID_PARAM","message":"url must be http, https or ftp","data":{"field":"url"}}}
{"v":1,"type":"event","event":"job.changed","data":{"job":{"id":"j_7f3a","state":"downloading","url":"https://example.com/a.mp4","filename":"a.mp4","bytesTotal":1048576,"bytesDone":131072,"speedBps":524288,"error":null}}}
```

- An event has no `id` and may arrive at any time after the `hello` response.
- Responses may arrive in any order; the extension correlates by `id`.
- The extension MUST NOT reuse an `id` while a request with it is in flight.

## 5. Handshake and connection lifecycle

1. The extension opens the port: `chrome.runtime.connectNative("com.bloodidm.nmh")` /
   `browser.runtime.connectNative("com.bloodidm.nmh")`.
2. The host validates its caller (§11) before reading stdin; a rejected caller exits 2 and writes
   nothing to stdout.
3. The first request MUST be `hello`. Any other request before a successful `hello` → `E_HANDSHAKE`.
   A second `hello` → `E_HANDSHAKE`.
4. The `hello` response reports whether the host could authenticate to the engine (§10.3). `hello`
   succeeds even when the engine is unavailable (`result.engine.status: "unavailable"`).
5. After a successful `hello`, `v` on every message MUST equal `result.protocol`. Any other `v` →
   `E_VERSION`; the port stays open.
6. No idle timeout: the host keeps the port open until stdin EOF or write failure. The extension MAY
   send `ping` periodically (e.g. every 20 s) to confirm liveness / refresh engine status; the host
   does not require traffic.
7. On `port.onDisconnect` the extension reconnects (new host process) and starts again at step 1.
   The extension should back off between failed reconnect attempts (ext design, not this protocol).

## 6. Requests (extension → host)

### 6.1 Common field types

| Type | Rule |
|---|---|
| `Url` | string 1–8192 chars; scheme `http`, `https` or `ftp` (case-insensitive) — engine v1 accepts http/https only and answers `E_INVALID_PARAM` (`data.field: "url"`, `data.scheme: "ftp"`) for ftp until FTP lands; fragment (`#…`, RFC 3986 §3.5) removed before sending (extension MUST strip; engine strips defensively); no CR, LF, NUL |
| `PageUrl` | `Url` restricted to http/https, fragment removed |
| `HeaderName` | 1–64 chars, HTTP field-name token (tchar, RFC 9110 §5.6.2) |
| `HeaderValue` | 0–4096 chars, printable ASCII plus space and HTAB; no CR, LF, NUL |
| `CookieName` | 1–128 chars, RFC 6265 §4.1.1 cookie-name token; no CR/LF/`;` |
| `CookieValue` | 0–4096 chars; no CR/LF/`;` |
| `Name` | string 1–64 chars; no control characters |
| `Filename` | string 1–255 chars; no `/ \ : * ? " < > \|` or control chars; not `.` or `..` |
| `Key` | `^[a-z][a-z0-9_.]{0,63}$` (settings keys only) |

`headers` deny list — the engine MUST drop these names (case-insensitive) before sending the request:
`Host`, `Content-Length`, `Range`, `If-Range`, `Connection`, `Keep-Alive`, `Proxy-Connection`, `TE`,
`Trailer`, `Transfer-Encoding`, `Upgrade`, `Cookie`, `Referer`. `Cookie` and `Referer` are supplied by
the dedicated fields; the rest are hop-by-hop or owned by the engine (RFC 9110 §7.6.1, §7.8, §10.1.4,
§6.6.2; RFC 9112 §6.1). The engine additionally drops `Accept-Encoding` (it owns that header).

**Shared object — `DownloadRequest`** (params of `download.add`; items of `download.batch`):

| Field | Type | Req. | Rule |
|---|---|---|---|
| `url` | `Url` | yes | |
| `filename` | `Filename` | no | suggested save name; a server-supplied name (Content-Disposition, RFC 6266) may override per engine rules |
| `headers` | object<`HeaderName`,`HeaderValue`> | no | ≤ 64 entries; deny list applies |
| `cookies` | array<{`name`: `CookieName`, `value`: `CookieValue`}> | no | ≤ 500 entries; engine builds the `Cookie` header (RFC 6265 §5.4) |
| `referer` | `PageUrl` | no | sent as `Referer` (RFC 9110 §10.1.3) |
| `category` | `Name` | no | existing category name, case-insensitive; absent → engine auto-assigns; unknown → `E_INVALID_PARAM` (`data.field: "category"`) |
| `queue` | `Name` | no | existing queue name, case-insensitive; absent → main download queue; unknown → `E_INVALID_PARAM` (`data.field: "queue"`) |
| `start` | boolean | no | default `true`: start now; `false`: add to the queue stopped (user starts it later) |

The host validates only the envelope (§3–§5) and the method name; parameter validation is the engine's
job and its errors are relayed unchanged (§10.4).

### 6.2 `hello` — handshake / version negotiation

Request params:

| Field | Type | Req. | Rule |
|---|---|---|---|
| `client` | object | yes | `{ "name": string 1–32, "version": string 1–32 }`; e.g. name `blood-ext-chrome` or `blood-ext-firefox` |

The request's `v` is the highest protocol major version the extension supports (`1` in this release).
`client` is informational (logged to stderr); it grants nothing (§11).

Result: `{ "protocol": integer, "host": { "name": string, "version": string }, "engine": { "status": "ready" | "unavailable", "version": string | null } }`
— `protocol` is the negotiated version (§12); `host` describes the NMH binary; `engine.version` is the
engine's version when `status` is `ready`, else `null`.

Errors: `E_VERSION` with `data.supported: [int, …]` when the host supports no version ≤ the request's `v`.

### 6.3 `ping`

Params: none (`{}`). The host calls engine `ping` (1 s timeout) and reports the result.

Result: `{ "engine": "ready" | "unavailable" }`. `ping` never fails with `E_ENGINE_UNAVAILABLE`.

### 6.4 `download.add`

Params: `DownloadRequest` (§6.1).

Result: `{ "jobId": string (1–64 chars) }` — opaque, assigned by the engine.

Errors: `E_INVALID_PARAM`, `E_DUPLICATE` (`data.jobId` of the existing job with the same URL),
`E_ENGINE_UNAVAILABLE`. Duplicate check: any existing job with the same canonical URL whose state is
not `complete`, `error` or `cancelled` → `E_DUPLICATE` (`data.jobId` = that job's id), regardless of
queue.

**Replacing a duplicate (v1.0 "Overwrite existing file").** `DownloadRequest` has no
`overwrite`/`force` field, and there is no "add despite duplicate" path. A caller that wants to
replace the existing job composes the methods already defined:

1. `job.cancel` with `{ "jobId": <data.jobId from the E_DUPLICATE response> }` → the existing job
   becomes `cancelled` and its partial data is removed (§6.8).
2. Send the same `download.add` again → it succeeds, because `cancelled` jobs are not duplicates.

If step 1 answers `E_STATE` (the existing job is `assembling` or has just finished), wait until the
existing job reaches `complete`, `error` or `cancelled` (`job.status` / `job.changed`) and send
`download.add` again; none of those states is a duplicate. The recipe never touches a file already at
the destination: a destination file is replaced only by the new job's final atomic rename.

### 6.5 `download.batch`

Params: `{ "items": DownloadRequest[1..200] }`.

Result: `{ "results": [ { "ok": true, "jobId": string } | { "ok": false, "error": { "code": string, "message": string } } ] }`
— one entry per item, same order and length. One failing item does not fail the others.

Whole-request errors (no per-item results): `items` missing / not an array / empty → `E_INVALID_PARAM`;
more than 200 items → `E_TOO_LARGE` (`data.field: "items"`, `data.limit: 200`).

### 6.6 `media.found`

Reports media discovered on a page so the engine (and the desktop UI) can list it.

| Field | Type | Req. | Rule |
|---|---|---|---|
| `url` | `Url` | yes | the media resource or manifest URL |
| `pageUrl` | `PageUrl` | yes | page that references it |
| `kind` | `"video"` \| `"audio"` \| `"hls"` \| `"dash"` | yes | hls/dash for HLS/DASH manifests (RFC 8216 / DASH-IF IOP) |
| `title` | string ≤ 256 chars | no | page or element title |
| `mime` | string ≤ 127 chars | no | e.g. `video/mp4` |
| `size` | integer ≥ 0 | no | bytes, only if known |
| `headers`, `cookies` | as in `DownloadRequest` | no | needed to fetch the media (e.g. Referer, cookies) |

Result: `{ "mediaId": string (1–64 chars) }`. Repeated calls with the same `(url, pageUrl)` return the
same `mediaId` (deduplicated for the engine session). Media entries are in-memory only, not persisted;
the engine MAY drop the oldest entries when its bound is reached. `mediaId` is valid only until the
engine restarts; the extension MUST NOT persist it.

### 6.7 `job.status`

Params: `{ "jobId": string (1–64 chars) }`. Result: `{ "job": Job }` (§7). Unknown id → `E_NOT_FOUND`
(`data.field: "jobId"`).

### 6.8 `job.pause` / `job.resume` / `job.cancel`

Params: `{ "jobId": string (1–64 chars) }`. Result: `{ "job": Job }` (§7). Unknown id → `E_NOT_FOUND`.

| Method | Valid source states | Outcome |
|---|---|---|
| `job.pause` | `queued`, `connecting`, `downloading` | → `paused`; already `paused` → ok, unchanged |
| `job.resume` | `paused`, `error` | → `queued` (the pump then starts it; resuming from `error` also clears the error and resets the attempt count); already `queued`/`connecting`/`downloading` → ok, unchanged |
| `job.cancel` | `queued`, `connecting`, `downloading`, `paused` | → `cancelled`; already `cancelled` → ok, unchanged |

The "already … → ok, unchanged" rows are explicit no-ops: they answer `ok: true` with the current
job, never `E_STATE`. Every other source state is `E_STATE` with `data.state` — e.g. `job.pause` on
`assembling`, `complete`, `error` or `cancelled`; `job.cancel` on `assembling`, `complete` or
`error`; `job.resume` on `assembling`, `complete` or `cancelled`. Cancelling removes the job's partial
data (parts and `job.bloodpart`) and keeps its list record as `cancelled`.

For a job in `connecting` or `downloading`, `job.pause` and `job.cancel` ask the runner to stop the
connection: the returned `job` MAY still show the old state, and the transition to `paused` /
`cancelled` arrives with the next `job.status` answer or `job.changed` event.

### 6.9 `settings.get` / `settings.set`

The catalogue of extension-visible settings keys is defined in `engine-spec.md`; this protocol treats
keys as opaque strings of type `Key` and values as any JSON value whose serialised form is ≤ 8192 chars.

- `settings.get` params: `{ "keys": Key[1..64] }` optional; absent = every key visible to the extension.
  Result: `{ "settings": { "<key>": <value>, … } }`. An unknown key → `E_INVALID_PARAM` with
  `data.field` = the unknown key; more than 64 keys → `E_TOO_LARGE` (`data.field: "keys"`,
  `data.limit: 64`).
- `settings.set` params: `{ "values": { "<key>": <value>, … } }`, 1–64 keys. Result:
  `{ "settings": { "<key>": <applied value>, … } }` for the keys written. An unknown key or invalid
  value → `E_INVALID_PARAM` with `data.field` = `values.<key>`; more than 64 keys → `E_TOO_LARGE`
  (`data.field: "values"`, `data.limit: 64`). `settings.set` is atomic: if any entry is invalid,
  nothing is applied.

## 7. Shared object — `Job`

Returned by `job.status`, `job.pause`, `job.resume`, `job.cancel` and carried by `job.changed`.

| Field | Type | Rule |
|---|---|---|
| `id` | string 1–64 chars | same as `jobId` |
| `state` | `"queued"` \| `"connecting"` \| `"downloading"` \| `"paused"` \| `"assembling"` \| `"complete"` \| `"error"` \| `"cancelled"` | terminal states: `complete`, `cancelled`; `error` is not terminal — it can be resumed (`job.resume`) to `queued` |
| `url` | `Url` | the job's URL |
| `filename` | string \| null | resolved or suggested file name; `null` until known |
| `bytesTotal` | integer ≥ 0 \| null | `null` when the server did not report a size |
| `bytesDone` | integer ≥ 0 | |
| `speedBps` | integer ≥ 0 | current transfer rate, bytes/second; 0 when not transferring |
| `error` | object `{ "code": string, "message": string }` \| null | non-null when `state` is `"error"` |

## 8. Events (host → extension)

The host sends events only after a successful `hello`. v1 defines one event:

**`job.changed`** — data: `{ "job": Job }`.

- The host watches the jobs created on this port: the 50 most recent non-terminal ones.
- While at least one watched job is non-terminal, the host polls the engine with `job.status` every
  1000 ms (no new engine API is needed) and emits `job.changed` when the `Job` object differs from the
  last one sent for that job.
- State changes (including `complete`, `error`, `cancelled`) are emitted immediately; progress-only
  changes are coalesced to at most one event per job per 1000 ms.
- Jobs created on other ports, or on a previous connection, are not pushed; the extension queries them
  with `job.status` (`jobId`s it stored).
- Watches stop when the port closes; the engine keeps running the jobs.

New event names are additive within v1 (§12); receivers MUST ignore unknown event names.

## 9. Errors

### 9.1 Code table

| Code | Meaning | `data` fields | Emitted by |
|---|---|---|---|
| `E_BAD_MESSAGE` | frame is not a valid JSON envelope object (invalid UTF-8/JSON, not an object, missing/wrong-typed envelope field, nesting depth > 8) | — | host |
| `E_VERSION` | `v` is not a supported integer / differs from the negotiated version | `supported: [int]` (on hello only) | host |
| `E_HANDSHAKE` | request before a successful `hello`, or duplicate `hello` | — | host |
| `E_UNKNOWN_METHOD` | `method` not in §6 | `method` | host |
| `E_INVALID_PARAM` | missing / wrong-typed / out-of-range field, unknown enum, unknown category, queue or settings key, bad URL scheme, forbidden characters | `field` (e.g. `"url"`, `"items[3].url"`, `"values.foo"`), optionally `scheme` (when the URL scheme was the problem) | engine (relayed) |
| `E_TOO_LARGE` | a field, list or item count exceeds §3.2 | `field`, `limit` | engine (relayed) |
| `E_NOT_FOUND` | unknown `jobId` or `mediaId` | `field` | engine (relayed) |
| `E_DUPLICATE` | a job with the same URL exists in state `queued`, `connecting`, `downloading`, `paused` or `assembling` (cancel it and resend to replace, §6.4) | `jobId` | engine (relayed) |
| `E_STATE` | action not valid in the job's current state | `state` | engine (relayed) |
| `E_BUSY` | more than 16 requests in flight on the port | — | host |
| `E_ENGINE_UNAVAILABLE` | engine not running, descriptor missing/invalid, connect/auth failed, RPC timed out | — | host |
| `E_INTERNAL` | host or engine internal error (including an engine error code not in this table) | — | host / engine |

### 9.2 Rules

- `error.code` is the contract; `error.message` is a short English, human-readable string. Extensions
  MUST branch on `code` and MUST treat an unknown code as a generic failure showing `message`.
- `error.message` MUST NOT contain tokens, cookies, Authorization values or other secrets.
- `data` is optional; when present it is an object with only the fields listed above.

### 9.3 Malformed frames

- The host replies `E_BAD_MESSAGE` when the envelope can still yield a usable `id` (valid JSON object
  with a valid `id`).
- Otherwise (unparseable JSON, invalid UTF-8, non-object, no usable `id`) the host closes the port and
  exits 0 — no response is possible.
- One bad request does not otherwise close the port: after an error response the port stays open.

## 10. Host ↔ engine local JSON-RPC API (the leg the NMH uses)

`engine-spec.md` owns the full local API; the methods in §10.4 are the subset the NMH calls, with the
names and parameter shapes written here. The desktop UI authenticates to the same API with the same
token mechanism.

### 10.1 API descriptor (token file)

- Windows path: `%LOCALAPPDATA%\BloodIDM\api.json` — the per-user runtime file of ADR 0002
  (`docs/adr/0002-state-and-clean-room.md`).
- Written by the engine after its loopback listener is ready; overwritten with a **fresh token on every
  engine start**; deleted on clean shutdown. Written atomically (temp file + rename) with a DACL that
  grants access only to the current user.
- Content:

```json
{ "version": 1, "port": 52134, "token": "<64 lowercase hex chars>", "pid": 4321 }
```

| Field | Type | Rule |
|---|---|---|
| `version` | integer | descriptor format; MUST be `1` |
| `port` | integer 1–65535 | TCP port the engine listens on, bound to `127.0.0.1` only |
| `token` | string | exactly 64 lowercase hex chars = 32 random bytes from the OS CSPRNG |
| `pid` | integer | engine process id (diagnostics only) |

- The host reads and validates the descriptor before every new engine connection. Missing file,
  malformed JSON, `version ≠ 1`, bad port, or a token that is not 64 lowercase hex chars → treat the
  engine as unavailable (`E_ENGINE_UNAVAILABLE`). The host MUST NOT cache a token across connections.
- The token is never sent to the browser, never appears in any protocol message, and MUST be redacted
  from host and engine logs.

### 10.2 Transport

- HTTP/1.1 `POST http://127.0.0.1:<port>/rpc`, `Content-Type: application/json`, body = JSON-RPC 2.0
  request object.
- The host MUST connect only to the literal address `127.0.0.1` with the port from the descriptor,
  MUST ignore system/browser proxy settings, MUST NOT follow redirects (3xx = failure), and MUST accept
  only HTTP 200 with a JSON-RPC 2.0 response object.
- The engine binds `127.0.0.1` only; on the `/rpc` route it accepts only JSON-RPC 2.0 request objects
  with `jsonrpc: "2.0"`. (The same listener also serves the desktop UI document on `GET /ui/…`; the
  NMH never requests that route — it is outside this protocol.)

### 10.3 Auth token handshake

The descriptor token authenticates the host on every call (ADR 0002, `docs/adr/0002-state-and-clean-room.md`):

- Every HTTP request carries `Authorization: Bearer <token>` (the descriptor's `token`).
- The handshake is the host's first authenticated call on a new connection: when `hello` needs the
  engine, the host calls `ping` (§10.4) with the header. HTTP 200 completes the handshake; the
  connection is reused for later calls, each repeating the header.
- A missing or wrong token gets HTTP 401 from the engine (body, if any, is a JSON-RPC error
  `{"code":-32001,"message":"unauthorized"}`); the host treats 401 as an auth failure.

Engine requirements:

- Keep the token in memory only; never write it anywhere except the descriptor file.
- Compare the presented token with the stored token in **constant time** over the fixed 64-character
  value: accumulate the XOR of every byte difference across all 64 positions (`diff |= a[i] ^ b[i]`,
  no early exit on first mismatch) and compare lengths separately; accept only when the accumulator is
  zero and the lengths are equal. Both tokens are validated as 64 lowercase hex chars before comparing.
- A request without `Authorization: Bearer …`, or with a non-matching token, is rejected with HTTP 401
  before the JSON-RPC method is dispatched.
- Reject a request whose `Host` header is not `127.0.0.1:<port>`, or whose `Origin` header is not a
  loopback origin (DNS-rebinding guard, ADR 0002).
- The engine issues a new token on every start, so a token from a previous run is always rejected.
- The token is never logged and never appears in a response body.

Host behaviour:

- The engine serves one request at a time per connection: the host MUST NOT pipeline — it waits for the
  response (or the timeout) before sending the next request on that connection, and MAY open another
  connection to the same port (same descriptor, same `Authorization` header) for a concurrent request.
- On HTTP 401, connection loss or a timeout: re-read the descriptor, open one new connection and send
  the call again once. If that fails → `E_ENGINE_UNAVAILABLE` for the current request.

### 10.4 Method mapping

| Protocol method | Engine JSON-RPC method | params | result |
|---|---|---|---|
| `hello` | `ping` (this call is the token handshake) | `{}` | `{"ok":true,"engine":"<version>"}` |
| `ping` | `ping` | `{}` | `{"ok":true,"engine":"<version>"}` |
| `download.add` | `download.add` | `DownloadRequest` | `{ "jobId": … }` |
| `download.batch` | `download.batch` | `{ "items": […] }` | `{ "results": […] }` |
| `media.found` | `media.found` | params of §6.6 | `{ "mediaId": … }` |
| `job.status` | `job.status` | `{ "jobId": … }` | `{ "job": Job }` |
| `job.pause`, `job.resume`, `job.cancel` | same name | `{ "jobId": … }` | `{ "job": Job }` |
| `settings.get`, `settings.set` | same name | params of §6.9 | `{ "settings": { … } }` |

- Error mapping: the engine returns JSON-RPC errors as
  `{"code":-32000,"message":"<text>","data":{"code":"E_…", …}}`. The host copies `data.code` into
  `error.code` when it is one of §9.1, copies `message`, and copies the remaining `data` fields into
  `error.data`. An engine error without `data.code` (or with an unknown one) becomes `E_INTERNAL`;
  HTTP 401 or any other non-200 status becomes `E_ENGINE_UNAVAILABLE`.
- The host MUST NOT relay any engine method outside this table.
- Host timeouts: connect 1 s; `hello`-time `ping` 2 s; `ping` 1 s; every other call 30 s →
  `E_ENGINE_UNAVAILABLE`. The engine MUST answer every method in this table within 30 s; long work
  (size probing, transferring) happens in the background after `download.add` / `download.batch`
  returns.
- The host evaluates `hello` by calling engine `ping`; `result.engine` is
  `{"status":"ready","version":"<engine>"}` on success, `{"status":"unavailable","version":null}`
  otherwise.

## 11. Caller identity and allowlist

Identity values (v1). All three places — host binary, both host manifests (§13.2–13.3), extension
manifests — MUST use the same values; changing one requires a new host build and rewritten manifests.

| Item | Value |
|---|---|
| host name | `com.bloodidm.nmh` |
| Chrome extension ID | `<chrome-extension-id>` — 32 chars `a`–`p`, fixed by the `key` field in the Chrome extension manifest (Chromium derives the ID from the public key) |
| Firefox add-on ID | `blood-idm@bloodidm.example` — `browser_specific_settings.gecko.id` in the Firefox extension manifest (placeholder until the AMO listing; fixed once shipped) |

Gates:

1. **Browser gate (primary).** The browser refuses to start the host for a caller not listed in the
   host manifest: Chrome `allowed_origins` — exact origins `chrome-extension://<chrome-extension-id>/`
   (no wildcards allowed by Chrome); Firefox `allowed_extensions` — exact add-on IDs (no wildcards).
2. **Host gate (defence in depth), before reading stdin.** Parse the process arguments:
   - ignore every argument that starts with `--` (Chrome on Windows appends `--parent-window=<decimal>`);
   - Chromium shape: one positional argument `chrome-extension://<id>` (trailing `/` optional) — the
     `<id>` MUST equal the Chrome extension ID;
   - Firefox shape: two positional arguments — a manifest path ending in `.json`, then the add-on id —
     the add-on id MUST equal the Firefox add-on ID;
   - anything else, or a mismatch: exit code 2, nothing written to stdout.
3. The allowlist is compiled into the host binary. It is never read from argv, a file, the environment
   or the browser. No browser other than Chrome and Firefox is allowlisted in v1.
4. Nothing else from argv, environment or the `hello` `client` field is used for a security decision.

## 12. Versioning rules

- `v` is an integer major version. This revision defines v1.
- **Within v1 (additive only):** new optional fields, new methods, new error codes, new event names,
  relaxed limits. Receivers MUST ignore unknown fields and unknown event names; an unknown method →
  `E_UNKNOWN_METHOD`; an unknown error code is shown generically (§9.2).
- **Requires a new major (`v: 2`):** removing or renaming a field, method, event or error code;
  changing a field's type, meaning or units; making a previously valid value an error; changing the
  framing, envelope or auth handshake.
- **Negotiation:** the extension's `hello` carries `v` = the highest major version it supports. The host
  picks the highest version it supports that is ≤ that value and returns it in `result.protocol`; if
  none exists it replies `E_VERSION` with `data.supported`. On `E_VERSION` the extension MAY retry
  `hello` with the highest version in `data.supported` that it also supports. After a successful
  `hello`, every message on the connection (including events) MUST carry `v` = `result.protocol`.
- A future major version gets its own section in this file; the v1 text stays valid for v1 connections.
- The host MAY support more than one major at a time; the extension MAY support more than one.
- Method names, event names, error codes, field names and the limits of §3.2 are part of the versioned
  surface.

## 13. Manifest and registration contract (Windows)

### 13.1 Files

- The installer places `blood-nmh.exe` and two manifest files in one directory (location chosen by the
  installer):
  - Chrome: `com.bloodidm.nmh.chrome.json`
  - Firefox: `com.bloodidm.nmh.firefox.json`
- Both manifests use `"path": "blood-nmh.exe"`, relative to the manifest's directory (allowed on
  Windows by Chrome and Firefox; on macOS/Linux `path` must be absolute).
- Each manifest is valid JSON; `name` is the host name from §11; `type` is `"stdio"`.

### 13.2 Chrome host manifest

```json
{
  "name": "com.bloodidm.nmh",
  "description": "Blood IDM native messaging host",
  "path": "blood-nmh.exe",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://<chrome-extension-id>/"]
}
```

### 13.3 Firefox host manifest

```json
{
  "name": "com.bloodidm.nmh",
  "description": "Blood IDM native messaging host",
  "path": "blood-nmh.exe",
  "type": "stdio",
  "allowed_extensions": ["blood-idm@bloodidm.example"]
}
```

### 13.4 Windows registry keys

The default (unnamed) value of the key is a `REG_SZ` holding the full path of the manifest JSON.

| Browser | Install scope | Key |
|---|---|---|
| Chrome | per-user | `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh` |
| Chrome | all users | `HKLM\Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh` |
| Firefox | per-user | `HKCU\Software\Mozilla\NativeMessagingHosts\com.bloodidm.nmh` |
| Firefox | all users | `HKLM\Software\Mozilla\NativeMessagingHosts\com.bloodidm.nmh` |

- Write the key in the **64-bit (native) registry view** (`KEY_WOW64_64KEY`); the host is x64. Chromium
  checks the 32-bit view first, then the 64-bit view; Firefox 64+ checks `Wow6432Node` first, then the
  native view. One key in the 64-bit view is therefore found by both browsers.
- The installer writes the keys and manifests for the chosen scope (per-user install = HKCU, no
  elevation); the uninstaller removes both keys and both manifest files.
- Chromium, Edge and Opera are out of scope for v1 and get no key.

### 13.5 macOS / Linux (informative, not v1)

Not built in v1 (Windows-first, AGENT.md §1 rule 6). For reference, if the host is ported later:

| Browser | User-level | System-wide |
|---|---|---|
| Chrome (macOS) | `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/com.bloodidm.nmh.json` | `/Library/Google/Chrome/NativeMessagingHosts/com.bloodidm.nmh.json` |
| Chrome (Linux) | `~/.config/google-chrome/NativeMessagingHosts/com.bloodidm.nmh.json` | `/etc/opt/chrome/native-messaging-hosts/com.bloodidm.nmh.json` |
| Firefox (macOS) | `~/Library/Application Support/Mozilla/NativeMessagingHosts/com.bloodidm.nmh.json` | `/Library/Application Support/Mozilla/NativeMessagingHosts/com.bloodidm.nmh.json` |
| Firefox (Linux) | `~/.mozilla/native-messaging-hosts/com.bloodidm.nmh.json` | `/usr/lib/mozilla/native-messaging-hosts/com.bloodidm.nmh.json` |

On macOS/Linux the manifest file MUST be `<host-name>.json` and `path` MUST be absolute.

### 13.6 Extension-side contract

- Chrome MV3: permission `nativeMessaging`; a `key` field in the manifest fixes the extension ID to
  `<chrome-extension-id>`; connects with `chrome.runtime.connectNative("com.bloodidm.nmh")`.
- Firefox: permission `nativeMessaging`; `browser_specific_settings.gecko.id` =
  `blood-idm@bloodidm.example`; connects with `browser.runtime.connectNative("com.bloodidm.nmh")`.
- Only the extension's background context opens the port; content scripts and injected page scripts
  never talk to native messaging directly — they message the background context.
- The extension sends envelopes as objects, enforces the 1 MiB bound before `postMessage`, sends
  nothing before the `hello` response, and correlates responses by `id`.

## 14. Security requirements

- The token is the only credential for the local API. It lives only in the owner-only API descriptor
  (§10.1) and in engine memory; it is presented in the `Authorization: Bearer` header (§10.3) — never
  sent to the browser, never put in a protocol message, and redacted from logs. A local web page can
  reach `127.0.0.1` but cannot read the descriptor (ACL), so it cannot authenticate; the engine also
  rejects non-loopback `Host`/`Origin` headers (DNS-rebinding guard).
- The NMH contacts no host other than `127.0.0.1:<descriptor port>`; no proxy, no redirects, no DNS.
  URLs from the browser are only forwarded as data.
- Only `http`, `https` and `ftp` URLs are accepted; anything else is `E_INVALID_PARAM` (`data.field`).
- `headers` values and cookie parts reject CR/LF/NUL, and the deny list (§6.1) stops the extension from
  overriding framing, range or host. `filename` rejects path separators so it cannot escape the save
  folder.
- Both gates of §11 apply; a caller failing the host gate exits before any input is read.
- Error messages and event payloads never include the token or `Authorization` values.

## 15. Out of scope (v1)

- Loopback WebSocket endpoint, page injection / network monitor, browser-process hooking (vendor
  evidence — not built).
- The NMH auto-starting the engine (vendor host launches the app via COM): not built; `hello` and `ping`
  report the engine as unavailable and the extension tells the user to start Blood IDM.
- Media element geometry, page panels, per-site rules, proxy mirroring, notifications, link-grabber
  queries (present in vendor evidence — future work, additive or a new major).
- Edge, Opera, Chromium-only browsers; macOS and Linux hosts.
- Content capture flows (page-world hooks, request body capture, redirect capture): extension concern,
  not this protocol.

## 16. Traceability

| Requirement | Evidence / standard |
|---|---|
| stdio framing: 4-byte length + UTF-8 JSON, 1 MB host→browser, O_BINARY | browser-integration.md:138-139; Chromium "Native messaging" (fetched); MDN "Native messaging" (1 MB app→browser, 4 GB browser→app, unsigned 32-bit native-order length); vendor host used the same framing shape — browser-integration.md:101-107 (question generator only) |
| host manifest fields, `allowed_origins` (no wildcards), `allowed_extensions`, Windows relative `path` | browser-integration.md:30-34; Chromium "Native messaging"; MDN "Native manifests" |
| registry keys, 32-bit view first | browser-integration.md:36, 138-139; Chromium "Native messaging"; MDN "Native messaging"/"Native manifests" |
| host argv: origin, `--parent-window=`; Firefox manifest path + add-on id | Chromium "Native messaging"; MDN "Native messaging" (fetched) |
| macOS/Linux paths (§13.5) | Chromium "Native messaging"; MDN "Native manifests" (fetched) |
| hello first, reconnect cycle, keepalive idea | browser-integration.md:51-53 (vendor behaviour; our handshake is an own schema, not its record grammar) |
| download request fields: url, referer, filename, cookies, headers | browser-integration.md:80-85; protocols-and-media.md:27-28; RFC 9110 §10.1.3, RFC 6265 §5.4, RFC 6266 |
| batch download (one batch header + N items) | browser-integration.md:83-85 |
| media found (page video/audio reporting) | browser-integration.md:86-88; protocols-and-media.md:54-66; ui-behavior.md:91-96 |
| job states and pause / resume / cancel | ui-behavior.md:42-50, 107; queue-and-state.md:99-110 |
| category and queue fields, "queue for later" (`start:false`) | queue-and-state.md:20-37, 39-55; ui-behavior.md:31-34 |
| duplicate URL handling (`E_DUPLICATE`) | ui-behavior.md:36 |
| replacing a duplicate without a force flag (§6.4) | own design: `job.cancel` + `download.add` (§6.4, §6.8); engine-spec §4.3 `add_job` duplicate rule, §5.3.5 atomic replace; FRD FR-30 |
| URL scheme allowlist | protocols-and-media.md:23 |
| deny-listed headers | protocols-and-media.md:27-28; RFC 9110 §7.6.1, §7.8, §10.1.4, §6.6.2; RFC 9112 §6.1 |
| fragment stripped from URLs | browser-integration.md:68; RFC 3986 §3.5 |
| JSON object envelope, JSON-RPC 2.0, error code shape | RFC 8259; JSON-RPC 2.0 Specification (jsonrpc.org) |
| host is a pure relay, 100% Blood, local JSON-RPC API is the engine contract | AGENT.md:36-39, 95-99, 108, 110-111; ADR 0001 (`docs/adr/0001-module-boundaries.md:68-71, 97-98`) |
| auth: descriptor file, Bearer header + HTTP 401, constant-time compare, DNS-rebinding guard | ADR 0002 (`docs/adr/0002-state-and-clean-room.md:49-59`); AGENT.md:110-111; own design |
| envelope, versioning, limits, error codes, event names | own design (AGENT.md:95-99 "JSON schema for browser↔host messages, versioned"; no vendor counterpart observed) |

## 17. Open questions

1. `<chrome-extension-id>` and the Firefox add-on ID become final only when the extension packaging
   lands (PF); until then they are placeholders kept in one place and copied into the host constants,
   both host manifests and the extension manifests.
2. The extension-visible settings catalogue and their types must be listed in `engine-spec.md`.
3. `engine-spec.md` must adopt the descriptor path, descriptor format, `/rpc` path, the
   `Authorization: Bearer` header, the HTTP 401 rule and the method names exactly as written in §10
   (the UI uses the same descriptor, token and `/rpc`).
4. Behaviour when the engine is started after the host (reconnect on the next request) is specified in
   §10.3; whether the extension should poll `ping` while the UI shows "engine unavailable" is an ext/UI
   decision (ui-spec.md).
