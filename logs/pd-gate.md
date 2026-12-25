# PD gate evidence (engine-spec / AGENT.md §3)

- Date (UTC): 2026-12-25 16:09:07
- Host: nt win32; Python 3.15.3
- Driver: `E:\! Don't Sleep\Blood IDM\build\pd_gate.exe` (built by `scripts\pd-gate.cmd`) via `scripts\native.cmd build engine.gate.main -o build\pd_gate.exe`
- Fixture: Python stdlib ThreadingHTTPServer on 127.0.0.1:55881, deterministic 1 MiB SHAKE-256 pattern, total 1073741824 bytes, global rate 48.0 MiB/s
- Expected SHA-256: `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e`
- Per scenario: real `bloodidm.queue.boot` + `bloodidm.api.serve` + `download.add` over local JSON-RPC + `bloodidm.queue.run_engine` + `bloodidm.transfer.run`.
- Reproduce: `MSYS_NO_PATHCONV=1 cmd /c "scripts\pd-gate.cmd"` (builds driver, runs `python tests\pd_gate.py build\pd_gate.exe` with size=1073741824, rate=48.0 MiB/s, speed-cap=32.0 MiB/s, min-segments=16; stdout is this file).

## HTTPS attempt (required by PD gate)

- URL `https://127.0.0.1:55881/gate.bin`; jobId `1`; `download.add start=true` over local JSON-RPC.
- After 3 s: job state=`connecting`, bytesDone=0, error=`None`; fixture requests so far=0 (must stay 0: no plaintext downgrade).
- No terminal job state: driver timed out waiting for terminal job
- Engine fails closed before TLS: `engine/protocols/http.blood:1090` returns `ProtoError.Tls { reason: "https is not supported in this build" }`.
- Per engine-spec §3.3.4/§3.5, `ProtoError.Tls` is retried with backoff (transient network, never downgraded to plaintext), so the job stays non-terminal.
- pkg/tls is not wired into `bloodidm.http` (no TLS wrap of the engine Conn); HTTPS gate cannot run in this build. Explicit gap, not a pass.

## Scenario 1: fresh download, 16 connections/segments

- jobId `1`, URL `http://127.0.0.1:55881/gate.bin`; `settings.set general.max_connections=16`; `download.add start=true`.
- Elapsed 23.199 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; driver rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-hs750rm0\full\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 `d9cc0d0aa9aa3eb87724bdddb7bb20a21b7632085372697a58166776b503ea0e` (match=True)
- job.details polling: samples=392, max_segments=24, min_len=1318912, max_len=193273856, all_ge_1MiB=True, job_max_connections=16
- Segment snapshot: `[{"id": 0, "start": 0, "end": 193273855, "done": 192348160, "state": "pending"}, {"id": 1, "start": 563281920, "end": 699645951, "done": 136364032, "state": "done"}, {"id": 2, "start": 831651840, "end": 945692671, "done": 112787456, "state": "pending"}, {"id": 3, "start": 330170368, "end": 425377791, "done": 95207424, "state": "done"}, {"id": 4, "start": 453312512, "end": 536215551, "done": 81920000, "state": "pending"}, {"id": 5, "start": 225542144, "end": 294780927, "done": 69238784, "state": "done"}, {"id": 6, "start": 977764352, "end": 1040744447, "done": 62554112, "state": "pending"}, {"id": 7, "start": 739475456, "end": 788758527, "done": 49283072, "state": "done"}, {"id": 8, "start": 788758528, "end": 831651839, "done": 42893312, "state": "done"}, {"id": 9, "start": 699645952, "end": 739475455, "done": 39829504, "state": "done"}, {"id": 10, "start": 294780928, "end": 330170367, "done": 35389440, "state": "done"}, {"id": 11, "start": 1040744448, "end": 1073741823, "done": 32473088, "state": "pending"}, {"id": 12, "start": 947011584, "end": 976404479, "done": 28098560, "state": "pending"}, {"id": 13, "start": 196886528, "end": 221822975, "done": 24035328, "state": "pending"}, {"id": 14, "start": 539099136, "end": 560332799, "done": 20316160, "state": "pending"}, {"id": 15, "start": 430931968, "end": 447676415, "done": 16744448, "state": "done"}, {"id": 16, "start": 447676416, "end": 453312511, "done": 5636096, "state": "done"}, {"id": 17, "start": 425377792, "end": 430931967, "done": 5390336, "state": "pending"}, {"id": 18, "start": 221822976, "end": 225542143, "done": 2703360, "state": "pending"}, {"id": 19, "start": 193273856, "end": 196886527, "done": 2678784, "state": "pending"}, {"id": 20, "start": 560332800, "end": 563281919, "done": 1966080, "state": "pending"}, {"id": 21, "start": 536215552, "end": 539099135, "done": 1900544, "state": "pending"}, {"id": 22, "start": 976404480, "end": 977764351, "done": 0, "state": "pending"}, {"id": 23, "start": 945692672, "end": 947011583, "done": 0, "state": "pending"}]`
- Fixture stats: requests=24, bytes_sent=1074774016, max_concurrent_connections=17, aborted=12
- Range requests seen (23): `['bytes=788758528-831651839', 'bytes=739475456-831651839', 'bytes=699645952-739475455', 'bytes=563281920-1073741823', 'bytes=294780928-330170367', 'bytes=225542144-330170367', 'bytes=447676416-453312511', 'bytes=430931968-453312511', 'bytes=330170368-563281919', 'bytes=425377792-430931967', 'bytes=1040744448-1073741823', 'bytes=977764352-1073741823', 'bytes=560332800-563281919', 'bytes=536215552-539099135', 'bytes=193273856-196886527', 'bytes=196886528-225542143', 'bytes=221822976-225542143', 'bytes=539099136-563281919', 'bytes=453312512-563281919', 'bytes=976404480-977764351', 'bytes=947011584-977764351', 'bytes=945692672-947011583', 'bytes=831651840-1073741823']`

