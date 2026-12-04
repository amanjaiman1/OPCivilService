"""The narration of THE UNSEEN JOURNEY, generated with Kokoro-82M (Apache-2.0).

    python scripts/audio/vo.py            # every line
    python scripts/audio/vo.py L28 L36    # only these lines

The narrator is a blend chosen by audition (scripts/audio/audition.py):
af_heart 75 % with hf_alpha 25 %, read with British English phonemes. It
scored the highest predicted naturalness of the candidates (UTMOS-22 4.55)
with no transcription errors, and the Hindi voice in the blend gives the
refined international English a light Indian colour.

Each line is synthesised on its own so the edit can place it exactly, then
trimmed, resampled to 48 kHz and mastered gently: a high-pass, a little
warmth and presence, a broad cut of boxiness, de-essing and a slow, light
compressor. No breath effects and no reverb here (the mix adds a short,
quiet room). The brand is written "Do or Die" so it is said the way people
say it; captions use the written form.

faster-whisper (medium.en) then transcribes every line back. The word
timings drive the captions and the kinetic type; the word error rate is the
intelligibility check.

Writes public/audio/vo/<id>.wav (48 kHz float) and public/audio/vo/vo.json.
"""
import json
import os
import re
import sys

import numpy as np
import soundfile as sf
from scipy import signal

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "audio", "vo")
SR = 48000
LANG = "b"
MIX = [("af_heart", 0.75), ("hf_alpha", 0.25)]

# id, spoken, caption, speed
LINES = [
    ("L01", "Every extraordinary dream begins with an ordinary day.", None, 0.88),
    ("L02", "The early mornings.", None, 0.88),
    ("L03", "The late nights.", None, 0.88),
    ("L04", "The pages that never seem to end.", None, 0.88),
    ("L05", "And somewhere between ambition and exhaustion, a question remains.", None, 0.88),
    ("L06", "Am I moving forward?", None, 0.86),
    ("L07", "Preparation is already difficult.", None, 0.88),
    ("L08", "Managing it shouldn't be.", None, 0.86),
    # The brand's phonemes are given so the three words stay distinct (checked with small.en and medium.en).
    ("L09", "Introducing [Do or Die](/dˈuː ɔː dˈaɪ/).", "Introducing DoOrDie.", 0.86),
    ("L10", "A personal operating system for your civil services preparation.", None, 0.9),
    ("L11", "Turn your ambition into direction.", None, 0.9),
    ("L12", "Your direction into plans.", None, 0.9),
    ("L13", "And your plans into meaningful daily progress.", None, 0.9),
    ("L14", "Capture your study hours, completed topics, goals and habits.", None, 0.9),
    ("L15", "Record your work once.", None, 0.88),
    ("L16", "Let your preparation come together.", None, 0.88),
    ("L17", "Understand what you've learned.", None, 0.9),
    ("L18", "Know what to revise.", None, 0.9),
    ("L19", "Discover where you need to improve.", None, 0.9),
    ("L20", "Because every mistake has something to teach you.", None, 0.88),
    ("L20B", "Find clarity in your next step.", None, 0.9),
    ("L21", "Focus without distractions.", None, 0.9),
    ("L22", "Build discipline that lasts.", None, 0.9),
    ("L23", "And remember, preparation isn't only about studying.", None, 0.9),
    ("L24", "It's about taking care of yourself.", None, 0.88),
    ("L25", "Finding balance.", None, 0.88),
    ("L26", "For the thoughts that belong only to you, there's a little space of your own.", None, 0.88),
    ("L27", "After an entire day of preparation, the last thing you need is another task.", None, 0.9),
    ("L28", "Meet Echo.", None, 0.85),
    ("L29", "Simply tell Echo about your day, in your own words.", None, 0.9),
    ("L30", "Review what you've shared.", None, 0.9),
    ("L31", "Confirm.", None, 0.86),
    ("L32", "And get back to what matters.", None, 0.88),
    ("L33", "An entire ecosystem.", None, 0.88),
    ("L34", "Designed around your journey.", None, 0.88),
    ("L35", "And what does all of this cost?", None, 0.88),
    ("L36", "Nothing.", None, 0.84),
    ("L37", "Because the tools that help you pursue your dream shouldn't stand between you and it.", None, 0.9),
    ("L38", "Do or Die.", "DoOrDie.", 0.86),
    ("L39", "You bring the ambition.", None, 0.88),
    ("L40", "We bring the system.", None, 0.88),
    ("L41", "Start your journey.", None, 0.9),
    ("L42", "For free.", None, 0.88),
    # THE ART OF FOCUS, the Focus Edition's Focus Mode sequence (same narrator, same treatment).
    ("F01", "In a world constantly competing for your attention, every focused moment matters.", None, 0.88),
    ("F02", "Introducing Focus Mode.", None, 0.86),
    ("F03", "Choose your session. Silence the noise. Immerse yourself in what matters.", None, 0.88),
    ("F03A", "Choose your session.", None, 0.88),
    ("F03B", "Silence the noise.", None, 0.86),
    ("F03C", "Immerse yourself in what matters.", None, 0.88),
    ("F04", "And turn your time into meaningful progress.", None, 0.88),
]


