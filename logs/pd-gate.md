# PD gate evidence (engine-spec / AGENT.md §3)

- Date (UTC): 2026-12-25 22:15:12
- Host: nt win32; Python 3.15.3
- Driver: `E:\! Don't Sleep\Blood IDM\build\pd_gate.exe` (built by `scripts\pd-gate.cmd`) via `scripts\native.cmd build engine.gate.main -o build\pd_gate.exe`
- Fixture: Python stdlib ThreadingHTTPServer on 127.0.0.1:62975, deterministic 1 MiB SHAKE-256 pattern, total 1073741824 bytes, global rate 48.0 MiB/s
- Expected SHA-256: `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e`
- Per scenario: real `bloodidm.queue.boot` + `bloodidm.api.serve` + `download.add` over local JSON-RPC + `bloodidm.queue.run_engine` + `bloodidm.transfer.run`.
- Reproduce: `MSYS_NO_PATHCONV=1 cmd /c "scripts\pd-gate.cmd"` (builds driver, runs `python tests\pd_gate.py build\pd_gate.exe` with size=1073741824, rate=48.0 MiB/s, speed-cap=32.0 MiB/s, min-segments=16; stdout is this file).

## HTTPS attempt (required by PD gate)

- URL `https://127.0.0.1:62975/gate.bin`; jobId `1`; `download.add start=true` over local JSON-RPC.
- After 3 s: job state=`connecting`, bytesDone=0, error=`None`; fixture requests so far=0 (must stay 0: no plaintext downgrade).
- No terminal job state: driver timed out waiting for terminal job
- Engine fails closed before TLS: `engine/protocols/http.blood:1090` returns `ProtoError.Tls { reason: "https is not supported in this build" }`.
- Per engine-spec §3.3.4/§3.5, `ProtoError.Tls` is retried with backoff (transient network, never downgraded to plaintext), so the job stays non-terminal.
- pkg/tls is not wired into `bloodidm.http` (no TLS wrap of the engine Conn); HTTPS gate cannot run in this build. Explicit gap, not a pass.

## Scenario 1: fresh download, 16 connections/segments

