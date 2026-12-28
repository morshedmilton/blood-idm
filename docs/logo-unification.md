# Logo unification (v0.4.0, T3)

One logo everywhere: the **owner-supplied in-app artwork** (red blood drop with a
white heartbeat line over a blue/green globe and a red/white orbital ribbon).

## 1. Decision and provenance

Owner order (v0.4 prompt, verbatim): "blood idm application er moddho je ekta icon
ase oitai main. desktop icon jeta oita na kintu." (the icon inside the Blood IDM
app is THE main logo; the desktop icon is not it). Owner also said the README logo
had been changed to a different mark.

What the app actually ships (inspected, not assumed):

- `ui/index.html` favicon/sidebar and `ui/js/app.js` hero/About load
  `ui/assets/logo-32.png`, `logo-512.png`, `logo-128.png`, `favicon.png`, `icon.ico`.
- `ui/assets/logo-1024.png` (1024x1024 RGBA) was added in commit `8178e3e`
  ("add owner logo png set and multi-size icon for all ui sizes") and derived from the
  owner file `blood_idm_original_style_8k-Photoroom.png` (2400x2400 RGBA, kept outside
  the repo). Colour check: 233,131 red pixels + 169,937 blue pixels (globe + blood drop).
- `ui/shell/BloodIDM.Shell.csproj` sets `ApplicationIcon` and an embedded tray resource
  from `..\assets\icon.ico` = `ui/assets/icon.ico` (same owner logo).
- Existing real app screenshots (`docs/screenshots/ui-dashboard.png` etc.) show the
  same globe + blood-drop mark inside the app.

What was wrong: the v0.3 brand set in `assets/logo/` was generated on 2026-12-28 by
`build_icons.py` from a *team* design brief (`blood_idm_v0.3_public_launch_prompt.md`
line 78: "Design the Blood IDM logo: a blood drop (no globe)") - not from the owner
logo. Its banner (`assets/logo/banner-1280x640.png`, used by README line 2) and its
`bloodidm.ico` (v0.3 installer/desktop/Start Menu icon) therefore showed a different
mark. The "no globe" wording was the v0.3 brief, not an owner instruction; the owner
approved and supplied the globe + blood-drop artwork. Lead confirmed this reading
(v0.4 T3 message).

Canonical master: **`assets/logo/bloodidm-master.png`** = byte-for-byte copy of the
original `ui/assets/logo-1024.png` (SHA-256
`0444de1e6628a6bce952a137e7300eb96d9dbc35bd98ff07d915d017a0ab534c`).

## 2. Single source, all surfaces derived

`assets/logo/build_icons.py` reads only the master and writes every surface below
(Lanczos downscale). No surface is hand-edited.

| Surface | Files (all derived from master) | Status |
|---|---|---|
| Canonical master | `assets/logo/bloodidm-master.png` (1024 RGBA) | done, committed |
| App-mark PNGs 16..1024 | `assets/logo/icon-{16,24,32,48,64,128,256,512,1024}.png` | done |
| Favicon PNGs | `assets/logo/favicon-{16,24,32,48,64}.png` | done |
| Installer/desktop/Start/taskbar/tray ICO | `assets/logo/bloodidm.ico` (16/24/32/48/64/128/256) | done; rebuild exe/installer to embed the new files |
| Web UI favicon ICO | `assets/logo/favicon.ico` (16/24/32/48/64) | done |
| README hero + social card | `assets/logo/banner-1280x640.png`, `banner-light-1280x640.png` | done; README path unchanged |
| In-app UI (sidebar/hero/About/favicon) | `ui/assets/logo-{16..1024}.png`, `favicon.png`, `favicon.ico`, `icon.ico` | done, byte-identical copies |
| App exe/tray icon | `ui/assets/icon.ico` via `ui/shell/BloodIDM.Shell.csproj` | file fixed; shell exe must be rebuilt by size-team |
| Installer icon + shortcuts | `installer/bloodidm-v03.iss` uses `..\assets\logo\bloodidm.ico`; `installer/bloodidm.iss` uses `..\ui\assets\icon.ico` | both paths now canonical; v0.4 installer must keep using them |
| Extension source icons | `ext/src/icons/icon-{16,32,48,128,256}.png` | done |
| Extension built icons | `ext/dist/chrome/icons/*`, `ext/dist/firefox/icons/*` | done; extension zips must be rebuilt by ext-team |
| Store listing logo | `docs/store-listing/edge.md` points to `ext/dist/chrome/icons/icon-128.png` | now canonical via dist copy |

