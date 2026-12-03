"""Tile images into one labelled contact sheet (for looking at captures and stills).

    python tile.py out.jpg [--cols 4] [--width 480] img1 img2 ...
"""
import argparse
import os

from PIL import Image, ImageDraw, ImageFont

ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("images", nargs="+")
ap.add_argument("--cols", type=int, default=4)
ap.add_argument("--width", type=int, default=480)
ap.add_argument("--quality", type=int, default=82)
a = ap.parse_args()

tiles = []
for path in a.images:
    im = Image.open(path).convert("RGB")
    h = round(im.height * a.width / im.width)
    tiles.append((os.path.basename(path), im.resize((a.width, h), Image.LANCZOS)))
row_h = max(t.height for _, t in tiles) + 22
rows = (len(tiles) + a.cols - 1) // a.cols
sheet = Image.new("RGB", (a.cols * (a.width + 6) + 6, rows * row_h + 6), (18, 18, 22))
draw = ImageDraw.Draw(sheet)
try:
    font = ImageFont.truetype(os.path.join(os.path.dirname(__file__), "..", "..", "public", "fonts", "Poppins-Medium.ttf"), 13)
except OSError:
    font = ImageFont.load_default()
for i, (name, im) in enumerate(tiles):
    x = 6 + (i % a.cols) * (a.width + 6)
    y = 6 + (i // a.cols) * row_h
    sheet.paste(im, (x, y + 18))
    draw.text((x, y + 1), name[:70], fill=(220, 220, 230), font=font)
sheet.save(a.out, quality=a.quality)
print(a.out, sheet.size)
