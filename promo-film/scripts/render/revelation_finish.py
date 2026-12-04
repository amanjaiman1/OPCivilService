"""PROJECT REVELATION — encode every deliverable of DoOrDie 2.0, and write the captions.

    python revelation_finish.py            everything
    python revelation_finish.py master c30 v15 web stills captions    any of these

Reads the rendered frames (.work/revelation/hero, c30, v15: NNNN.jpg), the mixes
(public/revelation/audio/mix-*.wav) and the line timings (cues-*.json). Writes
exports/revelation/:

  doordie-2.0-revelation-1080p.mp4      the master: 1920×1080, H.264 High, CRF 16 (peaks capped at 24 Mb/s), AAC 320 kb/s
  doordie-2.0-commercial-30s.mp4        the 30 s commercial, 1920×1080
  doordie-2.0-teaser-15s-vertical.mp4   the 15 s teaser, 1080×1920
  web/doordie-2.0-film-1080p.mp4        for the site: capped bit rate, fast start
  web/doordie-2.0-film-720p.mp4         for phones
  web/doordie-2.0-film-poster.jpg       the RevelationCover still
  web/doordie-2.0-film.vtt              WebVTT captions
  doordie-2.0-revelation.srt, -commercial-30s.srt, -teaser-15s.srt
  doordie-2.0-thumbnail.png (3840×2160), -thumbnail-1280.jpg, -thumbnail-B-1280.jpg, -thumbnail-C-1280.jpg

Colour: the frames are full-range sRGB JPEGs; they are converted to BT.709
limited range with a BT.709 matrix and tagged BT.709. The master has a fine
temporal grain (it holds gradients without banding); the web files do not.
"""
import json
import os
import subprocess
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
WORK = os.path.join(ROOT, ".work", "revelation")
AUD = os.path.join(ROOT, "public", "revelation", "audio")
OUT = os.path.join(ROOT, "exports", "revelation")
WEB = os.path.join(OUT, "web")
FPS = 30

CUTS = {
    "master": {"frames": "hero", "n": 5154, "mix": "hero", "out": "doordie-2.0-revelation-1080p.mp4", "w": 1920, "h": 1080, "grain": 2,
               "video": ["-crf", "16", "-maxrate", "24M", "-bufsize", "48M", "-tune", "film"], "audio": "320k", "srt": "doordie-2.0-revelation.srt"},
    "c30": {"frames": "c30", "n": 900, "mix": "c30", "out": "doordie-2.0-commercial-30s.mp4", "w": 1920, "h": 1080, "grain": 2,
            "video": ["-crf", "16", "-maxrate", "30M", "-bufsize", "60M", "-tune", "film"], "audio": "320k", "srt": "doordie-2.0-commercial-30s.srt"},
    "v15": {"frames": "v15", "n": 450, "mix": "v15", "out": "doordie-2.0-teaser-15s-vertical.mp4", "w": 1080, "h": 1920, "grain": 2,
            "video": ["-crf", "17", "-maxrate", "25M", "-bufsize", "50M", "-tune", "film"], "audio": "256k", "srt": "doordie-2.0-teaser-15s.srt"},
}
COLOUR = ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv"]


def run(cmd):
    print(" ".join(cmd[:6]), "…")
    subprocess.run(cmd, check=True)


def frames_in(name, n):
    d = os.path.join(WORK, name)
    have = sorted(f for f in os.listdir(d) if f.endswith(".jpg"))
    assert len(have) == n and have[0] == "0000.jpg" and have[-1] == f"{n - 1:04d}.jpg", f"{name}: {len(have)} frames, expected {n}"
    return os.path.join(d, "%04d.jpg")


def vf(w, h, grain):
    chain = f"scale={w}:{h}:flags=lanczos:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p"
    if grain:
        chain = f"scale={w}:{h}:flags=lanczos:in_range=full:out_range=tv:out_color_matrix=bt709,noise=alls={grain}:allf=t,format=yuv420p"
    return chain


def encode(key):
    c = CUTS[key]
    src = frames_in(c["frames"], c["n"])
    level = "4.2" if c["w"] * c["h"] <= 2_100_000 else "5.1"
    run(["ffmpeg", "-y", "-v", "error", "-framerate", str(FPS), "-i", src, "-i", os.path.join(AUD, f"mix-{c['mix']}.wav"),
         "-vf", vf(c["w"], c["h"], c["grain"]), "-c:v", "libx264", "-preset", "slow", "-profile:v", "high", "-level", level, *c["video"],
         "-g", "60", "-bf", "3", "-pix_fmt", "yuv420p", *COLOUR, "-c:a", "aac", "-b:a", c["audio"], "-ar", "48000", "-ac", "2",
         "-movflags", "+faststart", "-t", f"{c['n'] / FPS:.3f}", os.path.join(OUT, c["out"])])


# AAC at 160 or 128 kb/s lets the mix's inter-sample peaks rise above 0 dBTP (measured +0.7 dBTP at
# 128 kb/s without this); a 4x-oversampled limiter at -2 dBFS before encoding keeps the web files
# under -1 dBTP. It touches only the peaks: loudness stays at -14 LUFS.
WEB_AUDIO = "aresample=192000,alimiter=limit=0.79:attack=0.5:release=40:level=false,aresample=48000"


