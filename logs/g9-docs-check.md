# G9 — owner actions + AUTOLOOP docs check

- Task: g9docs · tree `tree-a5cf20a8e4b26c50` · run 2026-12-28 (Asia/Dhaka)
- Scope: `docs/OWNER-ACTIONS.md` (new), `AUTOLOOP.md` (rewritten), `logs/g9-docs-check.md` (this log). No other files edited. No git add/commit/push/tag.
- Inputs read: nonstop prompt G9 + §1 memory rule + §3.6/§3.7; `STATE.json`; `AUTOLOOP.md`; `BLOCKED.md`; `docs/store-listing/owner-actions.md`; `docs/store-listing/README.md`; `docs/release-notes-v0.2.0.md`; `docs/adr/0003-webview2-shell-host-exception.md`; `docs/adr/0001-module-boundaries.md` (Amendment B); `installer/bloodidm.iss`; `logs/agency-agents-inventory.md`; `logs/workflow-v0.2-report.md` (link target exists).

## Deliverables
- `docs/OWNER-ACTIONS.md` — one page, all items marked owner-only / not auto-done, checkboxes unchecked: (1) draft release URL + `gh release edit v0.2.0 --draft=false` + final-hash pointer to release notes/report; (2) ADR 0003 confirm/reject with exact installer lines (delete line 32 shell `Source`, lines 46–47 shortcuts back to `{app}\BloodIDM.exe`, remove `ui/shell/` + `build/BloodIDM-Shell.exe`, revert ADR 0003 + Amendment B, rebuild with ISCC); (3) firewall currently OFF (all 3 profiles) → `netsh advfirewall set allprofiles state on`; (4) AMO Firefox zip `dist/BloodIDM-Extension-Firefox-v0.2.0.zip` + Edge Add-ons zip `dist/BloodIDM-Extension-Chrome-v0.2.0.zip`, references `docs/store-listing/README.md` + `firefox.md` / `edge.md` / `owner-actions.md`; (5) optional CWS $5, code signing, fresh VM.
- `AUTOLOOP.md` — memory rule text from prompt §1 verbatim (blockquote), G1–G9 checklist (all 9 unchecked), execution rules: parallel streams, agency inventory, deterministic gates, independent verifier, subagents never commit (root/lead only), watchguard caps → strategy change not full stop, 3-strategy limit/circuit breaker, no auto publish/pay/submit/firewall, exit condition G1–G9 green + push complete + final report + OWNER-ACTIONS.md.

## Phase 1 facts gathered (read-only)
- Firewall query: `netsh advfirewall show allprofiles state` → Domain OFF, Private OFF, Public OFF.
- Draft release query (gh token read in-process via `git credential fill`, never printed; `GH_TOKEN` removed from env afterwards): `gh release view v0.2.0 --repo morshedmilton/blood-idm --json isDraft,tagName,url,assets` → `isDraft=true`, tag `v0.2.0`, url `https://github.com/morshedmilton/blood-idm/releases/tag/untagged-34733ccdd7f35646bd6d`; 3 assets match STATE.json (`BloodIDM-Setup-0.2.0.exe`, `BloodIDM-Extension-Chrome-v0.2.0.zip`, `BloodIDM-Extension-Firefox-v0.2.0.zip`).
- Extension zip checks (System.IO.Compression): `manifest.json` is at zip root in both; Firefox manifest name `Blood IDM`, version `1.0.0`, gecko id `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}`; Chrome manifest name `Blood IDM`, version `1.0.0`, pinned `key` present. Local zip SHA-256 equals draft asset digests (Chrome `95732E76…EB19B`, Firefox `D4997DE7…B2E4`).
- Installer assertions: `installer/bloodidm.iss` line 32 ships `..\build\BloodIDM-Shell.exe`; lines 46–47 (Start Menu + Desktop) point at `{app}\BloodIDM-Shell.exe`. Pre-PL installer (`git show c008a4c^:installer/bloodidm.iss`) pointed both shortcuts at `{app}\BloodIDM.exe`.
- ADR 0003 status: `Proposed — interim implementation shipped in v0.2.0; owner confirmation required`; ADR 0001 Amendment B revoke steps: remove `ui/shell/` + `build/BloodIDM-Shell.exe`, revert installer shortcuts.
- ISCC path exists: `C:/Users/morsh/AppData/Local/Programs/Inno Setup 6/ISCC.exe` = True.
- Store-listing README open gaps (as written): privacy policy URL not hosted, screenshots not produced, ext manifest version `1.0.0` vs project `v0.2.0`, Edge native-messaging host not registered (Chrome/Firefox only), retired CWS $5 plan → G9 lists CWS $5 as optional only.

## Phase 2 verification command (PowerShell, run from repo root)
Checked `docs/OWNER-ACTIONS.md` for required exact strings + no ticked boxes, resolved every relative markdown link under `docs/`, checked `AUTOLOOP.md` memory-rule + 9 unchecked G boxes + no checked G box + rule keywords, and re-queried firewall/draft/zips/manifests/installer/ADR read-only.

