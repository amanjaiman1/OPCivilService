# DoOrDie 2.0: storyboard

The film as edited in `src/revelation/scenes.tsx` (the eight acts) and
`src/revelation/films.tsx` (the cut-downs). This is version 2: 171.8 s, 5,154
frames at 30 fps. Acts I and II are the first version's. Acts III, IV and VII
are new. Acts V and VI are the first version's edit drawn 904 frames (30.13 s)
later, and Act VIII 1,194 frames (39.8 s) later (`SHIFT_V` and `SHIFT_VIII` in
`HeroFrame`), so their rows keep the first version's content at the new times.

Times are seconds of the film (frame ÷ 30), rounded to 0.1 s where they come
from frame numbers. Event times come from `src/revelation/timeline.json` and
from the take frames the edit maps to each film frame. Takes are named as in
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
| 14.4–19.3 | The real Home dashboard builds on a glass pane in 3D. Its split-flap countdown settles at 171 days (15.6) | `dash-lav-build` (150 · 3200 × 2000) | A second iris (14.4–15.7). The pane rises, comes towards the lens (16.6), then slides right and back (from 18.0) | — | Impact (14.53), the countdown's reels (14.6), whoosh; the piano motif (14.53) |
| 18.1–21.7 | The dashboard scrolls (dissolve 18.5–19.3) | `dash-lav-scroll` (180 · 3200 × 2000) | The pane holds on the right | YOUR ENTIRE / PREPARATION. (64 px, 18.1) / CONNECTED. (108 px, bold, 19.6); out at 21.7 | Whoosh (17.33), impact (19.33), blip |

Narration: R04 11.00, R05 14.60. Music: pads and strings (D minor ninth, B♭
major seventh) from 10.0, then Dm–B♭–F with a sub pulse from 14.4.

## Act III · Plan with purpose (21.4–48.2 s, frames 642–1445)

Purpose: planning. The Roadmap from its Journey to this week, next week planned
in the Planning Studio, then a goal and a habit created from a sentence.

| Time (s) | On screen | Source | Camera | Type | Sound |
| --- | --- | --- | --- | --- | --- |
| 21.4–24.4 | An iris into the Light theme: the Roadmap's Journey on a pane. Its road runs through this week (2 of 4 done), this month and this year, and "Your next step" reads "Continue this week's plan" | `horizon-journey` (184 · 4800 × 3000) | Iris 21.4–22.2; the pane tilts from 10° to 3° (to 23.3) as a light crosses it (22.0–24.0) | Act label III · PLAN WITH PURPOSE (21.7–48.5) | Whoosh (21.8); the motif (21.8) |
| 23.3–28.5 | Three plans, one behind the other: the year (Foundation year, month by month), My plans (18 plans) and this week (Polity and a full mock). As this week comes to the front, "Ten GS Paper II answers, timed" is ticked (25.6) and the plan reads 3 of 4 activities done | `horizon-year` (166 · 3200 × 2000), `horizon-plans` (100 · 3200 × 2000), `horizon-week` (158 · 4800 × 3000) | The camera travels in depth, one plane every 1,500 px; the planes come to the front at 24.4, 25.0 and 25.6 and fade out 27.8–28.5 | A VISION. (24.5) / A PLAN. (25.1) / A PURPOSE. (25.7, bold); out at 27.6 | A whoosh and a rising blip on each plane |
| 27.9–35.3 | Next week planned in the Planning Studio (it opens at 28.73). Direction: "How far ahead would you like to plan?", The next 7 days, Next week (7–13 Dec 2026). Intention: "What would you like to achieve?", the title "Ethics and a CSAT mock" typed (30.8–31.67). Actions: "What will you actually do?", "Ethics: two case studies a day" and "CSAT Mock 06, with analysis" typed (32.2–33.13). Review: "Here's your plan" (33.6). Finish planning (34.8); the Journey returns with the new plan under Recently updated as the shot dissolves | `horizon-studio` (621 · 4800 × 3000) | Inside the app, the full picture: the page, then close on the stepper and each step's fields, then the review. The take runs at 2.3× on average, at most 6× for a third of a second (33.13–33.47) | Tag "Planning Studio" (bottom right, 28.9–34.7) | A tick on each step (28.73–33.53), key ticks while it types (30.93–31.53, 32.27–33.0), blip (34.2), confirm on Finish planning (34.8) |
| 35.0–36.7 | Type alone, on the light aura | — | — | JUST SAY WHAT YOU WANT / TO ACHIEVE. (72 px, centred) | Swell (into 35.0) |
| 35.9–42.1 | Short Term Goals → New goal → the Goal Studio. "Study 40 hours this week" typed into "What would you like to achieve?" (37.53–39.93). INTENT's chips (Study hours, 40 hours, This week) and "Here's how we'll track it": Study hours ("Hours you log in Daily Journal"); 40 hours; This week, 30 Nov – 06 Dec. Finish & create goal (41.07). Back on the page, "Your focus right now" shows the new goal at 51%: 20.5 / 40 hours | `goal-intent` (338 · 4800 × 3000) | Inside the app: the whole page, close on the field, down to the tracking card and the Finish bar, then the page with the new goal. 2.3–2.5× for 1.1 s (39.93–41.07) | — | A key tick per character (37.53–39.83), three blips as INTENT reads it (37.93–38.8), confirm (41.07), glass A5 (41.27) |
| 41.8–46.5 | The Habit Studio, from My Habits' New habit. "Wake up before 6 AM" typed into "What would you like to do consistently?" (42.2–44.1). INTENT's chips (Wake up, 6:00 AM) and "Here's your habit": Wake up by 6:00 AM; Every day; Updates from My Health. Finish & build habit (45.2) | `habit-intent` (323 · 4800 × 3000) | Dissolve in (41.8–42.1); close on the field, then the habit card, then Today's Rhythm. 1.9–2.9× for 1.1 s (44.1–45.2) | — | Key ticks (42.2–44.0), blips (42.6, 43.07), confirm (45.2) |
| 46.1–48.2 | The new goal and the new habit side by side: "Your focus right now" at 51% for "Study 40 hours this week" ("Synced"), and Today's Rhythm with "Wake up before 6 AM" done at 5:11 AM, read from My Health ("Done automatically") | `goal-intent` and `habit-intent`, last frames | Two panes angled towards each other | Tags: Short Term Goals (46.5), My Habits (46.6) | Whoosh (46.2) |

