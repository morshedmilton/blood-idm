# Blood IDM — P2 triage (phase PM)

- Date (UTC): 2026-12-27
- Scope: open P2 findings from `logs/hardening-review.md` (H-03..H-07, H-09; H-08 delegated to the shell agent).
- No commit/push made; `STATE.json`, `engine/package.blood`, `engine/protocols/http.blood`, `ext/`, `shell/`, `installer/` untouched by this triage.

## Baseline (before any edits)

| Command | Result |
|---|---|
| `cmd /c scripts\native.cmd test engine` | **exit 2**, `listed=0 picked=105 executed=0 passed=0 failed=0 skipped=0 refused=105` — every test refused at link: `lld-link: error: could not open 'legacy_stdio_definitions.lib' / 'msvcrt.lib' / 'vcruntime.lib'` (MSVC BuildTools has no VC Tools/MSVC CRT libs on this machine) |
| `blood check` | `ok: check`, exit 0 |
| `blood test --engine vm engine` (informational fallback) | exit 2, `picked=105 executed=73 passed=73 failed=0 refused=32` (refused = native-only host effects) |
| `blood test --engine vm` (all packages, informational) | exit 2, `picked=150 executed=110 passed=110 failed=0 refused=40` |

The native baseline is red for an environment reason (missing MSVC CRT import libraries), not a source failure: the same command's history in `logs/hardening-review.md` was 150/150 with the CRT present. No native test or native build could be executed in this session; VM-lane pure tests and `blood check` were used as the executable checks. This is recorded as a gap, not hidden.

## Triage decisions

