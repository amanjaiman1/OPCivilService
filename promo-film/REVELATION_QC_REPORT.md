# Project REVELATION — quality control report (version 2)

Version 2 of the film: 171.8 s, filmed again on main at `eccea9f` (PRs #104–#112
merged into this branch). Every number below was measured on the exported
files by `scripts/qc/revelation_qc.py` (ffprobe, ffmpeg `blackdetect` and
`ebur128`, faster-whisper) after the final encode on 4 December 2026. Raw
results: `exports/revelation/qc/qc.json`. The first version's report is in this
file's git history.

## Deliverables

| File | Picture | Frames (expected) | Duration | Bit rate | Size | Colour | Audio |
|---|---|---|---|---|---|---|---|
| `doordie-2.0-revelation-1080p.mp4` | h264 High, 1920×1080, 30/1, yuv420p | 5154 (5154) | 171.800 s | 10,134 kb/s | 217.6 MB | bt709/bt709/bt709, tv | aac, 48000 Hz, 2 ch, 339 kb/s |
| `doordie-2.0-commercial-30s.mp4` | h264 High, 1920×1080, 30/1, yuv420p | 900 (900) | 30.000 s | 10,289 kb/s | 38.6 MB | bt709/bt709/bt709, tv | aac, 48000 Hz, 2 ch, 331 kb/s |
| `doordie-2.0-teaser-15s-vertical.mp4` | h264 High, 1080×1920, 30/1, yuv420p | 450 (450) | 15.000 s | 7,230 kb/s | 13.6 MB | bt709/bt709/bt709, tv | aac, 48000 Hz, 2 ch, 266 kb/s |
| `web/doordie-2.0-film-1080p.mp4` | h264 High, 1920×1080, 30/1, yuv420p | 5154 (5154) | 171.800 s | 2,535 kb/s | 54.4 MB | bt709/bt709/bt709, tv | aac, 48000 Hz, 2 ch, 171 kb/s |
| `web/doordie-2.0-film-720p.mp4` | h264 High, 1280×720, 30/1, yuv420p | 5154 (5154) | 171.800 s | 1,091 kb/s | 23.4 MB | bt709/bt709/bt709, tv | aac, 48000 Hz, 2 ch, 135 kb/s |

No 4K master: the owner decided against it. The 1080p master is rendered at
its native size from captures that are sharper than 1080p (3200 to 4800 px
wide on desktop, 1170 px on phones).

## Picture checks

| File | Frame count | Black stretches (≥0.2 s, luma < 5%) |
|---|---|---|
| `doordie-2.0-revelation-1080p.mp4` | ✓ 5154 | none |
| `doordie-2.0-commercial-30s.mp4` | ✓ 900 | none |
| `doordie-2.0-teaser-15s-vertical.mp4` | ✓ 450 | none |
| `web/doordie-2.0-film-1080p.mp4` | ✓ 5154 | none |
| `web/doordie-2.0-film-720p.mp4` | ✓ 5154 | 0.0–0.2 s |

The only black stretch is the first 0.2 s of the 720p file: the film's intended
fade up from black, as in the first version.

Visual review: contact sheets of the whole film (one frame every 2 s), the 30 s
cut and the vertical teaser, and thirteen full-resolution stills
(`exports/revelation/qc/still-act-*.jpg`, listed below) were inspected after
the final render.

### Frames the browser painted only in part

Under heavy load, headless Chromium sometimes skipped painting parts of a page
for a frame (white rectangles, or half a dialog missing). Two scripts were
added to find and mend these in the captures before the edit:

- `scripts/qc/glitches.py` and a spike test (a frame that differs from both
  neighbours far more than the neighbours differ from each other) scanned all
  58 takes.
- `scripts/qc/repair_paint.py` replaced only the blocks that changed for one
  or two frames while the frames around them agreed, with the median of the
  four nearest frames. Where a whole frame was affected, it was replaced by a
  neighbouring frame.

| Take | Frames mended | How |
|---|---|---|
| `capture-flow` (Daily Capture) | 22 of 700: 100, 123, 125, 126, 135, 148, 170–172, 174, 177, 185, 186, 202, 213, 243, 264, 338, 388, 396, 454, 499 | 13 by block repair (135, 148, 177, 185, 186, 202, 213, 243, 264, 338, 388, 396, 499); 9 by a neighbouring frame (454 by the next, the rest by the previous) |
| `goal-intent` | 1 of 338: 147 | previous frame |
| `horizon-week` | 1 of 158: 52 | previous frame |

