# Blood IDM — Full Test Matrix (PH)

- Generated: 2026-12-28T20:17:37.211Z
- Host: win32 x64, node v26.15.0
- Command: `node scripts/full-matrix.mjs`
- Total time: 365.0 s
- Result: PASS (12/12 steps exit 0)

| # | Step | Exact command | Exit | Time | Result |
|---|---|---|---|---|---|
| 1 | blood check | `blood check` | 0 | 0.2 s | ok: check |
| 2 | native blood test (cold) | `cmd /c scripts\native.cmd test` | 0 | 76.3 s | ok listed=0 picked=150 executed=150 passed=150 failed=0 skipped=0 refused=0 |
| 3 | nmh tests | `cmd /c scripts\native.cmd test nmh` | 0 | 11.3 s | ok listed=0 picked=33 executed=33 passed=33 failed=0 skipped=0 refused=0 |
| 4 | ui tests | `node --test ui/tests` | 0 | 0.2 s | tests 73, pass 73, fail 0 |
| 5 | ext tests | `node --test ext/tests` | 0 | 0.3 s | tests 62, pass 62, fail 0 |
| 6 | ext lint | `node ext/scripts/lint.mjs` | 0 | 0.1 s | exit 0 |
| 7 | ext build | `node ext/scripts/build.mjs` | 0 | 0.1 s | built chrome, built firefox |
| 8 | spike tests | `cmd /c scripts\native.cmd test spike` | 0 | 3.9 s | ok listed=0 picked=12 executed=12 passed=12 failed=0 skipped=0 refused=0 |
| 9 | nmh fuzz (blood test --fuzz 50 nmh) | `cmd /c scripts\native.cmd test --fuzz 50 nmh` | 0 | 5.3 s | ok listed=0 picked=4 executed=4 passed=4 failed=0 skipped=29 refused=0 |
| 10 | api.json ACL regression (elevated engine -> de-elevated reader) | `pwsh -NoProfile -File tests/acl_regression.ps1 -Engine build\BloodIDM.exe` | 0 | 1.9 s | PASS (regression + negative control) |
| 11 | firefox runtime takeover (5 sites) | `node scripts/firefox-runtime.mjs` | 0 | 39.8 s | G3 PASS {"idProof":true,"helloReady":true,"rows":5,"pass":5,"shaMatches":5,"minPass":3,"takeoverOk":true,"postVerify":"5/5","postVerifyOk":true,"registryUnchanged":true,"engineClean":true,"overall":true,"final":true} |
| 12 | pd-gate (1 GiB HTTP + TLS e2e) | `cmd /c scripts\pd-gate.cmd` | 0 | 225.5 s | **Overall gate: PASS**; Total wall time: 223.8 s |

## 1. blood check

- Command: `blood check`
- Exit code: 0
- Time: 0.2 s
- Result: ok: check

```text
ok: check
warning: ignoring "<repo>\\.blood" for the workspace store; default stores live in the user cache
```

## 2. native blood test (cold)

- Command: `cmd /c scripts\native.cmd test`
- Exit code: 0
- Time: 76.3 s
- Result: ok listed=0 picked=150 executed=150 passed=150 failed=0 skipped=0 refused=0

```text
query-v2 test scope=workspace
bloodidm.nmh.fuzz: byte-mutated valid requests never trap the envelope parser (depth 0, Direct) vm
  pass cases=8
bloodidm.nmh.fuzz: envelope JSON depth limit is 8 for nested objects and arrays (depth 0, Direct) vm
  pass cases=8
bloodidm.nmh.fuzz: envelope parsers never trap on random malformed JSON (depth 0, Direct) vm
  pass cases=8
bloodidm.nmh.fuzz: framing next_frame on random bounded buffers and offsets (depth 0, Direct) vm
  pass cases=8
ok listed=0 picked=150 executed=150 passed=150 failed=0 skipped=0 refused=0
warning: ignoring "<repo>\\.blood" for the workspace store; default stores live in the user cache
```

## 3. nmh tests

- Command: `cmd /c scripts\native.cmd test nmh`
- Exit code: 0
- Time: 11.3 s
- Result: ok listed=0 picked=33 executed=33 passed=33 failed=0 skipped=0 refused=0

```text
query-v2 test scope=reaching
bloodidm.nmh.fuzz: byte-mutated valid requests never trap the envelope parser (depth 0, Direct) vm
  pass cases=8
bloodidm.nmh.fuzz: envelope JSON depth limit is 8 for nested objects and arrays (depth 0, Direct) vm
  pass cases=8
bloodidm.nmh.fuzz: envelope parsers never trap on random malformed JSON (depth 0, Direct) vm
  pass cases=8
bloodidm.nmh.fuzz: framing next_frame on random bounded buffers and offsets (depth 0, Direct) vm
  pass cases=8
ok listed=0 picked=33 executed=33 passed=33 failed=0 skipped=0 refused=0
warning: ignoring "<repo>\\.blood" for the workspace store; default stores live in the user cache
```

## 4. ui tests

- Command: `node --test ui/tests`
- Exit code: 0
- Time: 0.2 s
- Result: tests 73, pass 73, fail 0

