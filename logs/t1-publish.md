# T1 — Publish v0.2.0 public + download proof

Date: 2026-12-28 (Asia/Dhaka)

- Command: `gh release edit v0.2.0 --draft=false --latest --notes-file docs/release-notes-v0.2.0.md` → exit 0
- Public URL: https://github.com/morshedmilton/blood-idm/releases/tag/v0.2.0
- `gh release view v0.2.0 --json isDraft,tagName,url,assets` → isDraft=false, tagName=v0.2.0, 6 assets, all digests match local SHA-256.
- Anonymous release page: `curl.exe -s -o NUL -w '%{http_code}' https://github.com/morshedmilton/blood-idm/releases/tag/v0.2.0` → **200**
- Anonymous installer download: `curl.exe -s -L -o NUL -w '%{http_code} %{size_download}' https://github.com/morshedmilton/blood-idm/releases/download/v0.2.0/BloodIDM-Setup-0.2.0.exe` → **200 48542908**
- Anonymous API `https://api.github.com/repos/morshedmilton/blood-idm/releases/tags/v0.2.0` → `"draft": false`, tag v0.2.0.

Result: **PASS**.
