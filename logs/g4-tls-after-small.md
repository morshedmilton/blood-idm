# PD gate evidence (engine-spec / AGENT.md §3)

- Date (UTC): 2026-12-27 21:46:18
- Host: nt win32; Python 3.15.3
- Driver: `E:\! Don't Sleep\Blood IDM\build\pd_gate-g4.exe` (built by scripts\pd-gate.cmd via scripts\native.cmd build engine.gate.main -o build\pd_gate.exe)
- Fixture: Python stdlib ThreadingHTTPServer on 127.0.0.1:52086, deterministic 1 MiB SHAKE-256 pattern, total 8388608 bytes, global rate 16.0 MiB/s, TLS 1.3 fixture (root CA `ca.pem` trusted only by the gate driver via BLOODIDM_TLS_ROOT_PEM; server chain `server-chain.pem`)
- Expected SHA-256: `e51893ce4b6d76fb6086f067e23a3530399c092b88642e4f5d181c3fe041a9a1`
- Per scenario: real `bloodidm.queue.boot` + `bloodidm.api.serve` + `download.add` over local JSON-RPC + `bloodidm.queue.run_engine` + `bloodidm.transfer.run`.
- Reproduce: MSYS_NO_PATHCONV=1 cmd /c scripts\pd-gate.cmd, then python tests\pd_gate.py build\pd_gate.exe --size=8388608 --rate-mib=16.0 --speed-cap-mib=8.0 --min-segments=1 --tls-pem tests\fixtures\tls\ca.pem --tls-cert tests\fixtures\tls\server-chain.pem --tls-key tests\fixtures\tls\server.key
> NOTE: non-default size 8388608 bytes (default PD gate 1 GiB = 1073741824).

- TLS fixture: HTTPS fixture port 52087; root `tests/fixtures/tls/ca.pem`; server cert `tests/fixtures/tls/server-chain.pem`.
## TLS Scenario 1: fresh HTTPS download, 16 connections/segments

- jobId `1`, URL `https://127.0.0.1:52087/gate.bin`; `download.add start=true`; `general.max_connections=16`.
- Elapsed 0.661 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`; driver rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-fq7kp1fi\tls-full\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 `e51893ce4b6d76fb6086f067e23a3530399c092b88642e4f5d181c3fe041a9a1` (match=True)
- job.details polling: samples=8, max_segments=1, min_len=8388608, max_len=8388608, all_ge_1MiB=True
- Fixture stats: requests=1, bytes_sent=8388608, max_concurrent_connections=1, aborted=0

## TLS Scenario 2: resume after killing the engine mid-transfer

- Run 1: jobId `1`, killed at bytesDone=4325376 after 0.268 s; fixture bytes_sent=4456448, requests=1.
- Restart: boot state `paused`, bytesDone=0; `job.resume` issued.
- Resume elapsed 0.675 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-fq7kp1fi\tls-resume\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 match=True
- After restart: fixture requests=2, bytes_sent=8388609 (expected remaining ~4063232; extra/overhead=4325377), max_concurrent=1

## TLS Scenario 3: pause mid-transfer then resume

- jobId `1`; pause target bytesDone=4325376; `job.pause` to paused after 32.3 ms (paused bytesDone=4603904); still `paused` after 0.5 s
- `job.resume` to complete in 0.375 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-fq7kp1fi\tls-pause\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 match=True
- Fixture stats: requests=3, bytes_sent=8437761 (file 8388608; extra=49153), max_concurrent=1

## TLS Scenario 4: per-job speed cap via job.set_limits

- jobId `1`; `download.add start=false`, `job.set_limits speedCapBps=8388608 maxConnections=16`, `queue.start Main`
- Elapsed 1.709 s; expected min (total-64KiB)/cap = 0.992 s; avg rate=4908056 B/s; bound cap+64KiB=8454144; max speedBps=5505024
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-fq7kp1fi\tls-speed\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 match=True; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`
- Fixture stats: requests=2, bytes_sent=8814592, max_concurrent=2

## Scenario 1: fresh download, 16 connections/segments

