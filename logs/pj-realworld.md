# PJ real-world HTTPS downloads — 2026-12-27

Subject: `build\BloodIDM-tls.exe` built from `engine.app.main` with the PJ TLS changes.
Run isolated with `LOCALAPPDATA` and `USERPROFILE` pointed at a fresh temp folder (so the real user profile was not touched). The engine was started as `BloodIDM-tls.exe --ui ui`, then driven over its loopback JSON-RPC with `download.add` and `job.status`.

| URL | Engine state | Bytes | Engine SHA-256 | Node HTTPS SHA-256 | Match |
|---|---|---|---|---|---|
| `https://example.com/` | complete | 577 | `25ddf2c883e0d1958ea971d279a7e4f0fd446724ee3db7db19dadabd4a62e484` | `25ddf2c883e0d1958ea971d279a7e4f0fd446724ee3db7db19dadabd4a62e484` | yes |
| `https://raw.githubusercontent.com/anomalyco/blood/HEAD/README.md` | complete | 9999 | `17ee84dfea81afd36ca018e084b6d54dab338e4433e63289b85fdad5bd3ada9f` | `17ee84dfea81afd36ca018e084b6d54dab338e4433e63289b85fdad5bd3ada9f` | yes |

Files landed under `<temp profile>\Downloads\BloodIDM\Other\` as `download` and `README.md`.

Gaps: the local TLS 1.3 fixture and 1 GiB/16-part/resume/pause/speed-cap TLS run in `scripts/pd-gate.cmd` have not been executed yet; the old `pd-gate` covers plaintext HTTP only. TLS 1.2-only servers, session resumption, 0-RTT and proxy CONNECT remain unsupported.
