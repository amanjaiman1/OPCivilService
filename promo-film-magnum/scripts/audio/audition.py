"""Narrator auditions for THE UNSEEN JOURNEY (Kokoro-82M, Apache-2.0).

    python scripts/audio/audition.py

A small set of meaningful candidates, each reading the same three lines
(the opening, the Echo line and the free-access line). Every take is
measured instead of guessed at:

  - UTMOS-22 (SpeechMOS), a predictor of how natural listeners find speech
  - word error rate, transcribed back with faster-whisper small.en
  - median pitch and pitch range (a medium-low, unhurried female register)
  - speaking rate in words per second

Writes .work/audition/<voice>/<line>.wav and .work/audition/report.json.
"""
import json
import os
import re
import sys

import numpy as np
import soundfile as sf
import torch
from scipy import signal

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, ".work", "audition")

LINES = {
    "open": "Every extraordinary dream begins with an ordinary day.",
    "echo": "After an entire day of preparation, the last thing you need is another task.",
    "free": "Because the tools that help you pursue your dream shouldn't stand between you and it.",
}

# name: (lang_code, [(voice, weight), ...], speed)
CANDIDATES = {
    "heart-us": ("a", [("af_heart", 1.0)], 0.9),
    "heart-gb": ("b", [("af_heart", 1.0)], 0.9),
    "bella-us": ("a", [("af_bella", 1.0)], 0.9),
    "emma-gb": ("b", [("bf_emma", 1.0)], 0.9),
    "heart-emma-gb": ("b", [("af_heart", 0.6), ("bf_emma", 0.4)], 0.9),
    "heart-alpha-gb": ("b", [("af_heart", 0.75), ("hf_alpha", 0.25)], 0.9),
}


def words(s):
    return re.findall(r"[a-z']+", s.lower().replace("’", "'"))


def wer(ref, hyp):
    r, h = words(ref), words(hyp)
    d = np.zeros((len(r) + 1, len(h) + 1), dtype=int)
    d[:, 0] = range(len(r) + 1)
    d[0, :] = range(len(h) + 1)
    for i in range(1, len(r) + 1):
        for j in range(1, len(h) + 1):
            d[i, j] = min(d[i - 1, j] + 1, d[i, j - 1] + 1, d[i - 1, j - 1] + (r[i - 1] != h[j - 1]))
    return d[len(r), len(h)] / max(1, len(r))


def f0_track(x, sr, fmin=80.0, fmax=400.0):
    """A plain YIN-style pitch tracker: median and 10-90% range of voiced frames, in Hz."""
    hop, win = int(0.01 * sr), int(0.04 * sr)
    lo, hi = int(sr / fmax), int(sr / fmin)
    out = []
    for start in range(0, len(x) - win - hi, hop):
        frame = x[start:start + win + hi]
        if np.sqrt(np.mean(frame[:win] ** 2)) < 0.01:
            continue
        diff = np.array([np.sum((frame[:win] - frame[tau:tau + win]) ** 2) for tau in range(lo, hi)])
        cmnd = diff / (np.cumsum(diff) / np.arange(1, len(diff) + 1) + 1e-9)
        tau = np.argmin(cmnd)
        if cmnd[tau] < 0.15:
            out.append(sr / (tau + lo))
    if not out:
        return 0.0, 0.0, 0.0
    a = np.array(out)
    return float(np.median(a)), float(np.percentile(a, 10)), float(np.percentile(a, 90))


def main():
    from kokoro import KPipeline
    from faster_whisper import WhisperModel

    os.makedirs(OUT, exist_ok=True)
    pipes = {}
    asr = WhisperModel("small.en", device="cpu", compute_type="int8")
    try:
        mos = torch.hub.load("tarepan/SpeechMOS:v1.2.0", "utmos22_strong", trust_repo=True)
    except Exception as e:  # the predictor is a help, not a requirement
        print("UTMOS unavailable:", e)
        mos = None

    report = {}
    for name, (lang, mix, speed) in CANDIDATES.items():
        if lang not in pipes:
            pipes[lang] = KPipeline(lang_code=lang, repo_id="hexgrad/Kokoro-82M")
        pipe = pipes[lang]
        voice = sum(pipe.load_single_voice(v) * w for v, w in mix)
        os.makedirs(os.path.join(OUT, name), exist_ok=True)
        rows = {}
        for key, text in LINES.items():
            audio = np.concatenate([r.audio.numpy() for r in pipe(text, voice=voice, speed=speed)])
            sf.write(os.path.join(OUT, name, f"{key}.wav"), audio, 24000)
            x16 = signal.resample_poly(audio, 2, 3).astype(np.float32)
            segs, _ = asr.transcribe(x16, beam_size=5, language="en")
            heard = " ".join(s.text.strip() for s in segs)
            med, p10, p90 = f0_track(audio.astype(np.float64), 24000)
            score = None
            if mos is not None:
                with torch.no_grad():
                    score = float(mos(torch.from_numpy(x16).unsqueeze(0), 16000).item())
            dur = len(audio) / 24000
            rows[key] = {
                "duration": round(dur, 2),
                "wps": round(len(words(text)) / dur, 2),
                "f0_median": round(med, 1),
                "f0_p10_p90": [round(p10, 1), round(p90, 1)],
                "utmos": None if score is None else round(score, 3),
                "wer": round(wer(text, heard), 3),
                "heard": heard,
            }
            print(name, key, rows[key])
        agg = {
            "utmos": None if mos is None else round(float(np.mean([r["utmos"] for r in rows.values()])), 3),
            "wer": round(float(np.mean([r["wer"] for r in rows.values()])), 3),
            "f0_median": round(float(np.mean([r["f0_median"] for r in rows.values()])), 1),
            "wps": round(float(np.mean([r["wps"] for r in rows.values()])), 2),
        }
        report[name] = {"lang": lang, "mix": mix, "speed": speed, "lines": rows, "summary": agg}
        print("==", name, agg)
    with open(os.path.join(OUT, "report.json"), "w") as fh:
        json.dump(report, fh, indent=2)


if __name__ == "__main__":
    sys.exit(main())
