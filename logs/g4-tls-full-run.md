# PD gate evidence (engine-spec / AGENT.md §3)

- Date (UTC): 2026-12-27 21:47:10
- Host: nt win32; Python 3.15.3
- Driver: `E:\! Don't Sleep\Blood IDM\build\pd_gate-g4.exe` (built by scripts\pd-gate.cmd via scripts\native.cmd build engine.gate.main -o build\pd_gate.exe)
- Fixture: Python stdlib ThreadingHTTPServer on 127.0.0.1:52348, deterministic 1 MiB SHAKE-256 pattern, total 1073741824 bytes, global rate 48.0 MiB/s, TLS 1.3 fixture (root CA `ca.pem` trusted only by the gate driver via BLOODIDM_TLS_ROOT_PEM; server chain `server-chain.pem`)
- Expected SHA-256: `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e`
- Per scenario: real `bloodidm.queue.boot` + `bloodidm.api.serve` + `download.add` over local JSON-RPC + `bloodidm.queue.run_engine` + `bloodidm.transfer.run`.
- Reproduce: MSYS_NO_PATHCONV=1 cmd /c scripts\pd-gate.cmd, then python tests\pd_gate.py build\pd_gate.exe --size=1073741824 --rate-mib=48.0 --speed-cap-mib=32.0 --min-segments=16 --tls-pem tests\fixtures\tls\ca.pem --tls-cert tests\fixtures\tls\server-chain.pem --tls-key tests\fixtures\tls\server.key
- TLS fixture: HTTPS fixture port 52349; root `tests/fixtures/tls/ca.pem`; server cert `tests/fixtures/tls/server-chain.pem`.
## TLS Scenario 1: fresh HTTPS download, 16 connections/segments

- jobId `1`, URL `https://127.0.0.1:52349/gate.bin`; `download.add start=true`; `general.max_connections=16`.
- Elapsed 22.369 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; driver rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-safm7loz\tls-full\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e` (match=True)
- job.details polling: samples=390, max_segments=24, min_len=1255424, max_len=193229824, all_ge_1MiB=True
- Fixture stats: requests=24, bytes_sent=1074134016, max_concurrent_connections=17, aborted=12

## TLS Scenario 2: resume after killing the engine mid-transfer

- Run 1: jobId `1`, killed at bytesDone=276318208 after 5.512 s; fixture bytes_sent=276744192, requests=6.
- Restart: boot state `paused`, bytesDone=0; `job.resume` issued.
- Resume elapsed 17.135 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-safm7loz\tls-resume\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- After restart: fixture requests=25, bytes_sent=810898945 (expected remaining ~797423616; extra/overhead=13475329), max_concurrent=17

## TLS Scenario 3: pause mid-transfer then resume

- jobId `1`; pause target bytesDone=144637952; `job.pause` to paused after 32.6 ms (paused bytesDone=144785408); still `paused` after 0.5 s
- `job.resume` to complete in 19.524 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-safm7loz\tls-pause\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- Fixture stats: requests=27, bytes_sent=1074892801 (file 1073741824; extra=1150977), max_concurrent=17

## TLS Scenario 4: per-job speed cap via job.set_limits

- jobId `1`; `download.add start=false`, `job.set_limits speedCapBps=33554432 maxConnections=16`, `queue.start Main`
- Elapsed 57.807 s; expected min (total-64KiB)/cap = 31.998 s; avg rate=18574621 B/s; bound cap+64KiB=33619968; max speedBps=21626880
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-safm7loz\tls-speed\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`
- Fixture stats: requests=29, bytes_sent=1079307264, max_concurrent=17

## Scenario 1: fresh download, 16 connections/segments

