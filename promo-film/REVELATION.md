# DoOrDie 2.0: the product film

"DoOrDie 2.0 — Your ambition. Engineered." is a film of the real DoOrDie app,
filmed with a made-up demonstration account. It runs **132.0 s** (3,960 frames
at 30 fps) in eight acts (`src/revelation/timeline.json`). A 30-second
commercial and a 15-second vertical teaser are edited from the same picture.
The master is 1920 × 1080. The launch film ([README.md](README.md)) is
unchanged, and it is still the film on the home page.

| Document | What |
| --- | --- |
| [REVELATION_STORYBOARD.md](REVELATION_STORYBOARD.md) | Every act and shot, the 30-second cut list and the vertical teaser |
| [REVELATION_VOICEOVER.md](REVELATION_VOICEOVER.md) | The narration line by line, the voice comparison, how to re-record it |
| [REVELATION_FEATURE_COVERAGE.md](REVELATION_FEATURE_COVERAGE.md) | Each feature shown, its release status, and the claims checked |
| [REVELATION_CREDITS.md](REVELATION_CREDITS.md) | Third-party software, samples and fonts, with their licences |
| [REVELATION_MARKETING.md](REVELATION_MARKETING.md) | YouTube copy, thumbnails, post captions and the owner's checklist |
| REVELATION_QC_REPORT.md | File sizes, checksums, exported loudness and frame counts (written separately) |

## The film

### Identity

| Line | Where it is used |
| --- | --- |
| Your ambition. Engineered. | The end card (spoken at 124.80 and 125.90 s), the thumbnails and the YouTube title |
| Your entire preparation. Connected. | Over the dashboard in Act II (from 18.1 s), and in the vertical teaser |
| Plan. Execute. Strengthen. Improve. | The four phrases of Act VIII (115.6–122.0 s). They are the home page's own four stages (`src/content/home.ts`, `STAGES`) |
| Make every day count. | The last line of the end card (127.2 s). It is also the line under the app's own start-up screen (`src/components/account/boot-screen.tsx`) |

### Look and motion

| Act | Look |
| --- | --- |
| I | Warm: a desk before dawn, rendered in Blender, lit by a desk lamp and a blue and peach sky |
| II | Precise: an ink ring lights up into the DoOrDie mark, then the app's start-up screen and the Lavender dashboard in 3D |
| III–V | Bright productivity: the Light theme on a pale blue aura. Act V ends on deep ink |
| VI | Dark analytics: the Dark theme's white on black |
| VII | Expressive personalisation: Lavender warmth, the four themes, Crimson Liquid Glass, phones |
| VIII | Minimal finale: deep ink, nine surfaces in orbit, the mark and the end card |

- **Circular motion, taken from the mark.** The DoOrDie mark is a ring (the
  cycle of days), a node (today) and a short stem
  (`src/components/layout/logo.tsx`). From Act II on, every act opens as a
  growing circle with a bright rim, an iris (`Iris` in
  `src/revelation/kit.tsx`). The ring drawn on the desk lights up into the mark
  at 10.0 s, and the first iris opens out of it. The start-up
  screen's Liquid Ripple swells around the mark. Ripples spread behind the mark
  on the end card. In Act VIII the app's surfaces orbit the mark's node and
  converge into it.
- **Colour** (`src/revelation/look.ts`): the Lavender theme's violet (rgb 108
  92 231) and its warm aura (rgb 255 170 140), which is also the colour of the
  dawn sky in Act I; the Dark theme's white on black for the analytics;
  Crimson Liquid Glass's crimson (rgb 214 39 64) in Act VII.
- **Type**: campaign lines in Poppins capitals, each word rising through a mask
  while the letter spacing settles. Each act from III to VII has a label at the
  top left (a ring glyph, the act number, its name). Feature names sit on small
  glass tags. The wordmark is Comfortaa Bold, as the app sets it, with "2.0" in
  Poppins Light. The handwriting on the desk is Kalam; the book spines are
  Playfair Display.

### The eight acts

