# DoOrDie 2.0: publishing kit

Copy for posting the film and its cut-downs. Every statement below is checked
in [REVELATION_FEATURE_COVERAGE.md](REVELATION_FEATURE_COVERAGE.md) (Claims
checked).

## YouTube

**Title**

```text
DoOrDie 2.0 | Your Ambition. Engineered. | Official Product Film
```

**Description**

```text
DoOrDie 2.0. Your ambition. Engineered.

Great ambitions deserve greater clarity. DoOrDie brings planning, study tracking, revision and performance insights together in one place, built for Civil Services aspirants.

Plan with purpose: shape your year, month and week in the Roadmap, and set goals and habits in your own words.
Execute with discipline: capture your study day in one place, and watch your progress update across the app.
Strengthen what you know: revise at growing gaps, learn from your mistakes, and link current affairs to your syllabus.
Improve with clarity: see where your mock marks are lost, how consistent your study has been, and what the Study Coach suggests. It changes your plan only when you confirm.

Free to use: no paid plan, no trial and no ads.
Start for free: https://itsdoordie.site

Make every day count.

Chapters
00:00 The ambition
00:10 The revelation
00:21 Plan with purpose
00:40 Execute without friction
01:00 Make knowledge last
01:18 Turn effort into intelligence
01:37 Designed around you
01:55 The final statement

Filmed in the real DoOrDie app with a made-up demonstration account. The narration is a synthetic voice.
Music: an original score. Piano samples: Salamander Grand Piano by Alexander Holm, licensed under CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/). MP3 copies from https://tonejs.github.io/audio/salamander/, re-pitched, filtered and mixed into the score.
DoOrDie is independent and not affiliated with UPSC.
Created by Aman Jaiman, Software Engineer & Creator of DoOrDie.
```

Notes on the description:

- "Great ambitions deserve greater clarity." is the home page's own statement
  (`src/content/home.ts`, `HERO.statement`). The second sentence follows the
  home page's introduction.
- The four lines are the film's four phrases, and the home page's four stages.
- Each chapter time is its act's start (`src/revelation/timeline.json`: 0.0,
  10.0, 21.4, 40.8, 60.8, 78.2, 97.8, 115.2 s), rounded down to the second, so
  a chapter link never skips the start of its act. The list starts at 00:00, as
  YouTube's chapters need.
- "Free to use: no paid plan, no trial and no ads" restates the home page's FAQ.
- The piano line is the attribution that CC BY 3.0 requires, word for word as
  in [REVELATION_CREDITS.md](REVELATION_CREDITS.md).

**Tags**

```text
DoOrDie, DoOrDie 2.0, UPSC, UPSC preparation, UPSC preparation tracker, UPSC study tracker, UPSC study planner, civil services preparation, UPSC CSE, UPSC revision, spaced revision, mock test analysis, study heatmap, daily study journal, study planner
```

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

## Publication checklist (owner)

- [ ] Watch the master, the commercial and the teaser to the end, with sound.
- [ ] Check every claim against [REVELATION_FEATURE_COVERAGE.md](REVELATION_FEATURE_COVERAGE.md).
- [ ] Decide on the "2.0" name. It is the campaign's name: the app has no
      "2.0" version number (`package.json` says 0.1.0), and no release metadata
      was changed.
- [ ] Confirm the URL, https://itsdoordie.site (`PRODUCTION_ORIGIN` in
      `src/lib/seo/site-origin.mjs`).
- [ ] Check the exam date. The desk's calendar rings 23 May 2027 as "Prelims",
      and the dashboard counts 171 days to it. Both come from the demo
      account; compare them with UPSC's published calendar.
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
