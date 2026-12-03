# DoOrDie 2.0: storyboard

The film as edited in `src/revelation/scenes.tsx` (the eight acts) and
`src/revelation/films.tsx` (the cut-downs). Times are seconds of the film
(frame ÷ 30), rounded to 0.1 s where they come from frame numbers; event times
are from `src/revelation/timeline.json`. Takes are named as in
`src/revelation/footage.json`, with their frame count and capture size. All
campaign lines are set in Poppins capitals.

## Act I · The ambition (0.0–10.0 s, frames 0–299)

Purpose: open on the aspirant's own ambition, an organised desk before dawn with
the plan already written, and set up the ring that becomes the mark.

One continuous Blender shot (desk frames 1–300, rendered at 1600 × 900).

| Time (s) | On screen | Camera | Type | Sound |
| --- | --- | --- | --- | --- |
| 0.0–3.0 | Fade up from black (0.0–0.6). The desk in near darkness, lit only by the pre-dawn window. The lamp comes on at 1.13 | Low along the book spines, towards the clock | AMBITION. (left, 104 px) 2.2–4.9 | Drone (D–A–D), a clock tick each second, piano D4 (0.5) and A4 (2.2), lamp click and hum (1.13) |
| 3.0–5.4 | The desk clock at 5:42, the lamp warming the desk | Holds on the clock, then starts to pull back | DISCIPLINE. (right, 92 px) 5.3–7.5 | Piano F4 (4.1), paper (4.6) |
| 5.4–7.7 | The whole desk: lamp, window, book stack, notebook, notes | Back and up; the lens widens from 50 to 32 mm | — | Piano E5 (6.1), paper (7.3) |
| 7.7–10.0 | The notebook: the plan, revision at Day 1 → 3 → 7 → 14 → 30 → 60, and May 2027 with the 23rd ringed by hand ("Prelims") | Down onto the ringed date, centred in the last frame | DIRECTION. (centre, 88 px, deep ink) 8.5–9.6 | Piano D5 (8.15) and A5 (9.6), riser (8.7) |

Narration: R01 1.40, R02 4.30, R03 8.30. Music: a low drone, and single piano
notes that spell out the motif (D, A, F, E, D).

## Act II · The revelation (10.0–21.4 s, frames 300–641)

Purpose: light the hand-drawn ring into the DoOrDie mark, open onto the real
app, and name the film.

