# G4 — TLS speed-cap profile/fix and TLS limits (2026-12-28)

## Scope

- Subtask A: root-cause and fix TLS speed-cap slowness in `engine/engine/transfer.blood`.
- Subtask B: TLS 1.2-only servers, session resumption, HTTP proxy CONNECT — determine what `pkg/tls` / engine exposes, implement feasible parts, verify fail-closed/limitations.

## Subtask A — root cause

Baseline (before edits): `logs/pd-gate.md` full 1 GiB TLS speed scenario:

- `tls_speed`: elapsed **132.259 s**, rate 8,118,464 B/s vs cap 33,554,432 B/s, `max_speed_seen` 8,519,680 (~8.12 MiB/s), expected min 31.998 s (3.6-4x slow).
- Small 8 MiB / 16 MiB/s server / 8 MiB/s cap TLS gate baseline (`logs/g4-tls-baseline-small.md`): `tls_speed` elapsed **4.494 s**, avg 1,866,552 B/s, `max_speed_seen` 2,129,920 (HTTP `speed` same fixture: 1.338 s, avg 6,267,749 B/s, max 6,946,816).
- Pacing profile with temporary trace helper (`logs/g4-tls-profile-baseline.md`, 8 MiB, cap 8 MiB/s, 16 conns): 513 reads, delivered 8,388,608 B; per-read sizes 16,384 B (511 reads) / 8,192 B (2 reads); pacer charged `READ_CHUNK_BYTES=65,536` per read = 33,619,968 B charged for 8,388,608 B delivered = **4.01x overcharge**; pace waits summed 3.425 s, actual sleeps 8.054 s; marker complete; engine elapsed 4.478 s.

Root cause: `tls.io.Stream.read` returns at most one TLS record (<=16 KiB) per call, but `engine/engine/transfer.blood` `stream_conn` paced every read iteration as if `READ_CHUNK_BYTES` (65,536 B) were delivered. That overcharged TLS by ~4x (effective rate ~cap/4); on top of that, pacing *before* the read left small waits while 16 connections' sleep jitter inflated wall time.

## Subtask A — fix

File changed: `engine/engine/transfer.blood` only (see `git diff -- engine/engine/transfer.blood`).

- Removed the pre-read fixed 64 KiB `Limiter.pace` + wait block.
- Added `let unpaced: u64 = 0` and, after a successful read/write of `n` bytes (`buf.clear()`), accumulate `unpaced += n`; when `unpaced >= READ_CHUNK_BYTES` (65,536), call `Limiter.pace(mut lim, spec.job_id, spec.job_cap_bps, unpaced, now_ns)`, reset `unpaced = 0`, and wait via `wait_tokens` (same pause/abort handling).
- Rationale: charge the actual bytes delivered, in 64 KiB quanta matching the existing HTTP pacing wait size, avoiding both the 4x overcharge and tiny per-record sleep jitter. Final `<64 KiB` tail per connection is not charged (same bound the gate allows: `expected_min=(total-64KiB)/cap`, avg rate <= `cap+64KiB`).
- No cap/threshold weakening in `tests/pd_gate.py`; no harness edits were needed. All temporary `pace_trace`/`BLOODIDM_PACE_TRACE` trace code and `tools/g4_pace_profile.py` were removed after profiling.

### Intermediate single-read-charge profile

After charging each read's actual `n` (before batching), `logs/g4-tls-profile-after.md` (same small config): elapsed **1.578 s** (from 4.478 s), avg 5,316,471 B/s, pace waits 0.111 s sum, sleeps 1.416 s; small gate `logs/g4-tls-after-small.md`: `tls_speed` 1.709 s, avg 4,908,056 B/s, max 5,505,024. Intermediate full 1 GiB gate with that build passed at 57.807 s (avg 18,574,621 B/s, max 21,626,880) — `logs/g4-tls-full-run.md`. Batching improved it further below.

## Subtask A — verification (final batched implementation)

Build environment (temp CRT shim + Windows SDK 10.0.26100.0; compiler clang; cohort off; cold verdicts):

