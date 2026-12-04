# Feature inventory: The Next Chapter

This inventory lists every distinct improvement merged into `main` from PR #86 to PR #111, in a student's words, with the evidence for each. The data is in `src/lib/discover/inventory.ts` (features) and `src/lib/discover/release-notes.ts` (smaller fixes and engineering work). Both are validated by `tests/discover-inventory.test.ts` and `npm run discover:validate`. The tables and sections below were generated from that data at the target commit `2be0977`.

## Counts

| | Number |
| --- | --- |
| Inventory entries | 59: **55 live** and 4 superseded |
| Release notes | **39**: 20 shown to students, 19 for administrators or developers |
| **Unique verified improvements** | **94** (55 live features + 39 release notes) |
| Placed in a chapter | 48 features, across 7 chapters |
| In All changes only, listed with their state | 3: `echo-voice-english`, `search-and-shortcuts`, `focus-credit-verification` |
| Kept for the audit only | 1 restricted entry, `echo-other-spoken-languages`, which is never listed for students |
| Administration, not shown to students | 3: `data-guardian-center`, `popup-studio-admin`, `runtime-controls` |

Entries by category:

| Category | Entries |
| --- | --- |
| Major new capabilities | 6 |
| Exceptional redesigns of existing capabilities | 14 |
| Navigation | 6 |
| Education and guidance | 7 |
| Reliability (including accessibility) | 7 |
| Privacy and security | 10 |
| Administrative infrastructure | 3 |
| Restricted or experimental | 2 |
| Superseded | 4 |
| Developer-only | 0 in the inventory; 14 release notes |

## Rules the words follow

- **Say what the code does, and no more.** For example: "Echo includes safeguards designed to prevent the same approved update from being recorded repeatedly", not "atomic server-authoritative execution receipts". `validate.ts` refuses absolute promises ("100% secure", "guarantee", "never lose", "perfect accuracy").
- **Name no retired theme.** Only Lavender, Light, Dark and Crimson Liquid Glass appear.
- **Never offer a spoken language other than English.** A sentence pairing Hindi or Hinglish with voice is refused unless it says the feature isn't available. Typed Hindi, romanized Hindi and Hinglish are described as typed input, which they are.
- **Describe gated features with their gate.** Every Echo and Focus entry is `shipped-default-off` and resolves through the runtime controls (`AVAILABILITY_AND_PERMISSIONS.md`).
- **Keep administrative and operational detail out of student-facing words.** A test refuses "Super Admin", "service role", environment variable names and SQL function names there.

## Overview

Place: the chapter number and role, or "All changes / audit". "wt:" names an existing How to fill walkthrough.

