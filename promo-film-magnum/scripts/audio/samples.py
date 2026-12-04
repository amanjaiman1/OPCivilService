"""Fetches the piano samples the score plays: Salamander Grand Piano by
Alexander Holm (CC BY 3.0), as hosted by Tone.js, decoded to 48 kHz WAV.

    python scripts/audio/samples.py     # writes public/audio/samples/piano/<note>.wav
"""
import os
import subprocess
import urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "audio", "samples", "piano")
URL = "https://tonejs.github.io/audio/salamander/{}.mp3"
NOTES = [f"{n}{o}" for o in range(1, 8) for n in ("C", "Ds", "Fs", "A")]
FFMPEG = os.environ.get("FFMPEG", "ffmpeg")

os.makedirs(OUT, exist_ok=True)
for note in NOTES:
    wav = os.path.join(OUT, f"{note}.wav")
    if os.path.exists(wav):
        continue
    mp3 = wav[:-4] + ".mp3"
    urllib.request.urlretrieve(URL.format(note), mp3)
    subprocess.run([FFMPEG, "-v", "error", "-y", "-i", mp3, "-ac", "1", "-ar", "48000", "-c:a", "pcm_f32le", wav], check=True)
    os.remove(mp3)
    print("sample", note)
