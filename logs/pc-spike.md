# PC Spike evidence — pure-Blood ranged download with resume

Date: 2026-12-25
Machine: Windows 11 (`win32 10.0.26300 x64`), Git Bash.

## Toolchain

| Item | Value / command |
|---|---|
| Blood | `blood --version` → `blood 0.0.19 (#5e0e1cdf, store vintage #84dcf744)` |
| Clang | `C:/Program Files/LLVM/bin/clang.exe` (not on PATH; passed via `BLOOD_CC`) |
| MSVC CRT | Visual Studio 2022 Build Tools (`vcvars64.bat`) needed for `lld-link` (`msvcrt.lib`, `legacy_stdio_definitions.lib`) |
| Native binary | `spike/spike.exe` (workspace-relative path) |

## `pkg/http` attempt (failed on this compiler/std pair)

`blood pkg add http` resolved `http 0.1.0` from tag `v0.0.19` (commit `2d107f137191`),
but loading it fails against the installed std (`5e0e1cdf`):

```
$ blood test --engine vm
query-v2 test scope=workspace
refused request: [load] rejected unbound_name: std.url.UrlView (.blood/pkgs/ccc95c3fbe1ae41845434b58f5769eb43d2fc5a40068cf30313259905f2c8458/client/client.blood) at .blood/pkgs/.../client/client.blood:89:12
...
refused request: [load] rejected unbound_name: std.url.UrlView (.blood/pkgs/.../client/ws_client.blood) at .blood/pkgs/.../client/ws_client.blood:1300:12
listed=0 picked=0 executed=0 passed=0 failed=0 skipped=0 refused=1
```

`std.url` in the installed compiler has `std.url.View`, not `UrlView`. Because a broken
dependency blocks the whole workspace, the dependency was removed and the spike uses
`std.sys.Net` raw TCP (`connect` / `send` / `recv_upto` / `close`) with a hand-written
HTTP/1.1 HEAD + ranged GET. HTTPS parsing is supported by `parse_url`, but the raw-TCP
transport only speaks `http://`; `https://` fails with
`https is not supported by this spike (raw TCP is http only)`.

## Files

| File | Purpose |
|---|---|
| `workspace.blood` | `Workspace { members: ["spike"] }` |
| `spike/package.blood` | `Package { name: "spike", entry: "spike.main" }` |
| `spike/core.blood` | pure logic: URL parse, range split, state JSON, HTTP head parse, SHA-256, CLI parse, part join |
| `spike/net.blood` | raw TCP HEAD probe + ranged GET streaming into part files |
| `spike/main.blood` | CLI, resume orchestration, `par_map` parallel fetch, assemble + verify |
| `spike/core_tests.blood` | 12 pure tests (VM engine) |
| `tests/fixtures/range_server.py` | stdlib-only Range HTTP/1.1 server, 8 MiB deterministic file, port ≥ 18080 |
| `logs/range_server_pc.log` | raw server log used below |

## 1. VM tests (root, with `workspace.blood`)

```
$ cd "E:/! Don't Sleep/Blood IDM"
$ blood test --engine vm
ok listed=0 picked=12 executed=12 passed=12 failed=0 skipped=0 refused=0

$ blood check
ok: check
```

Tests cover: URL parse (+ errors, IPv6, userinfo, https default port), range splitting
(8 MiB into 4/8, uneven 10/3, total < connections, 0 total, bad connections), state
encode/decode round-trip + validation, response-head parsing, SHA-256 known vectors
(`""`, `"abc"`), join parts + hash equals whole, CLI parsing.

## 2. Native build

Blood needs the MSVC library environment for `lld-link`. Built through a small `.cmd`
(mirrors the exact shell steps):

```
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul
set BLOOD_CC=C:\Program Files\LLVM\bin\clang.exe
cd /d "E:\! Don't Sleep\Blood IDM"
blood build spike.main -o spike\spike.exe
```

Output:

```
ok: built spike.main -> spike\spike.exe
```

(Without vcvars: `lld-link: error: could not open 'legacy_stdio_definitions.lib' ...` —
expected because the CRT lib dirs are not on `LIB`.)

## 3. Range server

Fixture: `tests/fixtures/range_server.py` — Python stdlib only (`http.server` +
`hashlib` + `threading`), 8 MiB (8,388,608 bytes) deterministic file at `/file.bin`
generated from `sha256(counter)` blocks, `HEAD` + `Range: bytes=a-b` (206 / 416),
16 KiB chunks with 10 ms sleep per chunk (~1.35 s per 2 MiB range) so a kill lands
mid-transfer. Every request logs `time range status` and completion/abort.