| Act | Time (s) | What it shows |
| --- | --- | --- |
| I · The ambition | 0.0–10.0 | The Blender desk at 5:42 am. The lamp comes on. The plan, revision at 1 · 3 · 7 · 14 · 30 · 60 days, a Prelims date ringed by hand. AMBITION. DISCIPLINE. DIRECTION. |
| II · The revelation | 10.0–21.4 | The ring lights into the mark. An iris opens onto the real Liquid Ripple start-up screen. The title, DoOrDie 2.0. The real dashboard rises in 3D, its countdown reads 171 days, it scrolls. YOUR ENTIRE PREPARATION. CONNECTED. |
| III · Plan with purpose | 21.4–40.8 | The Roadmap from year to month to week, travelled in depth. A VISION. A PLAN. A PURPOSE. JUST SAY WHAT YOU WANT TO ACHIEVE. A goal and a habit typed as sentences and created, then shown side by side |
| IV · Execute without friction | 40.8–60.8 | The dock, the command wheel, Daily Capture: three subjects and their hours, a topic from the syllabus, a weekly target ticked, one save, and the app's progress toast. ONE ACTION. CONNECTED PROGRESS. Then Daily Journal, Subject Progress, Short Term Goals and My Habits after the save |
| V · Make knowledge last | 60.8–78.2 | The app's revision intervals drawn as a line. Revision (Recalled), Mistake Tracker (Reveal answer), a Current Affairs note, Library, and the Knowledge Graph settling, with Polity & Governance in focus. LEARN. RETAIN. CONNECT. KNOWLEDGE THAT STAYS. |
| VI · Turn effort into intelligence | 78.2–97.8 | In Dark: Mock Analytics (score, accuracy, negative marking), the Study Heatmap's year, a monthly Performance Review, and a Study Coach suggestion applied after "Apply these changes?". BEYOND THE SCORE. CLARITY CHANGES EVERYTHING. |
| VII · Designed around you | 97.8–115.2 | My Health, Sleep and the Personal Diary. The Appearance control switching Lavender → Light → Dark → Crimson Liquid Glass. Three phones. A walkthrough, Settings, Announcements, Help & feedback, offline. YOUR PREPARATION. YOUR RHYTHM. YOUR SPACE. BEAUTIFULLY CONNECTED. |
| VIII · The final statement | 115.2–132.0 | Nine real surfaces orbit the mark's node. PLAN WITH PURPOSE. EXECUTE WITH DISCIPLINE. STRENGTHEN WHAT YOU KNOW. IMPROVE WITH CLARITY. They converge into the mark. The end card is complete from 127.8 s to the end |

## Deliverables

In `exports/revelation/`. File sizes, bit rates, exported loudness, exported
frame counts and SHA-256 checksums: see REVELATION_QC_REPORT.md.

| File | Pixels | Length | Purpose |
| --- | --- | --- | --- |
| `doordie-2.0-revelation-1080p.mp4` | 1920 × 1080 | 132.0 s | The master. H.264 High, AAC 48 kHz stereo |
| `doordie-2.0-commercial-30s.mp4` | 1920 × 1080 | 30.0 s | A separately edited 30-second commercial: moments of the film (`CUT30` in `src/revelation/films.tsx`) with its own score and end card |
| `doordie-2.0-teaser-15s-vertical.mp4` | 1080 × 1920 | 15.0 s | A teaser composed for 9:16: phone screens, text placed for a vertical frame |
| `web/doordie-2.0-film-1080p.mp4` | 1920 × 1080 | 132.0 s | The website's file, if the site adopts the film |
| `web/doordie-2.0-film-720p.mp4` | 1280 × 720 | 132.0 s | The website's smaller file: phones, Save-Data, slow connections |
| `web/doordie-2.0-film-poster.jpg` | 16:9 | — | The website's cover: the end card without its call to action (`RevelationCover`) |
| `web/doordie-2.0-film.vtt` | — | 132.0 s | WebVTT captions for the website |
| `doordie-2.0-revelation.srt` | — | 132.0 s | Captions for the master |
| `doordie-2.0-commercial-30s.srt` | — | 30.0 s | Captions for the commercial |
| `doordie-2.0-teaser-15s.srt` | — | 15.0 s | Captions for the teaser |
| `doordie-2.0-thumbnail.png` | 3840 × 2160 | — | Thumbnail option A at full size |
| `doordie-2.0-thumbnail-1280.jpg` | 1280 wide | — | Option A for YouTube |
| `doordie-2.0-thumbnail-B-1280.jpg` | 1280 wide | — | Option B: dark analytics |
| `doordie-2.0-thumbnail-C-1280.jpg` | 1280 wide | — | Option C: Crimson Liquid Glass |

