# PD gate evidence (engine-spec / AGENT.md §3)

- Date (UTC): 2026-12-27 17:25:17
- Host: nt win32; Python 3.15.3
- Driver: `E:\! Don't Sleep\Blood IDM\build\pd_gate.exe` (built by scripts\pd-gate.cmd via scripts\native.cmd build engine.gate.main -o build\pd_gate.exe)
- Fixture: Python stdlib ThreadingHTTPServer on 127.0.0.1:51029, deterministic 1 MiB SHAKE-256 pattern, total 1073741824 bytes, global rate 48.0 MiB/s, TLS 1.3 fixture (root CA `ca.pem` trusted only by the gate driver via BLOODIDM_TLS_ROOT_PEM; server chain `server-chain.pem`)
- Expected SHA-256: `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e`
- Per scenario: real `bloodidm.queue.boot` + `bloodidm.api.serve` + `download.add` over local JSON-RPC + `bloodidm.queue.run_engine` + `bloodidm.transfer.run`.
- Reproduce: MSYS_NO_PATHCONV=1 cmd /c scripts\pd-gate.cmd, then python tests\pd_gate.py build\pd_gate.exe --size=1073741824 --rate-mib=48.0 --speed-cap-mib=32.0 --min-segments=16 --tls-pem tests\fixtures\tls\ca.pem --tls-cert tests\fixtures\tls\server-chain.pem --tls-key tests\fixtures\tls\server.key
- TLS fixture: HTTPS fixture port 51030; root `tests\fixtures\tls\ca.pem`; server cert `tests\fixtures\tls\server-chain.pem`.
## TLS Scenario 1: fresh HTTPS download, 16 connections/segments

- jobId `1`, URL `https://127.0.0.1:51030/gate.bin`; `download.add start=true`; `general.max_connections=16`.
- Elapsed 22.453 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; driver rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-oy5at1cb\tls-full\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e` (match=True)
- job.details polling: samples=333, max_segments=24, min_len=1222656, max_len=192246784, all_ge_1MiB=True
- Fixture stats: requests=24, bytes_sent=1074060288, max_concurrent_connections=17, aborted=12

## TLS Scenario 2: resume after killing the engine mid-transfer

- Run 1: jobId `1`, killed at bytesDone=274821120 after 5.515 s; fixture bytes_sent=275034112, requests=6.
- Restart: boot state `paused`, bytesDone=0; `job.resume` issued.
- Resume elapsed 17.225 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-oy5at1cb\tls-resume\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- After restart: fixture requests=25, bytes_sent=812434433 (expected remaining ~798920704; extra/overhead=13513729), max_concurrent=17

## TLS Scenario 3: pause mid-transfer then resume

- jobId `1`; pause target bytesDone=144195584; `job.pause` to paused after 31.8 ms (paused bytesDone=144998400); still `paused` after 0.5 s
- `job.resume` to complete in 19.462 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-oy5at1cb\tls-pause\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- Fixture stats: requests=28, bytes_sent=1074249729 (file 1073741824; extra=507905), max_concurrent=18

## TLS Scenario 4: per-job speed cap via job.set_limits

- jobId `1`; `download.add start=false`, `job.set_limits speedCapBps=33554432 maxConnections=16`, `queue.start Main`
- Elapsed 132.259 s; expected min (total-64KiB)/cap = 31.998 s; avg rate=8118464 B/s; bound cap+64KiB=33619968; max speedBps=8519680
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-oy5at1cb\tls-speed\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`
- Fixture stats: requests=24, bytes_sent=1078585344, max_concurrent=18

## Scenario 1: fresh download, 16 connections/segments

