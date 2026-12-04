"""The Focus Edition's frame cache: reuse every 4K master frame that hasn't changed.

    python scripts/render/focus_reuse.py            # link the reusable frames, list the rest
    python scripts/render/focus_reuse.py --dry-run  # only report

The Focus Edition (src/FilmFocus.tsx) plays the original scenes S01-S07 and
S10 on their own clock offsets (timeline-focus.json: old time = new time +
offset). A new frame shows exactly what an old master frame showed when, in
both films, that scene is the only one on screen (no transition, nothing
under or over it) at the matching moment. Those frames are hard-linked from
.work/frames (no copy, no re-encode); everything else (the new scenes and
every transition) is listed for rendering.

Writes .work/frames-focus/frame-NNNN.jpeg links and
.work/frames-focus/render-list.txt (comma-separated frame ranges, for
scripts/render/frames.mjs).
"""
import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
FPS = 60
TOTAL = 7200
OLD = json.load(open(os.path.join(ROOT, "src", "lib", "timeline.json")))
NEW = json.load(open(os.path.join(ROOT, "src", "lib", "timeline-focus.json")))
SRC = os.path.join(ROOT, ".work", "frames")
DST = os.path.join(ROOT, ".work", "frames-focus")

# Pre- and post-roll (seconds): the same table as Film.tsx and FilmFocus.tsx.
ROLL = {
    "S01": (0, 0), "S02": (0.6, 0.5), "S03": (0.4, 0.6), "S04": (0.2, 0.5), "S05": (0.3, 0.5), "S06": (0.3, 0.5),
    "S07": (0.3, 0.4), "S08": (0.3, 0.5), "S09": (0.5, 0.5), "S10": (0.3, 0.5), "S11": (0.2, 0.6), "S12": (0.4, 0),
    "S08F": (0.3, 0.65), "S09F": (0.5, 0.5), "S11F": (0.2, 0.6), "S12F": (0.4, 0),
}


def ranges(sections):
    out = []
    for s in sections:
        pre, post = ROLL[s["id"]]
        a = max(0, round((s["from"] - pre) * FPS))
        b = min(TOTAL, round((s["to"] + post) * FPS))
        out.append((s["id"], a, b, s.get("offset")))
    return out


def on_screen(rs, f):
    return [r for r in rs if r[1] <= f < r[2]]


def source(old, new, n):
    """The old frame that shows exactly new frame n, or None.

    Every scene on screen at n must be an original scene on one shared
    offset, and the old film must have had the same scenes on screen at the
    matching frame, each starting the same distance earlier (so its clock,
    and any fade into it, match too)."""
    now = on_screen(new, n)
    if not now or any(r[3] is None for r in now) or len({r[3] for r in now}) != 1:
        return None
    d = round(now[0][3] * FPS)
    k = n + d
    if not 0 <= k < TOTAL:
        return None
    then = {r[0]: r for r in on_screen(old, k)}
    if set(then) != {r[0] for r in now}:
        return None
    if any(then[r[0]][1] != r[1] + d for r in now):
        return None
    return k


def main(dry):
    old, new = ranges(OLD["sections"]), ranges(NEW["sections"])
    reuse, render = {}, []
    for n in range(TOTAL):
        k = source(old, new, n)
        if k is not None:
            reuse[n] = k
        else:
            render.append(n)
    spans, start = [], None
    for i, n in enumerate(render):
        if start is None:
            start = n
        if i == len(render) - 1 or render[i + 1] != n + 1:
            spans.append((start, n))
            start = None
    print(f"reuse {len(reuse)} frames, render {len(render)} frames in {len(spans)} spans")
    for a, b in spans:
        print(f"  render {a}-{b} ({b - a + 1} frames, {a / FPS:.2f}-{(b + 1) / FPS:.2f} s)")
    if dry:
        return
    os.makedirs(DST, exist_ok=True)
    for n, k in reuse.items():
        src, dst = os.path.join(SRC, f"frame-{k:04d}.jpeg"), os.path.join(DST, f"frame-{n:04d}.jpeg")
        if not os.path.exists(src):
            raise SystemExit(f"missing {src}")
        if os.path.exists(dst):
            os.remove(dst)
        os.link(src, dst)
    open(os.path.join(DST, "render-list.txt"), "w").write(",".join(f"{a}-{b}" for a, b in spans))
    json.dump({str(n): k for n, k in reuse.items()}, open(os.path.join(DST, "reuse.json"), "w"))


if __name__ == "__main__":
    main("--dry-run" in sys.argv)
