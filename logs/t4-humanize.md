# T4 README humanize log

- Owner: readme-v04 (T4). Date: 2026-12-29 (Asia/Dhaka). Guide: blader/humanizer (`humanizer` skill). Output doc: `docs/humanize-v04.md`.
- Files read before editing: `README.md` (full, 257 lines at HEAD), `docs/release-notes-v0.3.0.md`, `assets/logo/README.md`, `docs/KNOWN-LIMITATIONS.md` (TLS/unsigned/limitations), `logs/t0-reverify-v04.md`, `scripts/install-build-v03.ps1`, `installer/bloodidm-v03.iss` (Edge/Chrome/Firefox host keys on lines 59-61), `logs/bench.md`, `assets/logo/*` listing, `docs/screenshots/*` listing.
- Read `skills/humanizer` content in full (guide sections A-F: staging, rhythm, inflation, formatting, chat residue, wrong reader).

## Edits to README.md

1. Header tagline rewritten without "IDM-class" and em-dash chain. Badges, buttons and logo untouched.
2. Status block: v0.3.0 current release kept; added a separate v0.4.0 in-progress paragraph (not released yet).
3. New "How Blood IDM compares" section: measured table from `logs/t4-comparison.md`, source note, clean-room disclaimer. Old public-info-only table folded into it; unverified competitor cells changed to "Not tested here" / "Not measured".
4. Why Blood IDM: lead paragraph plus short factual bullets; facts unchanged.
5. Screenshots: removed "Real screenshots... the six views below are the app screens" filler; captions kept.
6. Features table, diagram, benchmark table and notes: kept; prose tightened ("single run" -> "one run", split the HTTP/HTTPS note).
7. Install: fixed stale installer build command (T0 item 1); installer now lists Chrome, Edge and Firefox native hosts (T0 item 2); wording simplified. v0.3.0 sizes/hashes unchanged.
8. Extension setup: intro says installer registers Chrome, Edge, Firefox; v0.3.0 idle-engine behavior qualified as v0.3.0 and v0.4.0 pending; Edge native-host cell corrected to "Registered by the installer for Edge"; extension sizes/hashes unchanged.
9. FAQ: answers rewritten in plain sentences; facts, links and limitation wording preserved; added v0.4.0 plan sentence for .NET/WebView2.
10. Roadmap: v0.3.0 shipped items kept; v0.4.0 in-progress items added; planned-after items kept.
11. Contributing and License: light rewrite only.

## Truth checks run

```text
git diff --stat README.md  -> 1 file changed, 79 insertions(+), 53 deletions(-)   (before the throughput-value fix)
images: old 12, new 12; missing image srcs: none
fenced code blocks: old 12, new 12
URLs: no old URL missing; 2 new links added (docs/comparison-v04.md, logs/t4-comparison.md)
em dash count: old 17, new 7 (remaining in table labels/footer)
AI-word scan (delve, crucial, robust, showcase, testament, landscape, seamless, unleash, empower, game-chang, tapestry, pivotal, intricate, Additionally, Overall, Ultimately): 0 hits
```

Command used for the scan (PowerShell regex over `README.md` vs `git show HEAD:README.md`). Full output in the session log; repeat with the same regex set if needed.

## Facts sources

- T0 stale README fixes: `logs/t0-reverify-v04.md` discrepancies 1 and 2, verified against `scripts/install-build-v03.ps1` and `installer/bloodidm-v03.iss`.
- Comparison numbers: `docs/comparison-v04.md`, `logs/t4-comparison.md`; measured on this laptop 2026-12-29.
- Benchmark table: `logs/bench.md` (unchanged numbers).
- Extension hashes/sizes: `docs/release-notes-v0.3.0.md` (unchanged).
- Logo banner: T3 commit `9b50b8e`; README path unchanged.

## Open items

- Wait for T1 (extension takeover/overlay/YouTube), T2 (slim installer, shell, re-bench), T6 (tester E2E) and T7 (release) to replace pending cells and the v0.3.0 download block.
- FDM was measured at defaults after the first commit (official installer downloaded, wizard install via UI Automation, one 32 MiB download: 2.34 s, 13.68 MiB/s, 16 concurrent requests, idle 268.8 MiB, peak 293.9 MiB; then uninstalled). Its 1/8/16 connection rows remain "not measured" because FDM settings were left at defaults.
## Final v0.4.0 release edit (2026-12-29 06:40 local)

- Lead confirmed final installer candidate: `dist\BloodIDM-Setup-0.4.0.exe` = 6,118,056 B, SHA-256 `120e1be791d606cbacadf18e21058ae9996cfa149a105421bcb7ebaf6f19423a` (measured on disk and hash matched the lead's message). README switched to v0.4.0 current release: download button, status, install steps, extension zip links, build command, FAQ (.NET/WebView2), roadmap and comparison rows.
- Honest limits kept explicit in the status block, comparison YouTube row and FAQ: live YouTube SABR-only on the test network -> notice, no direct download; >1080p video-only omitted (no muxer); Edge deterministic fixture interception failed; Firefox overlay runtime pass not completed; context menu evidence is API/unit (no native screenshot).
- Evidence added for T1a (Chrome 9/9, Edge 2/2, Firefox 3/3, cold-start PASS), T1c (`logs/t1c-overlay.md`), T6 Chrome 6/6 (`logs/tester-e2e-v04.md`), T2/T5 (`logs/t2-install-v04.md`, `logs/t5-integration-v04.md`), host load timings excerpt from `build/v04-host-test.log` in `logs/t4-comparison.md`.
- T2 log text still records an earlier 6,115,939 B / `dda18a71...` build; noted in `docs/comparison-v04.md` as superseded by the 6,118,056 B final candidate.
