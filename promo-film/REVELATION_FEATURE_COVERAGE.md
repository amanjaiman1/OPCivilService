# DoOrDie 2.0: feature coverage

What version 2 of the film shows, checked against the app's code and documents
on `main` at eccea9f (PRs #104–#112, merged into this branch at 6d7caa3).
Module status comes from `src/lib/features.ts`, which grants every feature to
every account, and `src/content/product-status.ts`, which lists 17 modules, all
"available". Focus Mode and Echo are not among the 17: their status is set out
in [Release status of Focus Mode and Echo](#release-status-of-focus-mode-and-echo).
User benefits are the app's own words where it has them (the module summaries
in `product-status.ts`, or the screen's own copy, in quotation marks). Times
are seconds of the film; takes are in `src/revelation/footage.json`. Narration
IDs are in [REVELATION_VOICEOVER.md](REVELATION_VOICEOVER.md).

Every take was filmed again on eccea9f, with each browser's clock pinned to
Thursday 3 December 2026, 18:54 in Asia/Kolkata (`FILM_NOW` in
`scripts/capture/revelation/data.ts`, installed by `stage.ts`), so every take
shows the same day. Every figure on screen was computed by the app from the
made-up account.

## Coverage matrix

Rows marked "Not used" are takes that were filmed and appear in no cut, still
or thumbnail.

| Feature | User benefit | Release status | What was filmed (take) | Scene and time | Narration | On screen | Restrictions or qualifications |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Liquid Ripple loader (Project FLUID) | The start-up screen while no workspace exists yet | In the app (`docs/fluid/FINAL_REPORT.md`) | `boot-lavender`: the server-rendered BootScreen | II 11.0–15.7; vertical 2.8–5.5 | R04 | DoOrDie 2.0 (the film's wordmark) over it | Held on screen by withholding the app's scripts; it normally shows only while the app starts. From Uiverse.io (Smit-Prajapati, MIT) |
| Home dashboard | "The state of your preparation on one screen." | Available (module "Home") | `dash-lav-build`, `dash-lav-scroll` (Lavender); `capture-flow` opens on it (Light); `theme-cycle`, `dash-crimson-scroll` | II 14.4–22.2; IV 48.2; VII 139.9–147.2; VIII orbit; thumbnail A | R05 | YOUR ENTIRE PREPARATION. CONNECTED. | The made-up account's figures |
| Exam countdown | Days to the exam at a glance | Available (part of Home) | `dash-lav-build`: the split-flap settles at 171 days | II 15.6 | R05 (not named) | — | The date is the demo account's, 23 May 2027 (171 days from 3 December 2026). The app's own UPSC calendar (`src/content/upsc-calendar.ts`) has the same Prelims date |
| Roadmap: the Journey (Project HORIZON) | "Yearly, monthly and weekly plans you write yourself." The Journey's line: "Every destination begins with a direction." | Available (module "Roadmap"); HORIZON is on main (PR #112, `docs/horizon/FINAL_REPORT.md`) | `horizon-journey`: arrived at from Home through the sidebar; the road through this week, this month and this year; "Your next step: Continue this week's plan" | III 21.4–24.4; VIII orbit (PLAN) | R06 | Act label III; PLAN WITH PURPOSE. | The made-up account's 18 plans |
| Roadmap: the year's plan and My plans | The year month by month, and every plan in one list | Available (Roadmap) | `horizon-year`: Foundation year, 35 of 43 activities done, 12 of 12 months planned; `horizon-plans`: My plans, 18 plans | III 23.3–25.0 (at the front 24.4 and 25.0) | R06 | A VISION. A PLAN. | Filmed on the story account before Daily Capture, so the dock's Crown reads "Log today", as it does everywhere before the save |
| Roadmap: this week's plan (Execution Workspace) | "My activities": "What you'll actually do this week." One press ticks an activity | Available (Roadmap) | `horizon-week`: "Ten GS Paper II answers, timed" ticked; "3 of 4 activities done"; the Day by day path | III 25.6 | — | A PURPOSE. | — |
| Planning Studio | "How far ahead would you like to plan?" Only the period is needed: "Finish planning saves it as it is now; the other steps are optional." | Available (Roadmap; HORIZON) | `horizon-studio`: Create a plan; Direction (The next 7 days, Next week, 7–13 Dec 2026); Intention (the title "Ethics and a CSAT mock"); Actions ("Ethics: two case studies a day", "CSAT Mock 06, with analysis"); Review ("Here's your plan"); Finish planning | III 27.9–35.3 (opens 28.73, title 30.8–31.67, activities 32.2–33.13, review 33.6, Finish 34.8) | R07 | Tag "Planning Studio" | The plan's words are the film's (`HORIZON` in `data.ts`). The take plays at 2.3× on average, at most 6× for a third of a second. The Actions step offered "Link to this goal" for the Ethics goal; it was left alone. The take goes on to "Synced"; the film leaves it as the Journey comes back |
| Roadmap Review | Last week looked back on: "What went well?" | Available (Roadmap; HORIZON) | `horizon-review`: last week's plan, "The budget chapter finally clicked." typed | Not used | — | — | Filmed, not used. The review's words are made up |
| Short Term Goals: the Goal Studio (Project ASCEND, with INTENT) | "Goals that measure themselves from your records." Say it in a sentence: "What would you like to achieve?", then "Here's how we'll track it" | Available (module "Short Term Goals"); ASCEND is on main (PR #112, `docs/ascend/FINAL_REPORT.md`); INTENT: `docs/intent/FINAL_REPORT.md` | `goal-intent`: New goal; "Study 40 hours this week" typed; chips Study hours, 40 hours, This week; "Here's how we'll track it" (Study hours, "Hours you log in Daily Journal"; 40 hours; This week, 30 Nov – 06 Dec); Finish & create goal | III 35.9–42.1 (typed 37.53–39.93, Finish 41.07); 30 s segment 5 | R08 ("in your own words") | JUST SAY WHAT YOU WANT TO ACHIEVE. | INTENT reads the sentence with fixed rules, run locally, no model: not AI. "Nothing is saved until you finish." Played at 2.3–2.5× for 1.1 s |
| Short Term Goals: the Achievement Space, "Your focus right now" | One goal chosen by a fixed rule, with the reason ("It's due soonest, in 3 days.") | Available (Short Term Goals; ASCEND) | End of `goal-intent`: 51%, 20.5 / 40 hours, At risk, "Synced"; `after-goals`: On track, 27 / 40 hours, 68% | III 41.1–42.1, 46.1–48.2; IV 66.4; VIII orbit (PLAN) | R08 | Tag "Short Term Goals" | The before (51%) and after (68%) are the app's own figures around one Daily Capture save |
| Short Term Goals: a goal achieved (Goal Workspace) | "You did it. Another promise to yourself, fulfilled." | Available (Short Term Goals; ASCEND) | `goal-complete`: in the take, the last step ("Write the last two cases") ticked and Mark complete pressed on "Finish the Ethics case-study module" | VII 152.47 (second row) | — | Tag "Goals achieved" | The film starts the take at frame 150, after the tick and Mark complete, so it shows only the result: "Completed 03 Dec 2026", "4 of 4 steps", "You did it." |
| Short Term Goals: My goals and achievements | Every goal, with the ones reached | Available (Short Term Goals) | `goals-space`: from Home through the sidebar, then down to My goals and the achievements | Not used | — | — | Filmed, not used |
| My Habits: the Habit Studio (Project RHYTHM, with INTENT) | "Habits that fill in from what you log, and ones you tick off." "What would you like to do consistently?", then "Here's your habit" | Available (module "My Habits"); RHYTHM is on main (PR #112, `docs/rhythm/FINAL_REPORT.md`) | `habit-intent`: "Wake up before 6 AM" typed; chips Wake up, 6:00 AM; "Here's your habit": Wake up by 6:00 AM, Every day, Updates from My Health; Finish & build habit | III 41.8–46.5 (typed 42.2–44.1, Finish 45.2) | R08 | — | The same fixed rules. Played at 1.9–2.9× for 1.1 s |
| My Habits: Today's Rhythm | "Habits that read your records update as you record." | Available (My Habits; RHYTHM) | End of `habit-intent`: "Wake up before 6 AM" done at 5:11 AM ("Done automatically", from My Health); `after-habits`: 3 of 6 done; `habit-check`: Read the newspaper and Answer writing checked off, 5 of 6 done | III 46.1–48.2; IV 67.47; VII 127.9–131.0 | R21 ("Understand your habits") | Tag "My Habits"; YOUR RHYTHM. | `habit-check` plays at 2×. The 5:11 AM wake time is the made-up account's My Health record for 3 December |
| My Habits: the Habit Journey and its Rhythm Calendar | "Open one for its calendar, the records behind each day, and corrections." | Available (My Habits; RHYTHM) | `habit-journey`: Read the newspaper, 22 days in a row; Previous month shows November 2026 on the Rhythm Calendar | VII 130.5–133.0 (130.83) | R21 | — | Filmed after `habit-check` on the same account: today reads "Checked off · Done", 23 days in a row |
| The Crown and its command wheel (Project CROWN) | One control at the centre of the dock: its nameplate reads "Log today" until today is saved, then "Logged"; its wheel holds Daily Capture, Focus, Echo and Help | In the app for every account (the dock; PR #111, `docs/dock/DIAMOND_CRYSTAL_REPORT.md`). Focus and Echo appear on the wheel only where they are switched on (see Release status) | `capture-flow`: the Crown pressed, the wheel (Echo, Focus and Help around Daily Capture); after the save the ring closes and the nameplate reads "Logged". `focus-flow`, `echo-flow` and `help-feedback` open from the wheel. `ph-lav-wheel`: the wheel on a phone | IV 49.6–51.9, 59.97–61.2; VII 151.87; VIII orbit (the phone); 30 s segments 6 and 7; vertical 9.33–10.67 | R10 ("Turn plans into action.") | Tag "The Crown" (60.5–61.3) | The film's accounts had Focus and Echo switched on in the mock. The wheel's Echo button is named "Echo — Voice data entry" for screen readers (not shown); the film shows typed Echo only |
| Personal note on the dock | The dock's right-hand button opens the Personal Diary | In the app for every account (the dock; PR #108) | `diary-note`: Personal note pressed on Home; the diary's library opens | VII 135.57 | R21 | — | — |
| Daily Capture | A study day recorded in one form | Available (part of Daily Journal) | `capture-flow`: "Thursday, 3 December 2026 · Today"; Polity & Governance 2.5 h, Economy 2 h, Sociology (Optional) 2 h (6h 30m, 81% of the 8 h target); Parliament; Save All Changes | IV 51.9–59.8 (opens 51.93, saved 59.67) | R11 | ONE ACTION. CONNECTED PROGRESS. | A dissolve (53.87–54.2) skips the entry of two subjects; parts play at up to 1.5× |
| Weekly targets | This week's Roadmap targets in the day's capture: "Check off the work you finished on this day." | Available (Roadmap) | `capture-flow`: "Your weekly targets", Polity and a full mock; "Complete Parliament" (Objective · Due this day · Matches a topic you logged); "Did you also finish this objective?" Yes, mark it done | IV 56.9–58.07 | R11 (not named) | — | The demo data's week plan holds a target that matches the topic logged |
| Daily Journal | "One entry a day: hours by subject, topics, revisions, mocks, books, mood and notes." | Available | `after-journal`: today's entry (6h 30m, "Parliament and its committees, with notes"); `offline-pill` is filmed on it; Focus Mode and Echo add to today's entry | IV 64.27; VII 149.33; VIII orbit (EXECUTE) | R11, R12 | Tag "Daily Journal" | — |
| Subject Progress | "Every paper's syllabus, topic by topic, from untouched to mastered." | Available | Parliament completed from the syllabus in `capture-flow`; `after-subjects` | IV 54.9–56.3, 65.33 | R11 ("record completed topics") | Tag "Subject Progress" | — |
| Connected progress | One save moves every place that reads it | Available (save feedback; `docs/intent/FINAL_REPORT.md`) | `capture-flow` toast: "03 Dec 2026 saved"; "Daily study: 6.5 h of 6 h · completed"; "Study 40 hours this week: 20.5 → 27 of 40 hours"; "Bring Polity to 80% mastery: 56% → 60% (target 80%)"; then the four pages | IV 61.9–64.7, 64.1–69.9 | R11 ("watch your progress connect"), R12 | ONE ACTION. CONNECTED PROGRESS. | Before-and-after figures measured by the app |
| Focus Mode (Project FLOW) | "Measured from the clock, so a sleeping screen can't change it." "The time goes into your journal only if you choose to add it at the end." | In the production build; signed-in accounts also need the Admin Center's Focus Mode control (see Release status) | `focus-flow` (Dark, its own showcase account): from the wheel; Choose ("Make this moment count."; Set my own time, 45 min, Polity & Governance; Start focusing), Focus (the countdown to TIME'S UP; Finish session), Accomplish ("Another step forward."; "Add this study time to your Daily Journal?"; Add 45 min to Journal; "In your journal · verified in the cloud") | IV 69.4–79.7 (Focus 69.8, start 72.4, time-lapse 73.33–75.53, summary 77.4, added 78.33); VIII orbit (EXECUTE) | R11F | Tags "Focus Mode" and "45 minutes, as a time-lapse" | The 45-minute countdown is shown as a time-lapse: in the take the page's clock moved on a minute a frame, then two seconds a frame. Filmed on a signed-in made-up account in the local mock with the controls on. Up to 2.8× |
| Echo, typed (Project FLOW) | "Write it the way you'd say it. You'll see every change before anything is saved." | In the production build; signed-in accounts also need the Admin Center's Echo controls. Typed Echo for every student is NO-GO for now (see Release status) | `echo-flow` (Dark, its own showcase account): from the wheel; Tell (one sentence typed), Review ("Allow Echo to prepare this health entry?", Allow health readings; "Here's what I'll update: 4 changes · Daily Journal, My Health, Library"; "Confirm and save 4 changes"), Done ("Your progress is recorded." "4 changes verified in your account") | IV 79.3–91.7 (Echo 79.67, typed 80.33–82.27, permission 83.93, changes 85.33, saved 87.2, done 87.67); VIII orbit (EXECUTE) | R11E | Tag "Echo · typed" | Typed only: the header reads "Microphone off" and the page "Voice isn't switched on for your account yet." The header's "Record your day by voice or text" and the hint "English, Hindi or Hinglish" (for typing) are the app's copy; the film and the posts claim no voice. Echo is not called AI. Filmed on the day as Focus Mode leaves it (the `focused` variant), so Polity & Governance goes from 3 h 15 min, where Focus's 45 minutes end, to 5 h 15 min. Up to 3.25× |
| Revision (spaced intervals) | "Spaced revisions at growing gaps, with what's overdue and due next." | Available | The intervals graphic; `revision-recall`: Recalled | I (the notebook); V 90.9–94.0, 93.3–97.5 (Recalled 95.13); VIII orbit (STRENGTHEN) | R14 | REVISION AT GROWING GAPS; LEARN. RETAIN. | The graphic and the notebook are the film's drawings of the app's intervals (1, 3, 7, 14, 30, 60 days, `src/lib/revision.ts`). Echo also records a revision of Fundamental Rights |
| Mistake Tracker | "Wrong answers, why they went wrong, and when to try them again." | Available | `mistakes-open`: Reveal answer | V 96.9–100.3 (99.0) | R15 | — | Made-up mistakes with correct answers |
| Current Affairs | "News notes with sources and tags, linked to the syllabus." | Available | `ca-open`: "A Supreme Court judgment on federalism" opened | V 99.7–103.1 (101.3) | R16 | CONNECT. | Made-up notes; publication names appear only as the sources a student typed |
| Library | "Standard books for each paper, with page progress." | Available | `books-build`; Echo moves Indian Economy to page 501 | V 102.5–105.1; IV 85.33 | R16 | — | The titles are the app's own standard-book list; no endorsement implied |
| Knowledge Graph | "How syllabus topics connect across subjects." | Available | `graph-settle`: the layout settles, Polity & Governance in focus | V 104.3–109.2 (106.53); VIII orbit (STRENGTHEN) | R16 | KNOWLEDGE THAT STAYS. | The settling plays at 1.8× until 106.53 |
| Mock Analytics | "Mock tests section by section: scores, accuracy, negative marking and time." | Available | `mocks-dark-build`, `mocks-dark-lower` | VI 108.3–115.7 (marks lost 112.13); VIII orbit (IMPROVE); 30 s segment 8; thumbnail B | R17, R18 | BEYOND THE SCORE. | 14 Prelims GS, 5 CSAT and 3 Mains tests, all made up |
| Mock Analytics on a phone | The same page in a phone's browser | Available | `ph-dark-mocks` | Not used | — | — | Filmed, not used. It was the teaser's third phone in version 1 |
| Study Heatmap | "A year of days shaded by hours studied, with streaks." | Available | `heatmap-dark-build` | VI 115.2–119.1; VIII orbit (IMPROVE); thumbnail B | R18 ("where consistency grows") | — | The second half plays at 0.75× |
| Performance Review | "A look back at any period, with the figures gathered for you." | Available | `review-dark`: Monthly | VI 118.5–122.3 (119.5) | R18, R19 | — | — |
| Study Coach | "A daily briefing and suggestions from fixed rules, run in your browser." | Available | `coach-dark`: Suggestions → Apply… → "Apply these changes?" → Apply changes → "Changes applied" | VI 121.8–128.9 (124.2, 126.33) | R19 ("personalised study suggestions") | CLARITY CHANGES EVERYTHING. | Rule-based. A plan changes only when you confirm. Never called AI |
| My Health | "Sleep, exercise, screen time and the rest, only what you choose to track." | Available | `health-build` (Lavender); Echo writes a water reading after asking | VII 132.5–134.9; IV 83.93–85.33 | R20, R21 ("look after your well-being") | YOUR WELL-BEING. | A year of made-up nights; no real health data. Echo asks before it reads or writes a health reading ("Health readings are private, so Echo asks before it looks at them.") |
| Sleep | Each night's sleep, inside My Health | Available (part of My Health) | `sleep-build` (Lavender) | VII 134.4–135.9 | R21 | — | Made-up nights |
| Running and Screen time | Each My Health measure on its own page | Available (part of My Health) | `run-build`, `screen-build` (Lavender) | Not used | — | — | Filmed, not used |
| Personal Diary (Project SOLACE) | "A private place to write. It feeds nothing else." The library: "A little space for yourself." | Available (module "Personal Diary"); SOLACE is on main (PR #110, `docs/solace/FINAL_REPORT.md`) | `diary-note`: the library with its drawn notebook; `diary-write`: Write a new entry, "Up before six", autosaved ("Waiting to sync", then "Synced"), Finish, the entry marked in the library | VII 135.4–140.1 (Finish 138.67) | R21 ("make space for reflection") | YOUR SPACE. | Private ("Private to you. Not read by reviews, the coach, habits or reminders."). The entries are made up. The typing happens before the frames the film uses; up to 2.9× |
| Themes / Appearance | Lavender, Light, Dark or Crimson Liquid Glass | In the app for every account (Appearance) | `theme-cycle`; the acts are filmed in Lavender, Light and Dark | VII 139.9–143.2 (Light 140.27, Dark 141.13, Crimson 142.03) | R22 | A tag with each theme's name | The Appearance sheet is transparent in this take only. Played at 1.75× |
| Crimson Liquid Glass | The fourth theme | In the app (Appearance) | `dash-crimson-scroll`, `ph-crimson-scroll`, `dash-crimson-build` | VII 142.7–147.2; vertical 7.53–9.8; thumbnail C | R22 | — | — |
| Responsive layouts | The same app in a phone's browser | In the app | `ph-lav-scroll`, `ph-crimson-scroll`, `ph-dark-scroll`, `ph-lav-wheel`, `ph-lav-dash` | VII 144.7–147.2; VIII orbit; vertical 5.0–10.67 | R22 ("your devices") | BEAUTIFULLY CONNECTED. | The web app at 390 × 844, in generic phone frames. No native app implied |
| Search (command palette) | Every page in a keystroke: "Search pages…" (⌘K) | In the app for every account | `palette`: ⌘K, "sleep" typed, My Health and Sleep found | VII 146.73 | R22W ("Reach any page in a keystroke") | Tag "Search every page" | — |
| Notifications | What needs attention, in one panel | In the app for every account | `notifications`: "Needs attention": 171 days to UPSC CSE 2027; "Study 40 hours this week" is due in 3 days; 3 revisions overdue | VII 147.33 | — | Tag "Notifications" | Notices worked out by the app from the made-up account |
| Account menu: sync status | "All your preparation data is up to date" | In the app for every account | `account-sync`: "Synced", "just now" | VII 148.0 | R22W ("stay in sync") | Tag "Synced" | The made-up account's example.com address shows in the menu. Posts shouldn't go beyond the site's own sync wording ("One account, every device"; "your account syncs when you are back online") |
| Settings → Data & privacy | "Everything here belongs to your account only. Download it whenever you like." | In the app for every account (Settings) | `settings-data`: Synced; Backup & restore; Recovery copies; Safety copies on this device | VII 148.67 | — | Tag "Data & privacy" | The made-up data were restored through Settings → Data → Restore from file (not shown). The tile is framed on Synced, attached files and backups, above the recovery copies, whose dates come from the mock server's own clock |
| Settings, top of the page | Your account, preferences and data | In the app for every account (Settings) | `settings-build` | Not used | — | — | Filmed, not used (version 1 showed it) |
| Works offline | "Keep logging without a connection; your account syncs when you are back online." (home page) | In the app | `offline-pill`: "Offline — saved on this device" on Daily Journal | VII 149.33 | R22W ("keep working offline") | Tag "Works offline" | The browser was set offline for this take |
| Interactive walkthroughs | A page's form shown step by step, on sample values: "Nothing in this example is saved." | In the app (21 walkthroughs; Short Term Goals at version 3) | `walkthrough-play`: the Short Term Goals guide (Decide · Begin · Progress · Achieve), "One sentence is enough" | VII 150.67 | — | Tag "Interactive guides" | Every walkthrough was marked watched at its current version in the restored data, and the automatic launch was off, so none opened by itself; this one was opened on purpose |
| Announcements | News from the team, inside the app | In the app for every account | `announcements`: "Interactive walkthroughs are here" (New feature · 3 December 2026) | VII 151.27 | — | Tag "Announcements" | This announcement was inserted into the local mock database for the film, as an admin would publish one |
| Help & feedback | Help, and a way to send feedback | In the app for signed-in accounts (the wheel's Help) | `help-feedback`: opened from the wheel's Help | VII 151.87 | — | Tag "Help & feedback" | — |
| Cookie consent on the public site | "We'd like to use Google Analytics cookies to see which public pages are useful. They're only set if you accept, and no account or preparation data is ever sent." | On the public site (PR #105) | `site-consent`: the home page with no choice made; "Cookies on DoOrDie", Reject all and Accept all; Reject all pressed | VII 153.07 | — | Tag "Cookie choices" | Filmed with no cookie choice made; every app take had the choice pre-set to "denied". The home page's own product picture behind the banner is a fixed image (it reads 172 days) |
| Free tools on the public site | Calculators and templates (`/resources`) | On the public site | `site-tools` | Not used | — | — | Filmed, not used |

## Not in the film

| Feature | Why |
| --- | --- |
| Three-Body loader | It only appears during waits, and it was not slowed down to film it |
| Echo by voice, in English | Off in the film's mock (`echo_voice` off). English voice for students is NO-GO in the release document. Nothing in the film or the posts claims voice |
| Echo by voice, in Hindi or Hinglish | Not available: no model passed and no setting turns it on. Typed Hindi and Hinglish are read; the film types English |
| The interactive demo (`/demo`) | Not filmed. The production demo's wheel offers "Focus Mode" and "Echo — Voice data entry" |
| Admin Center, with the runtime controls, Popup Studio and Data Guardian | Platform administration. The film's runtime controls were set in the local mock by SQL (`switchOnFocusAndEcho` in `stage.ts`), not through the Admin Center. No admin record was used |
| In-app messages from Popup Studio (notices, polls, surveys) | None was published in the mock |
| Sign-up, sign-in and first-run setup | Used off camera to make each account (`createAccount` in `stage.ts`) |
| Journal history and single-day pages (`/journal/history`, `/journal/[date]`) | No take |
| My Health's other measures (`/wellbeing/[metric]` beyond Sleep) | Running and Screen time were filmed and are not used; the others have no take |
| Installing the app from the browser | No take. Offline working is shown through the offline notice |
| The public site beyond the home page's cookie banner (features, guides and blog, changelog, Trust Center, reviews, the creator page, the tracker pages) | The film shows the product. The free tools were filmed (`site-tools`) and are not used |

## Release status of Focus Mode and Echo

Checked on 3 December 2026, read-only:

- The deployed production build at https://itsdoordie.site inlines
  `NEXT_PUBLIC_FOCUS_MODE=on`, `NEXT_PUBLIC_ECHO_MODE=on` and
  `NEXT_PUBLIC_ECHO_VOICE=en` (read from the layout chunk's rollout
  functions), with the speech runtime `/echo-runtime/4330d397379b`. The public
  demo's wheel offers "Focus Mode" and "Echo — Voice data entry".
- For signed-in accounts, Focus Mode and Echo also need the Admin Center's
  runtime controls (`src/lib/runtime-features.ts`: `focus_enabled`,
  `echo_audience`, `echo_typed`, `echo_voice`, `echo_execution`), all off by
  default. Their production values could not be checked: they live in the
  database.
- `docs/echo-focus-release/README.md` marks Focus Mode for registered students
  GO after the owner's steps, typed Echo for a staff cohort GO, typed Echo for
  every student NO-GO for now, English voice for students NO-GO, and Hindi and
  Hinglish voice not available.
- The film shows Focus Mode and typed Echo on a signed-in made-up account in
  the local mock, with the controls switched on: `focus_enabled`,
  `echo_audience` set to everyone, `echo_typed` and `echo_execution`, with
  `echo_voice` off, so no voice is shown. The capture build used the
  production flags (on, on, en).

**Owner decision before publishing.** Confirm that Focus Mode and Echo are
switched on for students. If they aren't, keep a "rolling out" qualifier in the
posts ([REVELATION_MARKETING.md](REVELATION_MARKETING.md) has the lines), or cut
the Focus and Echo stretch: film frames 2080–2752 (69.33–91.73 s). That cut
removes R11F and R11E. It doesn't remove Focus and Echo as buttons on the
Crown's wheel (Act IV from 49.8 s, the commercial's sixth segment, the teaser's
third phone, the phone in Act VIII's orbit) or the two Focus and Echo surfaces
in the orbit, and the acts after it, their narration and the score would have
to move 672 frames (22.4 s) earlier.

## Claims checked

- **Made-up data only.** Every name, number and note on screen comes from the
  made-up account in `data.ts`, or was typed by the film: the plan
  (`HORIZON`), the goal and habit sentences (`INTENT_GOAL`, `INTENT_HABIT`),
  the diary entry (`DIARY`), Echo's sentence (`ECHO_SENTENCE`) and one
  unused review sentence. The accounts lived in an in-memory mock database.
- **No user counts, ranks, results, testimonials, awards, partnerships or
  guarantees** in the picture, the narration, the captions or the posting copy.
  Publication names appear only as sources in the made-up Current Affairs
  notes, and book titles only as the app's standard-book list.
- **No native app.** The phones show the web app in generic frames.
- **No AI claims.** The Study Coach suggests from fixed rules, run in the
  browser (`src/content/product-status.ts`), and changes a plan only when you
  confirm (`src/content/home.ts`). Project INTENT reads sentences with fixed
  rules and no model (`docs/intent/FINAL_REPORT.md`). Echo is never called AI,
  in the film, the narration or the posts.
- **No voice claims.** Echo is shown typed, with the microphone off. Nothing
  claims an English voice or a Hindi or Hinglish voice.
- **Focus Mode and Echo carry the owner's decision** above: confirmed for
  students, a "rolling out" qualifier, or the cut.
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
- **What is shown is in the product.** Every module filmed is "available" in
  `product-status.ts`. Focus Mode and Echo are in the production build, with
  the Admin Center qualification above.
- **"2.0" is a campaign name.** The app's `package.json` version is 0.1.0, and
  no release metadata was changed.
- **The voice is synthetic** and is not a likeness of any real person.
