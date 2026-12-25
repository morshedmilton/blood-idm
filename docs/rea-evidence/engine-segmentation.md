# Download engine: segmentation, ranges, resume and assembly

Scope: static analysis of the installed licensed copy only; IDMan.exe was never executed and no
download was started. Target SHA-256 `2b73d262c841d23bf33633b84891288ad180b59e1efa75451db7fb65b39bbc02`
(32-bit PE, image base 0x400000). Citations: VA in that binary + Ghidra 12.2 function read; REA
overview hit its 330 s startup limit, so the analyzed project was used. No code/strings/assets copied.

## 1. Observed behaviors
Connection setup and connection count
- Max connections: a per-user setting (DWORD) caps simultaneous connections; when absent, a
  default of 8 is written on load. — `FUN_004fffe0` @0x4fffe0 (load at 0x50004f, reference VA
  0x730cbc).
- Per-site override: an optional per-site limit in user settings overrides the global maximum.
  — `FUN_004fffe0` @0x4fffe0 (related path VAs 0x730cf4, 0x730d1c, 0x730d3c).
- A download starts with 1 active connection and 1 chunk covering the whole file (start 0, end =
  size-1); session active and max counters are initialised. — `FUN_005bd630` @0x5bd630 (fields
  +0x1c8, +0x1c0), `FUN_00561280` @0x561280.
- Dynamic growth (the periodic connection-growth check): only while active connections are fewer
  than the maximum, the download is not paused, and the in-progress count is at least the active
  count. Target count becomes 2x active (or 2->3, 4->6, 6->8 when option flag +0x268 is set),
  capped by the maximum; new slots start at 0 progress and get the session's remaining range
  before start. Requires wall-clock difference > 1 s since last
  growth (`_ftime32` seconds). — `FUN_0059a330` @0x59a330, time gate +0x1cc, `FUN_006aae41`.
- The growth gate also has a percentage test (value * 85 / 100 compared with session counter
  +0x1e4) when `FUN_005bdae0`/`FUN_005bdab0` mode returns true; exact meaning unresolved.
  — `FUN_0059a330` @0x59a330.
- The session can single out a slowest in-progress connection by comparing elapsed progress samples
  and returning it only under a threshold. — `FUN_0059a930` @0x59a930.
- On connection completion, if the next uncompleted chunk begins immediately after the finished
  range and has < 65 bytes progress (or a flag), the whole next chunk is reassigned to the finishing
  connection; otherwise the connection finds another chunk or idles. — `FUN_00587b30` @0x587b30
  (diagnostics VAs 0x73eb70, 0x73eb90).
- A redundant "alternative" chunk can be created from a connection's current position to its chunk
  end, stored as a separate linked alternative record in per-download metadata, and later promoted
  to replace the failing part.
  — `FUN_00566d70` @0x566d70 (VAs 0x73bfb0, 0x73bb5c), `FUN_00560300` @0x560300.
Range requests and responses
- Request builder emits one byte range per connection, forms `start-end`, `start-`, `0-end`, `0-`
  depending on stored start/end; with start=end=0 and no forced range it emits no Range header.
  — `FUN_0058e630` @0x58e630 (format VAs 0x740d6c, 0x740d84, 0x740d98, 0x740db0).
- Only a single range is requested per request (no multi-range request construction found).
  Responses declaring `multipart/byteranges` or `multipart/x-byteranges` are parsed and their
  `boundary` parameter extracted from Content-Type. — `FUN_0058fb50` @0x58fb50 (VAs 0x740420,
  0x740438).
- `Accept-Ranges: none` marks range support unavailable and triggers a session callback (code 2);
  any other Accept-Ranges marks ranges available. — `FUN_0058fb50` @0x58fb50 (VA 0x741070).
- `Content-Range` is parsed for total length (after `/`) and range end (after `-`); Content-Length
  is stored separately. — `FUN_0058fb50` @0x58fb50 (VAs 0x740360, 0x740d02).
