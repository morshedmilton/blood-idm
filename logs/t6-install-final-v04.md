# T6 — v0.4.0 installer verification (tester-v04)

Artifact: `dist/BloodIDM-Setup-0.4.0.exe` — 6,118,224 bytes, SHA-256 `31404c9ae1c0beb62ae022d425fafd66d3f85b67a036cffb8b8ddf3658c5b1ca` (< 11,980,000 B cap; smaller than IDM).
Command: `powershell -File scripts/tester-install-v04.ps1` (silent installer: `/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP- /DIR="<install-dir>" /LOG=...`).

## Result

- Installed files present with final build hashes: BloodIDM.exe 2,621,440 B `b864910d…`; blood-nmh.exe 753,664 B `43dcef0d…`; BloodIDM-Shell.exe 1,995,051 B `64168b19…`; WebView2Loader.dll 195,440 B `dd047a01…`; unins000.exe 4,548,354 B; ui/index.html 11,051 B; ext/chrome + ext/firefox manifests JSON; installed ext background == dist background `975cc584…`; assets/bloodidm.ico 182,692 B; scripts/ensure-dotnet10.ps1.
- Manifests: chrome `allowed_origins` = chrome-extension://caggjiglglibaojhnehgfphmopcmapab/; firefox `allowed_extensions` = {bd2f9483-8522-42f4-a849-9ae97a8a22d8}; path = `D:\Softwares\Blood IDM\blood-nmh.exe` (absolute).
- Registry: HKCU Chrome/Edge NMH → `<install-dir>\nmh\manifests\com.bloodidm.nmh.chrome.json`; HKCU Firefox NMH → firefox manifest; HKLM App Paths\BloodIDM.exe → `<install-dir>\BloodIDM-Shell.exe` with Path=`<install-dir>`; HKLM Classes\AppUserModelId\BloodIDM.App → DisplayName `Blood IDM`, IconUri exists.
- Shortcuts: Start Menu (`%ProgramData%\Microsoft\Windows\Start Menu\Programs\Blood IDM.lnk`) → Shell; Public Desktop → Shell; user Desktop shortcut absent (not created by installer).
- Launch via `start "" BloodIDM.exe` (App Paths): BloodIDM-Shell.exe pid 38588, window title `Blood IDM`, WorkingSet 75.4 MB, Private 16.6 MB; engine API ping 200 ok engine 1.0.0.
- T5 search test: `powershell -File scripts/windows-search-test.ps1 -LaunchTest` — 19/19 PASS, 0 failures; launch via shortcut pid 43944 window `Blood IDM` (closed after).
- Raw evidence: `logs/t6-install-final-v04.json`; installer log `tests/fixtures/tester-v04/install-final.log`.

## Caveats

- Installer exit code not captured through Start-Process (`ExitCode` blank); verification relies on installed file hashes, registry, shortcuts and successful launch.
- True fresh Windows user profile (new temp user + uninstall) was not executed by tester; installed in place over the owner's existing `<install-dir>` (upgrade path). Uninstall left untested to preserve final installed wiring before release.