| ID | Severity | Decision | Reason / change | Test evidence |
|---|---|---|---|---|
| H-03 | P2 | **FIXED** | `engine/api/methods.blood`: `download.add` now upserts the job's sanitized headers into `credentials.json` via `Store.save_secrets(site_key(j.url), j.headers)` after `add_job`, matching engine-spec §5.3.7 / FR-55 (cookies are already folded into `j.headers` by `begin_job`; `save_secrets` filters to Authorization/Proxy-Authorization/Cookie). Propagated `bloodidm.os` need through `dispatch.blood` and `api/http.blood` (`serve_conn`, `conn_worker`). | New assertions in `engine/api/api_it_tests.blood` (test `serve loopback...`): after `download.add` with `Authorization` + cookie, `credentials.json` contains both secret values and `state.json` contains neither. Compiles (`blood check` exit 0); **native execution blocked by missing CRT**, VM lane refuses this test as host-effects. |
| H-04 | P2 | **WONTFIX** | `state.json` and `engine.log` contain no token, cookie, Authorization, or header values by construction (`state.json` writes `headers: []`; log call sites format only paths/static reasons). They live under the per-user `%LOCALAPPDATA%\BloodIDM` profile with the inherited user-profile ACL. Making them owner-only either needs a new DACL-apply helper in `engine/os` (FFI, outside this triage's ownership) or rewriting the whole append-only log per line (changes append semantics and can lose concurrent lines). Low risk; revisit if data_dir moves outside the user profile or log content grows sensitive fields. | Not changed; no test added. |
| H-05 | P2 | **WONTFIX** | Test-only gap: `write_owner_only` already applies SDDL `D:P(A;;GA;;;OW)` and is used by `api.json`, `credentials.json` and `save_secrets`; the PH review verified the code path manually. Blood's stdlib exposes no process-spawn/ACL-query API, so an automated DACL assertion would require new FFI in `engine/os` (outside ownership) or an external harness. Keep as follow-up when an OS-ACL test seam exists. | No code change; DACL assertion remains manual. |
| H-06 | P2 | **WONTFIX** | Single-instance check (descriptor + alive pid + authenticated loopback ping) is the frozen engine-spec design; the TOCTOU window is a known residual (review cites spec decision note). Closing it needs an OS named mutex/new spec decision, not a small triage fix; no observed double-launch failure. | Not changed. |
| H-07 | P2 | **FIXED** | `nmh/engine_client.blood`: added `reply_fits_frame(body_len)` (`body_len + 1024 <= MAX_MESSAGE_BYTES`, leaving room for the response/event wrapper). For a 200 engine reply that would not fit one 1 MiB frame, `call_at` now returns `RpcFail.Errored{ code: E_TOO_LARGE }` instead of passing a >1 MiB result to `encode_frame` (which closed the port). `messages.blood` already maps `data.code=E_TOO_LARGE` to a protocol error frame. Replies over the 2 MiB HTTP read cap still fail as `E_ENGINE_UNAVAILABLE` (also an error frame, not a close). | Unit assertions added in `nmh/nmh_tests.blood` test `error mapping...`: `E_TOO_LARGE` mapping plus `reply_fits_frame` true/false boundaries. `blood test --engine vm nmh -k "error mapping"` → `picked=1 executed=1 passed=1 failed=0 refused=0`. Full socket-path oversized reply not run (native blocked). |
| H-08 | P2 | **DELEGATED** | WebView2 shell glue is owned by the shell agent; not triaged here. | — |
| H-09 | P2 | **FIXED** | `engine/api/http.blood`: after percent-decoding, `segment_is_windows_tricky` rejects any segment ending in space/dot or containing `:` (Windows trailing-space/dot aliases and ADS `name:stream`). Existing `..`/backslash/absolute checks unchanged. | Tests added in `engine/api/api_tests.blood` (`..%20`, `..%2e`, `%2e%2e%20`, trailing space, trailing dot, `::$DATA`, `a:b`). `blood test --engine vm engine -k ui_file_path` → `picked=1 executed=1 passed=1 failed=0 refused=0`. |

## Verification commands run after edits

| Command | Real result |
|---|---|
| `blood check` | `ok: check`, exit 0 |
| `blood test --engine vm engine -k ui_file_path` | `ok listed=0 picked=1 executed=1 passed=1 failed=0 skipped=0 refused=0`, exit 0 |
| `blood test --engine vm nmh -k "error mapping"` | `ok listed=0 picked=1 executed=1 passed=1 failed=0 skipped=0 refused=0`, exit 0 |
| `blood test --engine vm engine` | exit 2, `picked=105 executed=73 passed=73 failed=0 skipped=0 refused=32` (same pass count as baseline; refused are native-only) |
| `blood test --engine vm nmh` | exit 2, `picked=33 executed=25 passed=25 failed=0 skipped=0 refused=8` |
| `blood test --engine vm` | exit 2, `picked=150 executed=110 passed=110 failed=0 skipped=0 refused=40` |
| `blood test --engine vm engine -k "serve loopback"` | `refused ... host effects require native execution`; `picked=1 executed=0 passed=0 refused=1` (H-03 integration assertions not executable here) |
| `cmd /c scripts\native.cmd test engine` | exit 2, `picked=105 executed=0 passed=0 refused=105` (linker missing CRT libs, unchanged from baseline) |
| `cmd /c scripts\native.cmd build engine.app.main -o %TEMP%\BloodIDM-pm-triage.exe` | exit 1, linker missing `legacy_stdio_definitions.lib`, `msvcrt.lib`, `vcruntime.lib`; `build/BloodIDM.exe` was not replaced |
| `node scripts/bench.mjs` | exit 0, 1 GiB × (16 then 1 connections), both `complete`, sha256 matched; see `logs/bench.md` |

## Files changed (this triage)

- `engine/api/methods.blood` — H-03 `save_secrets` wiring in `download.add` (+ `bloodidm.os` need).
- `engine/api/dispatch.blood` — propagate `bloodidm.os` need to `handle_rpc`/`handle`.
- `engine/api/http.blood` — H-09 Windows trailing-space/dot/ADS path rejection (+ `bloodidm.os` needs on `serve_conn`/`conn_worker`).
- `engine/api/api_it_tests.blood` — H-03 integration assertions (`secrets-persist`, `secrets-not-in-state`).
- `engine/api/api_tests.blood` — H-09 Windows alias test cases.
- `nmh/engine_client.blood` — H-07 `reply_fits_frame` + `E_TOO_LARGE` on oversized successful reply.
- `nmh/nmh_tests.blood` — H-07 mapping/size-threshold assertions.
- `scripts/bench.mjs`, `logs/bench.md` — benchmark harness + measured 1 GiB results (plain HTTP; HTTPS leg deferred).
- `logs/p2-triage.md` — this file.

## Gaps / follow-ups

- Native test/build lane is blocked in this environment: MSVC BuildTools lacks `VC\Tools\MSVC\*\lib\x64\{msvcrt,vcruntime,legacy_stdio_definitions}.lib`; install the Visual Studio C++ desktop workload (or run from an x64 Native Tools prompt with CRT libs present) then re-run `cmd /c scripts\native.cmd test engine` and `cmd /c scripts\native.cmd test nmh`.
- H-03's end-to-end assertion and H-07's real oversized-reply socket path are compile-checked/unit-checked only; run natively once the CRT is restored.
- `build/BloodIDM.exe` used for the benchmark is the pre-existing prebuilt binary; current source could not be relinked here, so the bench does not measure the triage edits.
- HTTPS benchmark leg deferred: engine TLS is not wired (documented gap; HTTPS downloads stay in `connecting`).