```
$ python tests/fixtures/range_server.py --port 18080 --delay-ms 10 > logs/range_server_pc.log 2>&1
$ head -2 logs/range_server_pc.log
1798166237.275 serving 8388608 bytes at http://127.0.0.1:18080/file.bin sha256=dd4dd87ac92dd0462503941469c4f06a70c0e4a1a0a6545d4c2c4e98ea2821e1 chunk=16384 delay_ms=10
```

Expected SHA-256 of the fixture:
`dd4dd87ac92dd0462503941469c4f06a70c0e4a1a0a6545d4c2c4e98ea2821e1`
(independently computed with Python `hashlib.sha256`).

## 4. Fresh download, 4 connections, SHA-256 verified

```
$ ./spike/spike.exe http://127.0.0.1:18080/file.bin \
    'C:\Users\morsh\AppData\Local\Temp\pc-spike\full4.bin' \
    --connections 4 --sha256 dd4dd87ac92dd0462503941469c4f06a70c0e4a1a0a6545d4c2c4e98ea2821e1
exit=0
stdout: ok bytes=8388608 parts=4 sha256=dd4dd87ac92dd0462503941469c4f06a70c0e4a1a0a6545d4c2c4e98ea2821e1 output=C:\Users\morsh\AppData\Local\Temp\pc-spike\full4.bin
stderr: fetching 4 range(s) of 8388608 bytes
```

Server log lines 2–10 (all 4 GETs start within 2 ms and finish together → 4 real
concurrent connections):

```
2  1798166252.576 HEAD /file.bin -> 200 Content-Length=8388608
3  1798166252.580 GET /file.bin Range='bytes=6291456-8388607' -> 206 bytes=6291456-8388607 len=2097152
4  1798166252.581 GET /file.bin Range='bytes=2097152-4194303' -> 206 bytes=2097152-4194303 len=2097152
5  1798166252.581 GET /file.bin Range='bytes=4194304-6291455' -> 206 bytes=4194304-6291455 len=2097152
6  1798166252.582 GET /file.bin Range='bytes=0-2097151' -> 206 bytes=0-2097151 len=2097152
7  1798166253.926 GET /file.bin bytes=6291456-8388607 DONE sent=2097152/2097152 in 1.346s
8  1798166253.927 GET /file.bin bytes=0-2097151 DONE sent=2097152/2097152 in 1.345s
9  1798166253.927 GET /file.bin bytes=4194304-6291455 DONE sent=2097152/2097152 in 1.345s
10 1798166253.927 GET /file.bin bytes=2097152-4194303 DONE sent=2097152/2097152 in 1.346s
```

## 5. Fresh download, 8 connections

```
$ ./spike/spike.exe http://127.0.0.1:18080/file.bin \
    'C:\Users\morsh\AppData\Local\Temp\pc-spike\full8.bin' \
    --connections 8 --sha256 dd4dd87ac92dd0462503941469c4f06a70c0e4a1a0a6545d4c2c4e98ea2821e1
exit=0
stdout: ok bytes=8388608 parts=8 sha256=dd4dd87ac92dd0462503941469c4f06a70c0e4a1a0a6545d4c2c4e98ea2821e1 output=C:\Users\morsh\AppData\Local\Temp\pc-spike\full8.bin
stderr: fetching 8 range(s) of 8388608 bytes
```

Server log lines 11–27: 8 GETs in 2 ms, each `len=1048576`, all DONE in ~0.673 s.

## 6. SHA-256 mismatch exits non-zero

```
$ ./spike/spike.exe http://127.0.0.1:18080/file.bin \
    'C:\Users\morsh\AppData\Local\Temp\pc-spike\mismatch.bin' \
    --connections 4 --sha256 0000000000000000000000000000000000000000000000000000000000000000
exit=1
stderr: fetching 4 range(s) of 8388608 bytes
stderr: error: sha256 mismatch: expected 0000000000000000000000000000000000000000000000000000000000000000, got dd4dd87ac92dd0462503941469c4f06a70c0e4a1a0a6545d4c2c4e98ea2821e1
mismatch.bin not written
```

The output file is written only after the digest check passes.

## 7. Kill mid-transfer, then resume with the same output file

Start the download with `--connections 4` (no `--sha256`), wait until the four part
files total ≥ 2.5 MB, then `taskkill /F /PID <pid>`:

```
started pid=21356
killing pid=21356 when total_part_bytes=2686976
SUCCESS: The process with PID 21356 has been terminated.

after kill: resume.bin.part0 size=1064960
after kill: resume.bin.part1 size=1064960
after kill: resume.bin.part2 size=1064960
after kill: resume.bin.part3 size=1064960
state: {"version":1,"total":8388608,"parts":[{"start":0,"end":2097151,"have":0},{"start":2097152,"end":4194303,"have":0},{"start":4194304,"end":6291455,"have":0},{"start":6291456,"end":8388607,"have":0}]}
run1 stderr: fetching 4 range(s) of 8388608 bytes
```

