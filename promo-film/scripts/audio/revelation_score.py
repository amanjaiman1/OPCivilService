"""PROJECT REVELATION — the score, the sound design and the mix of DoOrDie 2.0.

    python revelation_score.py hero|c30|v15|all

Original music written for this film (not the launch film's score): a four-note
piano motif (D – A – F – E, resolving to D, and finally to F), a D-minor
harmony that opens out into F major, strings that build across the acts, a
pulse for planning and doing, a brighter rhythm for the analytics, warmth for
"designed around you", and a sonic logo (three glass notes over a low D) at the
title and at the end. The instruments are the launch film's synthesisers and
its sampled piano (scripts/audio/score.py, imported, not changed): pads, sub,
drums, risers, whooshes, ticks, FM blips, shimmer, reverb, limiter.

Sound design sits on picture events: frame numbers from the edit
(src/revelation/scenes.tsx), which in turn come from what the app did on camera
(scripts/qc/events.py). The 30-second mix takes the hero's effects through the
same cut list as the picture (src/revelation/films.tsx CUT30), so every effect
stays on its frame. The narration is placed line by line from
src/revelation/timeline.json (vo), ducked under, and the mix is normalised to
-14 LUFS integrated with true peaks under -1 dBTP.

Writes public/revelation/audio/mix-<cut>.wav (48 kHz stereo, 24-bit) and
cues-<cut>.json (when each line is spoken, for the captions).
"""
import json
import os
import sys

import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy import signal

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import score as S  # noqa: E402  (the launch film's instruments)

SR = S.SR
ROOT = S.ROOT
AUD = os.path.join(ROOT, "public", "revelation", "audio")
TL = json.load(open(os.path.join(ROOT, "src", "revelation", "timeline.json")))
FPS = 30
fr = lambda frame: frame / FPS  # noqa: E731
rng = np.random.default_rng(20261203)

BPM = 100
BEAT = 60 / BPM
BAR = BEAT * 4

CH = {
    "Dm": ["D3", "A3", "D4", "F4", "A4"],
    "Dm9": ["D3", "A3", "E4", "F4", "C5"],
    "Bb": ["Bb2", "F3", "D4", "F4", "Bb4"],
    "Bbmaj7": ["Bb2", "F3", "A3", "D4", "F4"],
    "F": ["F2", "C3", "A3", "C4", "F4"],
    "Fadd9": ["F2", "C3", "G3", "A3", "C4"],
    "C": ["C3", "G3", "E4", "G4", "C5"],
    "Csus": ["C3", "G3", "D4", "F4", "G4"],
    "Gm": ["G2", "D3", "Bb3", "D4", "G4"],
    "Am": ["A2", "E3", "C4", "E4", "A4"],
    "A": ["A2", "E3", "C#4", "E4", "A4"],
}
ROOT_OF = {"Dm": "D1", "Dm9": "D1", "Bb": "Bb0", "Bbmaj7": "Bb0", "F": "F1", "Fadd9": "F1", "C": "C1", "Csus": "C1", "Gm": "G1", "Am": "A1", "A": "A1"}

# The motif, in beats: D5, A4, F5, E5 … D5.
MOTIF = [("D5", 0.0, 1.0), ("A4", 1.0, 1.0), ("F5", 2.0, 1.5), ("E5", 3.5, 0.5), ("D5", 4.0, 2.5)]
MOTIF_HOME = [("D5", 0.0, 1.0), ("A4", 1.0, 1.0), ("F5", 2.0, 1.5), ("E5", 3.5, 0.5), ("F5", 4.0, 3.0)]


def shift(note, semis):
    return S.m(note) + semis


# ── new sounds (built on score.py's primitives) ──────────────────

def glass(note, length=3.0, bright=1.0):
    """A struck glass: inharmonic partials with their own decays."""
    f = S.midi_hz(S.m(note) if isinstance(note, str) else note)
    n = int(length * SR)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for ratio, amp, dec in [(1, 1.0, 2.2), (2.76, 0.42 * bright, 4.5), (5.4, 0.2 * bright, 8.0), (8.93, 0.1 * bright, 12.0)]:
        y += amp * np.sin(2 * np.pi * f * ratio * t + rng.uniform(0, 6.28)) * np.exp(-t * dec)
    y *= np.minimum(1, t / 0.002)
    return y * 0.16


def signature(track, t, gain=1.0):
    """The DoOrDie sonic logo: three glass notes rising over a low D, and air."""
    for k, nn in enumerate(["A5", "D6", "F6"]):
        track.add(t + k * 0.11, glass(nn, 3.6), 0.9 * gain, pan=(k - 1) * 0.35)
    track.add(t - 0.02, S.sub("D1", 2.6) * np.linspace(1, 0, int(2.6 * SR)) ** 1.5, 0.5 * gain)
    track.add(t, S.shimmer(3.2), 1.3 * gain)