- `ETag`, `Last-Modified`, `Date` are parsed; Last-Modified is converted to time and compared with
  stored value (mismatch raises changed-file notice). ETag is copied to a temp buffer; no later
  ETag send path was observed. — `FUN_0058fb50` @0x58fb50 (VAs 0x740370, 0x740ea8, notice VA
  0x742c88).
- Request builder can emit `If-Modified-Since: <stored date>`. No automatic `If-Range` or
  `If-None-Match` emission path was found; those names appear only in the user extra-header parser,
  which drops them (and Range, Host, User-Agent, Content-Length, etc.) from pass-through headers.
  — `FUN_0058e630` @0x58e630 (VA 0x740d3c), `FUN_005defe0` @0x5defe0 (VAs 0x7467b0, 0x746794,
  0x7467a4).
- Status 304 is accepted as valid alongside 200 and 206. On a 200 response for a request whose
  intended start was 0, the body is adopted from file offset 0 with length from Content-Length.
  — `FUN_0058fb50` @0x58fb50, `FUN_00595e80` @0x595e80.
- If the first connection receives non-206 while its intended start is non-zero, the session
  resets chunk/connection offsets to 0, discards chunk temp state and restarts from the beginning
  as a single connection. — `FUN_0059ffa0` @0x59ffa0 (branch around decompiled lines 5835-5866,
  VA 0x74200c).
- 416 on the final chunk: if a validation call rejects the final chunk and its value > 10, the last
  chunk is ignored (marked done and download continues). — `FUN_00592e30` @0x592e30 (VA 0x74142c).
- Redirects replace location/filename (`FUN_0058b910` @0x58b910, VA 0x740a80); Basic/Digest
  WWW-Authenticate and Proxy-Authenticate challenges are parsed in the header parser.
  — `FUN_0058fb50` @0x58fb50.
Timeouts, retries and recovery
- Per-connection audit times out connect/idle states via a per-connection timeout field (+0xc4);
  states 1/0x1c and 4/0xf/0x10/0x1d-0x20/0x26 wait 30 s before forced restart; a receiving
  connection disconnects after 30 s idle, 300 s in one paused/flag state, or 90 s after more than 2
  retries. Before disconnect it rolls back buffered uncommitted bytes and adjusts chunk progress,
  then restarts/reuses the connection. — `FUN_00589220` @0x589220 (diagnostic VAs 0x73ebd0,
  0x7413b6, 0x74146c, 0x74149c, 0x7412d8).
- A second watchdog repeats timeout-restart for connect/read states and requests restart on socket
  errors. — `FUN_0057c830` @0x57c830.
- The receive path rolls back on failure and can call the chunk-start consistency check; progress is
  committed after successful writes. — `FUN_0056cdb0` @0x56cdb0 (call to `FUN_005bf980` @0x5bf980).
- One restart branch sleeps 2500 ms (Sleep(0x9c4)) before reconnecting when a flag is set.
  — `FUN_0059ffa0` @0x59ffa0 (VA 0x7420e8).
- Many per-state recovery branches exist in the HTTP state machine (distinct restart-type
  diagnostics, "try next server", "try original URL"); they are site/protocol workarounds, not a
  uniform exponential backoff. — `FUN_00595e80` @0x595e80, `FUN_0059ffa0` @0x59ffa0.
- A user-facing "too many open connections" diagnostic exists (VA 0x72e9d8); no connection-level
  throttle was located around it.
Pause/resume state and offsets
- Per-download chunk metadata is persisted in the user's registry profile under a per-download
  key: an ordered chain of chunk records, each holding a chunk identifier, a 64-bit start
  position and a link to the next chunk; alternative parts have their own linked records.
  — per-download key VA 0x73b324; `FUN_0055f6b0` @0x55f6b0 (VAs 0x73b7f8, 0x73b890),
  `FUN_00566d70` @0x566d70.
- On resume the engine loads the chain head, walks linked records, opens each chunk's part file
  and uses its current size as downloaded byte count; next position = chunk start + part size.
  — `FUN_00561280` @0x561280 (VA 0x73beec), `FUN_0055f6b0` @0x55f6b0.
- The request builder turns that position and chunk end into the Range header.
  — `FUN_0055f6b0` @0x55f6b0 (position arithmetic), `FUN_0058e630` @0x58e630 (Range construction).
