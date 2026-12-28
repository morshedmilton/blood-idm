# T0 — Re-verify Blood IDM v0.3.0 public release truth (v0.4.0 phase)

- Date: 2026-12-29 (Asia/Dhaka), ~04:00–04:07.
- Owner: verify-team (T0). Scope: read-only release audit + this log; no product edits, no version bump.
- Verdict: **PASS** — v0.3.0 and v0.2.0 public release truth, asset digests, matrix, verifier and live README match. Three doc-only discrepancies found (2 in live README, 1 cosmetic in STATE); listed below, not edited by verify-team because those files are owned by readme-team / lead.

## 1. GitHub release truth (`gh release view`, token loaded in-process from `git credential fill`; never printed)

Command:
```powershell
gh release view v0.3.0 --repo morshedmilton/blood-idm --json tagName,isDraft,isPrerelease,publishedAt,url,assets,name
gh release view v0.2.0 --repo morshedmilton/blood-idm --json tagName,isDraft,isPrerelease,publishedAt,url,assets,name
```

| Release | isDraft | isPrerelease | publishedAt (UTC) | Assets | Result |
|---|---|---|---|---:|---|
| v0.3.0 | false | false | 2026-12-28T19:49:40Z | 7 | PASS |
| v0.2.0 | false | false | 2026-12-28T15:39:05Z | 6 | PASS |

Remote refs (`git ls-remote origin refs/heads/main refs/tags/v0.3.0 refs/tags/v0.2.0`):
```text
4365064bda9dd1ad08e14f66dbfba2bca673de2f	refs/heads/main
69ab4be592581340a0b17ab4e954e475201074ee	refs/tags/v0.2.0
c96d9b044c0f0a783df1b9e2febc31982bfd8cac	refs/tags/v0.3.0
```
Local HEAD `4365064` equals remote `main`. Local clone has only tag `v0.2.0`; remote tag `v0.3.0 -> c96d9b0` is present (matches `logs/verifier-v0.3.0.md`).

## 2. v0.3.0 asset digests: GitHub vs FINAL-REPORT-v0.3.0.md vs STATE.v03Hashes vs local files — 7/7 MATCH

| Asset | Bytes | SHA-256 | GitHub | Report | STATE | Local file |
|---|---:|---|---|---|---|---|
| BloodIDM-Setup-0.3.0.exe | 350,238,672 | `9f8d6868af9ba41c4e70c1851105d34e326bfbfef4082e428cc52bed4933ff3a` | match | match | match | match (`dist/`) |
| BloodIDM.exe | 2,621,440 | `b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9` | match | match | match | match (`build/`) |
| blood-nmh.exe | 612,864 | `1312919baab2e59bfeb874fe001a8100b50c5176272c6f27a38f93919d2d5cda` | match | match | match | match (`build/`) |
| BloodIDM-Shell.exe | 50,114,779 | `8ff1d713aa235c4eca2106e6f59f6a3ccca9218ba65eb995581679e381eedc58` | match | match | match | match (`dist/`, `build/BloodIDM-Shell-v03.exe`, `build/BloodIDM-Shell.exe`) |
| BloodIDM-Extension-Chrome-v0.3.0.zip | 194,510 | `b5fcbe997c9249975d1b035250e2544c622d84049184260b18b0da6cc37c79f5` | match | match | match | match (`dist/`) |
| BloodIDM-Extension-Edge-v0.3.0.zip | 194,510 | `b5fcbe997c9249975d1b035250e2544c622d84049184260b18b0da6cc37c79f5` | match | match | match | match (`dist/`) |
| BloodIDM-Extension-Firefox-v0.3.0.zip | 194,270 | `d3643924defcd931e8c51a859cdd27dd1c02a1e4aa16dced15201e28eb28e4ad` | match | match | match | match (`dist/`) |

Method: GitHub asset `size`+`digest` from `gh release view`; local `Get-FileHash -Algorithm SHA256` + `Get-Item .Length`. Note: verifier follow-up #3 (stale `build/BloodIDM-Shell.exe`) is resolved at current HEAD — it now equals the shipped v03 shell (`50114779` / `8ff1d713…`).

v0.2.0 assets (gh release view vs `STATE.release` / verifier): 6/6 match — Setup 48,542,908 `e68b30b5…`, Chrome 194,510 `7c9e89e7…`, Firefox 194,236 `95a66f0f…`, BloodIDM.exe 2,621,440 `b864910d…`, blood-nmh.exe 612,864 `1312919b…`, Shell 50,111,195 `1a73edac…`.

## 3. Anonymous access (curl.exe, no auth header)

