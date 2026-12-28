# Edge native-messaging host registration — installer note

Status: **engineering gap for installer-team** (ext-team cannot edit `installer/` or `nmh/`). Edge sideload was verified PASS in `tests/browser_matrix_edge.mjs` when the Edge registry key temporarily pointed at the existing Chrome host manifest.

The Chromium host manifest `nmh/manifests/com.bloodidm.nmh.chrome.json` already allows the pinned extension ID `caggjiglglibaojhnehgfphmopcmapab`; Edge loads the same `ext/dist/chrome` package with the same `key`, so the same ID and manifest work unchanged.

## Changes needed (one per file)

1. `installer/bloodidm.iss` — in `[Registry]`, add one line:

   ```ini
   Root: HKCU; Subkey: "Software\Microsoft\Edge\NativeMessagingHosts\com.bloodidm.nmh"; ValueType: string; ValueData: "{app}\nmh\manifests\com.bloodidm.nmh.chrome.json"; Flags: uninsdeletekey
   ```

2. `nmh/manifests/registry.json` — add to `keys`:

   ```json
   {"browser": "edge", "scope": "per-user", "key": "HKCU\\Software\\Microsoft\\Edge\\NativeMessagingHosts\\com.bloodidm.nmh"},
   {"browser": "edge", "scope": "all-users", "key": "HKLM\\Software\\Microsoft\\Edge\\NativeMessagingHosts\\com.bloodidm.nmh"}
   ```

3. Host manifest `allowed_origins`: unchanged for the pinned sidloaded ID. If the Edge Add-ons store publishes the extension under a store-assigned ID different from `caggjiglglibaojhnehgfphmopcmapab`, add `chrome-extension://<store-id>/` to a dedicated Edge host manifest; verify the actual ID after approval.

## Manual fallback (owner, until installer is rebuilt)

```bat
reg add "HKCU\Software\Microsoft\Edge\NativeMessagingHosts\com.bloodidm.nmh" /ve /t REG_SZ /d "%ProgramFiles%\Blood IDM\nmh\manifests\com.bloodidm.nmh.chrome.json" /f
```

(Replace the path with the actual install directory if different; the value must be the full path to `com.bloodidm.nmh.chrome.json`.)

Evidence: `tests/browser_matrix_edge.mjs` + `tests/fixtures/edge-sideload/evidence.json`; summary in `logs/browser-matrix.md` (Edge sideload check).
