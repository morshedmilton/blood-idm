# Blood IDM — download benchmark (PM triage)

- Date (UTC): 2026-12-27T14:56:25.464Z
- Engine: `build\BloodIDM.exe` (launched with `--ui ui`, fresh sandboxed LOCALAPPDATA/USERPROFILE)
- Fixture: in-memory Range server from `tests/pd_gate.py` (`FixtureServer`, plain HTTP, 127.0.0.1, no rate cap)
- Payload: 1 GiB (1073741824 bytes), sha256 verified against fixture pattern after each run
- Throughput = payload bytes / wall time from `download.add` until terminal `job.status`; engine peak RAM = OS `PeakWorkingSet64` of BloodIDM.exe.

| Connections | Payload | Time (s) | Throughput (MiB/s) | Engine peak RAM (MiB) | State |
|---:|---:|---:|---:|---:|---|
| 16 | 1 GiB | 3.02 | 339.3 | 9.8 | complete |
| 1 | 1 GiB | 3.05 | 335.5 | 8.9 | complete |

Speedup (16 vs 1 connection(s)): 1.01x

## Notes / gaps
- Loopback plain HTTP only; the TLS/HTTPS leg is a documented engine gap (HTTPS downloads stay in `connecting`), so it is deferred until TLS is wired.
- The fixture is one Python process on loopback; at this payload size it (not the network) limits parallelism, so 16 vs 1 connections can show little/no speedup. Use these numbers for engine overhead/peak RAM, not WAN expectations.
- `build/BloodIDM.exe` is the pre-existing prebuilt engine binary; relinking current source failed in this environment because MSVC CRT libs (`msvcrt.lib`, `vcruntime.lib`, `legacy_stdio_definitions.lib`) are missing (see `logs/p2-triage.md`).
- Single run per configuration on this machine; numbers are machine/loopback-specific, not a CDN measurement.
- Reproduce: `node scripts/bench.mjs` (defaults to build/BloodIDM.exe, 1 GiB, connections 16,1).
