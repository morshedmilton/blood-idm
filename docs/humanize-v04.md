# README humanize pass (v0.4.0)

Guide: [blader/humanizer](https://github.com/blader/humanizer), the `humanizer` skill loaded in this session. Date: 2026-12-29. File edited: [`README.md`](../README.md). Related evidence: [`logs/t4-humanize.md`](../logs/t4-humanize.md).

## Scope

All README prose was read and rewritten where it showed AI-writing habits. Tables, numbers, hashes, commands, links, image paths and screenshots were kept. The pass also fixed two stale facts reported by T0 (`logs/t0-reverify-v04.md`) and added the v0.4.0 pending status plus the measured comparison from [`docs/comparison-v04.md`](comparison-v04.md).

Sections reviewed (13 of 13, header through footer): status, Why Blood IDM, How Blood IDM compares, Screenshots (glass UI, six views, walkthrough), Features, How it fits together, Speed benchmark, Install (installer, portable, build from source, run from source, dev commands), Browser extension setup, FAQ, Roadmap, Contributing, License.

## Humanizer patterns checked and what changed

| Pattern | Before | After |
|---|---|---|
| Sales positioning / borrowed category | "Free, open-source, IDM-class download manager for Windows" | "A free, open-source download manager for Windows" |
| Em-dash chains in prose | Tagline used `—` to join engine, takeover and UI; "Why" bullets used `**Label** —` fragments | Lead paragraph with plain sentences; bullets use short colon labels and state the fact |
| Bold labels that repeat their content | "**Local and private** — the API listens..." | "**Local:** the API listens on loopback with a bearer token created at each start..." |
| Writing about the document | "Real screenshots from the running Blood IDM desktop app (v0.3 glass shell with real Windows DWM Acrylic; the six views below are the app screens):" | "Screenshots from the running desktop app (v0.3 glass shell, a frameless window with Windows DWM Acrylic blur)." and "The six main views:" |
| Sales filler | "Full artifact hashes and honest limitations" | "Full artifact hashes and known limitations" |
| Negation stacking in FAQ | "Does the installer need .NET or WebView2? No. ..." | "Not in v0.3.0. That installer is self-contained..." then the same facts, with the v0.4.0 change stated |
| Stock announcement | "1 GiB download, single run per configuration..." | "1 GiB download, one run per configuration..." plus direct notes |
| Ornamental roadmap labels | "v0.3.0 — public launch (shipped):" kept only as a label; "v0.4.0 — in progress" added with concrete items | Labels are plain and carry dates/status; no decorative headings or emoji were introduced |
| Chatbot residue, knowledge disclaimers, staged openers, forced triads, absurd closers | Not present in the original | None introduced; checked after the edit (see `logs/t4-humanize.md`) |

The humanizer guide says to leave technical and reference prose plain. Clause-level rewrites kept every limit, hedge and scope: for example, the TLS limits, the Chrome 19/20 note with the HTTP 403 server response, the simulated fresh-profile caveat link and the unsigned-build warning stay. Uncertainty and honesty were not softened. The competitor disclaimer was kept and expanded to say that unmeasured cells are not guesses.

## Facts fixed and added

1. **Installer build command** (was line ~176): `ISCC.exe installer\bloodidm.iss` was wrong for v0.3.0. Replaced with `scripts\install-build-v03.ps1` building `installer\bloodidm-v03.iss` wrapped by `installer\setup-wrapper.c` into `dist\BloodIDM-Setup-0.3.0.exe`; noted that `installer\bloodidm.iss` is the v0.2.0 setup. Verified against `scripts/install-build-v03.ps1`, `installer/bloodidm-v03.iss` and T0.
2. **Native host registration**: installer now described as registering Chrome, **Edge** and Firefox under HKCU. Edge row no longer says the installer skips Edge. Verified in `installer/bloodidm-v03.iss` lines 59-61 and `logs/t0-reverify-v04.md`.
3. **v0.4.0 status**: explicitly "in progress and not released yet". Download buttons, links, sizes, hashes and install steps still describe v0.3.0. Nothing claims v0.4.0 is published.
4. **v0.4.0 changes named without claims of results**: extension P0 fixes, slim installer under 11.98 MB, logo unification, Windows Search launch, measured comparison, independent E2E tester. The extension intro says v0.4.0 behavior changes are pending.
5. **Measured comparison table** added with numbers only from `logs/t4-comparison.md` and `docs/comparison-v04.md`. IDM wins the 8- and 16-connection speed rows and the table says so; FDM at defaults won the single default-settings run. FDM was installed for one run at defaults and uninstalled; rows not run say "not measured". "Telemetry" and "Ads / bundled offers" for IDM/FDM say "Not measured" rather than the old unverified "None".
6. **Logo**: T3 commit `9b50b8e` regenerated `assets/logo/banner-1280x640.png` and `banner-light-1280x640.png` from the canonical in-app logo. The README hero path `assets/logo/banner-1280x640.png` is unchanged, so no README edit was needed for the logo.
7. **Final v0.4.0 release edit**: status switched to "v0.4.0 is the current release" with the final installer 6,118,206 bytes (5.83 MiB, SHA-256 `2e625e90...`) and the honest SABR / >1080p / Firefox-overlay limits; download button, install steps, extension links and build command moved to v0.4.0; comparison rows filled with T1a (Chrome 9/9, Edge 2/2, Firefox 3/3, cold-start auto-start), T1c (overlay, SABR notice, fixture 360p + audio download), T6 Chrome 6/6, T2 final installer/host, and host-load timings from the host test log. v0.3.0 details remain in an "earlier release" note. T2 log text still lists an earlier 6,115,939-byte build; the final candidate is the 6,118,206-byte artifact.

## What was preserved

- 12 images in and 12 images out, with no missing sources; 12 fenced code blocks in and out; all original URLs still present (54 links vs 52 before; the two extra come from the new comparison/doc links).
- Original price/licence/platform comparison rows, benchmark table (205.8 / 179.8 / 6.2 / 4.9 MiB/s and RAM values), extension zip sizes and SHA-256 values, installer hash, FAQ facts, roadmap items, contributing steps and license text.
- Table header labels such as "Glass UI — main window" and the footer line keep their em dash because they are labels, not prose connectors.

## Remaining README work after release verification

- Add a link to `docs/release-notes-v0.4.0.md` once release notes exist (not present at this edit) and confirm the v0.4.0 extension zip sizes/hashes on the release page if they are to be listed here.
- Re-check the v0.4.0 download and extension links after the lead publishes; replace the v0.3.0 popup screenshot if a v0.4.0 one becomes available.
- FDM 1/8/16-connection rows stay "not measured"; startup for FDM was not timed.
- The humanize pass preserved the v0.3.0 facts as of commit 5af9f7d; the final v0.4.0 release edit replaced v0.3.0 version-specific sizes/hashes and links with the v0.4.0 release facts (installer 6,118,206 B, SHA-256 `2e625e90...`).