Narration: R06 21.80, R07 28.90, R08 35.80, R09 45.20. Music: F–C–Dm–B♭ with a
pulse, kick and hi-hats.

## Act IV · Execute without friction (48.2–90.9 s, frames 1446–2727)

Purpose: one Daily Capture save from the Crown and what it updates elsewhere,
then Focus Mode and typed Echo from the same wheel.

| Time (s) | On screen | Source | Camera | Type | Sound |
| --- | --- | --- | --- | --- | --- |
| 48.2–49.6 | An iris onto the Light dashboard ("Nothing logged yet") | `capture-flow` (700 · 4800 × 3000), one continuous take | Iris 48.2–49.0; down to the dock | Act label IV · EXECUTE WITHOUT FRICTION (48.5–69.7, then on dark 69.9–91.3) | Whoosh (48.6); the motif (48.4) |
| 49.6–51.9 | The Crown pressed (49.6); the command wheel opens (49.8): Echo, Focus and Help around Daily Capture at its centre. The pointer moves to Daily Capture | `capture-flow` | Close on the dock and the wheel | — | Tick, shimmer (49.6), tick (51.6) |
| 51.9–54.2 | Daily Capture opens (51.93): "Thursday, 3 December 2026 · Today". Polity & Governance, 2.5 h | `capture-flow`, at 1.5× from 51.93 | Follows the form's left column | — | Ticks, key ticks |
| 53.9–56.9 | A dissolve (53.87–54.2) moves on to all three subjects filled: Polity & Governance 2.5 h, Economy 2 h, Sociology (Optional) 2 h (6h 30m, 81% of the 8 h target). The topic: Polity's list, "Parliam" typed, Parliament chosen from the syllabus (54.9–56.3) | `capture-flow` | Across to Topics completed | — | Seven key ticks, blip, confirm (56.17) |
| 56.9–59.8 | Down to "Your weekly targets" (Polity and a full mock · 30 Nov – 6 Dec 2026). "Complete Parliament" (Objective · Due this day · Matches a topic you logged): "Yes, mark it done" (58.07). Save All Changes (59.67); the dialog closes | `capture-flow` | Down to the targets, then the save button | — | Whoosh (56.8), tick and blip (57.8), tick (58.17), confirm (59.7) |
| 59.8–61.9 | The Crown closes its ring (from 59.97) and its nameplate reads "Logged" (61.2) | `capture-flow` | Close on the Crown | Tag "The Crown" (60.5–61.3) | Three blips (59.9–60.23), shimmer (60.0), glass F6 (60.4), blip (60.73) |
| 61.9–64.7 | The app's toast: "03 Dec 2026 saved", "Daily study: 6.5 h of 6 h · completed", "Study 40 hours this week: 20.5 → 27 of 40 hours", "Bring Polity to 80% mastery: 56% → 60% (target 80%)" | `capture-flow` | To the toast at the bottom right (62.07) | ONE ACTION. (61.9) / CONNECTED / PROGRESS. (62.9, bold), 78 px, over a soft wash on the left; out at 64.0 | Impacts (61.93, 62.87), glass note F6 (62.93) |
| 64.1–69.9 | Four pages after the save. Each arrives large in the middle, then settles into a 2 × 2 grid: Daily Journal (64.27: today, 6h 30m, "Parliament and its committees, with notes"), Subject Progress (65.33), Short Term Goals (66.4: "Your focus right now", On track, 27 / 40 hours, 68%), My Habits (67.47: Today's Rhythm, 3 of 6 done) | `after-journal` (100), `after-subjects` (100), `after-goals` (115), `after-habits` (124) · 3200 × 2000 | Panes gather; the grid leaves 69.2–69.9 | A tag with each page's name | A whoosh and a rising blip for each page |
| 69.4–79.7 | Focus Mode, from the same wheel, on a dark glass stage. The wheel's Focus (69.8). Choose: "Make this moment count. How would you like to study?" with four cards (Quick focus, Deep concentration, Set my own time, Study freely); Set my own time, 45 min, Polity & Governance; Start focusing (72.4). Focus: FOCUSING, "Countdown · 45 min", the 45 minutes as a time-lapse (73.33–75.53) to TIME'S UP and "Your planned time is complete."; Finish session (76.73). Accomplish (77.4): "Another step forward.", 45 minutes focused, "Add this study time to your Daily Journal?" (Polity & Governance today, 2 h 30 min → 3 h 15 min). Add 45 min to Journal (78.33): "In your journal · verified in the cloud" | `focus-flow` (603 · 3840 × 2400), Dark theme, at up to 2.8× | Inside the panel: the setup, close on the clock, then the summary | Tags: Focus Mode (top right, 70.7–79.3); "45 minutes, as a time-lapse" (bottom right, 73.5–75.5) | Whoosh, a tick on each choice (69.8–72.4), a riser and soft clock ticks through the time-lapse (73.33–74.73), glass A5 (75.53), tick (76.73), shimmer (77.4), confirm (78.33), blip (79.0) |
| 79.3–91.7 | Echo, typed, on the same stage. The wheel's Echo (79.67). Tell: "What did you accomplish?" One sentence typed (80.33–82.27): "Today I studied two more hours of Polity, revised Fundamental Rights, drank another litre of water and read thirty more pages of Indian Economy." Review changes (82.93). Review: Echo asks first, "Allow Echo to prepare this health entry?" (83.93), and Allow health readings is pressed (84.6). "Here's what I'll update: 4 changes · Daily Journal, My Health, Library" (85.33): 2 more hours of Polity & Governance (3 h 15 min → 5 h 15 min, after Focus Mode's 45 minutes), a revision of Fundamental Rights, water to 3.1 L, Indian Economy to page 501. "Confirm and save 4 changes" (87.2). Done: "Your progress is recorded. 4 changes verified in your account" (87.67), held to the end of the act | `echo-flow` (608 · 3840 × 2400), Dark theme, at up to 3.25× | Close on the box, the permission, the changes and the outcome | Tag "Echo · typed" (top right, 79.9–90.7) | Whoosh, tick, shimmer (79.33–80.0); a key tick every two frames while it types (80.33–82.2); tick, swell (82.93); tick (84.6); whoosh (85.33); four blips, one per change (85.67–86.47); confirm (87.2); glass D6 and shimmer (87.67) |

