# PD gate evidence (engine-spec / AGENT.md §3)

- Date (UTC): 2026-12-27 23:17:45
- Host: nt win32; Python 3.15.3
- Driver: `E:\! Don't Sleep\Blood IDM\build\pd_gate.exe` (built by scripts\pd-gate.cmd via scripts\native.cmd build engine.gate.main -o build\pd_gate.exe)
- Fixture: Python stdlib ThreadingHTTPServer on 127.0.0.1:53106, deterministic 1 MiB SHAKE-256 pattern, total 1073741824 bytes, global rate 48.0 MiB/s, TLS 1.3 fixture (root CA `ca.pem` trusted only by the gate driver via BLOODIDM_TLS_ROOT_PEM; server chain `server-chain.pem`)
- Expected SHA-256: `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e`
- Per scenario: real `bloodidm.queue.boot` + `bloodidm.api.serve` + `download.add` over local JSON-RPC + `bloodidm.queue.run_engine` + `bloodidm.transfer.run`.
- Reproduce: MSYS_NO_PATHCONV=1 cmd /c scripts\pd-gate.cmd, then python tests\pd_gate.py build\pd_gate.exe --size=1073741824 --rate-mib=48.0 --speed-cap-mib=32.0 --min-segments=16 --tls-pem tests\fixtures\tls\ca.pem --tls-cert tests\fixtures\tls\server-chain.pem --tls-key tests\fixtures\tls\server.key
- TLS fixture: HTTPS fixture port 53107; root `tests\fixtures\tls\ca.pem`; server cert `tests\fixtures\tls\server-chain.pem`.
## TLS Scenario 1: fresh HTTPS download, 16 connections/segments

- jobId `1`, URL `https://127.0.0.1:53107/gate.bin`; `download.add start=true`; `general.max_connections=16`.
- Elapsed 22.239 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; driver rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-k4cjljhr\tls-full\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e` (match=True)
- job.details polling: samples=373, max_segments=24, min_len=1310720, max_len=194420736, all_ge_1MiB=True
- Fixture stats: requests=24, bytes_sent=1074010112, max_concurrent_connections=18, aborted=12

## TLS Scenario 2: resume after killing the engine mid-transfer

- Run 1: jobId `1`, killed at bytesDone=277061632 after 5.516 s; fixture bytes_sent=277323776, requests=6.
- Restart: boot state `paused`, bytesDone=0; `job.resume` issued.
- Resume elapsed 17.072 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-k4cjljhr\tls-resume\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- After restart: fixture requests=25, bytes_sent=810092545 (expected remaining ~796680192; extra/overhead=13412353), max_concurrent=18

## TLS Scenario 3: pause mid-transfer then resume

- jobId `1`; pause target bytesDone=145014784; `job.pause` to paused after 63.6 ms (paused bytesDone=148242432); still `paused` after 0.5 s
- `job.resume` to complete in 19.373 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-k4cjljhr\tls-pause\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- Fixture stats: requests=26, bytes_sent=1074286593 (file 1073741824; extra=544769), max_concurrent=18

## TLS Scenario 4: per-job speed cap via job.set_limits

- jobId `1`; `download.add start=false`, `job.set_limits speedCapBps=33554432 maxConnections=16`, `queue.start Main`
- Elapsed 37.227 s; expected min (total-64KiB)/cap = 31.998 s; avg rate=28842780 B/s; bound cap+64KiB=33619968; max speedBps=33751040
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-k4cjljhr\tls-speed\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`
- Fixture stats: requests=24, bytes_sent=1078857728, max_concurrent=18

## Scenario 1: fresh download, 16 connections/segments