After the repair, the spike test finds nothing in any take. The originals of
the mended frames are kept in `.work/revelation/repair/` (not committed).
`capture-flow` was also filmed a second time before the repair; the second
take was used.

### Continuity

Focus Mode was filmed first and Echo on the day as Focus left it (the `focused`
variant in `data.ts`). So Echo's Polity & Governance figure starts at
3 h 15 min, where Focus's "Add 45 min to Journal" ends, and goes to 5 h 15 min.
The Roadmap's year and plans planes were filmed on the story account (today not
yet logged: the Crown reads "Log today"). The Habit Journey was filmed after
the two check-ins, on the same account ("Checked off · Done, 23 days in a
row"). The Data & privacy tile is framed on Synced, attached files and backups,
above the recovery copies, whose dates come from the mock server's own clock.

## Sound

| File | Integrated loudness | Loudness range | True peak |
|---|---|---|---|
| `doordie-2.0-revelation-1080p.mp4` | −14.0 LUFS | 3.8 LU | −1.3 dBTP |
| `doordie-2.0-commercial-30s.mp4` | −14.0 LUFS | 4.5 LU | −1.3 dBTP |
| `doordie-2.0-teaser-15s-vertical.mp4` | −14.0 LUFS | 2.9 LU | −2.0 dBTP |
| `web/doordie-2.0-film-1080p.mp4` | −14.0 LUFS | 3.8 LU | −1.5 dBTP |
| `web/doordie-2.0-film-720p.mp4` | −14.1 LUFS | 3.8 LU | −1.4 dBTP |

Target −14 LUFS, true peak at most −1 dBTP, 48 kHz stereo: met by every file,
measured on the encoded AAC. The web files' first encode measured −0.3 dBTP
(1080p, 160 kb/s) and +0.7 dBTP (720p, 128 kb/s): AAC at those bit rates let
the mix's inter-sample peaks rise. `revelation_finish.py` now passes the web
encodes through a 4×-oversampled limiter at −2 dBFS (`WEB_AUDIO`), which
touches only the peaks; the loudness is unchanged.

## Narration

- 35 lines are recorded; the film uses 33 (R01–R29 with R28E, and the new
  R11F, R11E and R22W). Each new line, transcribed alone with Whisper small.en:
  word error rate 0.0 (`public/revelation/audio/vo/vo.json`). The 32 earlier
  lines are byte-identical to the first version's.
- The whole exported master transcribed back with Whisper small.en and
  compared with the script: 0 words different in 251 (0.0% word error rate).
  The transcript is in `qc.json`.

## Captions

| File | Captions | Problems (shorter than 0.8 s, longer than 42 characters a line, overlaps, past the end) |
|---|---|---|
| `doordie-2.0-revelation.srt` | 44 | none |
| `doordie-2.0-commercial-30s.srt` | 10 | none |
| `doordie-2.0-teaser-15s.srt` | 5 | none |

Captions are timed from the narration placed in each mix
(`public/revelation/audio/cues-*.json`), end when the line's last word ends
(plus 0.35 s, never after the next caption starts), and use the written forms
DoOrDie and UPSC. `web/doordie-2.0-film.vtt` holds the same cues as the film's
SRT. The 30 s and 15 s captions are unchanged from the first version (their
narration is the same).

## Stills

| Still | Time | What it shows |
|---|---|---|
| `still-act-I.jpg` | 5.0 s | The desk before dawn: AMBITION. |
| `still-act-II.jpg` | 18.4 s | Home on its pane: YOUR ENTIRE PREPARATION. |
| `still-act-III.jpg` | 31.5 s | The Roadmap's Planning Studio, Intention |
| `still-act-III-goal.jpg` | 40.5 s | The Goal Studio: "Here's how we'll track it" |
| `still-act-IV.jpg` | 60.0 s | The Crown after the save |
| `still-act-IV-focus.jpg` | 74.0 s | Focus Mode, the 45-minute countdown as a time-lapse |
| `still-act-IV-echo.jpg` | 88.0 s | Echo: "Your progress is recorded." |
| `still-act-V.jpg` | 106.1 s | Knowledge Graph: KNOWLEDGE THAT STAYS. |
| `still-act-VI.jpg` | 124.5 s | Study Coach: "Apply these changes?" |
| `still-act-VII.jpg` | 137.5 s | The Personal Diary: YOUR SPACE. |
| `still-act-VII-themes.jpg` | 145.5 s | Crimson Liquid Glass and the phones |
| `still-act-VII-wall.jpg` | 152.0 s | The second wall: guides, announcements, help |
| `still-act-VIII.jpg` | 169.3 s | The end card with the way in |

## Review passes

1. **Explore** (plain screenshots of 37 pages and the overlays on the new
   build): the account's data was extended where the new pages showed empty
   or odd states (completed and paused goals, a self-tracked goal with
   history, a steps goal, weekday and weekly habits with pauses, a plan for
   every month with reviews, titled diary entries), and every walkthrough was
   marked watched at its current version.
2. **Dry run** (all 58 takes at 1×): every take passed; the selectors for the
   redesigned Goals, Habits, Roadmap, diary and dock were fixed before the
   real capture.
3. **Draft** (proxy stills every 0.6 s through the new acts, and every 1.2 s
   elsewhere): fixed the Planning Studio's tag and step timing, the Habit
   Studio's framing, the Focus and Echo tags, the Crown close-up, the dock in
   the wheel shot, and the narration placement (R07, R12 and R11F moved so no
   two lines overlap and each sits on its picture).
4. **Capture review** (after a first 1080p render): found the part-painted
   frames above, the continuity seams above, the orbit showing Focus's summary
   instead of its countdown, and the diary's key ticks playing over a finished
   page. All fixed; the film and both cuts were rendered again from the start.
5. **Narrative and accuracy**: every interface is a captured frame of the real
   app; every figure on screen was computed by the app from the made-up
   account; Focus Mode and typed Echo are shown with the qualifiers in
   `REVELATION_FEATURE_COVERAGE.md`; no claim of users, ranks, results,
   partnerships, voice or AI is made.

## Checksums (SHA-256)

| File | Bytes | SHA-256 |
|---|---|---|
| `doordie-2.0-commercial-30s.mp4` | 38,584,158 | `ab6228c24dc3b5637f930e673b9f5d560da214efbf583d2a17979f0d23aafcc2` |
| `doordie-2.0-commercial-30s.srt` | 679 | `0894c234786a43a051e70567f473d958d3f681032ce3b9a132750d1515a4eaf0` |
| `doordie-2.0-revelation-1080p.mp4` | 217,626,024 | `f34a027435afe450df5241501f6012853d4256140d66828d818e3208fab9bdd5` |
| `doordie-2.0-revelation.srt` | 3,092 | `4a00a1610169e1bb972f3c09e4c5b2a28e96f4ead80a33c0199a9e4ce02b66ef` |
| `doordie-2.0-teaser-15s-vertical.mp4` | 13,556,074 | `6a34ff297b10939db7e64a5e9d2aac862ee405de73e1ec6cc42193f35961a365` |
| `doordie-2.0-teaser-15s.srt` | 331 | `7ad6b2de2243a17722b13dac917c7b5e6ca6a62925bf1a2663b4d450a3b7da82` |
| `doordie-2.0-thumbnail-1280.jpg` | 90,221 | `1ec03da676a3eabc9c9cdd8a4cd270f3192658f20d61c94bed0f3e672bf7b048` |
| `doordie-2.0-thumbnail-B-1280.jpg` | 80,285 | `a5a3d19636a0d031a9d861dd12cf60ac663278db8617d69229868b630bea21f0` |
| `doordie-2.0-thumbnail-C-1280.jpg` | 103,457 | `e997efc009160104d8baf54b299a5b31f078b28b9d9aec009838e113ec0ff128` |
| `doordie-2.0-thumbnail.png` | 2,792,859 | `0cda7cf5658ad452348871e54ab8a4c7684cc664552c75e0b32dd22657108ff3` |
| `web/doordie-2.0-film-1080p.mp4` | 54,432,076 | `3074fe3993005ce1351e241d5155e502ef69f60c02f4271ceed48df1a9a588ff` |
| `web/doordie-2.0-film-720p.mp4` | 23,431,007 | `5f0f50245e5b9fdd8070ee281de3c44416f4c39a9345fcfd8a4c03d0afa5613c` |
| `web/doordie-2.0-film-poster.jpg` | 68,228 | `f8f77be3123c74e9f3f0a71a3d10bc81ad15dd6904e020a199ade41d36f12e3f` |
| `web/doordie-2.0-film.vtt` | 3,100 | `83ca909566b16c60db8014dd4bda2ef413cdd534c6e16dbb51f7c0a725d16c18` |

## Not verified

- Playback on real phones, TVs and social platforms (only ffprobe/ffmpeg
  decoding and the contact sheets were checked here).
- A human listening test of the mix on speakers and headphones: the mix was
  measured, not auditioned by a person.
- Whether Focus Mode and Echo are switched on for students in production: the
  runtime controls live in the production database, which was not read (see
  "Release status" in `REVELATION_FEATURE_COVERAGE.md`).
- The 4K master (not produced).