Narration: R10 48.60, R11 51.40, R12 64.60, R11F 71.00, R11E 80.10. Music:
B♭–C–Dm–F (48.2–69.4), the pulse with sixteenth-note hi-hats and an FM
arpeggio; then Dm–B♭–F–C (69.4–90.93), building, with more strings, under Focus
Mode and Echo.

## Act V · Make knowledge last (90.9–108.3 s, frames 2728–3249)

The first version's Act V, 904 frames later. Purpose: what keeps knowledge:
spaced revision, mistakes, current affairs, books, and how topics connect.

| Time (s) | On screen | Source | Camera | Type | Sound |
| --- | --- | --- | --- | --- | --- |
| 90.9–94.0 | The revision intervals drawn as a line: TODAY, DAY 1, 3, 7, 14, 30, 60, spaced by their logarithm. The intervals are the app's (`src/lib/revision.ts`) | The film's graphic | Iris 90.9–91.7; the line draws left to right (91.1–92.9) | REVISION AT GROWING GAPS (from 92.3); LEARN. (91.4, bottom row); act label V (91.2–104.5) | Seven rising blips (91.2–92.8), whoosh; the motif an octave up (91.33) |
| 93.3–97.5 | Revision: the queue; Recalled pressed (95.13) | `revision-recall` (192 · 3200 × 2000) | A pane slides in from the right with a 16° turn and leaves to the left | RETAIN. (94.6) | Whoosh, confirm (95.2) |
| 96.9–100.3 | Mistake Tracker: Reveal answer (99.0) | `mistakes-open` (170 · 3200 × 2000) | Slides through | — | Whoosh, tick (99.0) |
| 99.7–103.1 | Current Affairs: "A Supreme Court judgment on federalism" opened (101.3), with its source, tags, Prelims and Mains relevance and linked subject | `ca-open` (176 · 3200 × 2000) | Slides in, then closes in on the note (101.87) | CONNECT. (100.53) | Whoosh, swell (101.3); the motif (101.33) |
| 102.5–105.1 | Library: standard books with page progress | `books-build` (110 · 3200 × 2000) | Slides in, then shrinks and fades (104.33–105.07) | — | Whoosh (102.8) |
| 104.3–109.2 | Knowledge Graph: the app's own layout settling (at 1.8× until 106.53), then Polity & Governance in focus (106.53). The background turns to deep ink | `graph-settle` (272 · 3200 × 2000) | The pane tilts up from 24° and comes forward | KNOWLEDGE THAT STAYS. (105.67–108.53, violet gradient); act label V on dark (104.93–108.67) | Shimmer and three glass notes (104.6–105.6), impact (105.67), glass D6 and shimmer (106.53) |