- jobId `1`, URL `http://127.0.0.1:53106/gate.bin`; `settings.set general.max_connections=16`; `download.add start=true`.
- Elapsed 22.375 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; driver rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-k4cjljhr\full\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e` (match=True)
- job.details polling: samples=346, max_segments=24, min_len=1220608, max_len=189558784, all_ge_1MiB=True, job_max_connections=16
- Segment snapshot: `[{"id": 0, "start": 0, "end": 189558783, "done": 188678144, "state": "pending"}, {"id": 1, "start": 562888704, "end": 695025663, "done": 132136960, "state": "done"}, {"id": 2, "start": 829030400, "end": 942800895, "done": 113377280, "state": "pending"}, {"id": 3, "start": 327843840, "end": 423370751, "done": 95526912, "state": "done"}, {"id": 4, "start": 451837952, "end": 535298047, "done": 82542592, "state": "pending"}, {"id": 5, "start": 222216192, "end": 295411711, "done": 71974912, "state": "pending"}, {"id": 6, "start": 976420864, "end": 1037697023, "done": 61276160, "state": "done"}, {"id": 7, "start": 735543296, "end": 785514495, "done": 49971200, "state": "done"}, {"id": 8, "start": 785514496, "end": 829030399, "done": 43515904, "state": "done"}, {"id": 9, "start": 695025664, "end": 735543295, "done": 40517632, "state": "done"}, {"id": 10, "start": 1037697024, "end": 1073741823, "done": 36044800, "state": "done"}, {"id": 11, "start": 942800896, "end": 976420863, "done": 33161216, "state": "pending"}, {"id": 12, "start": 296632320, "end": 326582271, "done": 28753920, "state": "pending"}, {"id": 13, "start": 193060864, "end": 218554367, "done": 24584192, "state": "pending"}, {"id": 14, "start": 538116096, "end": 559972351, "done": 20905984, "state": "pending"}, {"id": 15, "start": 428883968, "end": 446218239, "done": 17334272, "state": "done"}, {"id": 16, "start": 446218240, "end": 451837951, "done": 5521408, "state": "pending"}, {"id": 17, "start": 423370752, "end": 428883967, "done": 5496832, "state": "pending"}, {"id": 18, "start": 218554368, "end": 222216191, "done": 2695168, "state": "pending"}, {"id": 19, "start": 189558784, "end": 193060863, "done": 2527232, "state": "pending"}, {"id": 20, "start": 559972352, "end": 562888703, "done": 1933312, "state": "pending"}, {"id": 21, "start": 535298048, "end": 538116095, "done": 1835008, "state": "pending"}, {"id": 22, "start": 326582272, "end": 327843839, "done": 0, "state": "pending"}, {"id": 23, "start": 295411712, "end": 296632319, "done": 0, "state": "pending"}]`
- Fixture stats: requests=24, bytes_sent=1074802688, max_concurrent_connections=18, aborted=12
- Range requests seen (23): `['bytes=785514496-829030399', 'bytes=735543296-829030399', 'bytes=562888704-1073741823', 'bytes=695025664-735543295', 'bytes=1037697024-1073741823', 'bytes=976420864-1073741823', 'bytes=428883968-451837951', 'bytes=423370752-428883967', 'bytes=446218240-451837951', 'bytes=327843840-562888703', 'bytes=942800896-976420863', 'bytes=829030400-1073741823', 'bytes=535298048-538116095', 'bytes=559972352-562888703', 'bytes=218554368-222216191', 'bytes=189558784-193060863', 'bytes=193060864-222216191', 'bytes=451837952-562888703', 'bytes=538116096-562888703', 'bytes=326582272-327843839', 'bytes=222216192-327843839', 'bytes=295411712-296632319', 'bytes=296632320-327843839']`

## Scenario 2: resume after killing the engine mid-transfer

- Run 1: jobId `1`, killed at bytesDone=276635648 after 5.519 s; fixture bytes_sent=277684224, requests=6.
- Restart: boot state `paused`, bytesDone=0; `job.resume` issued.
- Resume elapsed 17.005 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-k4cjljhr\resume\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- After restart: fixture requests=25, bytes_sent=811413505 (expected remaining ~797106176; extra/overhead=14307329), max_concurrent=18

## Scenario 3: pause mid-transfer then resume

- jobId `1`; pause target bytesDone=143622144; `job.pause` to paused after 47.7 ms (paused bytesDone=146046976); still `paused` after 0.5 s
- `job.resume` to complete in 19.384 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-k4cjljhr\pause\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- Fixture stats: requests=26, bytes_sent=1075142657 (file 1073741824; extra=1400833), max_concurrent=18

## Scenario 4: per-job speed cap via job.set_limits

- jobId `1`; `download.add start=false`, `job.set_limits speedCapBps=33554432 maxConnections=16`, `queue.start Main`
- Elapsed 36.047 s; expected min (total-64KiB)/cap = 31.998 s; avg rate=29787486 B/s; bound cap+64KiB=33619968; max speedBps=34013184
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-k4cjljhr\speed\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`
- Fixture stats: requests=24, bytes_sent=1079764437, max_concurrent=18

## Summary

- `tls_full`: PASS — {"name": "tls_full", "ok": true, "elapsed": 22.238870200002566, "max_segments": 24, "min_len": 1310720, "all_ge_mib": true}
- `tls_resume`: PASS — {"name": "tls_resume", "ok": true, "killed_downloaded": 277061632, "elapsed": 17.071597900001507, "boot_state": "paused"}
- `tls_pause`: PASS — {"name": "tls_pause", "ok": true, "pause_ms": 63.611700003093574, "pre_pause_done": 145014784, "paused_done": 148242432, "elapsed_after_resume": 19.37280230000033}
- `tls_speed`: PASS — {"name": "tls_speed", "ok": true, "elapsed": 37.227403400000185, "rate": 28842780.477136225, "cap": 33554432, "expected_min": 31.998046875, "max_speed_seen": 33751040, "max_segments": 24}
- `full`: PASS — {"name": "full", "ok": true, "elapsed": 22.375221299997065, "max_segments": 24, "min_len": 1220608, "all_ge_mib": true}
- `resume`: PASS — {"name": "resume", "ok": true, "killed_downloaded": 276635648, "elapsed": 17.005169500000193, "boot_state": "paused"}
- `pause_resume`: PASS — {"name": "pause_resume", "ok": true, "pause_ms": 47.696599998744205, "pre_pause_done": 143622144, "paused_done": 146046976, "elapsed_after_resume": 19.383867700002156}
- `speed`: PASS — {"name": "speed", "ok": true, "elapsed": 36.046741599995585, "rate": 29787486.367426105, "cap": 33554432, "expected_min": 31.998046875, "max_speed_seen": 34013184, "max_segments": 24}

**Overall gate: PASS**

- Total wall time: 219.0 s
