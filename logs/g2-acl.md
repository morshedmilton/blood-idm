# G2 — api.json ACL product fix (elevated engine → de-elevated native host)

Status: DONE — product fix + ACL regression PASS; PK-2 workaround removed; full 20-site matrix 20/20 PASS.

## Root cause
`engine/os/os.blood` `write_owner_only` wrote every atomic file with SDDL `D:P(A;;GA;;;OW)` (OWNER RIGHTS only). An elevated engine creates `api.json` owned by `BUILTIN\Administrators`, so a de-elevated Chrome native host (Medium integrity, token has Administrators deny-only) cannot read it. Hello arrives but `engine.status` is `unavailable`.

## Fix
- `engine/os/os.blood`: new `bloodidm.os.write_api_readable(path, bytes)` writes the file with SDDL `D:P(A;;GA;;;OW)(A;;GR;;;IU)` — owner full control + `NT AUTHORITY\INTERACTIVE` (S-1-5-4) read. `write_owner_only` unchanged (`D:P(A;;GA;;;OW)`), still used by `engine/statestore/store.blood` for `credentials.json` / saved secrets.
- `engine/api/http.blood`: `write_api_descriptor` now calls `bloodidm.os.write_api_readable` (only call site changed).
- `engine/os/os_tests.blood`: test exercises `write_api_readable` too (write + read back).
- No installer/protocol/TLS/native.cmd changes.

## Builds (local CRT shim env; G1 scripts/native.cmd not relied on)
Commands (shim env: `LIB=%TEMP%\blood-msvc-shim;Windows Kits 10 um\x64;ucrt\x64`, matching INCLUDE, `BLOOD_CC=clang.exe`, `BLOOD_TEST_COHORT=0`, `BLOOD_NO_VERDICT_CACHE=1`):
- `blood check` → `ok: check` (exit 0).
- `blood test engine/os` → `ok listed=0 picked=3 executed=3 passed=3 failed=0 skipped=0 refused=0` (exit 0).
- `blood build engine.app.main -o build\BloodIDM-acl.exe` → ok. sha256 `c8132f583c056959f511de2be6b8c99115e0345bd48b28624d6ab8e526fe3458`, 2,620,928 B.
  - Pre-fix `build\BloodIDM.exe`: sha256 `a071b4ec6fee53bc64a7881115348ccaf7f806349047a769996ea837ab546ff8`.
- `blood build bloodidm.nmh.main -o build\blood-nmh-acl.exe` → ok; bytes contain real Chrome ID `caggjiglglibaojhnehgfphmopcmapab` and Firefox ID `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}`. sha256 `5bedc888ab85ef0bf9c8866e5b21325f975ec1d98547bef289191ba09b00150a`; copied to `nmh/manifests/blood-nmh.exe` (same hash).

## Regression test
Files: `tests/acl_regression.ps1` (elevated engine with isolated LOCALAPPDATA/USERPROFILE under `%TEMP%\bloodidm-acl-regression`, token probe via P/Invoke, icacls/Get-Acl check, reader launched by a `schtasks /RL LIMITED /IT` task so the token is Medium integrity, real HKCU Chrome native-messaging manifest → repo manifest → repo host), `tests/acl_reader.mjs` (de-elevated reader: fs read api.json, spawn host with manifest origin, native-messaging framed `hello`).

Run: `pwsh -NoProfile -File tests/acl_regression.ps1` (fixed engine) → `ACL_REGRESSION: PASS`, exit 0.
Captured fields:
- shell token: `integrity=High; elevated=true`; engine token (pid 54200 in last run): `integrity=High; elevated=true` → engine runs elevated under Administrators.
- `icacls api.json`:
  ```
  ...\api.json OWNER RIGHTS:(F)
               NT AUTHORITY\INTERACTIVE:(R)
  Successfully processed 1 files; Failed processing 0 files
  ```
  Get-Acl ACEs: OWNER RIGHTS FullControl (not inherited); NT AUTHORITY\INTERACTIVE Read, Synchronize (Allow, not inherited).