- jobId `1`, URL `http://127.0.0.1:52086/gate.bin`; `settings.set general.max_connections=16`; `download.add start=true`.
- Elapsed 0.638 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`; driver rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-fq7kp1fi\full\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 `e51893ce4b6d76fb6086f067e23a3530399c092b88642e4f5d181c3fe041a9a1` (match=True)
- job.details polling: samples=9, max_segments=1, min_len=8388608, max_len=8388608, all_ge_1MiB=True, job_max_connections=16
- Segment snapshot: `[{"id": 0, "start": 0, "end": 8388607, "done": 0, "state": "pending"}]`
- Fixture stats: requests=1, bytes_sent=8388608, max_concurrent_connections=1, aborted=0
- Range requests seen (0): `[]`

## Scenario 2: resume after killing the engine mid-transfer

- Run 1: jobId `1`, killed at bytesDone=4259840 after 0.261 s; fixture bytes_sent=4390912, requests=1.
- Restart: boot state `paused`, bytesDone=0; `job.resume` issued.
- Resume elapsed 0.654 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-fq7kp1fi\resume\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 match=True
- After restart: fixture requests=2, bytes_sent=8388609 (expected remaining ~4128768; extra/overhead=4259841), max_concurrent=1

## Scenario 3: pause mid-transfer then resume

- jobId `1`; pause target bytesDone=4259840; `job.pause` to paused after 27.0 ms (paused bytesDone=4587520); still `paused` after 0.5 s
- `job.resume` to complete in 0.407 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-fq7kp1fi\pause\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 match=True
- Fixture stats: requests=3, bytes_sent=8454145 (file 8388608; extra=65537), max_concurrent=1

## Scenario 4: per-job speed cap via job.set_limits

- jobId `1`; `download.add start=false`, `job.set_limits speedCapBps=8388608 maxConnections=16`, `queue.start Main`
- Elapsed 1.374 s; expected min (total-64KiB)/cap = 0.992 s; avg rate=6104090 B/s; bound cap+64KiB=8454144; max speedBps=6946816
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-fq7kp1fi\speed\downloads\BloodIDM\Other\gate.bin` size=8388608 (ok=True); SHA-256 match=True; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`
- Fixture stats: requests=1, bytes_sent=8388608, max_concurrent=1

## Summary

- `tls_full`: PASS — {"name": "tls_full", "ok": true, "elapsed": 0.6614620000036666, "max_segments": 1, "min_len": 8388608, "all_ge_mib": true}
- `tls_resume`: PASS — {"name": "tls_resume", "ok": true, "killed_downloaded": 4325376, "elapsed": 0.6754080999962753, "boot_state": "paused"}
- `tls_pause`: PASS — {"name": "tls_pause", "ok": true, "pause_ms": 32.28010000020731, "pre_pause_done": 4325376, "paused_done": 4603904, "elapsed_after_resume": 0.3752699000033317}
- `tls_speed`: PASS — {"name": "tls_speed", "ok": true, "elapsed": 1.709150700000464, "rate": 4908056.381451748, "cap": 8388608, "expected_min": 0.9921875, "max_speed_seen": 5505024, "max_segments": 2}
- `full`: PASS — {"name": "full", "ok": true, "elapsed": 0.6378455000012764, "max_segments": 1, "min_len": 8388608, "all_ge_mib": true}
- `resume`: PASS — {"name": "resume", "ok": true, "killed_downloaded": 4259840, "elapsed": 0.6536591999974917, "boot_state": "paused"}
- `pause_resume`: PASS — {"name": "pause_resume", "ok": true, "pause_ms": 27.03760000440525, "pre_pause_done": 4259840, "paused_done": 4587520, "elapsed_after_resume": 0.40737580000131857}
- `speed`: PASS — {"name": "speed", "ok": true, "elapsed": 1.374260199998389, "rate": 6104090.040597722, "cap": 8388608, "expected_min": 0.9921875, "max_speed_seen": 6946816, "max_segments": 1}

**Overall gate: PASS**

- Total wall time: 11.4 s
