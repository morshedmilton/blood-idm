# G4 TLS speed-cap pacing profile — after

- exe `E:\! Don't Sleep\Blood IDM\build\pd_gate-g4-trace.exe`; TLS fixture size 8388608 B, server rate 16.0 MiB/s, speed cap 8388608 B/s (8.0 MiB/s), max_conn=16
- Engine env: `BLOODIDM_TLS_ROOT_PEM`, `BLOODIDM_PACE_TRACE=1` (temporary per-read trace file `g4-pace-trace.log` under store temp_root, written by `pace_trace` in `engine/engine/transfer.blood`)
- Elapsed 1.578 s; avg rate 5316471 B/s; last job state complete; marker `{'jobId': '1', 'state': 'complete', 'downloaded': 8388608, 'total': 8388608}`
- Reads traced: 513; delivered payload (sum n) = 8388608 B; fixture bytes_sent=8757248; requests=2
- n distribution (bytes per read): 8192:2, 16384:511
- n min/mean/max: 8192 / 16352 / 16384
- Pacer charge per read (baseline code): READ_CHUNK_BYTES = 65536 B → charged 33619968 B for 8388608 B delivered = 4.01x overcharge (effective rate = cap / 4.01 = 2093064 B/s)
- pace_wait_ns sum = 0.111 s (mean 0.217 ms/read, max 3.022 ms)
- actual slept_ns sum = 1.416 s (mean 2.761 ms/read, max 14.301 ms)
- read_ns sum = 0.041 s (mean 0.080 ms/read, max 0.285 ms)

## First 12 trace lines
```
PACE n=16384 max=65536 pace_wait_ns=0 slept_ns=21400 read_ns=106100 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=0 slept_ns=600 read_ns=90200 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=0 slept_ns=700 read_ns=67900 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=0 slept_ns=600 read_ns=68000 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=0 slept_ns=600 read_ns=67100 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=817650 slept_ns=7501200 read_ns=68500 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=0 slept_ns=600 read_ns=109700 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=0 slept_ns=400 read_ns=48500 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=0 slept_ns=700 read_ns=49700 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=0 slept_ns=500 read_ns=42500 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=1037175 slept_ns=13152300 read_ns=59200 cap=Option.Some { value: 8388608 }
PACE n=16384 max=65536 pace_wait_ns=0 slept_ns=1100 read_ns=187200 cap=Option.Some { value: 8388608 }
```