- Resume validation: engine hashes first 2048 bytes (0x800) of the target file when present, then
  while rebuilding compares each part file's first 2048 bytes and stored offsets with that
  fingerprint; if several parts match the start-of-file fingerprint, all except the first are
  deleted, the chain head is reset and the chunk list recreated. — `FUN_00561280` @0x561280,
  `FUN_005bf980` @0x5bf980 (VA 0x7444f8).
- A user-facing diagnostic says the engine falls back to one connection when data newly received on
  several connections does not match data downloaded earlier. — VA 0x721fb0 (message-table
  initializer reference only; call site not traced). Unreferenced old part files in the temp
  folder are detected and offered for deletion (VA 0x720470).
- Speed limiter config: an enable flag (DWORD) and an 8-byte rate value are read/saved in user
  settings. Actual throttling enforcement point was not located. — `FUN_005bdb20` @0x5bdb20 (VAs
  0x744268, 0x744258).
Temp files, assembly and error states
- Each chunk gets its own part file, named from the chunk-list base name plus the chunk id, created
  at chunk creation and reopened by name on resume. — `FUN_00560690` @0x560690, `FUN_00561db0`
  @0x561db0, `FUN_005619a0` @0x5619a0.
- Temporary-file naming patterns exist for a single-file container and an intermediate skip stage
  (VAs 0x73b450, 0x73c2c4); the single-chunk path renames its part file to final, and the
  leading-bytes skip path uses an intermediate file. — `FUN_00562870` @0x562870 (VAs 0x73c2c4,
  0x73c268, 0x73c354).
- Final assembly walks the chunk chain in order, appends each completed part to the
  target with a buffered copy capped at 6 MiB per buffer (0x600000), checks free disk space before
  adding work, deletes each part after copy, handles replacing existing target and restore-on-
  failure, and reports assemble/rename/delete/disk-full errors. — `FUN_00562870` @0x562870,
  `FUN_0055f030` @0x55f030 (disk check `FUN_0055c3d0`; VAs 0x73b710, 0x73b450, 0x73c354, 0x73b758).
- Disk-full handling includes a preflight free-space check returning failure plus messages for low
  space on destination/temp drives (VAs 0x72d6cf, 0x72e926, 0x72e945). — `FUN_0055f030` @0x55f030,
  `FUN_00562870` @0x562870.
- Write/socket errors log received vs written byte counts, roll back, and surface timeouts or
  disconnects for reconnect (`FUN_0056cdb0` @0x56cdb0, VA 0x73d388; VA 0x72df10).
- No whole-file SHA/MD5/CRC verification was observed in strings or the join path; only a
  download-time CRC diagnostic exists (VA 0x724c00, message-table reference only). Size
  consistency is implicit via Content-Length/Content-Range, chunk end offsets, and final size
  logging in assembly (VA 0x73b758); unknown-size completion warns the file may be incomplete (VA
  0x72d330), and a rebuild-failed error exists (VA 0x72d658). — `FUN_00562870` @0x562870.
## 2. Inferred behaviors

- INFERENCE: The initial request learns size/range support (Content-Length, Content-Range,
  Accept-Ranges) before splitting; the whole-file chunk exists first and extra connections come
  only from the growth check. Reason: initial chunk setup creates the whole-file chunk first; the
  request builder omits Range for 0/0; the header parser reads totals/accept-ranges.
  — observed citations: `FUN_00561280`, `FUN_0058e630`, `FUN_0058fb50`.
- INFERENCE: Growth is gated on "enough remaining work / slowest connection healthy": the 85%
  comparison and slowest-connection selector imply extra connections are added only when current
  connections can usefully be split. Reason: `FUN_0059a330` percentage gate and `FUN_0059a930`.
- INFERENCE: Range-ignore fallback is a single full-body GET from offset 0, not reconciling
  overlapping ranges. Reason: 200 branch starts at 0; non-206 at non-zero start resets to zero and
  recreates the chunk list. — `FUN_00595e80`, `FUN_0059ffa0`; RFC 9110 §15.3.1/§15.3.7.
