"""PROJECT REVELATION — the narration of DoOrDie 2.0, generated line by line.

    python revelation_vo.py                   all lines
    python revelation_vo.py R05 R19           just these (the others are kept)
    python revelation_vo.py --groups=A4F,A7W  just these breath groups (the others are kept)

Kokoro-82M (Apache-2.0) through kokoro-onnx (MIT), voice af_heart: the voice
Kokoro grades highest, chosen by measurement (scripts/audio/revelation_voices.py,
REVELATION_VOICEOVER.md). Kokoro is weakest on very short utterances, so each
scene's sentences are spoken together, in one breath group, and then cut apart
at the sentence pauses: the film places every sentence on its own. Each line is
then trimmed, equalised, de-essed and gently compressed (the first film's chain,
scripts/audio/vo.py), and Whisper (small.en) transcribes it back for the record.

The brand is spoken "Do or Die" and the exam "U.P.S.C."; captions use the
written forms. Writes public/revelation/audio/vo/<id>.wav (48 kHz mono)
and vo.json (24-bit FLAC). To record a human voice instead, read each line to roughly the same
length, save it under the same name, and re-run the score: no picture moves.
"""
import json
import os
import re
import sys

import numpy as np
import soundfile as sf
from scipy import signal

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vo import compress, deess, eq, trim  # noqa: E402  (the first film's voice chain)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "revelation", "audio", "vo")
SR = 48000
VOICE = os.environ.get("VO_VOICE", "af_heart")
SPEED = float(os.environ.get("VO_SPEED", "0.96"))

# Breath groups: (group id, [(line id, spoken, caption), ...]). One group is spoken in one go.
GROUPS = [
    ("A1", [
        ("R01", "Every great ambition begins with a decision.", "Every great ambition begins with a decision."),
        ("R02", "But turning that ambition into reality takes more than motivation.", "But turning that ambition into reality takes more than motivation."),
        ("R03", "It takes direction.", "It takes direction."),
    ]),
    ("A2", [
        ("R04", "Introducing the next chapter of Do or Die.", "Introducing the next chapter of DoOrDie."),
        ("R05", "Your entire U.P.S.C. preparation, brought together in one connected experience.", "Your entire UPSC preparation, brought together in one connected experience."),
    ]),
    ("A3", [
        ("R06", "See the bigger picture.", "See the bigger picture."),
        ("R07", "Shape your year, your month, your week.", "Shape your year, your month, your week."),
        ("R08", "Set meaningful goals in your own words, and build habits that move you forward.", "Set meaningful goals in your own words, and build habits that move you forward."),
        ("R09", "Your preparation finally has direction.", "Your preparation finally has direction."),
    ]),
    ("A4", [
        ("R10", "Turn plans into action.", "Turn plans into action."),
        ("R11", "Capture your study day, record completed topics, and watch your progress connect across the platform.", "Capture your study day, record completed topics, and watch your progress connect across the platform."),
        ("R12", "Spend less time managing preparation, and more time preparing.", "Spend less time managing preparation, and more time preparing."),
    ]),
    # Added after the other groups were recorded, as groups of their own, so that
    # recording them (--groups=A4F,A7W) speaks no recorded line again.
    ("A4F", [
        ("R11F", "Study in Focus Mode, then add the time to your journal in a single step.", "Study in Focus Mode, then add the time to your journal in a single step."),
        ("R11E", "Or simply tell Echo about your study day. Review each change, and confirm once.", "Or simply tell Echo about your study day. Review each change, and confirm once."),
    ]),
    ("A5", [
        ("R13", "Because learning is only the beginning.", "Because learning is only the beginning."),
        ("R14", "Revise at the right intervals.", "Revise at the right intervals."),
        ("R15", "Learn from mistakes.", "Learn from mistakes."),
        ("R16", "Connect current affairs to your syllabus, and build knowledge that stays with you.", "Connect current affairs to your syllabus, and build knowledge that stays with you."),
    ]),
    ("A6", [
        ("R17", "Understand more than your score.", "Understand more than your score."),
        ("R18", "Discover where marks are lost, where consistency grows, and what needs your attention.", "Discover where marks are lost, where consistency grows, and what needs your attention."),
        ("R19", "With meaningful analytics and personalised study suggestions, every setback becomes an opportunity to improve.", "With meaningful analytics and personalised study suggestions, every setback becomes an opportunity to improve."),
    ]),
    ("A7", [
        ("R20", "And preparation is about more than studying.", "And preparation is about more than studying."),
        ("R21", "Understand your habits, look after your well-being, and make space for reflection.", "Understand your habits, look after your well-being, and make space for reflection."),
        ("R22", "Beautifully designed around your life, your devices, and the way you work.", "Beautifully designed around your life, your devices, and the way you work."),
    ]),
    # Added later too (see A4F).
    ("A7W", [
        ("R22W", "Reach any page in a keystroke, stay in sync, and keep working offline.", "Reach any page in a keystroke, stay in sync, and keep working offline."),
    ]),
    ("A8", [
        ("R23", "Plan with purpose.", "Plan with purpose."),
        ("R24", "Execute with discipline.", "Execute with discipline."),
        ("R25", "Strengthen what you know.", "Strengthen what you know."),
        ("R26", "Improve with clarity.", "Improve with clarity."),
    ]),
    ("A9", [
        ("R27", "Do or Die.", "DoOrDie."),
        ("R28", "Your ambition.", "Your ambition."),
        ("R28E", "Engineered.", "Engineered."),
        ("R29", "Make every day count.", "Make every day count."),
    ]),
    # The Echo scene of the alternate preview edition only.
    ("E1", [
        ("E01", "Your words. Meaningful action.", "Your words. Meaningful action."),
        ("E02", "With Echo, turn what you want to record into a clear proposal, review it, and confirm the change.", "With Echo, turn what you want to record into a clear proposal, review it, and confirm the change."),
    ]),
]


