"""THE UNSEEN JOURNEY, Focus Edition: the score, the sound design and the mix.

    python scripts/audio/score_focus.py     # writes public/audio/mix-focus/*.wav

The original scenes keep their original music. score.py's compose() runs
unchanged (same notes, same random seeds, so the same sounds), and each event
lands in the edition by the scene it belongs to, on that scene's clock offset
(src/lib/timeline-focus.json): S01-S03 in place, S04 0.8 s earlier, S05
1.1 s, S06-S07 2.0 s, S10 (Echo) 5.0 s later. A scene cut shorter lets its
held notes go with a short release at its new end, the way an editor trims a
cue at a cut; events of the replaced scenes (S08, S09, S11, S12) are dropped.

THE ART OF FOCUS (S08F) is new: notifications that ping faster and faster
(each one panned to where it is on screen) over a restless bed, a hard stop
into near silence on "every focused moment matters", light gathering into
one point and a heartbeat, glass for "Introducing Focus Mode", a tick and a
note for each way to study as it lights, a release of air as the session
starts, one glass note for each of the 25 minutes as the ring passes it, a
bloom when they are complete, and the save of the journal. S09F, S11F and
S12F are the original cues, re-timed to the edition.

Mix as score.py: music ducked under the voice, -14 LUFS integrated, a
4x-oversampled true-peak limiter at -1.8 dBTP. Writes mix.wav, narration.wav
and soundtrack.wav (48 kHz, 24-bit) to public/audio/mix-focus/ and the
caption cues to public/audio/cues-focus.json.
"""
import importlib.util
import json
import math
import os
import sys

import numpy as np
import pyloudnorm as pyln
import soundfile as sf

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
spec = importlib.util.spec_from_file_location("score", os.path.join(os.path.dirname(__file__), "score.py"))
sc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sc)

SR, N = sc.SR, sc.N
FTL = json.load(open(os.path.join(ROOT, "src", "lib", "timeline-focus.json")))
F = FTL["cues"]
SEC = {s["id"]: s for s in FTL["sections"]}
OUT = os.path.join(ROOT, "public", "audio", "mix-focus")
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(4242)

# ── the original scenes, spliced ─────────────────────────────────

# (old from, old cut, offset = old - new). Events are placed by their start (old time).
SEGMENTS = [(0.0, 26.5, 0.0), (27.3, 35.4, 0.8), (35.7, 45.4, 1.1), (46.3, 58.75, 2.0), (77.0, 95.8, -5.0)]
RELEASE = 0.3


class Spliced:
    """A bus that takes score.py's events in the original film's time and places them in the edition's."""

    def __init__(self, out, lead=0.0):
        self.out = out
        self.lead = lead

    def add(self, sig, t, gain=1.0, pan=0.0):
        sig = np.asarray(sig, dtype=np.float64)
        if sig.ndim == 1:
            l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
            sig = np.stack([sig * l * 1.4142, sig * r * 1.4142])
        if sig.shape[1] > 60 * SR:  # a bed the length of the film (the room): it stays as it is
            self.out.add(sig, t, gain)
            return
        for k, (a, b, d) in enumerate(SEGMENTS):
            if a - (self.lead if k else 0.0) <= t < b:
                break
        else:
            return
        tn, end = t - d, b - d
        if tn > end - 0.08:
            return
        keep = int(round((end - tn) * SR))
        if sig.shape[1] > keep:
            env = np.zeros(sig.shape[1])
            env[:keep] = 1.0
            k1 = min(sig.shape[1], keep + int(RELEASE * SR))
            env[keep:k1] = np.linspace(1, 0, k1 - keep) ** 2
            sig = sig * env
        self.out.add(sig, tn, gain)


music, glass, design, dry, swell = sc.Bus(), sc.Bus(), sc.Bus(), sc.Bus(), sc.Bus()


