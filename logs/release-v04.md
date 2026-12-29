# v0.4.0 release evidence (lead)

- Release URL: https://github.com/morshedmilton/blood-idm/releases/tag/v0.4.0
- Published: 2026-12-29 (Asia/Dhaka); draft=false, prerelease=false, latest=true.
- Tag: v0.4.0 (annotated) — see `git rev-parse v0.4.0`; final tag points at the closure commit containing this log (remote main synced). Product code at release: installer/uninstall fix commit d32b3a0; final main at publication contains tester evidence c0734bf and this closure commit.
- Installer final: `BloodIDM-Setup-0.4.0.exe` — **6,118,214 bytes**, SHA-256 `d62f14b12adf8e0cb3d77ab197a35b552e41e427fe74f8330295b325ae48eef5`.
- Earlier candidate builds (6,115,939 / dda18a71, 6,125,404 / f1051d04, 6,118,056 / 120e1be7, 6,118,224 / 31404c9a, 6,118,213 / 04447990, 6,118,206 / 2e625e90) were superseded. The 0444799 candidate had a trailing-comma syntax bug in `windows-search-register.ps1`; the 2e625e90 build had a silent-uninstall data-loss bug (`SuppressibleMsgBox` returned IDYES in silent mode); both were fixed and rebuilt, final = d62f14b1 (safe silent uninstall preserves user data; verified in `logs/t2-uninstall-fix-v04.md`).

## Released assets (7)
| Asset | Bytes | SHA-256 |
|---|---:|---|
| BloodIDM-Setup-0.4.0.exe | 6,118,214 | `d62f14b12adf8e0cb3d77ab197a35b552e41e427fe74f8330295b325ae48eef5` |
| BloodIDM-Extension-Chrome-v0.4.0.zip | 216,809 | `6d2a19883d685545eea64af680bc2165a8e7f64bf539841d50077a14f74f777a` |
| BloodIDM-Extension-Edge-v0.4.0.zip | 216,809 | `6d2a19883d685545eea64af680bc2165a8e7f64bf539841d50077a14f74f777a` |
| BloodIDM-Extension-Firefox-v0.4.0.zip | 216,570 | `c7ee1a5828e66dbdb1d38c8fc295543119ccfa3e15dfe9bd2e7532c1288b2bc7` |
| BloodIDM.exe | 2,621,440 | `b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9` |
| blood-nmh.exe | 753,664 | `43dcef0d13618b254f156ff1251a2bbb0b2aa4d753ccc36ea4119d80a0a6c30c` |
| BloodIDM-Shell.exe | 1,995,051 | `64168b19e3def1d4e4f9727823d5df9e175937f31be15cdf8703e40e35917d50` |

GitHub release asset digests verified via `gh release view v0.4.0 --repo morshedmilton/blood-idm --json isDraft,tagName,url,assets`; all seven match local hashes and sizes.

## Anonymous access checks (independent verifier + lead)
- Anonymous tag page: HTTP 200. Repo page: HTTP 200.
- All 7 assets: HTTP 200 with exact Content-Length; range GET `-r 0-0` -> HTTP 206. See verifier log section 1/13.
- Setup download after final asset replacement (d62f14b1): 200, 6,118,214 bytes.
- Release body updated from `docs/release-notes-v0.4.0.md` (final hash d62f14b1).

## Tag history
- Initial tag b10a3d7 -> product commit f6601d3 (installer 0444799; superseded).
- Retag 34eae07 -> commit 5f7c9ea (installer 2e625e90; fixed search script syntax; superseded).
- Retag 30368d9 -> commit a5228cb; then f5803e4 -> commit 926e877 (final score docs).
- Retag 7d5100a -> commit c0734bf (silent-uninstall data-loss fix, installer d62f14b1; final build).
- Final retag (this closure commit) keeps the same installer d62f14b1; no product file changed after d32b3a0.