- jobId `1`, URL `http://127.0.0.1:62975/gate.bin`; `settings.set general.max_connections=16`; `download.add start=true`.
- Elapsed 22.401 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; driver rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-fubn_nt9\full\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e` (match=True)
- job.details polling: samples=385, max_segments=24, min_len=1327104, max_len=193429504, all_ge_1MiB=True, job_max_connections=16
- Segment snapshot: `[{"id": 0, "start": 0, "end": 193429503, "done": 192479232, "state": "pending"}, {"id": 1, "start": 563347456, "end": 699318271, "done": 135970816, "state": "done"}, {"id": 2, "start": 831455232, "end": 944619519, "done": 112721920, "state": "pending"}, {"id": 3, "start": 330301440, "end": 426344447, "done": 95158272, "state": "pending"}, {"id": 4, "start": 453378048, "end": 535314431, "done": 81936384, "state": "done"}, {"id": 5, "start": 225640448, "end": 298205183, "done": 71303168, "state": "pending"}, {"id": 6, "start": 977633280, "end": 1038286847, "done": 60653568, "state": "done"}, {"id": 7, "start": 739213312, "end": 788594687, "done": 49381376, "state": "done"}, {"id": 8, "start": 788594688, "end": 831455231, "done": 42860544, "state": "done"}, {"id": 9, "start": 699318272, "end": 739213311, "done": 39895040, "state": "done"}, {"id": 10, "start": 1038286848, "end": 1073741823, "done": 35454976, "state": "done"}, {"id": 11, "start": 944619520, "end": 977633279, "done": 32456704, "state": "pending"}, {"id": 12, "start": 299532288, "end": 328957951, "done": 28082176, "state": "pending"}, {"id": 13, "start": 197001216, "end": 221970431, "done": 24117248, "state": "pending"}, {"id": 14, "start": 429195264, "end": 450461695, "done": 20316160, "state": "pending"}, {"id": 15, "start": 540901376, "end": 557645823, "done": 16744448, "state": "done"}, {"id": 16, "start": 557645824, "end": 563347455, "done": 5701632, "state": "done"}, {"id": 17, "start": 535314432, "end": 540901375, "done": 5586944, "state": "done"}, {"id": 18, "start": 221970432, "end": 225640447, "done": 2752512, "state": "pending"}, {"id": 19, "start": 193429504, "end": 197001215, "done": 2588672, "state": "pending"}, {"id": 20, "start": 450461696, "end": 453378047, "done": 1867776, "state": "pending"}, {"id": 21, "start": 426344448, "end": 429195263, "done": 1802240, "state": "pending"}, {"id": 22, "start": 328957952, "end": 330301439, "done": 0, "state": "pending"}, {"id": 23, "start": 298205184, "end": 299532287, "done": 0, "state": "pending"}]`
- Fixture stats: requests=24, bytes_sent=1074790400, max_concurrent_connections=17, aborted=12
- Range requests seen (23): `['bytes=788594688-831455231', 'bytes=739213312-831455231', 'bytes=699318272-739213311', 'bytes=563347456-1073741823', 'bytes=1038286848-1073741823', 'bytes=977633280-1073741823', 'bytes=535314432-540901375', 'bytes=557645824-563347455', 'bytes=540901376-563347455', 'bytes=453378048-563347455', 'bytes=944619520-977633279', 'bytes=831455232-1073741823', 'bytes=221970432-225640447', 'bytes=193429504-197001215', 'bytes=197001216-225640447', 'bytes=426344448-429195263', 'bytes=450461696-453378047', 'bytes=330301440-563347455', 'bytes=429195264-453378047', 'bytes=298205184-299532287', 'bytes=328957952-330301439', 'bytes=225640448-330301439', 'bytes=299532288-330301439']`

## Scenario 2: resume after killing the engine mid-transfer

- Run 1: jobId `1`, killed at bytesDone=276217856 after 5.498 s; fixture bytes_sent=276480000, requests=6.
- Restart: boot state `paused`, bytesDone=0; `job.resume` issued.
- Resume elapsed 17.243 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-fubn_nt9\resume\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- After restart: fixture requests=25, bytes_sent=811880449 (expected remaining ~797523968; extra/overhead=14356481), max_concurrent=17

## Scenario 3: pause mid-transfer then resume

- jobId `1`; pause target bytesDone=144211968; `job.pause` → paused after 21.6 ms (paused bytesDone=144998400); still `paused` after 0.5 s
- `job.resume` → complete in 19.525 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-fubn_nt9\pause\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- Fixture stats: requests=26, bytes_sent=1075011585 (file 1073741824; extra=1269761), max_concurrent=17

## Scenario 4: per-job speed cap via job.set_limits

- jobId `1`; `download.add start=false`, `job.set_limits speedCapBps=33554432 maxConnections=16`, `queue.start Main`
- Elapsed 36.762 s; expected min (total−64KiB)/cap = 31.998 s; avg rate=29207977 B/s; bound cap+64KiB=33619968; max speedBps=33955866
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-fubn_nt9\speed\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`
- Fixture stats: requests=22, bytes_sent=1079162443, max_concurrent=17

## Summary

- `https`: GAP — {"name": "https", "ok": false, "expected_gap": true, "detail": "state=connecting bytesDone=0 fixture_requests=0"}
- `full`: PASS — {"name": "full", "ok": true, "elapsed": 22.401458299995284, "max_segments": 24, "min_len": 1327104, "all_ge_mib": true}
- `resume`: PASS — {"name": "resume", "ok": true, "killed_downloaded": 276217856, "elapsed": 17.242931699998735, "boot_state": "paused"}
- `pause_resume`: PASS — {"name": "pause_resume", "ok": true, "pause_ms": 21.63700000528479, "pre_pause_done": 144211968, "paused_done": 144998400, "elapsed_after_resume": 19.525346599999466}
- `speed`: PASS — {"name": "speed", "ok": true, "elapsed": 36.76193760000024, "rate": 29207976.89401423, "cap": 33554432, "expected_min": 31.998046875, "max_speed_seen": 33955866, "max_segments": 22}

**Overall HTTP gate: PASS** (HTTPS gate: documented gap; see above)

- Total wall time: 118.6 s
