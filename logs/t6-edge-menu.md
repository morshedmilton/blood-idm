# T1b Edge physical context-menu test - FAIL (blocked)

- Command: `node scripts/tester-menu-edge.mjs`
- Time: 2026-12-29T04:04:59Z to 04:05:22Z
- Browser: Microsoft Edge 159.0.4402.78, ext 0.4.0 unpacked via CDP `Extensions.loadUnpacked` (id `caggjiglglibaojhnehgfphmopcmapab`).
- Engine: `build/BloodIDM.exe` (2,621,440 B, sha256 `b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9`) with isolated env.
- Result: popup status `Connected to engine` (NMH works with temp HKCU Edge key -> `build/blood-nmh-v04-start.exe`; key restored, verified).
- Failure: `menuVisible: false`. Desktop screenshot showed a Windows Security firewall dialog (`Windows Security`, pid 39660, prompt for `selected.exe`, Allow/Cancel) covering the click point instead of the Edge menu. Edge window was foreground; physical right-click at (812,323) did not yield a visible menu (dialog intercepted/hid it). Dialog persisted after test; Esc did not dismiss it. Not created by this test (Edge had exited); pre-existing installed BloodIDM.exe pid 39080 (09:32 local) left untouched.
- Not verified: Edge menu visible/enabled, click -> engine job, job complete, bytes/sha. Expected: jq URL, 985,088 bytes, sha256 `7451fbbf37feffb9bf262bd97c54f0da558c63f0748e64152dd87b0a07b6d6ab`.
- Cleanup: no run-edge edge processes; scheduled task removed; registry matches previous; test engine killed. No product code changed.
- Evidence: `logs/t6-edge-menu.json`; screenshots in `logs/tester-shots-edge/` not committed (desktop).
