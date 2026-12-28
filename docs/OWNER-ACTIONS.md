# Owner Actions — Blood IDM v0.3.0

Owner-only or optional items. Everything else (v0.3.0 public launch work) was completed and verified by the autonomous workflow; see `logs/FINAL-REPORT-v0.3.0.md`.

Public release: https://github.com/morshedmilton/blood-idm/releases/tag/v0.3.0

## 1. Store submissions (owner login required, $0 plan)

Use `docs/store-listing/README.md` and the per-store checklists; listing copy: `firefox.md`, `edge.md`, `chrome.md`; steps: `docs/store-listing/owner-actions.md`. Packages are in `dist/`:

- **Firefox AMO** — upload `BloodIDM-Extension-Firefox-v0.3.0.zip` (permanent add-on ID `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}`).
- **Microsoft Edge Add-ons** — upload `BloodIDM-Extension-Edge-v0.3.0.zip` (Chromium ID `caggjiglglibaojhnehgfphmopcmapab`; Edge native-messaging registry path included in the v0.3.0 installer).
- Chromium users (Chrome, Brave, Vivaldi): release zip + Load unpacked — see `docs/store-listing/chrome.md`.

Store submission needs your browser login and cannot be automated by an agent.

- [ ] AMO submitted / approved
- [ ] Edge Add-ons submitted / approved

## 2. Optional owner items

- [ ] **Chrome Web Store** — $5 one-time developer registration fee (owner's choice only).
- [ ] **Code signing certificate** — Authenticode signing for `BloodIDM.exe`, `blood-nmh.exe`, `BloodIDM-Shell.exe` and the installer (currently unsigned; SmartScreen may warn).
- [ ] **Fresh Windows VM test** — v0.3.0 installer was tested with a fresh temporary local user profile on this host (no .NET/WebView2 preinstalled; see `logs/install-fresh-v03.md`), not in a clean VM.
- [ ] **Cleanup temp profiles** — leftover `BloodFreshTmp*` local users/profiles from fresh-profile tests need admin logoff/removal (not a product defect).

## Already handled by the workflow

- v0.2.0 and v0.3.0 GitHub releases published public (6 + 6 assets, anonymous download verified).
- Windows Firewall turned ON (all profiles verified ON).
- ADR 0003 accepted for now (interim .NET + WebView2 shell); T4 fallback keeps it, documented in ADR 0004 and `docs/KNOWN-LIMITATIONS.md` (BloodUI spike blocked by Blood 0.0.25 package capability checks and no upstream LICENSE).
- Repo description/topics updated; path purge completed; CI/lint/tests green.

## Evidence

- Full report: `logs/FINAL-REPORT-v0.3.0.md`
- Independent verifier: `logs/verifier-v0.3.0.md`
- Release notes: `docs/release-notes-v0.3.0.md`
- Installer fresh test: `logs/install-fresh-v03.md`
- Extension: `logs/browser-matrix.md`, `logs/firefox-runtime.md`
- Audit: `logs/audit-v03.md`
- UI: `logs/ui-native.md`, `docs/adr/0004-glass-ui-fallback.md`
