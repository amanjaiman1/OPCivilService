"""Textures for Environment A, "Midnight Reality": the study desk of the opening.

    python scripts/blender/textures.py      # writes .work/tex/*.png

The notebook (an unfinished plan for today), a highlighted Polity textbook,
a wall calendar for December 2026, sticky notes, a printed timetable, the
laptop's scattered tools, book spines, the clock face and the walnut desk.

Dates follow the film's day: Friday 4 December 2026, day 150 of the
fictional aspirant's preparation, 170 days before Prelims on 23 May 2027
(UPSC's calendar for 2027, src/content/upsc-calendar.ts).

Handwriting uses Kalam (an Indian handwriting face, OFL) with small random
rotations, baseline drift and ink variation per word, so it reads as
written rather than typed. The textbook prints wording close to Part III of
the Constitution of India (a public document); no real book, brand or
publisher appears anywhere.
"""
import math
import os
import random

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
FONTS = os.path.join(ROOT, "public", "fonts")
OUT = os.path.join(ROOT, ".work", "tex")
os.makedirs(OUT, exist_ok=True)
rng = random.Random(2026)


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
SERIF = lambda s, w=500: font("PlayfairDisplay-Variable.ttf", s, w)

INK = [(26, 38, 92), (20, 30, 76), (32, 44, 104)]
PENCIL = (96, 94, 98)
RED = (172, 34, 40)