def sentences(text):
    return [s for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s]


def gaps(x, sr, floor_db=-42, min_ms=110):
    """Silent stretches inside the take: (start, end) in samples, longest first."""
    hop = int(sr * 0.005)
    e = np.array([np.sqrt(np.mean(x[i : i + hop] ** 2) + 1e-12) for i in range(0, len(x) - hop, hop)])
    quiet = 20 * np.log10(e) < floor_db
    out, i = [], 0
    while i < len(quiet):
        if quiet[i]:
            j = i
            while j < len(quiet) and quiet[j]:
                j += 1
            if (j - i) * 5 >= min_ms and i > 0 and j < len(quiet):
                out.append((i * hop, j * hop))
            i = j
        else:
            i += 1
    return sorted(out, key=lambda g: g[1] - g[0], reverse=True)


def _key(word):
    return re.sub(r"[^a-z0-9]+", "", word.lower())


def split_by_words(audio, sr, group, whisper):
    """Cut a spoken group between lines, where Whisper hears each line's last word end.

    Each cut goes at the quietest point between that word and the next, so no
    syllable is clipped. Returns one piece per line, or raises if a line's last
    word can't be found in order.
    """
    a16 = signal.resample_poly(audio, 2, 3).astype(np.float32)  # 24 kHz -> 16 kHz
    segs, _ = whisper.transcribe(a16, language="en", word_timestamps=True, beam_size=5)
    words = [w for s in segs for w in (s.words or [])]
    cuts, at = [], 0
    for _, spoken, _ in group[:-1]:
        last = _key(spoken.split()[-1])
        while at < len(words) and _key(words[at].word) != last:
            at += 1
        if at + 1 >= len(words):
            raise RuntimeError(f"couldn't find the end of “{spoken}”")
        a, b = int(words[at].end * sr), int(words[at + 1].start * sr)
        if b <= a:
            b = a + int(0.04 * sr)
        win = int(0.01 * sr)
        energy = [np.sqrt(np.mean(audio[i : i + win] ** 2)) for i in range(a, max(a + 1, b - win), max(1, win // 2))]
        cuts.append(a + int(np.argmin(energy)) * max(1, win // 2) + win // 2 if energy else (a + b) // 2)
        at += 1
    pieces, start = [], 0
    for c in cuts:
        pieces.append(audio[start:c])
        start = c
    pieces.append(audio[start:])
    return pieces


def split_group(audio, sr, counts):
    """Cut a spoken group at its sentence pauses: the longest silences, as many as there are joins."""
    joins = sum(counts) - 1
    found = gaps(audio, sr)
    if len(found) < joins:
        raise RuntimeError(f"expected {joins} pauses, found {len(found)}")
    cuts = sorted(found[:joins], key=lambda g: g[0])
    pieces, start = [], 0
    for a, b in cuts:
        mid = (a + b) // 2
        pieces.append(audio[start:mid])
        start = mid
    pieces.append(audio[start:])
    # Lines made of several sentences keep their own inner pause.
    out, k = [], 0
    for c in counts:
        out.append(np.concatenate(pieces[k : k + c]))
        k += c
    return out


def wer(ref, hyp):
    def norm(s):
        s = s.lower()
        s = re.sub(r"\bu[\s.\-]*p[\s.\-]*s[\s.\-]*c\b\.?", "upsc", s)
        s = s.replace("doordie", "do or die").replace("well-being", "wellbeing").replace("well being", "wellbeing")
        s = s.replace("personalized", "personalised")
        return re.sub(r"[^a-z0-9 ]+", " ", s).split()

    r, h = norm(ref), norm(hyp)
    d = np.zeros((len(r) + 1, len(h) + 1), dtype=int)
    d[:, 0] = np.arange(len(r) + 1)
    d[0, :] = np.arange(len(h) + 1)
    for i in range(1, len(r) + 1):
        for j in range(1, len(h) + 1):
            d[i, j] = min(d[i - 1, j] + 1, d[i, j - 1] + 1, d[i - 1, j - 1] + (r[i - 1] != h[j - 1]))
    return d[len(r), len(h)] / max(1, len(r))


def picked(argv):
    """The groups to speak: those named with --groups=A4F,A7W, and those holding a named line; with neither, all."""
    ids = [gid for gid, _ in GROUPS]
    named, only = set(), set()
    for arg in argv:
        if arg.startswith("--groups"):
            these = {g for g in arg.partition("=")[2].split(",") if g}
            if not arg.startswith("--groups=") or not these or these - set(ids):
                sys.exit(f"{arg}: use --groups=<id>,<id>... with ids from {', '.join(ids)}")
            named |= these
        else:
            only.add(arg)
    if not named and not only:
        return ids
    return [gid for gid, group in GROUPS if gid in named or any(lid in only for lid, _, _ in group)]


def main():
    todo = picked(sys.argv[1:])
    os.makedirs(OUT, exist_ok=True)
    from kokoro_onnx import Kokoro
    from faster_whisper import WhisperModel

    kokoro = Kokoro(os.environ["KOKORO_MODEL"], os.environ["KOKORO_VOICES"])
    whisper = WhisperModel("small.en", device="cpu", compute_type="int8")
    lang = "en-gb" if VOICE.startswith("b") else "en-us"

    path = os.path.join(OUT, "vo.json")
    previous = {}
    if os.path.exists(path):
        with open(path) as f:
            previous = {line["id"]: line for line in json.load(f).get("lines", [])}
    lines = []
    for gid, group in GROUPS:
        if gid not in todo:
            lines += [previous[lid] for lid, _, _ in group if lid in previous]
            continue
        text = " ".join(spoken for _, spoken, _ in group)
        counts = [len(sentences(spoken)) for _, spoken, _ in group]
        audio, sr = kokoro.create(text, voice=VOICE, speed=SPEED, lang=lang)
        audio = np.asarray(audio, dtype=np.float64)
        try:
            parts = split_by_words(audio, sr, group, whisper)
        except RuntimeError as e:
            print(f"{gid}: {e}; cutting at the longest pauses instead")
            try:
                parts = split_group(audio, sr, counts)
            except RuntimeError as e2:
                # A group that won't split cleanly is spoken line by line instead.
                print(f"{gid}: {e2}; speaking its lines one at a time")
                parts = [np.asarray(kokoro.create(spoken, voice=VOICE, speed=SPEED, lang=lang)[0], dtype=np.float64) for _, spoken, _ in group]
        for (lid, spoken, caption), part in zip(group, parts):
            a = signal.resample_poly(part, SR // 1000 * 1, sr // 1000)  # 24 kHz -> 48 kHz
            a = trim(a)
            a = eq(a, ("hp", 85, 0.707), ("lowshelf", 190, 0.7, 1.2), ("peak", 450, 1.0, -1.2), ("peak", 3600, 0.9, 1.8), ("highshelf", 11500, 0.7, 0.8))
            a = deess(a, f=7200, threshold_db=-31, ratio=4)
            a = compress(a, threshold_db=-22, ratio=2.4, attack_ms=6, release_ms=120)
            a = a / (np.max(np.abs(a)) + 1e-9) * 10 ** (-3 / 20)
            sf.write(os.path.join(OUT, f"{lid}.flac"), a.astype(np.float32), SR, subtype="PCM_24")
            a16 = signal.resample_poly(a, 1, 3).astype(np.float32)
            segs, _ = whisper.transcribe(a16, language="en", word_timestamps=True, beam_size=5)
            words, heard = [], []
            for s in segs:
                heard.append(s.text.strip())
                for w in s.words or []:
                    words.append({"w": w.word.strip(), "s": round(w.start, 3), "e": round(w.end, 3), "p": round(w.probability, 3)})
            heard = " ".join(heard)
            line = {"id": lid, "group": gid, "spoken": spoken, "caption": caption, "duration": round(len(a) / SR, 3), "heard": heard, "words": words, "wer": round(wer(spoken, heard), 3)}
            lines.append(line)
            print(f"{lid} {line['duration']:5.2f}s wer={line['wer']:.3f}  {heard}")
    order = [lid for _, g in GROUPS for lid, _, _ in g]
    lines.sort(key=lambda l: order.index(l["id"]))
    total_words = sum(len(l["spoken"].split()) for l in lines)
    total_errors = sum(l["wer"] * len(l["spoken"].split()) for l in lines)
    with open(path, "w") as f:
        from importlib.metadata import version
        json.dump({"voice": VOICE, "speed": SPEED, "sr": SR, "engine": f"kokoro-onnx {version('kokoro-onnx')} / Kokoro-82M v1.0", "lines": lines, "wer": round(total_errors / max(1, total_words), 4)}, f, indent=1)
    print("overall WER", round(total_errors / max(1, total_words), 4), "speech", round(sum(l["duration"] for l in lines), 1), "s")


if __name__ == "__main__":
    main()
