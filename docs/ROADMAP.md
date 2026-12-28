# Blood IDM — roadmap (unscoped work)

Items from the beast-mode parity hunt (docs/idm-parity-matrix.md) and the v0.4 addendum that are
NOT implemented in this phase. Priority order for future phases; each respects the < 11.98 MB
installer cap. Owner/lead assigns; nothing here blocks v0.4.0.

## P1 — high impact, small

| Item | Why | Sketch |
|---|---|---|
| Clipboard monitor | IDM parity; owner-listed high-impact | popup toggle + background clipboard read on focus; handoffAllowed + extension guard before download.add |
| TLS 1.2 | KNOWN-LIMITATIONS top gap; many real servers still 1.2 | needs pkg/tls upgrade (external) — track upstream |
| download.add 'folder' error (IH-003) | misleading E_INTERNAL for third-party callers | one-line param fix in engine/api/params.blood |
| Edge key in nmh/manifests/registry.json (IH-004) | contract under-reals installer | add Edge HKCU/HKLM rows |

## P2 — medium

| Item | Why | Sketch |
|---|---|---|
| HLS/DASH muxing (enables true 4K) | owner T1c 4K requirement; engine has no muxer | vendored minimal mp4 muxer or engine-side segment merge; honest fallback until then |
| Proxy support (HTTP CONNECT + env vars) | KNOWN-LIMITATIONS; corporate users | engine proxy setting + CONNECT path |
| Site grabber depth (IDM grabber.chm class) | deeper crawling beyond one page | bounded same-origin crawl with robots respect |
| File-type association / double-click integration | IDM idmftype parity | Windows shell association + protocol handler |
| Broader browser list (Opera/Brave/Vivaldi NMH registration) | README claims Chromium browsers | installer writes their NativeMessagingHosts keys too |

## P3 — later / owner-dependent

- TLS session resumption / 0-RTT, HTTP/2 (needs pkg/tls).
- FTP (protocol outside HTTP core).
- Code signing (owner option, removes SmartScreen warning).
- Store listings: Firefox AMO, Edge Add-ons, optional Chrome Web Store $5 (owner logins).
- FDM comparison rows (installer blocked by tool auto-review; needs install approval).

## Hygiene (from ISSUE-HUNT IH-005)

- Delete literal %SystemDrive%/ tree, .wg-tmp-test*/, .workflow/, ext/fixtures/,
  tests/fixtures/tester-v04/run, nmh/_spawn_probe.blood (lead approval; audit will not delete).
- .gitignore: add tests/fixtures/tester-v04/run/, .wg-tmp-test*/, %SystemDrive%/.