def compose_original():
    sc.music, sc.glass, sc.design, sc.dry, sc.swell = Spliced(music), Spliced(glass), Spliced(design, lead=0.15), Spliced(dry), Spliced(swell)
    sc.compose()
    sc.music, sc.glass, sc.design, sc.dry, sc.swell = music, glass, design, dry, swell


# ── the new scenes ───────────────────────────────────────────────

hz, bell, strings, piano, click, blip, sub_hit, noise_sweep, clock_tick = sc.hz, sc.bell, sc.strings, sc.piano, sc.click, sc.blip, sc.sub_hit, sc.noise_sweep, sc.clock_tick
pad, keys, pulse, heartbeat, lp, hp, bp = sc.pad, sc.keys, sc.pulse, sc.heartbeat, sc.lp, sc.hp, sc.bp


class JsRng:
    """The scene's own rng() (src/lib/anim.ts), so a sound sits where its notification is drawn."""

    def __init__(self, seed):
        s = seed % 2147483647
        self.s = s + 2147483646 if s <= 0 else s

    def __call__(self):
        self.s = (self.s * 16807) % 2147483647
        return self.s / 2147483647


NOISE_COUNT = 20


def shards():
    r = JsRng(808)
    out = []
    for i in range(NOISE_COUNT):
        R, a0 = 340 + r() * 500, r() * 2 * math.pi
        w = (0.2 + r() * 0.32) * (-1 if i % 3 == 0 else 1)
        y0 = (r() - 0.5) * 560
        r()  # order
        out.append((R, a0, w, y0))
    return out


def pings():
    out, t, k = [], 0.3, 0
    while t < 3.86:
        out.append((t, (k * 7 + 3) % NOISE_COUNT))
        t += max(0.12, 0.42 - 0.085 * t)
        k += 1
    return out


def notification(kind, vel):
    """Four kinds of everyday alert: a two-note chime, a pop, a pluck, a buzz."""
    if kind == 0:
        a = blip(1318.5, vel, 0.09)
        b = blip(1975.5, vel * 0.9, 0.16)
        y = np.zeros(int(0.32 * SR))
        y[: len(a)] += a
        y[int(0.085 * SR) : int(0.085 * SR) + len(b)] += b
        return y
    if kind == 1:
        n = int(0.14 * SR)
        t = np.arange(n) / SR
        f = 900 + 700 * np.exp(-t * 40)
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 30) * vel
    if kind == 2:
        return bell(hz(["A5", "C6", "E6", "G5"][int(vel * 1000) % 4]), 0.5, vel * 0.9, 4.0, 1.4, 0.18)
    n = int(0.42 * SR)
    t = np.arange(n) / SR
    burst = ((t % 0.21) < 0.13).astype(float)
    y = np.sign(np.sin(2 * np.pi * 165 * t)) * burst
    return lp(y, 900, 2) * vel * 0.55 * np.exp(-t * 2)


