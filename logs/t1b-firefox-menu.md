# T1b Firefox physical context-menu test — FAIL (time-boxed)

- Date: 2026-12-29 (Asia/Dhaka). Script: `scripts/tester-menu-firefox.mjs`. Raw evidence: `logs/t6-firefox-menu.json`; screenshots `logs/tester-shots-firefox/`.
- Browser: Firefox 162.0.2 (headed, isolated profile, temp add-on via WebDriver BiDi). Extension 0.4.0 loaded; install returned `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}`.
- Popup raw status: **`Connected — engine 1.0.0`**. (The JSON field `popupConnected=false` is a test-script regex bug: it required the literal phrase `Connected to engine`; the raw `popup.status` shows the extension and engine were connected.)
- Physical right-click on fixture link `#exe-link` did open the real Firefox link context menu (screenshot `logs/tester-shots-firefox/menu-firefox-after-popup-ready.png`, crop `...-crop.png`). OCR lines include `Open Link in New Tab`, `Copy Link`, `Bookmark Link...`, `Inspect (Q)`, etc., ending at `Inspect (Q)`. **`Download with Blood IDM` was not present** in the rendered menu (full OCR and crop OCR), so no menu item could be clicked.
- Additional automation note: `firefoxWindow('focus')` returned `no firefox window` because the helper opens the popup in its own window, which became FireFox's `MainWindowTitle`; the physical click still landed on the visible fixture page and opened the link menu. Only one attempt was run due to the 12-minute time-box; no product code/manifest was changed.
- Result: `pass=false`, `menuVisible=false`, `jobCreated=false`, `fileBytes=null`, `fileSha256=null` (expected 985,088 B, SHA-256 `7451fbbf37feffb9bf262bd97c54f0da558c63f0748e64152dd87b0a07b6d6ab`). Download-click round-trip NOT verified in Firefox.
- Cleanup verified: Firefox/engine/NMH temp processes gone; scheduled task deleted; pre-existing installed `BloodIDM.exe` pid 39080 left untouched; HKCU `HKCU\Software\Mozilla\NativeMessagingHosts\com.bloodidm.nmh` restored to `C:\Program Files\Blood IDM\nmh\manifests\com.bloodidm.nmh.firefox.json` (`matchesPrevious=true`).

## Remaining limitation
- Firefox physical menu showed no Blood IDM item in this run. Needs investigation (e.g. menu registration timing/background startup/contextMenus support in temporary MV3 add-on on Firefox 162) and a second run after the time-box.
