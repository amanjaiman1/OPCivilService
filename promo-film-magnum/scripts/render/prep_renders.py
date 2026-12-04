"""Turns the Blender PNG masters into the plates the edit loads.

    python scripts/render/prep_renders.py

For each .work/renders/<set>/<shot>.png: <shot>.jpg (q95, 4:4:4, the master
at 3840 × 2160) and <shot>-soft.jpg (defocused, for rack focus and
backgrounds). PNGs stay as the masters.
"""
import glob
import os

from PIL import Image, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
for png in sorted(glob.glob(os.path.join(ROOT, ".work", "renders", "*", "*.png"))):
    if png.endswith(".tmp.png"):
        continue
    base = png[:-4]
    jpg, soft = base + ".jpg", base + "-soft.jpg"
    if os.path.exists(jpg) and os.path.getmtime(jpg) > os.path.getmtime(png):
        continue
    im = Image.open(png)
    if im.mode in ("I;16", "I;16B", "I"):
        im = im.point(lambda v: v / 257).convert("L")
    im = im.convert("RGB")
    im.save(jpg, quality=95, subsampling=0)
    small = im.resize((im.width // 4, im.height // 4), Image.LANCZOS).filter(ImageFilter.GaussianBlur(9))
    small.resize(im.size, Image.BICUBIC).save(soft, quality=92, subsampling=0)
    print("plate", os.path.relpath(jpg, ROOT), im.size)
