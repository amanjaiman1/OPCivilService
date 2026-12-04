# DoOrDie 2.0: publishing kit

Copy for posting the film (version 2, 171.8 s) and its cut-downs (30 s and
15 s). Every statement below is checked in
[REVELATION_FEATURE_COVERAGE.md](REVELATION_FEATURE_COVERAGE.md) (Claims
checked). Before posting, the owner decides how to present Focus Mode and Echo
(see [Focus Mode and Echo](#focus-mode-and-echo)).

## YouTube

**Title**

```text
DoOrDie 2.0 | Your Ambition. Engineered. | Official Product Film
```

**Description**

```text
DoOrDie 2.0. Your ambition. Engineered.

Great ambitions deserve greater clarity. DoOrDie brings planning, study tracking, revision and performance insights together in one place, built for Civil Services aspirants.

Plan with purpose: follow your year, month and week on the Roadmap's Journey, plan the week ahead in the Planning Studio, and set goals and habits in a single sentence.
Execute with discipline: open Daily Capture from the Crown at the centre of the dock, log your study day in one form, and watch your progress update across the app. Study in Focus Mode and add the time to your journal, or type your day to Echo and confirm each change before it is saved.
Strengthen what you know: revise at growing gaps, learn from your mistakes, and link current affairs to your syllabus.
Improve with clarity: see where your mock marks are lost, how consistent your study has been, and what the Study Coach suggests. It changes your plan only when you confirm.
And keep a Personal Diary that is private to you and feeds nothing else.

Free to use: no paid plan, no trial and no ads.
Start for free: https://itsdoordie.site

Make every day count.

Chapters
00:00 The ambition
00:10 The revelation
00:21 Plan with purpose
00:48 Execute without friction
01:30 Make knowledge last
01:48 Turn effort into intelligence
02:07 Designed around you
02:35 The final statement

Filmed in the real DoOrDie app with a made-up demonstration account. The narration is a synthetic voice.
Music: an original score. Piano samples: Salamander Grand Piano by Alexander Holm, licensed under CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/). MP3 copies from https://tonejs.github.io/audio/salamander/, re-pitched, filtered and mixed into the score.
DoOrDie is independent and not affiliated with UPSC.
Created by Aman Jaiman, Software Engineer & Creator of DoOrDie.
```

If Focus Mode and Echo are not yet switched on for students, use this
"Execute" line instead:

```text
Execute with discipline: open Daily Capture from the Crown at the centre of the dock, log your study day in one form, and watch your progress update across the app. Focus Mode and Echo, shown in the film, are rolling out to students.
```

Notes on the description:

- "Great ambitions deserve greater clarity." is the home page's own statement
  (`src/content/home.ts`, `HERO.statement`). The second sentence follows the
  home page's introduction.
- The four lines are the film's four phrases, and the home page's four stages.
  The diary line uses the app's own words for the Personal Diary ("A private
  place to write. It feeds nothing else.").
- "In a single sentence" is how the Goal Studio and the Habit Studio work
  (Project INTENT, fixed rules). "Type your day to Echo" is deliberate: the film
  shows typed Echo only, so nothing in the copy suggests speaking to it.
- Each chapter time is its act's start (`src/revelation/timeline.json`: 0.0,
  10.0, 21.4, 48.2, 90.93, 108.33, 127.93, 155.0 s), rounded down to the
  second, so a chapter link never skips the start of its act. The list starts at
  00:00 and every chapter is at least 10 seconds long, as YouTube's chapters
  need.
- "Free to use: no paid plan, no trial and no ads" restates the home page's FAQ.
- The piano line is the attribution that CC BY 3.0 requires, word for word as
  in [REVELATION_CREDITS.md](REVELATION_CREDITS.md).

**Tags**

```text
DoOrDie, DoOrDie 2.0, UPSC, UPSC preparation, UPSC preparation tracker, UPSC study tracker, UPSC study planner, civil services preparation, UPSC CSE, UPSC revision, spaced revision, mock test analysis, study heatmap, daily study journal, study planner, UPSC goal tracker, UPSC habit tracker, weekly study plan
```

Add a Focus Mode tag (for example "study focus timer") only once Focus Mode is
switched on for students.

**Captions**: upload `doordie-2.0-revelation.srt` as English.

**Thumbnail options** (each is a still of the real app with the mark, the
wordmark DoOrDie 2.0 and YOUR AMBITION. ENGINEERED.):

| Option | File | What it shows | When to use it |
| --- | --- | --- | --- |
| A | `doordie-2.0-thumbnail-1280.jpg` (full size: `doordie-2.0-thumbnail.png`) | The Lavender Home dashboard on a tilted glass pane, on deep ink | The default. It matches the film's reveal and its end card |
| B | `doordie-2.0-thumbnail-B-1280.jpg` | Dark analytics: Mock Analytics in front of the Study Heatmap, on black | For an audience or post about mock tests and analysis, or a second upload of the film |
| C | `doordie-2.0-thumbnail-C-1280.jpg` | Crimson Liquid Glass: the dashboard and a phone, on a light crimson aura | For a post about themes, personalisation or phones. It is the only light option |

## Posting the 30-second commercial

`doordie-2.0-commercial-30s.mp4`, captions `doordie-2.0-commercial-30s.srt`.

```text
DoOrDie 2.0. Set goals in your own words, capture your study day in one place, and understand more than your mock score. Free, with no ads. https://itsdoordie.site
```

## Posting the 15-second vertical teaser

`doordie-2.0-teaser-15s-vertical.mp4` (9:16), captions
`doordie-2.0-teaser-15s.srt`.

```text
Your entire UPSC preparation, brought together in one place. DoOrDie 2.0 runs in your phone's browser. Start for free: https://itsdoordie.site
```

## Posting what's new

For a post about version 2's new features, with the master or a link to it.
If Focus Mode and Echo are switched on for students:

```text
New in DoOrDie: follow your year, month and week on the Roadmap's Journey, and plan the week ahead in the Planning Studio. Set goals and habits in a single sentence. Log your day from the Crown at the centre of the dock. Study in Focus Mode and add the time to your journal, or type your day to Echo and confirm each change. And write in a Personal Diary that stays private to you. Free, with no ads. https://itsdoordie.site
```

If they are not yet:

```text
New in DoOrDie: follow your year, month and week on the Roadmap's Journey, and plan the week ahead in the Planning Studio. Set goals and habits in a single sentence. Log your day from the Crown at the centre of the dock. And write in a Personal Diary that stays private to you. Focus Mode and Echo are rolling out to students. Free, with no ads. https://itsdoordie.site
```

## Focus Mode and Echo

The film shows Focus Mode (69.4–79.7 s) and typed Echo (79.3–91.7 s), and both
appear as buttons on the Crown's wheel. The production build has them on, but
for signed-in students they also need the Admin Center's runtime controls,
whose production values were not checked, and the release document marks typed
Echo for every student NO-GO for now (details in
[REVELATION_FEATURE_COVERAGE.md](REVELATION_FEATURE_COVERAGE.md#release-status-of-focus-mode-and-echo)).
Before posting, choose one:

1. Confirm both are switched on for students, and use the copy as written.
2. Use the "rolling out" lines above.
3. Cut the Focus and Echo stretch (film frames 2080–2752). The wheel's Focus and
   Echo buttons, and the two Focus and Echo surfaces in Act VIII's orbit, stay
   in the picture, so the "rolling out" lines still fit best.

Whichever you choose: say nothing about Echo by voice, in any language, and
don't call Echo, the Study Coach or INTENT AI.

## Publication checklist (owner)

- [ ] Watch the master, the commercial and the teaser to the end, with sound.
- [ ] Check every claim against [REVELATION_FEATURE_COVERAGE.md](REVELATION_FEATURE_COVERAGE.md).
- [ ] Decide on Focus Mode and Echo (above): switched on for students, the
      "rolling out" lines, or the cut.
- [ ] Decide on the "2.0" name. It is the campaign's name: the app has no
      "2.0" version number (`package.json` says 0.1.0), and no release metadata
      was changed.
- [ ] Confirm the URL, https://itsdoordie.site (`PRODUCTION_ORIGIN` in
      `src/lib/seo/site-origin.mjs`).
- [ ] Check the exam date. The desk's calendar rings 23 May 2027 as "Prelims",
      and the dashboard counts 171 days to it. Both come from the demo
      account, and the app's own calendar (`src/content/upsc-calendar.ts`)
      gives the same date; compare it with UPSC's published calendar.
- [ ] Choose a thumbnail: A, B or C.
- [ ] Upload the captions with each video.
- [ ] Keep the Salamander attribution, the "made-up demonstration account"
      line and the "not affiliated with UPSC" line in the description.
- [ ] Check the downloaded files against the sizes and SHA-256 checksums in
      REVELATION_QC_REPORT.md.
- [ ] On the website, never autoplay with sound and add no splash screen.
      Adopting the film there is a separate change ([REVELATION.md](REVELATION.md),
      Website integration).
- [ ] Check the Remotion licence again if the company grows past three
      employees.
