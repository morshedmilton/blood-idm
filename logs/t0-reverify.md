# T0 — Re-verify v0.2.0 claims

Date: 2026-12-28 (Asia/Dhaka)
Verified by: lead (v0.3 launch run)

## Checks
| Claim | Expected | Observed | Status |
|---|---|---|---|
| Tag v0.2.0 | points at final commit | `69ab4be592581340a0b17ab4e954e475201074ee` = HEAD = origin/main | PASS |
| CI run 52180448242 | success | status=completed, conclusion=success, headSha 602c4f8de8ac20e213c68154302cd6aa4621bacc | PASS |
| Release draft state | isDraft=true before T1 | isDraft=true, tagName=v0.2.0 | PASS |
| Release assets | 6 assets | only 3 present (Setup + Chrome zip + Firefox zip) | MISMATCH → fixed: uploaded BloodIDM.exe, blood-nmh.exe, BloodIDM-Shell.exe (6 total, GitHub digests match) |
| BloodIDM.exe | 2,621,440 B / b864910d… | matches local build/BloodIDM.exe | PASS |
| blood-nmh.exe | 612,864 B / 1312919b… | matches local build/blood-nmh.exe | PASS |
| BloodIDM-Shell.exe | 50,111,195 B / 1a73edac… | matches local build/BloodIDM-Shell.exe | PASS |
| BloodIDM-Setup-0.2.0.exe | 48,542,908 B / e68b30b5… | matches dist/, GitHub digest sha256:e68b30b5… | PASS |
| Extension Chrome zip | 194,510 B / 7c9e89e7… | matches dist/, GitHub digest | PASS |
| Extension Firefox zip | 194,236 B / 95a66f0f… | matches dist/, GitHub digest | PASS |

## Release body fixes
- Added "What is Blood IDM" intro, replaced draft/owner-publish wording with published status, updated next-steps section.

Result: **PASS** (mismatch fixed).
