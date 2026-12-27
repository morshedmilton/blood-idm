# Blood IDM — download benchmark (PM triage)

- Date (UTC): 2026-12-27T19:25:22.728Z
- Engine: `build\BloodIDM.exe` (launched with `--ui ui`, fresh sandboxed LOCALAPPDATA/USERPROFILE)
- HTTP fixture: in-memory Range server from `tests/pd_gate.py` (`FixtureServer`, plain HTTP, 127.0.0.1, no rate cap)
- HTTPS leg: public `https://download.thinkbroadband.com/1GB.zip` (system trust store; public internet, not loopback; the 1GB.zip is 1,073,725,334 bytes, ~1 GiB)
- Payload: 1 GiB (1073741824 bytes), sha256 verified (fixture pattern for HTTP; both HTTPS runs must agree)
- Throughput = payload bytes / wall time from `download.add` until terminal `job.status`; engine peak RAM = OS `PeakWorkingSet64` of BloodIDM.exe.

| Protocol | Connections | Payload | Time (s) | Throughput (MiB/s) | Engine peak RAM (MiB) | State |
|---|---:|---:|---:|---:|---:|---|
| HTTP | 16 | 1 GiB | 4.98 | 205.8 | 10.1 | complete |
| HTTP | 1 | 1 GiB | 5.70 | 179.8 | 8.8 | complete |
| HTTPS | 16 | 1.0000 GiB (1073725334 B) | 164.24 | 6.2 | 16.7 | complete |
| HTTPS | 1 | 1.0000 GiB (1073725334 B) | 210.51 | 4.9 | 10.9 | complete |

HTTP speedup (16 vs 1 connection(s)): 1.14x
HTTPS speedup (16 vs 1 connection(s)): 1.28x

## Notes / gaps
- The local TLS fixture (`tests/fixtures/tls/`) is trusted only by `build/pd_gate.exe` via `BLOODIDM_TLS_ROOT_PEM`; `build/BloodIDM.exe` uses the system trust store, so the HTTPS leg here uses a public certificate (ThinkBroadband) instead of installing a test CA into the Windows store.
- The fixture is one Python process on loopback; at this payload size it (not the network) limits parallelism, so 16 vs 1 connections can show little/no speedup. Use these numbers for engine overhead/peak RAM, not WAN expectations.
- `build/BloodIDM.exe` was rebuilt from current source with the local CRT shim (sha256 in `logs/p2-triage.md` / report).
- HTTPS numbers depend on the public internet path to ThinkBroadband and may vary between runs. OVH (proof.ovh.net) was tried first: 10 MiB succeeded, 1 GiB made the engine exit (16 conns exit 1, 1 conn exit 4294967295) and the host later timed out; not used for numbers.
- Single run per configuration on this machine; loopback HTTP numbers are not a CDN measurement.
- Reproduce: `node scripts/bench.mjs` (defaults to build/BloodIDM.exe, 1 GiB, connections 16,1).