def biquad(kind, f0, q=0.707, gain_db=0.0, sr=SR):
    """RBJ cookbook biquad coefficients."""
    a = 10 ** (gain_db / 40)
    w = 2 * np.pi * f0 / sr
    cw, sw = np.cos(w), np.sin(w)
    alpha = sw / (2 * q)
    if kind == "hp":
        b = [(1 + cw) / 2, -(1 + cw), (1 + cw) / 2]
        aa = [1 + alpha, -2 * cw, 1 - alpha]
    elif kind == "peak":
        b = [1 + alpha * a, -2 * cw, 1 - alpha * a]
        aa = [1 + alpha / a, -2 * cw, 1 - alpha / a]
    elif kind == "lowshelf":
        sq = 2 * np.sqrt(a) * alpha
        b = [a * ((a + 1) - (a - 1) * cw + sq), 2 * a * ((a - 1) - (a + 1) * cw), a * ((a + 1) - (a - 1) * cw - sq)]
        aa = [(a + 1) + (a - 1) * cw + sq, -2 * ((a - 1) + (a + 1) * cw), (a + 1) + (a - 1) * cw - sq]
    elif kind == "highshelf":
        sq = 2 * np.sqrt(a) * alpha
        b = [a * ((a + 1) + (a - 1) * cw + sq), -2 * a * ((a - 1) + (a + 1) * cw), a * ((a + 1) + (a - 1) * cw - sq)]
        aa = [(a + 1) - (a - 1) * cw + sq, 2 * ((a - 1) + (a + 1) * cw), (a + 1) - (a - 1) * cw - sq]
    else:
        raise ValueError(kind)
    return np.array(b) / aa[0], np.array(aa) / aa[0]


def eq(x, *bands):
    for band in bands:
        b, a = biquad(*band)
        x = signal.lfilter(b, a, x)
    return x


def envelope(x, attack_ms, release_ms, sr=SR):
    """Peak envelope follower (attack and release)."""
    a = np.exp(-1 / (sr * attack_ms / 1000))
    r = np.exp(-1 / (sr * release_ms / 1000))
    env = np.zeros_like(x)
    level = 0.0
    for i, v in enumerate(np.abs(x)):
        level = a * level + (1 - a) * v if v > level else r * level + (1 - r) * v
        env[i] = level
    return env


def compress(x, threshold_db=-22, ratio=2.4, attack_ms=8, release_ms=120, makeup_db=0):
    env = envelope(x, attack_ms, release_ms)
    lvl = 20 * np.log10(np.maximum(env, 1e-6))
    over = np.maximum(0, lvl - threshold_db)
    return x * 10 ** ((-over * (1 - 1 / ratio) + makeup_db) / 20)


def deess(x, f=6800, threshold_db=-31, ratio=3.5):
    """Split-band de-esser: only the sibilant band is turned down, only when it is loud."""
    b, a = signal.butter(2, f / (SR / 2), "high")
    side = signal.lfilter(b, a, x)
    env = envelope(side, 1, 45)
    lvl = 20 * np.log10(np.maximum(env, 1e-6))
    over = np.maximum(0, lvl - threshold_db)
    g = 10 ** (-over * (1 - 1 / ratio) / 20)
    return x - side + side * g


