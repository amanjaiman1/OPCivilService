"""Where things happen in a take: frame-to-frame change, summarised.

    python events.py <take-dir> [...] [--thr 0.8] [--big 6]

For each take, every frame is decoded at 1/8 size (JPEG DCT scaling, fast),
compared with the previous one, and runs of change are printed as
`start-end(peak)`; big jumps (a dialog opening, a page changing) are marked
with *. Used to time the edit to what the app actually did on camera.
"""
import argparse
import os

import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument("takes", nargs="+")
ap.add_argument("--thr", type=float, default=0.8)
ap.add_argument("--big", type=float, default=6.0)
a = ap.parse_args()

for take in a.takes:
    files = sorted(f for f in os.listdir(take) if f.endswith(".jpg"))
    prev, diffs = None, []
    for f in files:
        im = Image.open(os.path.join(take, f))
        im.draft("L", (im.width // 8, im.height // 8))
        x = np.asarray(im.convert("L"), dtype=np.float32)
        diffs.append(0.0 if prev is None or prev.shape != x.shape else float(np.mean(np.abs(x - prev))))
        prev = x
    runs, i = [], 0
    while i < len(diffs):
        if diffs[i] > a.thr:
            j = i
            while j + 1 < len(diffs) and max(diffs[j + 1 : j + 4] or [0]) > a.thr:
                j += 1
            peak = max(range(i, j + 1), key=lambda k: diffs[k])
            runs.append(f"{i}-{j}({diffs[peak]:.1f}{'*' if diffs[peak] > a.big else ''}@{peak})")
            i = j + 1
        else:
            i += 1
    print(f"{os.path.basename(take.rstrip('/'))} [{len(files)}]: " + " ".join(runs))
