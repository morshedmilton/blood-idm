"""Build every Blood IDM logo surface from ONE canonical master.

Master: assets/logo/bloodidm-master.png (1024x1024 RGBA). It is a byte-for-byte
copy of the owner-supplied in-app logo (ui/assets/logo-1024.png, commit 8178e3e).
Every PNG, ICO frame, favicon, banner/card and app/extension icon below is a
Lanczos downscale of that single file. Never hand-edit a derived size.

Run: python assets/logo/build_icons.py
"""
from pathlib import Path
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parents[1]
MASTER = ROOT / "bloodidm-master.png"
SIZES = (16, 24, 32, 48, 64, 128, 256, 512, 1024)
ICO_SIZES = (16, 24, 32, 48, 64, 128, 256)
FAVICON_ICO_SIZES = (16, 24, 32, 48, 64)
EXT_SIZES = (16, 32, 48, 128, 256)


def derive(master, width):
    """Lanczos downscale from the canonical master (or an exact copy at master size)."""
    if width == master.width:
        return master.copy()
    return master.resize((width, width), Image.Resampling.LANCZOS)


def save_ico(path, master, sizes):
    """Multi-frame ICO; each frame is independently derived from the master."""
    frames = {w: derive(master, w) for w in sizes}
    largest = frames[max(sizes)]
    rest = [frames[w] for w in sorted(sizes) if w != max(sizes)]
    largest.save(path, format="ICO", append_images=rest)


def gradient(w, h, c0, c1):
    t = (np.linspace(0, 1, w, dtype=np.float32)[None, :] * 0.75 +
         np.linspace(0, 1, h, dtype=np.float32)[:, None] * 0.25)
    c0 = np.array(c0, dtype=np.float32)
    c1 = np.array(c1, dtype=np.float32)
    return Image.fromarray((c0 + (c1 - c0) * t[:, :, None]).astype(np.uint8), "RGB")


def radial_alpha(w, h, cx, cy, radius, strength):
    xs = np.arange(w, dtype=np.float32)[None, :] - cx
    ys = np.arange(h, dtype=np.float32)[:, None] - cy
    a = np.clip(1.0 - (xs * xs + ys * ys) / (radius * radius), 0.0, 1.0)
    return (a * a * strength * 255).astype(np.uint8)


def render_banner(master, light=False):
    """README hero / social card (1280x640) built around the canonical master."""
    W, H = 1280, 640
    base = gradient(W, H, (247, 244, 241) if light else (22, 25, 36),
                    (233, 227, 221) if light else (8, 9, 14)).convert("RGBA")
    glow = radial_alpha(W, H, 270, 320, 470, 0.10 if light else 0.42)
    base.paste((229, 56, 59), (0, 0), Image.fromarray(glow, "L"))
    icon = derive(master, 300)
    base.alpha_composite(icon, (120, 170))
    fonts = Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts"
    fb = ImageFont.truetype(str(fonts / "arialbd.ttf"), 112)
    fs = ImageFont.truetype(str(fonts / "arial.ttf"), 31)
    ft = ImageFont.truetype(str(fonts / "arialbd.ttf"), 20)
    draw = ImageDraw.Draw(base)
    title_col = (26, 13, 16, 255) if light else (245, 246, 248, 255)
    accent = (170, 16, 30, 255) if light else (255, 107, 110, 255)
    sub_col = (94, 68, 72, 255) if light else (176, 184, 198, 255)
    tag_col = (139, 24, 36, 255) if light else (255, 179, 181, 255)
    x0 = 470
    draw.text((x0, 196), "Blood", font=fb, fill=title_col)
    w_b = draw.textlength("Blood ", font=fb)
    draw.text((x0 + w_b, 196), "IDM", font=fb, fill=accent)
    draw.rectangle((x0 + 4, 322, x0 + 4 + 72, 322 + 5), fill=accent)
    draw.text((x0 + 4, 340), "Open-source download manager", font=fs, fill=sub_col)
    draw.text((x0 + 4, 392), "100% Blood core  \u00b7  Windows  \u00b7  Apache-2.0", font=ft, fill=tag_col)
    return base.convert("RGB")


def main():
    master = Image.open(MASTER).convert("RGBA")
    assert master.size == (1024, 1024), f"master must be 1024x1024, got {master.size}"

    # assets/logo PNGs (app icon sizes) + favicon PNGs; the 1024 file is the master bytes verbatim
    for w in SIZES:
        if w == master.width:
            (ROOT / f"icon-{w}.png").write_bytes(MASTER.read_bytes())
        else:
            derive(master, w).save(ROOT / f"icon-{w}.png", optimize=True)
    for w in (16, 24, 32, 48, 64):
        derive(master, w).save(ROOT / f"favicon-{w}.png", optimize=True)

    # Multi-frame ICOs
    save_ico(ROOT / "bloodidm.ico", master, ICO_SIZES)
    save_ico(ROOT / "favicon.ico", master, FAVICON_ICO_SIZES)

    # README hero + light variant (same geometry, light background)
    render_banner(master, False).save(ROOT / "banner-1280x640.png", optimize=True)
    render_banner(master, True).save(ROOT / "banner-light-1280x640.png", optimize=True)

    # Web UI: same derived files, byte-for-byte
    ui = REPO / "ui" / "assets"
    if ui.is_dir():
        for w in SIZES:
            (ui / f"logo-{w}.png").write_bytes((ROOT / f"icon-{w}.png").read_bytes())
        (ui / "favicon.png").write_bytes((ROOT / "favicon-32.png").read_bytes())
        (ui / "favicon.ico").write_bytes((ROOT / "favicon.ico").read_bytes())
        (ui / "icon.ico").write_bytes((ROOT / "bloodidm.ico").read_bytes())

    # Browser extension icons (source + built copies used by ext/scripts/build.mjs)
    ext_dirs = [REPO / "ext" / "src" / "icons",
                REPO / "ext" / "dist" / "chrome" / "icons",
                REPO / "ext" / "dist" / "firefox" / "icons"]
    for d in ext_dirs:
        if d.is_dir():
            for w in EXT_SIZES:
                (d / f"icon-{w}.png").write_bytes((ROOT / f"icon-{w}.png").read_bytes())

    print("generated all logo surfaces from", MASTER)


if __name__ == "__main__":
    main()
