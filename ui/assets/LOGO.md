# Blood IDM — Logo System

Original brand assets for Blood IDM. Nothing here is traced, copied, or derived from
Internet Download Manager (Tonec) logos, icons, or artwork.

| File | Purpose | Canvas |
|---|---|---|
| `logo.svg` | Primary app mark / icon | `256 × 256` |
| `logo-wordmark.svg` | Horizontal lockup: mark + “Blood IDM” | `824 × 200` |
| `favicon.svg` | Simplified small-size mark (browser tabs, 16–32 px) | `32 × 32` |
| `LOGO.md` | This guide | — |

All three SVGs are pure vector: no raster images, no embedded fonts, no external
references. The wordmark lettering is drawn as geometric stroked paths, not `<text>`.

---

## 1. Concept

A crimson blood drop falls toward a glass catch tray. The drop is hollowed by a bold
downward download arrow, so one silhouette reads as both “blood” and “download”.
The dark glass tile, soft crimson glow, and pale shoulder highlight connect the mark
to Blood IDM’s glassmorphism UI.

- **Drop** = the “Blood” half: organic, warm, unmistakably red.
- **Arrow** = the “IDM” half: direct, technical, action-oriented.
- **Tray** = the landing point; completes the download metaphor and balances the tip.
- **Glass** = bevel rim, top sheen, shoulder streak, and frosted tray.

The mark is deliberately built from three primitives (drop, arrow, tray) so it stays
recognizable at 32 px and in a browser tab.

---

## 2. Palette

Core brand colours:

| Token | Hex | Use |
|---|---|---|
| Deep Crimson | `#C1121F` | Drop base, “IDM” lettering base, glow depth |
| Blood Red | `#E5383B` | Drop body, glow core, “IDM” lettering mid |
| Hot Highlight | `#FF6B6E` | Drop crown, “IDM” lettering top |
| Glass Blush | `#FFD9DA` | Tray right stop, drop rim reflection |
| Glass Rose | `#FFB3B5` | Tray left stop |
| Crown White | `#FFFFFF` | Glass sheen, highlight, tray centre, “BLOOD” top |
| Mist | `#F0CFD2` | “BLOOD” lettering base |
| Ink 900 | `#07080C` | Tile shadow corner |
| Ink 800 | `#101218` | Tile mid tone |
| Ink 700 | `#1C1E29` | Tile light corner |
| Cutout Wine | `#1E0D13` → `#0A070C` | Dark face inside the arrow (keeps the cutout crisp over the glow) |

Alpha is used only for glass and light: white sheen `0.18 → 0`, tile rim white
`0.38 → 0.07 → 0.16`, shoulder highlight white `0.55`, drop shadow black `0.38`.

Rules:

- `#C1121F` and `#E5383B` carry the identity; do not shift them toward orange or pink.
- `#FF6B6E` is a light-facing accent only. Never flood the drop or text with it.
- The arrow must always resolve darker than the drop around it.

---

## 3. Construction grid

### 3.1 Primary mark (`logo.svg`, 256-unit master)

| Element | Geometry |
|---|---|
| Canvas | `256 × 256` |
| Tile | `x=4, y=4, w=248, h=248, rx=58` (4-unit inset, 23% corner radius) |
| Glow | radial circle at `(128, 132)`, `r=120`, clipped to tile |
| Top sheen | ellipse at `(128, 4)`, `rx=132, ry=62`, clipped to tile |
| Drop | tip `(128, 28)`; widest points `x=74 / x=182` at `y≈140`; bottom `(128, 192)`; size `108 × 164` |
| Arrow shaft | `x=115…141` (26 wide), top `y=84`, runs to `y=130`, 6-unit corner radius at top |
| Arrowhead | spans `x=90…166` (76 wide) at `y=130`; tip `(128, 170)` |
| Arrow inset | 15 units of crimson at each side of the head top; 22 units below the tip |
| Shoulder highlight | arc `(97,120) → (114,77)`, 5.5-unit round stroke, white 55% |
| Catch tray | U-path centreline `x=78…178`, top `y=204`, base `y=220`, stroke 13, round caps/joins |
| Drop shadow | ellipse `(128, 199)`, `rx=44, ry=7`, black 38% |
| Tile rim | 2-unit gradient stroke on the tile edge |

Vertical rhythm: 24-unit breathing room above the drop tip (`28 − 4`), 25.5 units
below the tray (`252 − 226.5`). Horizontal margins are effectively equal because the
drop and tray are centred on `x=128`.

### 3.2 Horizontal lockup (`logo-wordmark.svg`, 824 × 200)

- Mark: the full 256 master scaled to `0.625` (a 160-unit canvas; tile is 155 units) and placed at `(10, 20)`.
- Wordmark cap height: `84` units (centreline top `y=58`, baseline `y=142`);
  stroke weight `15`; round caps and joins; vertical centre `y=100`, matching the mark.
- “BLOOD”: drawn in the light glass gradient `#FFFFFF → #F0CFD2`.
- “IDM”: drawn in the crimson gradient `#FF6B6E → #E5383B → #C1121F`.
- Letter order and visible column runs (measured in the 824-wide render):
  `B 198–261`, `L 272–321`, `O 333–398`, `O 413–478`, `D 494–559`,
  gap, `I 596–611`, `D 627–692`, `M 703–794`.
- Word gap is 36 units; gaps between letters are 10–15 units.
- Right and left safe margins come from the 824 × 200 viewBox itself (clear space
  is additional, see §4).

