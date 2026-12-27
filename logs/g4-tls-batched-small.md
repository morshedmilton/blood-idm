# PD gate evidence (engine-spec / AGENT.md §3)

- Date (UTC): 2026-12-27 21:57:15
- Host: nt win32; Python 3.15.3
- Driver: `E:\! Don't Sleep\Blood IDM\build\pd_gate-g4.exe` (built by scripts\pd-gate.cmd via scripts\native.cmd build engine.gate.main -o build\pd_gate.exe)
- Fixture: Python stdlib ThreadingHTTPServer on 127.0.0.1:53583, deterministic 1 MiB SHAKE-256 pattern, total 8388608 bytes, global rate 16.0 MiB/s, TLS 1.3 fixture (root CA `ca.pem` trusted only by the gate driver via BLOODIDM_TLS_ROOT_PEM; server chain `server-chain.pem`)
- Expected SHA-256: `e51893ce4b6d76fb6086f067e23a3530399c092b88642e4f5d181c3fe041a9a1`
- Per scenario: real `bloodidm.queue.boot` + `bloodidm.api.serve` + `download.add` over local JSON-RPC + `bloodidm.queue.run_engine` + `bloodidm.transfer.run`.
- Reproduce: MSYS_NO_PATHCONV=1 cmd /c scripts\pd-gate.cmd, then python tests\pd_gate.py build\pd_gate.exe --size=8388608 --rate-mib=16.0 --speed-cap-mib=8.0 --min-segments=1 --tls-pem tests\fixtures\tls\ca.pem --tls-cert tests\fixtures\tls\server-chain.pem --tls-key tests\fixtures\tls\server.key
> NOTE: non-default size 8388608 bytes (default PD gate 1 GiB = 1073741824).

- TLS fixture: HTTPS fixture port 53584; root `tests/fixtures/tls/ca.pem`; server cert `tests/fixtures/tls/server-chain.pem`.
## TLS Scenario 1: fresh HTTPS download, 16 connections/segments

- jobId `1`, URL `https://127.0.0.1:53584/gate.bin`; `download.add start=true`; `general.max_connections=16`.
- Elapsed 0.666 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`; driver rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-czhniilj\tls-full\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 `e51893ce4b6d76fb6086f067e23a3530399c092b88642e4f5d181c3fe041a9a1` (match=True)
- job.details polling: samples=9, max_segments=1, min_len=8388608, max_len=8388608, all_ge_1MiB=True
- Fixture stats: requests=1, bytes_sent=8388608, max_concurrent_connections=1, aborted=0

## TLS Scenario 2: resume after killing the engine mid-transfer

- Run 1: jobId `1`, killed at bytesDone=4374528 after 0.302 s; fixture bytes_sent=4718592, requests=1.
- Restart: boot state `paused`, bytesDone=0; `job.resume` issued.
- Resume elapsed 0.644 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-czhniilj\tls-resume\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 match=True
- After restart: fixture requests=2, bytes_sent=8388609 (expected remaining ~4014080; extra/overhead=4374529), max_concurrent=1

## TLS Scenario 3: pause mid-transfer then resume

- jobId `1`; pause target bytesDone=4390912; `job.pause` to paused after 75.6 ms (paused bytesDone=5193728); still `paused` after 0.5 s
- `job.resume` to complete in 0.369 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-czhniilj\tls-pause\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 match=True
- Fixture stats: requests=3, bytes_sent=8437761 (file 8388608; extra=49153), max_concurrent=1

## TLS Scenario 4: per-job speed cap via job.set_limits

- jobId `1`; `download.add start=false`, `job.set_limits speedCapBps=8388608 maxConnections=16`, `queue.start Main`
- Elapsed 1.279 s; expected min (total-64KiB)/cap = 0.992 s; avg rate=6556486 B/s; bound cap+64KiB=8454144; max speedBps=7143424
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-czhniilj\tls-speed\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 match=True; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`
- Fixture stats: requests=1, bytes_sent=8388608, max_concurrent=1