```powershell
$shim='C:\Users\morsh\AppData\Local\Temp\blood-msvc-shim'; $sdk='C:\Program Files (x86)\Windows Kits\10'
$env:LIB="$shim;$sdk\Lib\10.0.26100.0\ucrt\x64;$sdk\Lib\10.0.26100.0\um\x64"
$env:INCLUDE="$sdk\Include\10.0.26100.0\ucrt;$sdk\Include\10.0.26100.0\um;$sdk\Include\10.0.26100.0\shared"
$env:BLOOD_CC='C:\Program Files\LLVM\bin\clang.exe'; $env:BLOOD_TEST_COHORT='0'; $env:BLOOD_NO_VERDICT_CACHE='1'
& 'C:/Users/morsh/AppData/Local/Programs/Blood/bin/blood.exe' check
& 'C:/Users/morsh/AppData/Local/Programs/Blood/bin/blood.exe' build engine.gate.main -o build\pd_gate-g4.exe
```

- `blood check`: `ok: check`, exit 0.
- Small TLS gate command:
  `python tests/pd_gate.py build/pd_gate-g4.exe --size=8388608 --rate-mib=16 --speed-cap-mib=8 --min-segments=1 --tls-pem tests/fixtures/tls/ca.pem --tls-cert tests/fixtures/tls/server-chain.pem --tls-key tests/fixtures/tls/server.key`
- Small gate result (`logs/g4-tls-batched-small.md`): **Overall gate: PASS**.
  - `tls_speed`: PASS — elapsed **1.279 s**, avg **6,556,486 B/s**, cap 8,388,608, expected_min 0.992 s (`(total-64KiB)/cap`), max_speed_seen **7,143,424** <= bound 8,454,144, max_segments 1.
  - `tls_full`: PASS, 0.666 s, max_segments 1, all_ge_mib true; `tls_resume`: PASS (killed_downloaded 4,374,528, boot paused, 0.644 s); `tls_pause`: PASS (pause_ms 75.6, pre_pause_done 4,390,912, paused_done 5,193,728, after resume 0.369 s).
  - HTTP `speed`: PASS — elapsed 1.433 s, avg 5,853,894 B/s, max_speed_seen 6,750,208; `full`/`resume`/`pause_resume` PASS.
- Full 1 GiB TLS gate command (timeout 600 s):
  `python tests/pd_gate.py build/pd_gate-g4.exe --size=1073741824 --rate-mib=48.0 --speed-cap-mib=32.0 --min-segments=16 --tls-pem tests/fixtures/tls/ca.pem --tls-cert tests/fixtures/tls/server-chain.pem --tls-key tests/fixtures/tls/server.key > logs/g4-tls-batched-full.md 2>&1`
- Full gate result (`logs/g4-tls-batched-full.md`): **Overall gate: PASS**, driver exit 0, total wall **222.9 s**.
  - `tls_speed`: PASS — elapsed **40.390 s**, avg **26,584,177 B/s**, cap 33,554,432, expected_min 31.998 s, max_speed_seen **33,488,896** <= bound 33,619,968, max_segments 24. (Baseline full `logs/pd-gate.md`: 132.259 s, avg 8,118,464 B/s, max 8,519,680 — now **3.27x faster**, within cap.)
  - `tls_full`: PASS — 22.292 s, max_segments 24, min_len 1,253,376, all_ge_mib true.
  - `tls_resume`: PASS — killed_downloaded 278,126,592, elapsed 17.036 s, boot_state paused.
  - `tls_pause`: PASS — pause_ms 32.83, pre_pause_done 145,129,472, paused_done 147,505,152, elapsed_after_resume 19.442 s.
  - HTTP `speed`: PASS — elapsed 36.173 s, avg 29,683,477 B/s, max_speed_seen 34,013,184, max_segments 23; `full`/`resume`/`pause_resume` PASS too.

## Subtask B — TLS 1.2-only, session resumption, proxy CONNECT

Source inspection and runtime probes (`tools/g4_tls_limits_probe.py` → `logs/g4-tls-limits-probe.json`):

