# blood-nmh — native messaging host

Blood native messaging host (NMH). Bridges browser extensions (Chrome, Edge, Firefox)
and the Blood IDM engine over stdio frames plus the engine's loopback JSON-RPC (§10).
Written 100% in Blood (`nmh/*.blood`).

## Protocol addition: `engine.start` (v0.4 / T1a)

The extension sends the normal v1 request envelope with empty params:

```json
{"v":1,"id":7,"type":"request","method":"engine.start","params":{}}
```

Success response (`ok:true`, result object):

```json
{"engine":"ready","pid":42668}
{"engine":"starting","pid":42668}
{"engine":"unavailable","error":"engine executable not found"}
```

- `ready`: engine already reachable (ping ok) or became ready within the wait budget;
  `pid` is present when known (descriptor pid / spawned pid).
- `starting`: this NMH process spawned the engine but it is not ready yet; `pid` is the
  spawned pid. Repeated calls within the 15 s grace window return `starting` without
  spawning again (idempotent, prevents duplicate launches).
- `unavailable`: no local engine next to NMH, no `ui` folder, or launch failed; `error`
  carries a short reason.
- Idempotent: if `ping` already succeeds, `engine.start` returns `ready` without spawning.
- Bounded: waits at most ~2.5 s for readiness (poll interval 100 ms, per-ping timeout
  400 ms), so the NMH reader loop is never blocked forever.
- Launch: `<nmh dir>\BloodIDM.exe --ui <nmh dir>\ui` (fallback `<nmh dir>\..\ui`)
  detached (`SpawnOptions.detached = true`, stdin/stdout/stderr = null), no console dialog.
- Security: engine path comes only from `std.sys.Process.self_path()` plus `BloodIDM.exe`,
  validated as an absolute local drive path (drive letter + `:` + `\`), no UNC, no `..`,
  filename must be `BloodIDM.exe`. No params/paths are accepted from the caller.
- Shutdown: the spawned engine is detached and keeps running after NMH exits; NMH itself
  exits 0 on stdin EOF / framing failure as before. `engine.start` does not kill the engine.

Implementation: `nmh/engine_start.blood`; dispatch: `nmh/messages.blood`;
`Session` carries `engine_pid` and `engine_started_ns` across requests.

## Build and test

```bat
cmd /c scripts\native.cmd check nmh
cmd /c scripts\native.cmd test nmh
cmd /c scripts\native.cmd test --fuzz 20 nmh
cmd /c scripts\native.cmd build bloodidm.nmh.main -o build\blood-nmh.exe
```

Native tests (`nmh/nmh_tests.blood`, `nmh/nmh_it_tests.blood`, `nmh/nmh_fuzz_tests.blood`)
cover framing, envelope, error mapping, descriptor/handshake, watch polling, engine.start
shape (`ready` with descriptor pid, `starting` grace path) and path validation.

## Layout

- `main.blood` — stdio reader/watcher loops and startup gate
- `framing.blood`, `envelope.blood`, `messages.blood` — §3 framing, §4/§5/§9 envelope, dispatch
- `engine_client.blood`, `engine_start.blood` — loopback RPC client and engine launch
- `descriptor.blood`, `caller.blood` — api.json descriptor and allowed caller/manifest contract
- `manifests/` — checked-in host manifests/registry contract
