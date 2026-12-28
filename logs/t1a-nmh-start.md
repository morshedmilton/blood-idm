# T1a — NMH `engine.start`

Date: 2026-12-29 (Asia/Dhaka). Owner: nmh-start-team. Scope: `nmh/**`, this log.

## Result

PASS. NMH adds protocol method `engine.start`: idempotent engine launch with bounded wait,
detached `BloodIDM.exe --ui <dir>` spawn, local-path validation, no owner questions.

## Request / response shape (reported to lead + ext-takeover)

Request: `{"v":1,"id":N,"type":"request","method":"engine.start","params":{}}`

Success result (`ok:true`):

- `{"engine":"ready","pid":42668}` — engine reachable (already or became ready in wait).
- `{"engine":"starting","pid":42668}` — spawned by this NMH, not ready within wait; retry after grace.
- `{"engine":"unavailable","error":"engine executable not found"}` — no local engine/ui or spawn failed.

No new error codes were needed; extension can poll `ping` (~4 s) after call.

## Behavior

- If `ping` already answers ok, return `ready` (pid from descriptor if present), never spawn.
- If this host spawned an engine within the last 15 s and ping is still down, return `starting`
  without spawning again.
- Otherwise locate `BloodIDM.exe` in NMH's own directory (`std.sys.Process.self_path`),
  validate absolute local drive path + filename + no `..`/UNC, find `ui` next to it or in
  the parent directory, spawn detached with `--ui <ui>` and null stdio, then poll ping every
  100 ms up to 2.5 s (per-ping timeout 400 ms) and return `ready`/`starting`.
- `std.path.parent` proved POSIX-only on Windows (returned empty for `C:\...`); replaced with
  local `win_dir_of` + `win_join` helpers.
- Session stores `engine_pid` / `engine_started_ns` so repeated calls are cheap and idempotent.
- Engine is detached (`SpawnOptions { detached: true, ... }` + `IoChild.detach`); it survives
  NMH exit. NMH stdio loop never blocks more than ~3 s per `engine.start`.

## Files changed

- `nmh/engine_start.blood` (new): path validation, Windows path helpers, engine_start + result JSON.
- `nmh/messages.blood`: Session fields, method_known includes `engine.start`, dispatch before
  engine-method forwarding, `ping_ready_with(timeout)` helper, Process capability on envelope path.
- `nmh/main.blood`: propagate `std.sys.Process` capability.
- `nmh/nmh_tests.blood`: `method_known("engine.start")`, `local_engine_path_ok` accept/reject test.
- `nmh/nmh_it_tests.blood`: provide `SystemProcess` to existing envelope tests; new tests for
  `engine.start` ready (mock ping + descriptor pid 4242) and starting grace path (pid 777).
- `nmh/README.md`: protocol addition, build/test commands, layout.

## Build

Command:

```
cmd /c scripts\native.cmd build bloodidm.nmh.main -o build\blood-nmh-v04-start.exe
```

Result: `ok: built bloodidm.nmh.main -> build\blood-nmh-v04-start.exe`

- Size: 753,664 bytes
- SHA-256: `43DCEF0D13618B254F156FF1251A2BBB0B2AA4D753CCC36EA4119D80A0A6C30C`

`nmh/manifests/blood-nmh.exe` (tracked v0.2 binary) was not overwritten; final product binary
is rebuilt from source by the release/size owner.

## Test evidence

1. `cmd /c scripts\native.cmd check nmh` → `ok: check`
2. `cmd /c scripts\native.cmd test nmh` → `ok listed=0 picked=36 executed=36 passed=36 failed=0 skipped=0 refused=0`
3. `cmd /c scripts\native.cmd test --fuzz 20 nmh` → `ok listed=0 picked=4 executed=4 passed=4 failed=0 skipped=31 refused=0`

## Real end-to-end evidence (`engine.start` spawns real engine)

Staged `%TEMP%\nmh-start-e2e` with `blood-nmh.exe` (built above), `build\BloodIDM.exe`, `ui\`,
isolated `LOCALAPPDATA`/`USERPROFILE`/`TEMP`. Node harness spawned NMH with allowed Chrome
origin arg, sent framed hello then `engine.start` over stdio:

```
HELLO_MS 6 {"protocol":1,"host":{"name":"blood-nmh","version":"1.0.0"},"engine":{"status":"unavailable","version":null}}
START_MS 115 {"v":1,"id":2,"type":"response","ok":true,"result":{"engine":"ready","pid":42668}}
API {"version":1,"port":51720,"token":"<redacted synthetic-run token>","pid":42668}
PING_MS 3 {"engine":"ready"}
AGAIN_MS 6 {"v":1,"id":4,"type":"response","ok":true,"result":{"engine":"ready","pid":42668}}
```

- Spawn latency 115 ms (<= 3 s); repeated `engine.start` returned `ready` with same pid (idempotent).
- Descriptor `api.json` written with pid matching spawned engine; test killed pid 42668 after.
- Unavailable-layout run (no `BloodIDM.exe` next to NMH):
  `MS 1 {"engine":"unavailable","error":"engine executable not found"}`.
- Note: existing unrelated `build\BloodIDM.exe` processes from other teams were left untouched.

## Blockers / caveats

- None for protocol. `build\blood-nmh.exe` (canonical product artifact) and installer were not
  replaced to respect the nmh-only write scope; lead/size-team should copy/rebuild from source.
- `nmh/manifests/blood-nmh.exe` remains the old tracked binary for the same reason.
