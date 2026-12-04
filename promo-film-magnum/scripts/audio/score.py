"""THE UNSEEN JOURNEY: the original score, the sound design and the final mix.

    python scripts/audio/samples.py     # once: the piano samples
    python scripts/audio/score.py       # writes public/audio/mix/*.wav

Everything is composed here against the film's own timeline
(src/lib/timeline.json): the chords change on the cuts, the sound design
lands on picture events, and the narration (public/audio/vo/) sits on top.

  strings     synthesised ensembles: seven detuned band-limited saws per note,
              each with its own slow vibrato, filtered and swelled
  piano       Salamander Grand Piano (Alexander Holm, CC BY 3.0)
  glass       FM bells with inharmonic partials: Echo, the mark, the ₹0
  design      clock, lamp, paper, UI ticks, data blips, whooshes, risers, impacts
  space       a synthetic stereo hall (decaying, darkening noise)

Mix: music ducked under the voice, everything summed, high-passed, brought
to -14 LUFS integrated with a 4x-oversampled true-peak limiter at -1.8 dBTP
(headroom for the AAC encode, which adds a few tenths of a dB).

Outputs (48 kHz, 24-bit): mix.wav (the master), narration.wav (the voice
alone, in place), soundtrack.wav (score and sound design, no voice).
"""
import json
import os
import sys

import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy import signal

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SR = 48000
TL = json.load(open(os.path.join(ROOT, "src", "lib", "timeline.json")))
CUE = TL["cues"]
DUR = float(TL["duration"])
N = int(SR * DUR)
rng = np.random.default_rng(2027)
OUT = os.path.join(ROOT, "public", "audio", "mix")
os.makedirs(OUT, exist_ok=True)

NOTE_INDEX = {"C": 0, "C#": 1, "Db": 1, "D": 2, "D#": 3, "Eb": 3, "E": 4, "F": 5, "F#": 6, "Gb": 6, "G": 7, "G#": 8, "Ab": 8, "A": 9, "A#": 10, "Bb": 10, "B": 11}


def midi(name):
    n, o = (name[:-1], int(name[-1])) if name[-2] not in "-" else (name[:-2], int(name[-2:]))
    return 12 * (o + 1) + NOTE_INDEX[n]


def hz(name):
    return 440.0 * 2 ** ((midi(name) - 69) / 12)


class Bus:
    """A stereo buffer the length of the film."""

    def __init__(self):
        self.x = np.zeros((2, N))

    def add(self, sig, t, gain=1.0, pan=0.0):
        sig = np.asarray(sig, dtype=np.float64)
        if sig.ndim == 1:
            l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
            sig = np.stack([sig * l * 1.4142, sig * r * 1.4142])
        i = int(round(t * SR))
        if i >= N:
            return
        j = min(N, i + sig.shape[1])
        a = max(0, -i)
        if j <= max(i, 0):
            return
        self.x[:, max(i, 0):j] += sig[:, a : a + (j - max(i, 0))] * gain


def adsr(n, a=0.01, d=0.1, s=0.8, r=0.3, hold=None):
    """Attack, decay, sustain for `hold` seconds, release; n samples total."""
    t = np.arange(n) / SR
    hold = (n / SR - r) if hold is None else hold
    e = np.where(t < a, t / max(a, 1e-6), np.where(t < a + d, 1 - (1 - s) * (t - a) / max(d, 1e-6), s))
    rel = np.clip((t - hold) / max(r, 1e-6), 0, 1)
    return e * (1 - rel) ** 2


def lp(x, f, order=2):
    b, a = signal.butter(order, min(f, SR * 0.45) / (SR / 2), "low")
    return signal.lfilter(b, a, x, axis=-1)


def hp(x, f, order=2):
    b, a = signal.butter(order, f / (SR / 2), "high")
    return signal.lfilter(b, a, x, axis=-1)


def bp(x, f0, f1, order=2):
    b, a = signal.butter(order, [f0 / (SR / 2), min(f1, SR * 0.45) / (SR / 2)], "band")
    return signal.lfilter(b, a, x, axis=-1)


def polyblep_saw(freq, n, phase0=0.0, fm=None):
    """A band-limited sawtooth (PolyBLEP). `fm` multiplies the frequency per sample (vibrato)."""
    inc = np.full(n, freq / SR) if fm is None else (freq / SR) * fm
    ph = (phase0 + np.cumsum(inc)) % 1.0
    dt = inc
    y = 2 * ph - 1
    m1 = ph < dt
    t1 = ph[m1] / dt[m1]
    y[m1] -= t1 + t1 - t1 * t1 - 1
    m2 = ph > 1 - dt
    t2 = (ph[m2] - 1) / dt[m2]
    y[m2] -= t2 * t2 + t2 + t2 + 1
    return y


# ── instruments ────────────────────────────────────────────────

