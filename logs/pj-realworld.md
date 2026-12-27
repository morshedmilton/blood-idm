# PJ real-world HTTPS downloads — 2026-12-27

Subject: `build\BloodIDM-tls.exe` built from `engine.app.main` with the PJ TLS changes.
Run isolated with `LOCALAPPDATA` and `USERPROFILE` pointed at a fresh temp folder (so the real user profile was not touched). The engine was started as `BloodIDM-tls.exe --ui ui`, then driven over its loopback JSON-RPC with `download.add` and `job.status`.

| URL | Engine state | Bytes | Engine SHA-256 | Node HTTPS SHA-256 | Match |
|---|---|---|---|---|---|
| `https://example.com/` | complete | 577 | `25ddf2c883e0d1958ea971d279a7e4f0fd446724ee3db7db19dadabd4a62e484` | `25ddf2c883e0d1958ea971d279a7e4f0fd446724ee3db7db19dadabd4a62e484` | yes |
| `https://raw.githubusercontent.com/anomalyco/blood/HEAD/README.md` | complete | 9999 | `17ee84dfea81afd36ca018e084b6d54dab338e4433e63289b85fdad5bd3ada9f` | `17ee84dfea81afd36ca018e084b6d54dab338e4433e63289b85fdad5bd3ada9f` | yes |

Files landed under `<temp profile>\Downloads\BloodIDM\Other\` as `download` and `README.md`.

The local TLS 1.3 fixture and 1 GiB/16-part/resume/pause/speed-cap TLS run in `scripts/pd-gate.cmd` have since been executed and PASS (see `logs/pd-gate.md`, 315.3 s, 8 scenarios). TLS 1.2-only servers, session resumption, 0-RTT and proxy CONNECT remain unsupported.

### 3rd URL (deterministic, fixed commit) — 2026-12-27

| URL | Engine state | Bytes | Engine SHA-256 | Node HTTPS SHA-256 | Match |
|---|---|---|---|---|---|
| `https://raw.githubusercontent.com/anomalyco/blood/427981f4d5a53da52eaa1f70b75170bd23c2de46/README.md` | complete | 9999 | `f73899c49e70669cc60b6212d9177d720d412f2eeef79e251970f42caa85a4fc` | `f73899c49e70669cc60b6212d9177d720d412f2eeef79e251970f42caa85a4fc` | yes |
| `https://cdn.jsdelivr.net/npm/jquery@3.7.1/dist/jquery.min.js` | complete | 87533 | `fc9a93dd241f6b045cbff0481cf4e1901becd0e12fb45166a8f17f95823f0b1a` | `fc9a93dd241f6b045cbff0481cf4e1901becd0e12fb45166a8f17f95823f0b1a` | yes |

The URL uses a pinned commit (not `HEAD`) so the bytes are stable; the previous `HEAD/README.md` test was fine on the first pass but that URL changes with repo activity.

This gives 3 distinct matched public HTTPS endpoints (example.com, pinned GitHub raw, jsDelivr). The earlier `https://www.cloudflare.com/cdn-cgi/trace` run was NOT counted: the endpoint echoes per-request fields and the engine received 218 bytes (`3f6f106b03893e27e73ac09f7eab39f4a72e0b434d01f22bd4578c6f3e836850`) while Node HTTPS received 219 bytes (`0afa1b7351757bfb1c09340ba44fae45aeddf78c635b4cebe36ebdc24ee32106`) — a dynamic endpoint, so no match claim.

### PD gate TLS fixture (1 GiB) — 2026-12-27

- `scripts/pd-gate.cmd` now runs the TLS leg as well: fixture CA + server chain in `tests/fixtures/tls/` (test-only, self-signed, SAN `IP:127.0.0.1`); the gate driver trusts only that CA via `BLOODIDM_TLS_ROOT_PEM` (`engine/engine/gate.blood` uses `std.sys.TlsRoots.Test`).
- `cmd /c scripts\pd-gate.cmd` -> rc 0, **Overall gate: PASS**, total wall time 315.3 s (`logs/pd-gate.md`):
  - `tls_full`: 1 GiB over TLS 1.3, 24 segments (min 1,222,656 B), 22.45 s, SHA-256 matches expected (`d9cc0d0a...`).
  - `tls_resume`: killed at 274,821,120 B, boot paused, `job.resume` completed in 17.2 s, SHA match; post-restart bytes_sent 812,434,433 vs remaining ~798,920,704 (13.5 MB overhead).
  - `tls_pause`: pause acked in 31.8 ms, still paused after 0.5 s, resume 19.46 s, SHA match; extra 507,905 B.
  - `tls_speed`: cap 33,554,432 B/s, completed in 132.26 s, avg 8.12 MB/s, max speedBps 8,519,680 — within the cap bound (pass), but much slower than the HTTP speed run (36.33 s). Cause not investigated; follow-up candidate (pacing + TLS read loop).
  - HTTP scenarios `full`/`resume`/`pause_resume`/`speed` all PASS too (elapsed 22.3 s / 17.2 s / 19.5 s / 36.3 s).
- Note: the log prints "Reproduce: MSYS_NO_PATHCONV=1 cmd /c scripts\pd-gate.cmd, then python tests\pd_gate.py ...": the cmd script already runs the full python command, so the second part is reference only.
- Gaps remaining: TLS 1.2-only servers, session resumption, 0-RTT, proxy CONNECT. Public CA trust (system store) is exercised by the 3 matched real-world URLs; the PD gate uses the local test CA only.
