"""PROJECT REVELATION — compare Kokoro voices for the narration, by measurement.

    python revelation_voices.py [voice ...]

For each voice it speaks the same two scenes of the script, then measures what
can be measured without a listener: how well Whisper (small.en) hears it back
(word error rate), how fast it speaks (words per second), and its pitch
(median and spread of the fundamental, from a YIN estimate). Kokoro's own
published grade for each voice (VOICES.md, hexgrad/Kokoro-82M) is printed
beside it. Writes .work/revelation/voices/<voice>.wav and voices.json.
"""
import json
import os
import re
import sys

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(ROOT, ".work", "revelation", "voices")

# Kokoro-82M VOICES.md "Overall Grade".
GRADES = {"af_heart": "A", "af_bella": "A-", "af_nicole": "B-", "bf_emma": "B-", "am_michael": "C+", "am_fenrir": "C+", "am_puck": "C+", "bm_george": "C", "bm_fable": "C"}
TEXT = (
    "Every great ambition begins with a decision. But turning that ambition into reality takes more than motivation. "
    "It takes direction. Introducing the next chapter of Do or Die. Your entire U.P.S.C. preparation, brought together "
    "in one connected experience."
)
REFERENCE = (
    "every great ambition begins with a decision but turning that ambition into reality takes more than motivation "
    "it takes direction introducing the next chapter of do or die your entire upsc preparation brought together in "
    "one connected experience"
)


def norm(s):
    s = s.lower().replace("doordie", "do or die").replace("u.p.s.c.", "upsc").replace("u p s c", "upsc")
    s = re.sub(r"\bu\.?p\.?s\.?c\.?", "upsc", s)
    return re.sub(r"[^a-z0-9 ]+", " ", s).split()


def wer(ref, hyp):
    r, h = norm(ref), norm(hyp)
    d = np.zeros((len(r) + 1, len(h) + 1), dtype=int)
    d[:, 0] = np.arange(len(r) + 1)
    d[0, :] = np.arange(len(h) + 1)
    for i in range(1, len(r) + 1):
        for j in range(1, len(h) + 1):
            d[i, j] = min(d[i - 1, j] + 1, d[i, j - 1] + 1, d[i - 1, j - 1] + (r[i - 1] != h[j - 1]))
    return d[len(r), len(h)] / max(1, len(r))


def yin_f0(x, sr, fmin=70, fmax=400, frame=1024, hop=256, threshold=0.12):
    """A small YIN: the fundamental per frame where the voice is periodic."""
    tau_min, tau_max = int(sr / fmax), int(sr / fmin)
    out = []
    for start in range(0, len(x) - frame - tau_max, hop):
        seg = x[start : start + frame + tau_max]
        if np.sqrt(np.mean(seg[:frame] ** 2)) < 0.01:
            continue
        d = np.array([np.sum((seg[:frame] - seg[t : t + frame]) ** 2) for t in range(tau_max + 1)])
        cmnd = np.ones_like(d)
        cmnd[1:] = d[1:] * np.arange(1, len(d)) / np.maximum(np.cumsum(d[1:]), 1e-9)
        below = np.where(cmnd[tau_min:] < threshold)[0]
        if len(below):
            t = below[0] + tau_min
            while t + 1 < len(cmnd) and cmnd[t + 1] < cmnd[t]:
                t += 1
            out.append(sr / t)
    return np.array(out)


def main():
    voices = sys.argv[1:] or ["af_heart", "af_bella", "bf_emma", "am_michael", "am_fenrir", "bm_george"]
    os.makedirs(OUT, exist_ok=True)
    kokoro = Kokoro(os.environ["KOKORO_MODEL"], os.environ["KOKORO_VOICES"])
    from faster_whisper import WhisperModel

    whisper = WhisperModel("small.en", device="cpu", compute_type="int8")
    results = []
    for v in voices:
        for speed in (0.92,):
            lang = "en-gb" if v.startswith("b") else "en-us"
            audio, sr = kokoro.create(TEXT, voice=v, speed=speed, lang=lang)
            audio = np.asarray(audio, dtype=np.float32)
            path = os.path.join(OUT, f"{v}-{speed}.wav")
            sf.write(path, audio, sr)
            from scipy.signal import resample_poly

            a16 = resample_poly(audio, 2, 3).astype(np.float32)
            segs, _ = whisper.transcribe(a16, language="en", beam_size=5)
            heard = " ".join(s.text.strip() for s in segs)
            f0 = yin_f0(audio, sr)
            words = len(REFERENCE.split())
            row = {
                "voice": v,
                "speed": speed,
                "grade": GRADES.get(v, "?"),
                "seconds": round(len(audio) / sr, 2),
                "words_per_s": round(words / (len(audio) / sr), 2),
                "wer": round(wer(REFERENCE, heard), 3),
                "f0_median": round(float(np.median(f0)), 1) if len(f0) else None,
                "f0_spread_semitones": round(float(12 * np.std(np.log2(f0))), 2) if len(f0) else None,
                "heard": heard,
            }
            results.append(row)
            print(json.dumps(row))
    with open(os.path.join(OUT, "voices.json"), "w") as f:
        json.dump(results, f, indent=2)


if __name__ == "__main__":
    main()