```text
v0.3.0 page: 200 https://github.com/morshedmilton/blood-idm/releases/tag/v0.3.0
v0.2.0 page: 200 https://github.com/morshedmilton/blood-idm/releases/tag/v0.2.0
repo page:   200 https://github.com/morshedmilton/blood-idm
README raw:  200 18512 B
```

Anonymous HEAD (`curl -sS -I -L`) on every v0.3.0 asset: `302 Found` → `200 OK`, final `Content-Length` equals GitHub size for all 7 (350238672 / 2621440 / 612864 / 50114779 / 194510 / 194510 / 194270).
Anonymous range GET (`curl -sS -L -r 0-0`) on every v0.3.0 asset: `206`, 1 B downloaded, all 7.
v0.2.0 anonymous HEAD: Setup `48542908`, Chrome `194510`, Firefox `194236`, all 302 → 200.

## 4. 12/12 matrix and verifier logs are real

`logs/full-matrix.md` (12,421 B):
- Generated `2026-12-28T20:17:37.211Z`, host win32 x64 node v26.15.0, command `node scripts/full-matrix.mjs`, total 365.0 s, Result PASS (12/12 steps exit 0).
- Table has exactly 12 numbered rows; each has exact command, exit 0, time, result: blood check 0.2 s; native cold 150/150 76.3 s; nmh 33/33 11.3 s; UI 73/73; ext 62/62; ext lint; ext build; spike 12/12; fuzz 50 (4/4); ACL regression PASS; Firefox runtime 5/5 `overall:true final:true`; pd-gate 1 GiB HTTP+TLS PASS 223.8 s.
- Real captured stdout for every step (e.g. `ok listed=0 picked=150 executed=150 passed=150 failed=0 skipped=0 refused=0`, `ℹ tests 73 / ℹ pass 73 / ℹ fail 0`, `ACL_REGRESSION: PASS`, `**Overall gate: PASS**`). Matches FINAL-REPORT claims (12/12, 365.0 s).

`logs/verifier-v0.3.0.md` (12,238 B): independent verifier report dated 2026-12-29, audited HEAD `ee8f16b`; verdict PASS — 95/100; task-by-task table T0–T8 with command-level evidence, discrepancies/follow-ups 1–6, honest limitations, no fatal mismatches. Real content, consistent with FINAL-REPORT scorecard (T4 15/20).

`logs/install-fresh-v03.json`: checks=40, pass=40, fail=0, allPass=True (matches 40/40 claim); installer hash matches.

## 5. README live state

- `https://raw.githubusercontent.com/morshedmilton/blood-idm/main/README.md` → 200, 18,512 B, SHA-256 `96458c47047b23dea5277347c157a6eca1ff8a777a82e4767b1d9d092f43bf81`; byte-identical to local `README.md` (same length + hash, equal=True).
- Live README status banner: v0.3.0 current public release; download button points to v0.3.0 Setup; size 350,238,672 bytes; extension links all v0.3.0; hashes for extension zips match; release notes link to docs/release-notes-v0.3.0.md exists.

### Discrepancies found (doc-only; NOT edited by verify-team — owned by readme-team/lead)
1. README line 176: `ISCC.exe installer\bloodidm.iss` → `dist\BloodIDM-Setup-0.3.0.exe`. Wrong build script: `installer/bloodidm.iss` has `OutputBaseFilename=BloodIDM-Setup-0.2.0` (v0.2.0 inputs); v0.3.0 is `installer/bloodidm-v03.iss` (output `BloodIDM-Setup-0.3.0-inner`, embedded by `installer/setup-wrapper.c`; built via `scripts/install-build-v03.ps1`).
2. README line 203 says installer registers native host for Chrome and Firefox; line 208 says “The installer does not register Edge”. Actual: `installer/bloodidm-v03.iss:61` registers `HKCU\Software\Microsoft\Edge\NativeMessagingHosts\com.bloodidm.nmh`; `logs/install-fresh-v03.json` `registry.edge-host`/`registry.edge-present-after-reinstall`/`quiet.edge-key-removed` all pass; `docs/install-v03.md:36` states Chrome, Firefox and Edge. README should say all three.
3. STATE.json `v03.inProgress` still lists T2..T7 while `v03.tasks` marks all done (cosmetic, lead-owned). `STATE.json` phase is correctly `v0.3.0-public`; `v03.release` matches GitHub.

## 6. Conclusion

- Release truth for v0.3.0 and v0.2.0: VERIFIED (public, 7/6 assets, all digests exact, anonymous 200/206).
- Evidence logs: real, consistent with release and STATE.
- No product edits, no version bump, no push.
- README items 1–2 and STATE item 3 to be fixed by their owners (readme-team T4 / lead).
