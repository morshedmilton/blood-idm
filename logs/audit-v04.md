# audit-v04 — beast-mode issue hunt evidence log

Agent: audit-v04 (T6b). Date: 2026-12-29 (Asia/Dhaka). Scope: independent audit of repo,
extension, error paths, claims and security; robustness probes; docs deliverables
(docs/idm-parity-matrix.md, docs/ISSUE-HUNT.md, docs/ROADMAP.md). No product code edited;
no commits by other teams' files.

## 1. Environment

- Repo: E:\! Don't Sleep\Blood IDM, HEAD 4365064 (+ uncommitted v0.4 team work).
- Engine under test: build\BloodIDM.exe, 2,621,440 B, sha256 b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9 (matches STATE.v03Hashes).
- NMH: nmh\manifests\blood-nmh.exe, 612,864 B, sha 1312919b... (matches STATE).
- Chrome: 159.0.8154.113 (C:\Program Files\Google\Chrome\Application\chrome.exe).
- IDM installed: 6.43.19.2, C:\Program Files (x86)\Internet Download Manager (component inventory observed for the parity matrix; clean-room).

## 2. Test-suite runs (audit)

| Command | Result |
|---|---|
| `node --test ext/tests` | 92/92 pass, 0 fail (audit run 2026-12-29 ~05:20 +06) |
| `node ext/scripts/lint.mjs` | clean |
| `node --test ext/tests/background-v04.test.mjs` | 8/8 pass (menu always enabled, click net, toggle OFF, exclusion, queue flush, menu-down queue) |
| `node --test ext/tests/takeover-v04.test.mjs` | 5/5 pass (onDeterminingFilename cancel+handoff, queue on engine unreachable, Firefox onCreated path) |
| `node --test ext/tests/content-click.test.mjs` | 4/4 pass (click net intercepts file links, honors download attr/toggle/exclusion, skips loopback/private) |

## 3. Live engine API probes (download.add param matrix)

Method: engine started with isolated data dir; loopback JSON-RPC with correct Host/Origin/Bearer;
URL https://raw.githubusercontent.com/github/gitignore/main/Python.gitignore (4,728 B).
28 request variants, 2026-12-29 04:30-05:05 +06:

| params variant | result |
|---|---|
| url+start+headers+cookies:[] | OK jobId |
| url+start+headers (no cookies key) | OK jobId |
| url+start+headers+cookies:null | OK jobId |
| cookies:{} / cookies:"x" / cookies:"" / cookies:[{}] / cookies:[null] | E_INVALID_PARAM field=cookies (correct) |
| url:"" | E_INVALID_PARAM field=url (correct) |
| url+start+headers+folder (any form: existing dir, nested, spaces, Bangla, \\?\ prefix, tmp) | **E_INTERNAL -32000** (IH-003; every folder form, 15 variants) |
| ping / job.list / download.batch | OK |

Conclusion: the only opaque error is the unsupported 'folder' field. The extension never sends it,
so T1a is unaffected; third-party callers get a misleading internal error.

## 4. Registry / NMH contract audit

- HKCU Chrome/Edge/Mozilla NativeMessagingHosts\com.bloodidm.nmh all present, pointing at
  E:\! Don't Sleep\Blood IDM\nmh\manifests\*.json (repointed by ext-takeover from the dead
  D:\Softwares clone; heartbeat 05:25). HKLM keys absent (installer writes HKCU only).
- nmh/manifests/com.bloodidm.nmh.chrome.json: "path": "blood-nmh.exe" relative — Chrome NMH
  needs an absolute path; installer rewrites at install time (bloodidm-v03.iss WriteHostManifests),
  repo copy broken for manual registration (IH-004).
- nmh/manifests/registry.json: documents chrome+firefox keys, **no Edge key** although the
  installer registers HKCU\Software\Microsoft\Edge\NativeMessagingHosts (IH-004).
- nmh engine.start (nmh/engine_start.blood, messages.blood:301): ping-first, spawn detached
  BloodIDM.exe --ui <dir>, 2.5 s bounded wait, 15 s grace; local_engine_path_ok rejects UNC/
  traversal; requires BloodIDM.exe next to the host (installed layout) — dev checkout layout
  (engine in build/) cannot self-start, by design.

## 5. Security / claims spot-checks

- API: loopback listener (127.0.0.1, port 0), exact Host check, loopback Origin guard,
  constant-time token_matches (64-hex lowercase), CSP on HTML responses, UI static path guard
  with traversal/ADS/percent-decode tests (engine/api/dispatch.blood, http.blood,
  api_it_tests.blood). api.json ACL: owner full + INTERACTIVE read (by design, logs/g2-acl.md).
- Secrets: git grep ghp_/github_pat_/AKIA over tracked files = 0 hits; .gitignore blocks
  .env/credentials/*.p12 etc.
- Extension guard: url-guard blocks loopback/private/link-local/reserved/multicast/NAT64 for
  handoff, media store, batch and click net (content.js siteExcluded mirrors it).
- v0.3 release truth: logs/t0-reverify-v04.md (7/7 + 6/6 digests match, anonymous 200/206).
- Comparison claims: docs/comparison-v04.md measured 2026-12-29, honest IDM wins on
  multi-connection throughput (8.28 vs 3.89 MiB/s @16) and Blood wins RAM/startup; FDM rows
  marked not measured. No fabricated numbers found in README.

## 6. Hygiene observations (IH-005)

- Untracked literal '%SystemDrive%' tree inside the repo (ProgramData\Microsoft\Windows\Caches
  hash-named files) — an unexpanded env var in some script.
- .wg-tmp-test/, .wg-tmp-test2/, .workflow/, ext/fixtures/, tests/fixtures/tester-v04/run
  (full Chrome profile: LevelDB, GPUCache, optimization_guide_model_store), scripts/tester-*.mjs,
  nmh/_spawn_probe.blood — all untracked scratch; .gitignore lacks patterns.
- Audit does not delete these (owner rule: no destructive action without approval); flagged to lead.

## 7. Deliverables written by audit-v04

- docs/idm-parity-matrix.md (20 rows, clean-room IDM observation + Blood evidence).
- docs/ISSUE-HUNT.md (IH-001..IH-008 with symptom/root cause/fix/test proof).
- docs/ROADMAP.md (unscoped P1-P3 + hygiene).
- logs/audit-v04.md (this file).

## 8. Coordination notes

- ext-takeover (T1a/T1b) is actively fixing IH-001/IH-002; audit verified unit-level proof only.
- Real-browser E2E for T1a/T1b must come from ext-takeover (t1a-browser-test.mjs) and tester-v04;
  audit does not duplicate running browser work (HKCU keys are shared state).
- engine.start lands in nmh (nmh-start-team, heartbeat 05:17); audit verified source wiring,
  not a compiled binary (blood toolchain rebuild owned by that team).