| Id | Student-facing name | Project | Category | Status | Availability | Reach | Place | PRs | Public | Demo / walkthrough |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `echo-typed-entry` | Echo: tell your study day in your own words | ECHO | major-capability | shipped-default-off | echo: typed | cloud | 01 lead | #96 #106 #107 | no | echo-instruction-to-proposal, wt:echo |
| `echo-review` | Review before anything is saved | ECHO | major-capability | shipped-default-off | echo: workspace | cloud | 01 supporting | #96 #106 | no | echo-instruction-to-proposal, wt:echo |
| `echo-save-outcomes` | Echo says how far a save went | FLOW | reliability | shipped-default-off | echo: workspace | cloud | 01 supporting | #106 #107 | no | — |
| `echo-voice-english` | Speak to Echo in English | ECHO | restricted | shipped-default-off | echo: voice | cloud | All changes / audit | #96 #106 #107 | no | wt:echo |
| `echo-other-spoken-languages` | Other spoken languages in Echo | ECHO | restricted | shipped-default-off | unreleased | cloud | All changes / audit | #96 #107 | no | — |
| `focus-mode` | Focus Mode: Pomodoro, Deep Work, Countdown and Stopwatch | FOCUS | major-capability | shipped-default-off | focus | cloud | 01 lead | #96 #106 #107 #111 | no | focus-session-preview, wt:focus |
| `focus-journal-credit` | Add focused time to your Daily Journal | FOCUS | major-capability | shipped-default-off | focus | cloud | 01 supporting | #96 #106 #107 | no | wt:focus |
| `focus-history-insights` | Focus history and insights | FOCUS | major-capability | shipped-default-off | focus | cloud | 01 supporting | #96 #106 | no | — |
| `flow-guided-paths` | One clear path through Echo and Focus | FLOW | redesign | shipped-default-off | echo: workspace | cloud | 01 supporting | #106 #107 | no | wt:focus |
| `intent-goals` | Create a goal by writing what you want | INTENT | redesign | shipped | feature: goals | any | 01 lead | #100 #101 | yes | intent-goal, wt:goals |
| `intent-habits` | Create a habit by writing what you want | INTENT | redesign | shipped | feature: habits | any | 01 supporting | #100 #101 | yes | intent-habit, wt:habits |
| `intent-connected-progress` | See what a save moved | INTENT | guidance | shipped | background | any | 01 supporting | #100 | yes | — |
| `diary-library` | A Personal Diary that opens on your entries | SOLACE | redesign | shipped | feature: diary | any | 02 lead | #110 | yes | solace-diary-writing, wt:diary |
| `diary-reading` | Read an entry as a page | SOLACE | redesign | shipped | feature: diary | any | 02 supporting | #110 | yes | wt:diary |
| `diary-writing` | A writing page made for writing | SOLACE | redesign | shipped | feature: diary | any | 02 lead | #110 | yes | solace-diary-writing, wt:diary |
| `diary-autosave-finish` | Autosave, a Finish button and an honest save status | SOLACE | reliability | shipped | feature: diary | any | 02 supporting | #110 | yes | wt:diary |
| `diary-privacy-note` | Your diary stays yours | SOLACE | privacy-security | shipped | feature: diary | any | 02 supporting | #110 | yes | — |
| `personal-note-shortcut` | Personal note, in the dock | DOCK | navigation | shipped | feature: diary | any | 02 supporting | #108 #111 | yes | personal-note-navigation |
| `navigation-hierarchy` | A clearer menu | NAVIGATION | navigation | shipped | background | any | 03 supporting | #87 | yes | — |
| `radial-command-dock` | The command wheel | DOCK | navigation | shipped | background | any | 03 lead | #89 #96 #97 #111 | yes | dock-interaction |
| `log-today-crown` | Log today shows how today stands | CROWN | navigation | shipped | feature: journal | any | 03 lead | #97 #111 | yes | dock-interaction |
| `dock-arrivals` | Home and Personal note greet you | DOCK | navigation | shipped | background | any | 03 supporting | #108 | yes | — |
| `search-and-shortcuts` | Search that opens instantly and closes cleanly | NAVIGATION | navigation | shipped | background | any | All changes / audit | #95 | yes | — |
| `four-themes` | Four themes, saved with your account | THEMES | redesign | shipped | feature: settings | any | 04 lead | #88 #94 | yes | appearance-preview |
| `crimson-liquid-glass` | Crimson Liquid Glass | CRIMSON | redesign | shipped | feature: settings | any | 04 lead | #94 | yes | appearance-preview |
| `liquid-ripple` | Liquid Ripple when the app starts | FLUID | redesign | shipped | background | any | 04 supporting | #103 | yes | fluid-loaders |
| `three-body` | One loading animation for every other wait | FLUID | redesign | shipped | background | any | 04 supporting | #103 #104 | yes | fluid-loaders |
| `comfortable-motion` | Motion that respects your settings | FLUID | redesign | shipped | background | any | 04 supporting | #94 #103 #108 #110 #111 | yes | — |
| `form-walkthroughs` | Walkthroughs that fill in the form for you | WALKTHROUGHS | guidance | shipped | background | any | 05 lead | #89 #95 #106 #110 | yes | daily-capture-connected, wt:daily-capture |
| `how-to-fill` | How to fill, beside every page title | WALKTHROUGHS | guidance | shipped | background | any | 05 lead | #89 #95 | yes | — |
| `walkthroughs-on-phones` | Walkthroughs that fit phones | WALKTHROUGHS | guidance | shipped | background | any | 05 supporting | #95 | yes | responsive-walkthrough |
| `negative-marking-calculator` | UPSC negative marking calculator | SEARCH | guidance | shipped | public | public | 05 supporting | #91 | yes | — |
| `mock-test-tracker-guide` | How mock tests and mistakes are tracked | SEARCH | guidance | shipped | public | public | 05 supporting | #91 | yes | — |
| `mistake-notebook-guide` | The mistake notebook guide | SEARCH | guidance | shipped | public | public | 05 supporting | #91 | yes | — |
| `echo-duplicate-protection` | Echo records each approved change once | ECHO | privacy-security | shipped-default-off | echo: workspace | cloud | 06 supporting | #96 #107 | no | — |
| `echo-private-processing` | Echo works without an outside AI service | ECHO | privacy-security | shipped-default-off | echo: workspace | cloud | 06 supporting | #96 #107 | no | — |
| `focus-credit-verification` | Focus checks its credit efficiently | FOCUS | reliability | shipped-default-off | focus | cloud | All changes / audit | #107 | no | — |
| `safe-sign-in-return` | Signing in returns you only to DoOrDie | QUALITY | privacy-security | shipped | background | any | 06 supporting | #86 | yes | — |
| `browser-protections` | Stronger browser protections | QUALITY | privacy-security | shipped | background | any | 06 supporting | #86 #98 | yes | — |
| `deletion-reauthentication` | Deleting an account needs a recent sign-in | QUALITY | privacy-security | shipped | feature: settings | cloud | 06 supporting | #86 | yes | — |
| `day-rollover` | Pages move to the new day at midnight | QUALITY | reliability | shipped | background | any | 06 supporting | #86 | yes | — |
| `reliable-reminders` | Reminders without duplicates | QUALITY | reliability | shipped | background | cloud | 06 supporting | #86 | yes | — |
| `reliable-goal-habit-forms` | Goal and habit forms that always close cleanly | INTENT | reliability | shipped | background | any | 06 supporting | #101 | yes | — |
| `accessibility-pass` | Easier to use with a keyboard and a screen reader | QUALITY | reliability | shipped | background | any | 06 supporting | #86 #95 #103 | yes | — |
| `restore-from-file-safeguards` | Safer Restore from file | DATA GUARDIAN | privacy-security | shipped | feature: settings | cloud | 06 lead | #93 | yes | — |
| `independent-backups` | Encrypted backups kept outside the app | DATA GUARDIAN | privacy-security | shipped | background | cloud | 06 lead | #93 | yes | — |
| `cookie-choices` | Clear cookie choices on the public site | PRIVACY | privacy-security | shipped | public | public | 06 supporting | #105 | yes | — |
| `analytics-kept-off-app` | No marketing tags inside the app | PRIVACY | privacy-security | shipped | background | any | 06 supporting | #91 #107 | yes | — |
| `first-impression-home` | A home page that shows the product | FIRST IMPRESSION | redesign | shipped | public | public | 07 lead | #102 | yes | — |
| `creator-page` | Meet the creator | CREATOR | redesign | shipped | public | public | 07 supporting | #99 #102 | yes | — |
| `public-discovery` | Easier to find DoOrDie | SEARCH | redesign | shipped | public | public | 07 supporting | #91 | yes | — |
| `interactive-notices` | Notices, polls and short surveys in the app | POPUP STUDIO | major-capability | shipped | background | cloud | 07 lead | #98 | yes | — |
| `data-guardian-center` | Data Guardian in the Admin Center | DATA GUARDIAN | administration | shipped-default-off | permission: recovery.manage | staff | All changes / audit | #93 | no | — |
| `popup-studio-admin` | Popup Studio for the team | POPUP STUDIO | administration | shipped | permission: popups.manage | staff | All changes / audit | #98 | no | — |
| `runtime-controls` | Runtime controls for Echo and Focus | ECHO & FOCUS | administration | shipped-default-off | permission: settings.manage | staff | All changes / audit | #107 | no | — |
| `feature-tour-and-entry-guides` | The app-wide tour and static entry guides | QUALITY | superseded | superseded | archived | any | All changes / audit | #86 #89 | no | — |
| `dock-plus-and-pill` | The dock's Plus button and the Log today pill | DOCK | superseded | superseded | archived | any | All changes / audit | #89 #97 #111 | no | — |
| `three-theme-lineup` | The three-theme lineup | THEMES | superseded | superseded | archived | any | All changes / audit | #88 #94 | no | — |
| `echo-demo-only-phase` | Echo as a demo-only release candidate | ECHO | superseded | superseded | archived | demo | All changes / audit | #96 #107 | no | — |

## Each feature

### Chapter 01 · Intelligent Preparation

#### Echo: tell your study day in your own words (`echo-typed-entry`)

Type how your day went, and Echo works out which records it would update. Echo reads a sentence such as "Studied Polity for 3 hours and revised Chapter 4" and turns it into proposed updates for your journal, subjects, revision and other records. It works on your device, without any outside AI service. Typed English is tested most; typed Hindi, romanized Hindi and Hinglish are read too.