Result (exact stdout):
```text
--- files changed (scope) ---
 M AUTOLOOP.md
?? docs/OWNER-ACTIONS.md
--- referenced facts (read-only checks) ---
zip firefox sha256: D4997DE71C6A2696E30D7751B0B61A79DB722668473C6680AFBDA60F89E5B2E4
zip chrome sha256: 95732E761CDA7C651A893A1934108CB24F259DDDDB0467209C3B36E875EEB19B
dist files: BloodIDM-Extension-Chrome-v0.2.0.zip(194492), BloodIDM-Extension-Firefox-v0.2.0.zip(194217), BloodIDM-Setup-0.1.0.exe(5427499), BloodIDM-Setup-0.2.0.exe(48543069)
ADR 0003 status line: **Status:** Proposed — interim implementation shipped in v0.2.0; owner confirmation required
installer shortcut lines: Name: "{autoprograms}\Blood IDM"; Filename: "{app}\BloodIDM-Shell.exe"; IconFilename: "{app}\ui\assets\icon.ico"; WorkingDir: "{app}" || Name: "{autodesktop}\Blood IDM"; Filename: "{app}\BloodIDM-Shell.exe"; IconFilename: "{app}\ui\assets\icon.ico"; WorkingDir: "{app}"
firewall: Domain Profile Settings: | State                                 OFF | Private Profile Settings: | State                                 OFF | Public Profile Settings: | State                                 OFF
draft isDraft=True tag=v0.2.0 url=https://github.com/morshedmilton/blood-idm/releases/tag/untagged-34733ccdd7f35646bd6d
assets=BloodIDM-Extension-Chrome-v0.2.0.zip sha256:95732e761cda7c651a893a1934108cb24f259ddddb0467209c3b36e875eeb19b; BloodIDM-Extension-Firefox-v0.2.0.zip sha256:d4997de71c6a2696e30d7751b0b61a79db722668473c6680afbda60f89e5b2e4; BloodIDM-Setup-0.2.0.exe sha256:c9a6b03619b6b9670f1ccf10b577c1581447fc745fbca609987aa36e6c54bd9d
--- checks ---
[PASS] OWNER-ACTIONS.md exists
[PASS] draft URL in OWNER-ACTIONS
[PASS] publish command exact
[PASS] firewall command exact
[PASS] Firefox zip path
[PASS] Chrome/Edge zip path
[PASS] ADR 0003 link
[PASS] store-listing README ref
[PASS] release notes ref
[PASS] owner-only not auto-done
[PASS] no checked boxes in OWNER-ACTIONS
[PASS] link resolves: ../logs/workflow-v0.2-report.md
[PASS] link resolves: adr/0001-module-boundaries.md
[PASS] link resolves: adr/0003-webview2-shell-host-exception.md
[PASS] link resolves: release-notes-v0.2.0.md
[PASS] link resolves: store-listing/chrome.md
[PASS] link resolves: store-listing/edge.md
[PASS] link resolves: store-listing/firefox.md
[PASS] link resolves: store-listing/owner-actions.md
[PASS] link resolves: store-listing/README.md
[PASS] memory rule present
[PASS] G1-G9 all unchecked (9)
[PASS] AUTOLOOP keyword: Parallel
[PASS] AUTOLOOP keyword: Agency inventory
[PASS] AUTOLOOP keyword: Deterministic gates
[PASS] AUTOLOOP keyword: INDEPENDENT verifier
[PASS] AUTOLOOP keyword: subagents NEVER commit
[PASS] AUTOLOOP keyword: Stall protection
[PASS] AUTOLOOP keyword: watchguard
[PASS] AUTOLOOP keyword: 3-strategy
[PASS] AUTOLOOP keyword: NEVER full stop
[PASS] AUTOLOOP keyword: No auto
[PASS] AUTOLOOP keyword: Exit condition
[PASS] AUTOLOOP keyword: GOAL 100/100
TOTAL=34 PASS=34 FAIL=0
checked_at=2026-12-28T03:22:23+06:00
```

## Limitations / notes for lead
- Final build hashes are intentionally not copied into `docs/OWNER-ACTIONS.md`: G7 rebuilds artifacts and release notes; the page points to `docs/release-notes-v0.2.0.md` and `logs/workflow-v0.2-report.md`. Current draft assets/digests were verified equal to current `dist/` zips before G7.
- Store-listing gaps above remain in `docs/store-listing/*` (not in my write scope). If other streams fix privacy URL/screenshots/version/Edge host, update `docs/store-listing/README.md` + `owner-actions.md` and re-check `docs/OWNER-ACTIONS.md` wording.
- Memory-rule text is recorded in `AUTOLOOP.md`; persisting it to DSH session memory / persistent goal is root/lead work (outside this subagent write scope).
- No owner-only action executed: no release publish/edit, no firewall state change, no store submission, no payment, no signing purchase, no git commit/push/tag.
- Independent verifier: not run by this subagent (root is expected to assign one per milestone per §3.3).
