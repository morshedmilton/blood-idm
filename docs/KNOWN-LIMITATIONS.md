# Known limitations

## G1 — Windows native link environment (2026-12-28)

- **Visual Studio Build Tools are not required, but the Windows 10/11 SDK is.**
  `scripts/native.cmd` links with the vendored CRT shim in `tools/crt-shim/` plus
  the newest installed Windows Kits 10 x64 `um`/`ucrt` libraries and headers
  (`Lib\<ver>\um\x64`, `Lib\<ver>\ucrt\x64`, `Include\<ver>\{ucrt,um,shared}`).
  A machine without that SDK still fails to link; the wrapper prints
  `native.cmd: Windows SDK 10 x64 libs not found under ...` and lets the linker error out.
- **Use `scripts\native.cmd`, or `blood check` for the typecheck-only step.** Running bare `blood test`
  from a plain prompt does not set `LIB`/`INCLUDE`, so link still fails with
  `could not open 'legacy_stdio_definitions.lib' / 'msvcrt.lib' / 'vcruntime.lib'`.
  `scripts\native.cmd` also sets `BLOOD_CC` (default LLVM path), `BLOOD_TEST_COHORT=0`,
  and `BLOOD_NO_VERDICT_CACHE=1`; bare `blood test` does not.
- **The shim is a test/link compatibility stub, not a full MSVC CRT.** It provides
  startup, `printf`/`snprintf`, memory helpers, `__chkstk`, TLS directory, and import
  libraries for UCRT/vcruntime exports. No C++ exception runtime, SEH, or full stdio.
  It is sufficient for the native Blood test binaries built and run here.
- **CI Windows job is committed to the workflow file but not executed in this session.**
  `.github/workflows/ci.yml` now has `native-windows` on `windows-latest`: downloads the
  pinned Blood 0.0.25 release archive through upstream `tools/install/install.ps1`
  (verified by upstream SHA-256), adds Blood to `GITHUB_PATH`, then runs
  `scripts\native.cmd test`. Local repo policy gave git write/push/trigger to the root agent,
  so no workflow run exists yet. The job assumes standard `windows-latest` image content
  (LLVM clang + Windows SDK); that assumption is unverified until the workflow is pushed
  and triggered (`workflow_dispatch` added).
- **Existing Ubuntu `test` job is still the P0 placeholder** (installs nothing, then runs
  `blood check`). Left unchanged by G1; the Windows native job is the G1 CI item.