(The state file is written at start; the actual on-disk part sizes are authoritative on
resume.) Server log lines 37–45 recorded the killed run:

```
37 1798166264.593 HEAD /file.bin -> 200 Content-Length=8388608
38 1798166264.598 GET /file.bin Range='bytes=6291456-8388607' -> 206 bytes=6291456-8388607 len=2097152
39 1798166264.598 GET /file.bin Range='bytes=4194304-6291455' -> 206 bytes=4194304-6291455 len=2097152
40 1798166264.598 GET /file.bin Range='bytes=0-2097151' -> 206 bytes=0-2097151 len=2097152
41 1798166264.599 GET /file.bin Range='bytes=2097152-4194303' -> 206 bytes=2097152-4194303 len=2097152
42 1798166265.280 GET /file.bin bytes=4194304-6291455 ABORTED after 1064960/2097152 bytes in 0.682s
43 1798166265.280 GET /file.bin bytes=2097152-4194303 ABORTED after 1064960/2097152 bytes in 0.682s
44 1798166265.281 GET /file.bin bytes=0-2097151 ABORTED after 1064960/2097152 bytes in 0.682s
45 1798166265.281 GET /file.bin bytes=6291456-8388607 ABORTED after 1064960/2097152 bytes in 0.683s
```

Resume command (same output path, with `--sha256`):

```
$ ./spike/spike.exe http://127.0.0.1:18080/file.bin \
    'C:\Users\morsh\AppData\Local\Temp\pc-spike\resume.bin' \
    --connections 4 --sha256 dd4dd87ac92dd0462503941469c4f06a70c0e4a1a0a6545d4c2c4e98ea2821e1
exit=0
stderr: resume: 4259840 of 8388608 bytes already on disk
stderr: fetching 4 range(s) of 8388608 bytes
stdout: ok bytes=8388608 parts=4 sha256=dd4dd87ac92dd0462503941469c4f06a70c0e4a1a0a6545d4c2c4e98ea2821e1 output=C:\Users\morsh\AppData\Local\Temp\pc-spike\resume.bin
```

4259840 = 4 × 1064960 counted from the part files. Server log lines 46–54 prove the
resumed requests start mid-range, not from the beginning (`1064960` inside each 2 MiB
part; lengths are the remaining `1032192` bytes):

```
46 1798166265.770 HEAD /file.bin -> 200 Content-Length=8388608
47 1798166265.773 GET /file.bin Range='bytes=7356416-8388607' -> 206 bytes=7356416-8388607 len=1032192
48 1798166265.773 GET /file.bin Range='bytes=1064960-2097151' -> 206 bytes=1064960-2097151 len=1032192
49 1798166265.774 GET /file.bin Range='bytes=3162112-4194303' -> 206 bytes=3162112-4194303 len=1032192
50 1798166265.774 GET /file.bin Range='bytes=5259264-6291455' -> 206 bytes=5259264-6291455 len=1032192
51 1798166266.435 GET /file.bin bytes=7356416-8388607 DONE sent=1032192/1032192 in 0.662s
52 1798166266.435 GET /file.bin bytes=1064960-2097151 DONE sent=1032192/1032192 in 0.662s
53 1798166266.435 GET /file.bin bytes=5259264-6291455 DONE sent=1032192/1032192 in 0.661s
54 1798166266.435 GET /file.bin bytes=3162112-4194303 DONE sent=1032192/1032192 in 0.662s
```

Independent check after resume:

```
size 8388608 sha256 dd4dd87ac92dd0462503941469c4f06a70c0e4a1a0a6545d4c2c4e98ea2821e1
```

Final state file after resume:

```
{"version":1,"total":8388608,"parts":[{"start":0,"end":2097151,"have":2097152},{"start":2097152,"end":4194303,"have":2097152},{"start":4194304,"end":6291455,"have":2097152},{"start":6291456,"end":8388607,"have":2097152}]}
```

## Gaps / deliberate simplifications

- `https://` URLs parse correctly, but the transport is raw TCP `http://` only; there is
  no TLS layer in the spike (would need `pkg/tls`, which was not attempted after
  `pkg/http` failed to load).
- State `have` counts are refreshed at run start and after the parallel fetch phase;
  during a run, on-disk part sizes are the source of truth on resume (demonstrated above).
- No retry/timeout/redirect handling; a failed range returns exit 1 and the next run
  resumes from part sizes.
- `--connections` is capped at 64 (`MAX_CONNECTIONS`); default 4.