Lengths are the compositions' lengths.

### Measured (final export)

| File | Duration | Frames | Size | Loudness | True peak |
| --- | --- | --- | --- | --- | --- |
| `doordie-2.0-revelation-1080p.mp4` | 132.0 s | 3960 | 171.2 MB | -14.2 LUFS | -1.3 dBTP |
| `doordie-2.0-commercial-30s.mp4` | 30.0 s | 900 | 38.8 MB | -14.0 LUFS | -1.3 dBTP |
| `doordie-2.0-teaser-15s-vertical.mp4` | 15.0 s | 450 | 13.4 MB | -14.0 LUFS | -2.1 dBTP |
| `web/doordie-2.0-film-1080p.mp4` | 132.0 s | 3960 | 43.4 MB | -14.2 LUFS | -1.3 dBTP |
| `web/doordie-2.0-film-720p.mp4` | 132.0 s | 3960 | 18.3 MB | -14.3 LUFS | -1.4 dBTP |

The narration heard back from the exported master by Whisper: 1 word different in 209. Full results: [REVELATION_QC_REPORT.md](REVELATION_QC_REPORT.md).


| Not produced | Why |
| --- | --- |
| `doordie-2.0-revelation-4k.mp4` | The owner decided against a 4K master ("no 4K"). On this CPU-only machine a 4K render was estimated at about seven hours. It can still be rendered later at scale 2 (see [Reproduce](#reproduce)) |
| The "ECHO — INTERACTIVE DEMO" alternate edition | Not produced in this pass. Its capture is defined (`takes.ts --group=echo`) and its two narration lines (E01, E02) are recorded |

### Compositions (`src/Root.tsx`)

| Composition | Size | Frames | What |
| --- | --- | --- | --- |
| `RevelationHero` | 1920 × 1080 | 3,960 | The film (a 4K master renders it at scale 2) |
| `Revelation30` | 1920 × 1080 | 900 | The commercial |
| `RevelationVertical15` | 1080 × 1920 | 450 | The teaser |
| `RevelationThumbnail` | 1920 × 1080 still | — | Thumbnail A (the PNG is rendered at scale 2) |
| `RevelationThumbnailB` | 1920 × 1080 still | — | Thumbnail B |
| `RevelationThumbnailC` | 1920 × 1080 still | — | Thumbnail C |
| `RevelationCover` | 1920 × 1080 still | — | The website's poster |

The first film's compositions (`Hero`, `Vertical15`, `Thumbnail`, `Cover`,
`CoverWithCta`) are untouched.

## How it was made

### 1. Capture

- **The real app.** Latest `main` (commit acbbcf2), built with `next build`
  against the local mock Supabase (`scripts/mock-supabase.mjs`, an in-memory
  PGlite database with the real schema and row-level security), with
  `NEXT_PUBLIC_FOCUS_MODE=off` and `NEXT_PUBLIC_ECHO_MODE=off`, as production
  is by default.
- **Frame by frame.** Playwright runs Chromium with the first film's recorder
  (`scripts/capture/recorder.ts`, unchanged). Before each frame the browser's
  clock and every animation move on exactly 1/30 s, so each take plays back
  at a true 30 fps however long a screenshot took.
- **Sharper than the master.** Desktop takes are 3840 × 2400 (1600 × 1000 CSS
  px at 2.4×). The three interaction takes (`goal-intent`, `habit-intent`,
  `capture-flow`) are 4800 × 3000 (3×), because the edit films them closer.
  Phones are 1170 × 2532 (390 × 844 at 3×, with mobile and touch on). Zoomed
  interface stays sharp in the 1080p master.
- **48 takes in five batches**: the start-up screen and the two sentences;
  Daily Capture and the four pages after it; two batches of showcase pages;
  the phones. 40 are used. The other eight (`boot-dark`, `dash-dark-build`,
  `dash-light-build`, `goals-build`, `goals-crimson`, `habits-build`,
  `journal-light`, `ph-light-goals`) are spares. Each take is a folder of
  JPEG frames and a `meta.json`; `manifest.ts` condenses them into
  `src/revelation/footage.json`.
- **A drawn pointer.** Playwright's mouse leaves no trace in a screenshot, so
  `scripts/capture/revelation/cursor.js` draws a soft pointer that glides to
  each control before the real mouse clicks it, and a ring on each press. It
  has `pointer-events: none`: the real Playwright mouse and keyboard operate
  the app.
- **Cards rise because the film moves them.** In the takes that open a page,
  the first film's choreography layer (`scripts/capture/choreo.js`) makes the
  cards rise in, numbers count up to the values the app computed, and charts
  reveal the paths and bars the app drew. It only moves what the app
  rendered; it draws no interface.

### 2. The demonstration account

"Meera" is entirely fictional. `scripts/capture/revelation/data.ts` generates
her with a seeded random generator (seed 20261203) and dates relative to the
capture day, 3 December 2026: about a year of study days, 14 Prelims GS mocks,
5 CSAT mocks, 3 Mains answer-writing tests, 26 revision items, 16 mistakes,
8 current-affairs notes (each with a source, tags and a linked syllabus
subject), 10 standard books with page progress, a Roadmap (this year, this
month, last week, this week), habits, and a year of My Health nights. Her
target is UPSC CSE 2027, exam date 23 May 2027, optional Sociology.

| Version | The account's state | Filmed on it |
| --- | --- | --- |
| `story` | Before the goal and the habit exist, and before today is logged | `goal-intent`, `habit-intent` |
| `captured` | After the two sentences (the goal and habit exist as the app made them), before Daily Capture | `capture-flow`; then the four "after" pages, from a second browser signed in to the same account |
| `showcase` | After Daily Capture: today logged exactly as the film logs it | Every other desktop take, and the phones (one account per theme) |

Each account is made by signing up on the mock and restoring the data through
Settings → Data → Restore from file, as a person restores a backup. The mock
database lives in memory and is discarded. Every figure on screen was computed
by the app, for example:

| Where | What the app showed |
| --- | --- |
| The goal's preview (Act III) | "20.5 of 40 hours so far this week (51%)" |
| The toast after one Daily Capture save (Act IV) | "Daily study: 6.5 h of 6 h · completed"; "Study 40 hours this week: 20.5 → 27 of 40 hours"; "Bring Polity to 80% mastery: 56% → 60% (target 80%)" |
| My Habits after the save (Act IV) | "Wake up before 6 AM" done, from the 5:11 AM wake time in My Health |
| Home (Act II) | 171 days to UPSC CSE 2027 |

### 3. The desk

- `scripts/blender/revelation_desk.py`, Blender 4.2.23 LTS: Cycles on the
  CPU, 16 samples with OpenImageDenoise, AgX colour, 1600 × 900, 300 frames
  (10 s), 16-bit PNG. Built from the first film's desk (`desk.py`), with a
  lamp you can see, a window onto the pre-dawn sky, a calmer notebook and a
  new camera move.
- The camera travels low past the book spines to the clock at 5:42, pulls
  back and up over the whole desk, then turns down onto a small calendar in
  the notebook where 23 May 2027 is ringed by hand ("Prelims"). The ring's
  position in the last frame goes to `match.json`, so the edit can light it
  up into the mark.
- `scripts/blender/revelation_textures.py` draws the notebook in Kalam
  handwriting: the plan (Year, December, This week), the week hour by hour,
  revision at Day 1 → 3 → 7 → 14 → 30 → 60 (the app's own intervals,
  `src/lib/revision.ts`), the May 2027 calendar and "one plan · one place".
  It also draws a procedural walnut, sticky notes, generic book spines, a
  clock face, printed notes and the dawn sky. No real brand or book cover.
- **Upscaled.** `revelation_prep.py desk` enlarges each frame to 3840 × 2160
  (Lanczos with a light unsharp mask) and the edit draws it at 1920 × 1080. In
  the 1080p master the desk is therefore 1.2× its rendered size.

### 4. Edit

- Remotion 4.0.544, React 18.3.1 and TypeScript, in `src/revelation/`:
  `timeline.json` (acts, narration starts, picture events), `scenes.tsx` (the
  eight acts), `films.tsx` (the deliverables, including `CUT30` and the
  vertical teaser), `kit.tsx` (the virtual camera, glass panes, CSS 3D, the
  iris, the mark, the type), `look.ts` (the palette), `footage.json`.
- Each act is a pure function of the film's frame (0–3959), so the cut-downs
  re-use any stretch of it.
- The virtual camera chooses which captured frame to show, which part of the
  page, and where it sits in the picture. It never draws interface. Each take
  plays at its own speed, holds, or is re-timed; the frames where things
  happen come from `scripts/qc/events.py` run over the takes.
- Each surface reads the smallest copy of a frame that is still as sharp as it
  is drawn: the capture, a half-width copy (`revelation_prep.py mid`) or a
  quarter-width proxy (`revelation_prep.py proxies`, also used for the draft).

### 5. Voice

Kokoro-82M v1.0 through kokoro-onnx 0.6.1, voice `af_heart` at speed 0.96,
chosen by measurement among six voices. Each scene's lines are spoken in one
breath group and cut at Whisper's word boundaries, then equalised, de-essed
and compressed with the first film's chain. Whisper small.en heard every one
of the 32 lines with a word error rate of 0.0. It is a synthetic voice, not a
likeness of any real person. Details: [REVELATION_VOICEOVER.md](REVELATION_VOICEOVER.md).

### 6. Music and sound

- An original score, composed for this film in
  `scripts/audio/revelation_score.py` (not the launch film's score): 100 BPM,
  D minor opening out to F major. A four-note piano motif, D–A–F–E, resolves to
  D; its statement in Act VII resolves to F, and the film ends on an F major
  chord at 127.2 s. Strings build across the acts.
- A sonic logo: three glass notes (A5, D6, F6) over a low D, at the title
  (12.73 s) and on the end card (123.0 s).
- Instruments: the launch film's synthesisers (`scripts/audio/score.py`,
  imported unchanged) and the Salamander Grand Piano samples by Alexander Holm
  (CC BY 3.0).
- Sound effects sit on picture events: the clock's ticks, the lamp, the ring
  lighting, the ripple, the countdown's reels, typing, saves, chips, the wheel,
  toasts, chart reveals, theme switches, the mark.
- The music dips about 7 dB under the narration (the effects about 3 dB).
  Each mix is normalised to −14 LUFS integrated, with the true peak capped at
  −1.2 dBTP. Measured at synthesis (`public/revelation/audio/cues-*.json`):

| Mix | Integrated loudness | True peak |
| --- | --- | --- |
| `mix-hero.wav` (132.0 s) | −14.21 LUFS | −1.20 dBTP |
| `mix-c30.wav` (30.0 s) | −14.01 LUFS | −1.26 dBTP |
| `mix-v15.wav` (15.0 s) | −14.01 LUFS | −2.09 dBTP |

The exported files are measured in REVELATION_QC_REPORT.md. The commercial
takes the film's effects through the same cut list as its picture, so each
effect stays on its frame, under its own music.

### 7. Finish

`scripts/render/revelation_frames.mjs` renders each composition's frames as
JPEG, resumably (frames already on disk are skipped). Remotion's own video
encoder needs glibc 2.35 and this machine has 2.34, so FFmpeg encodes.
`revelation_finish.py` encodes the films and the website's files and writes
the captions from the cue files; `revelation_qc.py` checks the exports. The
results are in REVELATION_QC_REPORT.md.

## Honest notes

- **The master is 1080p, by the owner's decision.** 4K rendering on this
  CPU-only machine was estimated at about seven hours. The app footage was
  captured sharper than 1080p, so zoomed interface stays sharp; a 4K master can
  be rendered later at scale 2.
- **The opening desk is upscaled.** It was rendered at 1600 × 900 and is shown
  1.2× larger in the 1080p master (Lanczos with a light unsharp mask). It is
  not native 1080p.
- **The pointer is drawn.** The real Playwright mouse and keyboard operate the
  app; `cursor.js` only shows viewers where each click lands.
- **Cards rising, numbers counting and charts drawing** in the page-opening
  takes are the film's choreography moving the app's own elements to the app's
  own values.
- **Takes are re-timed in the edit.** Most play at their own speed. Some are
  sped up (at most 2.5×, in `habit-intent` for 0.9 s), the Study Heatmap's
  second half is slowed to 0.75×, and some hold a frame. One dissolve
  (46.47–46.8 s) skips the entry of two of the three subjects in Daily
  Capture. Every frame shown is one the recorder captured from the app.
- **Choices made for filming**:
  - the theme-cycle take makes the Appearance sheet transparent, for that take
    only, so the page can be seen changing;
  - the start-up screen takes hold the app's real server-rendered start-up
    screen (BootScreen with the Liquid Ripple) by withholding the app's
    scripts;
  - the offline take sets the browser offline;
  - one announcement ("Interactive walkthroughs are here") was inserted into
    the local mock database, the way an admin would publish one;
  - the diary text is made up;
  - every walkthrough was marked as watched in the restored data, so none
    opened over a shot;
  - the browser's time zone was set so the capture day reads as about 18:54,
    an evening after the day's study (`eveningZone` in
    `scripts/capture/revelation/stage.ts`).