- INFERENCE: Resume safety is heuristic, not cryptographic (2048-byte start fingerprint, offset/
  order checks); mismatch triggers deletion/restart. Reason: `FUN_005bf980` and diagnostics for
  start-of-file duplicates/data corruption.
- INFERENCE: Validators are advisory: If-Modified-Since on some resume requests, 304 accepted,
  Last-Modified mismatch warns; If-Range semantics are not enforced client-side. Reason: no
  If-Range emission path; it is dropped from user headers; mismatch only produces a notice.
  — `FUN_0058e630`, `FUN_0058fb50`, `FUN_005defe0`; RFC 9110 §13.1.3/§13.1.5.
- INFERENCE: Retries restart the affected connection from the last committed offset immediately
  (one branch adds 2500 ms); no exponential backoff counters were found. Reason: audit thresholds
  and restart-type branches. — `FUN_00589220`, `FUN_0059ffa0`; RFC 9110 §9.2.2.
- INFERENCE: one temp-file pattern likely covers a single per-download container while the
  base+id pattern names per-chunk parts; base-path construction was not traced. Reason:
  chunk creation/insertion vs final assembly naming. — `FUN_00560690`, `FUN_00562870`.
- INFERENCE: The CRC notice likely applies to embedded-format checks or part validation, not a
  final digest; no whole-file hash code/strings exist. Reason: exhaustive string scan found only
  auth/TLS/certificate hashes. — VA 0x724c00; no hash routine in `FUN_00562870` join path.
## 3. Public standard mapping

- Byte ranges and range requests: RFC 9110 §14.1.1, §14.1.2, §14.2; 206 Partial Content §15.3.7;
  200 OK §15.3.1; 416 §15.5.17; Accept-Ranges §14.3; Content-Range §14.4.
- Multipart range responses and boundary: RFC 9110 §14.6, §8.3.
- Conditional requests/validators: If-Modified-Since §13.1.3, If-None-Match §13.1.2, If-Match
  §13.1.1, If-Range §13.1.5, ETag §8.8.3, Last-Modified §8.8.2, 304 §15.4.5, If-Unmodified-Since
  §13.1.4, precondition evaluation §13.2.
- Retry-After §10.2.3; idempotent GET retry safety §9.2.2.
- Framing used when reading ranges: Content-Length RFC 9110 §8.6; chunked transfer coding RFC 9110
  §7.1 and RFC 9112 §6.3, §7 (client sends HTTP/1.1).
- Part-file layout, chunk registry and assembly have no HTTP standard equivalent (implementation
  policy); offset arithmetic must match Content-Range semantics above (RFC 9110 §14.4).
## 4. Open questions

1. What determines the first split threshold/chunk size? Hidden code around 0x5620cf-0x56281f
   contains constants 11680 (0x2da0), 23360 (0x5b40), 46720 (0xb680), 23363 (0x5b43) and chunk-
   insert diagnostics, but Ghidra did not form one function there (fragmented by no-return
   exception blocks); fixed-size vs adaptive splitting is unresolved.
2. Exact semantics of `FUN_005bdae0`/`FUN_005bdab0` in the growth condition and what session
   counter +0x1e4 represents.
3. Is the 416 special case limited to stream/flv protocol types or general HTTP downloads?
4. When exactly is If-Modified-Since emitted (all resumes vs stored Last-Modified/Date only), and
   what happens on 304 vs 200 with changed Last-Modified?
5. Per-connection/per-download retry limit and terminal failure behavior; no counter/limit found
   (queue text implies indefinite retry).
6. Where speed limiting is enforced (per-connection bytes/sec and sleep/yield point); only config
   read/save and UI strings located.
7. Exact call site/condition for the "data corruption -> single connection" fallback and whether
   the 2048-byte fingerprint check also runs during live receive (not only resume).
8. Chunk-list base filename/temp directory layout and default temp path resolution.
9. Whether `Retry-After` responses cause a delay (header name is in the parser table, no delay use
   traced).
10. 4xx/5xx (other than 401/407/416) and TLS error mapping; whether partial temp files are kept or
    removed on fatal failure.
