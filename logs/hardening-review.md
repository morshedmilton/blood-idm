# Blood IDM — Hardening Review (PH)

- Date (UTC): 2026-12-26
- Scope: AGENT.md §3 PH hardening areas (a)–(g); source only (no new features, no refactors).
- Method: every finding below cites the file and line read in this session; every "verified" line cites a command actually run in this session (see §Verification commands).
- Summary: **0 open P0, 0 open P1**. P1 fixed in this phase: **1** (cross-origin redirect leaked `Proxy-Authorization`). P2 fixed: **1** (NMH `encode_frame` accepted 0/1-byte frames). P2 open/documented: **8**.

| ID | Area | Severity | Status | Summary |
|---|---|---|---|---|
| H-01 | (a) secrets on redirect | **P1** | **fixed** | Cross-origin redirect dropped `Authorization`/`Cookie` but kept `Proxy-Authorization`; store already treats it as a secret. |
| H-02 | NMH framing | P2 | fixed | `encode_frame` accepted 0/1-byte payloads that `next_frame` rejects as `BadLength` (§3). |
| H-03 | (a) cookie persistence | P2 | open | `Store.save_secrets` has no production caller; `credentials.json` is only loaded, never written. |
| H-04 | (a)/(g) file ACLs | P2 | open | `state.json` and `engine.log` use the inherited user-profile ACL, not owner-only; no secret headers/token inside. |
| H-05 | (g) DACL test coverage | P2 | open | `write_owner_only` sets a protected owner-only DACL, but the test only round-trips content, not the ACL. |
| H-06 | (g) single instance | P2 | open | Descriptor + alive pid + authenticated ping (as specified); TOCTOU race if two engines boot at once. No OS mutex/lock file. |
| H-07 | (c) NMH outbound size | P2 | open | Host accepts engine replies up to 2 MiB but `encode_frame` caps 1 MiB; an oversized reply closes the port instead of an error frame. |
| H-08 | (f) WebView2 shell | P2 | open | Shell glue is not in the repo; token injection (`window.bloodShell.config`) is verified only by frontend unit/static tests. |
| H-09 | (b) traversal test gap | P2 | open | `ui_file_path` tests lack a Windows trailing-space/dot case (`%2e%2e%20`); manual Win32 probe rejects it. |

---

## (a) Token / secret handling — no token, Cookie or Authorization in logs, error text or API responses

**Verified (no finding):**

- Token generation and comparison: `fresh_token()` draws 32 random bytes and hex-encodes to 64 lowercase hex (`engine/api/http.blood:45`); `token_matches` compares all 64 bytes without early exit and rejects non-lowercase-hex (`engine/api/http.blood:25`). Unit coverage `engine/api/api_tests.blood:4`.
- Descriptor `api.json` written with owner-only DACL (`engine/api/http.blood:66`, call at `:74` → `engine/os/os.blood:67`).
- `/rpc` requires exact `Host: 127.0.0.1:<port>` (`engine/api/dispatch.blood:176`), rejects a foreign `Origin` when present (`:202`), and requires `Authorization: Bearer <token>` (`:218`, `:225`). `Content-Type` must be `application/json` (`dispatch.blood:206-214`). Missing/wrong token → 401 without echoing the presented value (`engine/api/params.blood:47`).
- Error text is static: `ApiError.message()` / `data_json()` carry only field names, scheme, jobId or state — never header values or tokens (`engine/api/errors.blood:53-112`).
- Secrets never reach persisted job state: `is_secret_header_name` covers `authorization`, `proxy-authorization`, `cookie` (`engine/statestore/store.blood:96`); resume encode drops them (`:199-206`), decode drops them (`:437-441`); `state.json` writes `headers: []` (`engine/queue/state.blood:424`). Tests assert `Authorization`/`Bearer` absent from the resume file (`engine/statestore/store_tests.blood:105`).
- `engine.log` lines are paths/reasons only: `Store.append_log` writes the given line verbatim (`engine/statestore/store.blood:629`); call sites are `quarantined <path> -> <dst>` (`engine/queue/boot.blood:109`), `orphan <path>` (`boot.blood:279`) and `refused <path> <static reason>` (`engine/statestore/store.blood:775-783`). No token/cookie/header values are formatted into them.
- Job views returned by the API omit request headers (`engine/api/views.blood` has no header fields; test asserts the exact job JSON shape `engine/api/api_tests.blood:85`).
- Cross-origin redirect strips secret headers (`engine/engine/transfer.blood:684`), now including `Proxy-Authorization` (H-01).
- UI never logs or embeds the token: it is read from the shell config and sent only in the `Authorization` header (`ui/js/api.js:8-18`, `:35-36`, `:53`); no token literal in static files (verified by `grep` over `ui/index.html ui/js ui/styles`).
- NMH reads the descriptor (`nmh/descriptor.blood:38`, shape check `:23`), uses the token only in the HTTP `Authorization` header (`nmh/engine_client.blood:179`), and writes only protocol frames to stdout (`nmh/main.blood:3-21`, `:183`).
- `credentials.json` is written owner-only (`engine/statestore/store.blood:864-901`), filtered to secret headers only (test `engine/statestore/store_tests.blood:278-292`).

