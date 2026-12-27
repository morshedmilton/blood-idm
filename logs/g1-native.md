# G1 — native test without temp hacks (evidence)

Date: 2026-12-28 (Asia/Dhaka)
Task: tree-a5cf20a8e4b26c50 / g1
Machine: Windows x64, Blood 0.0.25 (`blood 0.0.25 (#02fef4fd, store vintage #e480e909)`), clang at `C:\Program Files\LLVM\bin\clang.exe`.

## Changes

- `tools/crt-shim/` — vendored the project-built CRT link shim from `%TEMP%\blood-msvc-shim`:
  `crt_shim.c/.obj`, `empty.c/.obj`, `chkstk_x64.s/.obj`, `msvcrt.lib`,
  `legacy_stdio_definitions.lib`, `oldnames.lib`, `vcruntime.def/.exp/.lib`, plus
  `README.md` with roles and SHA-256 hashes. Sizes and hashes match the source TEMP files.
- `scripts/native.cmd` — no `vcvars64.bat` call, no caller env needed:
  clears `LIB`/`INCLUDE`/`BLOOD_CC`, prepends `tools\crt-shim` to both, detects the newest
  `%ProgramFiles(x86)%\Windows Kits\10\Lib\<ver>` having `um\x64\kernel32.lib` and
  `ucrt\x64\libucrt.lib`, appends matching x64 libs and `ucrt/um/shared` includes, sets
  `BLOOD_CC` when `%ProgramFiles%\LLVM\bin\clang.exe` exists, sets
  `BLOOD_TEST_COHORT=0` and `BLOOD_NO_VERDICT_CACHE=1`, adds the default Blood install dir to
  PATH if `blood` is not already found, runs `blood %*` from the repo root, returns its exit code.
- `.github/workflows/ci.yml` — added `native-windows` job on `windows-latest` (pinned
  Blood 0.0.25 installer from upstream release tag, then `scripts\native.cmd test`) and
  `workflow_dispatch`. Pushed by root; CI run 52180448242 green (native-windows 150/150; Ubuntu blood check ok).
- `docs/KNOWN-LIMITATIONS.md` — SDK requirement, bare `blood test` caveat, CI setup.

## Repro before fix

Command (clean env):
```
cmd /d /c "set LIB=& set INCLUDE=& set BLOOD_CC=& cd /d E:\! Don't Sleep\Blood IDM && scripts\native.cmd test nmh"
```
Result: exit 1; `lld-link: error: could not open 'legacy_stdio_definitions.lib' / 'msvcrt.lib' / 'vcruntime.lib'`;
`listed=0 picked=33 executed=4 passed=4 failed=0 skipped=0 refused=29`.

## Verification after fix (default wrapper, clean env)

Exact clean-env prefix used: `cmd /d /c "set LIB=& set INCLUDE=& set BLOOD_CC=& set BLOOD_TEST_COHORT=& set BLOOD_NO_VERDICT_CACHE=& cd /d E:\! Don't Sleep\Blood IDM && <command>"`.

| Command | Exit | Result | Time |
| --- | ---: | --- | ---: |
| `scripts\native.cmd test nmh` | 0 | `ok listed=0 picked=33 executed=33 passed=33 failed=0 skipped=0 refused=0` | 9 s |
| `scripts\native.cmd test` | 0 | `ok listed=0 picked=150 executed=150 passed=150 failed=0 skipped=0 refused=0` | 73 s |

Cold suite was the first full run through the new wrapper (verdict cache disabled via wrapper).

## Concurrent-edit interference (not G1)

At ~03:24–03:35 another agent edited `engine/engine/transfer.blood` and
`engine/engine/transfer_it_tests.blood` (G4 pace trace instrumentation) in the shared tree.
While those edits were in flight, retries produced compile/typecheck refusals caused by them:

- `test engine` exit 2: `listed=0 picked=105 executed=97 passed=97 failed=0 skipped=0 refused=8`
- first error: `[check] rejected service_wiring: this call needs std.sys.Env ...` at
  `engine/engine/transfer.blood:984:23` (new `BLOODIDM_PACE_TRACE` debug branch in `stream_conn`).
- later error: `this call needs std.sys.Stdio ...` at `engine/engine/transfer_it_tests.blood:866:13`.
- `test spike`, `test --fuzz 50 nmh`, `blood check` also failed at load with the same
  `unbound_name`/`service_wiring` errors from the edited engine files.

G1 does not own or modify engine source. Status: engine/spike/fuzz/check rerun pending the
concurrent G4 edit settling; see appended section below once re-run.

## Caveats / limitations

- Bare `blood test` without `native.cmd` still fails to link (wrapper sets LIB/INCLUDE).
- Windows SDK 10 is still required on the machine; not vendored.
- CI job executed by root push: run 52180448242 green (native-windows cold 150/150; Ubuntu blood check ok).

## Final rerun after G4 fix settled (2026-12-28 ~03:46, clean env)

The concurrent G4 service-wiring errors above disappeared once G4's edits settled. Re-ran all
commands through `scripts\native.cmd` with `LIB`, `INCLUDE`, `BLOOD_CC`, `BLOOD_TEST_COHORT`,
`BLOOD_NO_VERDICT_CACHE` cleared in the child `cmd`:

| Command | Exit | Result | Time |
| --- | ---: | --- | ---: |
| `blood check` | 0 | `ok: check` | n/a |
| `scripts\native.cmd test engine` | 0 | `ok listed=0 picked=105 executed=105 passed=105 failed=0 skipped=0 refused=0` | 73.3 s |
| `scripts\native.cmd test spike` | 0 | `ok listed=0 picked=12 executed=12 passed=12 failed=0 skipped=0 refused=0` | 5.1 s |
| `scripts\native.cmd test --fuzz 50 nmh` | 0 | `ok listed=0 picked=4 executed=4 passed=4 failed=0 skipped=29 refused=0` | 7.0 s |
| `scripts\native.cmd test` (full cold) | 0 | `ok listed=0 picked=150 executed=150 passed=150 failed=0 skipped=0 refused=0`; 0 `refused` lines | 73.1 s |

Notes:
- `--fuzz 50 nmh` picks only the seeded fuzz tests (4 seed names), so 4 pass and 29 non-seeded
  tests are listed as skipped by Blood; exit 0.
- `tools/crt-shim` binaries confirmed unignored/trackable via `git check-ignore -v`
  (`.gitignore` lines 22-24 negations for `*.lib`, `*.obj`, `*.exp`).
- Not committed/pushed by G1 (root agent owns git plus CI trigger).

## GitHub Actions CI green (2026-12-27)

- Run `52180448242` at `602c4f8`: **success**.
- `native-windows` job: Blood 0.0.25 installed from verified release zip, `blood pkg fetch` ok, cold native tests via vendored CRT shim: `ok listed=0 picked=150 executed=150 passed=150 failed=0 skipped=0 refused=0`.
- `test` job (Ubuntu): upstream `install.sh` 0.0.25, `blood pkg fetch`, `blood check` -> ok. (VM engine refuses host-effect tests on Linux; full cold suite runs in native-windows.)
- Fixes required on the way: `.gitattributes` pins `nmh/manifests/*.json` to LF (Windows checkout CRLF failed the generator byte comparison); CI runs `blood pkg fetch` before tests; Linux installer replaced the placeholder step.
- Evidence: https://github.com/morshedmilton/blood-idm/actions/runs/52180448242
