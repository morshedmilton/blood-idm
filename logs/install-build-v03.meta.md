# v0.3.0 installer build evidence

- Date: 2026-12-28/29 (Asia/Dhaka)
- Build: `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install-build-v03.ps1`
- Shell: rebuilt from `ui/shell/Program.cs` (glass + fixed-WebView2 folder + `--minimized`) via `scripts/shell-build.cmd`; staged as `build/BloodIDM-Shell-v03.exe` (50,114,779 B, sha256 `8ff1d713aa235c4eca2106e6f59f6a3ccca9218ba65eb995581679e381eedc58`).
- WebView2 Fixed Version runtime 159.0.4402.78 x64: official Microsoft fixed-version cab (437,108,272 B, cab sha256 `d54077f554cd2c9091184320396a4264dc21507c21c5985b487287ab9840682a`), extracted and trimmed to `en-US`/`en-GB` locales; bundled under `{app}\webview2`.
- Wrapper: `installer/setup-wrapper.c` compiled freestanding with clang-cl + lld-link (7,168 B); maps `/S` and `/quiet` to Inno `/VERYSILENT /SUPPRESSMSGBOXES /NORESTART` and forwards the inner exit code.
- Inner Inno Setup 6 installer: `build/BloodIDM-Setup-0.3.0-inner.exe` (350,231,488 B).
- Final artifact: `dist/BloodIDM-Setup-0.3.0.exe` — 350,238,672 B — sha256 `9f8d6868af9ba41c4e70c1851105d34e326bfbfef4082e428cc52bed4933ff3a`.
- Includes Edge native-messaging host registration (`HKCU\Software\Microsoft\Edge\NativeMessagingHosts\com.bloodidm.nmh` -> `{app}\nmh\manifests\com.bloodidm.nmh.chrome.json`) in addition to Chrome and Firefox.
- Raw build log (`logs/install-build-v03.log`) contains local machine paths and is gitignored, not committed.
- Test result: `logs/install-fresh-v03.md` — PASS (all checks; install/launch/download/uninstall and `/quiet /TASKS=autostart` cycle).
