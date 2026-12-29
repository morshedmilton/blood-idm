# Known limitations (v0.3.0)

Last refreshed 2026-12-28 for the v0.3.0 public-launch work. Every item points to the log or
command that supports it. If something is not listed as verified here, it was not verified.

## TLS / HTTPS support matrix

Blood IDM's HTTPS client is written in Blood (`pkg/tls` + `tls.io`, RFC 8446 TLS 1.3) and uses
the operating system trust store. Policy: TLS failures return `ProtoError.Tls`; there is no
plaintext fallback. Evidence: `logs/pj-realworld.md`, `logs/pd-gate.md`, `logs/g4-tls.md`,
`logs/g4-tls-limits-probe.json`.

| Capability | Status | What actually happens |
|---|---|---|
| TLS 1.3 (RFC 8446) | **Supported** | Handshake through `tls.io` with the system trust store, SNI from the URL host, hostname/expiry/chain verification, ALPN `http/1.1`. Three public HTTPS URLs matched SHA-256; local TLS 1.3 gate PASS. |
| TLS 1.2, TLS 1.1, TLS 1.0, SSL 3.0 | **Not supported** | `pkg/tls` is TLS 1.3 only (`HS_TLS13 = 0x0304`; ClientHello requires `supported_versions 0x0304`). `tls.ClientConfig` has no version/fallback switch, and handshake failure never falls back to plaintext. Against a TLS 1.2-only test server the server logged `UNSUPPORTED_PROTOCOL`, 0 HTTP requests and 0 bytes were sent. The job stays `connecting` (protocol error is retried, not turned into an immediate terminal error). Adding TLS 1.2 needs a change in the external `pkg/tls` package. |
| TLS session resumption (ticket/PSK) and 0-RTT early data | **Not supported** | `NewSessionTicket` is parsed but never cached; there is no ticket/PSK setting. Runtime probe: two downloads to the same TLS 1.3 server both completed with matching SHA-256, server saw two full TLSv1.3 handshakes (`session_reused=false` both times). |
| HTTP/2 and HTTP/3 | **Not supported** | ALPN offers `http/1.1` only; a server selecting any other protocol is rejected (`unsupported ALPN`). |
| Custom or self-signed CA trust | **Not supported** | Only `tls.TrustStore.system()` is used; there is no custom CA / `--insecure` setting. |
| HTTP proxy `CONNECT` | **Not supported** | No proxy setting in engine, API or job; the engine connects directly to the target. Only `Proxy-Authorization` header stripping exists. There is no CONNECT path to fail closed. |
| Proxy environment variables (`HTTPS_PROXY`, `HTTP_PROXY`, `ALL_PROXY`) | **Ignored — direct connection** | Runtime probe with all three set to a local recorder: recorder saw 0 connections, the target fixture received a direct 1 MiB request with matching SHA-256. Not fail-closed: downloads silently bypass the proxy. |

Note (G4 speed-cap fix): the old pacer charged a fixed 64 KiB per read while `tls.io.Stream.read`
delivers at most one <=16 KiB record (4.01x overcharge). `engine/engine/transfer.blood` now paces
actual delivered bytes in 64 KiB batches; the 1 GiB HTTP+TLS gate PASS in 222.9 s and `tls_speed`
improved from 132.26 s to 40.39 s (`logs/g4-tls.md`, `logs/g4-tls-batched-full.md`).

## Unsigned binaries and SmartScreen

- **No Authenticode signature.** `BloodIDM.exe`, `blood-nmh.exe`, `BloodIDM-Shell.exe`, the installer
  and the extension zips are unsigned (Defender scan: no threats, `NotSigned` — `logs/av-scan.md`).
- **SmartScreen will warn.** On a fresh Windows machine, running the installer may show
  "Windows protected your PC" (unrecognized app). If you trust the source, click **More info →
  Run anyway** — but verify the download first: compare the file's SHA-256 with the value in the
  release notes / README (`SHA-256` table). Unsigned builds are expected for v0.3.0 unless release
  notes say a signed build was shipped. Code signing is an optional owner task.
- **Extension store signing.** Chrome/Brave/Vivaldi use the zip with Load unpacked; Firefox AMO and
  Edge Add-ons only get store signing after the owner submits them (see `docs/store-listing/`).

## Fresh Windows VM install test — not done

- Install/uninstall was verified only on a **fresh empty Windows user profile on the development
  host** (temporary local admin user, non-interactive scheduled task), **not** on a clean Windows VM.
  `Program Files`, `HKLM` and installed runtimes are shared machine state in that test, and the shell
  GUI was not launched there (installed exe hash and shortcut target were verified).
  Evidence: `logs/install-smoke-fresh.md`.
- The fresh-profile test does not validate behavior on a PC that has never seen WebView2 or .NET;
  a true fresh-VM install test remains outstanding (owner-optional item in `docs/OWNER-ACTIONS.md`).