**Findings:**

- **H-01 (P1 — fixed).** `header_is_secret` on the redirect path only matched `authorization` and `cookie` (`engine/engine/transfer.blood:400-402` before the fix), while the state store already treats `proxy-authorization` as a secret (`engine/statestore/store.blood:96-100`) and neither the extension deny-list (`ext/src/core/handoff.js:10-27`) nor `is_engine_managed` (`engine/engine/job.blood:408-414`) blocked it. A `Proxy-Authorization` custom header was therefore forwarded to a different origin after a 3xx redirect.
  - Fix: `engine/engine/transfer.blood:400-404` now also drops `proxy-authorization` in `drop_secret_headers`.
  - Test: `engine/engine/transfer_it_tests.blood:660-730` sends `Authorization`, `Cookie` and `Proxy-Authorization`, and the loopback fixture records all three (`:18`, `:175`, `:372`); the redirect target must receive none.  - Verified: `cmd /c "scripts\native.cmd test engine -k redirect"` → `ok listed=0 picked=1 executed=1 passed=1 failed=0 skipped=0 refused=0`.
- **H-03 (P2 — open).** `Store.save_secrets` (`engine/statestore/store.blood:864`) has no production call site; transfer only calls `load_secrets` (`engine/engine/transfer.blood:1894`). Cookies/`Authorization` are not persisted to `credentials.json`, so they are re-derived only from the API request/in-memory headers on resume inside the same process. Functional gap, not a leak.
- **H-04 (P2 — open).** `state.json` (`engine/statestore/store.blood:676-679`) and `engine.log` (`:629-637`) are written with the normal inherited ACL (owner-only DACL is applied only to `api.json` and `credentials.json`). They contain URLs/paths/settings but no secret headers (`state.blood:424`, `store.blood:199-206`) and no token. Risk depends on the user-profile ACL of `<data_dir>`.

## (b) Path traversal — `ui_file_path`, store assemble

**Verified (no finding):**

- `ui_file_path` (`engine/api/http.blood:137-163`): rejects a leading `/` and `\` (`:143-144`), raw `..` segments (`:145`), undecodable `%` (`:146`), NUL after percent-decoding (`:151`), and `..`/`\` again after decoding (`:152-153`); then normalizes `root + target` and requires the normalized result to stay under the normalized root with a trailing separator (`:155-161`). Tests: `engine/api/api_tests.blood:20-40` (`..`, `%2e%2e`, `..%5c`, `..\`, `//etc/passwd`, `bad%zz`, `%00`); integration test asserts `/ui/../api.json` → 404 (`engine/api/api_it_tests.blood:311-312`).
- UI static route requires `GET` (`engine/api/dispatch.blood:181-183`) and serves only files under `ui_root`; the Host check runs before all routing (`dispatch.blood:176`).
- `Store.assemble` (`engine/statestore/store.blood:1010`): requires `dest_dir` absolute (`:1067`), requires `filename` to be non-empty and exactly equal to `sanitize_filename(filename)` (`:1069-1074`), and joins dest/staging under `dest_dir` (`:1076`, `:1096-1099`). `sanitize_filename` replaces `< > : " / \ | ? *` and control bytes, trims trailing spaces/dots, rejects `.`/`..`, prefixes device stems (`CON`, `NUL`, `COM1`…), and caps at 255 bytes (`engine/engine/job.blood:247-337`). `Job.dest_path` joins only `dest_dir` + the sanitized filename (`job.blood:240-245`).
- Manual host probe: Win32 (`cmd /c type "<root>\ui\.. \secret.txt"` and `.../secret.txt`) returns `The filename, directory name, or volume label syntax is incorrect.` (no read).

**Finding:**