Narration: R13 91.33, R14 94.13, R15 97.53, R16 100.43. Music: Dm–Am–B♭–F, with
more strings.

## Act VI · Turn effort into intelligence (108.3–127.9 s, frames 3250–3837)

The first version's Act VI, 904 frames later. Purpose: analysis in the Dark
theme: mocks, consistency, a review, and Study Coach suggestions that apply only
after the student confirms.

| Time (s) | On screen | Source | Camera | Type | Sound |
| --- | --- | --- | --- | --- | --- |
| 108.3–112.5 | Mock Analytics in Dark: score and accuracy trends | `mocks-dark-build` (120 · 3200 × 2000) | Iris 108.33–109.13; the pane dissolves in, tilting from 22° to 2°, with a slow push | BEYOND THE SCORE. (109.2–111.73, bottom left); act label VI (108.6–126.07) | Impact (108.33), whoosh, six rising blips (109.2–110.03) |
| 112.0–115.7 | Lower on the page: marks lost to negative marking (112.13), accuracy by section | `mocks-dark-lower` (110 · 3200 × 2000) | The view moves down the page | — | Whoosh (112.2) |
| 115.2–119.1 | Study Heatmap: a year of days | `heatmap-dark-build` (130 · 3200 × 2000) | Pans across the year; the second half at 0.75× | — | A long whoosh (115.47) |
| 118.5–122.3 | Performance Review: Monthly chosen (119.5), the month's figures gathered | `review-dark` (216 · 3200 × 2000) | Closes in on the review (120.2) | — | Whoosh, impact (119.5) |
| 121.8–128.9 | Study Coach: Suggestions → Apply… (124.2) → "Apply these changes?" → Apply changes → "Changes applied" (126.33) | `coach-dark` (324 · 3200 × 2000) | Close on the suggestion, then the dialog; 1.2× until 124.2 | CLARITY CHANGES / EVERYTHING. (86 px, from 126.4) over a dimmed picture; out at 128.27 | Ticks (122.23, 124.2), swell, confirm (126.13), impact (126.4), shimmer |

Narration: R17 108.73, R18 111.73, R19 119.33. Music: Dm–B♭–Gm–A, building, with
claps, toms and the arpeggio; the strings at their fullest so far.

## Act VII · Designed around you (127.9–155.0 s, frames 3838–4649)

Purpose: the personal side (habits, health, sleep and the diary), then themes,
phones and the everyday tools.