- **Problem:** Logging a full study day means visiting several forms and remembering which one holds what.
- **Benefit:** One sentence becomes a set of proposed updates you can check in one place.
- **Limitations:** The team turns Echo on in stages, so it may not be on for your account. It can misread a sentence, which is why every proposal is shown for you to check first. An account kept only on this device can't use it: Echo saves through DoOrDie's server.
- **Evidence:** #96, #106, #107; `src/lib/echo/config.ts`, `src/components/echo/echo-provider.tsx`, `src/components/echo/echo-tell.tsx`, `src/components/echo/account-host.ts`, `src/components/echo/demo-host.ts`

#### Review before anything is saved (`echo-review`)

Echo shows every change it proposes, and saves only after you confirm. Review asks any permission it needs, then any question, one at a time, and lists the changes grouped by module. Nothing reaches your records until you press Confirm and save, and you can change or drop any proposal first.

- **Problem:** An assistant that writes to your records without asking can't be trusted with them.
- **Benefit:** You stay in charge of every change, and you see exactly what will be recorded.
- **Limitations:** Available wherever Echo itself is on for your account.
- **Evidence:** #96, #106; `src/components/echo/echo-review.tsx`, `src/components/echo/controller.ts`

#### Echo says how far a save went (`echo-save-outcomes`)

After you confirm, Echo tells you whether the save was verified, partly saved, already recorded or not confirmed yet. The Done screen reports the save as the server left it: verified in your account, saved but needing a look because a record changed elsewhere at the same time, already recorded by an earlier try, or not confirmed yet with a Check again button. When nothing was saved, it says why.

- **Problem:** "Saved" means little if you can't tell whether it really reached your account.
- **Benefit:** You know what happened, and what to do if something needs a second look.
- **Limitations:** Shown only where Echo is on for your account.
- **Evidence:** #106, #107; `src/components/echo/echo-outcome.tsx`, `src/components/echo/presentation.ts`

#### Focus Mode: Pomodoro, Deep Work, Countdown and Stopwatch (`focus-mode`)

Choose how you want to study, then focus with a clock that keeps correct time. Four modes cover cycles of focus and break, one long block, a fixed countdown and an open stopwatch. Elapsed time is worked out from start and end times, so a sleeping phone or a background tab doesn't add or lose minutes. A running session can be minimised beside the dock while you use the rest of the app.

- **Problem:** Timers that drift or reset make it hard to know how much you really studied.
- **Benefit:** Your focused time is measured accurately, and you can keep working in the app while it runs.
- **Limitations:** The team switches Focus on, so it may not be on for your account. A session in progress lives on the device it was started on.
- **Evidence:** #96, #106, #107, #111; `src/lib/focus/engine.ts`, `src/lib/focus/availability.ts`, `src/components/focus/focus-provider.tsx`, `src/components/focus/focus-setup.tsx`, `src/components/focus/focus-minimized.tsx`

#### Add focused time to your Daily Journal (`focus-journal-credit`)

When a session ends, Focus asks whether to add the study time to your journal, and shows the before and after. The summary shows your journal's hours for the subject before and after adding the session. Nothing is added unless you choose to, and a session is credited at most once.

- **Problem:** Copying timer results into a journal by hand is tedious and easy to double count.
- **Benefit:** Focused time reaches your journal in one tap, counted once.
- **Limitations:** Counting once is checked in the app; two devices crediting the same session offline is handled when they merge.
- **Evidence:** #96, #106, #107; `src/lib/focus/credit.ts`, `src/components/focus/focus-summary.tsx`

#### Focus history and insights (`focus-history-insights`)

Past sessions, simple insights and your Focus settings sit in the Focus header. History lists your past sessions and Insights summarises your focused time. Both sit in the Focus header, beside its settings.

- **Problem:** Without a record of past sessions it's hard to see whether focus is improving.
- **Benefit:** You can look back at how you've been focusing.
- **Limitations:** Available wherever Focus is on for your account.
- **Evidence:** #96, #106; `src/components/focus/focus-history.tsx`, `src/components/focus/focus-insights.tsx`

#### One clear path through Echo and Focus (`flow-guided-paths`)

Echo goes Tell, Review, Done. Focus goes Choose, Focus, Accomplish. Each step has one main action. Echo opens by asking how your study day was and offers examples drawn from your own records. Focus opens with four mode cards and keeps everything else under Customise session, with Start focusing always in reach. Detail stays hidden until it's needed.

- **Problem:** Powerful tools with many options on one screen are hard to start using.
- **Benefit:** You always know the next step.
- **Limitations:** You'll see these screens where Echo or Focus is on for your account.
- **Evidence:** #106, #107; `src/components/flow/stage.tsx`, `src/components/echo/echo-workspace.tsx`, `src/components/focus/focus-workspace.tsx`

#### Create a goal by writing what you want (`intent-goals`)

Write "Study 40 hours this week", and the goal form fills in what to measure and when. The goal form reads your sentence and sets the measure, the target and the period, then shows what it understood. A goal like that updates from your Daily Journal. When the words could mean two things, the form asks one short question. Every detailed option is still under Change and More options.

- **Problem:** Choosing a metric from a long list before you can save a goal is confusing.
- **Benefit:** A goal takes one sentence and one tap to save.
- **Limitations:** Reads English. Some goals, such as ones about a particular topic or mock, can't update on their own; the form says so and asks.
- **Evidence:** #100, #101; `src/lib/intent/recognize.ts`, `src/lib/intent/goal-adapter.ts`, `src/components/goals/goal-form.tsx`

#### Create a habit by writing what you want (`intent-habits`)

Write "Wake up before 6 AM", and the habit reads the right record for you. The habit form recognises what you describe. A wake-up habit reads My Health, a study habit reads your journal, and something no record can show, like reading the newspaper, becomes a simple check-off.

- **Problem:** Habits that need you to tick them by hand are easy to forget, even when your records already show you did them.
- **Benefit:** Habits that your records can prove keep themselves up to date.
- **Limitations:** Reads English.
- **Evidence:** #100, #101; `src/lib/intent/recognize.ts`, `src/lib/intent/habit-adapter.ts`, `src/components/habits/habit-form.tsx`

#### See what a save moved (`intent-connected-progress`)

After saving, a message lists what changed elsewhere, such as "Study 50 hours this week: 17.5 → 18.5 of 50 hours". The app measures your goals and habits before and after a save and lists only what really moved, so you can see how one entry connects to the rest of your preparation.