Do not retype the wordmark with a system font. If the lockup needs a different
arrangement, scale the existing SVG; do not rebuild the letters.

### 3.3 Favicon (`favicon.svg`, 32 × 32)

A dedicated redraw, not a blind shrink:

- Tile: `31 × 31` at `(0.5, 0.5)`, `rx=7.5`, 1-unit rim.
- Drop: tip `(16, 3.2)`, widest `x=9.7…22.3`, bottom `y=22.7`.
- Arrow: shaft `14.4…17.6`, head `11.7…20.3`, tip `(16, 20.2)` — cut out with
  `evenodd`, because the favicon tile has no glow behind it.
- Tray: U-path centreline `x=9.6…22.4`, base `y=26.4`, stroke `2.1`, pale `#FFE0E1`.
- Glow, sheen, drop shadow, and shoulder highlight are removed for clarity.

---

## 4. Clear space and minimum sizes

**Clear space (X)** = 25% of the artwork’s height on every side.

| Asset | Clear space | Minimum size | Preferred |
|---|---|---|---|
| `logo.svg` | 64 px when drawn at 256 px (25% of height) | 24 px square | 32–512 px |
| `logo-wordmark.svg` | 50 px when drawn 200 px tall (25% of height) | 280 px wide (~68 px tall) on screen; 30 mm wide in print | 420 px+ wide |
| `favicon.svg` | 8 px when drawn at 32 px (25% of height) | 16 px square | 32 px square |

- Keep other logos, text, icons, and the edge of a container outside the clear-space
  box. Background glow/blur may extend behind it, but content must not.
- Below 24 px, switch from `logo.svg` to `favicon.svg`. Below 280 px lockup width,
  use the mark alone.
- Never crop the tile or place the mark so close to a rounded container edge that
  its own corner radius visually merges with the container.

---

## 5. Usage rules

### Do

- Use the SVGs directly at their native aspect ratio (`logo.svg` 1:1,
  `logo-wordmark.svg` 824:200, `favicon.svg` 1:1).
- Place the assets on Ink 900–Ink 700 dark glass surfaces (`#07080C`–`#1C1E29`).
  A faint blurred crimson/dark backdrop behind a card is fine.
- On photos or busy backgrounds, put a dark glass scrim (for example `#0B0C10` at
  80% opacity) behind the lockup first.
- Use `favicon.svg` for browser tabs and small app surfaces:
  `<link rel="icon" type="image/svg+xml" href="assets/favicon.svg">`.
- Give meaningful alt text: `alt="Blood IDM"`. If the logo is purely decorative
  next to an existing “Blood IDM” heading, mark it `aria-hidden="true"`.
- Use the icon alone for app tiles, avatars, and compact headers; use the lockup
  when the brand name should be read in one glance.

### Don’t

- Don’t place the wordmark on white, light grey, pale glass, or mid-red backgrounds.
  The light “BLOOD” lettering needs a dark field.
- Don’t put the mark on saturated crimson or busy red imagery; the drop loses its
  silhouette. Use a dark scrim or a dark surface instead.
- Don’t recolor the drop, arrow, tray, or lettering; don’t swap the crimson and
  white wordmark treatments.
- Don’t stretch, squash, rotate, skew, outline, bevel, or add an outer glow/drop
  shadow to sell the logo. The tile already carries its own subtle depth.
- Don’t remove the arrow, tray, shoulder highlight, or glass rim to “simplify” the
  mark. For tiny sizes, use `favicon.svg` as supplied.
- Don’t separate the tray and use it as a standalone download icon, or use the drop
  without the arrow — the fused read is the identity.
- Don’t recreate the lettering with a font, and don’t add another wordmark style
  beside this one.
- Don’t use Internet Download Manager marks, or anything confusingly similar, and
  don’t imply partnership or endorsement by Tonec / Internet Download Manager.
- Don’t animate morphs that break the geometry (for example, spinning the drop).
  Gentle glow/sheen pulses or a short arrow nudge on hover are acceptable.

---

## 6. Files at a glance

```
ui/assets/
  logo.svg            primary mark, 256 × 256, pure vector
  logo-wordmark.svg   horizontal lockup, 824 × 200, lettering drawn as paths
  favicon.svg         simplified 32 × 32 mark
  LOGO.md             this guide
```

The mark is intentionally compact to draw and cheap to ship: three simple vector
groups (tile + drop/arrow + tray), gradients instead of filters, and no raster
fallbacks.

---

## Brand source (updated 2026-12-26)

The brand mark is now the original artwork supplied by the project owner:

- Source file: `blood_idm_original_style_8k-Photoroom.png` (owner-supplied source; kept outside the repo)
  (2400×2400, RGBA PNG, 6.96 MB — lossless original, kept outside the repo).
- All sizes below are derived from that single source with a high-quality
  Lanczos downscale and saved as **lossless PNG** (no JPEG, no re-encode
  artifacts):

| File | Size | Used for |
|---|---|---|
| `logo-16.png` … `logo-1024.png` | 16/24/32/48/64/128/256/512/1024 px | any UI size (sidebar 32, hero 512, …) |
| `favicon.png` | 32 px | browser favicon |
| `icon.ico` | 16/24/32/48/64/128/256 px (PNG frames) | Windows taskbar, desktop, tray, exe icon |

- To re-derive any future size: resize the source with Lanczos and save as
  PNG (`compress_level=9`); never round-trip through a lossy format.
- The earlier SVG marks (`logo.svg`, `logo-wordmark.svg`, `favicon.svg`) are
  superseded and kept only for reference; UI code must reference the PNG/ICO
  set above.