Removed (old generated no-globe mark, not owner artwork): `assets/logo/bloodidm.svg`,
`assets/logo/bloodidm-light.svg`, `assets/logo/favicon.svg`,
`assets/logo/icon-light-{256,512,1024}.png`, `assets/logo/logo-4k.png`,
`assets/logo/logo-4k-light.png`, `ui/assets/logo.svg`, `ui/assets/logo-wordmark.svg`,
`ui/assets/favicon.svg`.

Notes:

- `docs/specs/FRD.md` / `docs/specs/ui-spec.md` still mention the three original SVG
  logos; those lines are historical spec text and do not refer to shipped files anymore.
- `ui/assets/LOGO.md` and `assets/logo/README.md` rewritten for the canonical system.
- The unrelated `C:\Users\morsh\Downloads\blood_idm_logo_pack` (earlier globe render) was
  not used; the exact in-app file is the master, per lead decision.
- `docs/screenshots/logo-before-v03-banner.png` is the old v0.3 README banner kept only
  as before/after proof.

## 3. Verification (commands actually run)

```sh
python assets/logo/build_icons.py
python assets/logo/verify_assets.py
```

`verify_assets.py` checks: master 1024x1024 RGBA; every `icon-*.png` and
`favicon-*.png` pixel-equal to the master downscale for its size; every ICO frame
pixel-equal; `ui/assets` and `ext` copies byte-identical; banners 1280x640 and
carrying the canonical mark colours; master colour signature (red + blue). Result:

```
ok icon 16..1024
ok favicon png 16..64
ok bloodidm.ico frames [16, 24, 32, 48, 64, 128, 256]
ok favicon.ico frames [16, 24, 32, 48, 64]
ok ui/assets copies byte-identical
ok ext src/icons
ok ext dist/chrome/icons
ok ext dist/firefox/icons
ok banner-1280x640.png (1280, 640) red px 35274 blue px 23130
ok banner-light-1280x640.png (1280, 640) red px 38827 blue px 21746
master colour signature ok: red 233131 blue 169937
proof montage: docs/screenshots/logo-proof.png
master sha256: 0444de1e6628a6bce952a137e7300eb96d9dbc35bd98ff07d915d017a0ab534c
ALL CHECKS PASS
```

Key hashes (SHA-256):

| File | SHA-256 |
|---|---|
| `assets/logo/bloodidm-master.png`, `assets/logo/icon-1024.png`, `ui/assets/logo-1024.png` | `0444de1e6628a6bce952a137e7300eb96d9dbc35bd98ff07d915d017a0ab534c` |
| `assets/logo/bloodidm.ico`, `ui/assets/icon.ico` | `e9d30993eb4ef71f461094cda86fc6301acab34a5af3fd8a8155d16abbbd6fa7` |
| `assets/logo/favicon.ico`, `ui/assets/favicon.ico` | `d14fbf0390db0311d3f7442767701b26b3bb29905ad8f594fd9271609caa079a` |
| `assets/logo/banner-1280x640.png` | `32267476434cf9c74d25fd1e4413c7da4f8c5172bf8d47ca41a0c3a4ca1be4b7` |
| `assets/logo/banner-light-1280x640.png` | `adbfa45ac92f5adacf2e0597e14f678d534ea0592c1c8a209d7308193a66d34a` |
| `assets/logo/icon-128.png`, `ui/assets/logo-128.png`, `ext/src/icons/icon-128.png` | `a9feb39df61ad562d85b70774980e49bff9d9d21b5d50f09974d78d2a84448dd` |

## 4. Side-by-side proof

![Logo proof](screenshots/logo-proof.png)

The montage is generated by `verify_assets.py` from the real files on disk:
canonical master + derived sizes, README hero banner, in-app sidebar (crop of the real
app screenshot), extension icon, favicon, all `bloodidm.ico` frames, and before/after
README banners.

## 5. Remaining wiring (owned by other teams)

1. **size-team**: rebuild `BloodIDM-Shell.exe` (embeds `ui/assets/icon.ico` as exe and
   tray icon) and the v0.4 installer; `SetupIconFile`, `UninstallDisplayIcon` and the
   desktop/Start Menu shortcuts must use `assets/logo/bloodidm.ico` (or the identical
   `ui/assets/icon.ico`). The canonical files are already in place at those paths.
2. **ext-team**: rebuild extension zips (`node ext/scripts/build.mjs`) so the packaged
   `icons/icon-*.png` and store zips carry the canonical icons; do not overwrite
   `ext/src/icons/*` with other images.
3. **readme-team**: keep the hero image path `assets/logo/banner-1280x640.png` (already
   canonical); do not use other logo files. No README text was changed by logo-team.
4. **release-team**: GitHub social preview can use `assets/logo/banner-1280x640.png`;
   store listing uses `ext/dist/chrome/icons/icon-128.png`.
