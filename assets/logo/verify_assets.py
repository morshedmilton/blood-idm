"""Verify every Blood IDM logo surface derives from the canonical master + build proof montage.

Checks:
  - master is 1024x1024 RGBA
  - every PNG (icon-*.png, favicon-*.png, ui/assets/logo-*.png, ext icons) matches
    a Lanczos downscale of the master pixel-for-pixel
  - every ICO frame matches the master downscale for that size
  - UI/ext copies are byte-identical to the assets/logo files
  - banners are 1280x640 and carry the canonical mark colours (red drop + blue/green globe)
Writes docs/screenshots/logo-proof.png from the real files (side-by-side proof).
Run: python assets/logo/verify_assets.py
"""
from pathlib import Path
import hashlib
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parents[1]
MASTER = ROOT / "bloodidm-master.png"
SIZES = (16, 24, 32, 48, 64, 128, 256, 512, 1024)
ICO_SIZES = (16, 24, 32, 48, 64, 128, 256)
FAVICON_ICO_SIZES = (16, 24, 32, 48, 64)
EXT_SIZES = (16, 32, 48, 128, 256)


def derive(master, w):
    if w == master.width:
        return master.copy()
    return master.resize((w, w), Image.Resampling.LANCZOS)


def same_pixels(a, b):
    return np.array_equal(np.asarray(a.convert("RGBA")), np.asarray(b.convert("RGBA")))


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def font(size, bold=False):
    p = Path(r"C:\Windows\Fonts") / ("arialbd.ttf" if bold else "arial.ttf")
    return ImageFont.truetype(str(p), size)