- **Problem:** It's hard to trust automatic progress you can't see.
- **Benefit:** Every save shows its effect on your goals and habits.
- **Limitations:** Not shown for Personal Diary saves or Library quick status changes.
- **Evidence:** #100; `src/lib/intent/impact.ts`

### Chapter 02 · A More Personal Space

#### A Personal Diary that opens on your entries (`diary-library`)

The diary opens on a library of your entries, with one button to write and a prompt if you want one. Entries are listed with pinned ones first, then by month. Find a memory searches them, Filters narrow them (to important entries or a category, for example), and the timeline and calendar are other ways to look back. Export stays under More.

- **Problem:** An editor beside a list made it unclear where to start and how to read back.
- **Benefit:** Writing, finding and rereading each have their own clear place.
- **Evidence:** #110; `src/components/diary/diary-app.tsx`, `src/components/diary/diary-library.tsx`, `src/lib/diary-session.ts`

#### Read an entry as a page (`diary-reading`)

Opening an entry shows it as a page to read, with Edit entry when you want to change it. The reading view shows the date, title, words, attachments and tags. Opening an entry changes nothing, and Back to diary returns you to the library.

- **Problem:** Opening an old entry straight into an editor risks changing it by accident.
- **Benefit:** Rereading is calm, and editing is a deliberate choice.
- **Evidence:** #110; `src/components/diary/diary-reader.tsx`

#### A writing page made for writing (`diary-writing`)

A ruled page with your title and words, and files, tags, prompts and details one press away. The writing page keeps the formatting tools above a paper-like sheet. Attach a file, Add tags, Need inspiration? and Entry details open only when you want them. Distraction-free writing hides the diary's own controls while your words, cursor and saving carry on.

- **Problem:** A form full of fields gets in the way of simply writing.
- **Benefit:** You can start typing at once and keep your focus on the words.
- **Limitations:** Distraction-free writing hides the diary's controls, not the app's menu or dock.
- **Evidence:** #110; `src/components/diary/diary-editor.tsx`, `src/components/diary/diary-notebook.tsx`

#### Autosave, a Finish button and an honest save status (`diary-autosave-finish`)

Entries save themselves as you write; Finish saves at once and takes you back to your entries. The diary saves about a second after you pause and again when you leave the page. The status says Saving..., Saved on this device, Waiting to sync, Synced (only once confirmed) or Couldn't save, with Try again. Clearing an entry's words now saves it cleared.

- **Problem:** Without a clear end or status, it's hard to know whether a private entry is kept.
- **Benefit:** You always know whether your words are saved, and finishing is one press.
- **Limitations:** Words typed in the last second before switching accounts aren't saved; they never reach the other account.
- **Evidence:** #110; `src/components/diary/use-diary-saver.ts`, `src/components/diary/save-indicator.tsx`, `src/lib/diary-session.ts`

#### Your diary stays yours (`diary-privacy-note`)

The diary says plainly that your reviews, the coach, your habits and reminders don't read it. These boundaries were already in place and are unchanged. The redesigned diary now states them where you write.

- **Problem:** Private writing needs to feel private before you'll use it.
- **Benefit:** You know which parts of DoOrDie can and can't see your entries.
- **Limitations:** Entries still sync to your account and are part of your backups, like the rest of your records.
- **Evidence:** #110; `src/components/diary/diary-library.tsx`

#### Personal note, in the dock (`personal-note-shortcut`)

A third dock button opens your Personal Diary from any page. Personal note sits beside Home and Log today. Accounts without the diary don't get the button, and the dock lays out whatever remains.

- **Problem:** The diary was several taps away, which made a quick thought easy to lose.
- **Benefit:** Your diary is one tap away wherever you are.
- **Evidence:** #108, #111; `src/components/layout/bottom-nav.tsx`, `src/components/layout/dock-glyphs.tsx`

### Chapter 03 · Effortless Navigation

#### A clearer menu (`navigation-hierarchy`)

The menu groups pages by what you do with them: Essentials first, then practice and current affairs. Essentials holds Roadmap, Short Term Goals, My Habits, My Health and Daily Journal. A new Practice and current affairs group holds Mock Analytics, Mistake Tracker and Current Affairs. Goals is now called Short Term Goals and the Life Dashboard is now My Health. Every page kept its address and data.

- **Problem:** A long, flat menu made everyday pages harder to find.
- **Benefit:** The pages you use most are at the top, in groups that make sense.
- **Evidence:** #87; `src/lib/nav.ts`

#### The command wheel (`radial-command-dock`)

The dock's centre button opens a wheel with Daily Capture in the middle and Help, Focus and Echo around it, where they're available. The wheel rises from the dock and closes on Escape, a tap outside, or when anything else opens. Daily Capture is in the centre, Help & feedback is below, and Focus and Echo take their sectors only when they're on for you. Arrow keys move the way they point, and Alt+N still opens Daily Capture directly.

- **Problem:** Quick actions were scattered across the screen.
- **Benefit:** The things you reach for most are one tap from any page.
- **Limitations:** Accounts without Daily Capture see a plain plus that opens only Help.
- **Evidence:** #89, #96, #97, #111; `src/components/layout/radial-action-wheel.tsx`, `src/lib/radial-actions.ts`, `src/lib/radial-wheel.ts`, `src/components/layout/use-radial-actions.ts`

#### Log today shows how today stands (`log-today-crown`)

The dock's centre reads Log today until today's entry is saved, then Logged, with its ring closed and a check. When nothing is logged, a dot waits at the top of the ring. When you save today's entry, the ring closes once and the words change to Logged. A day that's already logged opens straight as Logged, and nothing moves at rest.

- **Problem:** There was no quick way to see whether today was recorded.
- **Benefit:** A glance at the dock tells you whether today is done.
- **Evidence:** #97, #111; `src/components/layout/dock-today.tsx`, `src/lib/dock-today.ts`

#### Home and Personal note greet you (`dock-arrivals`)

Arriving home, the house's door lights up; arriving at the diary, the note settles and its lines write themselves. Each plays once per arrival, under two seconds, and never replays by itself. With reduced motion, both are drawn still.

- **Problem:** Plain icons didn't show where you had arrived.
- **Benefit:** You can tell at a glance which part of the app you're in.
- **Evidence:** #108; `src/components/layout/dock-glyphs.tsx`, `src/components/layout/dock-glyphs.module.css`

### Chapter 04 · Beauty in Every Detail

#### Four themes, saved with your account (`four-themes`)

Lavender, Light, Dark and Crimson Liquid Glass, chosen in Appearance and kept on every device. Lavender stays the default. Your choice is saved with your account, and the theme is applied before the page draws, so a reload never flashes another one. The offline page follows your choice too.

