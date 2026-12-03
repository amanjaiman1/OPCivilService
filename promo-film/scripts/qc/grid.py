"""Overlay a CSS-pixel grid on a captured frame, to read crop boxes for the edit.

    python grid.py <frame.jpg> <out.jpg> [--css 1600] [--step 100] [--width 1600]
"""
import argparse

from PIL import Image, ImageDraw, ImageFont

ap = argparse.ArgumentParser()
ap.add_argument("frame")
ap.add_argument("out")
ap.add_argument("--css", type=float, default=1600)
ap.add_argument("--step", type=int, default=100)
ap.add_argument("--width", type=int, default=1600)
a = ap.parse_args()
im = Image.open(a.frame).convert("RGB")
im = im.resize((a.width, round(im.height * a.width / im.width)), Image.LANCZOS)
k = a.width / a.css
d = ImageDraw.Draw(im, "RGBA")
f = ImageFont.load_default()
for x in range(0, int(a.css) + 1, a.step):
    d.line([(x * k, 0), (x * k, im.height)], fill=(255, 0, 80, 110), width=1)
    d.text((x * k + 2, 2), str(x), fill=(255, 0, 80, 255), font=f)
for y in range(0, int(im.height / k) + 1, a.step):
    d.line([(0, y * k), (im.width, y * k)], fill=(0, 160, 255, 110), width=1)
    d.text((2, y * k + 2), str(y), fill=(0, 120, 255, 255), font=f)
im.save(a.out, quality=88)