```text
✔ app.js wires the shell bridge & prefers: bloodShell prefs, openPath, reduced motion (0.1417ms)
✔ constants match ui-spec §1.4 / §4 / §8 (1.3757ms)
✔ mergeJobList: changed / added / removed ids and metadata preservation (0.2926ms)
✔ interpolateBytes: display-only interpolation clamped to bytesTotal (0.6639ms)
✔ backoffDelay: 1→10 s and clamps (0.0775ms)
✔ polling: 10 Hz job.list, non-overlapping, dirty/removed deltas, speed samples at 1 Hz (0.914ms)
✔ hidden document drops polling to 1 Hz (0.1519ms)
✔ offline after 3 consecutive failed polls, backoff 1→2 s, reconnect on success (0.2375ms)
✔ manual retryNow polls immediately; HTTP 401 mapped result counts as a failed poll (0.2958ms)
✔ job.details is polled at 1 Hz only for the selected item; selectJob resets details (1.0773ms)
✔ ensureDetails caches per job; fetchDetails emits details (0.2855ms)
✔ refreshQueues / refreshCategories / refreshSettings / refreshQuota populate read model (0.2467ms)
ℹ tests 73
ℹ suites 0
ℹ pass 73
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 111.8796
```

## 5. ext tests

- Command: `node --test ext/tests`
- Exit code: 0
- Time: 0.3 s
- Result: tests 62, pass 62, fail 0

```text
✔ FR-41 AC2: engine unavailable before pause means no interference at all (0.8282ms)
✔ FR-41 AC2: engine dies mid-hand-off (or 3 s timeout) resumes the browser download (0.5971ms)
✔ FR-41 AC3: blob:, data:, file:, localhost and private-host downloads are ignored without pause (0.9592ms)
✔ a concurrent duplicate onCreated for the same download id is ignored while in flight (0.2449ms)
✔ pause failure aborts cleanly without calling the engine (0.2301ms)
✔ referer comes from the item and is omitted when absent (0.2174ms)
✔ FR-45 AC3: loopback, private, localhost, reserved and non-http URLs are never handed off (2.595ms)
✔ public http/https hosts and addresses are allowed (0.2465ms)
✔ hostnameBlocked covers hostnames and literal addresses directly (0.1597ms)
✔ stripFragment and hostOf implement the §6.1 URL rules (0.6847ms)
✔ background wires its listeners and keeps the native port lazy (FR-44) (10.4202ms)
✔ content script only answers its fixed message types and has no connectNative access (FR-45 AC1) (1.3964ms)
ℹ tests 62
ℹ suites 0
ℹ pass 62
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 221.7291
```

## 6. ext lint

- Command: `node ext/scripts/lint.mjs`
- Exit code: 0
- Time: 0.1 s
- Result: exit 0

```text
lint: clean
```

## 7. ext build

- Command: `node ext/scripts/build.mjs`
- Exit code: 0
- Time: 0.1 s
- Result: built chrome, built firefox

```text
built chrome
built firefox
```

## 8. spike tests

- Command: `cmd /c scripts\native.cmd test spike`
- Exit code: 0
- Time: 3.9 s
- Result: ok listed=0 picked=12 executed=12 passed=12 failed=0 skipped=0 refused=0

```text
ok listed=0 picked=12 executed=12 passed=12 failed=0 skipped=0 refused=0
warning: ignoring "<repo>\\.blood" for the workspace store; default stores live in the user cache
```

## 9. nmh fuzz (blood test --fuzz 50 nmh)

- Command: `cmd /c scripts\native.cmd test --fuzz 50 nmh`
- Exit code: 0
- Time: 5.3 s
- Result: ok listed=0 picked=4 executed=4 passed=4 failed=0 skipped=29 refused=0

```text
bloodidm.nmh.fuzz: byte-mutated valid requests never trap the envelope parser (depth 0, Direct) vm
  pass cases=50 corpus=18 edges=1967 milestones=0
bloodidm.nmh.fuzz: envelope JSON depth limit is 8 for nested objects and arrays (depth 0, Direct) vm
  pass cases=50 corpus=4 edges=718 milestones=0
bloodidm.nmh.fuzz: envelope parsers never trap on random malformed JSON (depth 0, Direct) vm
  pass cases=50 corpus=7 edges=703 milestones=0
bloodidm.nmh.fuzz: framing next_frame on random bounded buffers and offsets (depth 0, Direct) vm
  pass cases=50 corpus=3 edges=76 milestones=0
ok listed=0 picked=4 executed=4 passed=4 failed=0 skipped=29 refused=0
```

## 10. api.json ACL regression (elevated engine -> de-elevated reader)

- Command: `pwsh -NoProfile -File tests/acl_regression.ps1 -Engine build\BloodIDM.exe`
- Exit code: 0
- Time: 1.9 s
- Result: PASS (regression + negative control)

```text
  "readerGroupsPresent": true,
  "checks": {
    "engineElevated": true,
    "apiAclInteractiveRead": true,
    "credentialsOwnerOnly": true,
    "readerMediumIntegrity": true,
    "readerNotElevated": true,
    "readerApiRead": true,
    "helloOk": true,
    "engineReady": true
  },
  "pass": true
}
ACL_REGRESSION: PASS
```

