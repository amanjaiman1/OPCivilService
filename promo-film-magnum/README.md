# PROJECT MAGNUM: THE UNSEEN JOURNEY

The 120-second flagship commercial for DoOrDie. It is made from the real app
(filmed frame by frame on made-up demonstration accounts against the local
mock database), Blender renders, motion graphics composed in Remotion, an
original synthesised score, and a female narrator generated with Kokoro.

## Deliverables

All in `exports/` (kept out of Git: they are large and reproducible).

| File | What |
| --- | --- |
| `DOORDIE-MAGNUM-4K60.mp4` | The film. 3840 × 2160, 60 fps constant, 7,200 frames, 120.000 s. H.264 High, level 5.2, CRF 16 (about 37 Mb/s), BT.709 limited range. AAC-LC 320 kb/s, 48 kHz stereo, −14.0 LUFS integrated, −1.5 dBTP true peak (measured on the AAC in the file). 561 MB. |
| `DOORDIE-MAGNUM.srt` | Captions, timed from the narration's own word timings (46 cues). |
| `DOORDIE-MAGNUM-narration.wav` | The narration alone, in place on the 120 s timeline, −16 LUFS, 24-bit. |
| `DOORDIE-MAGNUM-soundtrack.wav` | The score and sound design without the voice, −17 LUFS, 24-bit. |
| `DOORDIE-MAGNUM-mix.wav` | The final mix, 24-bit (the audio in the MP4, before AAC). |
| `stills/01…06-*.png` | Six promotional stills, 3840 × 2160, rendered from the film's own frames. |
| `DOORDIE-MAGNUM-thumbnail-4k.png`, `DOORDIE-MAGNUM-thumbnail-1280.jpg` | The YouTube thumbnail, at 3840 × 2160 and 1280 × 720. |

Every frame is rasterised at 3840 × 2160: the 1920 × 1080 composition is
rendered at device scale 2 (text, vectors and WebGL drawn at 4K), the app
footage was filmed at 3840 × 2160 (1600 × 900 CSS px at 2.4×), and the
Blender plates are 3840 × 2160. Nothing is upscaled, and every one of the
7,200 frames is rendered separately (no duplicated frames).

## The film