- **Problem:** A theme that resets or flashes on every load feels unfinished.
- **Benefit:** DoOrDie looks the way you chose, everywhere you use it.
- **Evidence:** #88, #94; `src/lib/theme.ts`, `src/components/layout/appearance.tsx`, `src/app/globals.css`

#### Crimson Liquid Glass (`crimson-liquid-glass`)

A new theme of clear glass over a blush canvas, with crimson for what matters. Navigation is translucent glass, menus and notices are clear glass, and the main actions are crimson. Text meets the WCAG AA contrast level on every surface, including the brightest part of the glow.

- **Problem:** Some students wanted a brighter, warmer look than the existing themes.
- **Benefit:** A distinctive theme that stays readable.
- **Limitations:** Glass refraction uses a Chromium feature; other browsers draw a stronger blur instead.
- **Evidence:** #94; `src/app/crimson-liquid-glass.css`, `src/lib/theme.ts`

#### Liquid Ripple when the app starts (`liquid-ripple`)

While your workspace loads, one calm animation shows what's happening. Liquid Ripple appears only while there's no workspace yet: opening the app, checking your account, loading this device's records, opening the demo and signing out. It moves even before the page's scripts have loaded.

- **Problem:** A blank screen or a spinner gives no sense of progress.
- **Benefit:** Starting the app feels steady and clear.
- **Evidence:** #103; `src/components/ui/loaders/liquid-ripple.tsx`, `src/components/account/boot-screen.tsx`, `src/components/ui/loaders/loaders.css`

#### One loading animation for every other wait (`three-body`)

Page changes, sections and actions all show the same small Three-Body animation, and only when a wait is real. Quick waits show nothing: a loader appears only after 120 ms. Nothing waits for an animation to finish, an action shows its loader on its own button, and real progress, such as an upload percentage, stays real.

- **Problem:** Different spinners in different places, and waits added for effect, made the app feel slower.
- **Benefit:** Waiting looks the same everywhere, and nothing is slowed down for show.
- **Evidence:** #103, #104; `src/components/ui/loaders/three-body.tsx`, `src/components/layout/route-transition.tsx`, `src/components/ui/button.tsx`

#### Motion that respects your settings (`comfortable-motion`)

With reduced motion, animations are still; with reduced transparency or a lighter device, glass draws without blur. Loaders, the dock, the diary and the walkthroughs all follow your device's reduced-motion setting. Reduce transparency makes translucent surfaces nearly solid, and devices reporting little memory get the start-up animation without blur.

- **Problem:** Movement and heavy effects can be uncomfortable or slow on some devices.
- **Benefit:** The app stays comfortable and quick on your device.
- **Limitations:** The lighter-device check works in Chromium-based browsers.
- **Evidence:** #94, #103, #108, #110, #111; `src/components/ui/loaders/loaders.css`, `src/lib/theme.ts`

### Chapter 05 · Learn as You Explore

#### Walkthroughs that fill in the form for you (`form-walkthroughs`)

Each form has a short walkthrough that fills in an example, saves it, and shows what that save changes elsewhere. A walkthrough plays on a copy of the real form with made-up values, so nothing in your account changes. It ends with a before and after for every module the save reaches. There's one for each entry form, including Daily Capture, Focus, Echo and the diary.

- **Problem:** It's hard to know what a field does, or what saving will affect, until you've tried it.
- **Benefit:** You see exactly how an entry works before you make your own.
- **Limitations:** Walkthroughs show example values, not your own records.
- **Evidence:** #89, #95, #106, #110; `src/lib/walkthroughs/registry.ts`, `src/components/walkthrough/player/player.tsx`, `src/components/walkthrough/player/sandbox.tsx`

#### How to fill, beside every page title (`how-to-fill`)

Every page with a form has a How to fill button next to its title, spelled out on phones too. The button opens that page's walkthrough. Home has one in its welcome card for Daily Capture, and a journal day has one beside Edit. A dot shows while there's a walkthrough you haven't watched.

- **Problem:** A small, unlabelled help icon in the top bar was easy to miss.
- **Benefit:** Help is where you look first: next to the page's name.
- **Limitations:** Pages without a form, such as the heatmap, don't have one.
- **Evidence:** #89, #95; `src/components/walkthrough/walkthrough-button.tsx`, `src/components/ui/page-header.tsx`

#### Walkthroughs that fit phones (`walkthroughs-on-phones`)

On a phone, every walkthrough control is a comfortable size, and nothing runs off the screen. Controls are 44 px tall on touch screens, the step line has its own row, and in landscape the caption sits beside the form so the form stays visible.

- **Problem:** Small controls and cramped captions made walkthroughs hard to follow on phones.
- **Benefit:** Learning works as well on your phone as on a computer.
- **Evidence:** #95; `src/components/walkthrough/player/player.tsx`

#### UPSC negative marking calculator (`negative-marking-calculator`)

A free tool that scores Prelims GS and CSAT with UPSC's one-third penalty. Enter your right and wrong answers to see your score, marks lost and accuracy, and whether CSAT clears 33%. The rule and two worked examples are on the page.

- **Problem:** Working out a mock score by hand is slow and easy to get wrong.
- **Benefit:** An exact score in seconds, with the rule explained.
- **Limitations:** The app's own mock logger uses its existing deduction; the calculator uses UPSC's exact one-third and says so.
- **Evidence:** #91; `src/app/(marketing)/resources/upsc-negative-marking-calculator/page.tsx`, `src/lib/negative-marking.ts`

#### How mock tests and mistakes are tracked (`mock-test-tracker-guide`)

A public page explains logging mocks, reading the analysis and keeping a mistake notebook, with a worked example. It walks through a section-by-section example with made-up figures, shows how the mistake notebook works, and is honest about the limits.

- **Problem:** Mock Analytics and the Mistake Tracker had no page explaining them.
- **Benefit:** You can understand the mock workflow before you start.
- **Evidence:** #91; `src/app/(marketing)/upsc-mock-test-tracker/page.tsx`

#### The mistake notebook guide (`mistake-notebook-guide`)

A guide to turning mock mistakes into revision, citing published research on learning from errors. It explains why reviewing mistakes helps and how to keep a notebook that leads to revision.

- **Problem:** Many students note their mistakes but never return to them.
- **Benefit:** A method for learning from every mock.
- **Evidence:** #91; `src/content/blog/posts/upsc-mistake-notebook.tsx`

### Chapter 06 · A Stronger Foundation

#### Echo records each approved change once (`echo-duplicate-protection`)

