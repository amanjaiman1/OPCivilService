# Project REVELATION — quality control report

Every number below was measured on the exported files by `scripts/qc/revelation_qc.py` (ffprobe, ffmpeg `blackdetect` and `ebur128`, faster-whisper) after the final encode. Raw results: `exports/revelation/qc/qc.json`.

## Deliverables

| File | Picture | Frames (expected) | Duration | Bit rate | Size | Colour | Audio |
|---|---|---|---|---|---|---|---|
| `doordie-2.0-revelation-1080p.mp4` | h264 High, 1920×1080, 30/1, yuv420p | 3960 (3960) | 132.000 s | 10,379 kb/s | 171.2 MB | bt709/bt709/bt709, tv | aac, 48000 Hz, 2 ch, 338 kb/s |
| `doordie-2.0-commercial-30s.mp4` | h264 High, 1920×1080, 30/1, yuv420p | 900 (900) | 30.000 s | 10,358 kb/s | 38.8 MB | bt709/bt709/bt709, tv | aac, 48000 Hz, 2 ch, 331 kb/s |
| `doordie-2.0-teaser-15s-vertical.mp4` | h264 High, 1080×1920, 30/1, yuv420p | 450 (450) | 15.000 s | 7,140 kb/s | 13.4 MB | bt709/bt709/bt709, tv | aac, 48000 Hz, 2 ch, 267 kb/s |
| `web/doordie-2.0-film-1080p.mp4` | h264 High, 1920×1080, 30/1, yuv420p | 3960 (3960) | 132.000 s | 2,630 kb/s | 43.4 MB | bt709/bt709/bt709, tv | aac, 48000 Hz, 2 ch, 171 kb/s |
| `web/doordie-2.0-film-720p.mp4` | h264 High, 1280×720, 30/1, yuv420p | 3960 (3960) | 132.000 s | 1,111 kb/s | 18.3 MB | bt709/bt709/bt709, tv | aac, 48000 Hz, 2 ch, 135 kb/s |

No 4K master: the owner decided against it (estimated at about seven hours on this CPU-only machine). The 1080p master is rendered at its native size from captures that are sharper than 1080p.

## Picture checks

| File | Frame count | Black stretches (≥0.2 s, luma < 5%) |
|---|---|---|
| `doordie-2.0-revelation-1080p.mp4` | ✓ 3960 | none |
| `doordie-2.0-commercial-30s.mp4` | ✓ 900 | none |
| `doordie-2.0-teaser-15s-vertical.mp4` | ✓ 450 | none |
| `web/doordie-2.0-film-1080p.mp4` | ✓ 3960 | none |
| `web/doordie-2.0-film-720p.mp4` | ✓ 3960 | 0.0–0.2 s |

The only black stretch is the first 0.2 s of the 720p file: the film's intended fade up from black (in the larger files it falls just under the detector's threshold). Visual review: contact sheets of the whole film (one frame every 2 s), the 30 s cut and the vertical teaser, and a full-resolution still from each act (`exports/revelation/qc/`) were inspected after the final render. Two problems found in that review were fixed and re-rendered (the analytics act opened on an empty frame; the Act III words overlapped the next line); see "Review passes".

## Sound

| File | Integrated loudness | Loudness range | True peak |
|---|---|---|---|
| `doordie-2.0-revelation-1080p.mp4` | -14.2 LUFS | 3.8 LU | -1.3 dBTP |
| `doordie-2.0-commercial-30s.mp4` | -14.0 LUFS | 4.1 LU | -1.3 dBTP |
| `doordie-2.0-teaser-15s-vertical.mp4` | -14.0 LUFS | 3.0 LU | -2.1 dBTP |
| `web/doordie-2.0-film-1080p.mp4` | -14.2 LUFS | 3.8 LU | -1.3 dBTP |
| `web/doordie-2.0-film-720p.mp4` | -14.3 LUFS | 3.8 LU | -1.4 dBTP |

Target −14 LUFS, true peak at most −1 dBTP, 48 kHz stereo: met by every file (measured on the encoded AAC). No clipping (every true peak is at or below −1.3 dBTP).

## Narration

- Each of the 32 generated lines, transcribed alone with Whisper small.en: word error rate 0.0 (`public/revelation/audio/vo/vo.json`).
- The whole exported master transcribed back with Whisper small.en and compared with the script: 1 word different in 209 (0.48% word error rate). Whisper's transcript of the master is in `qc.json`.

## Captions

| File | Captions | Problems (shorter than 0.8 s, longer than 42 characters a line, overlaps, past the end) |
|---|---|---|
| `doordie-2.0-revelation.srt` | 38 | none |
| `doordie-2.0-commercial-30s.srt` | 10 | none |
| `doordie-2.0-teaser-15s.srt` | 5 | none |