- Cleanup limitation: the scheduled-task logoff does not unload temporary user profiles; leftover
  `BloodFreshTmp*` local users/profiles need admin logoff/`Remove-CimInstance` or a reboot. Not a
  product defect — app dir, shortcuts and HKCU/HKLM keys were removed cleanly.

## Desktop shell exception (ADR 0003)

- The v0.2.0 desktop shell is a thin .NET 10 WinForms + WebView2 host (`ui/shell/` →
  `BloodIDM-Shell.exe`), an explicit interim exception to ADR 0001's Blood-only shell rule. The
  download engine, native messaging host and local API server are 100% Blood either way.
- ADR 0003 was accepted for now by the owner (v0.3 pre-authorization); the v0.3 UI work may retire
  it. Current status lives in `docs/adr/0003-webview2-shell-host-exception.md` and
  `docs/OWNER-ACTIONS.md`.
- Consequence: if the shipped shell is still the .NET host, the installer depends on the .NET
  runtime bundle / WebView2 runtime; see the release notes for what v0.3 bundles.

## v0.2.0 verification history (G1–G7)

### G1 — Windows native build/test and CI (2026-12-28)
- **Windows SDK 10/11 x64 + LLVM clang are required; Visual Studio Build Tools are NOT.**
  `scripts/native.cmd` prepends the vendored CRT shim `tools/crt-shim/` to `LIB`/`INCLUDE`,
  auto-detects the newest Windows Kits 10 x64 `um`/`ucrt` libs/headers, sets `BLOOD_CC` when
  `%ProgramFiles%\LLVM\bin\clang.exe` exists, sets `BLOOD_TEST_COHORT=0` and
  `BLOOD_NO_VERDICT_CACHE=1`, and falls back to `%ProgramFiles(x86)%` if the env var is missing.
  It runs `blood %*` from the repo root.
- **Use `scripts\native.cmd` (or `blood check` for typecheck only).** Bare `blood test` does not
  set `LIB`/`INCLUDE` and fails to link. The shim is a compatibility stub (startup,
  printf/snprintf, memory helpers, __chkstk, TLS dir, UCRT/vcruntime import libs; no C++ exception
  runtime/SEH/full stdio). Sufficient for the native Blood test binaries here.
- **CI is green.** Latest verified run `52331302959` on commit `8ab3a6a` (both jobs success).
  Original G1 run `52180448242` on commit `602c4f8`: `native-windows` (Blood 0.0.25 release install +
  `blood pkg fetch` + `scripts\native.cmd test` cold = `150/150 passed`) and Ubuntu `test` (upstream
  `install.sh` 0.0.25 + `blood pkg fetch` + `blood check` ok). Ubuntu does NOT run
  `blood test --engine vm`: the VM engine refuses host-effect tests on Linux (Windows-first repo);
  the full cold suite runs in `native-windows`. `.gitattributes` pins `nmh/manifests/*.json` to LF
  because the generator byte-comparison test fails on CRLF Windows checkouts.
- Local CI-equivalent clean-env cold run evidence: `logs/g1-native.md`, `logs/full-matrix.md`.

### G2 — api.json ACL and secrets (2026-12-28)
- `api.json` is written with SDDL `D:P(A;;GA;;;OW)(A;;GR;;;IU)` (owner full control +
  `NT AUTHORITY\INTERACTIVE` read) via `bloodidm.os.write_api_readable`, used only by
  `engine/api/http.blood`. This lets a de-elevated interactive Chrome/Firefox native host read the
  descriptor and reach an elevated engine.
- INTERACTIVE read applies to interactive logons only; service / non-interactive sessions are not
  granted read (not needed for the desktop browser host). Loopback bearer-token auth is unchanged.
- `credentials.json` and other owner-only files still use `write_owner_only`
  (`D:P(A;;GA;;;OW)`). Evidence: `logs/g2-acl.md`; regression `tests/acl_regression.ps1`; Chrome
  matrix `logs/browser-matrix.md`.

### G3 — Firefox runtime verification (2026-12-28)
- Official Firefox 162.0.2 portable was extracted to `.tools/firefox/core` (gitignored); the user's
  own Firefox Beta was untouched. The run used a temporary add-on via WebDriver BiDi because
  release Firefox refuses unsigned persistent add-ons; the permanent gecko ID
  `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` was verified at runtime (`runtime.id` +
  `management.getSelf().id`). A test-only observer extension and
  `MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1` are automation enablers (no product code change). The media
  badge was not exercised in Firefox. Results: `logs/firefox-runtime.md` (5/5 SHA-256 takeovers);
  script `scripts/firefox-runtime.mjs`.

### G5 — fresh-profile install test scope (2026-12-28)
- Verified with a temporary local admin user (new empty `%USERPROFILE%` profile) on this host,
  Actor run through a non-interactive `schtasks /RL HIGHEST` task. It is not a fresh Windows VM;
  `Program Files`, `HKLM` and runtimes are shared machine state. The shell GUI was not launched in
  this test; the installed shell exe hash and shortcut target were verified. Installer is unsigned;
  no code-signing validation. `%LOCALAPPDATA%\BloodIDM` user data is kept by the Uninstall default
  (recorded, not a failure).
