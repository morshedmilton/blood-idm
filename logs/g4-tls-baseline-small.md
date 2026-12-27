# PD gate evidence (engine-spec / AGENT.md §3)

- Date (UTC): 2026-12-27 21:21:45
- Host: nt win32; Python 3.15.3
- Driver: `E:\! Don't Sleep\Blood IDM\build\pd_gate-g4.exe` (built by scripts\pd-gate.cmd via scripts\native.cmd build engine.gate.main -o build\pd_gate.exe)
- Fixture: Python stdlib ThreadingHTTPServer on 127.0.0.1:54061, deterministic 1 MiB SHAKE-256 pattern, total 8388608 bytes, global rate 16.0 MiB/s, TLS 1.3 fixture (root CA `ca.pem` trusted only by the gate driver via BLOODIDM_TLS_ROOT_PEM; server chain `server-chain.pem`)
- Expected SHA-256: `e51893ce4b6d76fb6086f067e23a3530399c092b88642e4f5d181c3fe041a9a1`
- Per scenario: real `bloodidm.queue.boot` + `bloodidm.api.serve` + `download.add` over local JSON-RPC + `bloodidm.queue.run_engine` + `bloodidm.transfer.run`.
- Reproduce: MSYS_NO_PATHCONV=1 cmd /c scripts\pd-gate.cmd, then python tests\pd_gate.py build\pd_gate.exe --size=8388608 --rate-mib=16.0 --speed-cap-mib=8.0 --min-segments=1 --tls-pem tests\fixtures\tls\ca.pem --tls-cert tests\fixtures\tls\server-chain.pem --tls-key tests\fixtures\tls\server.key
> NOTE: non-default size 8388608 bytes (default PD gate 1 GiB = 1073741824).

- TLS fixture: HTTPS fixture port 54062; root `tests/fixtures/tls/ca.pem`; server cert `tests/fixtures/tls/server-chain.pem`.
## TLS Scenario 1: fresh HTTPS download, 16 connections/segments

- jobId `1`, URL `https://127.0.0.1:54062/gate.bin`; `download.add start=true`; `general.max_connections=16`.
- Elapsed 0.684 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`; driver rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-a2k2vh8w\tls-full\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 `e51893ce4b6d76fb6086f067e23a3530399c092b88642e4f5d181c3fe041a9a1` (match=True)
- job.details polling: samples=9, max_segments=1, min_len=8388608, max_len=8388608, all_ge_1MiB=True
- Fixture stats: requests=1, bytes_sent=8388608, max_concurrent_connections=1, aborted=0

## TLS Scenario 2: resume after killing the engine mid-transfer

- Run 1: jobId `1`, killed at bytesDone=4325376 after 0.268 s; fixture bytes_sent=4456448, requests=1.
- Restart: boot state `paused`, bytesDone=0; `job.resume` issued.
- Resume elapsed 0.642 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-a2k2vh8w\tls-resume\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 match=True
- After restart: fixture requests=2, bytes_sent=8388609 (expected remaining ~4063232; extra/overhead=4325377), max_concurrent=1

## TLS Scenario 3: pause mid-transfer then resume

- jobId `1`; pause target bytesDone=4456448; `job.pause` to paused after 48.3 ms (paused bytesDone=4997120); still `paused` after 0.5 s
- `job.resume` to complete in 0.358 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-a2k2vh8w\tls-pause\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 match=True
- Fixture stats: requests=3, bytes_sent=8437761 (file 8388608; extra=49153), max_concurrent=1

## TLS Scenario 4: per-job speed cap via job.set_limits

- jobId `1`; `download.add start=false`, `job.set_limits speedCapBps=8388608 maxConnections=16`, `queue.start Main`
- Elapsed 4.494 s; expected min (total-64KiB)/cap = 0.992 s; avg rate=1866552 B/s; bound cap+64KiB=8454144; max speedBps=2129920
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-a2k2vh8w\tls-speed\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 match=True; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`
- Fixture stats: requests=3, bytes_sent=9158656, max_concurrent=3