| Time | Section | On screen |
| --- | --- | --- |
| 0:00 | The unseen journey | Darkness, a clock, the lamp: the unfinished plan for today, the clock at dawn and at night, a Polity textbook (Part III of the Constitution), the desk. Blender Cycles. |
| 0:13 | The problem | The desk's scattered records lift off and multiply into a storm, then fall into order, and order turns to light. |
| 0:19 | The grand revelation | The DoOrDie mark in optical glass (the app's geometry), the name, the real Home screen in Crimson Liquid Glass. |
| 0:27 | The architecture of ambition | The dream on the horizon (Prelims, 23 May 2027), a road of twelve month-gates, December's weeks, this week's real plan items; then the real Roadmap and Short Term Goals. |
| 0:36 | The living ecosystem | The real Daily Capture from the dock's command wheel: Economy 2.5 h, Industry & Infra, saved; the app's own message about what the save moved; then the save as a pulse through a network of the modules it reaches, each with its real value. |
| 0:46 | Knowledge and memory | The syllabus as a structure of topics; revision as rings at the app's intervals (1, 3, 7, 14, 30, 60 days); the real Revision page (Monsoon System recalled); Current Affairs. |
| 0:53 | Intelligence and improvement | Prelims GS Mock 10 (100.8 / 200) taken apart: attempted, right, wrong, negative marking, sections, weak areas; the real Mistake Tracker and Study Coach, in Dark. |
| 1:00 | Discipline and focus | Notifications dissolve around the real Focus Mode (Quick focus, started); ninety days of habits as light; the real My Habits. |
| 1:06 | Beyond the examination | Late light and leaves on a cream wall; My Health and the night's sleep; a handwritten page becomes the real Personal Diary, written in. |
| 1:17 | Echo | The day's forms pile up; silence; the glass orb. Tell (the real Echo, typing the sentence), the four records it recognised, Review (the real review after "Allow health readings"), Done (the real "Your progress is recorded", four changes verified in the account), then My Habits and My Health showing the new records. |
| 1:36 | The price revelation | Every module, every theme and the phone assemble into one architecture, simplify to nothing, silence, then ₹0 in crimson glass (rim light, then full light). "Free. No ads · No paid plan." |
| 1:50 | The final statement | The glass mark, "You bring the ambition. We bring the system.", itsdoordie.site, "Start for free". |

The narration, with its timings and how the voice was chosen, is in
[NARRATION.md](NARRATION.md).

## Truthfulness

- **Footage.** Every app screen is the real app (this repository, at the
  commit the branch starts from), filmed on made-up accounts ("Meera", every
  number invented: `scripts/capture/demo-data.ts`) in the mock's in-memory
  database. No real account, student or production data was touched. The
  choreography only animates what the app rendered (cards rising, numbers
  counting to the values the app computed).
- **Graphics** abstract real behaviour and use the app's real values: the
  modules a Daily Capture save reaches follow the app's own walkthrough
  contracts (`src/lib/walkthroughs/outcomes.ts`); the Roadmap only moves when a
  weekly target is ticked, so its path is drawn dim and dashed; revision
  intervals are `SR_INTERVALS`; the mock uses UPSC GS marking (+2, −0.66).
- **Echo and Focus Mode availability, checked on itsdoordie.site on 4 December
  2026.** The production build includes both (its public JavaScript resolves
  `NEXT_PUBLIC_ECHO_MODE` to `on`, `NEXT_PUBLIC_ECHO_VOICE` to `en`,
  `NEXT_PUBLIC_FOCUS_MODE` to `on`), the public interactive demo offers both on
  the command wheel, and the release page published that day announces them
  "where they're available". Which accounts get them is decided on the server
  (Admin Center), which can't be seen from outside. So the film shows them
  with the product's own wording for that state, "rolling out", and says both
  can be tried in the interactive demo. In the capture, the mock's runtime
  switches were turned on the way the owner would in the Admin Center.
- **Echo** is shown as what it is: typed, natural-language data entry that
  proposes changes and saves nothing until the student confirms. The sentence
  was checked against Echo's engine (`scripts/echo-demo.ts`: four valid
  proposals) and filmed end to end. Voice is not shown as a student feature.
- **Price.** "₹0 / Free / No ads · No paid plan" is the product's own claim
  (`src/content/home.ts`, `src/lib/features.ts`: no plans, prices or locks).
  The film promises nothing about the future.
- No user counts, testimonials, endorsements, results or rankings appear.

## How it was made

Everything runs on Linux (8 vCPU, no GPU) with the tools listed below.

1. **Narration.** `scripts/audio/audition.py` (six candidates, scored),
   `scripts/audio/vo.py` (43 lines synthesised, 40 used; Kokoro-82M, treated, Whisper-verified).
2. **App build against the mock** (from the repository root):
   ```bash
   node scripts/mock-supabase.mjs --print-env > /tmp/mock.env
   set -a; . /tmp/mock.env; set +a
   MOCK_APP_URL=http://localhost:3100 NEXT_PUBLIC_ECHO_MODE=on NEXT_PUBLIC_ECHO_VOICE=en \
     NEXT_PUBLIC_FOCUS_MODE=on NEXT_PUBLIC_DISCOVER_MODE=off npx next build
   ```
   Run `npm run build` afterwards before using the app for real.
3. **Footage**, 21 takes at 60 fps and 4 theme stills (`scripts/capture/`): `explore.ts` and
   `probe.ts` rehearse; `film.ts` films (`--group=` or `--only=` to redo some);
   `index-footage.mjs` writes `src/lib/footage.json`.
   ```bash
   FILM_WORKERS=3 npx tsx promo-film-magnum/scripts/capture/film.ts
   node promo-film-magnum/scripts/capture/index-footage.mjs
   ```
