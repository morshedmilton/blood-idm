# Blood IDM — P2 triage (final, v0.2.0)

> **Historical (pre-G7 rebuild):** the SHA-256 values below are for earlier build artifacts. Final hashes: `docs/release-notes-v0.2.0.md` / `logs/FINAL-REPORT-v0.2.0.md`.

- Date (UTC): 2026-12-28
- Scope: all 8 documented P2 findings in `logs/hardening-review.md` (H-03..H-08, H-09 plus H-02/H-07 context; H-08 is the shell P2).
- No commit/tag/push made by PM; root owns git.

| ID | Severity | Final status | Resolution / reason | Evidence |
|---|---|---|---|---|
| H-02 | P2 | **FIXED (PH)** | NMH framing rejects 0/1-byte payloads in both directions (fixed during PH; not reopened). | nmh/framing.blood: encode_frame refuses n < 2 or n > MAX_MESSAGE_BYTES; next_frame classifies 0/1/>1 MiB as BadLength; full native suites pass. |
| H-03 | P2 | **FIXED** | `engine/api/methods.blood` `download.add` upserts the job's sanitized headers via `Store.save_secrets(site_key(j.url), j.headers)` after `add_job` (engine-spec §5.3.7 / FR-55; cookies already in `j.headers`, store filters to Authorization/Proxy-Authorization/Cookie). Needs `bloodidm.os` propagated through `dispatch.blood` and `api/http.blood`. | Targeted native test `blood test engine -k "serve loopback"` → `picked=1 executed=1 passed=1 failed=0 refused=0`; the test asserts `credentials.json` contains the Authorization/cookie secret values and `state.json` contains neither. Full engine suite 105/105 native. |
| H-04 | P2 | **WONTFIX** | `state.json` and `engine.log` contain no token, cookie, Authorization or header values by construction (`state.json` writes `headers: []`; log call sites format only paths/static reasons) and live under the per-user `%LOCALAPPDATA%\BloodIDM` profile with the inherited user-profile ACL. Applying an owner-only DACL needs a new helper in `engine/os/` (FFI, outside PM write scope) or rewriting the whole append-only log per line (breaks append semantics). Low risk; revisit if data_dir moves outside the user profile or log content gains sensitive fields. | Not changed; no secrets in either file per hardening review and store tests. |
| H-05 | P2 | **WONTFIX** | Test-only gap: `write_owner_only` applies SDDL `D:P(A;;GA;;;OW)` and is used for `api.json`, `credentials.json` and `save_secrets`; PH review verified the code path manually. Blood stdlib has no process-spawn/ACL-query API, so an automated DACL assertion needs new FFI in `engine/os/` (outside scope) or an external harness. | No code change; DACL check remains manual. |
| H-06 | P2 | **WONTFIX** | Single-instance check (descriptor + alive pid + authenticated loopback ping) matches the frozen engine-spec design; the TOCTOU window is a documented residual. Closing it needs an OS named mutex/spec decision, not a triage-size fix; no double-launch failure observed. | Not changed. |
| H-07 | P2 | **FIXED** | `nmh/engine_client.blood`: `reply_fits_frame(body_len)` reserves 1024 bytes of wrapper (`body_len + 1024 <= MAX_MESSAGE_BYTES`); a 200 engine reply that cannot fit one 1 MiB frame now returns `RpcFail.Errored{code: E_TOO_LARGE}`, which `messages.blood` maps to a protocol error frame instead of `encode_frame` failing and closing the port. | Targeted native test `blood test nmh -k "error mapping"` → `picked=1 executed=1 passed=1 failed=0 refused=0` (asserts `E_TOO_LARGE` mapping and `reply_fits_frame` boundaries). Full nmh suite was 25/25 in the VM lane earlier; socket-path oversized reply not separately tested. |
| H-08 | P2 | **FIXED (with ADR exception)** | The WebView2 desktop shell now exists: `.NET 10 WinForms + WebView2` host in `ui/shell/`, built as `build/BloodIDM-Shell.exe` (single-file self-contained, 50,111,195 B, sha256 `9255A3FF38A658DAF4450AE3609CC41BBE41612E162944DFE744CF143130C13B`). **This is an explicit exception to ADR 0001's Blood-only shell rule, recorded in `docs/adr/0003-webview2-shell-host-exception.md` (status Proposed — owner confirmation required).** Engine/NMH/API remain 100% Blood. Installer 0.2.0 ships the shell, shortcuts target it, and `ui/shell` source/bin/obj are excluded from the package. Owner must confirm ADR 0003 or revert the shell per ADR. | `logs/pl-shell-smoke.json` 33/33 real checks PASS; `logs/pl-shell.md`; screenshots `logs/pl-shell-shots/`; installed check: shell present with above sha, Start Menu + Desktop shortcuts target `C:\Program Files\Blood IDM\BloodIDM-Shell.exe`, no `ui\shell` installed. |
| H-09 | P2 | **FIXED** | `engine/api/http.blood`: after percent-decoding, `segment_is_windows_tricky` rejects segments ending in space/dot or containing `:` (Windows trailing-space/dot aliases and ADS `name:stream`). | Tests in `engine/api/api_tests.blood`: `..%20`, `..%2e`, `%2e%2e%20`, trailing space, trailing dot, `::$DATA`, `a:b`; `blood test engine -k ui_file_path` passed in VM lane and the full engine suite 105/105 native includes it. |

