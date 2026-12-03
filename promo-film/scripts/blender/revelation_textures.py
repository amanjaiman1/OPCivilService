"""PROJECT REVELATION — textures for the opening desk: a calm, ambitious plan.

    python revelation_textures.py      # writes public/revelation/tex/*.png

The first film's desk (textures.py) showed preparation going wrong: crossed-out
lists, "redo!", a countdown boxed in red. DoOrDie 2.0 opens before dawn on a
desk that is organised and ambitious, because the film's point is that the
aspirant is doing the work and their ambition deserves a better system, not that
they are failing. So the notebook holds the plan from year to week, a revision
schedule at the app's own intervals (1, 3, 7, 14, 30 and 60 days), and a
small calendar for May 2027 with the Prelims date ringed by hand: a ring and a
dot, the shape of the DoOrDie mark, which the edit lights up into the mark itself.

Handwriting uses Kalam (an Indian handwriting face, OFL) with small per-word
irregularities, as in the first film (the helpers below are copied from
textures.py, which can't be imported without writing its own files). Also
writes a procedural walnut texture, a calmer week plan, sticky notes, book
spines and a clock face. Everything is generic: no real brand or book cover.
"""
import json
import math
import os
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
FONTS = os.path.join(ROOT, "public", "fonts")
OUT = os.path.join(ROOT, "public", "revelation", "tex")
os.makedirs(OUT, exist_ok=True)
rng = random.Random(2027)


def font(name, size, weight=None):
    f = ImageFont.truetype(os.path.join(FONTS, name), size)
    if weight is not None:
        try:
            f.set_variation_by_axes([weight])
        except Exception:
            pass
    return f


KALAM = lambda s: font("Kalam-Regular.ttf", s)
KALAM_B = lambda s: font("Kalam-Bold.ttf", s)
KALAM_L = lambda s: font("Kalam-Light.ttf", s)
POP = lambda s, w="Medium": font(f"Poppins-{w}.ttf", s)
SERIF = lambda s, w=700: font("PlayfairDisplay[wght].ttf", s, w)

INK = [(26, 36, 86), (20, 30, 74), (32, 44, 100)]
PENCIL = (96, 96, 104)
VIOLET = (84, 66, 196)