- **No real data.** No real account, credential, student data, health data,
  diary or admin record was used.
- **Not shown.** Focus Mode is off in production unless the owner sets
  `NEXT_PUBLIC_FOCUS_MODE=on`, so the film does not show it; Act IV gives that
  time to Daily Capture and Subject Progress. Echo is demo-only, so it is not
  in the primary film. Admin tools are not shown. The Three-Body loader is not
  featured: it only appears during waits, and it was not slowed down to film
  it. Details: [REVELATION_FEATURE_COVERAGE.md](REVELATION_FEATURE_COVERAGE.md).
- **The phones are the web app.** The responsive layouts were filmed at 390 ×
  844 in the browser and placed in generic phone frames. No native app is
  implied.
- **"2.0" is the campaign's name.** The app has no "2.0" version number (its
  `package.json` says 0.1.0), and no release metadata was changed.
- **The exam date is the demo account's.** The desk's calendar rings 23 May
  2027, and the countdown's 171 days run from 3 December 2026 to that date.

## Reproduce

| Tool | Used | Notes |
| --- | --- | --- |
| Node.js and npm | Node 22.23.4 | `npm ci` in the repository root and in `promo-film/` |
| Playwright's Chromium | Headless shell, build 1255 | `npx playwright install chromium`. Set `REMOTION_BROWSER` to use it for rendering too |
| FFmpeg | 7.0.2 static build (johnvansickle.com/ffmpeg) | On `PATH`: it decodes the piano samples and encodes the films |
| Blender | 4.2.23 LTS | `blender` on `PATH` |
| Python | 3.11, in a venv | numpy 2.4.6, scipy 1.17.1, soundfile 0.14.0, pyloudnorm 0.2.0, pillow 13.0.0, kokoro-onnx 0.6.1, faster-whisper 1.2.1 (it fetches Whisper small.en on first use) |
| Kokoro model files | `kokoro-v1.0.onnx`, `voices-v1.0.bin` | From the kokoro-onnx releases; their paths go in `KOKORO_MODEL` and `KOKORO_VOICES` |
| Piano samples | Salamander Grand Piano, 19 MP3 notes | From tonejs.github.io/audio/salamander into `public/audio/samples/piano/` (not committed; names in `piano_sample()` in `scripts/audio/score.py`) |

