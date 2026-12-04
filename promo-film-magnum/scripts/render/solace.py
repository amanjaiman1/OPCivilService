"""Environment D, "Solace": plates for the warm, quiet part of the film.

    python scripts/render/solace.py      # writes .work/renders/solace/*.jpg

  wall.jpg        a cream wall in late light: a window's soft-edged light with
                  its mullions, and the shadow of leaves moving across it
  leaves.png      the leaf shadow on its own (alpha), so the edit can sway it
  page.jpg        a diary page in handwriting (Kalam): the reflection that
                  becomes the Personal Diary entry the film then writes in the app
"""
import math
import os
import random

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, ".work", "renders", "solace")
FONTS = os.path.join(ROOT, "public", "fonts")
os.makedirs(OUT, exist_ok=True)
W, H = 3840, 2160
rng = random.Random(406)


def wall():
    base = Image.new("RGB", (W, H), (236, 226, 212))
    # A gentle gradient: warmer and lighter where the window light falls.
    grad = Image.linear_gradient("L").rotate(-90).resize((W, H))
    warm = Image.new("RGB", (W, H), (249, 240, 226))
    base = Image.composite(warm, base, grad)
    # The window: a skewed light patch with two mullions, soft at its edges.
    light = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(light)
    x0, y0, x1, y1 = 1500, 260, 3500, 1900
    sk = 520
    d.polygon([(x0 + sk, y0), (x1 + sk, y0), (x1, y1), (x0, y1)], fill=255)
    mx = (x0 + x1) // 2
    d.polygon([(mx + sk - 24, y0), (mx + sk + 24, y0), (mx + 24, y1), (mx - 24, y1)], fill=0)
    my = (y0 + y1) // 2
    d.polygon([(x0 + sk * 0.5, my - 22), (x1 + sk * 0.5, my - 22), (x1 + sk * 0.5, my + 22), (x0 + sk * 0.5, my + 22)], fill=0)
    light = light.filter(ImageFilter.GaussianBlur(38))
    glow = Image.new("RGB", (W, H), (255, 236, 200))
    base = Image.composite(Image.blend(base, glow, 0.55), base, light)
    # A soft lavender in the shadows.
    shade = ImageChops.invert(light).filter(ImageFilter.GaussianBlur(120))
    lav = Image.new("RGB", (W, H), (214, 205, 236))
    base = Image.composite(Image.blend(base, lav, 0.18), base, shade)
    # Plaster grain.
    noise = Image.effect_noise((W // 2, H // 2), 14).resize((W, H), Image.BICUBIC)
    base = Image.blend(base, Image.merge("RGB", (noise, noise, noise)), 0.035)
    base.save(os.path.join(OUT, "wall.jpg"), quality=94, subsampling=0)
    return light


def leaves():
    """Leaf shadows: clusters of soft ellipses on thin stems, blurred to a shadow."""
    m = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(m)
    for c in range(7):
        cx, cy = rng.randint(1600, 3700), rng.randint(200, 1700)
        for k in range(rng.randint(5, 9)):
            a = rng.uniform(0, math.tau)
            r = rng.uniform(60, 240)
            lx, ly = cx + math.cos(a) * r, cy + math.sin(a) * r
            d.line([(cx, cy), (lx, ly)], fill=170, width=7)
            L, Wd = rng.uniform(110, 190), rng.uniform(40, 70)
            leaf = Image.new("L", (int(L * 2.2), int(L * 2.2)), 0)
            ImageDraw.Draw(leaf).ellipse([(L * 0.1, L * 1.1 - Wd / 2), (L * 2.1, L * 1.1 + Wd / 2)], fill=200)
            leaf = leaf.rotate(math.degrees(-a) + rng.uniform(-25, 25), resample=Image.BICUBIC)
            m.paste(leaf, (int(lx - L * 1.1), int(ly - L * 1.1)), leaf)
    m = m.filter(ImageFilter.GaussianBlur(46))
    rgba = Image.new("RGBA", (W, H), (120, 92, 110, 0))
    rgba.putalpha(m.point(lambda v: int(v * 0.3)))
    rgba.save(os.path.join(OUT, "leaves.png"))


def page():
    P = Image.new("RGB", (W, H), (246, 240, 229))
    noise = Image.effect_noise((W // 3, H // 3), 10).resize((W, H), Image.BICUBIC)
    P = Image.blend(P, Image.merge("RGB", (noise, noise, noise)), 0.03)
    d = ImageDraw.Draw(P)
    for i in range(16):
        y = 380 + i * 112
        d.line([(300, y), (W - 300, y)], fill=(204, 196, 222), width=3)
    f = ImageFont.truetype(os.path.join(FONTS, "Kalam-Regular.ttf"), 84)
    fb = ImageFont.truetype(os.path.join(FONTS, "Kalam-Bold.ttf"), 96)
    ink = (58, 44, 92)
    d.text((340, 220), "Fri, 4 December", font=f, fill=(150, 120, 170))
    lines = ["Tired, but proud.", "", "Long day. One more page than yesterday,", "and I slept on time.", "", "That counts."]
    y = 400
    for i, ln in enumerate(lines):
        if ln:
            d.text((340 + rng.randint(-6, 6), y - 84), ln, font=fb if i == 0 else f, fill=ink)
        y += 112 * (1 if ln else 1)
    P.save(os.path.join(OUT, "page.jpg"), quality=94, subsampling=0)


if __name__ == "__main__":
    wall()
    leaves()
    page()
    print("solace plates in", OUT)
