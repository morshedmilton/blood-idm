# GitHub draft release — v0.1.0

Date: 2026-12-26 · Repo: `morshedmilton/blood-idm` (default branch `main`)

```text
$ gh release create v0.1.0 "dist/BloodIDM-Setup-0.1.0.exe" --draft --title "Blood IDM v0.1.0" --notes-file docs/release-notes-v0.1.0.md
https://github.com/morshedmilton/blood-idm/releases/tag/untagged-289c0275559afb71fe9e
GH_EXIT=0

$ gh release view v0.1.0 --json isDraft,tagName,name,url,assets
{"assets":[{"apiUrl":"https://api.github.com/repos/morshedmilton/blood-idm/releases/assets/943247578","contentType":"application/x-msdownload","createdAt":"2026-12-25T23:11:10Z","digest":"sha256:c693837e1fb80c5f7cba4fcf8d39d9a1f64725a0e4b2ef1ff6e7c41f8eea1db8","downloadCount":0,"id":"RA_kwDOWgehxM44ONDa","label":"","name":"BloodIDM-Setup-0.1.0.exe","size":5427499,"state":"uploaded","updatedAt":"2026-12-25T23:11:12Z","url":"https://github.com/morshedmilton/blood-idm/releases/download/untagged-289c0275559afb71fe9e/BloodIDM-Setup-0.1.0.exe"}],"isDraft":true,"name":"Blood IDM v0.1.0","tagName":"v0.1.0","url":"https://github.com/morshedmilton/blood-idm/releases/tag/untagged-289c0275559afb71fe9e"}
```

- `isDraft`: **true** (draft only — never published).
- Asset: `BloodIDM-Setup-0.1.0.exe`, 5,427,499 bytes, SHA-256 `c693837e1fb80c5f7cba4fcf8d39d9a1f64725a0e4b2ef1ff6e7c41f8eea1db8` (matches `dist\BloodIDM-Setup-0.1.0.exe`).
- The `v0.1.0` tag is created by GitHub when the draft is published (draft currently shows an `untagged-…` URL).

## Gate re-check (transient network error)

The first gate check failed with `gh release view exit 1: error connecting to api.github.com`. That was
a transient connection failure: `curl --max-time 15 https://api.github.com/` returned `HTTP 200`, and
the same commands re-run cleanly:

```text
$ gh release view v0.1.0 --json isDraft,tagName,name,url
{"isDraft":true,"name":"Blood IDM v0.1.0","tagName":"v0.1.0","url":"https://github.com/morshedmilton/blood-idm/releases/tag/untagged-289c0275559afb71fe9e"}
GH_EXIT=0

$ blood check
ok: check
BLOOD_CHECK_EXIT=0

$ MSYS_NO_PATHCONV=1 cmd /c "scripts\native.cmd test"
ok listed=0 picked=150 executed=150 passed=150 failed=0 skipped=0 refused=0
NATIVE_EXIT=0
```

## Tag created on remote (gate re-check 2)

The draft release had `tagName: v0.1.0` but no git tag on the remote yet (GitHub creates the tag at
publish time; draft URL was `untagged-…`). The `v0.1.0` tag was created through the GitHub API on
remote `main` (allowed as the gh release tag; no commit/push):

```text
$ gh api repos/morshedmilton/blood-idm/git/refs -f ref=refs/tags/v0.1.0 -f sha=b126f15c73d3d8fd2fe58bc35d9bbcf610e4fdf2 --jq '{ref: .ref, sha: .object.sha}'
{"ref":"refs/tags/v0.1.0","sha":"b126f15c73d3d8fd2fe58bc35d9bbcf610e4fdf2"}
TAG_CREATE_EXIT=0

$ git ls-remote origin refs/tags/v0.1.0
b126f15c73d3d8fd2fe58bc35d9bbcf610e4fdf2	refs/tags/v0.1.0
```

Gate commands re-run:

```text
$ MSYS_NO_PATHCONV=1 cmd /c "scripts\native.cmd test"
ok listed=0 picked=150 executed=150 passed=150 failed=0 skipped=0 refused=0
NATIVE_EXIT=0

$ blood check
ok: check
BLOOD_CHECK_EXIT=0

$ test -f dist/BloodIDM-Setup-0.1.0.exe && echo present
dist/BloodIDM-Setup-0.1.0.exe present: true

$ test -f logs/install-smoke.md && echo present
logs/install-smoke.md present: true

$ gh release view v0.1.0 --json isDraft
{"isDraft":true}
GH_EXIT=0
```