| Time (s) | On screen | Source | Camera | Type | Sound |
| --- | --- | --- | --- | --- | --- |
| 9.9–11.2 | The desk's last frame. The ink ring lights violet and white; the mark draws from it: node, stem, inner ring | Desk frame 300; the film's mark (the app's geometry, `logo.tsx`) | Slow push-in on the ring (×1.05) | — | Shimmer, glass notes D6 (10.07) and A5 (10.53) |
| 11.0–12.7 | An iris opens from the ring onto the app's start-up screen: the Liquid Ripple around the mark, in Lavender. The film's mark shrinks onto it and fades | `boot-lavender` (180 · 3840 × 2400) | Iris 11.0–12.5; a slight drift | — | Ripple swells (11.33, 13.33), whoosh |
| 12.7–14.9 | The title over the start-up screen | `boot-lavender` | — | DoOrDie (Comfortaa Bold, letter by letter) and 2.0 (Poppins Light, violet) | Sonic logo (12.73) |
| 14.4–19.3 | The real Home dashboard builds on a glass pane in 3D. Its split-flap countdown settles at 171 days (15.6) | `dash-lav-build` (150 · 3840 × 2400) | A second iris (14.4–15.7). The pane rises, comes towards the lens (16.6), then slides right and back (from 18.0) | — | Impact (14.53), the countdown's reels (14.6), whoosh; the piano motif (14.53) |
| 18.1–21.7 | The dashboard scrolls (dissolve 18.5–19.3) | `dash-lav-scroll` (180 · 3840 × 2400) | The pane holds on the right | YOUR ENTIRE / PREPARATION. (64 px, 18.1) / CONNECTED. (108 px, bold, 19.6); out at 21.7 | Whoosh (17.33), impact (19.33), blip |

Narration: R04 11.00, R05 14.60. Music: pads and strings (D minor ninth, B♭
major seventh) from 10.0, then Dm–B♭–F with a sub pulse from 14.4.

## Act III · Plan with purpose (21.4–40.8 s, frames 642–1223)

Purpose: planning. The Roadmap from year to week, then a goal and a habit
created from a sentence.

| Time (s) | On screen | Source | Camera | Type | Sound |
| --- | --- | --- | --- | --- | --- |
| 21.4–24.0 | An iris into the Light theme: the Roadmap's overview on a pane | `roadmap-overview` (120 · 3840 × 2400) | Iris 21.4–22.2; the pane tilts from 10° to 3° as a light crosses it | Act label III · PLAN WITH PURPOSE (21.7–41.1) | Whoosh (21.8); the motif (21.8) |
| 23.3–28.2 | The year, month and week plans, one behind the other | `roadmap-year`, `roadmap-month`, `roadmap-week` (110 each · 3840 × 2400) | The camera travels in depth, one plane every 1,500 px; planes pass the lens at 24.4, 25.0 and 25.6 | A VISION. (24.5) / A PLAN. (25.1) / A PURPOSE. (25.7, bold); out at 28.1 | A whoosh and a rising blip on each plane |
| 28.4–30.0 | Type alone, on the light aura | — | — | JUST SAY WHAT YOU WANT / TO ACHIEVE. (72 px, centred) | Swell (28.4) |
| 29.3–35.6 | Short Term Goals → New goal → "Create a goal". "Study 40 hours this week" typed into "What do you want to achieve?" (31.07–33.47). The preview reads "20.5 of 40 hours so far this week (51%)". Create goal (34.67) | `goal-intent` (305 · 4800 × 3000) | Inside the app: the whole page, then close on the field, down to the preview, back to the page with the new goal. 2× for 1.0 s (33.5–34.5) | — | A key tick per character, three blips during the typing, confirm (34.67) |
| 35.3–39.9 | My Habits → Create a habit → "Build a habit". "Wake up before 6 AM" typed into "What would you like to do consistently?" (35.67–37.57). Create habit (38.83) | `habit-intent` (312 · 4800 × 3000) | Dissolve in (35.3–35.6); close on the field, then the new habit. 2.5× for 0.9 s (37.6–38.5) | — | Key ticks, blips, confirm (38.83) |
| 39.5–41.5 | The new goal and the new habit side by side | `goal-intent` and `habit-intent`, last frames | Two panes angled towards each other | Tags: Short Term Goals (39.9), My Habits (40.0) | Whoosh (39.6) |

Narration: R06 21.80, R07 23.80, R08 29.20, R09 38.60. Music: F–C–Dm–B♭ with a
pulse, kick and hi-hats.

## Act IV · Execute without friction (40.8–60.8 s, frames 1224–1823)

Purpose: one Daily Capture save, and what it updates elsewhere.

| Time (s) | On screen | Source | Camera | Type | Sound |
| --- | --- | --- | --- | --- | --- |
| 40.8–42.2 | An iris onto the Light dashboard | `capture-flow` (670 · 4800 × 3000), one continuous take | Iris 40.8–41.6; down to the dock | Act label IV · EXECUTE WITHOUT FRICTION (41.1–61.2) | Whoosh (41.2) |
| 42.2–44.5 | The dock's + pressed (42.2); the command wheel opens (42.4); the pointer moves to Daily Capture at its centre | `capture-flow` | Close on the dock and the wheel | — | Tick, shimmer, tick (44.2) |
| 44.5–46.8 | Daily Capture opens (44.53). Polity & Governance, 2.5 h | `capture-flow`, at 1.5× from 44.5 | Follows the form's left column | — | Ticks, key ticks |
| 46.5–49.4 | A dissolve (46.47–46.8) moves on to all three subjects filled: Polity & Governance 2.5 h, Economy 2 h, Sociology (Optional) 2 h (6h 30m). The topic: Polity's list, "Parliam" typed, Parliament chosen from the syllabus (47.5–48.9) | `capture-flow` | Across to Topics completed | — | Seven key ticks, blip, confirm (48.77) |
| 49.4–52.3 | Down to "Your weekly targets" (week of 30 Nov 2026). "Complete Parliament" ticked (50.2). Save All Changes (50.77); saved (52.3) | `capture-flow` | Down to the targets, then the save button | — | Whoosh, tick, blip, tick, confirm (52.3) |
| 52.6–56.4 | The app's toast: "Daily study: 6.5 h of 6 h · completed", "Study 40 hours this week: 20.5 → 27 of 40 hours", "Bring Polity to 80% mastery: 56% → 60% (target 80%)" | `capture-flow` | To the toast at the bottom right (from 53.2) | ONE ACTION. (53.0) / CONNECTED / PROGRESS. (54.5, bold), 78 px, over a soft wash on the left; out at 55.8 | Three blips (52.5–52.8), impacts (53.0, 54.53), glass note F6 |
| 55.9–61.5 | Four pages after the save. Each arrives large in the middle, then settles into a 2 × 2 grid: Daily Journal (56.0), Subject Progress (57.1), Short Term Goals (58.1), My Habits (59.2, with "Wake up before 6 AM" done at 5:11 AM, "Updates from My Health") | `after-journal`, `after-subjects`, `after-goals`, `after-habits` (100 each · 3840 × 2400) | Panes gather | A tag with each page's name | A whoosh and a rising blip for each page |

Narration: R10 41.20, R11 44.00, R12 56.60. Music: B♭–C–Dm–F, the pulse with
sixteenth-note hi-hats and an FM arpeggio.

## Act V · Make knowledge last (60.8–78.2 s, frames 1824–2345)

Purpose: what keeps knowledge: spaced revision, mistakes, current affairs,
books, and how topics connect.

| Time (s) | On screen | Source | Camera | Type | Sound |
| --- | --- | --- | --- | --- | --- |
| 60.8–63.9 | The revision intervals drawn as a line: TODAY, DAY 1, 3, 7, 14, 30, 60, spaced by their logarithm. The intervals are the app's (`src/lib/revision.ts`) | The film's graphic | Iris 60.8–61.6; the line draws left to right (61.0–62.8) | REVISION AT GROWING GAPS (from 62.1); LEARN. (61.3, bottom row); act label V (61.1–74.3) | Seven rising blips (61.07–62.67), whoosh; the motif an octave up (61.2) |
| 63.2–67.4 | Revision: the queue; Recalled pressed (65.0) | `revision-recall` (192 · 3840 × 2400) | A pane slides in from the right with a 16° turn and leaves to the left | RETAIN. (64.5) | Whoosh, confirm (65.07) |
| 66.8–70.1 | Mistake Tracker: Reveal answer (68.87) | `mistakes-open` (170) | Slides through | — | Whoosh, tick (68.87) |
| 69.5–73.0 | Current Affairs: "A Supreme Court judgment on federalism" opened (71.17), with its source, tags, Prelims and Mains relevance and linked subject | `ca-open` (176) | Slides in, then closes in on the note (71.7) | CONNECT. (70.4) | Whoosh, swell (71.17); the motif (71.2) |
| 72.4–74.9 | Library: standard books with page progress | `books-build` (110) | Slides in, then shrinks and fades (74.2–74.9) | — | Whoosh (72.67) |
| 74.2–79.1 | Knowledge Graph: the app's own layout settling (at 1.8× until 76.4), then Polity & Governance in focus (76.4). The background turns to deep ink | `graph-settle` (272) | The pane tilts up from 24° and comes forward | KNOWLEDGE THAT STAYS. (75.5–78.4, violet gradient); act label V on dark (74.8–78.5) | Shimmer and three glass notes (74.47–75.47), impact (75.53), glass D6 and shimmer (76.4) |

Narration: R13 61.20, R14 64.00, R15 67.40, R16 70.30. Music: Dm–Am–B♭–F, with
more strings.

## Act VI · Turn effort into intelligence (78.2–97.8 s, frames 2346–2933)

Purpose: analysis in the Dark theme: mocks, consistency, a review, and Study
Coach suggestions that apply only after the student confirms.

| Time (s) | On screen | Source | Camera | Type | Sound |
| --- | --- | --- | --- | --- | --- |
| 78.2–82.3 | Mock Analytics in Dark: score and accuracy trends | `mocks-dark-build` (120 · 3840 × 2400) | Iris 78.2–79.0; the pane dissolves in, tilting from 22° to 2°, with a slow push | BEYOND THE SCORE. (79.1–81.6, bottom left); act label VI (78.5–95.9) | Impact (78.2), whoosh, six rising blips (79.07–79.9) |
| 81.9–85.5 | Lower on the page: marks lost to negative marking (82.0), accuracy by section | `mocks-dark-lower` (110) | The view moves down the page | — | Whoosh (82.07) |
| 85.1–88.9 | Study Heatmap: a year of days | `heatmap-dark-build` (130) | Pans across the year; the second half at 0.75× | — | A long whoosh (85.33) |
| 88.4–92.2 | Performance Review: Monthly chosen (89.37), the month's figures gathered | `review-dark` (216) | Closes in on the review (90.1) | — | Whoosh, impact (89.37) |
| 91.7–98.7 | Study Coach: Suggestions → Apply… (94.07) → "Apply these changes?" → Apply changes → "Changes applied" (96.2) | `coach-dark` (324) | Close on the suggestion, then the dialog; 1.2× until 94.1 | CLARITY CHANGES / EVERYTHING. (86 px, from 96.3) over a dimmed picture; out at 98.1 | Ticks (92.1, 94.07), swell, confirm (96.0), impact (96.27), shimmer |

Narration: R17 78.60, R18 81.60, R19 89.20. Music: Dm–B♭–Gm–A, building, with
claps, toms and the arpeggio; the strings at their fullest so far.

## Act VII · Designed around you (97.8–115.2 s, frames 2934–3455)

Purpose: the personal side: health, sleep and the diary, then themes, phones
and the everyday tools.

| Time (s) | On screen | Source | Camera | Type | Sound |
| --- | --- | --- | --- | --- | --- |
| 97.8–101.5 | My Health in Lavender, on the right of the picture | `health-build` (110 · 3840 × 2400) | Iris with a warm rim (97.8–98.7); the pane turned 10°, a slow push | YOUR PREPARATION. (98.7, left); act label VII (98.1–115.7) | Swell, shimmer; the motif resolving to F (98.4) |
| 101.0–102.5 | Sleep | `sleep-build` (100) | The same place | YOUR RHYTHM. (100.4) | — |
| 102.1–105.0 | Personal Diary: New entry, the title "Small wins" and a made-up line typed (1.55×), in a warm glow | `diary-write` (236) | Close on the editor | YOUR SPACE. (102.4, bold) | Nine soft key ticks (102.53–104.67) |
| 104.7–108.1 | Home through the real Appearance control: Lavender (104.9) → Light (105.13) → Dark (106.0) → Crimson Liquid Glass (106.9); the background follows | `theme-cycle` (192), the Appearance sheet transparent for this take; 1.75× | A pane in the centre, coming forward | A tag with the theme's name, top centre | A glass note and a whoosh on each switch (A5, D6, F6) |
| 107.5–112.1 | Crimson Liquid Glass: the dashboard scrolling | `dash-crimson-scroll` (170) | Dissolve (107.5–108.1); a push-in as a light crosses (107.9–109.5); then the pane moves left and back (109.4–110.4) | — | Shimmer (108.0) |
| 109.5–112.1 | Three phones rise: the responsive web app in Lavender, Crimson Liquid Glass and Dark, in generic frames | `ph-lav-scroll`, `ph-crimson-scroll`, `ph-dark-scroll` (170 each · 1170 × 2532) | Each phone rises in turn (109.5, 109.8, 110.1), tilted −4°, 0° and 4° | BEAUTIFULLY CONNECTED. (109.7–111.4, top) | Three whooshes, impact (109.67) |
| 111.5–116.1 | Five panes gather into a row: an interactive guide playing, Settings, Announcements ("Interactive walkthroughs are here"), Help & feedback, Daily Journal offline ("Offline — saved on this device") | `walkthrough-play` (248), `settings-build` (100), `announcements` (100), `help-feedback` (162), `offline-pill` (94) | Each arrives large, then settles into its place | Tags: Interactive guides, Settings, Announcements, Help & feedback, Works offline | A tick for each (111.6–114.0) |

Narration: R20 98.20, R21 100.90, R22 107.80; none over the five panes. Music:
F–C–B♭maj7–F, lighter and warmer; the motif resolves to F at 98.4 and rises a
minor third at 104.4.

## Act VIII · The final statement (115.2–132.0 s, frames 3456–3959)

Purpose: gather the app's surfaces into the mark and end on the campaign line
and the way in.

| Time (s) | On screen | Source | Camera | Type | Sound |
| --- | --- | --- | --- | --- | --- |
| 115.2–122.0 | Nine surfaces appear around the mark's node, joined to it by lines of light, and turn slowly on an ellipse: Home (Lavender), Roadmap year, Short Term Goals, Daily Journal, Revision, Mock Analytics (Dark), Study Heatmap (Dark), Knowledge Graph, Home on a phone | One held frame each of `dash-lav-build`, `roadmap-year`, `after-goals`, `after-journal`, `revision-recall`, `mocks-dark-build`, `heatmap-dark-build`, `graph-settle`, `ph-lav-dash` | Iris 115.2–116.0; slow orbit | PLAN WITH PURPOSE. (115.6), EXECUTE WITH DISCIPLINE. (117.2), STRENGTHEN WHAT YOU KNOW. (118.9), IMPROVE WITH CLARITY. (120.5, violet gradient). Each phrase lifts its two surfaces and dims the rest | Swell, shimmer; an impact on each phrase |
| 122.0–123.4 | The surfaces converge into the node and fade | — | The orbit closes | — | Riser (from 121.33) |
| 123.0–131.8 | The end card: the mark draws (123.0–124.2) and rises, with ripples spreading behind it. DoOrDie 2.0 (123.6). YOUR AMBITION. (124.8). ENGINEERED. (125.9). MAKE EVERY DAY COUNT. (127.2). itsdoordie.site and START FOR FREE (127.8) | The film's mark and type | — | Wordmark 112 px; lines 42 px; MAKE EVERY DAY COUNT. 25 px, widely spaced, lilac; a violet button | Impact and the sonic logo (123.0); the final F major chord (127.2) |
| 131.8–132.0 | Fade to black | — | — | — | The mix fades over its last 1.2 s |

Narration: R23 115.60, R24 117.20, R25 118.90, R26 120.50, R27 123.40, R28
124.80, R28E 125.90, R29 127.20. Each phrase and each end-card line appears as
its word is spoken. Music: B♭–C–Dm–Csus building, with the strings at their
fullest; then F (add 9) and B♭maj7, quiet, for the end card; then the F major
chord.

## Shot list

| # | Time (s) | Act | Shot | Source (frames · capture size) |
| --- | --- | --- | --- | --- |
| 1 | 0.0–10.0 | I | The desk before dawn, down to the ringed date | Blender desk (300 · 1600 × 900, upscaled, shown at 1920 × 1080) |
| 2 | 9.9–11.2 | II | The ring lights; the mark draws | Desk frame 300 and the film's mark |
| 3 | 11.0–15.7 | II | The Liquid Ripple start-up screen; DoOrDie 2.0 | `boot-lavender` (180 · 3840 × 2400) |
| 4 | 14.4–19.3 | II | Home builds in 3D; the countdown settles at 171 | `dash-lav-build` (150 · 3840 × 2400) |
| 5 | 18.5–22.2 | II | Home scrolls; YOUR ENTIRE PREPARATION. CONNECTED. | `dash-lav-scroll` (180 · 3840 × 2400) |
| 6 | 21.4–28.2 | III | The Roadmap, overview to week, in depth | `roadmap-overview` (120), `roadmap-year`, `roadmap-month`, `roadmap-week` (110 each) · 3840 × 2400 |
| 7 | 28.4–30.0 | III | JUST SAY WHAT YOU WANT TO ACHIEVE. | Type only |
| 8 | 29.3–35.6 | III | A goal from a sentence | `goal-intent` (305 · 4800 × 3000) |
| 9 | 35.3–39.9 | III | A habit from a sentence | `habit-intent` (312 · 4800 × 3000) |
| 10 | 39.5–41.5 | III | The goal and the habit side by side | `goal-intent`, `habit-intent` (last frames) |
| 11 | 40.8–46.8 | IV | Dock, wheel, Daily Capture, the first subject | `capture-flow` take frames 0–214 (670 · 4800 × 3000) |
| 12 | 46.5–56.4 | IV | Three subjects, the topic, the weekly target, the save, the toast | `capture-flow` take frames 331–669 |
| 13 | 55.9–61.5 | IV | What the save changed, on four pages | `after-journal`, `after-subjects`, `after-goals`, `after-habits` (100 each · 3840 × 2400) |
| 14 | 60.8–63.9 | V | The revision intervals | The film's graphic |
| 15 | 63.2–67.4 | V | Revision: Recalled | `revision-recall` (192 · 3840 × 2400) |
| 16 | 66.8–70.1 | V | Mistake Tracker: Reveal answer | `mistakes-open` (170 · 3840 × 2400) |
| 17 | 69.5–73.0 | V | A Current Affairs note | `ca-open` (176 · 3840 × 2400) |
| 18 | 72.4–74.9 | V | Library | `books-build` (110 · 3840 × 2400) |
| 19 | 74.2–79.1 | V | Knowledge Graph | `graph-settle` (272 · 3840 × 2400) |
| 20 | 78.2–82.3 | VI | Mock Analytics | `mocks-dark-build` (120 · 3840 × 2400) |
| 21 | 81.9–85.5 | VI | Marks lost to negative marking | `mocks-dark-lower` (110 · 3840 × 2400) |
| 22 | 85.1–88.9 | VI | Study Heatmap | `heatmap-dark-build` (130 · 3840 × 2400) |
| 23 | 88.4–92.2 | VI | Performance Review, monthly | `review-dark` (216 · 3840 × 2400) |
| 24 | 91.7–98.7 | VI | Study Coach: applied after confirming | `coach-dark` (324 · 3840 × 2400) |
| 25 | 97.8–101.5 | VII | My Health | `health-build` (110 · 3840 × 2400) |
| 26 | 101.0–102.5 | VII | Sleep | `sleep-build` (100 · 3840 × 2400) |
| 27 | 102.1–105.0 | VII | Personal Diary | `diary-write` (236 · 3840 × 2400) |
| 28 | 104.7–108.1 | VII | Four themes through Appearance | `theme-cycle` (192 · 3840 × 2400) |
| 29 | 107.5–112.1 | VII | Crimson Liquid Glass, close | `dash-crimson-scroll` (170 · 3840 × 2400) |
| 30 | 109.5–112.1 | VII | Three phones | `ph-lav-scroll`, `ph-crimson-scroll`, `ph-dark-scroll` (170 each · 1170 × 2532) |
| 31 | 111.5–116.1 | VII | Guide, Settings, Announcements, Help & feedback, offline | `walkthrough-play` (248), `settings-build` (100), `announcements` (100), `help-feedback` (162), `offline-pill` (94) · 3840 × 2400 |
| 32 | 115.2–123.4 | VIII | Nine surfaces in orbit; four phrases; convergence | Nine held frames (see Act VIII) |
| 33 | 123.0–132.0 | VIII | The end card | The film's mark and type |

## The 30-second commercial (`Revelation30`, 900 frames, 1920 × 1080)

Edited from the film's moments by `CUT30` in `src/revelation/films.tsx`: each
segment shows a stretch of the film starting at a given film frame.
Neighbouring segments overlap by 6 frames and dissolve. The commercial has its
own music and its own end card.

| # | Commercial frames | Commercial time (s) | Film frames | Film time (s) | Content |
| --- | --- | --- | --- | --- | --- |
| 1 | 0–86 | 0.00–2.87 | 64–150 | 2.13–5.00 | The desk: AMBITION. |
| 2 | 80–134 | 2.67–4.47 | 246–300 | 8.20–10.00 | Down onto the ringed date: DIRECTION. |
| 3 | 128–244 | 4.27–8.13 | 312–428 | 10.40–14.27 | The ring becomes the mark, the Liquid Ripple, DoOrDie 2.0 |
| 4 | 238–410 | 7.93–13.67 | 432–604 | 14.40–20.13 | The dashboard, the countdown, YOUR ENTIRE PREPARATION. CONNECTED. |
| 5 | 404–560 | 13.47–18.67 | 904–1060 | 30.13–35.33 | "Study 40 hours this week": typed, understood, created |
| 6 | 554–610 | 18.47–20.33 | 1254–1310 | 41.80–43.67 | The dock and the command wheel |
| 7 | 604–674 | 20.13–22.47 | 1596–1666 | 53.20–55.53 | One save and what it changed: ONE ACTION. CONNECTED PROGRESS. |
| 8 | 668–744 | 22.27–24.80 | 2352–2428 | 78.40–80.93 | Mock Analytics: BEYOND THE SCORE. |
| End | 730–900 | 24.33–30.00 | — | — | The end card on deep ink (fades in from 24.33): the mark 24.60, DoOrDie 2.0 25.00, YOUR AMBITION. 25.73, ENGINEERED. 26.47, MAKE EVERY DAY COUNT. 27.20, itsdoordie.site and START FOR FREE 27.73; fade to black from 29.80 |

Sound (`c30_spec` in `revelation_score.py`): the film's effects taken through
the same cut list, so each stays on its frame (the clock ticks are left out);
extra whooshes on five of the joins and an impact on the last; the motif at
8.0 s; music in five sections from 4.2 s; a riser into the end card (23.33), an
impact (24.60), the sonic logo (24.67) and the final chord (27.3).

Narration (`cues-c30.json`): R01 0.30, R04 4.55, R05 8.00, R08 13.70, R10 18.60,
R17 22.40, R28 25.80, R28E 26.60, R29 27.30. Times and captions:
[REVELATION_VOICEOVER.md](REVELATION_VOICEOVER.md).

## The 15-second vertical teaser (`RevelationVertical15`, 450 frames, 1080 × 1920)

Composed for 9:16 in `films.tsx`: the desk fills the tall frame, the screens
are phones, and the text is centred and set larger for a phone.

| Time (s) | Frames | On screen | Source | Type | Sound |
| --- | --- | --- | --- | --- | --- |
| 0.00–2.20 | 0–65 | The desk's last 66 frames, cropped to 9:16, holding on the ringed date | Desk frames 235–300 | DIRECTION. (110 px, deep ink) 0.53–2.07 | Clock ticks (0.0, 1.0) |
| 2.20–2.80 | 66–83 | The ring lights; the mark's node, stem and inner ring draw | The film's mark | — | Shimmer, glass note D6 |
| 2.80–5.47 | 84–163 | An iris from the ring onto the Liquid Ripple start-up screen; the mark shrinks onto it | `boot-lavender` | DoOrDie and 2.0 (120 px) 3.47–5.47 | Ripple swell, whoosh, sonic logo (3.73) |
| 5.00–8.20 | 150–246 | A phone slides in from the right: Home in Lavender | `ph-lav-dash` (110 · 1170 × 2532) | YOUR ENTIRE PREPARATION. (58 px, from 5.6) | Whoosh; the motif (5.0) |
| 8.00–10.20 | 240–306 | Home in Crimson Liquid Glass, scrolling (1.5×) | `ph-crimson-scroll` (170 · 1170 × 2532) | CONNECTED. (84 px, bold, from 8.33); out at 10.73 | Whoosh, impact (8.33) |
| 10.00–11.33 | 300–340 | Mock Analytics in Dark | `ph-dark-mocks` (100 · 1170 × 2532) | — | Whoosh, riser (10.0) |
| 10.67–15.00 | 320–449 | The end card, stacked for 9:16: the mark (11.00), DoOrDie 2.0 (11.33), YOUR AMBITION. (11.40), ENGINEERED. (12.20), MAKE EVERY DAY COUNT. (13.00), itsdoordie.site and START FOR FREE (13.33); fade from 14.80 | The film's mark and type | Wordmark 120 px; lines 50 px; button | Impact (11.0), sonic logo (11.07), final chord (13.0) |

Narration (`cues-v15.json`): R04 2.40, R05 5.10, R28 11.40, R28E 12.20, R29
13.00.