```bash
# 0. Tools, outside the repository
python3 -m venv ~/revelation-venv && . ~/revelation-venv/bin/activate
pip install numpy==2.4.6 scipy==1.17.1 soundfile==0.14.0 pyloudnorm==0.2.0 pillow==13.0.0 kokoro-onnx==0.6.1 faster-whisper==1.2.1
curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
export KOKORO_MODEL=$PWD/kokoro-v1.0.onnx KOKORO_VOICES=$PWD/voices-v1.0.bin

# 1. The app against the local mock, with Focus Mode and Echo off (repository root)
npm ci && npx playwright install chromium
set -a; eval "$(node scripts/mock-supabase.mjs --print-env)"; set +a
MOCK_APP_URL=http://localhost:3100 NEXT_PUBLIC_FOCUS_MODE=off NEXT_PUBLIC_ECHO_MODE=off npx next build

# 2. The takes. A run films only takes that have no meta.json yet (FILM_FORCE=1 films again).
#    FILM_BUDGET=<seconds> stops starting new takes after that long: run it again to resume.
T=promo-film/scripts/capture/revelation/takes.ts
npx tsx $T --group=story
npx tsx $T --only=capture-flow,after-journal,after-subjects,after-goals,after-habits   # capture and after, in one run
FILM_BUDGET=<seconds> npx tsx $T --group=show
npx tsx $T --group=phone
npx tsx $T --group=boot
npx tsx promo-film/scripts/capture/revelation/manifest.ts      # writes src/revelation/footage.json
npm run build                                                   # the capture build points at the mock

# 3. The desk and the frames the edit reads (in promo-film/)
cd promo-film && npm ci
python scripts/blender/revelation_textures.py
blender -b -P scripts/blender/revelation_desk.py -- --out public/revelation/desk/png --res 1600x900 --samples 16 --frames 1-300
python scripts/render/revelation_prep.py desk
python scripts/render/revelation_prep.py proxies
python scripts/render/revelation_prep.py mid

# 4. Voice and sound
python scripts/audio/revelation_voices.py     # optional: the voice comparison
python scripts/audio/revelation_vo.py          # every line (or only some: revelation_vo.py R05 R19)
python scripts/audio/revelation_score.py all   # mix-hero, mix-c30, mix-v15 and their cue files

# 5. Picture: a draft from the proxies, then the finals
node scripts/render/revelation_frames.mjs RevelationHero 0.5 .work/revelation/draft --proxy
node scripts/render/revelation_frames.mjs RevelationHero 1 .work/revelation/hero
node scripts/render/revelation_frames.mjs Revelation30 1 .work/revelation/c30
node scripts/render/revelation_frames.mjs RevelationVertical15 1 .work/revelation/v15
node scripts/render/revelation_frames.mjs --still RevelationThumbnail 2 exports/revelation/doordie-2.0-thumbnail.png

# 6. Encode, caption and check
python scripts/render/revelation_finish.py
python scripts/qc/revelation_qc.py
```

