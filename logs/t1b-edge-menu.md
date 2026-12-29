# T1b Edge physical context-menu test - FAIL (blocked)

Date: 2026-12-29 (local). Script: `scripts/tester-menu-edge.mjs`. Raw evidence: `logs/t6-edge-menu.json`.

## Result: FAIL (blocked, not verified)

- `node scripts/tester-menu-edge.mjs` exit 1; `result.pass=false`, `menuVisible=false`, `jobCreated=false`.
- Edge 159.0.4402.78 launched headed with isolated profile; extension 0.4.0 loaded via CDP `Extensions.loadUnpacked` (id `caggjiglglibaojhnehgfphmopcmapab`).
- Temp HKCU Edge NativeMessagingHosts key -> `tests/fixtures/tester-v04/nmh/com.bloodidm.nmh.chrome.json` -> `build/blood-nmh-v04-start.exe`; popup reported `Connected to engine`. Registry key restored to previous value afterwards (verified matches).
- Engine `build/BloodIDM.exe` (2,621,440 B, sha256 `b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9`) ran with isolated LOCALAPPDATA/USERPROFILE.
- Failure: physical right-click at (812,323) produced no Edge context menu. Desktop screenshot at that moment showed a Windows Security firewall dialog (`Windows Security`, pid 39660, prompt for `selected.exe`, Allow/Cancel) covering the click area. Dialog persisted after test; Esc did not dismiss it. Not created by this test; no Allow was clicked and firewall was not changed.
- Not verified: Edge menu visible/enabled, physical click creating engine job, `complete` state, file bytes/sha. Expected: jq URL, 985,088 bytes, sha256 `7451fbbf37feffb9bf262bd97c54f0da558c63f0748e64152dd87b0a07b6d6ab`.
- Unrelated pre-existing installed `C:\Program Files\Blood IDM\BloodIDM.exe` (pid 39080, started 09:32 local) was left untouched.
- Cleanup: no `run-edge` Edge processes; scheduled task `BloodIdmTesterMenuEdge` deleted; test engine killed; Edge NMH registry key matches prior value.
- No product code, installer, release, or existing evidence changed. Screenshots under `logs/tester-shots-edge/` were not committed.
