"""PROJECT REVELATION — measure every exported deliverable and write REVELATION_QC_REPORT data.

    python revelation_qc.py

For each video: container, codec, profile, size, frame rate, frame count, duration,
colour tags, audio format; black stretches (blackdetect); integrated loudness,
loudness range and true peak of the exported audio (ffmpeg ebur128, the encoded
AAC, not the WAV); and the whole film's narration transcribed back from the
exported master with Whisper (small.en) and compared with the script. Also:
contact sheets (one frame every 2 s), a still per act, caption timing checks,
file sizes and SHA-256 checksums. Writes exports/revelation/qc/qc.json and the images.
"""
import hashlib
import json
import os
import re
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "exports", "revelation")
QC = os.path.join(OUT, "qc")
AUD = os.path.join(ROOT, "public", "revelation", "audio")
VIDEOS = [
    ("doordie-2.0-revelation-1080p.mp4", 5154, 1920, 1080, "hero"),
    ("doordie-2.0-commercial-30s.mp4", 900, 1920, 1080, "c30"),
    ("doordie-2.0-teaser-15s-vertical.mp4", 450, 1080, 1920, "v15"),
    ("web/doordie-2.0-film-1080p.mp4", 5154, 1920, 1080, "hero"),
    ("web/doordie-2.0-film-720p.mp4", 5154, 1280, 720, "hero"),
]


def sh(cmd):
    return subprocess.run(cmd, capture_output=True, text=True).stdout + subprocess.run(cmd, capture_output=True, text=True).stderr if False else subprocess.run(cmd, capture_output=True, text=True)


def probe(path):
    r = sh(["ffprobe", "-v", "error", "-count_frames", "-show_entries",
            "format=duration,size,bit_rate:stream=codec_type,codec_name,profile,width,height,r_frame_rate,nb_read_frames,pix_fmt,color_primaries,color_transfer,color_space,color_range,sample_rate,channels,bit_rate",
            "-of", "json", path])
    return json.loads(r.stdout)