- The desk render is resumable: frames already on disk are kept, so
  `--frames a-b` can render it in parts. `revelation_desk.py -- --still <frame>
  --out <file.png>` renders one frame for checking.
- Other stills: `node scripts/render/revelation_frames.mjs --still
  <RevelationThumbnailB|RevelationThumbnailC|RevelationCover> <scale> <out>`.
  Scale 2 gives 3840 × 2160.
- `revelation_finish.py` encodes from `.work/revelation/hero`, `c30` and `v15`
  (`NNNN.jpg`); any subset: `python scripts/render/revelation_finish.py master c30 v15 web stills captions`.
  `revelation_qc.py` measures everything in `exports/revelation/` and writes `qc/qc.json`.
- **A 4K master later**: `node scripts/render/revelation_frames.mjs
  RevelationHero 2 .work/revelation/hero4k`, then encode it.
- `npm run studio` opens every composition in Remotion Studio.

## Storage and delivery

- **The videos are not in Git**: they are too large. They are delivered in the
  session's artifacts folder. Their sizes and SHA-256 checksums are in
  REVELATION_QC_REPORT.md.
- **Ignored by `promo-film/.gitignore`**: the videos
  (`exports/revelation/*.mp4`, `exports/revelation/web/*.mp4`) and the PNG
  thumbnail (`exports/revelation/*.png`); the captured takes and their copies
  (`public/revelation/f/`, `m/`, `p/`); the desk frames and textures
  (`public/revelation/desk/`, `tex/`); the mixes, stems and WAV narration; the
  piano samples (`public/audio/samples/`); and `.work/` (renders, logs and the
  made-up account files).
