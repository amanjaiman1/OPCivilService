# DoOrDie 2.0: feature coverage

What the film shows, checked against the app's code and documents in this
branch. Release status comes from `src/lib/features.ts`, which grants every
feature to every account, and `src/content/product-status.ts`, which lists 17
modules, all "available". User benefits are the app's own summaries where it
has one. Times are seconds of the film; takes are in `src/revelation/footage.json`.
Narration IDs are in [REVELATION_VOICEOVER.md](REVELATION_VOICEOVER.md).

Every figure on screen was computed by the app from the made-up account.

## Coverage matrix

| Feature | User benefit | Release status | What was filmed (take) | Scene and time | Narration | On screen | Restrictions or qualifications |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Home dashboard | The state of your preparation on one screen | Available (module "Home") | `dash-lav-build`, `dash-lav-scroll` (Lavender); `capture-flow` opens on it (Light) | II 14.4–22.2; IV 40.8; VIII orbit; thumbnail A | R05 | YOUR ENTIRE PREPARATION. CONNECTED. | The made-up account's figures |
| Exam countdown | Days to the exam at a glance | Available (part of Home) | `dash-lav-build`: the split-flap settles at 171 days | II 15.6 | R05 (not named) | — | The date is the demo account's, 23 May 2027 (171 days from 3 December 2026) |
| Roadmap (year, month, week) | Yearly, monthly and weekly plans you write yourself | Available | `roadmap-overview`, `roadmap-year`, `roadmap-month`, `roadmap-week` | III 21.4–28.2; VIII orbit | R06, R07 | A VISION. A PLAN. A PURPOSE.; PLAN WITH PURPOSE. | The plans are the demo account's |
| Short Term Goals | Goals that measure themselves from your records | Available | `goal-intent`; `after-goals` | III 29.3–35.6, 39.5; IV 58.1; VIII orbit | R08 | Tag "Short Term Goals" | — |
| Project INTENT (goal) | Say the goal in a sentence; the app sets up how it is measured | Available (in Short Term Goals; `docs/intent/FINAL_REPORT.md`) | `goal-intent`: "Study 40 hours this week" typed, the preview "20.5 of 40 hours so far this week (51%)", Create goal | III 29.3–35.6 (typed 31.07–33.47, created 34.67) | R08 ("in your own words") | JUST SAY WHAT YOU WANT TO ACHIEVE. | Fixed rules (regular expressions), run locally, no model: not AI. Played at 2× for 1.0 s |
| My Habits | Habits that fill in from what you log, and ones you tick off | Available | `habit-intent`; `after-habits` (3 of 5 done today) | III 35.3–39.9, 40.0; IV 59.2 | R08; R21 | Tag "My Habits" | — |
| Project INTENT (habit) | Say the habit in a sentence; it checks itself from your records | Available (in My Habits) | `habit-intent`: "Wake up before 6 AM" typed, Create habit; `after-habits`: done at 5:11 AM, "Updates from My Health" | III 35.3–39.9 (typed 35.67–37.57, created 38.83); IV 59.2 | R08 | — | Same fixed rules. Played at 2.5× for 0.9 s |
| Radial command wheel | Quick actions from the dock's + | In the app for every account (the dock) | `capture-flow`: + → wheel → Daily Capture at its centre; `help-feedback` opens Help from the dock | IV 42.2–44.5; VII 113.4; 30 s segment 6 | R10 | Act label IV | Focus Mode and Echo appear on the wheel only where switched on; both were off, as in production |
| Daily Capture | A study day recorded in one form | Available (part of Daily Journal) | `capture-flow`: Polity & Governance 2.5 h, Economy 2 h, Sociology (Optional) 2 h; Parliament; Save All Changes | IV 44.5–52.3 | R11 | ONE ACTION. CONNECTED PROGRESS. | A dissolve (46.47–46.8) skips the entry of two subjects; parts play at up to 1.5× |
| Weekly targets | This week's Roadmap targets, ticked off in the day's capture | Available (Roadmap) | `capture-flow`: "Your weekly targets", "Complete Parliament" ticked | IV 49.4–50.2 | R11 (not named) | — | The demo data's week plan holds a target that matches the topic logged |
| Daily Journal | One entry a day; every past day stays searchable | Available | `after-journal`; `offline-pill` is filmed on it | IV 56.0; VII 114.0; VIII orbit | R11, R12 | Tag "Daily Journal" | — |
| Subject Progress | Every paper's syllabus, topic by topic | Available | Parliament completed from the syllabus in `capture-flow`; `after-subjects` | IV 47.5–48.9, 57.1 | R11 ("record completed topics") | Tag "Subject Progress" | — |
| Connected progress | One save moves every place that reads it | Available (save feedback; `docs/intent/FINAL_REPORT.md`) | `capture-flow` toast: "Daily study: 6.5 h of 6 h · completed"; "Study 40 hours this week: 20.5 → 27 of 40 hours"; "Bring Polity to 80% mastery: 56% → 60% (target 80%)" | IV 52.6–56.4, then the four pages 55.9–61.5 | R11 ("watch your progress connect"), R12 | ONE ACTION. CONNECTED PROGRESS. | Before-and-after figures measured by the app |
| Revision (spaced intervals) | Revision at growing gaps, with what's overdue and due next | Available | The intervals graphic; `revision-recall`: Recalled | I (the notebook); V 60.8–63.9, 63.2–67.4 (Recalled 65.0); VIII orbit | R14 | REVISION AT GROWING GAPS; LEARN. RETAIN. | The graphic and the notebook are the film's drawings of the app's intervals (1, 3, 7, 14, 30, 60 days, `src/lib/revision.ts`) |
| Mistake Tracker | Wrong answers, why they went wrong, and when to try again | Available | `mistakes-open`: Reveal answer | V 66.8–70.1 (68.87) | R15 | — | Made-up mistakes with correct answers |
| Current Affairs | News notes with sources and tags, linked to the syllabus | Available | `ca-open`: "A Supreme Court judgment on federalism" opened | V 69.5–73.0 (71.17) | R16 | CONNECT. | Made-up notes; publication names appear only as the sources a student typed |
| Library | Standard books for each paper, with page progress | Available | `books-build` | V 72.4–74.9 | R16 | — | The titles are the app's own standard-book list; no endorsement implied |
| Knowledge Graph | How syllabus topics connect across subjects | Available | `graph-settle`: the layout settles, Polity & Governance in focus | V 74.2–79.1 (76.4); VIII orbit | R16 | KNOWLEDGE THAT STAYS. | The settling plays at 1.8× until 76.4 |
| Mock Analytics | Scores, accuracy, negative marking and time, section by section | Available | `mocks-dark-build`, `mocks-dark-lower`; `ph-dark-mocks` | VI 78.2–85.5 (marks lost 82.0); VIII orbit; vertical 10.0–11.3; 30 s segment 8; thumbnail B | R17, R18 | BEYOND THE SCORE. | 14 Prelims GS, 5 CSAT and 3 Mains tests, all made up |
| Study Heatmap | A year of days shaded by hours studied, with streaks | Available | `heatmap-dark-build` | VI 85.1–88.9; VIII orbit; thumbnail B | R18 ("where consistency grows") | — | The second half plays at 0.75× |
| Performance Review | A look back at any period, with the figures gathered for you | Available | `review-dark`: Monthly | VI 88.4–92.2 (89.37) | R18, R19 | — | — |
| Study Coach | A daily briefing and suggestions from fixed rules, run in your browser | Available | `coach-dark`: Suggestions → Apply… → "Apply these changes?" → Apply changes → "Changes applied" | VI 91.7–98.7 (94.07, 96.2) | R19 ("personalised study suggestions") | CLARITY CHANGES EVERYTHING. | Rule-based. A plan changes only when you confirm. Never called AI |
| My Health | Sleep, exercise, screen time and the rest, only what you choose to track | Available | `health-build` (Lavender) | VII 97.8–101.5 | R20, R21 ("look after your well-being") | YOUR PREPARATION. | A year of made-up nights; no real health data |
| Sleep | Each night's sleep, inside My Health | Available (part of My Health) | `sleep-build` (Lavender) | VII 101.0–102.5 | R21 | YOUR RHYTHM. | Made-up nights |
| Personal Diary | A private place to write; it feeds nothing else | Available | `diary-write`: New entry, "Small wins" | VII 102.1–105.0 | R21 ("make space for reflection") | YOUR SPACE. | Private ("Only you can read this."). The entry is made up. Played at 1.55× |
| Themes / Appearance | Lavender, Light, Dark or Crimson Liquid Glass | In the app for every account (Appearance) | `theme-cycle`; the acts are filmed in Lavender, Light and Dark | VII 104.7–108.1 (Light 105.13, Dark 106.0, Crimson 106.9) | R22 | A tag with each theme's name | The Appearance sheet is transparent in this take only. Played at 1.75× |
| Crimson Liquid Glass | The fourth theme | In the app (Appearance) | `dash-crimson-scroll`, `ph-crimson-scroll`, `dash-crimson-build` | VII 107.5–112.1; vertical 8.0–10.2; thumbnail C | R22 | — | — |
| Responsive layouts | The same app in a phone's browser | In the app | `ph-lav-scroll`, `ph-crimson-scroll`, `ph-dark-scroll`, `ph-lav-dash`, `ph-dark-mocks` | VII 109.5–112.1; VIII orbit; vertical 5.0–11.3 | R22 ("your devices") | BEAUTIFULLY CONNECTED. | The web app at 390 × 844, in generic phone frames. No native app implied |
| Liquid Ripple loader (Project FLUID) | The start-up screen while no workspace exists yet | In the app (`docs/fluid/FINAL_REPORT.md`) | `boot-lavender`: the server-rendered BootScreen | II 11.0–15.7; vertical 2.8–5.5 | R04 | DoOrDie 2.0 (the film's wordmark) over it | Held on screen by withholding the app's scripts; it normally shows only while the app starts. From Uiverse.io (Smit-Prajapati, MIT) |
| Three-Body loader | The loader for every other wait | In the app | Not filmed | — | — | — | Not featured: it only appears during waits, and it was not slowed down to film it |
| Interactive walkthroughs | A page's form shown step by step, on sample values | In the app | `walkthrough-play`: a guide playing on Short Term Goals | VII 111.6 | — | Tag "Interactive guides" | Every walkthrough was marked as watched in the restored data, so none opened by itself; this one was opened on purpose |
| Settings | Your account, preferences and data, with export and delete | In the app | `settings-build` | VII 112.2 | — | Tag "Settings" | The made-up data were restored through Settings → Data (not shown) |
| Announcements | News from the team, inside the app | In the app | `announcements`: "Interactive walkthroughs are here" | VII 112.8 | — | Tag "Announcements" | This announcement was inserted into the local mock database for the film, as an admin would publish one |
| Help & feedback | Help, and a way to send feedback | In the app | `help-feedback`: opened from the dock | VII 113.4 | — | Tag "Help & feedback" | — |
| Offline | Keep logging without a connection | In the app | `offline-pill`: "Offline — saved on this device" on Daily Journal | VII 114.0 | — | Tag "Works offline" | The browser was set offline for this take |
| Account sync | One account on every device | In the app (the home page's trust section) | Not filmed | — | R22 ("your devices": the phones only) | — | Not claimed beyond what is shown. Posts should not add sync claims beyond the site's own wording |
| Focus Mode | A focus timer that can credit the journal | Off in production unless the owner sets `NEXT_PUBLIC_FOCUS_MODE=on` | Not filmed (the capture build had it off) | — | — | — | Excluded. `docs/focus/FINAL_FOCUS_RELEASE.md` requires an owner check on a Preview first. Act IV gives that time to Daily Capture and Subject Progress |
| Echo | Turn what you want to record into a proposal, review it, confirm the change | Demo only: `NEXT_PUBLIC_ECHO_MODE` has no "on" (`docs/echo/FEATURE_AVAILABILITY.md`) | Not filmed. The capture is defined (`echo-typed-demo`, `takes.ts --group=echo`) | — | E01, E02 recorded, not used | — | Excluded from the primary film: execution refuses real accounts. The "ECHO — INTERACTIVE DEMO" edition was not produced; it needs an app build with `NEXT_PUBLIC_ECHO_MODE=demo` and `NEXT_PUBLIC_ECHO_VOICE=off` (typed only) |
| Admin tools | — | Platform administration only | Not filmed | — | — | — | Excluded. No admin record was used |

## Claims checked

- **No user counts, ranks, results, testimonials, awards, partnerships or
  guarantees** in the picture, the narration, the captions or the posting copy.
  Publication names appear only as sources in the made-up Current Affairs
  notes, and book titles only as the app's standard-book list.
- **No native app.** The phones show the web app in generic frames.
- **No AI claims.** The Study Coach suggests from fixed rules, run in the
  browser (`src/content/product-status.ts`), and changes a plan only when you
  confirm (`src/content/home.ts`). Project INTENT reads sentences with fixed
  rules and no model (`docs/intent/FINAL_REPORT.md`). Neither is called AI.
- **Not affiliated with UPSC.** The home page says so ("Independent, not
  affiliated with UPSC", `src/content/home.ts`); the YouTube description repeats
  it.
- **"START FOR FREE" is accurate.** "Start for free" is the home page's primary
  call to action (`/signup`), and its FAQ says there is no paid plan, no trial
  and no ads (`src/content/home.ts`).
- **The domain is right.** itsdoordie.site is `PRODUCTION_ORIGIN` in
  `src/lib/seo/site-origin.mjs`.
- **The campaign lines are the product's own.** "Great ambitions deserve
  greater clarity." is the home page's statement; PLAN, EXECUTE, STRENGTHEN and
  IMPROVE are its four stages; "Make every day count" is the line on the app's
  start-up screen.
- **Nothing unreleased is shown.** Every module filmed is "available"; Focus
  Mode and Echo, which are not available in production, are not shown.
- **"2.0" is a campaign name.** The app's `package.json` version is 0.1.0, and
  no release metadata was changed.
- **The voice is synthetic** and is not a likeness of any real person.
