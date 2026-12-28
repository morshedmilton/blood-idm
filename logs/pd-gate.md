# PD gate evidence (engine-spec / AGENT.md §3)

- Date (UTC): 2026-12-28 20:13:53
- Host: nt win32; Python 3.15.3
- Driver: `<repo>\build\pd_gate.exe` (built by scripts\pd-gate.cmd via scripts\native.cmd build engine.gate.main -o build\pd_gate.exe)
- Fixture: Python stdlib ThreadingHTTPServer on 127.0.0.1:62733, deterministic 1 MiB SHAKE-256 pattern, total 1073741824 bytes, global rate 48.0 MiB/s, TLS 1.3 fixture (root CA `ca.pem` trusted only by the gate driver via BLOODIDM_TLS_ROOT_PEM; server chain `server-chain.pem`)
- Expected SHA-256: `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e`
- Per scenario: real `bloodidm.queue.boot` + `bloodidm.api.serve` + `download.add` over local JSON-RPC + `bloodidm.queue.run_engine` + `bloodidm.transfer.run`.
- Reproduce: MSYS_NO_PATHCONV=1 cmd /c scripts\pd-gate.cmd, then python tests\pd_gate.py build\pd_gate.exe --size=1073741824 --rate-mib=48.0 --speed-cap-mib=32.0 --min-segments=16 --tls-pem tests\fixtures\tls\ca.pem --tls-cert tests\fixtures\tls\server-chain.pem --tls-key tests\fixtures\tls\server.key
- TLS fixture: HTTPS fixture port 62734; root `tests\fixtures\tls\ca.pem`; server cert `tests\fixtures\tls\server-chain.pem`.
## TLS Scenario 1: fresh HTTPS download, 16 connections/segments

- jobId `1`, URL `https://127.0.0.1:62734/gate.bin`; `download.add start=true`; `general.max_connections=16`.
- Elapsed 22.586 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; driver rc=0
- Output `%TEMP%\blood-pd-gate-1s79xkg_\tls-full\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e` (match=True)
- job.details polling: samples=329, max_segments=24, min_len=1252352, max_len=192335360, all_ge_1MiB=True
- Fixture stats: requests=24, bytes_sent=1074120192, max_concurrent_connections=17, aborted=12

## TLS Scenario 2: resume after killing the engine mid-transfer

- Run 1: jobId `1`, killed at bytesDone=269905920 after 5.520 s; fixture bytes_sent=270168064, requests=6.
- Restart: boot state `paused`, bytesDone=0; `job.resume` issued.
- Resume elapsed 17.512 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `%TEMP%\blood-pd-gate-1s79xkg_\tls-resume\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- After restart: fixture requests=25, bytes_sent=817452033 (expected remaining ~803835904; extra/overhead=13616129), max_concurrent=17

## TLS Scenario 3: pause mid-transfer then resume

- jobId `1`; pause target bytesDone=145293312; `job.pause` to paused after 46.4 ms (paused bytesDone=147652608); still `paused` after 0.5 s
- `job.resume` to complete in 19.629 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `%TEMP%\blood-pd-gate-1s79xkg_\tls-pause\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- Fixture stats: requests=26, bytes_sent=1074122753 (file 1073741824; extra=380929), max_concurrent=17

## TLS Scenario 4: per-job speed cap via job.set_limits

- jobId `1`; `download.add start=false`, `job.set_limits speedCapBps=33554432 maxConnections=16`, `queue.start Main`
- Elapsed 40.178 s; expected min (total-64KiB)/cap = 31.998 s; avg rate=26724639 B/s; bound cap+64KiB=33619968; max speedBps=31916032
- Output `%TEMP%\blood-pd-gate-1s79xkg_\tls-speed\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`
- Fixture stats: requests=24, bytes_sent=1078730752, max_concurrent=17

## Scenario 1: fresh download, 16 connections/segments

