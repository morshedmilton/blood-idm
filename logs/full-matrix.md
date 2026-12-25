# Blood IDM — Full Test Matrix (PH)

- Generated: 2026-12-25T22:17:11.048Z
- Host: win32 x64, node v26.15.0
- Command: `node scripts/full-matrix.mjs`
- Total time: 185.5 s
- Result: PASS (8/8 steps exit 0)

| # | Step | Exact command | Exit | Time | Result |
|---|---|---|---|---|---|
| 1 | blood check | `blood check` | 0 | 0.0 s | ok: check |
| 2 | native blood test | `cmd /c scripts\native.cmd test` | 0 | 47.5 s | ok listed=0 picked=150 executed=150 passed=150 failed=0 skipped=0 refused=0 |
| 3 | ui tests | `node --test ui/tests` | 0 | 0.2 s | tests 73, pass 73, fail 0 |
| 4 | ext tests | `node --test ext/tests` | 0 | 0.3 s | tests 62, pass 62, fail 0 |
| 5 | ext build | `node ext/scripts/build.mjs` | 0 | 0.1 s | built chrome, built firefox |
| 6 | spike tests | `cmd /c scripts\native.cmd test spike` | 0 | 4.3 s | ok listed=0 picked=12 executed=12 passed=12 failed=0 skipped=0 refused=0 |
| 7 | nmh fuzz (blood test --fuzz 50 nmh) | `cmd /c scripts\native.cmd test --fuzz 50 nmh` | 0 | 11.5 s | ok listed=0 picked=4 executed=4 passed=4 failed=0 skipped=29 refused=0 |
| 8 | pd-gate (1 GiB e2e) | `cmd /c scripts\pd-gate.cmd` | 0 | 121.4 s | Overall HTTP gate: PASS** (HTTPS gate: documented gap; see above); Total wall time: 118.6 s |

## 1. blood check

- Command: `blood check`
- Exit code: 0
- Time: 0.0 s
- Result: ok: check

```text
ok: check
```

## 2. native blood test

- Command: `cmd /c scripts\native.cmd test`
- Exit code: 0
- Time: 47.5 s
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
```

## 3. ui tests

- Command: `node --test ui/tests`
- Exit code: 0
- Time: 0.2 s
- Result: tests 73, pass 73, fail 0

```text
✔ app.js wires the shell bridge & prefers: bloodShell prefs, openPath, reduced motion (0.1874ms)
✔ constants match ui-spec §1.4 / §4 / §8 (0.9651ms)
✔ mergeJobList: changed / added / removed ids and metadata preservation (0.232ms)
✔ interpolateBytes: display-only interpolation clamped to bytesTotal (0.8408ms)
✔ backoffDelay: 1→10 s and clamps (0.0947ms)
✔ polling: 10 Hz job.list, non-overlapping, dirty/removed deltas, speed samples at 1 Hz (1.1066ms)
✔ hidden document drops polling to 1 Hz (0.1992ms)
✔ offline after 3 consecutive failed polls, backoff 1→2 s, reconnect on success (0.2893ms)
✔ manual retryNow polls immediately; HTTP 401 mapped result counts as a failed poll (0.1822ms)
✔ job.details is polled at 1 Hz only for the selected item; selectJob resets details (1.0773ms)
✔ ensureDetails caches per job; fetchDetails emits details (0.5439ms)
✔ refreshQueues / refreshCategories / refreshSettings / refreshQuota populate read model (0.5131ms)
ℹ tests 73
ℹ suites 0
ℹ pass 73
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 154.8263
```

## 4. ext tests

- Command: `node --test ext/tests`
- Exit code: 0
- Time: 0.3 s
- Result: tests 62, pass 62, fail 0

```text
✔ FR-41 AC2: engine unavailable before pause means no interference at all (1.0371ms)
✔ FR-41 AC2: engine dies mid-hand-off (or 3 s timeout) resumes the browser download (0.481ms)
✔ FR-41 AC3: blob:, data:, file:, localhost and private-host downloads are ignored without pause (0.7516ms)
✔ a concurrent duplicate onCreated for the same download id is ignored while in flight (0.1977ms)
✔ pause failure aborts cleanly without calling the engine (0.1876ms)
✔ referer comes from the item and is omitted when absent (0.193ms)
✔ FR-45 AC3: loopback, private, localhost, reserved and non-http URLs are never handed off (1.6726ms)
✔ public http/https hosts and addresses are allowed (0.2016ms)
✔ hostnameBlocked covers hostnames and literal addresses directly (0.0911ms)
✔ stripFragment and hostOf implement the §6.1 URL rules (2.7804ms)
✔ background wires its listeners and keeps the native port lazy (FR-44) (13.0865ms)
✔ content script only answers its fixed message types and has no connectNative access (FR-45 AC1) (1.7803ms)
ℹ tests 62
ℹ suites 0
ℹ pass 62
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 267.3379
```

## 5. ext build

- Command: `node ext/scripts/build.mjs`
- Exit code: 0
- Time: 0.1 s
- Result: built chrome, built firefox

```text
built chrome
built firefox
```

## 6. spike tests

- Command: `cmd /c scripts\native.cmd test spike`
- Exit code: 0
- Time: 4.3 s
- Result: ok listed=0 picked=12 executed=12 passed=12 failed=0 skipped=0 refused=0

```text
ok listed=0 picked=12 executed=12 passed=12 failed=0 skipped=0 refused=0
```

## 7. nmh fuzz (blood test --fuzz 50 nmh)

- Command: `cmd /c scripts\native.cmd test --fuzz 50 nmh`
- Exit code: 0
- Time: 11.5 s
- Result: ok listed=0 picked=4 executed=4 passed=4 failed=0 skipped=29 refused=0

```text
bloodidm.nmh.fuzz: byte-mutated valid requests never trap the envelope parser (depth 0, Direct) vm
  pass cases=50 corpus=18 edges=1945 milestones=0