4. **Plates.** `scripts/blender/textures.py`, then
   `scripts/blender/render.sh desk notebook clock_night clock_dawn textbook wide` and
   `scripts/blender/render.sh studio mark_full mark_end rupee_full rupee_rim`
   (Blender 4.5 LTS, Cycles on the CPU, 3840 × 2160, 5 to 11 minutes each);
   `scripts/render/solace.py`; `scripts/render/prep_renders.py`.
5. **Score and mix.** `scripts/audio/samples.py` (Salamander piano), then
   `scripts/audio/score.py`: writes `public/audio/mix/{mix,narration,soundtrack}.wav`.
6. **Frames** (resumable; about 35 minutes for 7,200 frames at 4K, 6 tabs):
   ```bash
   cd promo-film-magnum
   node scripts/render/frames.mjs 2 .work/frames 0-7199 6
   ```
   A quick look: `node scripts/render/frames.mjs 0.5 .work/check 0-7199 6 30`.
7. **Finish.**
   ```bash
   python scripts/render/finish.py master   # about 15 minutes (x264 medium; X264_PRESET=slow for more)
   python scripts/render/finish.py srt
   python scripts/render/finish.py audio
   python scripts/render/finish.py check     # ffprobe, frame count, black frames, loudness
   node scripts/render/stills.mjs            # stills and thumbnail
   ```
   `FFMPEG`, `FFPROBE` and `BLENDER` can point at specific binaries.
   `npm run studio` opens the composition in Remotion Studio (start
   `node scripts/render/serve.mjs` first: footage and plates are served from
   `.work/` so the bundle never copies them).

Python: numpy, scipy, soundfile, pyloudnorm, pillow, kokoro (with torch),
faster-whisper; torchaudio and fonttools for the auditions and font checks.

## Checked

- `finish.py check`: 3840 × 2160, 60/1 fps, 7,200 frames, 120.000 s, H.264
  High 5.2, BT.709; −14.0 LUFS, −1.5 dBTP.
- Black-frame scan: only the intended moments (the first 0.55 s; a 0.2 s
  dip at 1:17 as night falls before Echo; four frames before the orb; the
  1.1 s silence before the ₹0).
- The final mix transcribed by Whisper medium.en against the script: 1 error
  in 220 words.
- Frames inspected throughout as contact sheets at 2-second intervals and at
  1:1 at 4K for sharpness.
- Not checked: watching or hearing the film in real time. The checks above
  are objective measurements and still frames; a human screening on a TV and
  a phone, with sound, is still worth doing.

## The Focus Edition

A second cut of the same 120 seconds with a Focus Mode hero sequence, THE
ART OF FOCUS (about 17 s). The original film and its files are unchanged.

| File | What |
| --- | --- |
| `DOORDIE-MAGNUM-FOCUS-EDITION-4K60.mp4` | 3840 × 2160, 60 fps, 7,200 frames, 120.000 s, H.264 High 5.2, about 38 Mb/s, AAC 320 kb/s, −14.0 LUFS, −1.6 dBTP. 570 MB. |
| `DOORDIE-MAGNUM-FOCUS-EDITION.srt` | Captions (49 cues). |
| `DOORDIE-MAGNUM-FOCUS-EDITION-{mix,narration,soundtrack}.wav` | The mix and its stems, 24-bit. |