def ripple_swell(dur=1.6):
    """The Liquid Ripple's glass layers swelling: a soft, resonant breath."""
    n = int(dur * SR)
    x = rng.normal(size=n)
    y = S.bandpass(x, 700, 3200)
    env = np.sin(np.linspace(0, np.pi, n)) ** 2
    tone = sum(np.sin(2 * np.pi * f * np.arange(n) / SR) * a for f, a in [(1174.7, 0.5), (1760, 0.3), (2349.3, 0.18)])
    return np.stack([y * env * 0.05 + tone * env * 0.04, np.roll(y, 240) * env * 0.05 + tone * env * 0.04], 1)


def paper(dur=0.5):
    n = int(dur * SR)
    x = S.bandpass(rng.normal(size=n), 1200, 7000)
    env = np.exp(-np.linspace(0, 6, n)) * np.minimum(1, np.linspace(0, 30, n))
    crackle = (rng.random(n) < 0.004) * rng.normal(size=n) * 0.6
    return (x * env + S.highpass(crackle, 2500) * env) * 0.25


def lamp_click():
    n = int(0.09 * SR)
    t = np.arange(n) / SR
    body = np.sin(2 * np.pi * 1350 * t) * np.exp(-t * 90) * 0.4 + np.sin(2 * np.pi * 620 * t) * np.exp(-t * 60) * 0.3
    snap = S.highpass(rng.normal(size=n), 3000) * np.exp(-t * 300) * 0.25
    return body + snap


