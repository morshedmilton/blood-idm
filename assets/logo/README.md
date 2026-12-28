# Blood IDM brand assets

Canonical logo: the **owner-supplied in-app artwork** — a red blood drop with a
white heartbeat line over a blue/green globe and a red/white orbital ribbon.
Source of truth: `bloodidm-master.png` (1024x1024 RGBA), a byte-for-byte copy of
`ui/assets/logo-1024.png` (committed in `8178e3e`; derived from the owner file
`blood_idm_original_style_8k-Photoroom.png`).

Every PNG, ICO frame, favicon, banner/card and app/extension icon is a Lanczos
downscale of that one master. Never hand-edit a derived size.

## Files

| File | Size | Use |
|---|---|---|
| `bloodidm-master.png` | 1024x1024 RGBA | Canonical source; never edit |
| `icon-16.png` ... `icon-1024.png` | 16/24/32/48/64/128/256/512/1024 px | App-mark PNGs (dark/light surfaces) |
| `favicon-16.png` ... `favicon-64.png` | 16/24/32/48/64 px | Browser favicon PNGs |
| `favicon.ico` | 16/24/32/48/64 frames | Web UI favicon |
| `bloodidm.ico` | 16/24/32/48/64/128/256 frames | Installer, desktop, Start Menu, taskbar, tray, exe icon |
| `banner-1280x640.png` | 1280x640 PNG | README hero / social card (dark) |
| `banner-light-1280x640.png` | 1280x640 PNG | README hero / social card (light) |
| `build_icons.py` | script | Regenerates everything from the master |
| `verify_assets.py` | script | Verifies pixels/frames/copies + writes `docs/screenshots/logo-proof.png` |

`build_icons.py` also writes byte-identical copies to `ui/assets/`
(`logo-<size>.png`, `favicon.png`, `favicon.ico`, `icon.ico`) and to the extension
icon folders (`ext/src/icons`, `ext/dist/chrome/icons`, `ext/dist/firefox/icons`).

## Rebuild

```sh
python assets/logo/build_icons.py
python assets/logo/verify_assets.py
```

The old v0.3 "blood drop, no globe" marks (`bloodidm.svg`, `bloodidm-light.svg`,
`favicon.svg`, `icon-light-*`, `logo-4k*`) were generated from a team design brief,
not from the owner logo, and were removed in v0.4. See `docs/logo-unification.md`.