## Verification commands (real results, 2026-12-28)

| Command | Result |
|---|---|
| `blood check` | `ok: check`, exit 0 |
| `blood test engine` (with local CRT shim `LIB`/`INCLUDE` + `BLOOD_CC=clang.exe`, `BLOOD_TEST_COHORT=0`, `BLOOD_NO_VERDICT_CACHE=1`) | `ok listed=0 picked=105 executed=105 passed=105 failed=0 skipped=0 refused=0`, exit 0 |
| `blood test engine -k "serve loopback"` (H-03) | `picked=1 executed=1 passed=1 failed=0 refused=0`, exit 0 |
| `blood test nmh -k "error mapping"` (H-07) | `picked=1 executed=1 passed=1 failed=0 refused=0`, exit 0 |
| `blood test --engine vm engine` | `picked=105 executed=73 passed=73 failed=0 refused=32` (refused = native-only host effects) |
| `scripts\bench.mjs` | 1 GiB HTTP 16 conns 4.98 s / 205.8 MiB/s / 10.1 MiB peak; 1 conn 5.70 s / 179.8 MiB/s / 8.8 MiB peak; HTTPS public 1GB.zip 16 conns 164.24 s / 6.2 MiB/s / 16.7 MiB peak; 1 conn 210.51 s / 4.9 MiB/s / 10.9 MiB peak — `logs/bench.md` |

## Build artifacts used

- `build/BloodIDM.exe` — rebuilt from current source with CRT shim: 2,620,416 bytes, sha256 `A071B4EC6FEE53BC64A7881115348CCAF7F806349047A769996EA837AB546FF8`.
- `build/blood-nmh.exe` — rebuilt from current source with CRT shim: 612,864 bytes, sha256 `28CD2B2DF235E2E69F5192D8D2FA83076E63A7EF7762C02C315A3E3775EF86F5`.
- `build/BloodIDM-Shell.exe` — PL artifact, 50,111,195 bytes, sha256 `9255A3FF38A658DAF4450AE3609CC41BBE41612E162944DFE744CF143130C13B`.
- `dist/BloodIDM-Setup-0.2.0.exe` — ISCC 6 build, 48,543,069 bytes, sha256 `C9A6B03619B6B9670F1CCF10B577C1581447FC745FBCA609987AA36E6C54BD9D`.

## Notes / limits

- Native link only works with the pre-existing local CRT shim (`%TEMP%\blood-msvc-shim` + Windows SDK 10.0.26100.0 libs); default `scripts\native.cmd` without those env vars still fails to find `msvcrt.lib` / `vcruntime.lib` / `legacy_stdio_definitions.lib`. CI/native.cmd should wire the shim.
- H-05/H-06 remain accepted residuals; H-04 accepted based on no secrets in the files. H-08 owner confirmation of ADR 0003 is still required.