- **Cleanup limitation:** the scheduled-task logoff does not unload temporary profiles
  (Loaded=True); leftover `BloodFreshTmp*` local users/profiles need admin logoff/`Remove-CimInstance`
  or reboot. Not a product defect; the app dir, shortcuts, HKCU/HKLM keys were removed cleanly.
  Evidence: `logs/install-smoke-fresh.md` (final installer `e68b30b5...`).

### G6/G7 — full matrix and rebuilt artifacts (2026-12-28)
- `node scripts/full-matrix.mjs` runs 12 steps and writes `logs/full-matrix.md`: single final run
  12/12 PASS, 345.7 s (cold native 150, nmh 33, UI 73, ext 62, ext lint/build, spike 12, fuzz, ACL
  regression, Firefox 5/5, 1 GiB HTTP+TLS pd-gate 219.0 s). It needs Windows SDK + LLVM clang (via
  `scripts/native.cmd`), `.tools/firefox/core/firefox.exe`, Chrome (ACL/Firefox tests use scheduled
  tasks; run elevated), and network access for public Firefox takeover sites.
- Rebuilt binaries change hash on each rebuild (PE timestamps); v0.2.0 final SHA-256 values are
  pinned in `docs/release-notes-v0.2.0.md`, `STATE.json` and `logs/FINAL-REPORT-v0.2.0.md`. Shell
  smoke was re-run on the rebuilt shell: 33/33. Tag `v0.2.0` was moved to the final commit and the
  release is **published public** (T1: anonymous download 200, 48,542,908 B — `logs/t1-publish.md`).
  AV scan `logs/av-scan.md` predates the final rebuild (same source plus G2/G4 fixes; final installer
  installed/uninstalled cleanly by G5). Binaries are unsigned.

## T4 — glass UI status (v0.3.0)
- **Real DWM glass ships in the existing UI, not as a Blood-native window.** The .NET 10 + WebView2 shell (ADR 0003 exception) stays; the window is frameless and requests DWM Acrylic (`DWMWA_SYSTEMBACKDROP_TYPE = DWMSBT_TRANSIENTWINDOW` on Windows 11 22H2+, `SetWindowCompositionAttribute` accent acrylic fallback on Windows 10 1803+), with a transparent WebView2 page (`ui/styles/glass-v03.css`). On systems where neither API works the UI falls back to its dark solid surface. Evidence: `logs/ui-native.md`, `docs/adr/0004-glass-ui-fallback.md`.
- **Blood-native UI via BloodUI is not shipped.** Blood 0.0.25 `blood check` rejects BloodUI with `service_wiring` refusals because the package is not granted `.Scheduler`/`.Fs`/`.Process`; BloodUI ships no LICENSE file, so it was not vendored and its missing `set_glass` bridge was not patched. T4 is scored 15/20 (fallback). Retiring ADR 0003 needs the follow-up in ADR 0004 (BloodUI caps + license + `set_glass` + a native window spike) and a port of main list, add-URL, settings, tray and about.

## T1c — extension overlay, YouTube formats and 4K (v0.4.0)

- **Overlay and menu work; YouTube direct downloads are blocked by YouTube's SABR-only streaming on this network.**
  Live Chrome/Edge probes of the web player response expose only `streamingData.serverAbrStreamingUrl`: 40 adaptive formats,
  0 with a direct `url`, 0 with `signatureCipher`, 0 progressive formats. Deriving a GET URL from the SABR URL returns
  HTTP 403 `application/vnd.yt-ump`. Alternate Innertube clients tested clean-room: ANDROID/IOS 400 FAILED_PRECONDITION,
  TVHTML5_SIMPLY_EMBEDDED_PLAYER 403 PERMISSION_DENIED, WEB_EMBEDDED_PLAYER 200 ERROR "This video is unavailable",
  ANDROID_VR/TVHTML5 200 LOGIN_REQUIRED "Sign in to confirm you're not a bot" — all 0 formats with URLs. yt-dlp reference
  run also refused (SABR forced / LOGIN_REQUIRED). The menu therefore shows an honest SABR notice, never a broken button.
  Details: logs/t1c-overlay.md, docs/ext-overlay.md.
- **4K/1440p merge is not available.** The engine has one URL per job and no muxer, and the extension cannot read or rewrite
  downloaded files. Video-only streams above 1080p are omitted from the menu (note shown). Progressive video+audio,
  video-only up to 1080p (labelled silent), and audio-only with real codec labels (M4A/AAC, WebM/Opus; MP3 only for real
  audio/mpeg) are offered when direct URLs exist. Full pipeline verified with a deterministic youtube.com fixture and real
  public media (download complete, ffprobe video+audio, SHA-256 match), plus live generic-site download.
- **Firefox runtime check of the overlay was not completed in this pass** (same source/manifest built and unit-tested;
  existing portable Firefox harness can repeat it). Edge's CDP request-interception fixture check failed, while Edge live
  YouTube overlay and generic download passed.
