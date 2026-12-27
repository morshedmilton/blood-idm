# PJ engine tests — 2026-12-27

Toolchain: blood 0.0.25; clang 23 (C:\Program Files\LLVM\bin\clang.exe); Windows SDK 10.0.26100.0.
Native link used a local temp CRT shim (C:\Users\morsh\AppData\Local\Temp\blood-msvc-shim) because Visual Studio C++ build tools are not installed in this environment.

| Command | Result |
|---|---|
| `blood check` | `ok: check` |
| `blood test engine` | `ok listed=0 picked=105 executed=105 passed=105 failed=0 skipped=0 refused=0` |

Env for the test run: `BLOOD_CC=clang.exe`, `BLOOD_TEST_COHORT=0`, `BLOOD_NO_VERDICT_CACHE=1`, `LIB=<shim>;...\um\x64;...\ucrt\x64`, `INCLUDE=...\ucrt;...\um;...\shared`.

Changes covered:
- `engine/protocols/http.blood`: `https://` now dials TCP, runs a TLS 1.3 client handshake through `tls.io` with `tls.TrustStore.system()` anchors, hostname/expiry/chain verification, ALPN `http/1.1`, then sends/reads through `tls.io.Stream`; any failure closes the transport and returns `ProtoError.Tls` (no plaintext fallback).
- `engine/package.blood` + `package.lock`: deps `tls` and `tls.io` (v0.0.25 lock, commit 427981f4d5a5).
- Capability threading (`std.sys.Random`, `std.sys.TlsRoots`) through transfer, queue `LiveExec`, `app.main`, `gate.main` and tests.
- Fixed misleading multi-line header test in `engine/api/api_it_tests.blood` to use the real object-shaped `headers` param.

Gaps: TLS 1.2-only servers, session resumption, 0-RTT, HTTP/2 and proxy CONNECT are not supported (tls.io is TLS 1.3 only, ALPN offers http/1.1).


## PD gate / TLS fixture (2026-12-27)

- `tests/pd_gate.py` gained a TLS leg (`--tls-pem/--tls-cert/--tls-key`): 4 TLS scenarios (fresh 1 GiB/24 segments, resume-after-kill, pause/resume, 32 MiB/s speed cap) next to the 4 cleartext ones. `scripts/pd-gate.cmd` passes `tests/fixtures/tls/{ca.pem,server-chain.pem,server.key}`.
- `engine/engine/gate.blood`: gate driver only reads `BLOODIDM_TLS_ROOT_PEM`; when set it provides `std.sys.TlsRoots.Test` and pins that PEM as the sole trust anchor for the fixture. Production app still uses `std.sys.TlsRoots.Live` (system store).
- Result: `cmd /c scripts\pd-gate.cmd` -> rc 0, all 8 scenarios PASS, 315.3 s (`logs/pd-gate.md`).
- Note: `scripts/native.cmd` requires MSVC C++ libs; here the cmd ran with `LIB`/`INCLUDE` pointing at the temp CRT shim + Windows SDK libs (same env as above).
- Known gap: the TLS speed-cap scenario finished in 132.26 s (avg 8.12 MB/s, max speedBps 8,519,680) vs 36.33 s for HTTP; within cap bound so the gate passes, cause not investigated.