def paper(w, h, base=(244, 239, 228), noise=6, seed=0):
    r = random.Random(seed)
    im = Image.new("RGB", (w, h), base)
    sp = Image.new("L", (w // 4, h // 4), 128)
    spx = sp.load()
    for y in range(h // 4):
        for x in range(w // 4):
            spx[x, y] = 128 + r.randint(-noise, noise)
    sp = sp.resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.2))
    return Image.composite(im, Image.blend(im, Image.new("RGB", (w, h), (226, 219, 204)), 0.5), sp.point(lambda v: 255 if v > 128 else 200))


def hand(img, xy, text, f, ink=None, jitter=1.0, slant=0.0):
    """Write a line word by word with a hand's small irregularities; returns the x it ended at."""
    x, y = xy
    ink = ink or rng.choice(INK)
    for word in text.split(" "):
        if not word:
            x += f.size * 0.3
            continue
        bbox = f.getbbox(word)
        w, h = bbox[2] + 10, int(f.size * 1.6)
        tile = Image.new("RGBA", (w + 20, h + 20), (0, 0, 0, 0))
        d = ImageDraw.Draw(tile)
        c = tuple(max(0, min(255, v + rng.randint(-10, 10))) for v in ink)
        d.text((10, 10), word, font=f, fill=c + (rng.randint(215, 245),))
        tile = tile.rotate(rng.uniform(-2.0, 2.0) * jitter + slant, resample=Image.BICUBIC, expand=True)
        dy = rng.uniform(-f.size * 0.05, f.size * 0.05) * jitter
        img.alpha_composite(tile, (int(x - 10), int(y - 10 + dy)))
        x += bbox[2] + f.size * rng.uniform(0.26, 0.34)
    return x


def wobbly_line(d, p0, p1, color, width, amp=2.0, seed=None):
    r = random.Random(seed)
    (x0, y0), (x1, y1) = p0, p1
    n = max(8, int(math.hypot(x1 - x0, y1 - y0) / 18))
    pts = [(x0 + (x1 - x0) * i / n + r.uniform(-amp, amp) * 0.3, y0 + (y1 - y0) * i / n + r.uniform(-amp, amp)) for i in range(n + 1)]
    d.line(pts, fill=color, width=width, joint="curve")


def tick(d, x, y, s, color):
    d.line([(x, y + s * 0.5), (x + s * 0.34, y + s * 0.86), (x + s, y - s * 0.1)], fill=color, width=max(4, s // 9), joint="curve")


def ink_ring(img, cx, cy, r, color, width=9, seed=0, turns=1.08):
    """A ring drawn in one pen stroke: slightly uneven, overlapping where it closes."""
    rr = random.Random(seed)
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    pts = []
    n = 220
    wob = [rr.uniform(-1, 1) for _ in range(7)]
    for i in range(n + 1):
        t = i / n
        a = -math.pi / 2 + t * turns * 2 * math.pi  # starts at the top, where the pen came down
        k = 1 + 0.012 * sum(w * math.sin((j + 2) * a + j) for j, w in enumerate(wob)) + 0.02 * (t - 0.5)
        pts.append((cx + r * k * math.cos(a), cy + r * k * math.sin(a)))
    d.line(pts, fill=color + (238,), width=width, joint="curve")
    img.alpha_composite(layer.filter(ImageFilter.GaussianBlur(0.6)))


def notebook():
    """Both pages of the open notebook; also writes notebook.json with where the ringed date is."""
    W, H = 4400, 3000
    im = paper(W, H, seed=5).convert("RGBA")
    d = ImageDraw.Draw(im)
    for page in (0, 1):
        x0 = page * W // 2
        for i in range(25):
            y = 300 + i * 104
            d.line([(x0 + 60, y), (x0 + W // 2 - 60, y)], fill=(160, 182, 216), width=3)
        d.line([(x0 + 330, 150), (x0 + 330, H - 120)], fill=(222, 128, 136), width=4)
    shade = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shade)
    for i in range(220):
        a = int(85 * (1 - i / 220) ** 2.2)
        sd.line([(W // 2 - i, 0), (W // 2 - i, H)], fill=(70, 55, 40, a))
        sd.line([(W // 2 + i, 0), (W // 2 + i, H)], fill=(70, 55, 40, a))
    im.alpha_composite(shade)
    d = ImageDraw.Draw(im)
    mid, small = KALAM(74), KALAM(62)

    # Left page: the plan, from the year down to the week.
    hand(im, (380, 160), "Thu 3 Dec  ·  5:40 am", KALAM_L(66), INK[1])
    hand(im, (380, 292), "THE  PLAN", KALAM_B(104), INK[0])
    wobbly_line(d, (380, 412), (1020, 408), INK[0], 6, 1.5, seed=1)
    rows = [
        ("Year", "Foundation: every GS paper once", True),
        ("December", "Prelims consolidation, 4 mocks", False),
        ("This week", "Polity  ·  1 full mock  ·  10 answers", False),
    ]
    y = 500
    for label, text, done in rows:
        end = hand(im, (400, y), f"{label}:", KALAM_B(74), INK[0])
        end = hand(im, (end + 18, y), text, mid)
        if done:
            tick(d, end + 30, y + 18, 54, INK[0])
        y += 208
    # A neat week, hour by hour.
    hand(im, (400, 1150), "This week", KALAM_B(80), INK[0])
    week = [
        ("Mon", "Polity 3   Eco 2   CSAT 1.5"),
        ("Tue", "Mock 14  +  analysis"),
        ("Wed", "Polity 3   Geo 2   Ethics 2"),
        ("Thu", "Polity 2.5   Eco 2   Socio 2"),
        ("Fri", "Socio 3   CA 1.5   Answers"),
        ("Sat", "Revision   +   Answers x 4"),
        ("Sun", "Light day   ·   plan next week"),
    ]
    y = 1290
    for day, plan in week:
        hand(im, (420, y), day, KALAM_B(68), INK[1])
        hand(im, (640, y), plan, KALAM(66))
        y += 158
    hand(im, (420, 2470), "7 hours a day  ·  up before 6", KALAM(70), PENCIL, slant=1.5)

    # Right page: revision at growing gaps, and the date the year leads to.
    x0 = W // 2 + 380
    hand(im, (x0, 292), "REVISION", KALAM_B(104), INK[0])
    wobbly_line(d, (x0, 412), (x0 + 780, 406), INK[0], 6, 1.5, seed=2)
    x = hand(im, (x0, 500), "Day", KALAM_B(74), INK[0])
    for k, gap in enumerate([1, 3, 7, 14, 30, 60]):
        x = hand(im, (x + 12, 500), str(gap), KALAM_B(78), VIOLET)
        if k < 5:
            x = hand(im, (x + 6, 500), "->", KALAM(66), INK[1])
    items = [
        ("Fundamental Rights", "3rd revision", True),
        ("Parliament", "new today", False),
        ("Monsoon system", "2nd revision", True),
        ("Weber, ideal type", "1st revision", True),
    ]
    y = 708
    for topic, note, done in items:
        end = hand(im, (x0 + 20, y), topic, mid)
        hand(im, (end + 30, y + 6), f"·  {note}", small, PENCIL)
        if done:
            tick(d, x0 - 70, y + 18, 46, INK[0])
        else:
            d.ellipse([(x0 - 62, y + 26), (x0 - 30, y + 58)], outline=VIOLET, width=6)
        y += 158

    # May 2027, a small calendar, with the 23rd ringed.
    cx0, cy0 = x0 + 120, 1560
    hand(im, (cx0, cy0 - 160), "May 2027", KALAM_B(84), INK[0])
    hand(im, (cx0 + 600, cy0 - 150), "Prelims", KALAM(70), PENCIL, slant=-2)
    cell_w, cell_h = 190, 172
    names = ["M", "T", "W", "T", "F", "S", "S"]
    for i, n in enumerate(names):
        hand(im, (cx0 + i * cell_w + 40, cy0), n, KALAM_B(58), INK[1], jitter=0.6)
    ring = None
    # May 2027 starts on a Saturday.
    day = 1
    for row in range(5):
        for col in range(7):
            if row == 0 and col < 5:
                continue
            if day > 31:
                break
            x = cx0 + col * cell_w + 30
            y = cy0 + 120 + row * cell_h
            hand(im, (x, y), f"{day:>2}" if day >= 10 else f" {day}", KALAM(62), INK[2], jitter=0.5)
            if day == 23:
                ring = (x + 52, y + 46)
            day += 1
    # The ring: one pen stroke from the top, a dot where the pen first touched,
    # and a short stroke into the ring, the way the mark is drawn.
    r = 98
    ink_ring(im, ring[0], ring[1], r, VIOLET, width=10, seed=7)
    d = ImageDraw.Draw(im)
    top = (ring[0], ring[1] - r)
    d.ellipse([(top[0] - 18, top[1] - 18), (top[0] + 18, top[1] + 18)], fill=VIOLET)
    wobbly_line(d, (top[0], top[1] + 14), (top[0] + 2, top[1] + 56), VIOLET, 8, 0.8, seed=3)
    hand(im, (x0 + 60, 2640), "one plan  ·  one place", KALAM(70), PENCIL, slant=-1.5)
    im.convert("RGB").save(os.path.join(OUT, "notebook.png"))
    with open(os.path.join(OUT, "notebook.json"), "w") as f:
        json.dump({"size": [W, H], "ring": {"x": ring[0], "y": ring[1], "r": r}}, f)
    return ring


def week_plan():
    W, H = 2100, 2970
    im = paper(W, H, base=(246, 246, 243), noise=3, seed=8).convert("RGBA")
    d = ImageDraw.Draw(im)
    d.text((140, 120), "STUDY PLAN  —  WEEK 49", font=POP(64, "SemiBold"), fill=(40, 40, 46))
    d.text((140, 210), "Prelims 2027  ·  7 h a day  ·  revision every morning", font=POP(40, "Regular"), fill=(90, 90, 96))
    days = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]
    slots = ["05:45", "08:00", "10:30", "14:00", "16:30", "19:00", "21:30"]
    plan = [
        ["Revision", "Revision", "Revision", "Revision", "Revision", "Revision", "Plan"],
        ["Polity", "Mock 14", "Polity", "Polity", "Sociology", "Answers", "Rest"],
        ["Polity", "Mock 14", "Geography", "Polity", "Sociology", "Answers", "Reading"],
        ["Economy", "Analysis", "Ethics", "Economy", "CA", "Revision", "Rest"],
        ["CSAT", "Analysis", "Ethics", "Sociology", "Answers", "CSAT", "Review"],
        ["CA", "CA", "CA", "CA", "CA", "CA", "CA"],
        ["Notes", "Notes", "Notes", "Notes", "Notes", "Notes", "Plan"],
    ]
    tint = {"Revision": (214, 206, 255), "Mock 14": (255, 222, 200), "Analysis": (255, 222, 200), "Answers": (204, 236, 214)}
    gx, gy, cw, ch = 300, 360, 250, 330
    for i, day in enumerate(days):
        d.text((gx + i * cw + 70, gy - 70), day, font=POP(40, "SemiBold"), fill=(50, 50, 56))
    for j, t in enumerate(slots):
        d.text((120, gy + j * ch + 130), t, font=POP(38, "Regular"), fill=(80, 80, 86))
        for i in range(7):
            x, y = gx + i * cw, gy + j * ch
            d.rectangle([(x, y), (x + cw, y + ch)], outline=(168, 168, 174), width=3)
            s = plan[j][i]
            if s in tint:
                d.rectangle([(x + 10, y + 110), (x + cw - 10, y + 210)], fill=tint[s])
            d.text((x + 22, y + 130), s, font=POP(40, "Medium"), fill=(44, 44, 52))
    for (i, j) in [(0, 1), (0, 2), (1, 1), (1, 2), (2, 1), (2, 2)]:
        x, y = gx + i * cw, gy + j * ch
        tick(d, x + cw - 90, y + 30, 50, INK[0])
    im.convert("RGB").save(os.path.join(OUT, "weekplan.png"))


def sticky(name, color, lines, rot=0):
    S = 1100
    im = Image.new("RGBA", (S, S), color + (255,))
    shade = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shade)
    for i in range(140):
        sd.line([(0, i), (S, i)], fill=(0, 0, 0, int(30 * (1 - i / 140) ** 2)))
        sd.line([(0, S - 140 + i), (S, S - 140 + i)], fill=(90, 70, 0, int(36 * (i / 140) ** 2)))
    im.alpha_composite(shade)
    y = 200
    for ln in lines:
        hand(im, (110, y), ln, KALAM_B(124), (30, 30, 40), jitter=1.2, slant=rot)
        y += 200
    im.convert("RGB").save(os.path.join(OUT, f"{name}.png"))


def walnut():
    """Quartered walnut: long grain, darker streaks, a little figure. 4096 × 2048."""
    W, H = 4096, 2048
    r = np.random.default_rng(1857)
    x = np.linspace(0, 1, W)[None, :]
    y = np.linspace(0, 1, H)[:, None]
    def smooth_noise(scale_x, scale_y, seed):
        g = np.random.default_rng(seed).standard_normal((scale_y, scale_x))
        im = Image.fromarray(((g - g.min()) / (g.max() - g.min()) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)
        return np.asarray(im, dtype=np.float32) / 255.0
    warp = smooth_noise(6, 24, 1) * 0.9 + smooth_noise(24, 96, 2) * 0.25
    grain = np.sin((y * 210 + warp * 9.0) * math.pi) * 0.5 + 0.5
    fine = np.sin((y * 1400 + warp * 30.0 + smooth_noise(80, 400, 3) * 4) * math.pi) * 0.5 + 0.5
    streak = smooth_noise(3, 40, 4)
    v = 0.55 * grain + 0.2 * fine + 0.35 * streak
    v = (v - v.min()) / (v.max() - v.min())
    dark = np.array([42, 24, 14], dtype=np.float32)
    light = np.array([118, 74, 44], dtype=np.float32)
    img = dark + (light - dark) * (v[..., None] ** 1.35)
    img += r.normal(0, 2.2, img.shape)
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)).save(os.path.join(OUT, "walnut.png"))


def clock_face():
    S = 1400
    im = Image.new("RGB", (S, S), (240, 238, 232))
    d = ImageDraw.Draw(im)
    c = S / 2
    for i in range(60):
        a = math.radians(i * 6)
        r1 = c * 0.92
        r0 = c * (0.82 if i % 5 == 0 else 0.88)
        d.line([(c + r0 * math.sin(a), c - r0 * math.cos(a)), (c + r1 * math.sin(a), c - r1 * math.cos(a))], fill=(30, 30, 34), width=12 if i % 5 == 0 else 4)
    f = POP(120, "Medium")
    for h in range(1, 13):
        a = math.radians(h * 30)
        rr = c * 0.66
        t = str(h)
        bb = f.getbbox(t)
        d.text((c + rr * math.sin(a) - (bb[2] - bb[0]) / 2 - bb[0], c - rr * math.cos(a) - (bb[3] - bb[1]) / 2 - bb[1]), t, font=f, fill=(28, 28, 32))
    im.save(os.path.join(OUT, "clock.png"))


def spines():
    titles = [
        ("INDIAN POLITY", (32, 58, 112), (232, 214, 160)),
        ("MODERN INDIA", (118, 30, 36), (236, 226, 206)),
        ("INDIAN ECONOMY", (26, 92, 78), (236, 236, 226)),
        ("GEOGRAPHY", (180, 128, 40), (30, 30, 30)),
        ("ENVIRONMENT", (52, 110, 54), (240, 240, 230)),
        ("ETHICS & INTEGRITY", (70, 60, 110), (236, 226, 206)),
        ("ART & CULTURE", (140, 70, 40), (240, 230, 210)),
    ]
    for i, (t, bg, fg) in enumerate(titles):
        W, H = 2400, 300
        im = Image.new("RGB", (W, H), bg)
        d = ImageDraw.Draw(im)
        for k in range(H):
            shade = int(26 * abs(k / H - 0.5))
            d.line([(0, k), (W, k)], fill=tuple(max(0, v - shade) for v in bg))
        d.rectangle([(70, 30), (80, H - 30)], fill=fg)
        d.rectangle([(W - 80, 30), (W - 70, H - 30)], fill=fg)
        f = SERIF(120, 700)
        bb = f.getbbox(t)
        d.text(((W - (bb[2] - bb[0])) / 2, (H - (bb[3] - bb[1])) / 2 - bb[1]), t, font=f, fill=fg)
        im.save(os.path.join(OUT, f"spine{i}.png"))


def printout(name, title, lines, seed):
    """A printed sheet (the first film's PYQ and current-affairs printouts, same content)."""
    W, H = 2100, 2970
    r = random.Random(seed)
    im = paper(W, H, base=(244, 243, 238), noise=3, seed=seed).convert("RGBA")
    d = ImageDraw.Draw(im)
    d.text((150, 140), title, font=POP(66, "SemiBold"), fill=(36, 36, 42))
    d.line([(150, 250), (W - 150, 250)], fill=(60, 60, 66), width=4)
    y = 320
    body = POP(40, "Regular")
    for ln in lines:
        d.text((150, y), ln, font=body if not ln.endswith(":") else POP(44, "SemiBold"), fill=(46, 46, 52))
        y += 74 if ln else 40
        if r.random() < 0.18 and ln:
            ov = Image.new("RGBA", im.size, (0, 0, 0, 0))
            ImageDraw.Draw(ov).rectangle([(140, y - 76), (150 + body.getbbox(ln)[2] + 10, y - 22)], fill=r.choice([(255, 236, 120, 120), (170, 230, 190, 120), (214, 204, 250, 130)]))
            im.alpha_composite(ov)
            d = ImageDraw.Draw(im)
    im.convert("RGB").save(os.path.join(OUT, f"{name}.png"))


def dawn_window():
    """The sky before sunrise, for the window behind the desk (seen out of focus)."""
    W, H = 1600, 1200
    y = np.linspace(0, 1, H)[:, None, None]
    top = np.array([16, 22, 58], dtype=np.float32)
    midc = np.array([62, 70, 140], dtype=np.float32)
    low = np.array([238, 168, 140], dtype=np.float32)
    img = np.where(y < 0.62, top + (midc - top) * (y / 0.62), midc + (low - midc) * (np.clip(y - 0.62, 0, None) / 0.38) ** 1.4)
    img = np.repeat(img, W, axis=1)
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(os.path.join(OUT, "dawn.png"))


if __name__ == "__main__":
    ring = notebook()
    week_plan()
    sticky("sticky_mint", (172, 226, 196), ["Up before", "six."], rot=-1)
    sticky("sticky_yellow", (247, 226, 107), ["Mock 14", "Tuesday"], rot=-2)
    sticky("sticky_lilac", (214, 204, 250), ["Revise first,", "then new."], rot=2)
    walnut()
    clock_face()
    spines()
    dawn_window()
    printout("pyq", "PRELIMS PYQ  —  POLITY  (2013-2024)", [
        "Q1. Consider the following statements about the", "      Comptroller and Auditor General of India:", "      1. He is appointed by the President.", "      2. He holds office for six years.", "",
        "Q2. Which of the following rights cannot be", "      suspended during a national emergency?", "",
        "Q3. With reference to Parliamentary committees,", "      consider the following statements:", "      1. The Estimates Committee has no member", "          from the Rajya Sabha.", "",
        "Q4. The quorum of the Lok Sabha is:", "      (a) one-fifth   (b) one-tenth", "      (c) one-third   (d) one-half", "",
        "Q5. Consider the following about the", "      Finance Commission:", "      1. It is constituted under Article 280.", "",
    ], 11)
    printout("notes", "CURRENT AFFAIRS  —  NOVEMBER NOTES", [
        "Economy:", "  - Monetary policy review: key points", "  - CPI and WPI: the trend", "",
        "Environment:", "  - A new biodiversity report: the numbers", "  - Wetlands and Ramsar sites", "",
        "International:", "  - Bilateral summit outcomes", "",
        "Polity:", "  - Supreme Court judgment on federalism", "  - Committee report tabled", "",
        "Science & Tech:", "  - Space mission milestones", "",
        "Schemes:", "  - Rural housing: features, coverage",
    ], 13)
    print("ring at", ring, "textures in", OUT, sorted(os.listdir(OUT)))
