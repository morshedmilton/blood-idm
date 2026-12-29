# PD gate evidence (engine-spec / AGENT.md §3)

- Date (UTC): 2026-12-29 01:02:17
- Host: nt win32; Python 3.15.3
- Driver: `<repo>\build\pd_gate.exe` (built by scripts\pd-gate.cmd via scripts\native.cmd build engine.gate.main -o build\pd_gate.exe)
- Fixture: Python stdlib ThreadingHTTPServer on 127.0.0.1:50429, deterministic 1 MiB SHAKE-256 pattern, total 1073741824 bytes, global rate 48.0 MiB/s, TLS 1.3 fixture (root CA `ca.pem` trusted only by the gate driver via BLOODIDM_TLS_ROOT_PEM; server chain `server-chain.pem`)
- Expected SHA-256: `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e`
- Per scenario: real `bloodidm.queue.boot` + `bloodidm.api.serve` + `download.add` over local JSON-RPC + `bloodidm.queue.run_engine` + `bloodidm.transfer.run`.
- Reproduce: MSYS_NO_PATHCONV=1 cmd /c scripts\pd-gate.cmd, then python tests\pd_gate.py build\pd_gate.exe --size=1073741824 --rate-mib=48.0 --speed-cap-mib=32.0 --min-segments=16 --tls-pem tests\fixtures\tls\ca.pem --tls-cert tests\fixtures\tls\server-chain.pem --tls-key tests\fixtures\tls\server.key
- TLS fixture: HTTPS fixture port 50430; root `tests\fixtures\tls\ca.pem`; server cert `tests\fixtures\tls\server-chain.pem`.
## TLS Scenario 1: fresh HTTPS download, 16 connections/segments

- jobId `1`, URL `https://127.0.0.1:50430/gate.bin`; `download.add start=true`; `general.max_connections=16`.
- Elapsed 22.573 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; driver rc=0
- Output `%TEMP%\blood-pd-gate-_8yn4d_w\tls-full\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e` (match=True)
- job.details polling: samples=352, max_segments=24, min_len=1273856, max_len=193902592, all_ge_1MiB=True
- Fixture stats: requests=24, bytes_sent=1074124800, max_concurrent_connections=17, aborted=12

## TLS Scenario 2: resume after killing the engine mid-transfer

- Run 1: jobId `1`, killed at bytesDone=277348352 after 5.544 s; fixture bytes_sent=278069248, requests=6.
- Restart: boot state `paused`, bytesDone=0; `job.resume` issued.
- Resume elapsed 17.294 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `%TEMP%\blood-pd-gate-_8yn4d_w\tls-resume\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- After restart: fixture requests=25, bytes_sent=810590209 (expected remaining ~796393472; extra/overhead=14196737), max_concurrent=18

## TLS Scenario 3: pause mid-transfer then resume

- jobId `1`; pause target bytesDone=145481728; `job.pause` to paused after 52.1 ms (paused bytesDone=148578304); still `paused` after 0.5 s
- `job.resume` to complete in 19.453 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `%TEMP%\blood-pd-gate-_8yn4d_w\tls-pause\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- Fixture stats: requests=26, bytes_sent=1074300929 (file 1073741824; extra=559105), max_concurrent=18

## TLS Scenario 4: per-job speed cap via job.set_limits

- jobId `1`; `download.add start=false`, `job.set_limits speedCapBps=33554432 maxConnections=16`, `queue.start Main`
- Elapsed 40.397 s; expected min (total-64KiB)/cap = 31.998 s; avg rate=26579496 B/s; bound cap+64KiB=33619968; max speedBps=31637504
- Output `%TEMP%\blood-pd-gate-_8yn4d_w\tls-speed\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`
- Fixture stats: requests=24, bytes_sent=1078980608, max_concurrent=18

## Scenario 1: fresh download, 16 connections/segments

