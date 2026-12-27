# Extension distribution — $0 plan (single source of truth)

Status: decided 2026-12-27. **No Chrome Web Store developer fee.** The old plan (CWS $5 fee + submit;
AMO submit) is retired — ignore any leftover CWS instruction elsewhere in the repo.

## Channels

| Browser | Channel | Cost | Required? | Updates | Guide |
|---|---|---|---|---|---|
| Firefox | AMO (addons.mozilla.org) listed submission — reviewed and signed by Mozilla | $0 | **Mandatory** | Automatic through AMO | [`firefox.md`](firefox.md) |
| Microsoft Edge | Edge Add-ons submission — same Chromium extension build | $0 | **Mandatory** | Through the Edge Add-ons listing | [`edge.md`](edge.md) |
| Chrome, Brave, Vivaldi | Extension zip attached to the GitHub Release, installed with **Load unpacked** | $0 | Manual install (no store listing) | User downloads the newer zip and reloads | [`chrome.md`](chrome.md) |

Edge runs the same Chromium MV3 package as Chrome: the build script (`ext/scripts/build.mjs`)
produces only `ext/dist/chrome` and `ext/dist/firefox`. There is no separate Edge build directory;
zip the contents of `ext/dist/chrome` (with `manifest.json` at the zip root) for Edge.

## Build inputs

```bat
node ext\scripts\build.mjs
```

Output: `ext\dist\chrome` (Chrome/Brave/Vivaldi + Edge store upload) and `ext\dist\firefox` (AMO).
The repository has no automated zip or release-upload script for the extension; packaging and
attaching are owner manual steps (see [`owner-actions.md`](owner-actions.md)).

## Open gaps — verify before claiming anything works or is live

These are verified facts about the repository as of this writing; do not invent store URLs or
store requirements that are not listed here.

- **Privacy policy URL**: not written or hosted yet. Both stores ask for it.
- **Store screenshots**: not produced yet.
- **Version alignment**: `ext/src/manifest.json` says `1.0.0` while the project release is
  `v0.2.0`. Decide the extension version before uploading / zipping.
- **Firefox add-on ID** is the permanent PK-1 ID `{bd2f9483-8522-42f4-a849-9ae97a8a22d8}` (also in the native messaging host manifest and `nmh/caller.blood`). Keep `allowed_extensions` in sync if it ever changes.
- **Edge native messaging host**: `nmh/manifests/registry.json` and `installer/bloodidm.iss` register
  the host only for Chrome and Firefox. There is no Edge host manifest entry or Edge registry key yet.
  Edge takeover needs an engineering change before it can work; the Edge store listing is independent
  of that gap. Do not claim Edge works until the real-browser matrix says so.
- **Chromium unpacked extension ID**: the host manifest `allowed_origins` is still the placeholder
  ID. For end users loading an unpacked build, the extension ID / host allowlist has to be settled
  by the PK gate (e.g. a fixed manifest key or a per-user registration step). Docs do not solve this.
- **Real store URLs** for AMO and Edge Add-ons do not exist yet. Leave them as placeholders until
  the owner submits and copies the live URL back into these docs.
- **Store forms can change** (field limits, required declarations, fees). Check the current AMO and
  Partner Center dashboards at submission time; the plan assumes $0 for both.

## Files

- `README.md` — this plan: the single source of truth for distribution decisions.
- `firefox.md` — AMO listing copy, permission reasons, reviewer notes.
- `edge.md` — Edge Add-ons listing copy, permission reasons, reviewer notes.
- `chrome.md` — Chromium GitHub Release zip + Load unpacked guide (Chrome / Brave / Vivaldi).
- `owner-actions.md` — owner-only manual actions (submissions, publishing, real IDs/URLs); never
  automated and not done yet.