def strings(note, dur, vel=0.5, attack=0.9, release=1.6, bright=2600, voices=7, detune=9.0):
    """An ensemble section on one note: detuned PolyBLEP saws, each with its own vibrato, swelled and filtered."""
    n = int((dur + release) * SR)
    f = hz(note) if isinstance(note, str) else note
    t = np.arange(n) / SR
    L, R = np.zeros(n), np.zeros(n)
    for v in range(voices):
        cents = (v - (voices - 1) / 2) / ((voices - 1) / 2) * detune + rng.normal(0, 1.2)
        rate = 4.6 + rng.random() * 1.4
        depth = (3.5 + rng.random() * 3) * np.clip(t / 1.2, 0, 1)
        fm = 2 ** ((cents + depth * np.sin(2 * np.pi * rate * t + rng.random() * 6.28)) / 1200)
        s = polyblep_saw(f, n, rng.random(), fm)
        pan = (v / (voices - 1)) * 1.6 - 0.8
        L += s * np.cos((pan + 1) * np.pi / 4)
        R += s * np.sin((pan + 1) * np.pi / 4)
    env = adsr(n, attack, 0.4, 0.85, release, hold=dur)
    out = np.stack([L, R]) * env / voices
    # The filter opens with the swell: darker at rest, brighter as it blooms.
    out = 0.6 * lp(out, bright * 0.55, 2) + 0.4 * lp(out, bright, 2)
    return hp(out, 70) * vel


PIANO = {}


def piano_sample(note):
    m = midi(note)
    names = [f"{n}{o}" for o in range(1, 8) for n in ("C", "Ds", "Fs", "A")]
    best = min(names, key=lambda k: abs(midi(k.replace("Ds", "D#").replace("Fs", "F#")) - m))
    if best not in PIANO:
        path = os.path.join(ROOT, "public", "audio", "samples", "piano", f"{best}.wav")
        PIANO[best] = sf.read(path)[0].astype(np.float64)
    base = midi(best.replace("Ds", "D#").replace("Fs", "F#"))
    return PIANO[best], m - base


def piano(note, vel=0.5, dur=3.5):
    x, semis = piano_sample(note)
    ratio = 2 ** (semis / 12)
    n = min(len(x), int((dur + 1.2) * SR * ratio))
    src = x[:n]
    idx = np.arange(0, n - 1, ratio)
    y = np.interp(idx, np.arange(n), src)
    y = lp(y, 1800 + vel * 6000, 1)
    fade = adsr(len(y), 0.002, 0.05, 1.0, 1.0, hold=dur)
    return y * fade * (0.35 + vel * 0.9)


