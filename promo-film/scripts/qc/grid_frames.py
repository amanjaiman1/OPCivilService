"""Key frames of a take with a CSS-pixel grid drawn over them, for placing the edit's views.

    python grid_frames.py <take> f1,f2,... out.jpg [--css 1600x1000] [--cols 2] [--width 960]

Frames are read from public/revelation/p (the proxies); grid lines every 100 CSS px,
labelled every 200.
"""
import argparse
import os

from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "public", "revelation"))
ap = argparse.ArgumentParser()
ap.add_argument("take")
ap.add_argument("frames")
ap.add_argument("out")
ap.add_argument("--css", default="1600x1000")
ap.add_argument("--cols", type=int, default=2)
ap.add_argument("--width", type=int, default=960)
a = ap.parse_args()
cw, ch = (int(v) for v in a.css.split("x"))
tiles = []
for fr in [int(x) for x in a.frames.split(",")]:
    path = os.path.join(ROOT, "p", a.take, f"{fr:04d}.jpg")
    im = Image.open(path).convert("RGB")
    h = round(im.height * a.width / im.width)
    im = im.resize((a.width, h), Image.LANCZOS)
    d = ImageDraw.Draw(im, "RGBA")
    sx, sy = a.width / cw, h / ch
    for x in range(0, cw + 1, 100):
        d.line([(x * sx, 0), (x * sx, h)], fill=(255, 0, 80, 110 if x % 200 == 0 else 50), width=1)
        if x % 200 == 0:
            d.text((x * sx + 2, 2), str(x), fill=(255, 0, 80, 255))
    for y in range(0, ch + 1, 100):
        d.line([(0, y * sy), (a.width, y * sy)], fill=(0, 120, 255, 110 if y % 200 == 0 else 50), width=1)
        if y % 200 == 0:
            d.text((2, y * sy + 2), str(y), fill=(0, 120, 255, 255))
    d.rectangle([0, h - 18, 70, h], fill=(0, 0, 0, 180))
    d.text((4, h - 16), f"#{fr}", fill=(255, 255, 255, 255))
    tiles.append(im)
cols = a.cols
rows = (len(tiles) + cols - 1) // cols
th = max(t.height for t in tiles)
sheet = Image.new("RGB", (cols * (a.width + 4), rows * (th + 4)), (20, 20, 24))
for i, t in enumerate(tiles):
    sheet.paste(t, ((i % cols) * (a.width + 4), (i // cols) * (th + 4)))
sheet.save(a.out, quality=84)
print(a.out, sheet.size)