- **H-09 (P2 — open, test gap).** No automated case covers Windows trailing space/dot (`/ui/..%20/state.json`) or colon/ADS names in `ui_file_path`; the host probe above rejects `.. ` but this is environment behaviour, not asserted by a test. Suggested addition to `engine/api/api_tests.blood:20-40`.

## (c) Input bounds — HTTP header/body, NMH 1 MiB, depth 8, batch 200

**Verified (no finding):**

- Engine HTTP client/parser: `MAX_HEADER_BYTES = 65_536`, `MAX_HEADERS = 100` (`engine/protocols/http.blood:4-6`), enforced at `:314-323`, `:561-596`, and on the open path `:1028-1062`; tests `http_tests` (suite passed in matrix).
- Engine API server: request line ≤ 8,192 (`engine/api/http.blood:20`), header section ≤ 65,536 (`:22`) and ≤ 64 headers (`:23`; enforced `parse_request_head` `:271`), body ≤ 2 MiB (`engine/queue/types.blood:18`) with 413 on `Content-Length` over the cap (`engine/api/http.blood:439-443`) and a second check in `dispatch.blood:227`; integration tests 413 at `engine/api/api_it_tests.blood:298-305`. Idle connections time out after 60 s (`http.blood:20`, `:343`, `:511`), API serve scope caps concurrency at 16 (`http.blood:521-528`).
- API field bounds: URL/referer/pageUrl ≤ 8,192 (`engine/api/params.blood:261`), filename 1–255 (`:214`), header name ≤ 64 (`:181`), header value ≤ 4,096 (`:187`, `:205`), headers ≤ 64 (`:300`), cookies ≤ 500 (`:363`), settings keys ≤ 64.
- `download.batch.items` 1–200 (`engine/api/methods.blood:101-102`, `TooLarge{field:"items", limit:200}`).
- NMH framing: 1 MiB cap `MAX_MESSAGE_BYTES` (`nmh/framing.blood:4`), `next_frame` rejects 0/1-byte and >1 MiB lengths (`:40-45`); `encode_frame` now also rejects <2 bytes and >1 MiB (H-02, `:24-26`); main closes on `BadLength` without reading the payload (`nmh/main.blood:96-100`).
- NMH envelope: depth ≤ 8 (`nmh/envelope.blood:7`, `depth_within` `:120-161`, applied `:320`), id 1–64 chars (`:5`, `:273`).
- Fuzz/property tests added in `nmh/nmh_fuzz_tests.blood` (5 tests, bounded inputs, no panic/trap; see `logs/full-matrix.md`): random framing buffers/offsets (`:53`), 1 MiB length-prefix boundaries (`:78`), mixed object/array nesting at depth 8 (`:178`), malformed JSON soup (`:224`), byte-mutated valid requests (`:245`). Seeded `std.Tape` tests run 8 seeds each; `blood test --fuzz 50 nmh` runs the candidate search (4/4 pass).

**Finding:**

- **H-07 (P2 — open).** NMH accepts engine responses up to 2 MiB (`nmh/engine_client.blood:8`, `:231`), but `encode_frame` refuses frames > 1 MiB (`nmh/framing.blood:26`), so an oversized engine reply makes `write_out_frame` return false and the host closes the port (`nmh/main.blood:6-21`) instead of sending `E_TOO_LARGE`. The engine API has no response-size cap (`engine/api/http.blood` replies with `reply.body` as built). Low likelihood for typical responses; recommend an engine-side response cap.

## (d) NMH caller allowlist

**Verified (no finding):**

- `caller_ok` ignores `--*` args; accepts exactly one `chrome-extension://<id>` positional (optional trailing `/`, id must equal `CHROME_EXTENSION_ID`) or exactly two positionals where the first is a `.json` manifest path (>5 chars) and the second equals `FIREFOX_ADDON_ID`; everything else is rejected (`nmh/caller.blood:16-34`).
- `main` checks the allowlist before reading stdin and returns exit code 2 without writing stdout (`nmh/main.blood:181-184`).
- Host manifests pin the same IDs (`nmh/manifests/com.bloodidm.nmh.chrome.json`, `nmh/manifests/com.bloodidm.nmh.firefox.json`), and the manifest generators are tested (`nmh/nmh_tests.blood:376`, `nmh/nmh_it_tests.blood:739`).
- Unit tests cover accepted/rejected argv shapes (`nmh/nmh_tests.blood:296-341`). Matches spec §11 (`docs/specs/nmh-protocol.md` §11 gates 1–4).
- Note (by design, spec §11): this is defence in depth — any same-user process can also read `api.json` and talk to loopback with the token; the browser manifest is the primary gate.

