# G4 TLS speed-cap pacing profile — baseline

- exe `E:\! Don't Sleep\Blood IDM\build\pd_gate-g4-trace.exe`; TLS fixture size 8388608 B, server rate 16.0 MiB/s, speed cap 8388608 B/s (8.0 MiB/s), max_conn=16
- Engine env: `BLOODIDM_TLS_ROOT_PEM`, `BLOODIDM_PACE_TRACE=1` (temporary per-read trace file `g4-pace-trace.log` under store temp_root, written by `pace_trace` in `engine/engine/transfer.blood`)
- Elapsed 4.478 s; avg rate 1873430 B/s; last job state assembling; marker `{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`
- Reads traced: 513; delivered payload (sum n) = 8388608 B; fixture bytes_sent=9216000; requests=3
- n distribution (bytes per read): 8192:2, 16384:511
- n min/mean/max: 8192 / 16352 / 16384
- Pacer charge per read (baseline code): READ_CHUNK_BYTES = 65536 B → charged 33619968 B for 8388608 B delivered = 4.01x overcharge (effective rate = cap / 4.01 = 2093064 B/s)
- pace_wait_ns sum = 3.425 s (mean 6.677 ms/read, max 18.222 ms)
- actual slept_ns sum = 8.054 s (mean 15.699 ms/read, max 32.276 ms)
- read_ns sum = 0.043 s (mean 0.085 ms/read, max 0.257 ms)

## First 12 trace lines
```
PACE n=16384 max=65536 pace_wait_ns=0 slept_ns=0 read_ns=118800 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=7241000 slept_ns=16850000 read_ns=162100 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=0 slept_ns=200 read_ns=54200 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=7554800 slept_ns=14373100 read_ns=39800 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=323600 slept_ns=14375900 read_ns=56000 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=0 slept_ns=100 read_ns=40300 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=7572900 slept_ns=15193000 read_ns=166500 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=0 slept_ns=100 read_ns=42500 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=7521900 slept_ns=13826900 read_ns=61600 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=953700 slept_ns=15069500 read_ns=60300 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=0 slept_ns=100 read_ns=50400 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=7466800 slept_ns=14809300 read_ns=60600 cap=Option.Some { value: 8388608 }
```