- Reader task token (`whoami /groups` from the task wrapper): `Mandatory Label\Medium Mandatory Level`, `BUILTIN\Administrators ... Group used for deny only`, `NT AUTHORITY\INTERACTIVE ... Enabled group`. Reader env LOCALAPPDATA = isolated `...\bloodidm-acl-regression\LocalAppData`.
- Reader result: `apiRead=true`, apiBytes=113, descriptor `{version:1, port:51787, pid:54200}` (pid matches engine). Host `nmh/manifests/blood-nmh.exe` sha256 `5bedc8...`.
- Hello response: `{"v":1,"id":"g2-hello","type":"response","ok":true,"result":{"protocol":1,"host":{"name":"blood-nmh","version":"1.0.0"},"engine":{"status":"ready","version":"1.0.0"}}}`.
- All checks true: engineElevated, apiAclInteractiveRead, credentialsOwnerOnly (credentials.json not present in fresh profile — owner-only path unchanged), readerMediumIntegrity, readerNotElevated, readerApiRead, helloOk, engineReady.

Negative control: `pwsh -NoProfile -File tests/acl_regression.ps1 -Engine build\BloodIDM.exe` (pre-fix engine, same elevated/isolated setup) → `ACL_REGRESSION: FAIL`, exit 1.
- icacls api.json: only `OWNER RIGHTS:(F)`; apiAclInteractiveRead=false.
- Reader: engine token High/elevated; reader Medium, Administrators deny-only. `apiRead=false`, error `api.json read failed: EPERM: operation not permitted, open '...\LocalAppData\BloodIDM\api.json'`; helloOk=false, engineReady=false.

