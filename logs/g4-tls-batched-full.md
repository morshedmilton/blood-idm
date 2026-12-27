# PD gate evidence (engine-spec / AGENT.md §3)

- Date (UTC): 2026-12-27 22:19:36
- Host: nt win32; Python 3.15.3
- Driver: `E:\! Don't Sleep\Blood IDM\build\pd_gate-g4.exe` (built by scripts\pd-gate.cmd via scripts\native.cmd build engine.gate.main -o build\pd_gate.exe)
- Fixture: Python stdlib ThreadingHTTPServer on 127.0.0.1:61863, deterministic 1 MiB SHAKE-256 pattern, total 1073741824 bytes, global rate 48.0 MiB/s, TLS 1.3 fixture (root CA `ca.pem` trusted only by the gate driver via BLOODIDM_TLS_ROOT_PEM; server chain `server-chain.pem`)
- Expected SHA-256: `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e`
- Per scenario: real `bloodidm.queue.boot` + `bloodidm.api.serve` + `download.add` over local JSON-RPC + `bloodidm.queue.run_engine` + `bloodidm.transfer.run`.
- Reproduce: MSYS_NO_PATHCONV=1 cmd /c scripts\pd-gate.cmd, then python tests\pd_gate.py build\pd_gate.exe --size=1073741824 --rate-mib=48.0 --speed-cap-mib=32.0 --min-segments=16 --tls-pem tests\fixtures\tls\ca.pem --tls-cert tests\fixtures\tls\server-chain.pem --tls-key tests\fixtures\tls\server.key
- TLS fixture: HTTPS fixture port 61865; root `tests/fixtures/tls/ca.pem`; server cert `tests/fixtures/tls/server-chain.pem`.
## TLS Scenario 1: fresh HTTPS download, 16 connections/segments

- jobId `1`, URL `https://127.0.0.1:61865/gate.bin`; `download.add start=true`; `general.max_connections=16`.
- Elapsed 22.292 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; driver rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-ch4lg2mf\tls-full\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e` (match=True)
- job.details polling: samples=380, max_segments=24, min_len=1253376, max_len=193916928, all_ge_1MiB=True
- Fixture stats: requests=24, bytes_sent=1074098176, max_concurrent_connections=18, aborted=12

## TLS Scenario 2: resume after killing the engine mid-transfer

- Run 1: jobId `1`, killed at bytesDone=278126592 after 5.559 s; fixture bytes_sent=279175168, requests=6.
- Restart: boot state `paused`, bytesDone=0; `job.resume` issued.
- Resume elapsed 17.036 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-ch4lg2mf\tls-resume\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- After restart: fixture requests=25, bytes_sent=809912321 (expected remaining ~795615232; extra/overhead=14297089), max_concurrent=18

## TLS Scenario 3: pause mid-transfer then resume

- jobId `1`; pause target bytesDone=145129472; `job.pause` to paused after 32.8 ms (paused bytesDone=147505152); still `paused` after 0.5 s
- `job.resume` to complete in 19.442 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-ch4lg2mf\tls-pause\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- Fixture stats: requests=26, bytes_sent=1074102273 (file 1073741824; extra=360449), max_concurrent=18

## TLS Scenario 4: per-job speed cap via job.set_limits

- jobId `1`; `download.add start=false`, `job.set_limits speedCapBps=33554432 maxConnections=16`, `queue.start Main`
- Elapsed 40.390 s; expected min (total-64KiB)/cap = 31.998 s; avg rate=26584177 B/s; bound cap+64KiB=33619968; max speedBps=33488896
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-ch4lg2mf\tls-speed\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`
- Fixture stats: requests=24, bytes_sent=1077993472, max_concurrent=18

## Scenario 1: fresh download, 16 connections/segments