def blacks(path):
    r = sh(["ffmpeg", "-v", "info", "-i", path, "-vf", "blackdetect=d=0.2:pix_th=0.05", "-an", "-f", "null", "-"])
    return [(float(a), float(b)) for a, b in re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", r.stderr)]


def loudness(path):
    r = sh(["ffmpeg", "-v", "info", "-nostats", "-i", path, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"])
    tail = r.stderr[r.stderr.rfind("Summary:"):]
    get = lambda pat: float(re.search(pat, tail, re.S).group(1))  # noqa: E731
    return {"integrated_lufs": get(r"I:\s+(-?[\d.]+) LUFS"), "lra_lu": get(r"LRA:\s+(-?[\d.]+) LU"), "true_peak_dbtp": get(r"Peak:\s+(-?[\d.]+) dBFS")}


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def frames_at(path, times, width):
    ims = []
    for t in times:
        r = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.3f}", "-i", path, "-frames:v", "1", "-vf", f"scale={width}:-2", "-f", "image2pipe", "-vcodec", "png", "-"], capture_output=True)
        from io import BytesIO
        ims.append(Image.open(BytesIO(r.stdout)).convert("RGB"))
    return ims


def sheet(path, out, every=2.0, cols=6, width=320, duration=171.8):
    times = list(np.arange(0.5, duration, every))
    ims = frames_at(path, times, width)
    h = ims[0].height + 20
    rows = (len(ims) + cols - 1) // cols
    S = Image.new("RGB", (cols * (width + 4) + 4, rows * h + 4), (14, 14, 18))
    d = ImageDraw.Draw(S)
    try:
        font = ImageFont.truetype(os.path.join(ROOT, "public", "fonts", "Poppins-Medium.ttf"), 12)
    except OSError:
        font = ImageFont.load_default()
    for i, (t, im) in enumerate(zip(times, ims)):
        x, y = 4 + (i % cols) * (width + 4), 4 + (i // cols) * h
        S.paste(im, (x, y + 18))
        d.text((x + 2, y + 2), f"{int(t // 60)}:{t % 60:04.1f}", fill=(220, 220, 230), font=font)
    S.save(out, quality=84)
    return len(times)


def whisper_check(path):
    from faster_whisper import WhisperModel

    model = WhisperModel("small.en", device="cpu", compute_type="int8")
    segs, _ = model.transcribe(path, language="en", beam_size=5, vad_filter=True)
    heard = " ".join(s.text.strip() for s in segs)
    lines = json.load(open(os.path.join(AUD, "vo", "vo.json")))["lines"]
    script = " ".join(l["spoken"] for l in lines if not l["id"].startswith("E"))

    def norm(s):
        s = s.lower()
        s = re.sub(r"\bu[\s.\-]*p[\s.\-]*s[\s.\-]*c\b\.?", "upsc", s)
        s = s.replace("doordie", "do or die").replace("well-being", "wellbeing").replace("well being", "wellbeing").replace("personalized", "personalised")
        return re.sub(r"[^a-z0-9 ]+", " ", s).split()

    r, h = norm(script), norm(heard)
    d = np.zeros((len(r) + 1, len(h) + 1), dtype=int)
    d[:, 0] = np.arange(len(r) + 1)
    d[0, :] = np.arange(len(h) + 1)
    for i in range(1, len(r) + 1):
        for j in range(1, len(h) + 1):
            d[i, j] = min(d[i - 1, j] + 1, d[i, j - 1] + 1, d[i - 1, j - 1] + (r[i - 1] != h[j - 1]))
    return {"words_in_script": len(r), "edit_distance": int(d[len(r), len(h)]), "wer": round(d[len(r), len(h)] / len(r), 4), "heard": heard}


def captions_check(name, video_duration):
    text = open(os.path.join(OUT, name)).read().strip().split("\n\n")
    spans, problems = [], []
    for block in text:
        lines = block.split("\n")
        a, b = [sum(float(x) * k for x, k in zip(t.replace(",", ".").split(":"), (3600, 60, 1))) for t in lines[1].split(" --> ")]
        spans.append((a, b))
        if b - a < 0.8:
            problems.append(f"{lines[0]}: shown {b - a:.2f} s")
        if max(len(l) for l in lines[2:]) > 42:
            problems.append(f"{lines[0]}: line longer than 42 characters")
    for (a1, b1), (a2, b2) in zip(spans, spans[1:]):
        if a2 < b1:
            problems.append(f"overlap at {a2:.2f}")
    if spans[-1][1] > video_duration + 0.01:
        problems.append("ends after the video")
    return {"captions": len(spans), "problems": problems}


def main():
    os.makedirs(QC, exist_ok=True)
    report = {"videos": [], "stills": [], "files": []}
    for name, frames, w, h, mix in VIDEOS:
        path = os.path.join(OUT, name)
        p = probe(path)
        v = next(s for s in p["streams"] if s["codec_type"] == "video")
        a = next(s for s in p["streams"] if s["codec_type"] == "audio")
        row = {
            "file": name,
            "bytes": int(p["format"]["size"]),
            "duration_s": round(float(p["format"]["duration"]), 3),
            "bit_rate_kbps": round(int(p["format"]["bit_rate"]) / 1000),
            "video": f"{v['codec_name']} {v.get('profile')}, {v['width']}×{v['height']}, {v['r_frame_rate']}, {v['pix_fmt']}",
            "frames": int(v["nb_read_frames"]),
            "frames_expected": frames,
            "size_ok": v["width"] == w and v["height"] == h,
            "colour": f"{v.get('color_primaries')}/{v.get('color_transfer')}/{v.get('color_space')}, {v.get('color_range')}",
            "audio": f"{a['codec_name']}, {a['sample_rate']} Hz, {a['channels']} ch, {round(int(a.get('bit_rate', 0)) / 1000)} kb/s",
            "black": blacks(path),
            "loudness": loudness(path),
            "sha256": sha256(path),
        }
        report["videos"].append(row)
        print(json.dumps({k: row[k] for k in ("file", "frames", "duration_s", "black", "loudness")}))
    master = os.path.join(OUT, VIDEOS[0][0])
    report["contact_sheets"] = {
        "hero": sheet(master, os.path.join(QC, "contact-hero.jpg"), 2.0, 6, 320, 171.8),
        "c30": sheet(os.path.join(OUT, VIDEOS[1][0]), os.path.join(QC, "contact-30s.jpg"), 1.0, 6, 320, 30.0),
        "v15": sheet(os.path.join(OUT, VIDEOS[2][0]), os.path.join(QC, "contact-15s-vertical.jpg"), 1.0, 8, 180, 15.0),
    }
    # Version 2: one still per act, plus the new moments of Acts IV and VII.
    acts = [("I", 5.0), ("II", 18.4), ("III", 31.5), ("III-goal", 40.5), ("IV", 60.0), ("IV-focus", 74.0), ("IV-echo", 88.0),
            ("V", 106.1), ("VI", 124.5), ("VII", 137.5), ("VII-themes", 145.5), ("VII-wall", 152.0), ("VIII", 169.3)]
    for (act, t), im in zip(acts, frames_at(master, [t for _, t in acts], 1920)):
        fn = f"still-act-{act}.jpg"
        im.save(os.path.join(QC, fn), quality=90)
        report["stills"].append({"act": act, "time_s": t, "file": f"qc/{fn}"})
    report["captions"] = {n: captions_check(n, d) for n, d in [("doordie-2.0-revelation.srt", 171.8), ("doordie-2.0-commercial-30s.srt", 30.0), ("doordie-2.0-teaser-15s.srt", 15.0), ("web/doordie-2.0-film.vtt".replace("web/", "web/"), 171.8)] if not n.endswith(".vtt")}
    report["whisper_master"] = whisper_check(master)
    print("whisper", report["whisper_master"]["wer"])
    for dirpath, _, names in os.walk(OUT):
        if os.path.basename(dirpath) == "qc":
            continue
        for n in sorted(names):
            path = os.path.join(dirpath, n)
            rel = os.path.relpath(path, OUT)
            if rel.endswith((".mp4", ".png", ".jpg", ".srt", ".vtt")):
                report["files"].append({"file": rel, "bytes": os.path.getsize(path), "sha256": sha256(path)})
    with open(os.path.join(QC, "qc.json"), "w") as f:
        json.dump(report, f, indent=1)
    print("written", os.path.join(QC, "qc.json"))


if __name__ == "__main__":
    main()