bloodidm.nmh.fuzz: envelope JSON depth limit is 8 for nested objects and arrays (depth 0, Direct) vm
  pass cases=50 corpus=4 edges=718 milestones=0
bloodidm.nmh.fuzz: envelope parsers never trap on random malformed JSON (depth 0, Direct) vm
  pass cases=50 corpus=7 edges=697 milestones=0
bloodidm.nmh.fuzz: framing next_frame on random bounded buffers and offsets (depth 0, Direct) vm
  pass cases=50 corpus=3 edges=76 milestones=0
ok listed=0 picked=4 executed=4 passed=4 failed=0 skipped=29 refused=0
```

## 8. pd-gate (1 GiB e2e)

- Command: `cmd /c scripts\pd-gate.cmd`
- Exit code: 0
- Time: 121.4 s
- Result: Overall HTTP gate: PASS** (HTTPS gate: documented gap; see above); Total wall time: 118.6 s

```text
## Summary
- `https`: GAP — {"name": "https", "ok": false, "expected_gap": true, "detail": "state=connecting bytesDone=0 fixture_requests=0"}
- `full`: PASS — {"name": "full", "ok": true, "elapsed": 22.401458299995284, "max_segments": 24, "min_len": 1327104, "all_ge_mib": true}
- `resume`: PASS — {"name": "resume", "ok": true, "killed_downloaded": 276217856, "elapsed": 17.242931699998735, "boot_state": "paused"}
- `pause_resume`: PASS — {"name": "pause_resume", "ok": true, "pause_ms": 21.63700000528479, "pre_pause_done": 144211968, "paused_done": 144998400, "elapsed_after_resume": 19.525346599999466}
- `speed`: PASS — {"name": "speed", "ok": true, "elapsed": 36.76193760000024, "rate": 29207976.89401423, "cap": 33554432, "expected_min": 31.998046875, "max_speed_seen": 33955866, "max_segments": 22}
**Overall HTTP gate: PASS** (HTTPS gate: documented gap; see above)
- Total wall time: 118.6 s
```

## Notes

- NMH fuzz tests live in `nmh/nmh_fuzz_tests.blood` (`std.Tape`, 8 seeds each by default; `--fuzz 50` runs the candidate search).
- pd-gate writes its full report to `logs/pd-gate.md`; the block above is its Summary section (1 GiB fixture over loopback HTTP).
- Native tests run through `scripts/native.cmd` (MSVC environment, `BLOOD_TEST_COHORT=0`).