def bell(freq, dur=2.5, vel=0.4, ratio=3.5, index=2.2, decay=1.4):
    """Glass: FM with an inharmonic modulator, the brightness decaying faster than the tone."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    mod = np.sin(2 * np.pi * freq * ratio * t) * index * np.exp(-t * 3.2)
    y = np.sin(2 * np.pi * freq * t + mod) * np.exp(-t / decay)
    y += 0.35 * np.sin(2 * np.pi * freq * 2.76 * t) * np.exp(-t / (decay * 0.5))
    y *= np.clip(t / 0.004, 0, 1)
    return y * vel


def sub_hit(dur=3.0, f0=58, f1=34, vel=1.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = f1 + (f0 - f1) * np.exp(-t * 6)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.9)
    thump = np.sin(2 * np.pi * np.cumsum(140 * np.exp(-t * 30) + 50) / SR) * np.exp(-t * 14)
    noise = lp(rng.normal(0, 1, n), 900, 2) * np.exp(-t * 18) * 0.4
    return (y + 0.6 * thump + noise) * vel


def noise_sweep(dur, f0, f1, vel=0.3, q=0.5, shape="rise"):
    """A whoosh or riser: band-passed noise whose centre moves from f0 to f1."""
    n = int(dur * SR)
    x = rng.normal(0, 1, n)
    out = np.zeros(n)
    hop = 512
    for s in range(0, n, hop):
        p = s / n
        fc = f0 * (f1 / f0) ** p
        seg = x[max(0, s - 2048) : s + hop]
        y = bp(seg, max(40, fc * (1 - q)), fc * (1 + q))
        out[s : s + hop] = y[-min(hop, n - s) :]
    t = np.arange(n) / n
    env = t ** 2.2 if shape == "rise" else np.sin(np.pi * t) ** 1.5
    return out * env * vel


def click(vel=0.3, f=2600, dur=0.03):
    n = int(dur * SR)
    t = np.arange(n) / SR
    body = np.sin(2 * np.pi * f * t) * np.exp(-t * 180)
    tick = bp(rng.normal(0, 1, n), f * 0.6, f * 1.6) * np.exp(-t * 600)
    return (body * 0.6 + tick) * vel


def clock_tick(vel=0.5):
    n = int(0.12 * SR)
    t = np.arange(n) / SR
    a = bp(rng.normal(0, 1, n), 1800, 5200) * np.exp(-t * 400)
    b = np.sin(2 * np.pi * 2150 * t) * np.exp(-t * 90) * 0.35 + np.sin(2 * np.pi * 980 * t) * np.exp(-t * 60) * 0.25
    return (a + b) * vel


def blip(freq, vel=0.2, dur=0.12):
    n = int(dur * SR)
    t = np.arange(n) / SR
    return np.sin(2 * np.pi * freq * t) * np.clip(t / 0.003, 0, 1) * np.exp(-t * 28) * vel


def hall(n=int(3.6 * SR), rt60=2.9, seed=11):
    """A stereo hall: decaying noise, the tail darkening, the sides decorrelated."""
    r = np.random.default_rng(seed)
    t = np.arange(n) / SR
    env = 10 ** (-3 * t / rt60)
    out = []
    for _ in range(2):
        x = r.normal(0, 1, n) * env
        early = lp(x, 9000, 1)
        late = lp(x, 2600, 2)
        mixw = np.clip(t / 0.6, 0, 1)
        y = early * (1 - mixw) + late * mixw
        y[: int(0.018 * SR)] = 0
        out.append(y)
    ir = np.stack(out)
    return ir / np.sqrt(np.sum(ir ** 2) / 2)


def reverb(x, wet=0.3, ir=None):
    ir = hall() if ir is None else ir
    y = np.stack([signal.fftconvolve(x[c], ir[c])[: x.shape[1]] for c in range(2)])
    return x * (1 - wet * 0.5) + y * wet


# ── composition ───────────────────────────────────────────────

music = Bus()   # strings, piano, pulse: ducked under the voice
glass = Bus()   # bells and shimmer: ducked less
design = Bus()  # sound design: on picture, ducked least
dry = Bus()     # sub hits and clicks that stay out of the hall
swell = Bus()   # the reversed swell into the ₹0: the one sound allowed into the silence


def gate_curve():
    """The two silences: before the orb, and before the ₹0. Everything (tails included) is drawn down to nothing."""
    t = np.arange(N) / SR
    g = np.ones(N)
    for a, b, c, floor in ((CUE["echoSilence"] - 0.08, CUE["echoSilence"] + 0.06, CUE["orb"] - 0.02, 0.03), (CUE["silence"] - 0.55, CUE["silence"] + 0.05, CUE["rupee"] - 0.02, 0.0)):
        down = np.clip((t - a) / (b - a), 0, 1)
        g = np.where((t >= a) & (t < c), 1 - (1 - floor) * (down ** 1.5), g)
    return np.stack([g, g])

CH = {
    "Dm9": ["D2", "A2", "F3", "A3", "E4"],
    "Dm": ["D2", "A2", "D3", "F3", "A3"],
    "Bbmaj7": ["Bb1", "F2", "D3", "A3"],
    "Bb": ["Bb1", "F2", "Bb2", "D3", "F3"],
    "Gm7": ["G1", "D2", "Bb2", "F3"],
    "Gm": ["G1", "D2", "G2", "Bb2", "D3"],
    "Am7": ["A1", "E2", "G2", "C3"],
    "F": ["F1", "C2", "F2", "A2", "C3"],
    "Fadd9": ["F1", "C2", "G2", "A2", "C3"],
    "F/A": ["A1", "C2", "F2", "A2", "C3"],
    "C": ["C2", "G2", "C3", "E3", "G3"],
    "C/E": ["E1", "C2", "G2", "C3", "E3"],
    "Dm7": ["D2", "A2", "C3", "F3"],
    "A": ["A1", "E2", "A2", "C#3", "E3"],
}


def up(notes, octaves=1):
    out = []
    for nme in notes:
        n, o = nme[:-1], int(nme[-1])
        out.append(f"{n}{o + octaves}")
    return out


def pad(chord, t0, t1, vel=0.35, octave=1, attack=1.2, bright=2400, low=True):
    """A chord for the strings, from t0 to t1, with cellos and basses an octave below when `low`."""
    notes = CH[chord]
    for k, nme in enumerate(up(notes, octave)):
        music.add(strings(nme, t1 - t0, vel * (0.75 if k == 0 else 1.0), attack, 1.8, bright), t0, 1.0)
    if low:
        music.add(strings(notes[0] if notes[0][-1] != "1" else up([notes[0]])[0], t1 - t0, vel * 0.7, attack * 1.3, 2.0, 900, 5, 6), t0, 1.0)


def keys(seq, gain=1.0):
    for t, nme, v in seq:
        music.add(piano(nme, v), t, gain, pan=(midi(nme) - 60) / 40)


def pulse(t0, t1, bpm, notes, vel=0.12, div=4, bright=3200):
    """An arpeggiated pluck (short filtered saws) on the beat grid."""
    step = 60 / bpm / (div / 1)
    i = 0
    t = t0
    while t < t1 - 0.01:
        nme = notes[i % len(notes)]
        n = int(0.32 * SR)
        s = polyblep_saw(hz(nme), n, rng.random())
        s = lp(s, bright, 2) * adsr(n, 0.003, 0.08, 0.25, 0.2, hold=0.08)
        music.add(s * vel, t, 1.0, pan=0.35 * np.sin(i * 1.3))
        t += step
        i += 1


def heartbeat(t0, t1, bpm, vel=0.35):
    t = t0
    while t < t1:
        k = int(0.4 * SR)
        tt = np.arange(k) / SR
        y = np.sin(2 * np.pi * np.cumsum(55 + 70 * np.exp(-tt * 25)) / SR) * np.exp(-tt * 9)
        dry.add(y * vel, t)
        t += 60 / bpm


def compose():
    # S01: the unseen journey. A clock, a room, a piano finding its way.
    for k in range(13):
        design.add(clock_tick(0.32 if k else 0.4), 0.25 + k, 1.0, pan=0.25)
    design.add(lp(rng.normal(0, 1, N), 500, 2) * 0.0022, 0)  # the room
    design.add(click(0.45, 1400, 0.05), CUE["lampOn"], 1.0, pan=-0.4)  # the lamp's switch
    keys([(0.9, "D3", 0.25), (1.25, "A3", 0.22), (1.7, "F4", 0.3), (2.6, "E4", 0.24), (3.5, "A4", 0.28), (4.3, "D4", 0.2),
          (4.82, "Bb2", 0.28), (4.86, "D4", 0.26), (5.3, "F4", 0.24), (5.9, "A4", 0.3),
          (6.35, "G2", 0.3), (6.4, "Bb3", 0.26), (6.9, "D4", 0.24), (7.4, "F4", 0.26),
          (7.88, "A2", 0.3), (7.92, "C4", 0.24), (8.5, "E4", 0.24), (9.3, "G4", 0.28), (10.0, "C4", 0.2),
          (10.55, "D2", 0.34), (10.6, "A3", 0.26), (11.1, "F4", 0.28), (11.9, "E4", 0.3), (12.4, "A4", 0.34)])
    pad("Dm9", 4.8, 13.0, 0.16, 1, attack=3.0, bright=1500)
    # S02: the problem. The clock speeds up, the strings tighten, it all stops dead.
    tk = 13.25
    gap = 1.0
    while tk < CUE["align"] - 0.05:
        design.add(clock_tick(0.34), tk, 1.0, pan=0.25)
        gap = max(0.09, gap * 0.82)
        tk += gap
    for i, t in enumerate(np.arange(12.9, CUE["align"] - 0.1, 0.25)):
        music.add(strings("D2" if i % 2 == 0 else "D3", 0.22, 0.22, 0.02, 0.15, 1800, 5, 6), float(t))
    pad("Dm", 12.9, CUE["align"] - 0.15, 0.22, 2, attack=2.6, bright=3200, low=False)
    music.add(strings("Eb4", CUE["align"] - 14.5, 0.12, 2.0, 0.2, 3000), 14.5)
    design.add(noise_sweep(CUE["align"] - 15.2, 300, 6000, 0.22), 15.2)
    # The order becomes light.
    glass.add(np.flip(reverb(np.stack([bell(hz("F5"), 2.0, 0.4)] * 2), 0.9)[:, : int(1.2 * SR)], axis=1), CUE["flood"] - 1.2 + 0.05)
    for k, nme in enumerate(["F6", "C6", "A5", "F5"]):
        glass.add(bell(hz(nme), 3.0, 0.16), CUE["flood"] + k * 0.07, 1.0, pan=0.5 - k * 0.3)

    # S03: the grand revelation. An impact, F major, the motif in glass.
    dry.add(sub_hit(3.5, 62, 36, 0.8), CUE["markRing"])
    design.add(noise_sweep(1.1, 2500, 9000, 0.1, 0.3, "swell"), CUE["markRing"] - 0.3)
    pad("F", CUE["markRing"], 22.1, 0.32, 1, attack=0.8, bright=3600)
    keys([(CUE["markRing"], "F2", 0.5), (CUE["markRing"] + 0.02, "C4", 0.4), (CUE["markRing"] + 0.04, "A4", 0.42), (CUE["markRing"] + 0.06, "F5", 0.38)])
    for k, (nme, dt) in enumerate([("C6", 0.0), ("A5", 0.22), ("F6", 0.44)]):  # the motif: Do, or, Die
        glass.add(bell(hz(nme), 3.0, 0.2), CUE["markNode"] + 0.95 + dt, 1.0, pan=-0.2 + k * 0.2)
    for c, a, b in [("F", 22.1, 24.5), ("C/E", 24.5, 26.0), ("Dm7", 26.0, 27.3)]:
        pad(c, a, b, 0.24, 1, attack=0.5, bright=3000)
    pulse(22.1, 27.3, 100, ["F4", "C5", "A4", "C5", "G4", "C5", "A4", "E5"], 0.07)

    # S04: the architecture of ambition.
    for c, a, b in [("Bb", 27.3, 29.4), ("F/A", 29.4, 31.6), ("Gm7", 31.6, 33.4), ("C", 33.4, 35.7)]:
        pad(c, a, b, 0.24, 1, attack=0.45, bright=3200)
    pulse(27.3, 35.7, 100, ["Bb4", "F5", "D5", "F5", "A4", "F5", "C5", "F5"], 0.075)
    heartbeat(27.3, 35.6, 50, 0.22)
    scale = ["F4", "G4", "A4", "Bb4", "C5", "D5", "E5", "F5", "G5", "A5", "Bb5", "C6"]
    for i, nme in enumerate(scale):
        glass.add(bell(hz(nme), 1.4, 0.09, 2.0, 1.2, 0.5), 27.9 + i * 0.12 + 0.05, 1.0, pan=-0.6 + i * 0.1)
    design.add(noise_sweep(0.9, 400, 3000, 0.12, 0.6, "swell"), CUE["weekOpen"] - 0.4)
    for k in range(5):
        design.add(blip(1320 + k * 110, 0.08), 32.3 + k * 0.14)
    design.add(noise_sweep(0.8, 6000, 900, 0.1, 0.5, "swell"), CUE["roadmapMatch"] - 0.35)

    # S05: the living ecosystem.
    for c, a, b in [("Dm", 35.7, 38.0), ("Bb", 38.0, CUE["captureSave"]), ("F", CUE["captureSave"], 43.5), ("C", 43.5, 46.3)]:
        pad(c, a, b, 0.24, 1, attack=0.5, bright=3200)
    pulse(35.7, 41.5, 100, ["D5", "A4", "F4", "A4", "D5", "A4", "E5", "A4"], 0.065)
    pulse(41.6, 46.3, 100, ["F4", "C5", "A4", "C5", "G4", "C5", "A4", "F5"], 0.075)
    for dt in (0.0, 0.85):
        design.add(click(0.12, 3200), CUE["captureWheel"] + dt)
    for k in range(8):
        design.add(click(0.05, 3600 + 200 * (k % 3), 0.02), 39.0 + k * 0.05)
    design.add(click(0.16, 2400), CUE["captureSave"])
    glass.add(bell(hz("C6"), 1.6, 0.18), CUE["captureSave"] + 0.02)
    glass.add(bell(hz("F6"), 2.2, 0.16), CUE["captureSave"] + 0.14)
    dry.add(sub_hit(1.6, 90, 45, 0.35), CUE["pulse"])
    design.add(noise_sweep(0.7, 900, 7000, 0.14, 0.4, "swell"), CUE["pulse"] - 0.1)
    for i, nme in enumerate(["A5", "C6", "D6", "F6", "G6", "A6"]):
        glass.add(bell(hz(nme), 1.8, 0.12), CUE["pulse"] + 0.55 + i * 0.32, 1.0, pan=-0.7 + i * 0.28)

    # S06: knowledge and memory.
    for c, a, b in [("Bb", 46.3, 48.3), ("Gm", 48.3, 50.6), ("Dm", 50.6, 52.0), ("F", 52.0, 52.8)]:
        pad(c, a, b, 0.22, 1, attack=0.6, bright=2800)
    pulse(46.3, 52.8, 100, ["Bb4", "D5", "F5", "D5", "G4", "D5", "Bb4", "D5"], 0.06)
    for k in range(18):
        design.add(click(0.03, 3000 + 100 * (k % 5), 0.015), 46.2 + k * 0.035)
    for i, nme in enumerate(["D4", "F4", "A4", "D5", "F5", "A5"]):
        glass.add(bell(hz(nme), 2.4, 0.1, 2.8, 1.6, 1.0), 48.6 + i * 0.08, 1.0, pan=-0.5 + i * 0.2)
    design.add(noise_sweep(0.6, 700, 2600, 0.1, 0.5, "swell"), 49.7)
    glass.add(bell(hz("A5"), 1.6, 0.14), 50.3)
    design.add(click(0.16, 2600), CUE["recalled"])
    glass.add(bell(hz("D6"), 1.6, 0.12), CUE["recalled"] + 0.05)
    design.add(noise_sweep(0.5, 3000, 800, 0.08, 0.6, "swell"), CUE["currentAffairs"] - 0.2)

    # S07: intelligence (Obsidian). Darker, closer; the data counts.
    for c, a, b in [("Dm", 52.8, 55.4), ("Bb", 55.4, 57.0), ("C", 57.0, 58.8), ("A", 58.8, 60.0)]:
        pad(c, a, b, 0.22, 1, attack=0.6, bright=2200)
    heartbeat(52.8, 59.9, 64, 0.3)
    for k in range(22):
        design.add(blip(900 + (k * 37) % 700, 0.045, 0.06), 53.4 + k * 0.045)
    design.add(noise_sweep(1.0, 500, 2400, 0.1, 0.5, "swell"), CUE["deconstruct"] - 0.2)
    glass.add(bell(hz("E5"), 1.6, 0.12), CUE["reveal"])
    design.add(noise_sweep(0.6, 2400, 700, 0.08, 0.5, "swell"), CUE["coach"] - 0.25)

    # S08: less noise (pings that fade), then focus: one clean tone and a slow heart.
    for k in range(9):
        design.add(blip(1760 + 220 * (k % 4), 0.05, 0.1), 59.95 + k * 0.11, 1.0, pan=np.sin(k * 2.1) * 0.8)
    design.add(noise_sweep(1.2, 5000, 300, 0.07, 0.6, "swell"), 60.85)
    pad("F", 61.2, 62.7, 0.2, 1, attack=0.9, bright=2000)
    glass.add(bell(hz("F5"), 3.5, 0.16, 2.0, 1.0, 2.0), CUE["focusStart"])
    heartbeat(61.3, 65.7, 60, 0.24)
    for c, a, b in [("Gm", 62.7, 64.2), ("Bb", 64.2, 65.8)]:
        pad(c, a, b, 0.22, 1, attack=0.5, bright=2600)
    pulse(62.7, 65.8, 100, ["G4", "Bb4", "D5", "Bb4"], 0.06, 2)

    # S09: solace. Piano alone, then strings beneath it; no percussion.
    keys([(65.9, "F2", 0.3), (66.0, "A3", 0.26), (66.2, "F4", 0.3), (67.0, "A4", 0.28), (67.8, "C5", 0.32), (69.2, "Bb4", 0.28), (69.9, "Bb2", 0.3),
          (70.1, "A4", 0.26), (71.0, "G4", 0.28), (71.9, "F4", 0.3), (72.4, "G2", 0.3), (72.6, "D4", 0.24), (73.3, "Bb4", 0.3), (74.2, "A4", 0.28),
          (75.0, "C2", 0.3), (75.1, "G4", 0.26), (75.8, "E4", 0.24), (76.5, "F4", 0.3)], gain=1.1)
    for c, a, b in [("Bbmaj7", 66.0, 69.8), ("F/A", 69.8, 72.4), ("Gm7", 72.4, 75.0), ("C", 75.0, 77.0)]:
        pad(c, a, b, 0.15, 1, attack=1.6, bright=1700)

    # S10: Echo. The day's forms pile up, then silence; glass; Tell, Review, Done.
    pad("Dm", 77.0, CUE["echoSilence"], 0.18, 1, attack=1.5, bright=2200)
    tk, gap = 77.1, 0.5
    while tk < CUE["echoSilence"] - 0.05:
        design.add(click(0.05, 3000 + rng.random() * 800, 0.02), tk, 1.0, pan=rng.random() * 1.6 - 0.8)
        gap = max(0.06, gap * 0.9)
        tk += gap
    pulse(77.4, CUE["echoSilence"] - 0.05, 100, ["D4", "A4", "F4", "A4", "E4", "A4", "D5", "A4"], 0.06, 4)
    design.add(noise_sweep(CUE["echoSilence"] - 0.35 - 79.6, 200, 4200, 0.08), 79.6)
    # The orb: a low bloom and glass.
    music.add(strings("F1", 2.0, 0.25, 0.8, 1.4, 600, 5, 5), CUE["orb"])
    dry.add(sub_hit(3.0, 48, 30, 0.45), CUE["orb"])
    glass.add(bell(hz("F5"), 4.0, 0.22, 3.5, 2.6, 2.4), CUE["orb"] + 0.05)
    glass.add(bell(hz("C6"), 4.0, 0.14, 3.5, 2.0, 2.0), CUE["orb"] + 0.35)
    pad("Fadd9", CUE["meetEcho"], CUE["echoReview"], 0.2, 1, attack=1.2, bright=2600)
    pent = ["F5", "G5", "A5", "C6", "D6", "F6", "G6", "A6"]
    ends = [i + len(w) for i, w in (lambda s: [(m.start(), m.group()) for m in __import__("re").finditer(r"\S+", s)])("Today I studied Polity for three hours, revised Fundamental Rights, walked two kilometres and slept for seven hours.")]
    for k, e in enumerate(ends):
        at = CUE["echoTell"] + 0.5 + int(np.ceil(e / 3)) * (4 / 60) + 0.25
        glass.add(bell(hz(pent[(k * 3) % len(pent)]), 1.2, 0.05, 2.0, 0.8, 0.45), at, 1.0, pan=np.sin(k * 1.7) * 0.6)
    for k, nme in enumerate(["C6", "D6", "F6", "A6"]):
        glass.add(bell(hz(nme), 2.0, 0.13), CUE["echoRecords"] + 0.12 + k * 0.22, 1.0, pan=0.2 + k * 0.15)
    pad("Dm7", CUE["echoReview"], CUE["echoConfirm"], 0.2, 1, attack=0.6, bright=2600)
    pulse(CUE["echoReview"], CUE["echoConfirm"], 100, ["D5", "A4", "C5", "A4"], 0.05, 2)
    design.add(click(0.16, 2400), CUE["echoConfirm"])
    glass.add(bell(hz("C6"), 1.8, 0.16), CUE["echoConfirm"] + 0.03)
    glass.add(bell(hz("F6"), 2.6, 0.16), CUE["echoConfirm"] + 0.16)
    dry.add(sub_hit(1.4, 100, 50, 0.25), CUE["echoConfirm"])
    for c, a, b in [("F", CUE["echoDone"], 94.6), ("C/E", 94.6, 95.9)]:
        pad(c, a, b, 0.26, 1, attack=0.7, bright=3400)
    pulse(CUE["echoDone"], 95.8, 100, ["F4", "C5", "A4", "C5"], 0.06, 4)

    # S11: everything assembles, then simplifies to silence; ₹0.
    for c, a, b in [("Bb", 95.8, 97.6), ("C", 97.6, 99.0), ("Dm", 99.0, CUE["costQuestion"]), ("Bb", CUE["costQuestion"], CUE["silence"] - 0.25)]:
        pad(c, a, b, 0.24 + 0.06 * (a > 97), 1, attack=0.6, bright=3600 if b < 100.5 else 2000)
    pulse(95.8, CUE["costQuestion"], 100, ["Bb4", "F5", "D5", "F5", "C5", "G5", "E5", "G5"], 0.07, 4)
    heartbeat(95.8, CUE["costQuestion"], 100, 0.2)
    for i in range(21):
        design.add(click(0.04, 2800 + 90 * (i % 6), 0.02), 95.85 + i * 0.12, 1.0, pan=-0.7 + (i % 5) * 0.35)
    # A soft timpani roll into the question.
    for k in range(40):
        tt = 98.3 + k * 0.05
        nn = int(0.3 * SR)
        x = np.arange(nn) / SR
        y = np.sin(2 * np.pi * 73 * x) * np.exp(-x * 12) * (0.04 + 0.12 * k / 40)
        dry.add(y + lp(rng.normal(0, 1, nn), 400) * np.exp(-x * 30) * 0.03, tt)
    # Before the reveal: a reversed swell from nothing.
    rev = np.flip(reverb(np.stack([bell(hz("F4"), 2.0, 0.5)] * 2), 1.0)[:, : int(0.62 * SR)], axis=1)
    swell.add(rev * 0.5, CUE["rupee"] - 0.62 + 0.02)
    dry.add(sub_hit(4.5, 54, 30, 0.95), CUE["rupee"])
    design.add(noise_sweep(1.6, 3000, 12000, 0.06, 0.3, "swell"), CUE["rupee"] - 0.05)
    for k, nme in enumerate(["F5", "C6", "A6", "F6"]):
        glass.add(bell(hz(nme), 4.5, 0.15, 3.5, 2.0, 2.4), CUE["rupee"] + 0.03 + k * 0.05, 1.0, pan=-0.45 + k * 0.3)
    pad("F", CUE["rupee"], 109.7, 0.3, 1, attack=0.25, bright=3800)
    music.add(strings("F5", 109.7 - CUE["rupee"], 0.12, 1.5, 2.0, 5000), CUE["rupee"])
    keys([(CUE["rupee"], "F2", 0.55), (CUE["rupee"] + 0.01, "C3", 0.45), (CUE["rupee"] + 0.02, "A3", 0.45), (CUE["rupee"] + 0.03, "F4", 0.45),
          (CUE["free"], "C5", 0.3), (105.6, "A4", 0.26), (106.8, "F5", 0.3), (108.2, "G4", 0.24), (109.0, "C5", 0.26)])
    glass.add(bell(hz("A6"), 2.4, 0.08), CUE["free"])

    # S12: the final statement. The motif, then the resolution.
    for c, a, b in [("F", 109.7, CUE["ambition"]), ("C/E", CUE["ambition"], CUE["system"]), ("Dm7", CUE["system"], CUE["cta"]), ("Bbmaj7", CUE["cta"], 117.0), ("C", 117.0, CUE["resolve"])]:
        pad(c, a, b, 0.27, 1, attack=0.7, bright=3800)
    pulse(109.7, CUE["resolve"] - 0.1, 100, ["F4", "C5", "A4", "C5", "E4", "C5", "G4", "C5"], 0.06, 4)
    for k, (nme, dt) in enumerate([("C6", 0.0), ("A5", 0.24), ("F6", 0.48)]):
        glass.add(bell(hz(nme), 3.0, 0.12), 111.45 + dt, 1.0, pan=-0.2 + k * 0.2)
    pad("F", CUE["resolve"], 120.0, 0.32, 1, attack=0.25, bright=4200)
    music.add(strings("A5", 120 - CUE["resolve"], 0.14, 0.5, 1.4, 5000), CUE["resolve"])
    keys([(CUE["resolve"], "F2", 0.5), (CUE["resolve"] + 0.01, "C4", 0.42), (CUE["resolve"] + 0.02, "A4", 0.42),
          (CUE["resolve"] + 0.03, "C5", 0.4), (CUE["resolve"] + 0.25, "A4", 0.34), (CUE["resolve"] + 0.5, "F5", 0.42)])
    for k, (nme, dt) in enumerate([("C6", 0.0), ("A5", 0.25), ("F6", 0.5)]):
        glass.add(bell(hz(nme), 2.0, 0.14), CUE["resolve"] + dt, 1.0, pan=-0.2 + k * 0.2)
    dry.add(sub_hit(2.2, 60, 38, 0.4), CUE["resolve"])


def voice():
    """The narration, in place, from vo.json and the timeline's placements."""
    meta = {l["id"]: l for l in json.load(open(os.path.join(ROOT, "public", "audio", "vo", "vo.json")))["lines"]}
    v = np.zeros(N)
    cues = []
    for p in TL["vo"]:
        x, sr = sf.read(os.path.join(ROOT, "public", "audio", "vo", f"{p['id']}.wav"))
        assert sr == SR
        i = int(round(p["t"] * SR))
        j = min(N, i + len(x))
        v[i:j] += x[: j - i]
        cues.append({"id": p["id"], "start": p["t"], "end": p["t"] + len(x) / SR, "text": meta[p["id"]]["caption"], "words": meta[p["id"]]["words"]})
    for a, b in zip(cues, cues[1:]):
        if a["end"] > b["start"] - 0.05:
            print(f"WARNING: {a['id']} ends {a['end']:.2f} after {b['id']} starts {b['start']:.2f}")
    json.dump(cues, open(os.path.join(ROOT, "public", "audio", "cues.json"), "w"), indent=1)
    return v, cues