## Scenario 1: fresh download, 16 connections/segments

- jobId `1`, URL `http://127.0.0.1:54061/gate.bin`; `settings.set general.max_connections=16`; `download.add start=true`.
- Elapsed 0.610 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`; driver rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-a2k2vh8w\full\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 `e51893ce4b6d76fb6086f067e23a3530399c092b88642e4f5d181c3fe041a9a1` (match=True)
- job.details polling: samples=10, max_segments=1, min_len=8388608, max_len=8388608, all_ge_1MiB=True, job_max_connections=16
- Segment snapshot: `[{"id": 0, "start": 0, "end": 8388607, "done": 0, "state": "pending"}]`
- Fixture stats: requests=1, bytes_sent=8388608, max_concurrent_connections=1, aborted=0
- Range requests seen (0): `[]`

## Scenario 2: resume after killing the engine mid-transfer

- Run 1: jobId `1`, killed at bytesDone=4390912 after 0.309 s; fixture bytes_sent=4980736, requests=1.
- Restart: boot state `paused`, bytesDone=0; `job.resume` issued.
- Resume elapsed 0.695 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-a2k2vh8w\resume\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 match=True
- After restart: fixture requests=2, bytes_sent=8388609 (expected remaining ~3997696; extra/overhead=4390913), max_concurrent=1

## Scenario 3: pause mid-transfer then resume

- jobId `1`; pause target bytesDone=4325376; `job.pause` to paused after 31.9 ms (paused bytesDone=4915200); still `paused` after 0.5 s
- `job.resume` to complete in 0.358 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-a2k2vh8w\pause\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 match=True
- Fixture stats: requests=3, bytes_sent=8454145 (file 8388608; extra=65537), max_concurrent=1

## Scenario 4: per-job speed cap via job.set_limits

- jobId `1`; `download.add start=false`, `job.set_limits speedCapBps=8388608 maxConnections=16`, `queue.start Main`
- Elapsed 1.338 s; expected min (total-64KiB)/cap = 0.992 s; avg rate=6267749 B/s; bound cap+64KiB=8454144; max speedBps=6946816
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-a2k2vh8w\speed\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 match=True; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`
- Fixture stats: requests=1, bytes_sent=8388608, max_concurrent=1

## Summary

- `tls_full`: PASS — {"name": "tls_full", "ok": true, "elapsed": 0.6841499000001932, "max_segments": 1, "min_len": 8388608, "all_ge_mib": true}
- `tls_resume`: PASS — {"name": "tls_resume", "ok": true, "killed_downloaded": 4325376, "elapsed": 0.6419326000032015, "boot_state": "paused"}
- `tls_pause`: PASS — {"name": "tls_pause", "ok": true, "pause_ms": 48.27189999923576, "pre_pause_done": 4456448, "paused_done": 4997120, "elapsed_after_resume": 0.3576777999987826}
- `tls_speed`: PASS — {"name": "tls_speed", "ok": true, "elapsed": 4.49417209999956, "rate": 1866552.4624659617, "cap": 8388608, "expected_min": 0.9921875, "max_speed_seen": 2129920, "max_segments": 3}
- `full`: PASS — {"name": "full", "ok": true, "elapsed": 0.6097251000028336, "max_segments": 1, "min_len": 8388608, "all_ge_mib": true}
- `resume`: PASS — {"name": "resume", "ok": true, "killed_downloaded": 4390912, "elapsed": 0.6948740999941947, "boot_state": "paused"}
- `pause_resume`: PASS — {"name": "pause_resume", "ok": true, "pause_ms": 31.917499996779952, "pre_pause_done": 4325376, "paused_done": 4915200, "elapsed_after_resume": 0.35791600000084145}
- `speed`: PASS — {"name": "speed", "ok": true, "elapsed": 1.338376399995468, "rate": 6267749.491121037, "cap": 8388608, "expected_min": 0.9921875, "max_speed_seen": 6946816, "max_segments": 1}

**Overall gate: PASS**

- Total wall time: 14.3 s