- jobId `1`, URL `http://127.0.0.1:61863/gate.bin`; `settings.set general.max_connections=16`; `download.add start=true`.
- Elapsed 22.586 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; driver rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-ch4lg2mf\full\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e` (match=True)
- job.details polling: samples=348, max_segments=24, min_len=1294336, max_len=184721408, all_ge_1MiB=True, job_max_connections=16
- Segment snapshot: `[{"id": 0, "start": 0, "end": 184721407, "done": 183828480, "state": "pending"}, {"id": 1, "start": 558563328, "end": 694919167, "done": 136355840, "state": "done"}, {"id": 2, "start": 828997632, "end": 942456831, "done": 113016832, "state": "pending"}, {"id": 3, "start": 323289088, "end": 418914303, "done": 95625216, "state": "done"}, {"id": 4, "start": 447447040, "end": 530907135, "done": 82608128, "state": "pending"}, {"id": 5, "start": 217481216, "end": 290635775, "done": 71991296, "state": "pending"}, {"id": 6, "start": 976191488, "end": 1037565951, "done": 61374464, "state": "done"}, {"id": 7, "start": 735461376, "end": 785498111, "done": 50036736, "state": "done"}, {"id": 8, "start": 785498112, "end": 828997631, "done": 43499520, "state": "done"}, {"id": 9, "start": 694919168, "end": 735461375, "done": 40542208, "state": "done"}, {"id": 10, "start": 1037565952, "end": 1073741823, "done": 36175872, "state": "done"}, {"id": 11, "start": 942456832, "end": 976191487, "done": 33177600, "state": "pending"}, {"id": 12, "start": 291930112, "end": 321978367, "done": 28803072, "state": "pending"}, {"id": 13, "start": 188235776, "end": 213794815, "done": 24756224, "state": "pending"}, {"id": 14, "start": 533725184, "end": 555679743, "done": 21037056, "state": "pending"}, {"id": 15, "start": 424427520, "end": 441794559, "done": 17367040, "state": "done"}, {"id": 16, "start": 441794560, "end": 447447039, "done": 5652480, "state": "done"}, {"id": 17, "start": 418914304, "end": 424427519, "done": 5513216, "state": "done"}, {"id": 18, "start": 213794816, "end": 217481215, "done": 2736128, "state": "pending"}, {"id": 19, "start": 184721408, "end": 188235775, "done": 2580480, "state": "pending"}, {"id": 20, "start": 555679744, "end": 558563327, "done": 1835008, "state": "pending"}, {"id": 21, "start": 530907136, "end": 533725183, "done": 1900544, "state": "pending"}, {"id": 22, "start": 321978368, "end": 323289087, "done": 65536, "state": "pending"}, {"id": 23, "start": 290635776, "end": 291930111, "done": 0, "state": "pending"}]`
- Fixture stats: requests=24, bytes_sent=1074782208, max_concurrent_connections=17, aborted=12
- Range requests seen (23): `['bytes=785498112-828997631', 'bytes=735461376-828997631', 'bytes=558563328-1073741823', 'bytes=694919168-735461375', 'bytes=1037565952-1073741823', 'bytes=976191488-1073741823', 'bytes=441794560-447447039', 'bytes=418914304-424427519', 'bytes=424427520-447447039', 'bytes=323289088-558563327', 'bytes=828997632-1073741823', 'bytes=942456832-976191487', 'bytes=530907136-533725183', 'bytes=213794816-217481215', 'bytes=188235776-217481215', 'bytes=184721408-188235775', 'bytes=447447040-558563327', 'bytes=555679744-558563327', 'bytes=533725184-558563327', 'bytes=321978368-323289087', 'bytes=217481216-323289087', 'bytes=291930112-323289087', 'bytes=290635776-291930111']`

## Scenario 2: resume after killing the engine mid-transfer

- Run 1: jobId `1`, killed at bytesDone=277012480 after 5.536 s; fixture bytes_sent=278405120, requests=6.
- Restart: boot state `paused`, bytesDone=0; `job.resume` issued.
- Resume elapsed 17.024 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-ch4lg2mf\resume\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- After restart: fixture requests=25, bytes_sent=810883073 (expected remaining ~796729344; extra/overhead=14153729), max_concurrent=18

## Scenario 3: pause mid-transfer then resume

- jobId `1`; pause target bytesDone=144670720; `job.pause` to paused after 27.5 ms (paused bytesDone=145522688); still `paused` after 0.5 s
- `job.resume` to complete in 19.399 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-ch4lg2mf\pause\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- Fixture stats: requests=26, bytes_sent=1075068929 (file 1073741824; extra=1327105), max_concurrent=18

## Scenario 4: per-job speed cap via job.set_limits

- jobId `1`; `download.add start=false`, `job.set_limits speedCapBps=33554432 maxConnections=16`, `queue.start Main`
- Elapsed 36.173 s; expected min (total-64KiB)/cap = 31.998 s; avg rate=29683477 B/s; bound cap+64KiB=33619968; max speedBps=34013184
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-ch4lg2mf\speed\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`
- Fixture stats: requests=23, bytes_sent=1078421453, max_concurrent=18

## Summary

- `tls_full`: PASS — {"name": "tls_full", "ok": true, "elapsed": 22.292096299999685, "max_segments": 24, "min_len": 1253376, "all_ge_mib": true}
- `tls_resume`: PASS — {"name": "tls_resume", "ok": true, "killed_downloaded": 278126592, "elapsed": 17.035976999999548, "boot_state": "paused"}
- `tls_pause`: PASS — {"name": "tls_pause", "ok": true, "pause_ms": 32.82960000069579, "pre_pause_done": 145129472, "paused_done": 147505152, "elapsed_after_resume": 19.442101399996318}
- `tls_speed`: PASS — {"name": "tls_speed", "ok": true, "elapsed": 40.39026069999818, "rate": 26584176.615627747, "cap": 33554432, "expected_min": 31.998046875, "max_speed_seen": 33488896, "max_segments": 24}
- `full`: PASS — {"name": "full", "ok": true, "elapsed": 22.585710200000904, "max_segments": 24, "min_len": 1294336, "all_ge_mib": true}
- `resume`: PASS — {"name": "resume", "ok": true, "killed_downloaded": 277012480, "elapsed": 17.023880900000222, "boot_state": "paused"}
- `pause_resume`: PASS — {"name": "pause_resume", "ok": true, "pause_ms": 27.545900004042778, "pre_pause_done": 144670720, "paused_done": 145522688, "elapsed_after_resume": 19.39901240000472}
- `speed`: PASS — {"name": "speed", "ok": true, "elapsed": 36.17304780000268, "rate": 29683476.768023968, "cap": 33554432, "expected_min": 31.998046875, "max_speed_seen": 34013184, "max_segments": 23}

**Overall gate: PASS**

- Total wall time: 222.9 s