def duck_curve(v, depth_db, attack=0.12, release=0.45):
    """A gain curve that dips under the voice, opening slowly after it."""
    env = np.abs(signal.hilbert(lp(v, 3000, 2))) if False else np.abs(v)
    hop = 480
    frames = np.array([env[i : i + hop].max() for i in range(0, len(env), hop)])
    active = (frames > 10 ** (-38 / 20)).astype(float)
    g = np.zeros_like(active)
    a, r = np.exp(-hop / (SR * attack)), np.exp(-hop / (SR * release))
    level = 0.0
    for i, x in enumerate(active):
        level = a * level + (1 - a) * x if x > level else r * level + (1 - r) * x
        g[i] = level
    gain_db = -depth_db * g
    curve = np.repeat(10 ** (gain_db / 20), hop)[: len(v)]
    return np.pad(curve, (0, max(0, len(v) - len(curve))), constant_values=1.0)


def limiter(x, ceiling_db=-1.2, lookahead=0.005, release=0.08):
    """A look-ahead peak limiter on the 4x-oversampled signal (true peak)."""
    ceil = 10 ** (ceiling_db / 20)
    up4 = signal.resample_poly(x, 4, 1, axis=1)
    peak = np.max(np.abs(up4), axis=0)
    peak = peak.reshape(-1, 4).max(axis=1)[: x.shape[1]]
    need = np.minimum(1.0, ceil / np.maximum(peak, 1e-9))
    la = int(lookahead * SR)
    from scipy.ndimage import minimum_filter1d

    need = minimum_filter1d(need, size=2 * la + 1)
    g = np.empty_like(need)
    rcoef = np.exp(-1 / (SR * release))
    level = 1.0
    for i, v in enumerate(need):
        level = v if v < level else rcoef * level + (1 - rcoef) * v
        g[i] = level
    return x * g


