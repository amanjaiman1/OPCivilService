# Project DISCOVER: experience map

How a student moves through "Discover — What's New in DoOrDie" for **The Next Chapter** (pull requests #86 to #111). Every step is a real address, so a link, a refresh, a bookmark and the phone's back gesture land where they should.

## 1. The journey

| Stage | What the student sees | What they can do | Where |
| --- | --- | --- | --- |
| **Arrive** | The welcome in four scenes: who it's from (the DoOrDie mark), what's possible (the release's six symbols gathering), the reveal ("The Next Chapter", "Discover what's possible.", "Less managing. More preparing.") and the invitation | Explore what's new (guided), Browse all changes (independent), Skip intro | `/discover`, `/discover/the-next-chapter` |
| **Explore** | Guided: the chapters in order, picking up where they left off. Independent: the gallery's ten exhibits, each in its own art | Open a chapter, or an exhibit, which opens its chapter at its feature | the overview's gallery and chapter list |
| **Experience** | "Experience it": samples on made-up records, each marked "Sample · nothing is kept" | Try it, play, End sample (or Escape) | step 03 of each chapter |
| **Understand** | "What changed" (lead features, before-and-after evidence, supporting features) and "Why it matters" (each lead feature's Before and Now) | Read, compare with the slider, open a supporting feature's details | steps 01 and 02 |
| **Use** | "Use it yourself": the real feature's buttons, each with what this account can do | Open the real page, form, surface or walkthrough, only on a click | step 04 |
| **Continue** | The chapter's foot | Mark explored and continue, Finish exploring on the last chapter, or go back | the foot of each chapter |
| **Close** | "Everything we build begins with your journey." / "Now make it yours." and what was explored | Go to Home, See all changes, Explore again | `/discover/the-next-chapter/complete` |

## 2. Addresses

| Address | Page |
| --- | --- |
| `/discover` | the latest release's overview (until one is published: the newest in the catalog) |
| `/discover/history` | every release, newest first, each with its status |
| `/discover/<release>` | the release's overview |
| `/discover/<release>/<chapter>` | one chapter; `#<feature>` lands on one feature |
| `/discover/<release>/all-changes` | All changes, with a search |
| `/discover/<release>/complete` | the closing |

The 12 addresses for The Next Chapter are built ahead (`generateStaticParams`); anything else is a 404 (`dynamicParams = false`). `history`, `all-changes` and `complete` can't be a release's or a chapter's id: the validator refuses them.

## 3. Progress, and when it changes

| Event | Written | Effect |
| --- | --- | --- |
| Opening a chapter | `open` | the resume point becomes that chapter; the record is "started" |
| Mark explored and continue | `chapter-done` | the chapter joins the explored list; the resume point moves to the next unexplored one |
| Finish exploring (last chapter) | `chapter-done`, then `complete` | "completed"; the closing opens |
| Explore again | `replay-release` | the resume point goes back to chapter 1; nothing explored is undone |
| Scrolling, staying, opening a sample, arrow keys, the rail | nothing | a chapter is never explored by being seen |

The record holds only the revision, the status, a time, the explored chapter ids, the resume point and the highest announcement seen. It lives in `profile.discover`, rides the ordinary sync and is merged across devices like walkthrough progress. It is written only when it changes, only for the account it belongs to, and only once the account's records are loaded. In the interactive demo it stays in memory and is gone on the next load.

What the overview says comes from the record:

| Status | Welcome | Main button | Note |
| --- | --- | --- | --- |
| new | plays once (unless reduced motion, or already played in this sitting) | Explore what's new | none |
| started | settled | Continue where you left off | "You've explored 1 of 7 chapters. Next: Chapter 02, A More Personal Space." |
| completed | settled | Explore again | "You've explored all 7 chapters." |

## 4. Who sees what

| Viewer | Discover | Availability shown | Samples | Use it yourself |
| --- | --- | --- | --- | --- |
| A student, on a Vercel Preview or a local build | the workspace | the account's own: "Available to you", "Not on for your account yet", "Coming later"… | all, Echo's where the build offers Echo to the demo | only what the account really has; the rest says why, in the same words |
| The interactive demo | the workspace on the sample account | "Try it in the demo" | all | the demo's own features (nothing is kept) |
| Anyone on production | nothing: every Discover address is a 404 | — | — | — |

Nothing links to Discover yet: no menu entry, no dock change, nothing on Home, in Help or in Settings. Phase 03 adds the entry points when a release is published.

## 5. Keyboard and screen readers

- Each page has one `h1`, which takes focus on arrival (or the feature an address names), so a screen reader starts at the right place; the tab names the page ("Intelligent Preparation · Discover · DoOrDie").
- ArrowLeft and ArrowRight move between chapters from anywhere that isn't a field or a sample; Home and End do it in the rail.
- In the welcome, Skip intro is the first control; pressing it settles the intro and moves to Explore what's new. Reaching any other control settles it first, so nothing is focused while invisible.
- Escape ends a running sample and returns to its Try it; inside the dock sample it closes the wheel first.
- Every sample's state changes are announced politely; All changes announces how many changes match a search.

## 6. Failure and edge cases

| Case | What happens |
| --- | --- |
| A sample's code fails to load (offline) | the card says so and offers Try again |
| Echo isn't offered to the demo by this build | Echo's card explains the three steps in words, with nothing to run |
| An account's runtime controls haven't answered | "Checking", and the button isn't offered |
| The account changes while a sample runs | the sample ends itself; nothing carries into the other account |
| A chapter is removed in a later revision | its id drops out of the record; the rest is kept |
| Two devices explore at once | the merge keeps every chapter either explored, the later resume point, completed if either completed |