Echo includes safeguards designed to prevent the same approved update from being recorded repeatedly. Each approved change carries a receipt that the server checks, so a retry or a second press doesn't add it again. An approval is refused if it's too old, if your records were restored since, or if a record changed in a way it didn't expect. When two devices update the same figure, the second change is worked out again on the newer value.

- **Problem:** A flaky connection and a retry could otherwise count the same study hours twice.
- **Benefit:** Your totals stay correct even when a save is retried.
- **Limitations:** What's demonstrated is at most once per change; exactly once isn't claimed.
- **Evidence:** #96, #107; `supabase/migrations/20261227120000_echo_focus_release.sql`, `src/components/echo/account-host.ts`, `src/lib/echo-account.ts`

#### Echo works without an outside AI service (`echo-private-processing`)

Echo reads your words on your device, and its saves refuse anything extra, such as the words you said. No paid or external AI service is involved. When you save, Echo sends the records you approved through the same path as the rest of the app, and the server refuses any extra fields. Diary records are marked so that no fingerprint of a diary entry's words reaches the server.

- **Problem:** Sending private preparation notes to an outside service would be a privacy risk.
- **Benefit:** Your words stay between you and your own account.
- **Limitations:** The records you approve are saved and synced like any other change.
- **Evidence:** #96, #107; `src/lib/echo/config.ts`, `supabase/migrations/20261227120000_echo_focus_release.sql`

#### Signing in returns you only to DoOrDie (`safe-sign-in-return`)

After signing in, the app returns you to a page of DoOrDie and refuses links that try to send you elsewhere. A crafted sign-in link could previously forward a signed-in student to another site. The return address is now checked before it's used.

- **Problem:** A malicious link could have used DoOrDie's sign-in to send you to a look-alike site.
- **Benefit:** Sign-in links can't be used to send you off the site.
- **Evidence:** #86; `src/lib/safe-next.ts`

#### Stronger browser protections (`browser-protections`)

DoOrDie tells browsers to refuse being shown inside other sites and to load scripts only from approved sources. Every page now sends security headers and a Content-Security-Policy that limits where scripts, connections, frames and media may come from.

- **Problem:** Without these, a hostile page could frame DoOrDie or inject content.
- **Benefit:** A smaller surface for attacks against your account.
- **Evidence:** #86, #98; `next.config.mjs`

#### Deleting an account needs a recent sign-in (`deletion-reauthentication`)

Deleting your account requires having signed in within the last ten minutes, measured from the sign-in itself. A background refresh of your session no longer counts as a recent sign-in, so an unattended device can't be used to delete the account.

- **Problem:** A device left signed in could have been used to delete an account.
- **Benefit:** Deleting your account takes a deliberate, recent sign-in.
- **Evidence:** #86; `src/lib/account/reauth.ts`

#### Pages move to the new day at midnight (`day-rollover`)

Open pages roll over to the new day at midnight and when the app comes back on screen. One shared clock now drives every page, which also stopped pages redrawing every minute for no reason.

- **Problem:** A page left open overnight could still show yesterday.
- **Benefit:** Today is always today, without a reload.
- **Evidence:** #86; `src/lib/hooks.ts`

#### Reminders without duplicates (`reliable-reminders`)

Notifications are sent in measured batches, so a slow run can no longer send the same reminder twice. The notification sender records each batch before starting the next and stays within a time budget, and it accepts only real push services when a device subscribes.

- **Problem:** A timeout during sending could have repeated a reminder.
- **Benefit:** One reminder, when it's due.
- **Limitations:** Notifications reach only devices where you allowed them.
- **Evidence:** #86; `src/lib/push-dispatch-run.ts`, `src/lib/push-endpoint.ts`

#### Goal and habit forms that always close cleanly (`reliable-goal-habit-forms`)

Saving a goal or habit no longer leaves the page unresponsive. An animation kept the closed dialog's invisible layer over the page, so taps went nowhere until a reload. It was removed, and tests now save twice in a row and check the page still responds.

- **Problem:** After saving, the whole screen could stop responding.
- **Benefit:** You can save one goal after another without reloading.
- **Evidence:** #101; `src/components/intent/intent-ui.tsx`

#### Easier to use with a keyboard and a screen reader (`accessibility-pass`)

Controls have names that match what you see, touch targets are larger, and each page's main heading is its name. Progress bars, selects, sliders and buttons have accessible names, scrollable areas can be focused, and targets are at least 24 to 32 px (44 px in walkthroughs on touch screens). Each loading wait is announced once, politely.

- **Problem:** Unnamed controls and tiny targets make the app hard to use for some students.
- **Benefit:** More of DoOrDie works the way you navigate.
- **Limitations:** Not yet checked with a real screen reader.
- **Evidence:** #86, #95, #103; `src/components/ui/page-header.tsx`, `src/components/ui/loaders/loading-state.tsx`

#### Safer Restore from file (`restore-from-file-safeguards`)

Restoring a backup file checks it belongs to your account, keeps a safety copy first, and reports success only once the cloud matches. Restore from file refuses a file that names another account or comes from a newer version of the app, refuses files over 12 MB, and keeps a copy of what's on your device before replacing it.

- **Problem:** Restoring the wrong file could replace your records with someone else's or a broken copy.
- **Benefit:** A restore either works and is confirmed, or changes nothing.
- **Evidence:** #93; `src/lib/backup-file.ts`, `src/components/settings/data-settings.tsx`

#### Encrypted backups kept outside the app (`independent-backups`)

DoOrDie's team can keep encrypted copies of students' preparation records outside the main database, for recovery after a serious failure. The copies are encrypted before they're stored. A recovery from them is arranged by the team: it's previewed first and audited, and a recovered file can be restored only into the account it names.

- **Problem:** Records kept in only one place can be lost with it.
- **Benefit:** A serious failure doesn't have to mean losing your preparation history.
- **Limitations:** Backups cover preparation records; attachments and some other data aren't included. Recovery is arranged by the team; it isn't something students start.
- **Evidence:** #93; `src/lib/data-guardian`, `docs/BACKUP_COVERAGE_MATRIX.md`

#### Clear cookie choices on the public site (`cookie-choices`)

Reject all and Accept all are equal, Cookie settings is in every footer, and switching analytics off removes its cookies. Analytics on the public site loads only after you agree. Cookie settings lets you change your answer at any time; turning analytics off deletes Google's analytics cookies and reloads the page without them. DoOrDie sets no cookies of its own.

- **Problem:** A banner that nudges towards yes, with no easy way to change your mind, isn't a real choice.
- **Benefit:** A fair choice you can change whenever you like.
- **Evidence:** #105; `src/components/marketing/cookie-consent.tsx`

