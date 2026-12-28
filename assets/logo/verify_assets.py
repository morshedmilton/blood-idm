"""Self-check for Blood IDM logo assets: dimensions, ICO frames, 16px legibility."""
from pathlib import Path
from PIL import Image

R = Path(__file__).resolve().parent


def cls(p):
    r, g, b, a = p
    if a < 32:
        return "."
    if r > 200 and g > 180 and b > 180:
        return "W"
    if r > 130 and g < 110 and b < 110:
        return "R"
    if r < 60 and g < 60 and b < 70:
        return "D"
    return "+"


def main():
    for name in ("favicon-16.png", "favicon-24.png", "favicon-32.png"):
        im = Image.open(R / name).convert("RGBA")
        print("==", name, im.size)
        for y in range(im.height):
            print("".join(cls(im.getpixel((x, y))) for x in range(im.width)))
    expected = {
        "favicon-16.png": (16, 16), "favicon-24.png": (24, 24), "favicon-32.png": (32, 32),
        "favicon-48.png": (48, 48), "favicon-64.png": (64, 64),
        "icon-256.png": (256, 256), "icon-512.png": (512, 512), "icon-1024.png": (1024, 1024),
        "icon-light-256.png": (256, 256), "icon-light-512.png": (512, 512), "icon-light-1024.png": (1024, 1024),
        "logo-4k.png": (3840, 3840), "logo-4k-light.png": (3840, 3840),
        "banner-1280x640.png": (1280, 640), "banner-light-1280x640.png": (1280, 640),
    }
    for name, size in expected.items():
        im = Image.open(R / name)
        assert im.size == size, (name, im.size)
        print("ok", name, im.size, im.mode)
    ico_sizes = {
        "bloodidm.ico": {(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)},
        "favicon.ico": {(16, 16), (24, 24), (32, 32), (48, 48)},
    }
    for name, want in ico_sizes.items():
        im = Image.open(R / name)
        got = set(im.ico.sizes())
        assert got == want, (name, got, want)
        print("ok", name, sorted(got))
    # 16px legibility gate: red tile + white drop + visible arrow cut-out
    im = Image.open(R / "favicon-16.png").convert("RGBA")
    px = [im.getpixel((x, y)) for y in range(16) for x in range(16)]
    white = sum(1 for r, g, b, a in px if r > 200 and g > 180 and b > 180)
    red = sum(1 for r, g, b, a in px if r > 130 and g < 110 and b < 110)
    print("16px white", white, "red", red, "total", len(px))
    assert 0.12 < white / len(px) < 0.55, "drop coverage off"
    assert red / len(px) > 0.35, "tile coverage off"
    col = "".join(cls(im.getpixel((8, y))) for y in range(16))
    print("center column:", col)
    assert "W" in col and "R" in col, "arrow cut-out not legible at 16px"
    icon = Image.open(R / "icon-256.png").convert("RGBA")
    assert icon.getpixel((0, 0))[3] == 0, "rounded tile should leave transparent corners"
    print("ALL CHECKS PASS")


if __name__ == "__main__":
    main()