Captions are timed from the narration actually placed in each mix (`public/revelation/audio/cues-*.json`), end when the line's last word ends (plus 0.35 s, never after the next caption starts), and use the written forms DoOrDie and UPSC. `web/doordie-2.0-film.vtt` holds the same cues as the film's SRT.

## Stills

- Act I at 5.0 s: `exports/revelation/qc/still-act-I.jpg`
- Act II at 18.4 s: `exports/revelation/qc/still-act-II.jpg`
- Act III at 31.5 s: `exports/revelation/qc/still-act-III.jpg`
- Act IV at 53.6 s: `exports/revelation/qc/still-act-IV.jpg`
- Act V at 76.0 s: `exports/revelation/qc/still-act-V.jpg`
- Act VI at 94.4 s: `exports/revelation/qc/still-act-VI.jpg`
- Act VII at 107.6 s: `exports/revelation/qc/still-act-VII.jpg`
- Act VIII at 129.5 s: `exports/revelation/qc/still-act-VIII.jpg`

## Review passes

1. **Draft** (960×540 from small copies of every frame): reviewed as contact sheets and stills. Fixed: panes that appeared before their page had finished loading (they now start on a settled frame), the dashboard text arriving with the slab still moving, the Study Heatmap starting on an empty grid, the Act VII phones and caption crowding the frame, the drawn mark showing before the ring lit, and thumbnail C's phone covering the title. The 30 s and 15 s end cards were lengthened so the call to action reads for 2.5 s and 1.8 s.
2. **Final 1080p**: reviewed as a contact sheet of the exported master. Fixed and re-rendered: the start of Act VI (the iris opened onto a pane that was still fading in) and the Act III words overlapping "Just say what you want to achieve". Every check above was then run again on the re-encoded files.
3. **Narrative and accuracy**: every interface is a captured frame of the real app; every figure on screen was computed by the app from the made-up account; Focus Mode and Echo are not shown (not released to students); no claim of users, ranks, results, partnerships or AI is made (`REVELATION_FEATURE_COVERAGE.md`).

## Checksums (SHA-256)

| File | Bytes | SHA-256 |
|---|---|---|
| `doordie-2.0-commercial-30s.mp4` | 38,841,738 | `3b187336ddd93e277239c86622d058d83b859fdd934abb5fd3cbce480ab2d18f` |
| `doordie-2.0-commercial-30s.srt` | 679 | `0894c234786a43a051e70567f473d958d3f681032ce3b9a132750d1515a4eaf0` |
| `doordie-2.0-revelation-1080p.mp4` | 171,247,137 | `f322fda3c70319e5610f1d4df054fddd97570d8ee85e36e3062f877d5075cfe4` |
| `doordie-2.0-revelation.srt` | 2,664 | `cfa7935dbfbad6d00eedad0b4c6c8cfddc24dd4597057384a50aa59d73244f81` |
| `doordie-2.0-teaser-15s-vertical.mp4` | 13,387,435 | `fbf29f8d571675ca4ea524ad6a1b08d41a757812d8002f90d345ed7951d33370` |
| `doordie-2.0-teaser-15s.srt` | 331 | `7ad6b2de2243a17722b13dac917c7b5e6ca6a62925bf1a2663b4d450a3b7da82` |
| `doordie-2.0-thumbnail-1280.jpg` | 89,608 | `74eed81633e78974d6cf6cc0aed2090d76d7380d01042fafb386e852f18ad6aa` |
| `doordie-2.0-thumbnail-B-1280.jpg` | 79,353 | `634ad15424fa2fdc144d9583988f6a828fa92d0db89e7aacd054b9ffb9ac0430` |
| `doordie-2.0-thumbnail-C-1280.jpg` | 102,963 | `74ef69cf3d5d82554e91b16d4a7b1eae2b84514b4d259aa8ac4d6acde8fa545a` |
| `doordie-2.0-thumbnail.png` | 2,743,505 | `06ae7ebc79e71d54b9e009134a0f14d3537db616ac15f8434706611de7b5d25b` |
| `web/doordie-2.0-film-1080p.mp4` | 43,402,949 | `02233f5d7d3edd5c659d8da2d837f2c58b7ded2b4ff7d47c28a80c06c971f87c` |
| `web/doordie-2.0-film-720p.mp4` | 18,334,145 | `cfcd1cd276d715b9f9df814dc509b8bc05106c59e7cd66b3683d9733e7d31ebf` |
| `web/doordie-2.0-film-poster.jpg` | 68,228 | `f8f77be3123c74e9f3f0a71a3d10bc81ad15dd6904e020a199ade41d36f12e3f` |
| `web/doordie-2.0-film.vtt` | 2,672 | `7c470104aa90f916b3020ba523a99aa6fb34207fc986455e137242b896879ef9` |

## Not verified

- Playback on real phones, TVs and social platforms (only ffprobe/ffmpeg decoding and the contact sheets were checked here).
- A human listening test of the mix on speakers and headphones: the mix was measured, not auditioned by a person.
- The 4K master (not produced).
