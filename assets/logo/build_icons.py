"""Generate Blood IDM brand assets (SVG-free raster via Pillow, supersampled)."""
from pathlib import Path
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent

# Design grid is 1024x1024. Keep geometry in one place for SVG parity.
DROP = [
    ((512, 150), (490, 268), (282, 414), (282, 590)),
    ((282, 590), (282, 706), (382, 796), (512, 796)),
    ((512, 796), (642, 796), (742, 706), (742, 590)),
    ((742, 590), (742, 414), (534, 268), (512, 150)),
]
FAV_DROP = [
    ((512, 96), (492, 220), (272, 384), (272, 580)),
    ((272, 580), (272, 712), (372, 820), (512, 820)),
    ((512, 820), (652, 820), (752, 712), (752, 580)),
    ((752, 580), (752, 384), (532, 220), (512, 96)),
]


def bezier(p0, p1, p2, p3, n=160):
    pts = []
    for i in range(n):
        t = i / n
        mt = 1 - t
        x = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
        y = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
        pts.append((x, y))
    return pts


def drop_points(segments):
    pts = []
    for seg in segments:
        pts.extend(bezier(*seg))
    return pts


def arrow_points(cx, shaft_top, shaft_bottom, shaft_w, head_w, tip_y):
    return [
        (cx - shaft_w / 2, shaft_top),
        (cx + shaft_w / 2, shaft_top),
        (cx + shaft_w / 2, shaft_bottom),
        (cx + head_w / 2, shaft_bottom),
        (cx, tip_y),
        (cx - head_w / 2, shaft_bottom),
        (cx - shaft_w / 2, shaft_bottom),
    ]


def scale_pts(pts, k):
    return [(x * k, y * k) for x, y in pts]


def diagonal_gradient(size, stops):
    """stops = [(t, (r,g,b)), ...]; t runs 0..1 along the top-left -> bottom-right diagonal."""
    lut = np.zeros((1024, 3), dtype=np.uint8)
    ts = np.linspace(0, 1, 1024)
    st = np.array([s[0] for s in stops])
    for ch in range(3):
        lut[:, ch] = np.interp(ts, st, [s[1][ch] for s in stops]).astype(np.uint8)
    idx = np.arange(size, dtype=np.uint32)
    t = (idx[:, None] + idx[None, :]) * (1023.0 / (2 * (size - 1)))
    idx2 = t.astype(np.uint16)
    return Image.fromarray(lut[idx2], "RGB")


def radial_alpha(size, cx, cy, radius, strength):
    """Quadratic falloff radial alpha, returns uint8 numpy array."""
    idx = np.arange(size, dtype=np.float32)
    dx = idx[None, :] - cx
    dy = idx[:, None] - cy
    d2 = dx * dx + dy * dy
    a = np.clip(1.0 - d2 / (radius * radius), 0.0, 1.0)
    a = (a * a * strength * 255).astype(np.uint8)
    return a