- jobId `1`, URL `http://127.0.0.1:62733/gate.bin`; `settings.set general.max_connections=16`; `download.add start=true`.
- Elapsed 22.871 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; driver rc=0
- Output `%TEMP%\blood-pd-gate-1s79xkg_\full\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e` (match=True)
- job.details polling: samples=365, max_segments=24, min_len=1236992, max_len=180148224, all_ge_1MiB=True, job_max_connections=16
- Segment snapshot: `[{"id": 0, "start": 0, "end": 180148223, "done": 179503104, "state": "pending"}, {"id": 1, "start": 556302336, "end": 692977663, "done": 136675328, "state": "done"}, {"id": 2, "start": 828178432, "end": 942202879, "done": 112787456, "state": "pending"}, {"id": 3, "start": 319864832, "end": 415379455, "done": 95436800, "state": "pending"}, {"id": 4, "start": 444317696, "end": 528130047, "done": 82591744, "state": "pending"}, {"id": 5, "start": 213344256, "end": 283107327, "done": 69763072, "state": "done"}, {"id": 6, "start": 975339520, "end": 1039499263, "done": 63733760, "state": "pending"}, {"id": 7, "start": 733872128, "end": 784236543, "done": 50364416, "state": "done"}, {"id": 8, "start": 784236544, "end": 828178431, "done": 43941888, "state": "done"}, {"id": 9, "start": 692977664, "end": 733872127, "done": 40894464, "state": "done"}, {"id": 10, "start": 283107328, "end": 319864831, "done": 36757504, "state": "done"}, {"id": 11, "start": 1039499264, "end": 1073741823, "done": 33652736, "state": "pending"}, {"id": 12, "start": 943439872, "end": 974012415, "done": 29376512, "state": "pending"}, {"id": 13, "start": 183742464, "end": 209596415, "done": 25317376, "state": "pending"}, {"id": 14, "start": 530792448, "end": 553271295, "done": 21479424, "state": "pending"}, {"id": 15, "start": 420765696, "end": 438689791, "done": 17924096, "state": "done"}, {"id": 16, "start": 438689792, "end": 444317695, "done": 5627904, "state": "done"}, {"id": 17, "start": 415379456, "end": 420765695, "done": 5296128, "state": "pending"}, {"id": 18, "start": 209596416, "end": 213344255, "done": 3133440, "state": "pending"}, {"id": 19, "start": 180148224, "end": 183742463, "done": 2828288, "state": "pending"}, {"id": 20, "start": 553271296, "end": 556302335, "done": 2015232, "state": "pending"}, {"id": 21, "start": 528130048, "end": 530792447, "done": 1335296, "state": "pending"}, {"id": 22, "start": 974012416, "end": 975339519, "done": 0, "state": "pending"}, {"id": 23, "start": 942202880, "end": 943439871, "done": 0, "state": "pending"}]`
- Fixture stats: requests=24, bytes_sent=1074857984, max_concurrent_connections=17, aborted=12
- Range requests seen (23): `['bytes=733872128-828178431', 'bytes=784236544-828178431', 'bytes=556302336-1073741823', 'bytes=692977664-733872127', 'bytes=213344256-319864831', 'bytes=283107328-319864831', 'bytes=438689792-444317695', 'bytes=420765696-444317695', 'bytes=415379456-420765695', 'bytes=319864832-556302335', 'bytes=975339520-1073741823', 'bytes=1039499264-1073741823', 'bytes=209596416-213344255', 'bytes=183742464-213344255', 'bytes=180148224-183742463', 'bytes=553271296-556302335', 'bytes=530792448-556302335', 'bytes=974012416-975339519', 'bytes=942202880-943439871', 'bytes=828178432-1073741823', 'bytes=528130048-530792447', 'bytes=444317696-556302335', 'bytes=943439872-975339519']`

## Scenario 2: resume after killing the engine mid-transfer

- Run 1: jobId `1`, killed at bytesDone=275095552 after 5.514 s; fixture bytes_sent=275488768, requests=6.
- Restart: boot state `paused`, bytesDone=0; `job.resume` issued.
- Resume elapsed 17.199 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `%TEMP%\blood-pd-gate-1s79xkg_\resume\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- After restart: fixture requests=25, bytes_sent=813168641 (expected remaining ~798646272; extra/overhead=14522369), max_concurrent=17

## Scenario 3: pause mid-transfer then resume

- jobId `1`; pause target bytesDone=145195008; `job.pause` to paused after 32.2 ms (paused bytesDone=146046976); still `paused` after 0.5 s
- `job.resume` to complete in 19.483 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `%TEMP%\blood-pd-gate-1s79xkg_\pause\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- Fixture stats: requests=26, bytes_sent=1075003393 (file 1073741824; extra=1261569), max_concurrent=17

## Scenario 4: per-job speed cap via job.set_limits

- jobId `1`; `download.add start=false`, `job.set_limits speedCapBps=33554432 maxConnections=16`, `queue.start Main`
- Elapsed 36.151 s; expected min (total-64KiB)/cap = 31.998 s; avg rate=29701215 B/s; bound cap+64KiB=33619968; max speedBps=34150738
- Output `%TEMP%\blood-pd-gate-1s79xkg_\speed\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`
- Fixture stats: requests=22, bytes_sent=1079068533, max_concurrent=17

## Summary

- `tls_full`: PASS — {"name": "tls_full", "ok": true, "elapsed": 22.585828399998718, "max_segments": 24, "min_len": 1252352, "all_ge_mib": true}
- `tls_resume`: PASS — {"name": "tls_resume", "ok": true, "killed_downloaded": 269905920, "elapsed": 17.51234619999741, "boot_state": "paused"}
- `tls_pause`: PASS — {"name": "tls_pause", "ok": true, "pause_ms": 46.448000000964385, "pre_pause_done": 145293312, "paused_done": 147652608, "elapsed_after_resume": 19.629219200003718}
- `tls_speed`: PASS — {"name": "tls_speed", "ok": true, "elapsed": 40.17797239999345, "rate": 26724639.39469915, "cap": 33554432, "expected_min": 31.998046875, "max_speed_seen": 31916032, "max_segments": 24}
- `full`: PASS — {"name": "full", "ok": true, "elapsed": 22.870794299997215, "max_segments": 24, "min_len": 1236992, "all_ge_mib": true}
- `resume`: PASS — {"name": "resume", "ok": true, "killed_downloaded": 275095552, "elapsed": 17.19862640000065, "boot_state": "paused"}
- `pause_resume`: PASS — {"name": "pause_resume", "ok": true, "pause_ms": 32.16850000171689, "pre_pause_done": 145195008, "paused_done": 146046976, "elapsed_after_resume": 19.48325240000122}
- `speed`: PASS — {"name": "speed", "ok": true, "elapsed": 36.15144419999706, "rate": 29701215.200694177, "cap": 33554432, "expected_min": 31.998046875, "max_speed_seen": 34150738, "max_segments": 22}

**Overall gate: PASS**

- Total wall time: 223.8 s
