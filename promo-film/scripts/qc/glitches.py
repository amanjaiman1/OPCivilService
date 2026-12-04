"""Find frames a capture painted only in part (missing tiles under heavy load).

    python glitches.py <take-dir> [...] [--ratio 2.5] [--min 2.0]

A frame is suspect when it differs from both neighbours much more than the
neighbours differ from each other (a spike that comes and goes), or when a
large block of it is flat white/blank where the neighbours have detail.
Frames are read at 1/8 size. Prints `take: frame(score) ...`.
"""
import argparse
import os

import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument("takes", nargs="+")
ap.add_argument("--ratio", type=float, default=2.5)
ap.add_argument("--min", type=float, default=2.0)
a = ap.parse_args()


def load(path):
    im = Image.open(path)
    im.draft("L", (im.width // 8, im.height // 8))
    return np.asarray(im.convert("L"), dtype=np.float32)


def blocks_blank(x, ref):
    """Share of 16×16 blocks that are flat in x but textured in ref."""
    h, w = (x.shape[0] // 16) * 16, (x.shape[1] // 16) * 16
    bx = x[:h, :w].reshape(h // 16, 16, w // 16, 16).std(axis=(1, 3))
    br = ref[:h, :w].reshape(h // 16, 16, w // 16, 16).std(axis=(1, 3))
    return float(np.mean((bx < 1.0) & (br > 6.0)))


for take in a.takes:
    files = sorted(f for f in os.listdir(take) if f.endswith(".jpg"))
    frames = [load(os.path.join(take, f)) for f in files]
    bad = []
    for i in range(1, len(frames) - 1):
        p, x, n = frames[i - 1], frames[i], frames[i + 1]
        if p.shape != x.shape or x.shape != n.shape:
            continue
        dp, dn, pn = (float(np.mean(np.abs(x - p))), float(np.mean(np.abs(x - n))), float(np.mean(np.abs(p - n))))
        spike = min(dp, dn) > a.min and min(dp, dn) > a.ratio * max(pn, 0.3)
        blank = max(blocks_blank(x, p), blocks_blank(x, n))
        if spike or blank > 0.04:
            bad.append(f"{i}({min(dp, dn):.1f}/{pn:.1f},b{blank:.2f})")
    print(f"{os.path.basename(take.rstrip('/'))}: {' '.join(bad) if bad else 'clean'}")