#### No marketing tags inside the app (`analytics-kept-off-app`)

Google's tags run only on the public site, after consent, never on the app's pages or sign-in screens. Links between the public site and the app are full page loads, so a tag can't stay loaded next to your records or a password field, and the app's private pages reload if a container is ever found in them.

- **Problem:** Marketing tags next to private records or passwords would be inappropriate.
- **Benefit:** Your preparation pages stay free of marketing analytics.
- **Evidence:** #91, #107; `src/lib/analytics-isolation.ts`, `src/components/marketing/analytics.tsx`

### Chapter 07 · A Growing DoOrDie

#### A home page that shows the product (`first-impression-home`)

The public home page now opens with what DoOrDie is, shows the real product and explains how the parts connect. The product film sits in a compact frame and loads nothing until you press play. The page explains the connected system, introduces the creator and answers common questions.

- **Problem:** A large film that played on its own came before any explanation of the product.
- **Benefit:** Anyone can understand DoOrDie in a minute, without downloading a video.
- **Evidence:** #102; `src/app/(marketing)/page.tsx`, `src/components/marketing/home/hero.tsx`, `src/components/marketing/home/film-player.tsx`

#### Meet the creator (`creator-page`)

A page introducing Aman Jaiman, the software engineer who builds DoOrDie, and why it exists. It tells the story behind DoOrDie and how it's built, and it's linked from every footer and the About page.

- **Problem:** Students had no way to learn who is behind the product they trust with their preparation.
- **Benefit:** You know who builds DoOrDie and why.
- **Evidence:** #99, #102; `src/app/(marketing)/creator/page.tsx`, `src/content/creator.ts`

#### Easier to find DoOrDie (`public-discovery`)

The public site now has one canonical address, brand-first titles, a reliable sitemap and its own social cards. Duplicate addresses redirect to one, previews can't be indexed, the sitemap keeps working if the database is briefly unreachable, and each page has its own preview card when shared.

- **Problem:** A new site with a common-phrase name was hard to find in search.
- **Benefit:** Searching for DoOrDie is more likely to lead to DoOrDie.
- **Limitations:** Search rankings are decided by search engines, not by DoOrDie.
- **Evidence:** #91; `src/lib/seo/site-origin.mjs`, `scripts/seo-audit.mjs`

#### Notices, polls and short surveys in the app (`interactive-notices`)

The team can share news, ask a quick poll or survey, or show a short video, at a calm moment and never more than one per visit. A notice waits until nothing else is open, you're not typing and the app has settled, and you can always close it or choose Don't show again. A video plays only after you agree, in YouTube's privacy-enhanced player.

- **Problem:** Important news was easy to miss, and there was no quick way to tell the team what you think.
- **Benefit:** You hear about what matters and can answer in a tap, without interruptions mid-entry.
- **Limitations:** What appears depends on what the team publishes; there may be none.
- **Evidence:** #98; `src/lib/popups/delivery.ts`, `src/components/popups/popup-host.tsx`, `src/components/popups/popup-card.tsx`

### All changes only (listed with their state, no chapter)

#### Speak to Echo in English (`echo-voice-english`)

Where the team has switched it on and your device supports it, you can say your study day instead of typing it. Speech is recognised on your own device, in English only, and the words appear for you to check before Echo reads them. Nothing starts the microphone until you choose to speak, and the speech model downloads only when you ask for voice.

- **Problem:** Typing a long update on a phone is slow.
- **Benefit:** Saying it can be quicker, with the same review before anything is saved.
- **Limitations:** English only. No setting turns on Hindi or Hinglish speech. Tested with synthetic speech so far; the team keeps it off for students until it passes testing with real voices. Needs a device that can run the speech model.
- **Evidence:** #96, #106, #107; `src/components/echo/echo-voice.tsx`, `src/components/echo/voice-engine.ts`, `src/lib/echo/browser/capabilities.ts`, `src/components/echo/availability.ts`

#### Other spoken languages in Echo (`echo-other-spoken-languages`)

Hindi and Hinglish speech recognition is not available. Hindi and Hinglish speech did not pass testing, and no setting can turn it on. Typed text in those languages is a separate thing and is read as described for typed entry.

- **Problem:** Recognising speech that isn't accurate enough would put wrong updates in front of you.
- **Benefit:** Echo doesn't offer what it can't yet do well.
- **Limitations:** Not available to anyone.
- **Evidence:** #96, #107; `src/components/echo/availability.ts`

#### Search that opens instantly and closes cleanly (`search-and-shortcuts`)

Search finds How to fill on any page, and Escape always closes it. Search lists "How to fill this page" and finds it by "htf". A quick Escape right after opening search used to be missed; the search panel now listens for it while it's open.

- **Problem:** A shortcut that sometimes doesn't respond feels broken.
- **Benefit:** Keyboard users can rely on search.
- **Evidence:** #95; `src/components/layout/command-palette.tsx`

#### Focus checks its credit efficiently (`focus-credit-verification`)

After adding study time, Focus reads back only the journal days it credited to confirm they're there. Instead of reading your whole account, the check asks the server for just the days involved, which keeps it quick and light.

- **Problem:** Confirming a save by reading everything again is slow and uses more data.
- **Benefit:** Confirmation is quick and uses little data.
- **Evidence:** #107; `src/components/focus/focus-summary.tsx`, `supabase/migrations/20261227120000_echo_focus_release.sql`

### Administration (not shown to students)

#### Data Guardian in the Admin Center (`data-guardian-center`)

Super Admins monitor backups, verify backup packages and run controlled, previewed recoveries. Recovery needs a plan signed with an offline key, a recent password sign-in, the account typed again and switches that are off by default.

- **Problem:** Recovering a student's records needs strict controls.
- **Benefit:** Recovery is possible without being easy to misuse.
- **Limitations:** Super Admin only. Execution switches are off by default.
- **Evidence:** #93; `src/app/(product)/(admin)/admin/data-guardian/page.tsx`, `supabase/migrations/20261225120000_data_guardian.sql`

#### Popup Studio for the team (`popup-studio-admin`)

Admins design, target, test, schedule and measure in-app campaigns, with an emergency pause. Campaigns are built from blocks with a live preview of the real dialog, checked links and permissions enforced on the server and in the database.

- **Problem:** The team had no safe way to reach students inside the app.
- **Benefit:** Messages reach students carefully and measurably.
- **Evidence:** #98; `src/app/(product)/(admin)/admin/popups/page.tsx`, `supabase/migrations/20261226120000_popup_studio.sql`