def web():
    os.makedirs(WEB, exist_ok=True)
    src = frames_in("hero", 5154)
    mix = os.path.join(AUD, "mix-hero.wav")
    for name, w, h, crf, maxrate, buf, level, ab in [("doordie-2.0-film-1080p.mp4", 1920, 1080, "21", "4500k", "9000k", "4.1", "160k"), ("doordie-2.0-film-720p.mp4", 1280, 720, "23", "2200k", "4400k", "3.1", "128k")]:
        run(["ffmpeg", "-y", "-v", "error", "-framerate", str(FPS), "-i", src, "-i", mix, "-vf", vf(w, h, 0), "-c:v", "libx264", "-preset", "slow",
             "-profile:v", "high", "-level", level, "-crf", crf, "-maxrate", maxrate, "-bufsize", buf, "-g", "60", "-pix_fmt", "yuv420p", *COLOUR,
             "-af", WEB_AUDIO, "-c:a", "aac", "-b:a", ab, "-ar", "48000", "-ac", "2", "-movflags", "+faststart", "-t", "171.800", os.path.join(WEB, name)])


def still(comp, scale, out, props=None):
    cmd = ["node", os.path.join(HERE, "revelation_frames.mjs"), "--still", comp, str(scale), out]
    if props:
        cmd += ["--props", json.dumps(props)]
    run(cmd)


def stills():
    os.makedirs(WEB, exist_ok=True)
    tmp = os.path.join(WORK, "stills")
    os.makedirs(tmp, exist_ok=True)
    still("RevelationCover", 1, os.path.join(tmp, "cover.png"))
    Image.open(os.path.join(tmp, "cover.png")).convert("RGB").save(os.path.join(WEB, "doordie-2.0-film-poster.jpg"), quality=88, optimize=True, progressive=True)
    for comp, tag in [("RevelationThumbnail", ""), ("RevelationThumbnailB", "-B"), ("RevelationThumbnailC", "-C")]:
        png = os.path.join(tmp, f"thumb{tag}.png")
        still(comp, 2, png)
        im = Image.open(png).convert("RGB")
        if not tag:
            im.save(os.path.join(OUT, "doordie-2.0-thumbnail.png"), optimize=True)
        im.resize((1280, 720), Image.LANCZOS).save(os.path.join(OUT, f"doordie-2.0-thumbnail{tag}-1280.jpg"), quality=90, optimize=True, progressive=True)


def stamp(t, sep=","):
    ms = int(round(t * 1000))
    h, ms = divmod(ms, 3_600_000)
    m, ms = divmod(ms, 60_000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d}{sep}{ms:03d}"


def wrap(text, width=42):
    """At most two lines, broken at the space nearest the middle."""
    if len(text) <= width:
        return text
    mid = len(text) // 2
    spaces = [i for i, ch in enumerate(text) if ch == " "]
    i = min(spaces, key=lambda k: abs(k - mid))
    return text[:i] + "\n" + text[i + 1 :]


def captions_for(cut, duration):
    """One caption per spoken line, split in two when long. A caption ends when its last word ends (plus a
    short hold), never after the next one starts; 'Your ambition.' and 'Engineered.' read as one caption."""
    d = json.load(open(os.path.join(AUD, f"cues-{cut}.json")))
    cues = d["cues"]
    merged = []
    for c in cues:
        if merged and merged[-1]["id"] == "R28" and c["id"] == "R28E":
            merged[-1] = {**merged[-1], "id": "R28+", "text": "Your ambition. Engineered.", "end": c["end"], "words": merged[-1]["words"] + [{**w, "s": w["s"] + c["start"] - merged[-1]["start"], "e": w["e"] + c["start"] - merged[-1]["start"]} for w in c["words"]]}
        else:
            merged.append(dict(c))
    out = []
    for c in merged:
        words = c.get("words") or []
        speech_end = c["start"] + (words[-1]["e"] if words else c["end"] - c["start"])
        text = c["text"]
        parts = [(c["start"], speech_end, text)]
        if len(text.split()) > 9 and len(words) >= 6:
            k = len(words) // 2
            cut_t = c["start"] + words[k]["s"]
            tw = text.split()
            first, second = " ".join(tw[:k]), " ".join(tw[k:])
            parts = [(c["start"], cut_t, first), (cut_t, speech_end, second)]
        for a, b, t in parts:
            out.append([a, b + 0.35, t])
    for i in range(len(out) - 1):
        out[i][1] = min(out[i][1], out[i + 1][0] - 0.04)
    out[-1][1] = min(out[-1][1], duration)
    return out


def captions():
    for cut, name in [("hero", CUTS["master"]["srt"]), ("c30", CUTS["c30"]["srt"]), ("v15", CUTS["v15"]["srt"])]:
        dur = json.load(open(os.path.join(AUD, f"cues-{cut}.json")))["duration"]
        caps = captions_for(cut, dur)
        with open(os.path.join(OUT, name), "w") as f:
            for i, (a, b, t) in enumerate(caps, 1):
                f.write(f"{i}\n{stamp(a)} --> {stamp(b)}\n{wrap(t)}\n\n")
        if cut == "hero":
            os.makedirs(WEB, exist_ok=True)
            with open(os.path.join(WEB, "doordie-2.0-film.vtt"), "w") as f:
                f.write("WEBVTT\n\n")
                for i, (a, b, t) in enumerate(caps, 1):
                    f.write(f"{i}\n{stamp(a, '.')} --> {stamp(b, '.')}\n{wrap(t)}\n\n")
        print(name, len(caps), "captions")


def main():
    os.makedirs(OUT, exist_ok=True)
    what = sys.argv[1:] or ["captions", "master", "c30", "v15", "web", "stills"]
    for w in what:
        if w in CUTS:
            encode(w)
        elif w == "web":
            web()
        elif w == "stills":
            stills()
        elif w == "captions":
            captions()
        else:
            raise SystemExit(f"unknown: {w}")


if __name__ == "__main__":
    main()
