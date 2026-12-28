# Blood IDM - Logo System

The brand mark is the **owner-supplied in-app artwork**: a red blood drop with a
white heartbeat line over a blue/green globe and a red/white orbital ribbon.
It was supplied by the project owner (`blood_idm_original_style_8k-Photoroom.png`,
2400x2400 RGBA) and added to the app in commit `8178e3e`.

## Source of truth

`assets/logo/bloodidm-master.png` (1024x1024 RGBA) is a byte-for-byte copy of
`ui/assets/logo-1024.png`. Every UI file below is a Lanczos downscale of that
master and is byte-identical to its `assets/logo/icon-<size>.png` counterpart:

| File | Canvas | Use |
|---|---|---|
| `logo-16.png` ... `logo-1024.png` | 16/24/32/48/64/128/256/512/1024 | UI mark (sidebar 32, hero 512, About 128) |
| `favicon.png` | 32x32 | Browser favicon |
| `favicon.ico` | 16/24/32/48/64 frames | Browser favicon (.ico) |
| `icon.ico` | 16/24/32/48/64/128/256 frames | App exe / window / taskbar / installer icon |

## Rules

- Use the PNG/ICO set above at its native aspect ratio (1:1). Never redraw or retype the mark.
- Do not ship a second logo or an alternate "no globe" mark; the master above is the only logo.
- The wordmark is plain text next to the mark (no separate wordmark SVG).
- Rebuild any size from the master with `python assets/logo/build_icons.py`;
  verify with `python assets/logo/verify_assets.py` (writes `docs/screenshots/logo-proof.png`).
- Full provenance and integration map: `docs/logo-unification.md`.
