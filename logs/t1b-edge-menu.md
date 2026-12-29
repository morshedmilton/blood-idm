# T1b Edge physical context-menu test — PASS (InPrivate)

- Date: 2026-12-29 (Asia/Dhaka). Script: `scripts/tester-menu-edge.mjs`. Raw evidence: `logs/t6-edge-menu.json`; screenshots `logs/tester-shots-edge/`.
- Browser: Microsoft Edge 159.0.4402.78 (headed, isolated profile, InPrivate with `--disable-sync`). Extension 0.4.0 loaded via CDP `Extensions.loadUnpacked` (id `caggjiglglibaojhnehgfphmopcmapab`).
- Deterministic fixture: local page with `#exe-link` -> GitHub latest jq redirect; expected download 985,088 B, SHA-256 `7451fbbf37feffb9bf262bd97c54f0da558c63f0748e64152dd87b0a07b6d6ab`.
- Extension popup reached `Connected to engine`; temporary HKCU Edge NativeMessagingHosts key pointed to the repo test NMH manifest; after the run it was restored to the previous installed manifest path (`matchesPrevious: true`).
- Physical right-click on the link produced the Edge context menu; OCR found **`Download with Blood IDM`**; sampled pixels are dark/readable (min 23, dark 3105 of 4194 samples).
- Physical left click on that menu item created an engine job which reached `complete` with **985,088 B** downloaded; file SHA-256 matches expected exactly.
- Result JSON: `pass=true`, `menuVisible=true`, `popupConnected=true`, `jobCreated=true`, `jobState=complete`, `jobBytesDone=985088`, `fileSha256=7451fbbf...`.
- Notes: earlier attempts failed without InPrivate because Edge first-run/sync sign-in UI covered the page (and one earlier run hit a pre-existing Windows Security firewall dialog). `--inprivate` + `--disable-sync` removed the overlay; no product code or firewall settings were changed.
- Cleanup: no run-edge Edge/NMH processes left; scheduled task removed; pre-existing installed `BloodIDM.exe` pid 39080 was left untouched.