## (e) Extension security FR-45 — no token in ext, address guard, no MAIN-world

**Verified (no finding):**

- Static lint is clean: `node ext/scripts/lint.mjs` → `lint: clean`, exit 0. It scans `src/` and `dist/` for `Bearer`, `api.json`, loopback literals, 64-hex token literals, `world: "MAIN"`, blocking webRequest, `onBeforeSendHeaders`, `fetch/XHR/WebSocket`, `eval/new Function` (`ext/scripts/lint.mjs:23-37`), inline scripts/handlers/remote scripts in HTML (`:79-86`), and `connectNative`/`nativeMessaging`/imports inside `content/` (`:87-92`).
- Manifest: content script is isolated world (no `world` key; `ext/src/manifest.json:20-25`), `extension_pages` CSP is `script-src 'self'; object-src 'self'` (`:28-29`), matches only `http://*/*` and `https://*/*` (`:22`). `<all_urls>` host permission and `webRequest` are observation-only needs (media sniffing), no blocking listeners; lint rejects `"blocking"` and `onBeforeSendHeaders`.
- Address guard: http/https only, length ≤ 8192 (`ext/src/core/url-guard.js:106-110`), blocks `localhost`, `*.localhost` (`:95`), all IPv4 loopback/private/link-local/reserved/CGNAT/multicast/reserved ranges (`:5-21`), IPv6 loopback/ULA/link-local/multicast/documentation/discard/v4-mapped/NAT64 (`:70-85`). Applied in `handoffAllowed` (`:123-127`) and covered by `ext/tests/url-guard.test.mjs` (in `node --test ext/tests`, 62/62 pass).
- Cookies filtered to the download host and token-shaped names/values, max 500 (`ext/src/core/cookies.js:25-36`); headers deny-list (`host`, `cookie`, `referer`, `content-length`, `range`, hop-by-hop, …) and CR/LF/NUL rejection (`ext/src/core/handoff.js:9-23`, `:57-71`); referer sanitized (`:79-86`).
- Content script only handles fixed message types and never references `connectNative` (`ext/src/content/content.js:43-50`, lint rule `ext/scripts/lint.mjs:88`); covered by `ext/tests/wiring.test.mjs` (in 62/62 pass).
- No token/descriptor knowledge in `ext/src` (grep + lint scan both empty for Bearer/api.json/64-hex/127.0.0.1).

## (f) CSP — no `unsafe-inline` / `eval`

**Verified (no finding):**

- Engine sends `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'` on every `.html` UI response (`engine/api/dispatch.blood:49-56`); integration test asserts the header is present (`engine/api/api_it_tests.blood:307-308`).
- `ui/index.html` uses only external local scripts/styles (`styles/tokens.css`, `styles/app.css`, `vendor/anime.min.js`, `js/app.js`), no inline `<script>` body, no `<style>`, no `style=`, no `on*=` attributes — asserted by `ui/tests/static.test.mjs` (CSP-safe markup test, lines 50-63).
- No `eval(`, `new Function(`, `document.write(`, `.innerHTML =` or inline handler props in `ui/js/*.js` — asserted by `ui/tests/static.test.mjs` (lines 65-77) and confirmed by grep (0 matches) over `ui/index.html ui/js ui/styles`.
- Extension pages: CSP in `ext/src/manifest.json:28-29`, lint rejects inline scripts/handlers/remote scripts (`ext/scripts/lint.mjs:79-86`); popup/confirm load only module scripts with `src` (`ext/src/popup.html:23`, `ext/src/confirm.html:24`).

**Finding:**

- **H-08 (P2 — open).** The WebView2 shell that loads `http://127.0.0.1:<port>/ui/` and injects the token via `window.bloodShell.config` is not present in this repo (`ui/README.md` is still the placeholder; ADR 0001 describes the shell). Token injection is covered only by frontend unit/static tests (`ui/tests/api.test.mjs`, `ui/tests/static.test.mjs`; 73/73 pass), not end-to-end in a shell.

## (g) Single instance + owner-only DACL

**Verified (no finding beyond P2 items):**