## Scenario 1: fresh download, 16 connections/segments

- jobId `1`, URL `http://127.0.0.1:53583/gate.bin`; `settings.set general.max_connections=16`; `download.add start=true`.
- Elapsed 0.640 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`; driver rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-czhniilj\full\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 `e51893ce4b6d76fb6086f067e23a3530399c092b88642e4f5d181c3fe041a9a1` (match=True)
- job.details polling: samples=8, max_segments=1, min_len=8388608, max_len=8388608, all_ge_1MiB=True, job_max_connections=16
- Segment snapshot: `[{"id": 0, "start": 0, "end": 8388607, "done": 0, "state": "pending"}]`
- Fixture stats: requests=1, bytes_sent=8388608, max_concurrent_connections=1, aborted=0
- Range requests seen (0): `[]`

## Scenario 2: resume after killing the engine mid-transfer

- Run 1: jobId `1`, killed at bytesDone=4390912 after 0.268 s; fixture bytes_sent=4521984, requests=1.
- Restart: boot state `paused`, bytesDone=0; `job.resume` issued.
- Resume elapsed 0.622 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-czhniilj\resume\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 match=True
- After restart: fixture requests=2, bytes_sent=8388609 (expected remaining ~3997696; extra/overhead=4390913), max_concurrent=1

## Scenario 3: pause mid-transfer then resume

- jobId `1`; pause target bytesDone=4259840; `job.pause` to paused after 43.8 ms (paused bytesDone=5111808); still `paused` after 0.5 s
- `job.resume` to complete in 0.376 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-czhniilj\pause\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 match=True
- Fixture stats: requests=3, bytes_sent=8454145 (file 8388608; extra=65537), max_concurrent=1

## Scenario 4: per-job speed cap via job.set_limits

- jobId `1`; `download.add start=false`, `job.set_limits speedCapBps=8388608 maxConnections=16`, `queue.start Main`
- Elapsed 1.433 s; expected min (total-64KiB)/cap = 0.992 s; avg rate=5853894 B/s; bound cap+64KiB=8454144; max speedBps=6750208
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-czhniilj\speed\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 match=True; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`
- Fixture stats: requests=1, bytes_sent=8388608, max_concurrent=1

## Summary

- `tls_full`: PASS — {"name": "tls_full", "ok": true, "elapsed": 0.6662324999997509, "max_segments": 1, "min_len": 8388608, "all_ge_mib": true}
- `tls_resume`: PASS — {"name": "tls_resume", "ok": true, "killed_downloaded": 4374528, "elapsed": 0.6442906000011135, "boot_state": "paused"}
- `tls_pause`: PASS — {"name": "tls_pause", "ok": true, "pause_ms": 75.59719999699155, "pre_pause_done": 4390912, "paused_done": 5193728, "elapsed_after_resume": 0.3689315000010538}
- `tls_speed`: PASS — {"name": "tls_speed", "ok": true, "elapsed": 1.2794366000016453, "rate": 6556485.878228912, "cap": 8388608, "expected_min": 0.9921875, "max_speed_seen": 7143424, "max_segments": 1}
- `full`: PASS — {"name": "full", "ok": true, "elapsed": 0.6397225999971852, "max_segments": 1, "min_len": 8388608, "all_ge_mib": true}
- `resume`: PASS — {"name": "resume", "ok": true, "killed_downloaded": 4390912, "elapsed": 0.6223022999984096, "boot_state": "paused"}
- `pause_resume`: PASS — {"name": "pause_resume", "ok": true, "pause_ms": 43.80659999878844, "pre_pause_done": 4259840, "paused_done": 5111808, "elapsed_after_resume": 0.3762933999969391}
- `speed`: PASS — {"name": "speed", "ok": true, "elapsed": 1.432996199997433, "rate": 5853894.099659879, "cap": 8388608, "expected_min": 0.9921875, "max_speed_seen": 6750208, "max_segments": 1}

**Overall gate: PASS**

- Total wall time: 11.1 s