- jobId `1`, URL `http://127.0.0.1:50429/gate.bin`; `settings.set general.max_connections=16`; `download.add start=true`.
- Elapsed 22.636 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; driver rc=0
- Output `%TEMP%\blood-pd-gate-_8yn4d_w\full\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e` (match=True)
- job.details polling: samples=345, max_segments=24, min_len=1286144, max_len=191303680, all_ge_1MiB=True, job_max_connections=16
- Segment snapshot: `[{"id": 0, "start": 0, "end": 191303679, "done": 190316544, "state": "pending"}, {"id": 1, "start": 563085312, "end": 697024511, "done": 133939200, "state": "done"}, {"id": 2, "start": 831324160, "end": 941883391, "done": 109903872, "state": "pending"}, {"id": 3, "start": 330137600, "end": 423682047, "done": 92372992, "state": "pending"}, {"id": 4, "start": 451444736, "end": 534675455, "done": 83230720, "state": "done"}, {"id": 5, "start": 224215040, "end": 297443327, "done": 72007680, "state": "pending"}, {"id": 6, "start": 975831040, "end": 1037369343, "done": 61538304, "state": "done"}, {"id": 7, "start": 737640448, "end": 787677183, "done": 50036736, "state": "done"}, {"id": 8, "start": 787677184, "end": 831324159, "done": 43646976, "state": "done"}, {"id": 9, "start": 697024512, "end": 737640447, "done": 40615936, "state": "done"}, {"id": 10, "start": 1037369344, "end": 1073741823, "done": 36372480, "state": "done"}, {"id": 11, "start": 941883392, "end": 975831039, "done": 33161216, "state": "pending"}, {"id": 12, "start": 298729472, "end": 328744959, "done": 28819456, "state": "pending"}, {"id": 13, "start": 194846720, "end": 220569599, "done": 24764416, "state": "pending"}, {"id": 14, "start": 426426368, "end": 448577535, "done": 20987904, "state": "pending"}, {"id": 15, "start": 540147712, "end": 557678591, "done": 17530880, "state": "done"}, {"id": 16, "start": 534675456, "end": 540147711, "done": 5472256, "state": "done"}, {"id": 17, "start": 557678592, "end": 563085311, "done": 5406720, "state": "done"}, {"id": 18, "start": 220569600, "end": 224215039, "done": 2646016, "state": "pending"}, {"id": 19, "start": 191303680, "end": 194846719, "done": 2486272, "state": "pending"}, {"id": 20, "start": 448577536, "end": 451444735, "done": 1654784, "state": "pending"}, {"id": 21, "start": 423682048, "end": 426426367, "done": 1449984, "state": "pending"}, {"id": 22, "start": 328744960, "end": 330137599, "done": 65536, "state": "pending"}, {"id": 23, "start": 297443328, "end": 298729471, "done": 0, "state": "pending"}]`
- Fixture stats: requests=24, bytes_sent=1074794496, max_concurrent_connections=17, aborted=12
- Range requests seen (23): `['bytes=737640448-831324159', 'bytes=787677184-831324159', 'bytes=563085312-1073741823', 'bytes=697024512-737640447', 'bytes=1037369344-1073741823', 'bytes=975831040-1073741823', 'bytes=534675456-540147711', 'bytes=451444736-563085311', 'bytes=557678592-563085311', 'bytes=540147712-563085311', 'bytes=941883392-975831039', 'bytes=831324160-1073741823', 'bytes=220569600-224215039', 'bytes=191303680-194846719', 'bytes=194846720-224215039', 'bytes=448577536-451444735', 'bytes=330137600-563085311', 'bytes=423682048-426426367', 'bytes=426426368-451444735', 'bytes=297443328-298729471', 'bytes=328744960-330137599', 'bytes=224215040-330137599', 'bytes=298729472-330137599']`

## Scenario 2: resume after killing the engine mid-transfer

- Run 1: jobId `1`, killed at bytesDone=276856832 after 5.524 s; fixture bytes_sent=277839872, requests=6.
- Restart: boot state `paused`, bytesDone=0; `job.resume` issued.
- Resume elapsed 17.083 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `%TEMP%\blood-pd-gate-_8yn4d_w\resume\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- After restart: fixture requests=25, bytes_sent=811130881 (expected remaining ~796884992; extra/overhead=14245889), max_concurrent=18

## Scenario 3: pause mid-transfer then resume

- jobId `1`; pause target bytesDone=145031168; `job.pause` to paused after 32.1 ms (paused bytesDone=145948672); still `paused` after 0.5 s
- `job.resume` to complete in 21.489 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `%TEMP%\blood-pd-gate-_8yn4d_w\pause\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- Fixture stats: requests=26, bytes_sent=1074978817 (file 1073741824; extra=1236993), max_concurrent=18

## Scenario 4: per-job speed cap via job.set_limits

- jobId `1`; `download.add start=false`, `job.set_limits speedCapBps=33554432 maxConnections=16`, `queue.start Main`
- Elapsed 36.286 s; expected min (total-64KiB)/cap = 31.998 s; avg rate=29591472 B/s; bound cap+64KiB=33619968; max speedBps=34169024
- Output `%TEMP%\blood-pd-gate-_8yn4d_w\speed\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`
- Fixture stats: requests=25, bytes_sent=1079954417, max_concurrent=18

## Summary

- `tls_full`: PASS — {"name": "tls_full", "ok": true, "elapsed": 22.573025199999392, "max_segments": 24, "min_len": 1273856, "all_ge_mib": true}
- `tls_resume`: PASS — {"name": "tls_resume", "ok": true, "killed_downloaded": 277348352, "elapsed": 17.294107100002293, "boot_state": "paused"}
- `tls_pause`: PASS — {"name": "tls_pause", "ok": true, "pause_ms": 52.05749999731779, "pre_pause_done": 145481728, "paused_done": 148578304, "elapsed_after_resume": 19.45254130000103}
- `tls_speed`: PASS — {"name": "tls_speed", "ok": true, "elapsed": 40.39737359999708, "rate": 26579495.85118765, "cap": 33554432, "expected_min": 31.998046875, "max_speed_seen": 31637504, "max_segments": 24}
- `full`: PASS — {"name": "full", "ok": true, "elapsed": 22.635549899998296, "max_segments": 24, "min_len": 1286144, "all_ge_mib": true}
- `resume`: PASS — {"name": "resume", "ok": true, "killed_downloaded": 276856832, "elapsed": 17.082620499997574, "boot_state": "paused"}
- `pause_resume`: PASS — {"name": "pause_resume", "ok": true, "pause_ms": 32.095200003823265, "pre_pause_done": 145031168, "paused_done": 145948672, "elapsed_after_resume": 21.489197200004128}
- `speed`: PASS — {"name": "speed", "ok": true, "elapsed": 36.28551590000279, "rate": 29591471.89636395, "cap": 33554432, "expected_min": 31.998046875, "max_speed_seen": 34169024, "max_segments": 25}

**Overall gate: PASS**

- Total wall time: 226.3 s