- Single instance: `boot` first calls `live_pid_of_descriptor` (`engine/queue/boot.blood:160-165`), which requires a valid v1 descriptor, 64-hex token, port ≠ 0, alive pid (`bloodidm.os.pid_alive`, `engine/os/os.blood:112-118`) and a loopback `ping` with the token answering 200 + `"ok"` within 1 s (`boot.blood:71-113`); otherwise `fail AlreadyRunning { pid }` without writing `api.json`/state (`boot.blood:162-163`). This matches the specified design (`docs/specs/engine-spec.md:1286`, decision note `:2328`). Test: `engine/queue/queue_it_tests.blood:49-102` (live descriptor → `AlreadyRunning` with no writes; dead pid and silent port → boot succeeds).
- Owner-only DACL: `bloodidm.os.write_owner_only` writes atomically then applies SDDL `D:P(A;;GA;;;OW)` (protected DACL, handle://owner-rights full access) with `SetFileSecurityA(path, DACL_SECURITY_INFORMATION, sd)` (`engine/os/os.blood:67-105`, SDDL at `:80`, `SetFileSecurityA` at `:88`). Used for `api.json` (`engine/api/http.blood:74`) and `credentials.json` (`engine/statestore/store.blood:900`). Descriptor deletion on shutdown `engine/api/http.blood:77-88`.

**Findings:**

- **H-05 (P2 — open).** The unit test named "write_owner_only writes owner-only file" (`engine/os/os_tests.blood:17-33`) only asserts the file exists and reads back equal; it does not query the ACL. Code path is implemented as above; a DACL assertion (e.g. via `icacls`/OS API in an integration test) is recommended.
- **H-06 (P2 — open).** The single-instance check is TOCTOU: two engines launched at the same moment with no descriptor can both pass `live_pid_of_descriptor` and open the same `state.json`/`api.json` (no OS mutex or lock file exists; `engine/statestore/store.blood` has no lock). Matches the spec's chosen mechanism (`engine-spec.md:1286`, `:2328`) but is a residual race; add an OS named mutex or exclusive lock file if simultaneous launch becomes possible. Related: the FR-31 AC4 production `main` message `Blood IDM is already running (pid <pid>)` (FRD.md:937) is not in the repo; only the PD gate driver maps `AlreadyRunning` to stderr `engine already running` + exit 3 (`engine/engine/gate.blood:133-135`).
- **H-02 (P2 — fixed).** `encode_frame` encoded 0/1-byte payloads into frames that `next_frame` classifies as `BadLength` (spec `docs/specs/nmh-protocol.md` §3: "frame whose length is 0 or 1 is a bad message"). Fixed `nmh/framing.blood:24-26` (`n < 2 || n > MAX_MESSAGE_BYTES` → `Err{error:n}`); test `nmh/nmh_fuzz_tests.blood:99-108` checks both refusals, and round-trip payloads are now 2..64 bytes (`:112`). Verified: `cmd /c "scripts\native.cmd test nmh"` → 33/33 pass.

---

## Verification commands (run in this session)

| What | Exact command | Result |
|---|---|---|
| Typecheck | `blood check` | exit 0, `ok: check` |
| Full matrix | `node scripts/full-matrix.mjs` | exit 0, 8/8 steps PASS; `logs/full-matrix.md` |
| Native blood tests (all) | `cmd /c scripts\native.cmd test` | 150 picked / 150 passed / 0 failed |
| NMH tests (post-fix) | `cmd /c scripts\native.cmd test nmh` | 33 picked / 33 passed |
| Redirect test (post-fix) | `cmd /c scripts\native.cmd test engine -k redirect` | 1 picked / 1 passed |
| NMH fuzz search | `cmd /c scripts\native.cmd test --fuzz 50 nmh` | 4 picked / 4 passed |
| UI tests | `node --test ui/tests` | 73/73 pass |
| Ext tests | `node --test ext/tests` | 62/62 pass |
| Ext lint | `node ext/scripts/lint.mjs` | `lint: clean`, exit 0 |
| Ext build | `node ext/scripts/build.mjs` | built chrome + firefox, exit 0 |
| Spike tests | `cmd /c scripts\native.cmd test spike` | 12/12 pass |
| PD gate (1 GiB e2e) | `cmd /c scripts\pd-gate.cmd` | exit 0, HTTP gate PASS (HTTPS documented gap) |
| VM lane (informational) | `blood test --engine vm` | 110 passed, 40 refused (native-only), exit 2 |

## Out of scope / gaps

- HTTPS e2e is a documented PD gap (see `logs/pd-gate.md`); not introduced here.
- WebView2 shell, production engine `main`, installer/signing, code-signing checks (PH gate items) are not present in the repo; this review covers only the code that exists.
