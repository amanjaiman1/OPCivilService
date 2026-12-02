"""PROJECT ECHO — synthesise the audio corpus locally.

Kokoro-82M (Apache-2.0) through kokoro-onnx (MIT), espeak-ng for the
phonemes (bundled by espeakng-loader). Everything runs on this machine;
no text or audio is sent anywhere. Noise is generated from a seed per
clip, so the same corpus and models give byte-identical files.

  python -m venv .venv && . .venv/bin/activate
  pip install kokoro-onnx==0.6.1 soundfile numpy scipy
  curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
  curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
  python scripts/echo-audio/generate.py .echo-cache/audio/corpus.json .echo-cache/audio <model dir>
"""
import hashlib, json, os, sys, zlib
import numpy as np
import soundfile as sf
from scipy.signal import resample_poly
from kokoro_onnx import Kokoro

corpus_path, out_dir, model_dir = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(out_dir, exist_ok=True)
k = Kokoro(os.path.join(model_dir, "kokoro-v1.0.onnx"), os.path.join(model_dir, "voices-v1.0.bin"))
SR = 16000
BABBLE = [
    ("The committee will meet again on Thursday afternoon.", "am_michael", "en-us"),
    ("Please remember to bring the documents with you.", "af_sarah", "en-us"),
    ("बाज़ार में आज बहुत भीड़ थी और बारिश भी हो रही थी।", "hf_beta", "hi"),
]

def tts(text, voice, lang, speed):
    samples, sr = k.create(text, voice=voice, speed=speed, lang=lang)
    y = resample_poly(np.asarray(samples, dtype=np.float64), SR, sr)
    return y.astype(np.float32)

def rng_for(clip_id):
    return np.random.default_rng(zlib.crc32(clip_id.encode()))

def rms(x):
    return float(np.sqrt(np.mean(np.square(x)))) if len(x) else 0.0

babble_cache = None
def babble(length, rng):
    global babble_cache
    if babble_cache is None:
        parts = [tts(t, v, l, 1.0) for t, v, l in BABBLE]
        n = max(len(p) for p in parts)
        mix = np.zeros(n, dtype=np.float32)
        for p in parts:
            mix[: len(p)] += p
        babble_cache = mix / max(1e-9, np.max(np.abs(mix)))
    reps = int(np.ceil(length / len(babble_cache))) + 1
    tiled = np.tile(babble_cache, reps)
    start = int(rng.integers(0, len(babble_cache)))
    return tiled[start : start + length]

manifest = []
for c in json.load(open(corpus_path)):
    rng = rng_for(c["id"])
    if c["silent"]:
        speech = np.zeros(int(SR * 4.0), dtype=np.float32)
    else:
        parts = [p.strip() for p in c["script"].split("|")]
        pieces = []
        for i, p in enumerate(parts):
            if i:
                pieces.append(np.zeros(int(SR * c["pauseSeconds"]), dtype=np.float32))
            pieces.append(tts(p, c["voice"], c["ttsLang"], c["speed"]))
        lead = np.zeros(int(SR * 0.4), dtype=np.float32)
        speech = np.concatenate([lead, *pieces, lead])
    noise = c["noise"]
    if noise != "none":
        if c["silent"]:
            level = {"white20": 10 ** (-45 / 20), "white10": 10 ** (-38 / 20), "babble15": 10 ** (-40 / 20)}[noise]
        else:
            snr = {"white20": 20, "white10": 10, "babble15": 15}[noise]
            level = rms(speech[speech != 0]) / (10 ** (snr / 20))
        n = rng.standard_normal(len(speech)).astype(np.float32) if noise.startswith("white") else babble(len(speech), rng)
        speech = speech + n * (level / max(1e-9, rms(n)))
    peak = float(np.max(np.abs(speech))) if len(speech) else 0
    if peak > 0.98:
        speech = speech * (0.98 / peak)
    path = os.path.join(out_dir, f"{c['id']}.wav")
    sf.write(path, speech, SR, subtype="PCM_16")
    digest = hashlib.sha256(open(path, "rb").read()).hexdigest()
    manifest.append({"id": c["id"], "file": f"{c['id']}.wav", "seconds": round(len(speech) / SR, 3), "sha256": digest})
    print(c["id"], round(len(speech) / SR, 2), "s", flush=True)
json.dump({"generator": "kokoro-onnx 0.6.1, kokoro-v1.0.onnx, voices-v1.0.bin", "sampleRate": SR, "clips": manifest}, open(os.path.join(out_dir, "manifest.json"), "w"), indent=1)