| Time | Section | On screen |
| --- | --- | --- |
| 0:00 | S01–S03 | As in the film (S03 ends 0.8 s sooner). |
| 0:26 | S04–S07 | As in the film, each a little earlier; S07 ends before the Study Coach glimpse. |
| 0:57 | The art of focus | A: notifications orbit and ping, each pulling a thread of the student's attention, until it stops dead and dissolves into one point. B: "Focus Mode", a precision ring that becomes four rings in space, one for each way to study, lit as the real Focus Mode is clicked through and Quick focus is started for Economy. C: one monumental ring around the real running timer; its 25 minutes pass in a time-lapse. D: the real "Another step forward.", "Add 25 min to Journal" (Economy, 2 h 30 min → 2 h 55 min), "In your journal · verified in the cloud", the toast, History and Insights. "Less noise. More focus." then "Make every minute count." |
| 1:14 | Beyond the examination | S09 without the night's sleep (and its line, "It's about taking care of yourself."). |
| 1:22 | Echo | Unchanged, 18.8 s. |
| 1:41 | The price revelation | The wall assembles faster, with "Less managing. More preparing." in place of "Designed around your journey."; the same silence and ₹0. |
| 1:52 | The final statement | As in the film, a little tighter. |

Lines out of the film: L21 "Focus without distractions.", L22 "Build
discipline that lasts.", L24 and L34; lines in: F01, F02, F03A–C and F04
(NARRATION.md), the same narrator and treatment.

Focus Mode as the product describes it: rolling out to accounts, open to
everyone in the interactive demo (the tag on screen says so). It doesn't
block apps or watch the device ("Silence the noise" is a metaphor): it
measures the session from the clock, the eyebrow says "Measured from the
clock · nothing on your device is watched", and the time goes into the
Daily Journal only when the student adds it.

How it is built:

- `src/FilmFocus.tsx` (composition `MagnumFocus`): the original scenes on
  clock offsets from `src/lib/timeline-focus.json`, and the edition's own
  `src/scenes/focus/` (S08F, S09F, S11F, S12F).
- Footage: `D-focus-flow` (Choose to the break, 5120 × 2880; the take ran
  out of time just after the break began, so its marks were written from
  the script and checked frame by frame) and `D-focus-accomplish` (Finish
  to Insights, 4480 × 2520, on a second account that repeated the same
  afternoon off camera, its clock started in the past so the mock's
  one-hour sessions stay valid). `npx tsx promo-film-magnum/scripts/capture/film.ts --group=focus` and `--group=focus-after`.
  The earlier sessions in History and Insights (Deep Work 1 h, Polity;
  Countdown 30 min, Geography) are real sessions run on that account with
  the clock jumped forward.
- `scripts/render/focus_reuse.py`: 4,329 of the 7,200 frames show exactly
  what an original master frame showed and are hard-linked from
  `.work/frames` (spot-checked against fresh renders: identical, or above
  58 dB PSNR); the other 2,871 were rendered
  (`FILM_COMP=MagnumFocus node scripts/render/frames.mjs 2 .work/frames-focus "$(cat .work/frames-focus/render-list.txt)" 6`).
- `scripts/audio/score_focus.py`: the original cues spliced onto the new
  clocks, the new Focus sound design, re-timed S09F, S11F and S12F cues.
- `FINISH_EDITION=focus python scripts/render/finish.py master|srt|audio|check`.

Checked: `finish.py check` (above); black frames only where intended (0–0.55 s,
1:22.0–1:22.2, 1:28.30–1:28.37, 1:44.9–1:46.0); the mix transcribed by
Whisper medium.en against the script, 0 errors in 236 words; contact sheets
of every new section at 4K. Not watched or heard in real time.

## Credits and licences

- Footage: the DoOrDie app, filmed with made-up demonstration accounts.
- Fonts: Poppins, Comfortaa, Kalam, Playfair Display (SIL Open Font License).
- Piano: Salamander Grand Piano by Alexander Holm, CC BY 3.0.
- Voice: Kokoro-82M by hexgrad, Apache 2.0 (voices af_heart and hf_alpha).
- Score, sound design and every other sound: synthesised in `scripts/audio/score.py`.
- Remotion is free for individuals and companies of up to three people; a
  larger company needs a Remotion company licence to render with it.