def paper(w, h, base=(241, 235, 222), noise=6, seed=0, warm=(224, 214, 196)):
    """Paper with fibre speckle (cheap at 4K: speckle at quarter size, then blur)."""
    r = random.Random(seed)
    im = Image.new("RGB", (w, h), base)
    sp = Image.new("L", (w // 4, h // 4), 128)
    spx = sp.load()
    for y in range(h // 4):
        for x in range(w // 4):
            spx[x, y] = 128 + r.randint(-noise, noise)
    sp = sp.resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.2))
    return Image.composite(im, Image.blend(im, Image.new("RGB", (w, h), warm), 0.5), sp.point(lambda v: 255 if v > 128 else 200))


def hand(img, xy, text, f, ink=None, jitter=1.0, slant=0.0, alpha=(215, 245)):
    """Write a line word by word with a hand's small irregularities. Returns the end x."""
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
        d.text((10, 10), word, font=f, fill=c + (rng.randint(*alpha),))
        tile = tile.rotate(rng.uniform(-2.2, 2.2) * jitter + slant, resample=Image.BICUBIC, expand=True)
        dy = rng.uniform(-f.size * 0.06, f.size * 0.06) * jitter
        img.alpha_composite(tile, (int(x - 10), int(y - 10 + dy)))
        x += bbox[2] + f.size * rng.uniform(0.26, 0.36)
    return x


def wobbly_line(d, p0, p1, color, width, amp=2.0, seed=None):
    r = random.Random(seed)
    (x0, y0), (x1, y1) = p0, p1
    n = max(8, int(math.hypot(x1 - x0, y1 - y0) / 18))
    pts = [(x0 + (x1 - x0) * i / n + r.uniform(-amp, amp) * 0.3, y0 + (y1 - y0) * i / n + r.uniform(-amp, amp)) for i in range(n + 1)]
    d.line(pts, fill=color, width=width, joint="curve")


def box(d, x, y, s, color, ticked=False):
    wobbly_line(d, (x, y), (x + s, y + 1), color, 4, 1.2)
    wobbly_line(d, (x + s, y), (x + s - 1, y + s), color, 4, 1.2)
    wobbly_line(d, (x + s, y + s), (x, y + s - 1), color, 4, 1.2)
    wobbly_line(d, (x, y + s), (x + 1, y), color, 4, 1.2)
    if ticked:
        d.line([(x + s * 0.15, y + s * 0.5), (x + s * 0.42, y + s * 0.85), (x + s * 1.15, y - s * 0.35)], fill=color, width=6, joint="curve")


def highlight(img, rect, color=(255, 226, 64), alpha=118, seed=0):
    """A highlighter stroke: translucent, a little uneven at the ends."""
    r = random.Random(seed)
    x0, y0, x1, y1 = rect
    ov = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for k in range(3):
        dy = r.uniform(-3, 3)
        d.rounded_rectangle([(x0 + r.uniform(-6, 6), y0 + dy), (x1 + r.uniform(-8, 8), y1 + dy)], radius=10, fill=color + (alpha // 2,))
    img.alpha_composite(ov.filter(ImageFilter.GaussianBlur(1.6)))


def notebook():
    """Today's plan, half done: the unfinished list the film opens on."""
    W, H = 4400, 3000
    im = paper(W, H, seed=3).convert("RGBA")
    d = ImageDraw.Draw(im)
    for page in (0, 1):
        x0 = page * W // 2
        for i in range(25):
            y = 300 + i * 104
            d.line([(x0 + 60, y), (x0 + W // 2 - 60, y)], fill=(150, 176, 214), width=3)
        d.line([(x0 + 330, 150), (x0 + 330, H - 120)], fill=(222, 120, 128), width=4)
    shade = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shade)
    for i in range(220):
        a = int(85 * (1 - i / 220) ** 2.2)
        sd.line([(W // 2 - i, 0), (W // 2 - i, H)], fill=(70, 55, 40, a))
        sd.line([(W // 2 + i, 0), (W // 2 + i, H)], fill=(70, 55, 40, a))
    im.alpha_composite(shade)
    d = ImageDraw.Draw(im)

    mid, small = KALAM(74), KALAM(62)
    hand(im, (380, 170), "Fri 4 Dec  ·  Day 150", KALAM_B(70), INK[1])
    hand(im, (380, 300), "TODAY", KALAM_B(96), INK[0])
    d.line([(380, 412), (900, 406)], fill=INK[0], width=6)
    tasks = [
        ("Polity — Fundamental Rights, Art. 12-35", True, False),
        ("The Hindu + 2 editorials", True, False),
        ("Revise Parliament & committees", True, False),
        ("Economy: inflation, repo rate, WPI vs CPI", False, False),
        ("Mock 10 — analyse every mistake", False, False),
        ("Answer writing x 2  (GS2)", False, False),
        ("CSAT — 20 Qs comprehension", False, False),
        ("Revise Art & Culture", False, True),
        ("Walk 2 km. Sleep by 11.", False, False),
    ]
    y = 500
    for text, done, struck in tasks:
        box(d, 392, y + 22, 52, INK[0], ticked=done)
        end = hand(im, (480, y), text, mid)
        if struck:
            wobbly_line(d, (470, y + 60), (end, y + 52), INK[0], 6, 3, seed=5)
            hand(im, (end + 30, y - 6), "tomorrow?", small, RED)
        if "every mistake" in text:
            for k in range(2):
                d.ellipse([(end - 320 - k * 8, y - 14 - k * 5), (end + 40 + k * 6, y + 112 + k * 4)], outline=RED, width=6)
        y += 208
    hand(im, (430, 2420), "hours yesterday? 6? 7?", KALAM(68), PENCIL, slant=3)
    hand(im, (430, 2560), "syllabus done ~40% ?", KALAM(68), PENCIL, slant=2)
    wobbly_line(d, (1180, 2660), (1650, 2620), PENCIL, 4, 4)

    x0 = W // 2 + 380
    hand(im, (x0, 300), "REVISION ?", KALAM_B(92), INK[0])
    d.line([(x0, 410), (x0 + 700, 404)], fill=INK[0], width=6)
    rows = [
        "Day 1  ->  Day 3  ->  Day 7  ->  Day 14",
        "Polity  FR  —  last revised ???",
        "Geography  —  monsoon  (again)",
        "Ethics  —  not started",
        "Sociology  —  Durkheim / Weber",
    ]
    y = 520
    for r in rows:
        hand(im, (x0, y), r, mid)
        y += 208
    wobbly_line(d, (x0 + 640, 730), (x0 + 1300, 720), INK[0], 6, 3, seed=9)
    hand(im, (x0 + 1340, 680), "redo!", small, RED)
    bx, by = x0 + 80, 1700
    for k in range(3):
        d.rounded_rectangle([(bx - 20 - k * 6, by - 20 - k * 4), (bx + 1240 + k * 5, by + 300 + k * 6)], radius=40, outline=RED, width=5)
    hand(im, (bx + 40, by + 20), "PRELIMS:  170 days", KALAM_B(120), RED)
    hand(im, (bx + 60, by + 170), "mocks done: 10   target: 30 ?", KALAM(70), INK[2])
    hand(im, (x0, 2240), "am I actually moving forward?", KALAM(70), PENCIL, slant=-2)
    hand(im, (x0, 2400), "what do I revise first??", KALAM(76), PENCIL, slant=-3)
    im.convert("RGB").save(os.path.join(OUT, "notebook.png"))


TEXT_LEFT = [
    ("h", "PART III — FUNDAMENTAL RIGHTS"),
    ("s", "Right to Equality"),
    ("p", "14. Equality before law. — The State shall not deny to any person equality before the law or the equal protection of the laws within the territory of India.", True),
    ("p", "15. Prohibition of discrimination on grounds of religion, race, caste, sex or place of birth. — (1) The State shall not discriminate against any citizen on grounds only of religion, race, caste, sex, place of birth or any of them.", False),
    ("p", "16. Equality of opportunity in matters of public employment. — (1) There shall be equality of opportunity for all citizens in matters relating to employment or appointment to any office under the State.", False),
    ("p", "17. Abolition of Untouchability. — \"Untouchability\" is abolished and its practice in any form is forbidden.", True),
    ("p", "18. Abolition of titles. — (1) No title, not being a military or academic distinction, shall be conferred by the State.", False),
]
TEXT_RIGHT = [
    ("s", "Right to Freedom"),
    ("p", "19. Protection of certain rights regarding freedom of speech, etc. — (1) All citizens shall have the right — (a) to freedom of speech and expression; (b) to assemble peaceably and without arms; (c) to form associations or unions;", False),
    ("p", "20. Protection in respect of conviction for offences. — (1) No person shall be convicted of any offence except for violation of a law in force at the time of the commission of the act charged as an offence.", True),
    ("p", "21. Protection of life and personal liberty. — No person shall be deprived of his life or personal liberty except according to procedure established by law.", True),
    ("p", "21A. Right to education. — The State shall provide free and compulsory education to all children of the age of six to fourteen years.", False),
    ("p", "22. Protection against arrest and detention in certain cases.", False),
]


def wrap(text, f, width):
    words, lines, cur = text.split(" "), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if f.getlength(t) > width and cur:
            lines.append(cur)
            cur = w
        else:
            cur = t
    if cur:
        lines.append(cur)
    return lines


def textbook():
    """Two printed pages on Fundamental Rights, read hard: highlights, underlines, margin notes."""
    W, H = 4200, 2800
    im = paper(W, H, base=(239, 233, 218), noise=4, seed=21, warm=(228, 219, 200)).convert("RGBA")
    shade = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shade)
    for i in range(260):
        a = int(110 * (1 - i / 260) ** 2.4)
        sd.line([(W // 2 - i, 0), (W // 2 - i, H)], fill=(60, 48, 34, a))
        sd.line([(W // 2 + i, 0), (W // 2 + i, H)], fill=(60, 48, 34, a))
    im.alpha_composite(shade)
    body, sub, head = SERIF(58, 420), SERIF(70, 700), POP(46, "SemiBold")
    hl_seed = 0
    for page, blocks in ((0, TEXT_LEFT), (1, TEXT_RIGHT)):
        x0 = 260 + page * (W // 2)
        width = W // 2 - 520
        y = 230
        d = ImageDraw.Draw(im)
        d.text((x0, 120), "THE CONSTITUTION OF INDIA  ·  PART III" if page == 0 else "FUNDAMENTAL RIGHTS", font=POP(34, "Medium"), fill=(110, 100, 90))
        d.text((x0 + width - 60, H - 150), str(44 + page), font=POP(36, "Regular"), fill=(110, 100, 90))
        for b in blocks:
            kind, text = b[0], b[1]
            if kind == "h":
                d.text((x0, y), text, font=head, fill=(40, 34, 30))
                y += 110
                continue
            if kind == "s":
                d.text((x0, y + 20), text, font=sub, fill=(52, 40, 34))
                y += 130
                continue
            lines = wrap(text, body, width)
            marked = b[2]
            for i, ln in enumerate(lines):
                if marked and i < 3:
                    hl_seed += 1
                    highlight(im, (x0 - 8, y + 6, x0 + body.getlength(ln) + 8, y + 74), seed=hl_seed)
                d = ImageDraw.Draw(im)
                d.text((x0, y), ln, font=body, fill=(36, 30, 28))
                y += 84
            y += 38
        # A pencil underline and a margin note on each page.
        d = ImageDraw.Draw(im)
    wobbly_line(ImageDraw.Draw(im), (W // 2 + 260, 1690), (W // 2 + 1500, 1682), PENCIL, 5, 2.5, seed=4)
    hand(im, (W - 230 - 10, 1500), "!!", KALAM_B(110), RED, slant=-6)
    hand(im, (60, 1150), "PYQ", KALAM_B(70), RED, slant=8)
    hand(im, (W // 2 + 300, 2470), "Art 20 + 21: cannot be suspended in Emergency (44th Amdt)", KALAM(60), INK[0], slant=-1)
    im.convert("RGB").save(os.path.join(OUT, "textbook.png"))


def calendar():
    """December 2026 on the wall: three days crossed off, today ringed, the exam far away."""
    W, H = 2400, 3000
    im = paper(W, H, base=(246, 244, 239), noise=3, seed=31, warm=(236, 232, 224)).convert("RGBA")
    d = ImageDraw.Draw(im)
    d.text((160, 150), "DECEMBER", font=POP(150, "SemiBold"), fill=(34, 34, 40))
    d.text((170, 340), "2026", font=POP(90, "Light"), fill=(120, 118, 122))
    days = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]
    gx, gy, cw, ch = 140, 640, 303, 400
    for i, name in enumerate(days):
        d.text((gx + i * cw + 22, gy - 90), name, font=POP(46, "SemiBold"), fill=(150, 42, 50) if i == 6 else (70, 70, 78))
    # 1 December 2026 is a Tuesday.
    first = 1
    for n in range(1, 32):
        idx = first + n - 1
        r, c = divmod(idx, 7)
        x, y = gx + c * cw, gy + r * ch
        d.rectangle([(x, y), (x + cw, y + ch)], outline=(196, 194, 198), width=3)
        d.text((x + 24, y + 18), str(n), font=POP(78, "Medium"), fill=(150, 42, 50) if c == 6 else (52, 52, 60))
        if n < 4:
            wobbly_line(d, (x + 30, y + 40), (x + cw - 30, y + ch - 40), RED, 10, 4, seed=n)
            wobbly_line(d, (x + cw - 30, y + 40), (x + 30, y + ch - 40), RED, 10, 4, seed=n + 40)
        if n == 4:
            for k in range(2):
                d.ellipse([(x + 8 - k * 6, y + 4 - k * 4), (x + 150 + k * 6, y + 128 + k * 5)], outline=RED, width=7)
    notes = {10: "Mock", 17: "Mock", 24: "Mock", 12: "weekly test", 19: "weekly test", 31: "review"}
    for n, note in notes.items():
        idx = first + n - 1
        r, c = divmod(idx, 7)
        hand(im, (gx + c * cw + 26, gy + r * ch + 160), note, KALAM(64), INK[0])
    hand(im, (180, H - 300), "Prelims  —  23 May 2027", KALAM_B(96), RED, slant=-1)
    im.convert("RGB").save(os.path.join(OUT, "calendar.png"))


def timetable():
    W, H = 2100, 2970
    im = paper(W, H, base=(246, 246, 243), noise=3, seed=7).convert("RGBA")
    d = ImageDraw.Draw(im)
    d.text((140, 120), "STUDY TIMETABLE  —  WEEK 22", font=POP(64, "SemiBold"), fill=(40, 40, 46))
    d.text((140, 210), "Prelims 2027  ·  target 8 h / day", font=POP(40, "Regular"), fill=(90, 90, 96))
    days = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]
    times = ["06:00", "08:00", "10:00", "13:00", "15:00", "17:00", "20:00", "22:00"]
    subjects = ["Polity", "Economy", "Geo", "History", "Ethics", "CSAT", "Optional", "Revision", "Mock", "CA"]
    gx, gy, cw, ch = 300, 360, 250, 300
    for i, day in enumerate(days):
        d.text((gx + i * cw + 70, gy - 70), day, font=POP(40, "SemiBold"), fill=(50, 50, 56))
    hl = [(255, 236, 120), (170, 230, 190), (160, 210, 255), (255, 182, 210)]
    for j, t in enumerate(times):
        d.text((120, gy + j * ch + 110), t, font=POP(38, "Regular"), fill=(80, 80, 86))
        for i in range(7):
            x, y = gx + i * cw, gy + j * ch
            d.rectangle([(x, y), (x + cw, y + ch)], outline=(160, 160, 166), width=3)
            s = subjects[(i * 3 + j * 7) % len(subjects)]
            if rng.random() < 0.28:
                d.rectangle([(x + 10, y + 90), (x + cw - 10, y + 190)], fill=rng.choice(hl))
            d.text((x + 24, y + 110), s, font=POP(42, "Medium"), fill=(44, 44, 52))
    for (i, j, note) in [(2, 3, "skip"), (4, 6, "-> Sat"), (6, 1, "mock?"), (1, 7, "late")]:
        x, y = gx + i * cw, gy + j * ch
        wobbly_line(d, (x + 20, y + 150), (x + cw - 20, y + 140), PENCIL, 5, 3)
        hand(im, (x + 30, y + 200), note, KALAM(56), PENCIL)
    im.convert("RGB").save(os.path.join(OUT, "timetable.png"))


def sticky(name, color, lines, rot=0):
    S = 1100
    im = Image.new("RGBA", (S, S), color + (255,))
    shade = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shade)
    for i in range(140):
        sd.line([(0, i), (S, i)], fill=(0, 0, 0, int(30 * (1 - i / 140) ** 2)))
        sd.line([(0, S - 140 + i), (S, S - 140 + i)], fill=(90, 70, 0, int(36 * (i / 140) ** 2)))
    im.alpha_composite(shade)
    y = 170
    for ln in lines:
        hand(im, (110, y), ln, KALAM_B(120), (30, 30, 40), jitter=1.4, slant=rot)
        y += 190
    im.convert("RGB").save(os.path.join(OUT, f"{name}.png"))


def laptop_screen():
    """A laptop full of separate tools: a spreadsheet, a calendar, a to-do list, notes, a timer."""
    W, H = 2880, 1800
    im = Image.new("RGB", (W, H), (22, 26, 34))
    d = ImageDraw.Draw(im)
    for y in range(H):
        c = int(30 + 22 * y / H)
        d.line([(0, y), (W, y)], fill=(c - 6, c, c + 14))
    d.rectangle([(0, 0), (W, 46)], fill=(14, 16, 22))
    d.text((40, 8), "Fri 23:41", font=POP(26, "Medium"), fill=(200, 205, 215))

    def window(x, y, w, h, title, body):
        d.rounded_rectangle([(x + 14, y + 20), (x + w + 14, y + h + 20)], radius=18, fill=(8, 10, 14))
        d.rounded_rectangle([(x, y), (x + w, y + h)], radius=18, fill=(246, 247, 250))
        d.rounded_rectangle([(x, y), (x + w, y + 64)], radius=18, fill=(226, 229, 236))
        d.rectangle([(x, y + 40), (x + w, y + 64)], fill=(226, 229, 236))
        for k, c in enumerate([(236, 96, 90), (240, 190, 70), (98, 196, 92)]):
            d.ellipse([(x + 26 + k * 34, y + 22), (x + 46 + k * 34, y + 42)], fill=c)
        d.text((x + 150, y + 16), title, font=POP(28, "Medium"), fill=(70, 74, 86))
        body(x, y + 64, w, h - 64)

    def sheet(x, y, w, h):
        cols = ["Date", "Subject", "Hours", "Topics", "Done?"]
        cw = w // len(cols)
        for r in range(17):
            for c in range(len(cols)):
                cx, cy = x + c * cw, y + r * 52
                fill = (232, 240, 255) if r == 0 else ((255, 244, 200) if (r * 3 + c) % 11 == 0 else (255, 255, 255))
                d.rectangle([(cx, cy), (cx + cw, cy + 52)], fill=fill, outline=(206, 210, 220))
                txt = cols[c] if r == 0 else [f"{r + 17}/11", ["Polity", "Eco", "Geo", "Hist", "CSAT"][r % 5], str(round(3 + (r * 7 % 9) * 0.5, 1)), ["ch 12", "notes", "PYQ", "?", "rev"][r % 5], ["yes", "no", "?", "half", ""][r % 5]][c]
                d.text((cx + 12, cy + 10), txt, font=POP(24, "Regular"), fill=(60, 64, 74))

    def cal(x, y, w, h):
        cw, chh = w // 7, (h - 60) // 5
        for i, dname in enumerate(["M", "T", "W", "T", "F", "S", "S"]):
            d.text((x + i * cw + cw // 2 - 8, y + 12), dname, font=POP(24, "SemiBold"), fill=(90, 94, 106))
        cols = [(255, 120, 120), (120, 170, 255), (130, 210, 150), (250, 190, 90), (190, 140, 250)]
        for r in range(5):
            for c in range(7):
                cx, cy = x + c * cw, y + 60 + r * chh
                d.rectangle([(cx, cy), (cx + cw, cy + chh)], outline=(220, 224, 232))
                n = r * 7 + c
                if 1 <= n <= 31:
                    d.text((cx + 8, cy + 6), str(n), font=POP(20, "Regular"), fill=(140, 144, 156))
                for k in range((r + c) % 3):
                    d.rounded_rectangle([(cx + 6, cy + 34 + k * 26), (cx + cw - 6, cy + 56 + k * 26)], radius=6, fill=cols[(r * 2 + c + k) % 5])

    def todo(x, y, w, h):
        items = ["Finish polity notes", "Mock analysis", "Make revision list", "Current affairs PDF", "Answer writing", "Rewrite timetable", "Sort bookmarks", "Plan next week"]
        for i, t in enumerate(items):
            cy = y + 30 + i * 70
            d.rounded_rectangle([(x + 30, cy), (x + 66, cy + 36)], radius=8, outline=(150, 156, 170), width=3)
            if i in (1, 4):
                d.line([(x + 36, cy + 18), (x + 48, cy + 30), (x + 62, cy + 6)], fill=(60, 140, 90), width=5)
            d.text((x + 90, cy), t, font=POP(28, "Regular"), fill=(60, 64, 74) if i not in (1, 4) else (150, 156, 170))

    def notes(x, y, w, h):
        lines = ["Revision ideas", "- spaced? 1/3/7?", "- which topics first", "- track hours somewhere", "Mock 10: 112/200", "- negative marking!", "- weak: S&T, CA"]
        for i, t in enumerate(lines):
            d.text((x + 30, y + 30 + i * 56), t, font=POP(30 if i == 0 else 26, "SemiBold" if i == 0 else "Regular"), fill=(50, 54, 64))

    window(80, 120, 1240, 980, "study-log  —  sheet", sheet)
    window(1400, 90, 1360, 760, "Calendar  —  December", cal)
    window(1180, 940, 900, 700, "To-do", todo)
    window(2160, 900, 640, 640, "Notes", notes)
    d.rounded_rectangle([(160, 1200), (980, 1640)], radius=28, fill=(30, 34, 44))
    d.text((220, 1240), "Timer", font=POP(32, "Medium"), fill=(170, 176, 190))
    d.text((220, 1300), "00:41:07", font=POP(150, "SemiBold"), fill=(240, 242, 248))
    d.text((220, 1500), "paused", font=POP(30, "Regular"), fill=(236, 120, 110))
    im.save(os.path.join(OUT, "laptop.png"))


def clock_face():
    S = 1400
    im = Image.new("RGB", (S, S), (240, 237, 230))
    d = ImageDraw.Draw(im)
    c = S / 2
    for i in range(60):
        a = math.radians(i * 6)
        r1, r0 = c * 0.92, c * (0.82 if i % 5 == 0 else 0.88)
        d.line([(c + r0 * math.sin(a), c - r0 * math.cos(a)), (c + r1 * math.sin(a), c - r1 * math.cos(a))], fill=(30, 30, 34), width=12 if i % 5 == 0 else 4)
    f = POP(120, "Medium")
    for h in range(1, 13):
        a = math.radians(h * 30)
        r = c * 0.66
        t = str(h)
        bb = f.getbbox(t)
        d.text((c + r * math.sin(a) - (bb[2] - bb[0]) / 2 - bb[0], c - r * math.cos(a) - (bb[3] - bb[1]) / 2 - bb[1]), t, font=f, fill=(28, 28, 32))
    im.save(os.path.join(OUT, "clock.png"))


def spines():
    titles = [
        ("POLITY", (32, 58, 112), (232, 214, 160)),
        ("MODERN HISTORY", (118, 30, 36), (236, 226, 206)),
        ("ECONOMY", (26, 92, 78), (236, 236, 226)),
        ("GEOGRAPHY", (180, 128, 40), (30, 30, 30)),
        ("ENVIRONMENT", (52, 110, 54), (240, 240, 230)),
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


def walnut():
    """Walnut planks: long grain, darker pores and a little figure, tileable lengthwise."""
    W, H = 4096, 2048
    r = random.Random(77)
    base = Image.new("RGB", (W, H), (78, 48, 30))
    d = ImageDraw.Draw(base)
    for y in range(H):
        t = y / H
        wave = math.sin(t * 38 + math.sin(t * 7) * 2.2) * 0.5 + 0.5
        fine = math.sin(t * 260 + math.sin(t * 31) * 3) * 0.5 + 0.5
        v = 0.55 + 0.25 * wave + 0.12 * fine
        col = (int(64 + 50 * v), int(38 + 30 * v), int(22 + 18 * v))
        d.line([(0, y), (W, y)], fill=col)
    noise = Image.effect_noise((W // 8, H // 2), 22).resize((W, H), Image.BICUBIC)
    base = Image.blend(base, Image.merge("RGB", (noise, noise, noise)).point(lambda v: v * 0.42), 0.12)
    pores = Image.new("L", (W, H), 0)
    pd = ImageDraw.Draw(pores)
    for _ in range(26000):
        x, y = r.randint(0, W), r.randint(0, H)
        pd.line([(x, y), (x + r.randint(20, 140), y)], fill=r.randint(30, 90), width=1)
    pores = pores.filter(ImageFilter.GaussianBlur(0.8))
    dark = Image.new("RGB", (W, H), (30, 17, 10))
    base = Image.composite(dark, base, pores)
    for x in (W // 3, 2 * W // 3):  # plank seams
        d = ImageDraw.Draw(base)
        d.line([(x, 0), (x, H)], fill=(34, 20, 12), width=6)
    base.filter(ImageFilter.GaussianBlur(0.6)).save(os.path.join(OUT, "walnut.png"))


if __name__ == "__main__":
    notebook()
    textbook()
    calendar()
    timetable()
    sticky("sticky_yellow", (247, 226, 107), ["MOCK", "THURSDAY"], rot=-2)
    sticky("sticky_pink", (244, 166, 193), ["Revise FR", "again ..."], rot=2)
    sticky("sticky_mint", (172, 226, 196), ["Sleep by", "11 !!"], rot=-1)
    laptop_screen()
    clock_face()
    spines()
    walnut()
    print("textures in", OUT, sorted(os.listdir(OUT)))