## 11. firefox runtime takeover (5 sites)

- Command: `node scripts/firefox-runtime.mjs`
- Exit code: 0
- Time: 39.8 s
- Result: G3 PASS {"idProof":true,"helloReady":true,"rows":5,"pass":5,"shaMatches":5,"minPass":3,"takeoverOk":true,"postVerify":"5/5","postVerifyOk":true,"registryUnchanged":true,"engineClean":true,"overall":true,"final":true}

```text
REF 01-ovh-1mb 200 1048576 30e14955ebf13522
REF 02-ovh-10mb 200 10485760 e5b844cc57f57094
REF 03-github-jq-exe 200 985088 7451fbbf37feffb9
REF 04-thinkbroadband-10mb-zip 200 10485760 d076d819249a9827
REF 05-unpkg-jquery 200 87533 fc9a93dd241f6b04
ROW 01-ovh-1mb PASS complete 1048576 {"created":true,"paused":false,"interrupted":true,"cancelError":"USER_CANCELED","states":["interrupted"]} 30e14955ebf13522
ROW 02-ovh-10mb PASS complete 10485760 {"created":true,"paused":false,"interrupted":true,"cancelError":"USER_CANCELED","states":["interrupted"]} e5b844cc57f57094
ROW 03-github-jq-exe PASS complete 985088 {"created":true,"paused":false,"interrupted":true,"cancelError":"USER_CANCELED","states":["interrupted"]} 7451fbbf37feffb9
ROW 04-thinkbroadband-10mb-zip PASS complete 10485760 {"created":true,"paused":false,"interrupted":true,"cancelError":"USER_CANCELED","states":["interrupted"]} d076d819249a9827
ROW 05-unpkg-jquery PASS complete 87533 {"created":true,"paused":false,"interrupted":true,"cancelError":"USER_CANCELED","states":["interrupted"]} fc9a93dd241f6b04
G3 PASS {"idProof":true,"helloReady":true,"rows":5,"pass":5,"shaMatches":5,"minPass":3,"takeoverOk":true,"postVerify":"5/5","postVerifyOk":true,"registryUnchanged":true,"engineClean":true,"overall":true,"final":true}
```

## 12. pd-gate (1 GiB HTTP + TLS e2e)

- Command: `cmd /c scripts\pd-gate.cmd`
- Exit code: 0
- Time: 225.5 s
- Result: **Overall gate: PASS**; Total wall time: 223.8 s

```text
## Summary
- `tls_full`: PASS — {"name": "tls_full", "ok": true, "elapsed": 22.585828399998718, "max_segments": 24, "min_len": 1252352, "all_ge_mib": true}
- `tls_resume`: PASS — {"name": "tls_resume", "ok": true, "killed_downloaded": 269905920, "elapsed": 17.51234619999741, "boot_state": "paused"}
- `tls_pause`: PASS — {"name": "tls_pause", "ok": true, "pause_ms": 46.448000000964385, "pre_pause_done": 145293312, "paused_done": 147652608, "elapsed_after_resume": 19.629219200003718}
- `tls_speed`: PASS — {"name": "tls_speed", "ok": true, "elapsed": 40.17797239999345, "rate": 26724639.39469915, "cap": 33554432, "expected_min": 31.998046875, "max_speed_seen": 31916032, "max_segments": 24}
- `full`: PASS — {"name": "full", "ok": true, "elapsed": 22.870794299997215, "max_segments": 24, "min_len": 1236992, "all_ge_mib": true}
- `resume`: PASS — {"name": "resume", "ok": true, "killed_downloaded": 275095552, "elapsed": 17.19862640000065, "boot_state": "paused"}
- `pause_resume`: PASS — {"name": "pause_resume", "ok": true, "pause_ms": 32.16850000171689, "pre_pause_done": 145195008, "paused_done": 146046976, "elapsed_after_resume": 19.48325240000122}
- `speed`: PASS — {"name": "speed", "ok": true, "elapsed": 36.15144419999706, "rate": 29701215.200694177, "cap": 33554432, "expected_min": 31.998046875, "max_speed_seen": 34150738, "max_segments": 22}
**Overall gate: PASS**
- Total wall time: 223.8 s
warning: ignoring "<repo>\\.blood" for the workspace store; default stores live in the user cache
```

## Notes

- NMH fuzz tests live in `nmh/nmh_fuzz_tests.blood` (`std.Tape`, 8 seeds each by default; `--fuzz 50` runs the candidate search).
- pd-gate writes its full report to `logs/pd-gate.md`; the block above is its Summary section (1 GiB fixture over loopback HTTP + TLS 1.3 fixture, speed-cap scenarios).
- Native tests run through `scripts/native.cmd` (vendored CRT shim, `BLOOD_TEST_COHORT=0`, `BLOOD_NO_VERDICT_CACHE=1`).
- ACL regression runs elevated; Firefox runtime uses `.tools/firefox/core/firefox.exe` and `build/BloodIDM.exe` by default.
