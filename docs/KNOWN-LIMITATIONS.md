# Known limitations

## G1 — Windows native link environment (2026-12-28)

- **Visual Studio Build Tools are not required, but the Windows 10/11 SDK is.**
  `scripts/native.cmd` links with the vendored CRT shim in `tools/crt-shim/` plus
  the newest installed Windows Kits 10 x64 `um`/`ucrt` libraries and headers
  (`Lib\<ver>\um\x64`, `Lib\<ver>\ucrt\x64`, `Include\<ver>\{ucrt,um,shared}`).
  A machine without that SDK still fails to link; the wrapper prints
  `native.cmd: Windows SDK 10 x64 libs not found under ...` and lets the linker error out.
- **Use `scripts\native.cmd`, or `blood check` for the typecheck-only step.** Running bare `blood test`
  from a plain prompt does not set `LIB`/`INCLUDE`, so link still fails with
  `could not open 'legacy_stdio_definitions.lib' / 'msvcrt.lib' / 'vcruntime.lib'`.
  `scripts\native.cmd` also sets `BLOOD_CC` (default LLVM path), `BLOOD_TEST_COHORT=0`,
  and `BLOOD_NO_VERDICT_CACHE=1`; bare `blood test` does not.
- **The shim is a test/link compatibility stub, not a full MSVC CRT.** It provides
  startup, `printf`/`snprintf`, memory helpers, `__chkstk`, TLS directory, and import
  libraries for UCRT/vcruntime exports. No C++ exception runtime, SEH, or full stdio.
  It is sufficient for the native Blood test binaries built and run here.
- **CI Windows job is committed to the workflow file but not executed in this session.**
  `.github/workflows/ci.yml` now has `native-windows` on `windows-latest`: downloads the
  pinned Blood 0.0.25 release archive through upstream `tools/install/install.ps1`
  (verified by upstream SHA-256), adds Blood to `GITHUB_PATH`, then runs
  `scripts\native.cmd test`. Local repo policy gave git write/push/trigger to the root agent,
  so no workflow run exists yet. The job assumes standard `windows-latest` image content
  (LLVM clang + Windows SDK); that assumption is unverified until the workflow is pushed
  and triggered (`workflow_dispatch` added).
- **Existing Ubuntu `test` job is still the P0 placeholder** (installs nothing, then runs
  `blood check`). Left unchanged by G1; the Windows native job is the G1 CI item.

## G4 — TLS 1.2, session resumption, proxy CONNECT (2026-12-28)

- **TLS 1.2 and older are unsupported; TLS 1.3 only.** `pkg/tls` is a TLS 1.3 (RFC 8446) implementation
  (`handshake.blood:148 HS_TLS13 = 0x0304`; `handshake/client.blood:179-184` requires `supported_versions` 0x0304).
  `tls.ClientConfig` (`types.blood`) exposes only `server_name`, `roots`, `alpn`, `sig_schemes` — no version/fallback knob.
  `engine/protocols/http.blood:1122-1180 tls_connect` maps every handshake failure to `ProtoError.Tls` and never falls
  back to plaintext. Existing unit test `open fails https closed when the peer answers plaintext` passed
  (`blood test engine -k 'open fails https closed'` → `listed=0 picked=1 executed=1 passed=1 failed=0`, exit 0).
  Runtime probe (`tools/g4_tls_limits_probe.py`) against a TLS 1.2-only Python server: server logged two
  `SSLError: [SSL: UNSUPPORTED_PROTOCOL] unsupported protocol` handshake failures, 0 HTTP requests, 0 bytes sent;
  the job stayed `connecting` with `bytesDone=0` and was cancelled by the probe. No plaintext downgrade occurred,
  but note the engine retries this protocol failure instead of reaching a terminal `error` state immediately.
  Strategies tried: (1) inspect `pkg/tls` source/API and confirm TLS 1.3 only, (2) search the package for version,
  fallback and resumption knobs (none), (3) runtime TLS1.2-only server probe plus fail-closed unit test. Adding TLS 1.2
  needs changes inside the external `pkg/tls` package (not in this repo); closed-with-limitation.
- **TLS session resumption (and 0-RTT) is unsupported.** `pkg/tls/handshake/client.blood:459` says NewSessionTicket is
  "Parse but never cache it"; `tls.ClientConfig` has no ticket/PSK/resumption field. Runtime probe: two independent
  Blood downloads against one TLS 1.3 fixture both completed with matching SHA-256 (2 MiB each); the server recorded
  two TLSv1.3 handshakes with `session_reused=false` both times. No ticket cache exists to use in engine-only scope;
  closed-with-limitation.
- **HTTP proxy CONNECT is unsupported and proxy environment variables are ignored (not fail-closed).** Engine
  settings/job/API have no proxy fields; `engine/protocols/http.blood:1257+ open` resolves and connects directly to
  the target (`tls_connect` wraps that socket); only `Proxy-Authorization` header filtering exists
  (`engine/engine/transfer.blood:402`, `engine/statestore/store.blood:98`). Runtime probe with `HTTPS_PROXY`,
  `HTTP_PROXY` and `ALL_PROXY` set to a local recording proxy: the proxy received 0 connections, the engine made a
  direct request to the target fixture and completed the 1 MiB download with matching SHA-256. There is no CONNECT
  code path to fail closed, and proxy environment variables are not read. Do not rely on proxy env vars; support needs
  a proxy setting plus CONNECT transport in `engine/protocols`. Strategies tried: (1) inspect settings/API/job schema
  and HTTP open path, (2) search for `proxy`/CONNECT handling, (3) runtime env-var proxy probe. Closed-with-limitation.
- Evidence: `logs/g4-tls-limits-probe.json`, `logs/g4-tls.md`; rerun
  `python tools/g4_tls_limits_probe.py build/pd_gate-g4.exe`.