## Scenario 2: resume after killing the engine mid-transfer

- Run 1: jobId `1`, killed at bytesDone=277127168 after 5.512 s; fixture bytes_sent=277323776, requests=6.
- Restart: boot state `paused`, bytesDone=0; `job.resume` issued.
- Resume elapsed 17.484 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-hs750rm0\resume\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- After restart: fixture requests=25, bytes_sent=811218945 (expected remaining ~796614656; extra/overhead=14604289), max_concurrent=18

## Scenario 3: pause mid-transfer then resume

- jobId `1`; pause target bytesDone=144539648; `job.pause` → paused after 32.4 ms (paused bytesDone=145391616); still `paused` after 0.5 s
- `job.resume` → complete in 19.386 s; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`; rc=0
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-hs750rm0\pause\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True
- Fixture stats: requests=26, bytes_sent=1075011585 (file 1073741824; extra=1269761), max_concurrent=18

## Scenario 4: per-job speed cap via job.set_limits

- jobId `1`; `download.add start=false`, `job.set_limits speedCapBps=33554432 maxConnections=16`, `queue.start Main`
- Elapsed 37.185 s; expected min (total−64KiB)/cap = 31.998 s; avg rate=28875887 B/s; bound cap+64KiB=33619968; max speedBps=34013184
- Output `C:\Users\morsh\AppData\Local\Temp\blood-pd-gate-hs750rm0\speed\downloads\BloodIDM\Other\gate.bin` size=1073741824 (ok=True); SHA-256 match=True; marker=`{'jobId': '1', 'state': 'complete', 'downloaded': 1073741824, 'total': 1073741824}`
- Fixture stats: requests=22, bytes_sent=1079057144, max_concurrent=18

## Summary

- `https`: GAP — {"name": "https", "ok": false, "expected_gap": true, "detail": "state=connecting bytesDone=0 fixture_requests=0"}
- `full`: PASS — {"name": "full", "ok": true, "elapsed": 23.19900890000281, "max_segments": 24, "min_len": 1318912, "all_ge_mib": true}
- `resume`: PASS — {"name": "resume", "ok": true, "killed_downloaded": 277127168, "elapsed": 17.483714699999837, "boot_state": "paused"}
- `pause_resume`: PASS — {"name": "pause_resume", "ok": true, "pause_ms": 32.439499998872634, "pre_pause_done": 144539648, "paused_done": 145391616, "elapsed_after_resume": 19.386232900000323}
- `speed`: PASS — {"name": "speed", "ok": true, "elapsed": 37.18472240000119, "rate": 28875886.5119285, "cap": 33554432, "expected_min": 31.998046875, "max_speed_seen": 34013184, "max_segments": 22}

**Overall HTTP gate: PASS** (HTTPS gate: documented gap; see above)

- Total wall time: 119.6 s
