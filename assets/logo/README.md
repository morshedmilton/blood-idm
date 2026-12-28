# Blood IDM brand assets

Official mark: a **blood drop with a download arrow cut out of it** — no globe, no borrowed IDM artwork. Blood-red theme: `#E5383B` (primary), `#FF8083` (highlight), `#A40D1A` (deep), dark tile `#10121A` → `#07080D`.

## Files

| File | Size | Use |
|---|---|---|
| `bloodidm.svg` / `bloodidm-light.svg` | vector | Master logo (dark tile / light tile) |
| `favicon.svg` | vector | Simplified red-tile mark for small sizes |
| `favicon-16.png`, `favicon-24.png`, `favicon-32.png`, `favicon-48.png`, `favicon-64.png` | PNG | Browser favicon / small UI |
| `favicon.ico` | 16/24/32/48 multi-size ICO | Web UI favicon (`ui/assets/favicon.ico`) |
| `icon-256.png`, `icon-512.png`, `icon-1024.png` | PNG | Windows app icon (dark tile) |
| `icon-light-256.png`, `icon-light-512.png`, `icon-light-1024.png` | PNG | Light theme variant |
| `logo-4k.png`, `logo-4k-light.png` | 3840×3840 PNG | 4K master renders |
| `bloodidm.ico` | 16/24/32/48/64/128/256 ICO | Installer + taskbar icon (`SetupIconFile`) |
| `banner-1280x640.png` | 1280×640 PNG | Release / social banner (dark) |
| `banner-light-1280x640.png` | 1280×640 PNG | Release / social banner (light) |

## Design rules

- Small sizes (16–64 px) use the red tile + white drop variant so the mark stays readable on both light and dark browser chrome.
- Large sizes use the dark glass tile + red drop with a subtle glow, soft shoulder highlight and rim light.
- The arrow is always a true cut-out in the drop silhouette; never add a globe, wordmark or extra symbol to the icon.

## Rebuild

Requires Python 3 with Pillow and numpy (already present in the dev runtime).

```sh
python assets/logo/build_icons.py
python assets/logo/verify_assets.py
```

`build_icons.py` redraws every PNG, both ICO files and the banners from the geometry constants in the script, and copies `favicon.ico` into `ui/assets/`. `verify_assets.py` checks dimensions, ICO frame sets and the 16 px legibility gate (drop coverage, tile coverage, visible arrow cut-out).