## Remaining
- Remove PK-2 harness workaround in `tests/browser_matrix.mjs` (C# stdio proxy, icacls grant, HKCU override), use repo manifest/host + de-elevated Chrome, run representative matrix rows with `build/BloodIDM-acl.exe`; evidence appended below.
- Residual: INTERACTIVE grant is per-user interactive logon; service/non-interactive sessions are not granted read (not needed for desktop browser host). api.json token is loopback-auth only; no credentials exposed.



## PK-2 harness workaround removal (`tests/browser_matrix.mjs`)

Removed:
- C# `pk-nmh-proxy` compile/spawn and env relay (no proxy binary, no manifest redirect).
- `icacls /grant` on api.json (now read-only `icacls` audit; fails the run unless the descriptor shows `NT AUTHORITY\INTERACTIVE:(R)`).
- HKCU `NativeMessagingHosts` override (now asserts HKCU already equals repo `nmh/manifests/com.bloodidm.nmh.chrome.json`, whose `path` resolves to repo `nmh/manifests/blood-nmh.exe`; registry is read-only to the harness and checked unchanged at the end).
- Engine binary override env `BLOODIDM_ENGINE` (default still `build/BloodIDM.exe`; run with `build/BloodIDM-acl.exe` until root rebuilds).

Chrome launch: temporary Scheduled Task `BloodIdmPkMatrixChrome` created `/SC ONCE /ST 23:59 /RL LIMITED /IT` running a temp `.cmd` launcher. Task token verified Medium integrity, Administrators deny-only. Launcher sets only `LOCALAPPDATA` to <run>\LocalAppData; Chrome runs headless with `--user-data-dir=<run>\chrome-profile`, `--remote-debugging-port=0`, `--enable-unsafe-extension-debugging`. Native host spawned by Chrome inherits the isolated LOCALAPPDATA, reads isolated api.json directly, relays to the elevated engine.

Chrome 159 launcher findings (real runs, scheduled task):
- Overriding `USERPROFILE` → Chrome exits with `DevTools remote debugging requires a non-default data directory. Specify this using --user-data-dir.` although the dir is created. Bisect: LOCALAPPDATA-only override works; USERPROFILE override fails; both fail. Hence only LOCALAPPDATA is overridden.
- `TEMP/TMP` left inherited (also avoid repo path there).
- `setlocal DisableDelayedExpansion` used in the launcher so `!` in the repo path is safe.
- Matrix calls `cleanupChrome()` before `rmSync(RUN)` and retries removal (leftover Chrome locks cause EPERM).

Probe added before matrix rows: extension service worker calls `chrome.runtime.connectNative('com.bloodidm.nmh')`, sends `hello`; harness requires `ok:true` and `result.engine.status === 'ready'`.

Subset run (after launcher fix):
```
$env:BLOODIDM_ENGINE=(Resolve-Path 'build\BloodIDM-acl.exe').Path
node tests/browser_matrix.mjs --only=01-direct-1mb
```
→ `ROW 01-direct-1mb PASS complete 1048576`, `MATRIX_EXIT=0` (real repo manifest + real host + real engine ACL, Medium-token Chrome/NMH, no proxy/icacls grant/registry override). Full matrix launched separately; results appended below.


## Full matrix after workaround removal (post-ACL)

Command (background):
```
$env:BLOODIDM_ENGINE=(Resolve-Path 'build\BloodIDM-acl.exe').Path
node tests/browser_matrix.mjs
```
Result: `FULL_MATRIX_EXIT=0`, started 2026-12-27T22:43:50Z, finished 2026-12-27T22:49:56Z.
Evidence source: `tests/fixtures/pk-matrix/evidence.json` (post-ACL run) and copied report:
- `logs/browser-matrix.md` — full post-ACL 20-site report (written by matrix).
- `logs/browser-matrix-after-acl.md` — byte copy of the same post-ACL report.
- Pre-fix originals of `logs/browser-matrix.md` and `tests/fixtures/pk-matrix/evidence.json` were backed up to `%TEMP%\g2-pk2-backup\` before the runs (the matrix overwrites its own output files).

Summary from evidence.json:
- rows=20, pass=20 (all complete; SHA-256 equals independent reference fetch for every row); media rows 15–19 PASS (badges: 1/1/3/1/17); duplicate row 11 E_DUPLICATE PASS.
- Extension runtime id = `caggjiglglibaojhnehgfphmopcmapab`; Chrome = Chrome/159.0.8154.113.
- native hello: `ok=true`, engine.status=`ready`, engine.version=`1.0.0` — real Chrome extension → real repo HKCU manifest `nmh/manifests/com.bloodidm.nmh.chrome.json` → real repo host `nmh/manifests/blood-nmh.exe` (sha256 5bedc888…) → elevated engine.
- Engine: `build/BloodIDM-acl.exe` sha256 c8132f58…, 2,620,928 B, running elevated (High IL).
- api.json ACL audit (no harness grant): `OWNER RIGHTS:(F)` + `NT AUTHORITY\INTERACTIVE:(R)`.
- Registry: not modified by harness; unchanged before/after = `E:\! Don't Sleep\Blood IDM\nmh\manifests\com.bloodidm.nmh.chrome.json`.
- engineAliveAtEnd=true, swStillResponsive=true, appErrorEvents=0, cleanupChromeExit=0.
- After run: 0 leftover pk-matrix chrome/blood-nmh/engine processes; temp scheduled task deleted; repo run dir cleaned.

Files changed in G2:
- engine/os/os.blood (new write_api_readable + SDDL)
- engine/api/http.blood (api.json writer calls write_api_readable)
- engine/os/os_tests.blood (write/read api.json via write_api_readable)
- tests/acl_regression.ps1, tests/acl_reader.mjs (new regression)
- tests/browser_matrix.mjs (workaround removed; de-elevated Chrome launcher; native hello probe)
- nmh/manifests/blood-nmh.exe (rebuilt with real Chrome/Firefox IDs; sha256 5bedc888…)
- build/BloodIDM-acl.exe (rebuilt engine, not a tracked deliverable path; root final rebuild)
- logs/g2-acl.md, logs/browser-matrix.md, logs/browser-matrix-after-acl.md, tests/fixtures/pk-matrix/evidence.json
- No commit/push/tag performed.

Residual risks / notes:
- INTERACTIVE read grant applies to interactive logons; service/non-interactive sessions are not granted read (not needed for the desktop browser host). Api token is loopback-auth only.
- Chrome launcher works only with LOCALAPPDATA override (USERPROFILE/TEMP inherited) due to Chrome 159 behavior; documented in matrix comments/log.
- Engine binary must be rebuilt by root from current source; build/BloodIDM-acl.exe is the verified G2 artifact for now.