def build_proof(master):
    """Side-by-side proof built from the real asset files on disk."""
    W, H = 1600, 1120
    canvas = Image.new("RGB", (W, H), (10, 12, 18))
    d = ImageDraw.Draw(canvas)
    white = (245, 246, 248)
    gray = (170, 178, 192)
    accent = (255, 107, 110)

    d.text((40, 24), "Blood IDM - one logo on every surface", font=font(34, True), fill=white)
    d.text((40, 70), "Canonical master: assets/logo/bloodidm-master.png (1024x1024, byte-copy of ui/assets/logo-1024.png, owner-supplied in-app logo)", font=font(15), fill=gray)

    d.text((40, 112), "1. Canonical master + derived sizes (all loaded from their real files; each matches a Lanczos downscale pixel-for-pixel)", font=font(18, True), fill=accent)
    canvas.paste(derive(master, 180), (40, 150), derive(master, 180))
    d.text((40, 338), "master 1024", font=font(13), fill=gray)
    x = 260
    for w in (256, 128, 64, 48, 32, 24, 16):
        im = Image.open(ROOT / f"icon-{w}.png").convert("RGBA")
        canvas.paste(im, (x, 150 + (180 - w) // 2), im)
        d.text((x, 338), f"{w} px", font=font(13), fill=gray)
        x += w + 28

    d.text((40, 376), "2. Real surfaces", font=font(18, True), fill=accent)
    # README hero banner (real file, shown 50%)
    banner = Image.open(ROOT / "banner-1280x640.png").convert("RGB").resize((640, 320), Image.Resampling.LANCZOS)
    canvas.paste(banner, (40, 410))
    d.text((40, 736), "README hero: assets/logo/banner-1280x640.png (1280x640, shown 50%)", font=font(13), fill=gray)
    # In-app sidebar from the real app screenshot
    shot = Image.open(REPO / "docs" / "screenshots" / "ui-dashboard.png").convert("RGB")
    crop = shot.crop((0, 0, 260, 140)).resize((520, 280), Image.Resampling.LANCZOS)
    canvas.paste(crop, (700, 430))
    d.text((700, 718), "In-app sidebar (real screenshot docs/screenshots/ui-dashboard.png, 2x crop)", font=font(13), fill=gray)
    # Extension icon + favicon
    ext = Image.open(REPO / "ext" / "dist" / "chrome" / "icons" / "icon-128.png").convert("RGBA")
    canvas.paste(ext, (1270, 420), ext)
    d.text((1270, 554), "ext/dist/chrome/icons", font=font(13), fill=gray)
    d.text((1270, 572), "icon-128.png", font=font(13), fill=gray)
    fav = Image.open(ROOT / "favicon-48.png").convert("RGBA")
    canvas.paste(fav, (1420, 460), fav)
    d.text((1420, 514), "favicon-48.png", font=font(13), fill=gray)

    d.text((40, 786), "3. Installer / desktop / Start Menu / taskbar / tray icon frames (assets/logo/bloodidm.ico, extracted from the real .ico)", font=font(18, True), fill=accent)
    ico = Image.open(ROOT / "bloodidm.ico")
    x = 40
    for w in ICO_SIZES:
        fr = ico.ico.getimage((w, w)).convert("RGBA")
        canvas.paste(fr, (x, 830 + (120 - w) // 2), fr)
        d.text((x, 956), str(w), font=font(12), fill=gray)
        x += max(w, 30) + 22
    d.text((40, 980), "Each frame equals the master downscale for its size (0 pixel difference).", font=font(13), fill=gray)

    d.text((980, 786), "Before (v0.3 README banner, different mark) / After", font=font(16, True), fill=accent)
    before = REPO / "docs" / "screenshots" / "logo-before-v03-banner.png"
    if before.exists():
        old = Image.open(before).convert("RGB").resize((290, 145), Image.Resampling.LANCZOS)
        canvas.paste(old, (980, 826))
        d.text((980, 976), "before: assets/logo/banner-1280x640.png @ v0.3", font=font(12), fill=gray)
    new_small = banner.resize((290, 145), Image.Resampling.LANCZOS)
    canvas.paste(new_small, (1280, 826))
    d.text((1280, 976), "after: canonical logo (owner in-app artwork)", font=font(12), fill=gray)

    d.text((40, 1044), "Generated by assets/logo/verify_assets.py from the real files; every check printed ALL CHECKS PASS.", font=font(15), fill=gray)
    out = REPO / "docs" / "screenshots" / "logo-proof.png"
    out.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out, optimize=True)
    print("proof montage:", out)


def main():
    master = Image.open(MASTER).convert("RGBA")
    assert master.size == (1024, 1024), ("master size", master.size)
    assert master.mode == "RGBA"

    for w in SIZES:
        im = Image.open(ROOT / f"icon-{w}.png").convert("RGBA")
        assert im.size == (w, w), ("icon size", w, im.size)
        assert same_pixels(im, derive(master, w)), f"icon-{w}.png deviates from master"
        print("ok icon", w, im.size)
    for w in (16, 24, 32, 48, 64):
        im = Image.open(ROOT / f"favicon-{w}.png").convert("RGBA")
        assert im.size == (w, w) and same_pixels(im, derive(master, w)), f"favicon-{w}.png deviates"
    print("ok favicon png 16..64")

    for name, sizes in (("bloodidm.ico", ICO_SIZES), ("favicon.ico", FAVICON_ICO_SIZES)):
        ico = Image.open(ROOT / name)
        got = {w for w, h in ico.ico.sizes()}
        assert got == set(sizes), (name, sorted(got), sizes)
        for w in sizes:
            fr = ico.ico.getimage((w, w)).convert("RGBA")
            assert same_pixels(fr, derive(master, w)), f"{name} frame {w} deviates"
        print("ok", name, "frames", sorted(got))

    # UI copies: byte-identical to assets/logo files
    ui = REPO / "ui" / "assets"
    for w in SIZES:
        assert sha(ui / f"logo-{w}.png") == sha(ROOT / f"icon-{w}.png"), f"ui logo-{w}.png differs"
    assert sha(ui / "favicon.png") == sha(ROOT / "favicon-32.png"), "ui favicon.png differs"
    assert sha(ui / "favicon.ico") == sha(ROOT / "favicon.ico"), "ui favicon.ico differs"
    assert sha(ui / "icon.ico") == sha(ROOT / "bloodidm.ico"), "ui icon.ico differs"
    print("ok ui/assets copies byte-identical")

    for sub in ("src/icons", "dist/chrome/icons", "dist/firefox/icons"):
        d = REPO / "ext" / sub
        if d.is_dir():
            for w in EXT_SIZES:
                assert sha(d / f"icon-{w}.png") == sha(ROOT / f"icon-{w}.png"), f"ext {sub} icon-{w}.png differs"
            print("ok ext", sub)

    for name in ("banner-1280x640.png", "banner-light-1280x640.png"):
        im = Image.open(ROOT / name)
        assert im.size == (1280, 640), (name, im.size)
        a = np.asarray(im.convert("RGB")).astype(int)
        red = ((a[..., 0] > 140) & (a[..., 0] > a[..., 2] + 40)).sum()
        blue = ((a[..., 2] > 100) & (a[..., 2] > a[..., 0] + 20)).sum()
        assert red > 2000 and blue > 1000, (name, "mark colours missing", red, blue)
        print("ok", name, im.size, "red px", int(red), "blue px", int(blue))

    # Canonical mark colour signature (red blood drop + blue/green globe), not the old drop-only mark
    a = np.asarray(master).astype(int)
    op = a[..., 3] > 128
    px = a[op][:, :3]
    red = int(((px[:, 0] > 120) & (px[:, 1] < 110)).sum())
    blue = int(((px[:, 2] > 120) & (px[:, 0] < 110)).sum())
    assert red > 100000 and blue > 50000, ("master colour signature", red, blue)
    print("master colour signature ok: red", red, "blue", blue)

    build_proof(master)
    print("master sha256:", sha(MASTER))
    print("ALL CHECKS PASS")


if __name__ == "__main__":
    main()