| Time (s) | On screen | Source | Camera | Type | Sound |
| --- | --- | --- | --- | --- | --- |
| 127.9–131.0 | My Habits in Light, on the right of the picture: Today's Rhythm, two check-ins (Read the newspaper, Answer writing); the ring goes from 3 of 6 to 5 of 6 done | `habit-check` (254 · 3200 × 2000), at 2× | Iris with a warm rim (127.9–128.8); the pane turned 10°, a slow push | YOUR RHYTHM. (129.0, left); act label VII (128.2–155.0) | Swell, shimmer; a tick and a blip on each check-in (128.3, 129.9); the motif resolving to F (128.33) |
| 130.5–133.0 | A habit's Journey: Read the newspaper, checked off by you every day, 22 days in a row. Previous month (130.83) shows November 2026 on the Rhythm Calendar | `habit-journey` (174 · 3200 × 2000) | The same place | — | Tick (130.83) |
| 132.5–134.9 | My Health in Lavender | `health-build` (110 · 3200 × 2000) | The same place | YOUR WELL-BEING. (133.0) | — |
| 134.4–135.9 | Sleep | `sleep-build` (100 · 3200 × 2000) | The same place | — | — |
| 135.4–137.9 | The dock's Personal note (135.57) opens the Personal Diary: "A little space for yourself.", the drawn notebook, Write a new entry, and the entries | `diary-note` (172 · 3200 × 2000) | From the whole page to the library | YOUR SPACE. (136.1, bold) | Tick (135.57), paper (135.73) |
| 137.4–140.1 | A new entry on the writing page, already written: "Up before six" (Thursday, 3 December 2026), its save state going from "Waiting to sync" to "Synced". Finish (138.67) returns to the library, where the entry is marked with a ring and a check | `diary-write` (429 · 3200 × 2000), at up to 2.9×, in a warm glow | Close on the page, then the library | — | Six soft key ticks (137.47–138.13), confirm (138.67), blip (139.07) |
| 139.9–143.2 | Home through the real Appearance control: Lavender (140.03) → Light (140.27) → Dark (141.13) → Crimson Liquid Glass (142.03); the background follows | `theme-cycle` (192 · 3200 × 2000), the Appearance sheet transparent for this take; 1.75× | A pane in the centre, coming forward | A tag with the theme's name, top centre | A glass note and a whoosh on each switch (A5, D6, F6) |
| 142.7–147.2 | Crimson Liquid Glass: the dashboard scrolling | `dash-crimson-scroll` (170 · 3200 × 2000) | Dissolve (142.67–143.2); a push-in as a light crosses (142.67–144.8); then the pane moves left and back (144.53–145.53) | — | Shimmer (143.13) |
| 144.7–147.2 | Three phones rise: the responsive web app in Lavender, Crimson Liquid Glass and Dark, in generic frames | `ph-lav-scroll`, `ph-crimson-scroll`, `ph-dark-scroll` (170 each · 1170 × 2532) | Each phone rises in turn (144.67, 144.93, 145.2), tilted −4°, 0° and 4° | BEAUTIFULLY CONNECTED. (144.8–146.5, top) | Three whooshes, impact (144.8) |
| 146.7–151.2 | Five panes gather into a row: search (⌘K, "sleep" typed, My Health and Sleep found), Notifications ("Needs attention"), the account menu ("Synced", all preparation data up to date), Settings → Data & privacy, and Daily Journal offline ("Offline — saved on this device") | `palette` (108), `notifications` (130), `account-sync` (130), `settings-data` (100), `offline-pill` (94) · 3200 × 2000 | Each arrives large, then settles into its place | Tags: Search every page, Notifications, Synced, Data & privacy, Works offline | A tick for each (146.73–149.33) |
| 150.7–155.2 | A second row: an interactive guide playing (Short Term Goals, "One sentence is enough"), Announcements ("Interactive walkthroughs are here"), Help & feedback (opened from the wheel's Help), a goal achieved ("You did it." on "Finish the Ethics case-study module") and the public home page's cookie banner ("Cookies on DoOrDie"; Reject all is pressed) | `walkthrough-play` (248), `announcements` (100), `help-feedback` (162), `goal-complete` (246) · 3200 × 2000; `site-consent` (172 · 3840 × 2400) | As above | Tags: Interactive guides, Announcements, Help & feedback, Goals achieved, Cookie choices | A tick for each (150.67–153.07) |

Narration: R20 128.33, R21 131.67, R22 142.33, R22W 147.00; none over the
second row. Music: F–C–B♭maj7–F, lighter and warmer; the motif resolves to F at
128.33 and rises a minor third at 136.1.

## Act VIII · The final statement (155.0–171.8 s, frames 4650–5153)

The first version's Act VIII, 1,194 frames later, with eleven surfaces in the
orbit instead of nine. Purpose: gather the app's surfaces into the mark and end
on the campaign line and the way in.

| Time (s) | On screen | Source | Camera | Type | Sound |
| --- | --- | --- | --- | --- | --- |
| 155.0–161.8 | Eleven surfaces appear around the mark's node, joined to it by lines of light, and turn slowly on an ellipse: Home (Lavender), the Roadmap's Journey, Short Term Goals, Daily Journal, Focus Mode's countdown, Revision, Mock Analytics (Dark), Echo's Done screen, Study Heatmap (Dark), Knowledge Graph, the Crown's wheel on a phone | One held frame (the last) of each of `dash-lav-build`, `horizon-journey`, `after-goals`, `after-journal`, `focus-flow`, `revision-recall`, `mocks-dark-build`, `echo-flow`, `heatmap-dark-build`, `graph-settle`, `ph-lav-wheel` | Iris 155.0–155.8; slow orbit | PLAN WITH PURPOSE. (155.4), EXECUTE WITH DISCIPLINE. (157.0), STRENGTHEN WHAT YOU KNOW. (158.7), IMPROVE WITH CLARITY. (160.3, violet gradient). Each phrase lifts its surfaces and dims the rest: PLAN the Journey and Short Term Goals; EXECUTE Home, Daily Journal, Focus Mode and Echo; STRENGTHEN Revision and the Knowledge Graph; IMPROVE Mock Analytics and the Study Heatmap. The phone stays lit | Swell, shimmer; an impact on each phrase |
| 161.8–163.2 | The surfaces converge into the node and fade | — | The orbit closes | — | Riser (from 161.13) |
| 162.8–171.6 | The end card: the mark draws (162.8–164.0) and rises, with ripples spreading behind it. DoOrDie 2.0 (163.4). YOUR AMBITION. (164.6). ENGINEERED. (165.7). MAKE EVERY DAY COUNT. (167.0). itsdoordie.site and START FOR FREE (167.6) | The film's mark and type | — | Wordmark 112 px; lines 42 px; MAKE EVERY DAY COUNT. 25 px, widely spaced, lilac; a violet button | Impact and the sonic logo (162.8); the final F major chord (167.0) |
| 171.6–171.8 | Fade to black | — | — | — | The mix fades over its last 1.2 s |

Narration: R23 155.40, R24 157.00, R25 158.70, R26 160.30, R27 163.20, R28
164.60, R28E 165.70, R29 167.00. Each phrase and each end-card line appears as
its word is spoken. Music: B♭–C–Dm–Csus building, with the strings at their
fullest; then F (add 9) and B♭maj7, quiet, for the end card; then the F major
chord.

## Shot list

| # | Time (s) | Act | Shot | Source (frames · capture size) |
| --- | --- | --- | --- | --- |
| 1 | 0.0–10.0 | I | The desk before dawn, down to the ringed date | Blender desk (300 · 1600 × 900, upscaled, shown at 1920 × 1080) |
| 2 | 9.9–11.2 | II | The ring lights; the mark draws | Desk frame 300 and the film's mark |
| 3 | 11.0–15.7 | II | The Liquid Ripple start-up screen; DoOrDie 2.0 | `boot-lavender` (180 · 3840 × 2400) |
| 4 | 14.4–19.3 | II | Home builds in 3D; the countdown settles at 171 | `dash-lav-build` (150 · 3200 × 2000) |
| 5 | 18.5–22.2 | II | Home scrolls; YOUR ENTIRE PREPARATION. CONNECTED. | `dash-lav-scroll` (180 · 3200 × 2000) |
| 6 | 21.4–24.4 | III | The Roadmap's Journey | `horizon-journey` (184 · 4800 × 3000) |
| 7 | 23.3–28.5 | III | The year, My plans and this week, in depth; an activity ticked | `horizon-year` (166 · 3200 × 2000), `horizon-plans` (100 · 3200 × 2000), `horizon-week` (158 · 4800 × 3000) |
| 8 | 27.9–35.3 | III | Next week in the Planning Studio | `horizon-studio` (621 · 4800 × 3000) |
| 9 | 35.0–36.7 | III | JUST SAY WHAT YOU WANT TO ACHIEVE. | Type only |
| 10 | 35.9–42.1 | III | A goal from a sentence, in the Goal Studio | `goal-intent` (338 · 4800 × 3000) |
| 11 | 41.8–46.5 | III | A habit from a sentence, in the Habit Studio | `habit-intent` (323 · 4800 × 3000) |
| 12 | 46.1–48.2 | III | The goal and the habit side by side | `goal-intent`, `habit-intent` (last frames) |
| 13 | 48.2–54.2 | IV | The Crown, its wheel, Daily Capture, the first subject | `capture-flow` take frames 0–214 (700 · 4800 × 3000) |
| 14 | 53.9–64.7 | IV | Three subjects, the topic, the weekly target, the save, "Logged", the toast | `capture-flow` take frames 331–669 |
| 15 | 64.1–69.9 | IV | What the save changed, on four pages | `after-journal` (100), `after-subjects` (100), `after-goals` (115), `after-habits` (124) · 3200 × 2000 |
| 16 | 69.4–79.7 | IV | Focus Mode: Choose, Focus, Accomplish | `focus-flow` (603 · 3840 × 2400) |
| 17 | 79.3–91.7 | IV | Echo, typed: Tell, Review, Done | `echo-flow` (608 · 3840 × 2400) |
| 18 | 90.9–94.0 | V | The revision intervals | The film's graphic |
| 19 | 93.3–97.5 | V | Revision: Recalled | `revision-recall` (192 · 3200 × 2000) |
| 20 | 96.9–100.3 | V | Mistake Tracker: Reveal answer | `mistakes-open` (170 · 3200 × 2000) |
| 21 | 99.7–103.1 | V | A Current Affairs note | `ca-open` (176 · 3200 × 2000) |
| 22 | 102.5–105.1 | V | Library | `books-build` (110 · 3200 × 2000) |
| 23 | 104.3–109.2 | V | Knowledge Graph | `graph-settle` (272 · 3200 × 2000) |
| 24 | 108.3–112.5 | VI | Mock Analytics | `mocks-dark-build` (120 · 3200 × 2000) |
| 25 | 112.0–115.7 | VI | Marks lost to negative marking | `mocks-dark-lower` (110 · 3200 × 2000) |
| 26 | 115.2–119.1 | VI | Study Heatmap | `heatmap-dark-build` (130 · 3200 × 2000) |
| 27 | 118.5–122.3 | VI | Performance Review, monthly | `review-dark` (216 · 3200 × 2000) |
| 28 | 121.8–128.9 | VI | Study Coach: applied after confirming | `coach-dark` (324 · 3200 × 2000) |
| 29 | 127.9–131.0 | VII | My Habits: two check-ins | `habit-check` (254 · 3200 × 2000) |
| 30 | 130.5–133.0 | VII | A habit's Journey and the Rhythm Calendar | `habit-journey` (174 · 3200 × 2000) |
| 31 | 132.5–134.9 | VII | My Health | `health-build` (110 · 3200 × 2000) |
| 32 | 134.4–135.9 | VII | Sleep | `sleep-build` (100 · 3200 × 2000) |
| 33 | 135.4–137.9 | VII | The dock's Personal note opens the diary | `diary-note` (172 · 3200 × 2000) |
| 34 | 137.4–140.1 | VII | A diary entry finished | `diary-write` (429 · 3200 × 2000) |
| 35 | 139.9–143.2 | VII | Four themes through Appearance | `theme-cycle` (192 · 3200 × 2000) |
| 36 | 142.7–147.2 | VII | Crimson Liquid Glass, close | `dash-crimson-scroll` (170 · 3200 × 2000) |
| 37 | 144.7–147.2 | VII | Three phones | `ph-lav-scroll`, `ph-crimson-scroll`, `ph-dark-scroll` (170 each · 1170 × 2532) |
| 38 | 146.7–151.2 | VII | Search, notifications, Synced, Data & privacy, offline | `palette` (108), `notifications` (130), `account-sync` (130), `settings-data` (100), `offline-pill` (94) · 3200 × 2000 |
| 39 | 150.7–155.2 | VII | Guide, announcements, help, a goal achieved, cookie choices | `walkthrough-play` (248), `announcements` (100), `help-feedback` (162), `goal-complete` (246) · 3200 × 2000; `site-consent` (172 · 3840 × 2400) |
| 40 | 155.0–163.2 | VIII | Eleven surfaces in orbit; four phrases; convergence | Eleven held frames (see Act VIII) |
| 41 | 162.8–171.8 | VIII | The end card | The film's mark and type |

Filmed and not used anywhere: `goals-space` (194), `horizon-review` (147),
`run-build` (90), `screen-build` (90), `settings-build` (100), `site-tools` (110)
and `ph-dark-mocks` (100). `ph-lav-dash` is used only in the vertical teaser, and
`dash-crimson-build` only in thumbnail C.

## The 30-second commercial (`Revelation30`, 900 frames, 1920 × 1080)

Edited from the film's moments by `CUT30` in `src/revelation/films.tsx`: each
segment shows a stretch of the film starting at a given film frame.
Neighbouring segments overlap by 6 frames and dissolve. The commercial has its
own music and its own end card. It keeps the first version's structure; segments
5 to 8 now start at the version-2 frames of the same moments.

| # | Commercial frames | Commercial time (s) | Film frames | Film time (s) | Content |
| --- | --- | --- | --- | --- | --- |
| 1 | 0–86 | 0.00–2.87 | 64–150 | 2.13–5.00 | The desk: AMBITION. |
| 2 | 80–134 | 2.67–4.47 | 246–300 | 8.20–10.00 | Down onto the ringed date: DIRECTION. |
| 3 | 128–244 | 4.27–8.13 | 312–428 | 10.40–14.27 | The ring becomes the mark, the Liquid Ripple, DoOrDie 2.0 |
| 4 | 238–410 | 7.93–13.67 | 432–604 | 14.40–20.13 | The dashboard, the countdown, YOUR ENTIRE PREPARATION. CONNECTED. |
| 5 | 404–560 | 13.47–18.67 | 1100–1256 | 36.67–41.87 | "Study 40 hours this week": typed, understood, then Finish & create goal in the Goal Studio |
| 6 | 554–610 | 18.47–20.33 | 1476–1532 | 49.20–51.07 | The Crown and its command wheel: Echo, Focus and Help around Daily Capture |
| 7 | 604–674 | 20.13–22.47 | 1848–1918 | 61.60–63.93 | One save and what it changed: the Crown reading Logged, then the toast. ONE ACTION. CONNECTED PROGRESS. |
| 8 | 668–744 | 22.27–24.80 | 3256–3332 | 108.53–111.07 | Mock Analytics: BEYOND THE SCORE. |
| End | 714–900 | 23.80–30.00 | — | — | The end card on deep ink (fades in 23.80–24.20): the mark 24.07, DoOrDie 2.0 24.47, YOUR AMBITION. 25.73, ENGINEERED. 26.53, MAKE EVERY DAY COUNT. 27.20, itsdoordie.site and START FOR FREE 27.47; fade to black from 29.80 |

Sound (`c30_spec` in `revelation_score.py`): the film's effects taken through
the same cut list, so each stays on its frame (the clock ticks are left out);
extra whooshes on five of the joins (2.67, 4.27, 13.47, 18.47, 20.13) and an
impact on the last (22.27); the motif at 8.0 s; music in five sections from
4.2 s; a riser into the end card (from 22.80), an impact (24.07), the sonic logo
(24.13) and the final chord (27.3).

Narration (`cues-c30.json`): R01 0.30, R04 4.55, R05 8.00, R08 13.70, R10 18.60,
R17 22.40, R28 25.80, R28E 26.60, R29 27.30. Times and captions:
[REVELATION_VOICEOVER.md](REVELATION_VOICEOVER.md).

## The 15-second vertical teaser (`RevelationVertical15`, 450 frames, 1080 × 1920)

Composed for 9:16 in `films.tsx`: the desk fills the tall frame, the screens
are phones, and the text is centred and set larger for a phone. It keeps the
first version's structure; the third phone now shows the Crown's wheel instead
of Mock Analytics.

| Time (s) | Frames | On screen | Source | Type | Sound |
| --- | --- | --- | --- | --- | --- |
| 0.00–2.20 | 0–65 | The desk's last 66 frames, cropped to 9:16, holding on the ringed date | Desk frames 235–300 | DIRECTION. (110 px, deep ink) 0.53–2.07 | Clock ticks (0.0, 1.0); piano D4 (0.2) and A4 (1.4) |
| 2.20–2.80 | 66–83 | The ring lights; the mark's node, stem and inner ring draw | The film's mark | — | Shimmer (2.20), glass note D6 (2.27) |
| 2.80–5.47 | 84–163 | An iris from the ring onto the Liquid Ripple start-up screen (2.80–4.00); the mark shrinks onto it | `boot-lavender` (180 · 3840 × 2400) | DoOrDie and 2.0 (120 px) 3.47–5.47 | Ripple swell (3.20), whoosh (3.33), sonic logo (3.73) |
| 5.00–8.00 | 150–240 | A phone slides in from the right: Home in Lavender | `ph-lav-dash` (110 · 1170 × 2532) | YOUR ENTIRE PREPARATION. (58 px, from 5.60) | Whoosh (5.00); the motif (5.00) |
| 7.53–9.80 | 226–294 | Home in Crimson Liquid Glass, scrolling (1.67×) | `ph-crimson-scroll` (170 · 1170 × 2532) | CONNECTED. (84 px, bold, from 7.87); both lines out at 10.00 | Whoosh (7.53), impact (7.87) |
| 9.33–10.67 | 280–320 | The Crown on a phone, pressed: the wheel rises from the orb with Echo, Focus and Help | `ph-lav-wheel` (120 · 1170 × 2532) | — | Whoosh (9.33), riser (from 9.20) |
| 9.87–15.00 | 296–449 | The end card, stacked for 9:16 (fades in 9.87–10.33): the mark (10.20), DoOrDie 2.0 (10.53), YOUR AMBITION. (11.40), ENGINEERED. (12.20), MAKE EVERY DAY COUNT. (12.80), itsdoordie.site and START FOR FREE (13.00); fade from 14.80 | The film's mark and type | Wordmark 120 px; lines 50 px; button | Impact (10.20), sonic logo (10.27), final chord (13.00) |

Narration (`cues-v15.json`): R04 2.40, R05 5.10, R28 11.40, R28E 12.20, R29
13.00. Music (`v15_spec`): a drone to 3.6 s, then Dm9 (3.0–5.0), B♭–C–Dm
(5.0–10.2) and F (add 9) (10.2–13.0) before the final chord.
