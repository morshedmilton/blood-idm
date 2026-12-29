# Owner Actions — Blood IDM v0.4.0

Only owner-login, paid, or optional clean-VM items remain. Everything else was built and verified by the autonomous team; see `logs/FINAL-REPORT-v0.4.0.md`, `logs/verifier-v0.4.0.md`.

Public release: https://github.com/morshedmilton/blood-idm/releases/tag/v0.4.0

## 1. Store submissions (owner login required, $0 plan)

Packages are in `dist/`:
- **Firefox AMO** — upload `BloodIDM-Extension-Firefox-v0.4.0.zip` (ID `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}`).
- **Microsoft Edge Add-ons** — upload `BloodIDM-Extension-Edge-v0.4.0.zip` (ID `caggjiglglibaojhnehgfphmopcmapab`).
- **Chrome/Brave/Vivaldi** — users can load `BloodIDM-Extension-Chrome-v0.4.0.zip` unpacked; store listing optional.
Listing copy/steps: `docs/store-listing/`.

- [ ] AMO submitted / approved
- [ ] Edge Add-ons submitted / approved

## 2. Optional owner items

- [ ] **Chrome Web Store** — $5 one-time registration fee (optional).
- [ ] **Code signing** — Authenticode for `BloodIDM.exe`, `blood-nmh.exe`, `BloodIDM-Shell.exe`, installer; currently unsigned → SmartScreen warning.
- [ ] **Fresh Windows VM test** — clean Windows 10/11 profile install → launch → download → uninstall, and the no-.NET-10 path (installer's `ensure-dotnet10.ps1` downloads runtime silently if missing; not exercised here).
- [ ] **Store-owner decision on live YouTube SABR** — on the test network YouTube serves SABR-only streams; extension shows an honest notice (no direct download). Alternate Innertube clients and yt-dlp also refused. 4K DASH merge needs an engine muxer (not in v0.4). See `docs/KNOWN-LIMITATIONS.md`.
- [ ] **Cleanup temp profiles** — leftover `BloodFreshTmp*`/test folders from earlier phases (not a product defect).
- [ ] **Optional engine/feature roadmap** — `docs/ROADMAP.md`: queue/scheduler, clipboard monitor, grab-all-links UI, categories, muxer for 4K/1440p, TLS 1.2/resumption/HTTP2/3/proxy; open low-severity items in `docs/ISSUE-HUNT.md`.

## Already handled

- v0.4.0 public release published: 7 assets, draft=false, anonymous page/assets 200 (see `logs/release-v04.md`).
- Installer **6,118,214 B (5.83 MiB)** — below IDM's 11.98 MiB and owner's 11.98 MB cap; no .NET/WebView2 runtime bundled; framework-dependent host + system Evergreen WebView2; ADR 0005.
- Extension P0: auto-takeover on click, toggle/exclusion, always-enabled context menu (headed Chrome click verified), Referer/Cookie forwarding, NMH `engine.start`, overlay + format menu + any-site fetch; 100/100 tests + lint clean.
- Logo unified to canonical owner in-app artwork; README humanized + measured Blood/IDM/FDM comparison; Windows Search launch fixed (19/19 tests).
- Full matrix PASS 12/12 (411.7 s); independent tester PASS with documented limits.

## Evidence
- `logs/FINAL-REPORT-v0.4.0.md` · `logs/verifier-v0.4.0.md` · `logs/release-v04.md`
- `logs/tester-e2e-v04.md` · `logs/t6-install-final-v04.md` · `logs/full-matrix.md`
- `docs/release-notes-v0.4.0.md` · `docs/install-v04.md` · `docs/KNOWN-LIMITATIONS.md`
