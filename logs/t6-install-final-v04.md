# T6 — v0.4.0 installer verification (tester-v04) — FINAL artifact 04447990

Final artifact: `dist/BloodIDM-Setup-0.4.0.exe` — **6,118,213 bytes**, SHA-256 `044479909aa4fddaec8682abfdfc6ed18ebb3efb0b824dbb83d80c947192d6ce` (hash verified live at test time; < 11,980,000 B cap).

## How it was installed/verified
- The artifact is the self-extracting wrapper (`installer/setup-wrapper.exe` + appended inner Inno exe). The wrapper hash matched 04447990… .
- In this tester's non-interactive session the wrapper's `ShellExecuteExW(runas)` elevation step did not complete an install (91 s wait, no files changed; no UAC window can be clicked here). The identical appended inner installer `build/BloodIDM-Setup-0.4.0-inner.exe` was run directly with `/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP-` — exit code 0 — and installed over the existing `<install-dir>` (previous install directory preserved).

## Result (after inner install, exit 0)
- Installed file hashes match the frozen build inputs exactly: BloodIDM.exe 2,621,440 B `b864910d…`; blood-nmh.exe 753,664 B `43dcef0d…`; BloodIDM-Shell.exe 1,995,051 B `64168b19…`; WebView2Loader.dll 195,440 B `dd047a01…`; **scripts/windows-search-register.ps1 10,516 B `c951cdfc…` == repo cleaned script (no hardcoded D: fallback)**; installed extension background == `ext/dist/chrome/background.js` `975cc584…` (`extSame=true`).
- Manifests: chrome allowed_origins `chrome-extension://caggjiglglibaojhnehgfphmopcmapab/`; firefox allowed_extensions `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}`; absolute host path `<install-dir>\blood-nmh.exe`.
- Registry: Chrome/Edge/Firefox NMH → installed manifests; HKLM App Paths\BloodIDM.exe → installed BloodIDM-Shell.exe with Path=<install-dir>; AUMID BloodIDM.App → Blood IDM.
- Shortcuts exist: Start Menu (`%ProgramData%\Microsoft\Windows\Start Menu\Programs\Blood IDM.lnk`) and Public Desktop → installed Shell; shortcut was recreated at 07:35:59.
- Raw evidence: `logs/t6-install-final-v04.json`.

## Windows Search (T5) — honest status
- `scripts/windows-search-test.ps1 -LaunchTest` on the previous install (same installed file hashes, shortcut pre-reinstall) returned **19/19 PASS, 0 failures**, including Get-StartApps, query tokens, launch via shortcut → window `Blood IDM`, RAM Shell WS 75.4 MB / PM 16.6 MB.
- Immediately after the final inner reinstall the re-run returned 3 failures: `shortcut present in Windows Search index` (Search index query returned null in this session), `launch via shortcut produced process`, `launched host has a window`. The recreated shortcut target/icon/AUMID checks still pass. This is reported as NOT YET RE-VERIFIED PASS after the final install (consistent with Windows Search re-indexing the recreated .lnk; not confirmed).

## Caveats
- Wrapper's runas elevation path itself was not exercised end-to-end in this session (non-interactive UAC); installed-state verification is from the extracted inner installer, whose content is the payload of the frozen artifact.
- True new-Windows-user-profile install + uninstall cycle not run; uninstall left untested to preserve final installed wiring.