def trim(x, thresh_db=-50, pad_ms=30):
    frame = int(SR * 0.005)
    e = np.array([np.sqrt(np.mean(x[i : i + frame] ** 2) + 1e-12) for i in range(0, len(x), frame)])
    on = np.where(20 * np.log10(e) > thresh_db)[0]
    if len(on) == 0:
        return x
    s = max(0, on[0] * frame - int(SR * pad_ms / 1000))
    t = min(len(x), (on[-1] + 1) * frame + int(SR * pad_ms * 3 / 1000))
    y = x[s:t].copy()
    fi, fo = int(SR * 0.008), int(SR * 0.04)
    y[:fi] *= np.linspace(0, 1, fi)
    y[-fo:] *= np.linspace(1, 0, fo) ** 1.5
    return y


def master(a):
    a = eq(
        a,
        ("hp", 85, 0.707),
        ("lowshelf", 190, 0.7, 1.2),  # a little warmth, for the velvet
        ("peak", 340, 1.1, -1.6),  # less boxiness
        ("peak", 3100, 0.9, 1.4),  # presence: articulation without edge
        ("highshelf", 10500, 0.7, 1.2),  # air
    )
    a = deess(a)
    a = compress(a)
    return a / (np.max(np.abs(a)) + 1e-9) * 10 ** (-3 / 20)


def words(s):
    s = re.sub(r"\[([^\]]+)\]\(/[^)]*/\)", r"\1", s)  # Kokoro's inline phonemes: keep the written words
    s = s.lower().replace("doordie", "do or die").replace("’", "'")
    return re.sub(r"[^a-z' ]", " ", s).split()


def main(only):
    from kokoro import KPipeline
    from faster_whisper import WhisperModel

    os.makedirs(OUT, exist_ok=True)
    pipe = KPipeline(lang_code=LANG, repo_id="hexgrad/Kokoro-82M")
    voice = sum(pipe.load_single_voice(v) * w for v, w in MIX)
    meta_path = os.path.join(OUT, "vo.json")
    meta = json.load(open(meta_path)) if (only and os.path.exists(meta_path)) else {"lines": []}
    meta.update({"voice": "+".join(f"{v}:{w}" for v, w in MIX), "lang": LANG, "sr": SR})
    known = {l["id"]: l for l in meta["lines"]}
    model = WhisperModel("medium.en", device="cpu", compute_type="int8")
    for lid, spoken, caption, speed in LINES:
        if only and lid not in only:
            continue
        a = np.concatenate([np.asarray(r.audio) for r in pipe(spoken, voice=voice, speed=speed)]).astype(np.float64)
        a = master(trim(signal.resample_poly(a, 2, 1)))
        sf.write(os.path.join(OUT, f"{lid}.wav"), a.astype(np.float32), SR, subtype="FLOAT")
        y16 = signal.resample_poly(a, 1, 3).astype(np.float32)
        segs = list(model.transcribe(y16, language="en", word_timestamps=True, beam_size=5)[0])
        heard = " ".join(s.text.strip() for s in segs)
        ref, hyp = words(spoken), words(heard)
        d = np.zeros((len(ref) + 1, len(hyp) + 1), int)
        d[:, 0], d[0, :] = range(len(ref) + 1), range(len(hyp) + 1)
        for i in range(1, len(ref) + 1):
            for j in range(1, len(hyp) + 1):
                d[i, j] = min(d[i - 1, j] + 1, d[i, j - 1] + 1, d[i - 1, j - 1] + (ref[i - 1] != hyp[j - 1]))
        known[lid] = {
            "id": lid,
            "spoken": spoken,
            "caption": caption or spoken,
            "speed": speed,
            "duration": round(len(a) / SR, 3),
            "heard": heard,
            "errors": int(d[-1, -1]),
            "refWords": len(ref),
            "words": [{"w": w.word.strip(), "s": round(w.start, 3), "e": round(w.end, 3)} for s in segs for w in s.words],
        }
        print(f"{lid} {known[lid]['duration']:5.2f}s err={d[-1, -1]} heard: {heard}")
    order = [l[0] for l in LINES]
    meta["lines"] = [known[i] for i in order if i in known]
    errs, refs = sum(l["errors"] for l in meta["lines"]), sum(l["refWords"] for l in meta["lines"])
    meta["wer"] = round(errs / max(1, refs), 4)
    meta["total"] = round(sum(l["duration"] for l in meta["lines"]), 2)
    json.dump(meta, open(meta_path, "w"), indent=1)
    print("WER", meta["wer"], "speech total", meta["total"], "s")


if __name__ == "__main__":
    main(set(sys.argv[1:]))