- jobId `1`, URL `http://127.0.0.1:51029/gate.bin`; `settings.set general.max_connections=16`; `download.add start=true`.
- Elapsed 22.316 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; driver rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-oy5at1cb\full\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e` (match=True)
- job.details polling: samples=365, max_segments=24, min_len=1282048, max_len=193669120, all_ge_1MiB=True, job_max_connections=16
- Segment snapshot: `[{"id": 0, "start": 0, "end": 193669119, "done": 192872448, "state": "pending"}, {"id": 1, "start": 563183616, "end": 699670527, "done": 136486912, "state": "done"}, {"id": 2, "start": 831488000, "end": 944619519, "done": 112754688, "state": "pending"}, {"id": 3, "start": 330317824, "end": 425545727, "done": 95227904, "state": "done"}, {"id": 4, "start": 453328896, "end": 536289279, "done": 82034688, "state": "pending"}, {"id": 5, "start": 225812480, "end": 298291199, "done": 71262208, "state": "pending"}, {"id": 6, "start": 977633280, "end": 1038221311, "done": 60588032, "state": "done"}, {"id": 7, "start": 739459072, "end": 788731007, "done": 49271936, "state": "done"}, {"id": 8, "start": 788731008, "end": 831487999, "done": 42756992, "state": "done"}, {"id": 9, "start": 699670528, "end": 739459071, "done": 39788544, "state": "done"}, {"id": 10, "start": 1038221312, "end": 1073741823, "done": 35520512, "state": "done"}, {"id": 11, "start": 944619520, "end": 977633279, "done": 32522240, "state": "pending"}, {"id": 12, "start": 299573248, "end": 328966143, "done": 28172288, "state": "pending"}, {"id": 13, "start": 197283840, "end": 222154751, "done": 24096768, "state": "pending"}, {"id": 14, "start": 539049984, "end": 560316415, "done": 20365312, "state": "pending"}, {"id": 15, "start": 431071232, "end": 447684607, "done": 16613376, "state": "done"}, {"id": 16, "start": 447684608, "end": 453328895, "done": 5644288, "state": "done"}, {"id": 17, "start": 425545728, "end": 431071231, "done": 5525504, "state": "done"}, {"id": 18, "start": 222154752, "end": 225812479, "done": 2764800, "state": "pending"}, {"id": 19, "start": 193669120, "end": 197283839, "done": 2807808, "state": "pending"}, {"id": 20, "start": 560316416, "end": 563183615, "done": 1851392, "state": "pending"}, {"id": 21, "start": 536289280, "end": 539049983, "done": 1761280, "state": "pending"}, {"id": 22, "start": 328966144, "end": 330317823, "done": 0, "state": "pending"}, {"id": 23, "start": 298291200, "end": 299573247, "done": 0, "state": "pending"}]`
- Fixture stats: requests=24, bytes_sent=1074959232, max_concurrent_connections=17, aborted=12
- Range requests seen (23): `['bytes=788731008-831487999', 'bytes=739459072-831487999', 'bytes=699670528-739459071', 'bytes=563183616-1073741823', 'bytes=1038221312-1073741823', 'bytes=977633280-1073741823', 'bytes=425545728-431071231', 'bytes=447684608-453328895', 'bytes=431071232-453328895', 'bytes=330317824-563183615', 'bytes=831488000-1073741823', 'bytes=944619520-977633279', 'bytes=193669120-197283839', 'bytes=222154752-225812479', 'bytes=197283840-225812479', 'bytes=536289280-539049983', 'bytes=560316416-563183615', 'bytes=539049984-563183615', 'bytes=453328896-563183615', 'bytes=225812480-330317823', 'bytes=298291200-299573247', 'bytes=299573248-330317823', 'bytes=328966144-330317823']`

## Scenario 2: resume after killing the engine mid-transfer

- Run 1: jobId `1`, killed at bytesDone=277495808 after 5.523 s; fixture bytes_sent=277823488, requests=6.
- Restart: boot state `paused`, bytesDone=0; `job.resume` issued.
- Resume elapsed 17.227 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-oy5at1cb\resume\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- After restart: fixture requests=25, bytes_sent=810577921 (expected remaining ~796246016; extra/overhead=14331905), max_concurrent=18

## Scenario 3: pause mid-transfer then resume

- jobId `1`; pause target bytesDone=143982592; `job.pause` to paused after 62.9 ms (paused bytesDone=146341888); still `paused` after 0.5 s
- `job.resume` to complete in 19.467 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-oy5at1cb\pause\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- Fixture stats: requests=26, bytes_sent=1074962433 (file 1073741824; extra=1220609), max_concurrent=18

## Scenario 4: per-job speed cap via job.set_limits

- jobId `1`; `download.add start=false`, `job.set_limits speedCapBps=33554432 maxConnections=16`, `queue.start Main`
- Elapsed 36.329 s; expected min (total-64KiB)/cap = 31.998 s; avg rate=29556102 B/s; bound cap+64KiB=33619968; max speedBps=34013184
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-oy5at1cb\speed\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`
- Fixture stats: requests=22, bytes_sent=1078871494, max_concurrent=18

## Summary

- `tls_full`: PASS — {"name": "tls_full", "ok": true, "elapsed": 22.452690999998595, "max_segments": 24, "min_len": 1222656, "all_ge_mib": true}
- `tls_resume`: PASS — {"name": "tls_resume", "ok": true, "killed_downloaded": 274821120, "elapsed": 17.225003799998376, "boot_state": "paused"}
- `tls_pause`: PASS — {"name": "tls_pause", "ok": true, "pause_ms": 31.767000000400003, "pre_pause_done": 144195584, "paused_done": 144998400, "elapsed_after_resume": 19.462056900003518}
- `tls_speed`: PASS — {"name": "tls_speed", "ok": true, "elapsed": 132.25923679999687, "rate": 8118463.78354442, "cap": 33554432, "expected_min": 31.998046875, "max_speed_seen": 8519680, "max_segments": 24}
- `full`: PASS — {"name": "full", "ok": true, "elapsed": 22.316003300002194, "max_segments": 24, "min_len": 1282048, "all_ge_mib": true}
- `resume`: PASS — {"name": "resume", "ok": true, "killed_downloaded": 277495808, "elapsed": 17.22749969999859, "boot_state": "paused"}
- `pause_resume`: PASS — {"name": "pause_resume", "ok": true, "pause_ms": 62.93310000182828, "pre_pause_done": 143982592, "paused_done": 146341888, "elapsed_after_resume": 19.46747129999858}
- `speed`: PASS — {"name": "speed", "ok": true, "elapsed": 36.32893899999908, "rate": 29556101.927447625, "cap": 33554432, "expected_min": 31.998046875, "max_speed_seen": 34013184, "max_segments": 22}

**Overall gate: PASS**

- Total wall time: 315.3 s