- **Kept in Git**: the scripts, the edit (`src/revelation/`, with
  `footage.json` and `timeline.json`), the narration as FLAC with `vo.json`,
  the cue files and these documents. The caption files and JPEG stills in
  `exports/revelation/` are not ignored.
- Everything ignored can be made again with [Reproduce](#reproduce).

## Website integration (not applied)

The home page keeps the current 58-second film. To adopt this one later, in one
reviewed change:

1. Copy `exports/revelation/web/doordie-2.0-film-1080p.mp4`,
   `doordie-2.0-film-720p.mp4`, `doordie-2.0-film-poster.jpg` and
   `doordie-2.0-film.vtt` into `public/media/`. Check their sizes in
   REVELATION_QC_REPORT.md first: GitHub refuses files over 100 MB.
2. Point `src/lib/film.ts` at them (`src`, `srcSmall`, `poster`, `captions`),
   change `seconds` from 58 to 132, and update its comments (the "58-second
   film" and the file sizes). The play button, the hero's film link and the
   player's labels take the length from `FILM.seconds` (2:12).
3. Replace the film section's title in `src/content/home.ts`
   (`FILM_SECTION.title`, "One minute." / "A clearer journey.") with something
   true of a two-minute film. `tests/home.test.ts` (line 71) and
   `tests/e2e/home.e2e.mjs` (line 128) check the old wording.
4. In `src/lib/seo/schema.ts` (`filmVideo()`), the VideoObject's duration is
   built from `FILM.seconds` as `PT${FILM.seconds}S`: PT132S, the same length
   as PT2M12S. `tests/home.test.ts` (line 170) expects that form, so write
   `PT2M12S` only together with the test. Also update the `name` ("DoOrDie in
   under a minute"), the `description` ("A 58-second film …"), the
   `uploadDate` (2026-11-18) and the comment's filming date (this film was
   captured on 3 December 2026).
5. `tests/e2e/home.e2e.mjs` (lines 244 and 278) expects
   `/media/doordie-film-720.mp4`, and `scripts/seo-audit.mjs` (line 232) checks
   `/media/doordie-film-poster.jpg`. Update them to the new names.
6. Keep the click-to-play player (`src/components/marketing/home/film-player.tsx`)
   as it is: nothing is fetched until the visitor presses play (the video has
   no source until then, and `preload="none"`); the 720p file unless the frame
   is wider than 1280 device pixels, and always on Save-Data or a 2G or 3G
   connection; the page's own captions; it pauses out of view and never starts
   again by itself. Because nothing moves until asked, visitors who reduce
   motion or save data are not served the film unasked.
7. Check the end-of-film buttons against the new cover. The player places them
   at 81% of the frame's height (`.filmSlot` in
   `src/components/marketing/home/home.module.css`). The film's end card puts
   its call to action at 836 of 1080 px (`EndCard` in
   `src/revelation/scenes.tsx`), and `RevelationCover` leaves that space empty.
8. Run `npm run test:e2e:home` and the SEO audit (`npm run seo:audit`).
9. Never autoplay with sound, and add no splash screen.