- jobId `1`, URL `http://127.0.0.1:52348/gate.bin`; `settings.set general.max_connections=16`; `download.add start=true`.
- Elapsed 22.390 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; driver rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-safm7loz\full\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e` (match=True)
- job.details polling: samples=368, max_segments=24, min_len=1253376, max_len=184496128, all_ge_1MiB=True, job_max_connections=16
- Segment snapshot: `[{"id": 0, "start": 0, "end": 184496127, "done": 184496128, "state": "done"}, {"id": 1, "start": 561610752, "end": 700583935, "done": 138117120, "state": "pending"}, {"id": 2, "start": 317898752, "end": 431267839, "done": 113000448, "state": "pending"}, {"id": 3, "start": 838959104, "end": 934215679, "done": 95256576, "state": "done"}, {"id": 4, "start": 962789376, "end": 1046118399, "done": 82313216, "state": "pending"}, {"id": 5, "start": 733429760, "end": 806494207, "done": 71811072, "state": "pending"}, {"id": 6, "start": 464732160, "end": 525713407, "done": 60981248, "state": "done"}, {"id": 7, "start": 224813056, "end": 274587647, "done": 49774592, "state": "done"}, {"id": 8, "start": 274587648, "end": 317898751, "done": 43311104, "state": "done"}, {"id": 9, "start": 184496128, "end": 224813055, "done": 40316928, "state": "done"}, {"id": 10, "start": 525713408, "end": 561610751, "done": 35897344, "state": "done"}, {"id": 11, "start": 431267840, "end": 464732159, "done": 32989184, "state": "pending"}, {"id": 12, "start": 807747584, "end": 837599231, "done": 28557312, "state": "pending"}, {"id": 13, "start": 704258048, "end": 729718783, "done": 24567808, "state": "pending"}, {"id": 14, "start": 1048969216, "end": 1070727167, "done": 20774912, "state": "pending"}, {"id": 15, "start": 939786240, "end": 957054975, "done": 17268736, "state": "done"}, {"id": 16, "start": 957054976, "end": 962789375, "done": 5668864, "state": "pending"}, {"id": 17, "start": 934215680, "end": 939786239, "done": 5505024, "state": "pending"}, {"id": 18, "start": 729718784, "end": 733429759, "done": 2711552, "state": "pending"}, {"id": 19, "start": 700583936, "end": 704258047, "done": 2748416, "state": "pending"}, {"id": 20, "start": 1070727168, "end": 1073741823, "done": 1900544, "state": "pending"}, {"id": 21, "start": 1046118400, "end": 1048969215, "done": 1671168, "state": "pending"}, {"id": 22, "start": 837599232, "end": 838959103, "done": 0, "state": "pending"}, {"id": 23, "start": 806494208, "end": 807747583, "done": 0, "state": "pending"}]`
- Fixture stats: requests=24, bytes_sent=1074855936, max_concurrent_connections=18, aborted=12
- Range requests seen (23): `['bytes=224813056-317898751', 'bytes=274587648-317898751', 'bytes=184496128-224813055', 'bytes=464732160-561610751', 'bytes=525713408-561610751', 'bytes=934215680-939786239', 'bytes=957054976-962789375', 'bytes=939786240-962789375', 'bytes=838959104-1073741823', 'bytes=317898752-561610751', 'bytes=431267840-464732159', 'bytes=700583936-704258047', 'bytes=704258048-733429759', 'bytes=561610752-1073741823', 'bytes=729718784-733429759', 'bytes=1070727168-1073741823', 'bytes=1048969216-1073741823', 'bytes=1046118400-1048969215', 'bytes=962789376-1073741823', 'bytes=806494208-807747583', 'bytes=807747584-838959103', 'bytes=837599232-838959103', 'bytes=733429760-838959103']`

## Scenario 2: resume after killing the engine mid-transfer

- Run 1: jobId `1`, killed at bytesDone=276135936 after 5.516 s; fixture bytes_sent=277184512, requests=6.
- Restart: boot state `paused`, bytesDone=0; `job.resume` issued.
- Resume elapsed 17.095 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-safm7loz\resume\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- After restart: fixture requests=25, bytes_sent=812556289 (expected remaining ~797605888; extra/overhead=14950401), max_concurrent=18

## Scenario 3: pause mid-transfer then resume

- jobId `1`; pause target bytesDone=143687680; `job.pause` to paused after 64.1 ms (paused bytesDone=146046976); still `paused` after 0.5 s
- `job.resume` to complete in 19.331 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-safm7loz\pause\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- Fixture stats: requests=26, bytes_sent=1075077121 (file 1073741824; extra=1335297), max_concurrent=18

## Scenario 4: per-job speed cap via job.set_limits

- jobId `1`; `download.add start=false`, `job.set_limits speedCapBps=33554432 maxConnections=16`, `queue.start Main`
- Elapsed 36.140 s; expected min (total-64KiB)/cap = 31.998 s; avg rate=29710912 B/s; bound cap+64KiB=33619968; max speedBps=33947648
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-safm7loz\speed\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`
- Fixture stats: requests=22, bytes_sent=1078922282, max_concurrent=18

## Summary

- `tls_full`: PASS — {"name": "tls_full", "ok": true, "elapsed": 22.368602000002284, "max_segments": 24, "min_len": 1255424, "all_ge_mib": true}
- `tls_resume`: PASS — {"name": "tls_resume", "ok": true, "killed_downloaded": 276318208, "elapsed": 17.13461059999827, "boot_state": "paused"}
- `tls_pause`: PASS — {"name": "tls_pause", "ok": true, "pause_ms": 32.632400005240925, "pre_pause_done": 144637952, "paused_done": 144785408, "elapsed_after_resume": 19.524164499998733}
- `tls_speed`: PASS — {"name": "tls_speed", "ok": true, "elapsed": 57.80692920000001, "rate": 18574621.396771926, "cap": 33554432, "expected_min": 31.998046875, "max_speed_seen": 21626880, "max_segments": 29}
- `full`: PASS — {"name": "full", "ok": true, "elapsed": 22.38970280000649, "max_segments": 24, "min_len": 1253376, "all_ge_mib": true}
- `resume`: PASS — {"name": "resume", "ok": true, "killed_downloaded": 276135936, "elapsed": 17.095270000005257, "boot_state": "paused"}
- `pause_resume`: PASS — {"name": "pause_resume", "ok": true, "pause_ms": 64.11410000146134, "pre_pause_done": 143687680, "paused_done": 146046976, "elapsed_after_resume": 19.331424299998616}
- `speed`: PASS — {"name": "speed", "ok": true, "elapsed": 36.139645900002506, "rate": 29710911.583666775, "cap": 33554432, "expected_min": 31.998046875, "max_speed_seen": 33947648, "max_segments": 22}

**Overall gate: PASS**

- Total wall time: 240.1 s