def true_peak_db(x):
    return 20 * np.log10(np.max(np.abs(signal.resample_poly(x, 4, 1, axis=1))) + 1e-12)


def main():
    compose()
    ir = hall()
    music_wet = reverb(music.x, 0.32, ir)
    glass_wet = reverb(glass.x, 0.42, ir)
    design_wet = reverb(design.x, 0.16, ir)
    v, cues = voice()
    vs = np.stack([v, v])
    # A short, quiet room on the voice so it sits in the same space.
    v_room = reverb(vs, 0.07, hall(int(1.2 * SR), 0.9, 3))
    duck_m = duck_curve(v, 7.5)
    duck_g = duck_curve(v, 4.5)
    duck_d = duck_curve(v, 2.0)
    gate = gate_curve()
    bed = (music_wet * duck_m * 0.62 + glass_wet * duck_g * 0.7 + design_wet * duck_d * 0.8 + dry.x * duck_d * 0.75) * gate + reverb(swell.x, 0.3, ir) * 0.7
    bed = hp(bed, 24, 2)
    mix = bed + v_room
    # The end: the last chord rings out to the final frame.
    fade = np.ones(N)
    k = int(1.1 * SR)
    fade[-k:] = np.linspace(1, 0, k) ** 1.6
    mix *= fade
    bed *= fade
    meter = pyln.Meter(SR)
    for _ in range(3):
        lufs = meter.integrated_loudness(mix.T)
        mix *= 10 ** ((-14.0 - lufs) / 20)
        mix = limiter(mix, -1.8)
    lufs = meter.integrated_loudness(mix.T)
    tp = true_peak_db(mix)
    print(f"mix: {lufs:.2f} LUFS integrated, true peak {tp:.2f} dBTP")
    sf.write(os.path.join(OUT, "mix.wav"), mix.T, SR, subtype="PCM_24")
    # Stems: the narration alone and the soundtrack alone, each mastered on its own.
    for name, x, target in (("narration", v_room, -16.0), ("soundtrack", bed, -16.0)):
        l = meter.integrated_loudness(x.T)
        y = limiter(x * 10 ** ((target - l) / 20), -1.5)
        print(f"{name}: {meter.integrated_loudness(y.T):.2f} LUFS, true peak {true_peak_db(y):.2f} dBTP")
        sf.write(os.path.join(OUT, f"{name}.wav"), y.T, SR, subtype="PCM_24")
    json.dump({"lufs": round(lufs, 2), "truePeak": round(tp, 2), "duration": DUR}, open(os.path.join(OUT, "loudness.json"), "w"))


if __name__ == "__main__":
    sys.exit(main())
