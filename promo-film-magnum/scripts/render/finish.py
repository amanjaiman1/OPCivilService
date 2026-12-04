"""Encodes THE UNSEEN JOURNEY and writes its companions.

    python scripts/render/finish.py master    # exports/DOORDIE-MAGNUM-4K60.mp4 from .work/frames + the mix
    python scripts/render/finish.py srt       # exports/DOORDIE-MAGNUM.srt, timed from the narration's own words
    python scripts/render/finish.py audio     # exports/DOORDIE-MAGNUM-narration.wav and -soundtrack.wav
    python scripts/render/finish.py check     # ffprobe facts, frame count, black-frame scan, loudness

The master: H.264 High 4:2:0 at level 5.2, 3840 × 2160, 60 fps, constant
frame rate, CRF 16 (capped at 80 Mb/s) with a fine grain to keep gradients
clean, BT.709 limited range; AAC-LC 320 kb/s, 48 kHz stereo.

The Focus Edition uses the same steps on its own frames, mix and cues:

    FINISH_EDITION=focus python scripts/render/finish.py master   # exports/DOORDIE-MAGNUM-FOCUS-EDITION-4K60.mp4
"""
import json
import os
import re
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
FFMPEG = os.environ.get("FFMPEG", "ffmpeg")
FFPROBE = os.environ.get("FFPROBE", "ffprobe")
EXPORTS = os.path.join(ROOT, "exports")
FOCUS = os.environ.get("FINISH_EDITION") == "focus"
FRAMES = os.path.join(ROOT, ".work", "frames-focus" if FOCUS else "frames")
NAME = "DOORDIE-MAGNUM-FOCUS-EDITION" if FOCUS else "DOORDIE-MAGNUM"
MASTER = os.path.join(EXPORTS, f"{NAME}-4K60.mp4")
MIX = os.path.join(ROOT, "public", "audio", "mix-focus" if FOCUS else "mix")
CUES = os.path.join(ROOT, "public", "audio", "cues-focus.json" if FOCUS else "cues.json")
TITLE = "DoOrDie: The Unseen Journey (Focus Edition)" if FOCUS else "DoOrDie: The Unseen Journey"
os.makedirs(EXPORTS, exist_ok=True)


def run(cmd):
    print(" ".join(cmd))
    subprocess.run(cmd, check=True)


def master():
    n = len([f for f in os.listdir(FRAMES) if f.endswith(".jpeg")])
    assert n == 7200, f"expected 7200 frames, found {n}"
    run([
        FFMPEG, "-y", "-hide_banner", "-nostats", "-v", "warning", "-framerate", "60", "-start_number", "0", "-i", os.path.join(FRAMES, "frame-%04d.jpeg"),
        "-i", os.path.join(MIX, "mix.wav"),
        "-map", "0:v", "-map", "1:a",
        "-vf", "scale=3840:2160:flags=lanczos:in_range=full:out_range=limited:out_color_matrix=bt709,noise=alls=3:allf=t,format=yuv420p",
        "-c:v", "libx264", "-preset", os.environ.get("X264_PRESET", "medium"), "-profile:v", "high", "-level:v", "5.2", "-crf", "16", "-maxrate", "80M", "-bufsize", "120M",
        "-g", "120", "-keyint_min", "60", "-bf", "3", "-pix_fmt", "yuv420p",
        "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv",
        "-r", "60", "-fps_mode", "cfr",
        "-c:a", "aac", "-b:a", "320k", "-ar", "48000", "-ac", "2",
        "-movflags", "+faststart", "-shortest",
        "-metadata", f"title={TITLE}", "-metadata", "comment=PROJECT MAGNUM. itsdoordie.site",
        MASTER,
    ])


def ts(t):
    t = max(0.0, t)
    h, rem = divmod(t, 3600)
    m, s = divmod(rem, 60)
    return f"{int(h):02d}:{int(m):02d}:{int(s):02d},{int(round((s - int(s)) * 1000)):03d}"


def srt():
    cues = json.load(open(CUES))
    out = []
    items = []
    for i, c in enumerate(cues):
        text = c["text"]
        words = text.split()
        end = c["end"] - 0.05
        nxt = cues[i + 1]["start"] if i + 1 < len(cues) else 120.0
        if len(words) > 8 and c.get("words"):
            # Long lines split in two, at the word Whisper heard nearest the middle.
            mid = len(words) // 2
            w = c["words"][min(mid, len(c["words"]) - 1)]
            split = c["start"] + w["s"]
            items.append((c["start"], split - 0.02, " ".join(words[:mid])))
            items.append((split, min(end + 0.35, nxt - 0.04), " ".join(words[mid:])))
        else:
            items.append((c["start"], min(end + 0.35, nxt - 0.04), text))
    for k, (a, b, text) in enumerate(items, 1):
        out.append(f"{k}\n{ts(a)} --> {ts(b)}\n{text}\n")
    path = os.path.join(EXPORTS, f"{NAME}.srt")
    open(path, "w").write("\n".join(out))
    print("wrote", path, len(items), "captions")


def audio():
    for name in ("narration", "soundtrack", "mix"):
        src = os.path.join(MIX, f"{name}.wav")
        dst = os.path.join(EXPORTS, f"{NAME}-{name}.wav")
        run([FFMPEG, "-y", "-hide_banner", "-v", "error", "-i", src, "-c:a", "pcm_s24le", dst])


def check():
    info = json.loads(subprocess.run([FFPROBE, "-v", "error", "-show_streams", "-show_format", "-of", "json", MASTER], capture_output=True, text=True, check=True).stdout)
    v = next(s for s in info["streams"] if s["codec_type"] == "video")
    a = next(s for s in info["streams"] if s["codec_type"] == "audio")
    frames = subprocess.run([FFPROBE, "-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries", "stream=nb_read_frames", "-of", "csv=p=0", MASTER], capture_output=True, text=True, check=True).stdout.strip()
    print(json.dumps({
        "file": os.path.relpath(MASTER, ROOT),
        "size_MB": round(int(info["format"]["size"]) / 1e6, 1),
        "duration_s": float(info["format"]["duration"]),
        "video": {"codec": v["codec_name"], "profile": v.get("profile"), "level": v.get("level"), "width": v["width"], "height": v["height"], "fps": v["r_frame_rate"], "avg_fps": v["avg_frame_rate"], "pix_fmt": v["pix_fmt"], "frames": frames, "bitrate_Mbps": round(int(v.get("bit_rate", 0)) / 1e6, 1), "color": [v.get("color_primaries"), v.get("color_transfer"), v.get("color_space"), v.get("color_range")]},
        "audio": {"codec": a["codec_name"], "sample_rate": a["sample_rate"], "channels": a["channels"], "bitrate_kbps": round(int(a.get("bit_rate", 0)) / 1000)},
    }, indent=1))
    # Black frames (intended ones: the opening second and the silence before the ₹0).
    r = subprocess.run([FFMPEG, "-hide_banner", "-i", MASTER, "-vf", "scale=480:-2,blackdetect=d=0.05:pix_th=0.06", "-an", "-f", "null", "-"], capture_output=True, text=True)
    print("black:", re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", r.stderr))
    r = subprocess.run([FFMPEG, "-hide_banner", "-i", MASTER, "-af", "ebur128=peak=true", "-vn", "-f", "null", "-"], capture_output=True, text=True)
    summary = r.stderr[r.stderr.rfind("Summary:"):]
    print(re.sub(r"\s+", " ", summary)[:400])


if __name__ == "__main__":
    {"master": master, "srt": srt, "audio": audio, "check": check}[sys.argv[1]]()
