"""Repair frames the browser painted only in part (tiles missing under load).

    python repair_paint.py <take> [--dry] [--gap 1] [--thr 14] [--spread 5]

Detection runs on the take's proxies (public/revelation/p/<take>, a quarter
of the width): for each frame, the references are four nearby frames (`gap`
apart on each side). An 8-px proxy block (32 px of the capture) is a missed
paint when it differs from the references' median by more than --thr while
the references agree with each other (spread under --spread): something
that appears for a frame or two only, and only there. Real changes last
longer, or move, so their references disagree and they are kept.

The repair is made on the capture itself (public/revelation/f/<take>): only
the flagged blocks are replaced, by the median of the same four frames; the
original frame is kept in .work/revelation/repair/<take>/. The proxy and mid
copies of a repaired frame are deleted, so `revelation_prep.py proxies` and
`mid` make them again from the repaired capture.
"""
import argparse
import os
import shutil

import numpy as np
from PIL import Image

FILM = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
REV = os.path.join(FILM, "public", "revelation")
ap = argparse.ArgumentParser()
ap.add_argument("take")
ap.add_argument("--dry", action="store_true")
ap.add_argument("--gap", type=int, default=1)
ap.add_argument("--thr", type=float, default=14.0)
ap.add_argument("--spread", type=float, default=5.0)
ap.add_argument("--min", type=int, default=2, help="only frames with at least this many blocks missed")
ap.add_argument("--only", default="", help="comma-separated frames to consider")
a = ap.parse_args()

P = os.path.join(REV, "p", a.take)
F = os.path.join(REV, "f", a.take)
files = sorted(f for f in os.listdir(P) if f.endswith(".jpg"))
prox = [np.asarray(Image.open(os.path.join(P, f)).convert("L"), dtype=np.float32) for f in files]
B = 8
g = a.gap
found = []
for i in range(g + 1, len(files) - g - 1):
    x = prox[i]
    refs = np.stack([prox[j] for j in (i - g - 1, i - g, i + g, i + g + 1)])
    if any(r.shape != x.shape for r in refs):
        continue
    h, w = (x.shape[0] // B) * B, (x.shape[1] // B) * B
    med = np.median(refs, axis=0)
    dev = np.abs(x[:h, :w] - med[:h, :w]).reshape(h // B, B, w // B, B).mean(axis=(1, 3))
    spr = (refs[:, :h, :w].max(axis=0) - refs[:, :h, :w].min(axis=0)).reshape(h // B, B, w // B, B).mean(axis=(1, 3))
    mask = (dev > a.thr) & (spr < a.spread)
    if int(mask.sum()) >= a.min and (not a.only or i in {int(v) for v in a.only.split(',')}):
        found.append((i, mask))
print(a.take, "missed paint in", len(found), "frames:", " ".join(f"{i}({int(m.sum())})" for i, m in found))
if a.dry or not found:
    raise SystemExit
backup = os.path.join(FILM, ".work", "revelation", "repair", a.take)
os.makedirs(backup, exist_ok=True)
for i, mask in found:
    path = os.path.join(F, files[i])
    if not os.path.exists(os.path.join(backup, files[i])):
        shutil.copy2(path, os.path.join(backup, files[i]))
    x = np.asarray(Image.open(path).convert("RGB")).copy()
    scale = x.shape[1] // prox[i].shape[1]
    S = B * scale
    refs = [np.asarray(Image.open(os.path.join(F, files[j])).convert("RGB")) for j in (i - g - 1, i - g, i + g, i + g + 1)]
    for by, bx in zip(*np.nonzero(mask)):
        ys, xs = slice(by * S, (by + 1) * S), slice(bx * S, (bx + 1) * S)
        x[ys, xs] = np.median(np.stack([r[ys, xs] for r in refs]), axis=0).astype(np.uint8)
    Image.fromarray(x).save(path, quality=93, subsampling=0)
    for d in ("p", "m"):
        q = os.path.join(REV, d, a.take, files[i])
        if os.path.exists(q):
            os.remove(q)
print("repaired", len(found), "frames; originals in", backup)