#### Runtime controls for Echo and Focus (`runtime-controls`)

Super Admins switch Echo's audience, inputs and saving, and Focus, without a new deployment. Five platform settings start off. The server enforces Echo's saving and inputs on its own; Focus's switch decides what the app offers.

- **Problem:** New capabilities need to be turned on in stages and off quickly.
- **Benefit:** Releases can be staged and paused safely.
- **Limitations:** Super Admin only.
- **Evidence:** #107; `src/lib/runtime-features.ts`, `src/components/features/runtime-features.tsx`, `src/lib/platform/validate.ts`

### Superseded (history only)

#### The app-wide tour and static entry guides (`feature-tour-and-entry-guides`)

Replaced by per-form walkthroughs and How to fill. PR #86 added a tour button to every page and example entries to each entry guide; PR #89 replaced both with interactive walkthroughs, and PR #95 put How to fill beside each page's title.

- **Problem:** A general tour didn't teach any one form well.
- **Benefit:** Walkthroughs teach each form on its own.
- **Evidence:** #86, #89; `src/lib/walkthroughs/registry.ts`

#### The dock's Plus button and the Log today pill (`dock-plus-and-pill`)

The bare Plus (PR #89) became a Log today pill (PR #97), which the Crown replaced (PR #111). The states it shows were kept. Nothing logged, logged, wheel open and loading carry over to the Crown, and accounts without Daily Capture still get the plain Plus.

- **Problem:** A bare plus didn't say what it did.
- **Benefit:** The Crown says it in words.
- **Evidence:** #89, #97, #111; `src/components/layout/dock-today.tsx`

#### The three-theme lineup (`three-theme-lineup`)

PR #88 kept three themes; PR #94 added Crimson Liquid Glass as the fourth. Four older themes stay retired. Accounts that had chosen a retired theme open in Lavender, on every device and in the offline page.

- **Problem:** Too many half-maintained themes.
- **Benefit:** Four themes, each finished.
- **Evidence:** #88, #94; `src/lib/theme.ts`

#### Echo as a demo-only release candidate (`echo-demo-only-phase`)

PR #96 merged Echo with everything off and saving refused on real accounts; PR #107 made typed Echo possible for accounts behind runtime controls. The release decisions of PR #96 (no typed saving on real accounts) were replaced by PR #107's staged rollout. Voice decisions are unchanged.

- **Problem:** Echo needed proof on the demo before reaching accounts.
- **Benefit:** A staged path from demo to accounts.
- **Evidence:** #96, #107; `src/lib/echo/config.ts`


## Release notes

Shown to students under All changes when `Shown to students` is yes. The others stay in this document.

| Id | Title | Category | Audience | PRs | Shown to students |
| --- | --- | --- | --- | --- | --- |
| `page-headings` | Each page's heading is its name | guidance | students | #86 | yes |
| `feedback-read-state` | Feedback answers marked read only when shown | reliability | students | #86 | yes |
| `push-subscription-writes` | Notification subscriptions written by the server only | privacy-security | administrators | #86 | no |
| `dependency-audit` | No known vulnerable dependencies; ESLint 9 | developer | developers | #86 | no |
| `offline-cache-bound` | A bounded offline cache | developer | developers | #86 | no |
| `revision-prefetch` | Pages loaded ahead of time follow the new menu | developer | developers | #87 | no |
| `retired-themes-fallback` | Older themes open in Lavender | redesign | students | #88 | yes |
| `shared-domain-rules` | One copy of each scoring rule | developer | developers | #89 | no |
| `walkthrough-progress-sync` | Walkthrough progress follows your account | guidance | students | #89 | yes |
| `seo-audit-ci` | Search checks on every change | developer | developers | #91 | no |
| `social-cards` | A preview card for each public page | redesign | public | #91 | yes |
| `analytics-events` | Public-site analytics that record what they should | administration | administrators | #91 | no |
| `help-location-wording` | Help's new place, described on the public pages | guidance | public | #92 | yes |
| `combined-consistency` | Three changes made to agree | developer | developers | #92 | no |
| `signed-status-reports` | Signed backup status reports | administration | administrators | #93 | no |
| `older-tab-update` | An older tab asks to update instead of saving over newer changes | reliability | students | #94 | yes |
| `landscape-layout` | A layout for short landscape screens | developer | developers | #95 | no |
| `microphone-off-by-default` | The microphone is switched off unless voice is offered | privacy-security | students | #96 | yes |
| `rollout-switches-fail-closed` | Mistyped switches mean off | administration | administrators | #96 | no |
| `invitation-time-limit` | The dock's invitation stops within five seconds | guidance | students | #97 | yes |
| `popup-answer-retention` | Poll and survey answers kept for a limited time | privacy-security | students | #98 | yes |
| `popup-csp-origins` | Exactly two new video origins allowed | developer | developers | #98 | no |
| `creator-structured-data` | Structured data for the creator page | developer | developers | #99 | no |
| `goal-period-fix` | Weekly goals judged over the right week | reliability | students | #100 | yes |
| `weekly-habit-targets` | Weekly habit targets up to seven days' worth | reliability | students | #100 | yes |
| `home-film-bytes` | The home page downloads no video until asked | redesign | public | #102 | yes |
| `coach-answers-at-once` | The Study Coach answers at once | redesign | students | #103 | yes |
| `loader-attributions` | Loader attributions | developer | developers | #103 | no |
| `echo-focus-loaders` | Echo and Focus wait like the rest of the app | redesign | students | #104 | yes |
| `privacy-policy-consent` | The privacy policy explains how to change your choice | privacy-security | public | #105 | yes |
| `echo-focus-walkthroughs-v2` | Echo and Focus walkthroughs follow the new screens | guidance | students | #106 | yes |
| `echo-commit-hardening` | Echo's save checked against an adversarial review | privacy-security | administrators | #107 | no |
| `private-document-guard` | The app's pages reload if a marketing tag is found | developer | developers | #107 | no |
| `focus-capsule-position` | Focus's minimised session sits beside the wider dock | navigation | students | #108 | yes |
| `diary-walkthrough-v2` | The diary walkthrough follows the new diary | guidance | students | #110 | yes |
| `upload-pending-signal` | Attachments report pending uploads | developer | developers | #110 | no |
| `wheel-origin` | The wheel rises from the Crown | navigation | students | #111 | yes |
| `dock-width-variable` | One published dock width | developer | developers | #111 | no |
| `browser-test-suites` | Browser test suites for each area | developer | developers | #89 #94 #96 #98 #99 #100 #102 #103 #107 #110 | no |