def ease_in_out(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def compose_focus():
    S = SEC["S08F"]
    U0 = S["from"]
    u = lambda k: F[k] - U0
    freeze, point, intro, title, split, start, lapse, done, credit, every = (u(k) for k in ("focusFreeze", "focusPoint", "focusIntro", "focusTitle", "focusModes", "focusStart", "focusLapse", "focusDone", "focusCredit", "focusEvery"))
    T = lambda x: U0 + x

    # A: the noise. A restless bed, a tense chord, and every notification, panned to where it is drawn.
    n = int((freeze + 0.3) * SR)
    t = np.arange(n) / SR
    bed = bp(rng.normal(0, 1, n), 320, 2600) * (0.010 + 0.022 * np.clip(t / freeze, 0, 1) ** 1.5) * (0.7 + 0.3 * np.sin(2 * np.pi * 0.9 * t + 1.3))
    design.add(np.stack([bed, np.roll(bed, 731)]), T(-0.3))
    for nme in ("D3", "A3", "Eb4", "F4"):
        music.add(strings(nme, freeze + 0.25, 0.11, 1.6, 0.2, 1900), T(-0.25))
    music.add(strings("D2", freeze + 0.25, 0.12, 1.8, 0.2, 700, 5, 6), T(-0.25))
    pulse(T(0.5), T(freeze - 0.05), 120, ["D5", "A4", "Eb5", "A4", "F5", "A4", "Eb5", "A4"], 0.035, 4, 2600)
    sh = shards()
    for k, (pt, i) in enumerate(pings()):
        R, a0, w, y0 = sh[i]
        a = a0 + w * pt
        z3 = R * math.sin(a) * 0.55
        zoom = 0.96 + 0.14 * ease_in_out((pt + 0.3) / (freeze + 0.9))
        x = 960 + R * math.cos(a) * (1400 / (1400 - z3)) * zoom
        pan = float(np.clip((x - 960) / 960 * 0.9, -0.9, 0.9))
        vel = 0.045 + 0.05 * min(1.0, pt / freeze) + (0.001 * (k % 4))
        design.add(notification(i % 4, vel), T(pt), 1.0, pan)
    for bt in (0.9, 2.05, 3.0):
        design.add(notification(3, 0.07), T(bt), 1.0, -0.5 + bt * 0.25)
    # Into the stillness: a breath drawn in, then nothing.
    design.add(noise_sweep(0.7, 600, 7000, 0.06, 0.5, "rise"), T(freeze - 0.7))
    tone = np.sin(2 * np.pi * 2637 * np.arange(int(1.6 * SR)) / SR) * np.exp(-np.arange(int(1.6 * SR)) / SR * 2.2) * 0.004
    swell.add(tone, T(freeze + 0.05))
    # The dissolve: light gathering, a reversed swell into the point, a heartbeat.
    for k in range(26):
        at = freeze + 0.5 + k * 0.034 + rng.random() * 0.05
        swell.add(bell(hz(["F6", "A6", "C7", "D7", "G6"][k % 5]), 0.6, 0.0035 + 0.0035 * (k / 26), 3.0, 1.0, 0.25), T(at), 1.0, float(rng.random() * 1.4 - 0.7))
    rev = np.flip(sc.reverb(np.stack([bell(hz("F4"), 1.6, 0.35)] * 2), 1.0)[:, : int(0.55 * SR)], axis=1)
    swell.add(rev * 0.12, T(point - 0.55))
    for bt, v in ((point, 0.15), (point + 0.27, 0.09)):
        k2 = int(0.4 * SR)
        tt = np.arange(k2) / SR
        y = np.sin(2 * np.pi * np.cumsum(52 + 60 * np.exp(-tt * 25)) / SR) * np.exp(-tt * 9)
        swell.add(y * v, T(bt))
    # B: "Introducing Focus Mode" in glass; the music comes back as the four rings open.
    swell.add(bell(hz("F5"), 4.0, 0.085, 3.5, 2.2, 2.2), T(intro + 0.04), 1.0, -0.15)
    swell.add(bell(hz("C6"), 3.5, 0.06, 3.5, 1.8, 1.8), T(title + 0.05), 1.0, 0.15)
    swell.add(sub_hit(2.6, 46, 30, 0.09), T(title))
    pad("Fadd9", T(intro + 0.2), T(split + 1.2), 0.16, 1, attack=1.6, bright=2200)
    pad("C/E", T(split + 1.2), T(start), 0.17, 1, attack=0.8, bright=2600)
    pulse(T(split), T(start - 0.05), 100, ["F4", "C5", "A4", "C5", "G4", "C5", "A4", "E5"], 0.045, 4)
    for k, (nme, dt) in enumerate((("D6", 0.0), ("F6", 0.4), ("G6", 0.8), ("C6", 1.2))):
        design.add(click(0.07, 2900), T(split + dt))
        glass.add(bell(hz(nme), 1.3, 0.07, 2.4, 1.0, 0.7), T(split + dt + 0.01), 1.0, -0.4 + k * 0.27)
    design.add(click(0.06, 3300, 0.02), T(split + 1.6))
    # Start focusing: a firm press, and a ring of air that leaves nothing behind it.
    design.add(click(0.2, 2300), T(start))
    dry.add(sub_hit(2.8, 64, 34, 0.42), T(start))
    design.add(noise_sweep(1.3, 5200, 260, 0.075, 0.5, "swell"), T(start))
    # C: the session. Two seconds of its real clock, then a glass note for each minute the ring passes.
    for bt in (start + 0.55, start + 1.0 - 0.02):
        design.add(clock_tick(0.12), T(bt), 1.0, 0.1)
    flow = json.load(open(os.path.join(ROOT, "src", "lib", "footage.json")))["D-focus-flow"]["marks"]
    s_mark, l_mark = flow["start"], flow["lapse"]
    frames, base, total = 150, 1000 / 60, 25 * 60000 - 1500 + 300
    extra = total - frames * base

    def secs(fr):
        if fr < l_mark:
            return max(0.0, (fr - s_mark) / 60)
        i = fr - l_mark
        x = min(1.0, (i + 1) / frames)
        return 1.5 + ((i + 1) * base + extra * (x - math.sin(2 * math.pi * x) / (2 * math.pi))) / 1000

    def frame_at(x):  # the scene's own knots: lapse -> done plays the lapse's first 145 frames
        if x <= lapse:
            return s_mark + (l_mark - s_mark) * max(0.0, (x - start) / (lapse - start))
        return l_mark + 144 * min(1.0, (x - lapse) / (done - lapse))

    grid = np.arange(lapse, done + 0.001, 0.002)
    prog = np.array([secs(frame_at(g)) / 1500 for g in grid])
    scale = ["F5", "G5", "A5", "C6", "D6", "F6", "G6", "A6", "C7", "D7"]
    for q in range(1, 26):
        idx = int(np.argmax(prog >= q / 25 - 1e-6))
        if prog[idx] < q / 25 - 1e-6:
            idx = len(grid) - 1
        at = grid[idx]
        nme = scale[min(9, (q - 1) * 10 // 25)]
        ang = q / 25 * 2 * math.pi
        glass.add(bell(hz(nme), 0.9, 0.028 + 0.02 * (q / 25), 3.0, 1.1, 0.45), T(at), 1.0, 0.6 * math.sin(ang))
    pad("Fadd9", T(start + 0.3), T(lapse + 0.9), 0.15, 1, attack=1.2, bright=2400)
    pad("Dm7", T(lapse + 0.9), T(lapse + 1.6), 0.17, 1, attack=0.5, bright=2600)
    pad("Bbmaj7", T(lapse + 1.6), T(done), 0.19, 1, attack=0.4, bright=3000)
    music.add(strings("F5", done - lapse, 0.07, 1.6, 0.6, 4200), T(lapse))
    design.add(noise_sweep(done - lapse - 0.5, 400, 6000, 0.05, 0.4, "rise"), T(lapse + 0.5))
    # D: the 25 minutes complete; the journal, then the rest of the day.
    rev = np.flip(sc.reverb(np.stack([bell(hz("C5"), 2.0, 0.45)] * 2), 1.0)[:, : int(0.5 * SR)], axis=1)
    swell.add(rev * 0.35, T(done - 0.5))
    dry.add(sub_hit(3.2, 54, 30, 0.6), T(done))
    for k, nme in enumerate(("F5", "A5", "C6", "F6")):
        glass.add(bell(hz(nme), 3.4, 0.12, 3.5, 2.0, 2.0), T(done + 0.02 + k * 0.045), 1.0, -0.45 + k * 0.3)
    pad("F", T(done), T(credit), 0.24, 1, attack=0.3, bright=3600)
    pad("C/E", T(credit), T(every), 0.22, 1, attack=0.5, bright=3400)
    pad("Dm7", T(every), T(every + 1.0), 0.2, 1, attack=0.5, bright=3000)
    pad("Bbmaj7", T(every + 1.0), T(S["to"] - U0 + 0.3), 0.18, 1, attack=0.6, bright=2600)
    pulse(T(done + 0.3), T(every + 1.6), 100, ["F4", "C5", "A4", "C5", "E4", "C5", "G4", "C5"], 0.04, 4)
    design.add(click(0.17, 2400), T(credit))
    glass.add(bell(hz("C6"), 1.8, 0.15), T(credit + 0.03))
    glass.add(bell(hz("F6"), 2.4, 0.14), T(credit + 0.16))
    design.add(noise_sweep(0.75, 900, 5200, 0.07, 0.5, "swell"), T(credit + 0.3))
    keys([(T(every), "F3", 0.22), (T(every + 0.02), "C4", 0.2), (T(every + 0.6), "A4", 0.22), (T(every + 1.3), "G4", 0.2)])


def compose_beyond():
    """S09F: the Solace cue, without the night's sleep."""
    S = SEC["S09F"]
    V0 = S["from"]
    P = F["diary"]
    a, b = V0 - 65.8, P - 72.2  # first half (health) and second half (the page, the diary) of the original
    keys([(65.9 + a, "F2", 0.3), (66.0 + a, "A3", 0.26), (66.2 + a, "F4", 0.3), (67.0 + a, "A4", 0.28), (67.8 + a, "C5", 0.32),
          (72.4 + b, "G2", 0.3), (72.6 + b, "D4", 0.24), (73.3 + b, "Bb4", 0.3), (74.2 + b, "A4", 0.28),
          (75.0 + b, "C2", 0.3), (75.1 + b, "G4", 0.26), (75.8 + b, "E4", 0.24), (76.5 + b, "F4", 0.3)], gain=1.1)
    keys([(P - 0.45, "Bb4", 0.24)], gain=1.1)
    for c, x0, x1 in (("Bbmaj7", 66.0 + a, P + 0.05), ("Gm7", P + 0.05, 75.0 + b), ("C", 75.0 + b, S["to"])):
        pad(c, x0, x1, 0.15, 1, attack=1.6, bright=1700)


def compose_price():
    """S11F: the wall assembles (faster), the question, the silence, ₹0."""
    S = SEC["S11F"]
    W0, cost, sil, rup, free, end = S["from"], F["costQuestion"], F["silence"], F["rupee"], F["free"], S["to"]
    for c, x0, x1 in (("Bb", W0, W0 + 0.9), ("C", W0 + 0.9, W0 + 1.5), ("Dm", W0 + 1.5, cost), ("Bb", cost, sil - 0.25)):
        pad(c, x0, x1, 0.27, 1, attack=0.5, bright=3600 if x1 < cost + 0.01 else 2000)
    pulse(W0, cost, 100, ["Bb4", "F5", "D5", "F5", "C5", "G5", "E5", "G5"], 0.07, 4)
    heartbeat(W0, cost, 100, 0.2)
    for i in range(22):
        design.add(click(0.04, 2800 + 90 * (i % 6), 0.02), W0 + 0.05 + i * 0.06, 1.0, -0.7 + (i % 5) * 0.35)
    for k in range(28):
        tt = cost - 1.45 + k * 0.05
        nn = int(0.3 * SR)
        x = np.arange(nn) / SR
        y = np.sin(2 * np.pi * 73 * x) * np.exp(-x * 12) * (0.04 + 0.12 * k / 28)
        dry.add(y + lp(rng.normal(0, 1, nn), 400) * np.exp(-x * 30) * 0.03, tt)
    rev = np.flip(sc.reverb(np.stack([bell(hz("F4"), 2.0, 0.5)] * 2), 1.0)[:, : int(0.62 * SR)], axis=1)
    swell.add(rev * 0.5, rup - 0.62 + 0.02)
    dry.add(sub_hit(4.5, 54, 30, 0.95), rup)
    design.add(noise_sweep(1.6, 3000, 12000, 0.06, 0.3, "swell"), rup - 0.05)
    for k, nme in enumerate(["F5", "C6", "A6", "F6"]):
        glass.add(bell(hz(nme), 4.5, 0.15, 3.5, 2.0, 2.4), rup + 0.03 + k * 0.05, 1.0, -0.45 + k * 0.3)
    pad("F", rup, end, 0.3, 1, attack=0.25, bright=3800)
    music.add(strings("F5", end - rup, 0.12, 1.5, 2.0, 5000), rup)
    keys([(rup, "F2", 0.55), (rup + 0.01, "C3", 0.45), (rup + 0.02, "A3", 0.45), (rup + 0.03, "F4", 0.45),
          (free, "C5", 0.3), (rup + 2.25, "A4", 0.26), (rup + 3.45, "F5", 0.3), (rup + 4.85, "G4", 0.24), (rup + 5.65, "C5", 0.26)])
    glass.add(bell(hz("A6"), 2.4, 0.08), free)


def compose_final():
    """S12F: the motif, then the resolution."""
    S = SEC["S12F"]
    X0, amb, sysm, cta, res = S["from"], F["ambition"], F["system"], F["cta"], F["resolve"]
    for c, x0, x1 in (("F", X0, amb), ("C/E", amb, sysm), ("Dm7", sysm, cta), ("Bbmaj7", cta, cta + 1.1), ("C", cta + 1.1, res)):
        pad(c, x0, x1, 0.27, 1, attack=0.7, bright=3800)
    pulse(X0, res - 0.1, 100, ["F4", "C5", "A4", "C5", "E4", "C5", "G4", "C5"], 0.06, 4)
    for k, (nme, dt) in enumerate([("C6", 0.0), ("A5", 0.22), ("F6", 0.44)]):
        glass.add(bell(hz(nme), 3.0, 0.12), X0 + 1.28 + dt, 1.0, -0.2 + k * 0.2)
    pad("F", res, 120.0, 0.32, 1, attack=0.25, bright=4200)
    music.add(strings("A5", 120 - res, 0.14, 0.5, 1.4, 5000), res)
    keys([(res, "F2", 0.5), (res + 0.01, "C4", 0.42), (res + 0.02, "A4", 0.42), (res + 0.03, "C5", 0.4), (res + 0.25, "A4", 0.34), (res + 0.5, "F5", 0.42)])
    for k, (nme, dt) in enumerate([("C6", 0.0), ("A5", 0.25), ("F6", 0.5)]):
        glass.add(bell(hz(nme), 2.0, 0.14), res + dt, 1.0, -0.2 + k * 0.2)
    dry.add(sub_hit(2.2, 60, 38, 0.4), res)


def gate_curve():
    """The silences: the Focus stillness (down hard on the freeze, back as the rings open), before Echo's orb, before the ₹0."""
    t = np.arange(N) / SR
    g = np.ones(N)
    U0 = SEC["S08F"]["from"]
    a, b, c, d, floor = F["focusFreeze"] - 0.03, F["focusFreeze"] + 0.05, F["focusTitle"] - 0.1, F["focusModes"] + 0.3, 0.035
    down = np.clip((t - a) / (b - a), 0, 1)
    upc = np.clip((t - c) / (d - c), 0, 1)
    focus = 1 - (1 - floor) * (down ** 1.5) * (1 - upc ** 2)
    g = np.where((t >= a) & (t < d), focus, g)
    for a, b, c, floor in ((F["echoSilence"] - 0.08, F["echoSilence"] + 0.06, F["orb"] - 0.02, 0.03), (F["silence"] - 0.55, F["silence"] + 0.05, F["rupee"] - 0.02, 0.0)):
        down = np.clip((t - a) / (b - a), 0, 1)
        g = np.where((t >= a) & (t < c), 1 - (1 - floor) * (down ** 1.5), g)
    return np.stack([g, g])


def voice():
    meta = {l["id"]: l for l in json.load(open(os.path.join(ROOT, "public", "audio", "vo", "vo.json")))["lines"]}
    v = np.zeros(N)
    cues = []
    for p in FTL["vo"]:
        x, sr = sf.read(os.path.join(ROOT, "public", "audio", "vo", f"{p['id']}.wav"))
        assert sr == SR
        i = int(round(p["t"] * SR))
        j = min(N, i + len(x))
        v[i:j] += x[: j - i]
        cues.append({"id": p["id"], "start": p["t"], "end": p["t"] + len(x) / SR, "text": meta[p["id"]]["caption"], "words": meta[p["id"]]["words"]})
    for a, b in zip(cues, cues[1:]):
        if a["end"] > b["start"] - 0.05:
            print(f"WARNING: {a['id']} ends {a['end']:.2f} after {b['id']} starts {b['start']:.2f}")
    json.dump(cues, open(os.path.join(ROOT, "public", "audio", "cues-focus.json"), "w"), indent=1)
    return v, cues


def main():
    compose_original()
    compose_focus()
    compose_beyond()
    compose_price()
    compose_final()
    ir = sc.hall()
    music_wet = sc.reverb(music.x, 0.32, ir)
    glass_wet = sc.reverb(glass.x, 0.42, ir)
    design_wet = sc.reverb(design.x, 0.16, ir)
    v, cues = voice()
    vs = np.stack([v, v])
    v_room = sc.reverb(vs, 0.07, sc.hall(int(1.2 * SR), 0.9, 3))
    duck_m = sc.duck_curve(v, 7.5)
    duck_g = sc.duck_curve(v, 4.5)
    duck_d = sc.duck_curve(v, 2.0)
    gate = gate_curve()
    bed = (music_wet * duck_m * 0.62 + glass_wet * duck_g * 0.7 + design_wet * duck_d * 0.8 + dry.x * duck_d * 0.75) * gate + sc.reverb(swell.x, 0.3, ir) * 0.7
    bed = sc.hp(bed, 24, 2)
    mix = bed + v_room
    fade = np.ones(N)
    k = int(1.1 * SR)
    fade[-k:] = np.linspace(1, 0, k) ** 1.6
    mix *= fade
    bed *= fade
    meter = pyln.Meter(SR)
    for _ in range(3):
        lufs = meter.integrated_loudness(mix.T)
        mix *= 10 ** ((-14.0 - lufs) / 20)
        mix = sc.limiter(mix, -1.8)
    lufs = meter.integrated_loudness(mix.T)
    tp = sc.true_peak_db(mix)
    print(f"mix: {lufs:.2f} LUFS integrated, true peak {tp:.2f} dBTP")
    sf.write(os.path.join(OUT, "mix.wav"), mix.T, SR, subtype="PCM_24")
    for name, x, target in (("narration", v_room, -16.0), ("soundtrack", bed, -16.0)):
        l = meter.integrated_loudness(x.T)
        y = sc.limiter(x * 10 ** ((target - l) / 20), -1.5)
        print(f"{name}: {meter.integrated_loudness(y.T):.2f} LUFS, true peak {sc.true_peak_db(y):.2f} dBTP")
        sf.write(os.path.join(OUT, f"{name}.wav"), y.T, SR, subtype="PCM_24")
    json.dump({"lufs": round(lufs, 2), "truePeak": round(tp, 2), "duration": 120}, open(os.path.join(OUT, "loudness.json"), "w"))


if __name__ == "__main__":
    sys.exit(main())