def render_icon(width, variant="dark"):
    # Supersample: small icons get 8x, big ones 4x (capped to keep memory sane).
    if width <= 64:
        S = width * 8
    elif width <= 1024:
        S = width * 4
    else:
        S = 6144
    k = S / 1024.0
    fav = variant == "favicon"
    light = variant == "light"

    if fav:
        tile_stops = [(0, (232, 56, 60)), (1, (157, 13, 26))]
        cut = (170, 14, 28)
        margin, tile_r = 0, 224
        drop_segs = FAV_DROP
        arrow = arrow_points(512, 404, 588, 112, 368, 744)
        drop_stops = [(0, (255, 255, 255)), (1, (255, 230, 230))]
        shadow = False
        glow = None
        rim_alpha = 40
    elif light:
        tile_stops = [(0, (255, 255, 255)), (1, (236, 231, 226))]
        cut = (249, 246, 243)
        margin, tile_r = 48, 208
        drop_segs = DROP
        arrow = arrow_points(512, 420, 578, 88, 304, 716)
        drop_stops = [(0, (255, 128, 131)), (0.38, (225, 52, 57)), (1, (164, 13, 26))]
        shadow = True
        glow = (0.10,)
        rim_alpha = 26
    else:
        tile_stops = [(0, (38, 43, 61)), (0.55, (16, 18, 26)), (1, (7, 8, 13))]
        cut = (11, 13, 20)
        margin, tile_r = 48, 208
        drop_segs = DROP
        arrow = arrow_points(512, 420, 578, 88, 304, 716)
        drop_stops = [(0, (255, 128, 131)), (0.38, (225, 52, 57)), (1, (164, 13, 26))]
        shadow = True
        glow = (0.34,)
        rim_alpha = 48

    base = Image.new("RGBA", (S, S), (0, 0, 0, 0))

    # 1. Tile
    tile_mask = Image.new("L", (S, S), 0)
    td = ImageDraw.Draw(tile_mask)
    m = margin * k
    td.rounded_rectangle((m, m, S - m, S - m), radius=tile_r * k, fill=255)
    tile_rgb = diagonal_gradient(S, tile_stops)
    base.paste(tile_rgb, (0, 0), tile_mask)
    del tile_rgb

    # 2. Red glow, clipped to the tile
    if glow:
        a = radial_alpha(S, 512 * k, 620 * k, 480 * k, glow[0])
        tm = np.asarray(tile_mask, dtype=np.uint16)
        a = (a.astype(np.uint16) * tm // 255).astype(np.uint8)
        base.paste((229, 56, 59), (0, 0), Image.fromarray(a, "L"))
        del a, tm

    # 3. Soft shadow under the drop
    if shadow:
        sh = Image.new("L", (S, S), 0)
        sd = ImageDraw.Draw(sh)
        sd.ellipse((512 * k - 150 * k, 790 * k, 512 * k + 150 * k, 826 * k), fill=120)
        sh = sh.filter(ImageFilter.GaussianBlur(22 * k))
        tm = np.asarray(tile_mask, dtype=np.uint16)
        sh = (np.asarray(sh, dtype=np.uint16) * tm // 255).astype(np.uint8)
        base.paste((0, 0, 0), (0, 0), Image.fromarray(sh, "L"))
        del sh, tm

    # 4. Drop
    drop_mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(drop_mask).polygon(scale_pts(drop_points(drop_segs), k), fill=255)
    drop_rgb = diagonal_gradient(S, drop_stops)
    base.paste(drop_rgb, (0, 0), drop_mask)
    del drop_rgb, drop_mask

    # 5. Shoulder highlight (soft arc)
    hl = Image.new("L", (S, S), 0)
    hd = ImageDraw.Draw(hl)
    if fav:
        bbox = (337 * k, 405 * k, 687 * k, 755 * k)
        hd.arc(bbox, 202, 252, fill=120, width=int(34 * k))
    else:
        bbox = (342 * k, 420 * k, 682 * k, 760 * k)
        hd.arc(bbox, 200, 252, fill=120, width=int(28 * k))
    hl = hl.filter(ImageFilter.GaussianBlur(3 * k))
    base.paste((255, 255, 255), (0, 0), hl)
    del hl

    # 6. Arrow cut-out
    arrow_mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(arrow_mask).polygon(scale_pts(arrow, k), fill=255)
    base.paste(cut, (0, 0), arrow_mask)
    del arrow_mask

    # 7. Subtle rim light
    rim = Image.new("L", (S, S), 0)
    rd = ImageDraw.Draw(rim)
    rd.rounded_rectangle((m, m, S - m, S - m), radius=tile_r * k, outline=rim_alpha, width=max(1, int(4 * k)))
    base.paste((255, 255, 255), (0, 0), rim)
    del rim

    return base.resize((width, width), Image.Resampling.LANCZOS)


def render_banner(light=False):
    W, H = 1280, 640
    SS = 2
    s = SS
    base = Image.new("RGBA", (W * s, H * s), (10, 12, 18, 255))
    # background diagonal gradient
    size = (W * s, H * s)
    idx_x = np.linspace(0, 1, W * s, dtype=np.float32)[None, :]
    idx_y = np.linspace(0, 1, H * s, dtype=np.float32)[:, None]
    t = (idx_x * 0.75 + idx_y * 0.25)
    if light:
        c0, c1 = np.array((247, 244, 241)), np.array((233, 227, 221))
    else:
        c0, c1 = np.array((22, 25, 36)), np.array((8, 9, 14))
    bg = (c0[None, None, :] + (c1 - c0)[None, None, :] * t[:, :, None]).astype(np.uint8)
    base.paste(Image.fromarray(bg, "RGB"), (0, 0))
    del bg, t, idx_x, idx_y
    # red glow upper-left behind the mark
    a = radial_alpha(W * s, 170 * s, 300 * s, 460 * s, 0.10 if light else 0.42)
    base.paste((229, 56, 59), (0, 0), Image.fromarray(a, "L"))
    del a
    # icon
    icon = render_icon(512, "light" if light else "dark").resize((296, 296), Image.Resampling.LANCZOS)
    base.alpha_composite(icon, (112 * s, 172 * s))
    # text
    win_fonts = Path(os.environ.get("WINDIR", "")) / "Fonts"
    font_path_b = next((str(p) for p in [win_fonts / "arialbd.ttf", Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")] if p.exists()), None)
    font_path_r = next((str(p) for p in [win_fonts / "arial.ttf", Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")] if p.exists()), None)
    if not font_path_b or not font_path_r:
        raise SystemExit("banner: no usable system font found")
    fb = ImageFont.truetype(font_path_b, 112 * s)
    fs = ImageFont.truetype(font_path_r, 31 * s)
    ft = ImageFont.truetype(font_path_b, 20 * s)
    draw = ImageDraw.Draw(base)
    title_col = (26, 13, 16, 255) if light else (245, 246, 248, 255)
    accent = (170, 16, 30, 255) if light else (255, 107, 110, 255)
    sub_col = (94, 68, 72, 255) if light else (176, 184, 198, 255)
    tag_col = (139, 24, 36, 255) if light else (255, 179, 181, 255)
    x0 = 452 * s
    draw.text((x0, 196 * s), "Blood", font=fb, fill=title_col)
    w_b = draw.textlength("Blood ", font=fb)
    draw.text((x0 + w_b, 196 * s), "IDM", font=fb, fill=accent)
    draw.text((x0 + 4 * s, 340 * s), "Open-source download manager", font=fs, fill=sub_col)
    draw.text((x0 + 4 * s, 392 * s), "100% Blood core  ·  Windows  ·  Apache-2.0", font=ft, fill=tag_col)
    # thin accent rule
    draw.rectangle((x0 + 4 * s, 322 * s, x0 + 4 * s + 72 * s, 322 * s + 5 * s), fill=accent)
    return base.convert("RGB").resize((W, H), Image.Resampling.LANCZOS)


def ascii_preview(path, cols=32):
    im = Image.open(path).convert("RGBA")
    # flatten on mid-gray to reveal silhouette on both themes
    bg = Image.new("RGBA", im.size, (128, 128, 128, 255))
    bg.alpha_composite(im)
    im = bg.convert("L").resize((cols, cols // 2), Image.Resampling.BOX)
    chars = " .:-=+*#%@"
    rows = []
    for y in range(im.height):
        rows.append("".join(chars[min(9, im.getpixel((x, y)) * 10 // 256)] for x in range(im.width)))
    return "\n".join(rows)


def main():
    # Dark app icons + 4K
    for w in (256, 512, 1024):
        render_icon(w, "dark").save(ROOT / f"icon-{w}.png", optimize=True)
        render_icon(w, "light").save(ROOT / f"icon-light-{w}.png", optimize=True)
    render_icon(3840, "dark").save(ROOT / "logo-4k.png", optimize=True)
    render_icon(3840, "light").save(ROOT / "logo-4k-light.png", optimize=True)
    # Favicon PNGs (red tile, white drop — legible on light and dark browser chrome)
    for w in (16, 32, 48):
        render_icon(w, "favicon").save(ROOT / f"favicon-{w}.png", optimize=True)
    # Taskbar/tab sizes from the red variant, large frames from the dark app icon
    fav_frames = {w: render_icon(w, "favicon") for w in (16, 24, 32, 48, 64)}
    for w in (24, 64):
        fav_frames[w].save(ROOT / f"favicon-{w}.png", optimize=True)
    ico_frames = [fav_frames[w] for w in (16, 24, 32, 48, 64)] + [render_icon(w, "dark") for w in (128, 256)]
    ico_frames[-1].save(ROOT / "bloodidm.ico", format="ICO", append_images=ico_frames[:-1])
    fav_ico = [fav_frames[w] for w in (16, 32, 48)]
    fav_ico[-1].save(ROOT / "favicon.ico", format="ICO", append_images=fav_ico[:-1])
    # Banner
    render_banner(False).save(ROOT / "banner-1280x640.png", optimize=True)
    render_banner(True).save(ROOT / "banner-light-1280x640.png", optimize=True)
    # Copy favicon.ico for web UI use
    ui_assets = ROOT.parents[1] / "ui" / "assets"
    if ui_assets.is_dir():
        (ui_assets / "favicon.ico").write_bytes((ROOT / "favicon.ico").read_bytes())
    print("generated brand assets in", ROOT)


if __name__ == "__main__":
    main()