def hum(dur=3.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    y = 0.6 * np.sin(2 * np.pi * 100 * t) + 0.25 * np.sin(2 * np.pi * 200 * t) + 0.08 * S.lowpass(rng.normal(size=n), 400)
    env = np.minimum(1, t / 0.6) * np.minimum(1, (dur - t) / 1.2)
    return y * env * 0.05


def flaps(dur=1.6, count=14):
    """The countdown's split-flap reels settling: clicks slowing down."""
    out = np.zeros(int((dur + 0.1) * SR))
    for k in range(count):
        tt = dur * (1 - (1 - k / count) ** 1.8)
        x = S.tick(rng.choice([2200, 2600, 3000]), 0.03)
        i = int(tt * SR)
        out[i : i + len(x)] += x[: len(out) - i] * (0.6 + 0.4 * rng.random())
    return out * 0.5


def confirm():
    """A save that worked: two notes, a fifth apart."""
    a = S.blip(86)
    b = S.blip(93)
    out = np.zeros(len(a) + int(0.09 * SR))
    out[: len(a)] += a
    out[int(0.09 * SR) : int(0.09 * SR) + len(b)] += b
    return out * 0.9


def keytick():
    return S.tick(rng.choice([3800, 4200, 4600]), 0.025) * 0.5


# ── arrangement ──────────────────────────────────────────────────

def arrange(spec):
    D = spec["duration"]
    music, drums, sfx = S.Track(D), S.Track(D), S.Track(D)

    for a, b in spec.get("drone", []):
        music.add(a, S.pad(["D2", "A2", "D3"], b - a, bright=480, attack=2.4, release=2.4, voices=3, detune=0.05), 0.5)

    for t, note, vel in spec.get("piano", []):
        music.add(t, S.piano(note, vel, 5.5), 0.95, pan=rng.uniform(-0.25, 0.25))
    for t, which, semis, vel in spec.get("motif", []):
        for note, beat, length in MOTIF if which == "motif" else MOTIF_HOME:
            music.add(t + beat * BEAT, S.piano(shift(note, semis), vel, max(1.5, length * BEAT + 1.6)), 0.9, pan=rng.uniform(-0.2, 0.2))

    for sec in spec.get("sections", []):
        a, b, prog, level = sec["from"], sec["to"], sec["chords"], sec["level"]
        strings = sec.get("strings", 0.0)
        bars = max(1, int((b - a + 0.05) // BAR))
        rest = (b - a) - bars * BAR
        if rest > 0.3:
            ch = prog[bars % len(prog)]
            music.add(a + bars * BAR, S.pad(CH[ch], rest, bright=800 + 2300 * level, attack=0.4, release=1.6), 0.34 + 0.12 * level)
        for k in range(bars):
            ch = prog[k % len(prog)]
            t0 = a + k * BAR
            lv = level if not sec.get("build") else level + (sec["build"] - level) * k / max(1, bars - 1)
            music.add(t0, S.pad(CH[ch], BAR, bright=800 + 2300 * lv, attack=0.4 if lv > 0.4 else 0.9, release=1.6), 0.34 + 0.12 * lv)
            if strings:
                hi = [S.m(nn) + 12 for nn in CH[ch][2:]]
                music.add(t0, S.pad(hi, BAR, bright=1600 + 2600 * strings, attack=1.1, release=2.2, detune=0.08, voices=6), 0.16 * strings)
            if lv >= 0.22:
                for e in range(8):
                    tt = t0 + e * BEAT / 2
                    root = ROOT_OF[ch]
                    music.add(tt, S.sub(root if e % 2 == 0 else root[:-1] + str(int(root[-1]) + 1), BEAT / 2 * 0.9), 0.12 + 0.1 * lv)
            if lv >= 0.36:
                for bt in range(4):
                    tt = t0 + bt * BEAT
                    if bt in (0, 2) or (lv > 0.72 and bt == 3 and k % 2):
                        drums.add(tt, S.kick(0.85 + 0.2 * lv), 0.5 + 0.25 * lv)
                    if lv > 0.62 and bt in (1, 3):
                        drums.add(tt, S.clap(), 0.26, pan=0.05)
                steps = 16 if lv > 0.52 else 8
                for e in range(steps):
                    step = BEAT / 4 if steps == 16 else BEAT / 2
                    drums.add(t0 + e * step, S.hat(open_=(e % 8 == 6)), (0.15 + 0.1 * lv) * (1 if e % 2 else 0.65), pan=0.32)
            if lv >= 0.56:
                notes = [S.m(nn) + 12 for nn in CH[ch][1:]]
                for e in range(8):
                    music.add(t0 + e * BEAT / 2, S.blip(notes[e % len(notes)]), 0.18 * lv, pan=-0.4 if e % 2 else 0.4)
            if sec.get("toms") and k % 2 == 1:
                for j, ff in enumerate((118, 96, 78)):
                    drums.add(t0 + BAR - BEAT + j * BEAT / 3, S.tom(ff), 0.45)

    # Sound design.
    for t, kind, *p in spec.get("sfx", []):
        g = p[0] if p else 1.0
        if kind == "tick":
            sfx.add(t, S.tick(rng.choice([2800, 3200, 3600])), 0.42 * g, pan=rng.uniform(-0.3, 0.3))
        elif kind == "key":
            sfx.add(t, keytick(), 0.32 * g, pan=rng.uniform(-0.2, 0.2))
        elif kind == "clock":
            sfx.add(t, S.clock_tick(), 0.3 * g, pan=0.3)
        elif kind == "blip":
            sfx.add(t, S.blip(int(p[1]) if len(p) > 1 else int(rng.choice([86, 88, 91, 93]))), 0.3 * g, pan=rng.uniform(-0.4, 0.4))
        elif kind == "confirm":
            sfx.add(t, confirm(), 0.36 * g)
        elif kind == "whoosh":
            dur = p[1] if len(p) > 1 else 0.9
            sfx.add(t - dur * 0.55, S.whoosh(dur, pan_from=p[2] if len(p) > 2 else -0.6, pan_to=p[3] if len(p) > 3 else 0.6), 0.36 * g)
        elif kind == "impact":
            sfx.add(t, S.impact(g), 0.8 * g)
        elif kind == "riser":
            sfx.add(t, S.riser(p[1]), 0.45 * g)
        elif kind == "swell":
            dur = p[1]
            sfx.add(t - dur, S.reverse_swell(dur), 0.42 * g)
        elif kind == "shimmer":
            sfx.add(t, S.shimmer(p[1] if len(p) > 1 else 2.0), 1.0 * g)
        elif kind == "glass":
            sfx.add(t, glass(p[1] if len(p) > 1 else "D6", 2.8), 0.8 * g, pan=rng.uniform(-0.3, 0.3))
        elif kind == "ripple":
            sfx.add(t, ripple_swell(), 1.0 * g)
        elif kind == "paper":
            sfx.add(t, paper(), 0.7 * g, pan=rng.uniform(-0.4, 0.4))
        elif kind == "lamp":
            sfx.add(t, lamp_click(), 0.6 * g, pan=-0.35)
            sfx.add(t + 0.05, hum(3.4), 1.0 * g, pan=-0.3)
        elif kind == "flaps":
            sfx.add(t, flaps(), 0.7 * g, pan=-0.15)
        elif kind == "signature":
            signature(sfx, t, g)
        else:
            raise ValueError(kind)

    if "final" in spec:
        t = spec["final"]
        for k, nn in enumerate(["F2", "C3", "A3", "C4", "F4", "A4", "C5"]):
            music.add(t + k * 0.035, S.piano(nn, 0.72, 7.5), 0.8, pan=(k - 3) * 0.12)
        music.add(t, S.pad(["F2", "C3", "A3", "E4", "G4"], 4.0, bright=2400, attack=0.5, release=3.4), 0.5)
        music.add(t, S.pad(["A4", "C5", "F5"], 4.0, bright=3600, attack=0.9, release=3.6, detune=0.08, voices=6), 0.2)

    kick_env = np.abs(drums.buf).max(1)
    kick_env = signal.lfilter([1], [1, -np.exp(-1 / (0.08 * SR))], kick_env) * (1 - np.exp(-1 / (0.08 * SR)))
    music.buf *= (1 - np.clip(kick_env * 3.0, 0, 0.42))[:, None]
    return S.reverb(music.buf, 3.6, 0.34) + S.reverb(drums.buf, 1.2, 0.12), S.reverb(sfx.buf, 2.6, 0.22)


# ── the narration ────────────────────────────────────────────────

def load_vo():
    meta = json.load(open(os.path.join(AUD, "vo", "vo.json")))
    return {line["id"]: line for line in meta["lines"]}


def place_vo(D, placements):
    lines = load_vo()
    vo = np.zeros((int(D * SR) + SR * 4, 2))
    cues = []
    for lid, t in placements:
        a, sr = sf.read(os.path.join(AUD, "vo", f"{lid}.flac"), dtype="float64")
        assert sr == SR, (lid, sr)
        i = int(t * SR)
        vo[i : i + len(a)] += np.stack([a, a], 1) * 0.86
        line = lines[lid]
        cues.append({"id": lid, "start": round(t, 3), "end": round(t + len(a) / SR, 3), "text": line["caption"], "words": line.get("words", [])})
    return vo, cues


# ── the hero (171.8 s, version 2) ─────────────────────────────────────────────

def hero_sfx_v1():
    """The first version's effects (132 s), in its own frames: Acts I, II, IV's Daily Capture, V, VI, VII's themes and VIII are re-used from it."""
    e = []
    for k in range(10):
        e.append((k + 0.0, "clock", 1.0 if 2 <= k <= 5 else 0.55))
    e += [(1.13, "lamp"), (4.6, "paper", 0.8), (7.3, "paper", 0.6), (8.7, "riser", 0.5, 1.3)]
    # The ring lights, the mark draws, the iris opens onto the Liquid Ripple.
    e += [(fr(300), "shimmer", 0.9, 2.2), (fr(302), "glass", 0.6, "D6"), (fr(316), "glass", 0.35, "A5"), (fr(352), "whoosh", 0.8, 1.4, -0.3, 0.3)]
    e += [(fr(340), "ripple", 0.9), (fr(400), "ripple", 0.8)]
    e += [(fr(382), "signature", 1.0)]
    # The dashboard rises; its countdown's reels settle.
    e += [(fr(448), "whoosh", 0.7, 1.2), (fr(436), "impact", 0.35), (fr(438), "flaps", 0.8), (fr(520), "whoosh", 0.45, 1.0, 0.4, -0.4), (fr(580), "impact", 0.32), (fr(582), "blip", 0.8, 93)]
    # Act III (version 1 only: the Roadmap's planes are re-used below).
    e += [(fr(654), "whoosh", 0.8, 1.1), (fr(732), "whoosh", 0.55, 0.6, -0.2, 0.2), (fr(750), "whoosh", 0.55, 0.6, -0.2, 0.2), (fr(768), "whoosh", 0.6, 0.6, -0.2, 0.2)]
    e += [(fr(734), "blip", 0.6, 86), (fr(752), "blip", 0.6, 89), (fr(770), "blip", 0.7, 93)]
    # Act IV: the wheel, Daily Capture, one save.
    e += [(fr(1236), "whoosh", 0.8, 1.1), (fr(1266), "tick", 0.9), (fr(1268), "shimmer", 0.6, 1.2), (fr(1270), "whoosh", 0.4, 0.5, 0.0, 0.0), (fr(1326), "tick", 0.9), (fr(1336), "swell", 0.4, 0.6)]
    e += [(fr(1361), "tick", 0.7), (fr(1380), "key", 0.8), (fr(1383), "key", 0.8), (fr(1386), "key", 0.8), (fr(1410), "tick", 0.6), (fr(1429), "tick", 0.7)]
    e += [(fr(1435 + 2 * k), "key", 0.7) for k in range(7)]
    e += [(fr(1451), "blip", 0.6, 88), (fr(1463), "confirm", 0.6), (fr(1470), "blip", 0.6, 93), (fr(1482), "whoosh", 0.35, 0.7, 0.2, -0.2)]
    e += [(fr(1512), "tick", 0.9), (fr(1514), "blip", 0.7, 91), (fr(1523), "tick", 1.0), (fr(1569), "confirm", 1.2), (fr(1575), "blip", 0.7, 86), (fr(1580), "blip", 0.7, 89), (fr(1585), "blip", 0.7, 93)]
    # Act V: the intervals, revision, mistakes, current affairs, the library, the graph.
    e += [(fr(1836), "whoosh", 0.8, 1.1)]
    e += [(fr(1832 + 8 * i), "blip", 0.8, [74, 77, 81, 84, 86, 89, 93][i]) for i in range(7)]
    e += [(fr(1904), "whoosh", 0.45, 0.9, 0.7, -0.7), (fr(1952), "confirm", 0.9), (fr(2012), "whoosh", 0.45, 0.9, 0.7, -0.7), (fr(2066), "tick", 0.8), (fr(2068), "blip", 0.5, 88)]
    e += [(fr(2094), "whoosh", 0.45, 0.9, 0.7, -0.7), (fr(2135), "swell", 0.35, 0.5), (fr(2180), "whoosh", 0.45, 0.9, 0.7, -0.7)]
    e += [(fr(2234), "shimmer", 1.0, 3.0), (fr(2240), "glass", 0.5, "D6"), (fr(2252), "glass", 0.35, "A6"), (fr(2264), "glass", 0.3, "F6"), (fr(2292), "glass", 0.7, "D6"), (fr(2294), "shimmer", 0.6, 1.6), (fr(2266), "impact", 0.3)]
    # Act VI: dark.
    e += [(fr(2346), "impact", 1.0), (fr(2350), "whoosh", 0.6, 1.2)]
    e += [(fr(2372 + 5 * k), "blip", 0.45, [81, 84, 86, 89, 91, 93][k]) for k in range(6)]
    e += [(fr(2462), "whoosh", 0.4, 1.0, -0.4, 0.4), (fr(2560), "whoosh", 0.5, 2.2, -0.8, 0.8), (fr(2660), "whoosh", 0.45, 1.0), (fr(2681), "impact", 0.35)]
    e += [(fr(2763), "tick", 0.8), (fr(2822), "tick", 0.9), (fr(2824), "swell", 0.3, 0.5), (fr(2880), "confirm", 1.0), (fr(2888), "impact", 0.85), (fr(2890), "shimmer", 1.0, 3.0)]
    # Act VII: the four themes and the phones.
    e += [(fr(3154), "glass", 0.5, "A5"), (fr(3154), "whoosh", 0.35, 0.5), (fr(3180), "glass", 0.5, "D6"), (fr(3180), "whoosh", 0.35, 0.5), (fr(3207), "glass", 0.6, "F6"), (fr(3207), "whoosh", 0.4, 0.6), (fr(3240), "shimmer", 0.8, 2.0)]
    e += [(fr(3286), "whoosh", 0.4, 0.9, 0.3, -0.3), (fr(3294), "whoosh", 0.4, 0.9, 0.4, -0.2), (fr(3302), "whoosh", 0.4, 0.9, 0.5, -0.1), (fr(3290), "impact", 0.28)]
    # Act VIII.
    e += [(fr(3458), "swell", 0.6, 1.0), (fr(3462), "shimmer", 0.8, 2.8)]
    e += [(fr(at), "impact", 0.35) for at in (3468, 3516, 3567, 3615)]
    e += [(fr(3640), "riser", 0.7, 2.0), (fr(3690), "impact", 0.9), (fr(3690), "signature", 1.2)]
    return e


def moved(events, a, b, by):
    """The first version's effects between its frames a and b, `by` frames later."""
    return [(t + fr(by), *rest) for t, *rest in events if fr(a) <= t < fr(b)]


def hero_sfx():
    v1 = hero_sfx_v1()
    e = moved(v1, -1e9, 642, 0)  # Acts I and II, as they were
    # Act III: the Roadmap's Journey and its plans in depth, as the first version's planes.
    e += moved(v1, 642, 800, 0)
    # The Planning Studio: Direction, Next week, Intention, Actions, Review, Finish planning.
    e += [(fr(862), "tick", 0.8), (fr(866), "whoosh", 0.35, 0.6, 0.2, -0.2), (fr(882), "tick", 0.8), (fr(896), "tick", 0.8), (fr(912), "tick", 0.7), (fr(918), "whoosh", 0.3, 0.5, 0.3, -0.3)]
    e += [(fr(928 + 2 * k), "key", 0.6) for k in range(10)]
    e += [(fr(960), "tick", 0.7), (fr(964), "whoosh", 0.3, 0.5, 0.3, -0.3)]
    e += [(fr(968 + 2 * k), "key", 0.55) for k in range(12)]
    e += [(fr(1006), "tick", 0.7), (fr(1012), "whoosh", 0.3, 0.5, 0.3, -0.3), (fr(1026), "blip", 0.6, 91), (fr(1044), "confirm", 0.9)]
    e += [(fr(1050), "swell", 0.5, 1.4)]
    # "Study 40 hours this week", in the Goal Studio.
    e += [(fr(1092), "tick", 0.7)]
    e += [(fr(1126 + 3 * k), "key", 0.8) for k in range(24)]
    e += [(fr(1138), "blip", 0.7, 88), (fr(1156), "blip", 0.7, 91), (fr(1164), "blip", 0.7, 95), (fr(1232), "confirm", 1.0), (fr(1238), "glass", 0.35, "A5")]
    # "Wake up before 6 AM", in the Habit Studio.
    e += [(fr(1266 + 3 * k), "key", 0.8) for k in range(19)]
    e += [(fr(1278), "blip", 0.7, 88), (fr(1292), "blip", 0.7, 93), (fr(1356), "confirm", 1.0), (fr(1386), "whoosh", 0.5, 1.0)]
    # Act IV: the Crown, Daily Capture, one save, 222 frames later than the first version.
    e += moved(v1, 1224, 1600, 222)
    # The Crown closes its ring, a check settles, "Logged".
    e += [(fr(1800), "shimmer", 0.5, 1.2), (fr(1812), "glass", 0.45, "F6"), (fr(1822), "blip", 0.6, 98)]
    e += [(fr(1858), "impact", 0.3), (fr(1886), "impact", 0.32), (fr(1888), "glass", 0.5, "F6")]
    for k, at in enumerate([1928, 1960, 1992, 2024]):
        e += [(fr(at), "whoosh", 0.45, 0.8, 0.5, -0.3), (fr(at + 4), "blip", 0.75, [86, 89, 93, 98][k])]
    # Focus Mode: the wheel's Focus, the four ways to study, 45 minutes, then the journal.
    e += [(fr(2084), "whoosh", 0.6, 1.0), (fr(2094), "tick", 0.8), (fr(2110), "shimmer", 0.45, 1.2), (fr(2128), "tick", 0.7), (fr(2140), "tick", 0.7), (fr(2160), "tick", 0.6), (fr(2172), "tick", 0.9), (fr(2176), "swell", 0.35, 0.6)]
    e += [(fr(2202), "riser", 0.4, 1.5)]
    e += [(fr(2200 + 3 * k), "clock", 0.28 + 0.01 * k) for k in range(15)]
    e += [(fr(2266), "glass", 0.55, "A5"), (fr(2302), "tick", 0.8), (fr(2322), "shimmer", 0.5, 1.6), (fr(2350), "confirm", 1.0), (fr(2370), "blip", 0.6, 93)]
    # Echo, typed: Tell, Review, Done.
    e += [(fr(2380), "whoosh", 0.6, 1.0), (fr(2390), "tick", 0.8), (fr(2400), "shimmer", 0.45, 1.2)]
    e += [(fr(2410 + 2 * k), "key", 0.6) for k in range(29)]
    e += [(fr(2488), "tick", 0.8), (fr(2492), "swell", 0.35, 0.6), (fr(2538), "tick", 0.8), (fr(2560), "whoosh", 0.35, 0.7, 0.3, -0.3)]
    e += [(fr(2570), "blip", 0.5, 86), (fr(2578), "blip", 0.5, 89), (fr(2586), "blip", 0.5, 91), (fr(2594), "blip", 0.5, 93), (fr(2616), "confirm", 1.1), (fr(2630), "glass", 0.55, "D6"), (fr(2632), "shimmer", 0.6, 1.8)]
    # Acts V and VI, 904 frames later.
    e += moved(v1, 1824, 2934, 904)
    # Act VII: habits, health, the diary.
    e += [(fr(3838), "swell", 0.6, 1.2), (fr(3842), "shimmer", 0.8, 2.4)]
    e += [(fr(3849), "tick", 0.7), (fr(3852), "blip", 0.5, 91), (fr(3897), "tick", 0.7), (fr(3900), "blip", 0.5, 95), (fr(3925), "tick", 0.6)]
    e += [(fr(4067), "tick", 0.7), (fr(4072), "paper", 0.6)]
    e += [(fr(4124 + 4 * k), "key", 0.5) for k in range(6)]
    e += [(fr(4160), "confirm", 0.6), (fr(4172), "blip", 0.5, 93)]
    # The four themes and the phones, 1,054 frames later.
    e += moved(v1, 3142, 3344, 1054)
    # Everything else, in two rows.
    e += [(fr(at), "tick", 0.7) for at in (4402, 4420, 4440, 4460, 4480, 4520, 4538, 4556, 4574, 4592)]
    # Act VIII, 1,194 frames later.
    e += moved(v1, 3456, 1e9, 1194)
    return sorted(e, key=lambda x: x[0])


def hero_spec():
    D = TL["duration"]
    return {
        "duration": D,
        "drone": [(0.0, 11.2)],
        "piano": [(0.5, "D4", 0.34), (2.2, "A4", 0.26), (4.1, "F4", 0.28), (6.1, "E5", 0.2), (8.15, "D5", 0.3), (9.6, "A5", 0.22)],
        "motif": [(fr(436), "motif", 0, 0.42), (21.8, "motif", 0, 0.36), (fr(1452), "motif", 0, 0.32), (fr(2740), "motif", 12, 0.3), (101.33, "motif", 0, 0.32), (128.33, "home", 0, 0.34), (136.1, "motif", 3, 0.3)],
        "sections": [
            {"from": 10.0, "to": 14.4, "chords": ["Dm9", "Bbmaj7"], "level": 0.12, "strings": 0.25},
            {"from": 14.4, "to": 21.4, "chords": ["Dm", "Bb", "F"], "level": 0.26, "strings": 0.45},
            {"from": 21.4, "to": 48.2, "chords": ["F", "C", "Dm", "Bb"], "level": 0.42, "strings": 0.4},
            {"from": 48.2, "to": 69.4, "chords": ["Bb", "C", "Dm", "F"], "level": 0.58, "strings": 0.45},
            {"from": 69.4, "to": 90.93, "chords": ["Dm", "Bb", "F", "C"], "level": 0.46, "build": 0.6, "strings": 0.55},
            {"from": 90.93, "to": 108.33, "chords": ["Dm", "Am", "Bb", "F"], "level": 0.48, "strings": 0.6},
            {"from": 108.33, "to": 127.93, "chords": ["Dm", "Bb", "Gm", "A"], "level": 0.6, "build": 0.82, "strings": 0.8, "toms": True},
            {"from": 127.93, "to": 155.0, "chords": ["F", "C", "Bbmaj7", "F"], "level": 0.42, "build": 0.52, "strings": 0.6},
            {"from": 155.0, "to": 162.8, "chords": ["Bb", "C", "Dm", "Csus"], "level": 0.6, "build": 0.74, "strings": 0.9},
            {"from": 162.8, "to": 167.0, "chords": ["Fadd9", "Bbmaj7"], "level": 0.14, "strings": 0.6},
        ],
        "final": 167.0,
        "sfx": hero_sfx(),
        "vo": [(lid, t) for lid, t in TL["vo"]],
    }


# ── the 30-second commercial: the hero's picture moments, its own music ──

CUT30 = [(0, 86, 64), (80, 134, 246), (128, 244, 312), (238, 410, 432), (404, 560, 1100), (554, 610, 1476), (604, 674, 1848), (668, 744, 3256)]


def map_cut(events, cut):
    """Take each hero effect to the 30-second film's time, if its frame is shown there."""
    out = []
    for t, kind, *p in events:
        h = t * FPS
        for a, b, hs in cut:
            if hs <= h < hs + (b - a):
                out.append(((a + (h - hs)) / FPS, kind, *p))
                break
    return out


def c30_spec():
    ev = [x for x in map_cut(hero_sfx(), CUT30) if x[1] not in ("clock",)]
    ev += [(fr(80), "whoosh", 0.4, 0.6), (fr(128), "whoosh", 0.4, 0.6), (fr(404), "whoosh", 0.5, 0.8), (fr(554), "whoosh", 0.5, 0.8), (fr(604), "whoosh", 0.4, 0.6), (fr(668), "impact", 0.7)]
    ev += [(fr(684), "riser", 0.6, 1.3), (fr(722), "impact", 0.8), (fr(724), "signature", 1.1)]
    return {
        "duration": 30.0,
        "drone": [(0.0, 4.4)],
        "piano": [(0.15, "D4", 0.32), (2.0, "A4", 0.25), (3.3, "F5", 0.26)],
        "motif": [(fr(240), "motif", 0, 0.38)],
        "sections": [
            {"from": 4.2, "to": 8.0, "chords": ["Dm9", "Bbmaj7"], "level": 0.16, "strings": 0.4},
            {"from": 8.0, "to": 13.6, "chords": ["Dm", "Bb", "F"], "level": 0.34, "strings": 0.5},
            {"from": 13.6, "to": 22.2, "chords": ["Bb", "C", "Dm", "F"], "level": 0.56, "strings": 0.5},
            {"from": 22.2, "to": 24.0, "chords": ["Dm", "A"], "level": 0.72, "strings": 0.8, "toms": True},
            {"from": 24.0, "to": 27.0, "chords": ["Fadd9"], "level": 0.12, "strings": 0.6},
        ],
        "final": 27.3,
        "sfx": ev,
        "vo": [("R01", 0.3), ("R04", 4.55), ("R05", 8.0), ("R08", 13.7), ("R10", 18.6), ("R17", 22.4), ("R28", 25.8), ("R28E", 26.6), ("R29", 27.3)],
    }


def v15_spec():
    ev = [(0.0, "clock", 0.5), (1.0, "clock", 0.45), (fr(66), "shimmer", 0.9, 2.0), (fr(68), "glass", 0.6, "D6"), (fr(100), "whoosh", 0.7, 1.2), (fr(96), "ripple", 0.8)]
    ev += [(fr(112), "signature", 1.0), (fr(150), "whoosh", 0.6, 0.9), (fr(226), "whoosh", 0.5, 0.8, 0.6, -0.6), (fr(280), "whoosh", 0.5, 0.8, 0.6, -0.6), (fr(236), "impact", 0.35)]
    ev += [(fr(276), "riser", 0.55, 1.0), (fr(306), "impact", 0.85), (fr(308), "signature", 1.1)]
    return {
        "duration": 15.0,
        "drone": [(0.0, 3.6)],
        "piano": [(0.2, "D4", 0.3), (1.4, "A4", 0.24)],
        "motif": [(fr(150), "motif", 0, 0.36)],
        "sections": [
            {"from": 3.0, "to": 5.0, "chords": ["Dm9"], "level": 0.14, "strings": 0.4},
            {"from": 5.0, "to": 10.2, "chords": ["Bb", "C", "Dm"], "level": 0.5, "strings": 0.5},
            {"from": 10.2, "to": 13.0, "chords": ["Fadd9"], "level": 0.12, "strings": 0.6},
        ],
        "final": 13.0,
        "sfx": ev,
        "vo": [("R04", 2.4), ("R05", 5.1), ("R28", 11.4), ("R28E", 12.2), ("R29", 13.0)],
    }


SPECS = {"hero": hero_spec, "c30": c30_spec, "v15": v15_spec}


def true_peak_db(x):
    up = signal.resample_poly(x, 4, 1, axis=0)
    return 20 * np.log10(np.max(np.abs(up)) + 1e-12)


def render(cut):
    spec = SPECS[cut]()
    D = spec["duration"]
    music, sfx = arrange(spec)
    vo, cues = place_vo(D, spec["vo"])
    mix = S.master(music, sfx, vo, D)
    tp = true_peak_db(mix)
    if tp > -1.1:
        mix *= 10 ** ((-1.2 - tp) / 20)
    os.makedirs(os.path.join(AUD, "stems"), exist_ok=True)
    sf.write(os.path.join(AUD, f"mix-{cut}.wav"), mix.astype(np.float32), SR, subtype="PCM_24")
    sf.write(os.path.join(AUD, "stems", f"{cut}-music.wav"), music[: int(D * SR)].astype(np.float32), SR, subtype="PCM_24")
    sf.write(os.path.join(AUD, "stems", f"{cut}-vo.wav"), vo[: int(D * SR)].astype(np.float32), SR, subtype="PCM_24")
    meter = pyln.Meter(SR)
    lufs = meter.integrated_loudness(mix)
    with open(os.path.join(AUD, f"cues-{cut}.json"), "w") as f:
        json.dump({"cut": cut, "duration": D, "lufs": round(lufs, 2), "true_peak_db": round(true_peak_db(mix), 2), "cues": cues}, f, indent=1)
    print(f"{cut}: {D:.1f} s, {lufs:.2f} LUFS, true peak {true_peak_db(mix):.2f} dBTP, {len(cues)} lines")


if __name__ == "__main__":
    which = sys.argv[1] if len(sys.argv) > 1 else "all"
    for c in (["hero", "c30", "v15"] if which == "all" else [which]):
        render(c)