1. **TLS 1.2 and older: unsupported (TLS 1.3 only).** `pkg/tls` is RFC 8446 TLS 1.3; `HS_TLS13 = 0x0304` (`handshake.blood:148`), client hello requires `supported_versions` 0x0304 (`handshake/client.blood:179-184`). `tls.ClientConfig` has only `server_name`, `roots`, `alpn`, `sig_schemes` — no version/fallback field. `http.blood:1122-1180 tls_connect` returns `ProtoError.Tls` on every handshake failure and never falls back to plaintext.
   - Existing unit test: `blood test engine -k 'open fails https closed'` → `listed=0 picked=1 executed=1 passed=1 failed=0 skipped=0 refused=0`, exit 0 (plaintext HTTP reply to TLS ClientHello yields `Tls:handshake protocol error`, never parsed as HTTP).
   - Runtime probe: local TLS1.2-only Python SSL server (`maximum_version = TLSv1_2`), engine job max_conn=1: server recorded `SSLError: [SSL: UNSUPPORTED_PROTOCOL] unsupported protocol` twice (two ClientHello attempts), 0 HTTP requests, 0 bytes sent; job state `connecting`, bytesDone=0, no plaintext downgrade; probe cancelled the job (state `cancelled`, 0 downloaded). Note: protocol failure is retried, not surfaced as terminal error immediately.
   - Strategies tried: (1) API/source inspection, (2) package symbol/knob search, (3) runtime TLS1.2-only server + fail-closed unit test. Implementing TLS 1.2 requires modifying external `pkg/tls` (out of repo scope): closed-with-limitation.
2. **Session resumption / 0-RTT: unsupported.** `pkg/tls/handshake/client.blood:459` parses NewSessionTicket but never caches it; `ClientConfig` has no ticket/PSK knob. Runtime probe: two fresh Blood downloads against the same TLS 1.3 fixture each completed 2 MiB with SHA-256 match; server recorded two TLSv1.3 handshakes, both `session_reused=false`. No ticket cache exists in engine-only scope: closed-with-limitation.
3. **HTTP proxy CONNECT: unsupported; proxy env vars ignored (not fail-closed).** Engine settings/job/API have no proxy fields; `http.blood:1257+ open` connects directly to target; only `Proxy-Authorization` header filtering exists. Runtime probe with `HTTPS_PROXY`, `HTTP_PROXY`, `ALL_PROXY` set to local recorder: recorder saw **0 connections**, target fixture saw direct request, 1 MiB download completed with SHA-256 match. There is no CONNECT code path to fail closed, and env proxy vars are not read; documented as a limitation in `docs/KNOWN-LIMITATIONS.md`.
   - Strategies tried: (1) settings/API/job/HTTP source inspection, (2) search for proxy/CONNECT handling, (3) runtime env-var proxy probe. Proxy support requires a new proxy setting + CONNECT transport: closed-with-limitation.

## Files

- Product code: `engine/engine/transfer.blood` (pace actual delivered bytes in 64 KiB batches; +27/-18 lines, includes explanatory comment).
- Docs: `docs/KNOWN-LIMITATIONS.md` (G4 section).
- Evidence: `logs/g4-tls.md`, `logs/g4-tls-baseline-small.md`, `logs/g4-tls-profile-baseline.md`, `logs/g4-tls-profile-after.md`, `logs/g4-tls-after-small.md`, `logs/g4-tls-full-run.md`, `logs/g4-tls-batched-small.md`, `logs/g4-tls-batched-full.md`, `logs/g4-tls-limits-probe.json`.
- Reusable probe: `tools/g4_tls_limits_probe.py` (TLS1.2-only, resumption, proxy env). Temporary profiling helper/script removed.
- Built driver: `build/pd_gate-g4.exe` (not `build/pd_gate.exe` or `build/BloodIDM.exe`; root final rebuild handles product exe/installer).
 
After the full gate run, a whitespace-only indentation fix on the existing `needs` line of `transfer.blood:run` was restored (no logic change); final `blood check` exit 0 and `build engine.gate.main -o build\pd_gate-g4.exe` exit 0.
