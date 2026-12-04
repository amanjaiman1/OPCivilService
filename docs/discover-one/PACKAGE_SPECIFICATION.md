# Discover package specification

A Discover package is one release of DoOrDie in a single `.discover.json`
file. Express Studio uploads it, checks it on the server, previews it on the
real Discover pages and publishes it. It is the same release manifest Creative
Studio edits, wrapped in a small envelope, plus the improvements and notes the
release describes itself.

This page was generated from `src/lib/discover/package-kit.ts` at the commit
that added it. The authoritative copy is the one Release Studio serves:
Admin Center → Release Studio → **Prepare with AI** → **Download the kit**.
It is built from the validator's own constants, so it can't drift from what
the server accepts.

- Example: [`examples/the-next-evolution.discover.json`](examples/the-next-evolution.discover.json)
  (pull requests #112 to #114). A test holds it identical to
  `src/lib/discover/packages/the-next-evolution.discover.json` and valid.
- Reader: `src/lib/discover/package.ts` (`readPackage`, `checkPackage`).
- Limits: `src/lib/discover/package-format.ts`, `src/lib/discover/validate.ts`.

## Before the validator: the file itself

| Check | Limit |
| --- | --- |
| File size, as uploaded | 1,000,000 bytes (a backup carries its frozen revision beside the package) |
| The release, as JSON | 200,000 bytes |
| Nesting depth | 12 |
| Parts (every value) | 25,000 |
| Keys in one object | 120 |
| Items in one list | 400 |
| One string | 4,000 characters |
| Forbidden keys | `__proto__`, `constructor`, `prototype` |
| Envelope keys | `format`, `formatVersion`, `release`, `prepared`, `backup` only |
| `format` | exactly `doordie.discover-package` |
| `formatVersion` | `1` (the only version this build reads) |

A bare manifest (no envelope) is accepted too, as Creative Studio's import was.

## Safe adjustments, each shown to the owner

The reader changes a value or drops an optional field; it never removes an item
from a list, so every place the report points to still matches the file.

| Found | Becomes |
| --- | --- |
| `status` other than `draft` | `draft` (a file never publishes anything) |
| `revision` other than 1 | `1` |
| `publishedAt`, `announcement.popupCampaignId` | removed |
| An unknown chapter layout, art or motion | `editorial`, `horizon`, `calm` |
| `split-demo` with no sample left | `editorial` |
| An unknown gallery art or size | `guidance`, `standard` |
| A feature `visual` of `before-after` | `spotlight` (pictures come from the repository only) |
| A sample (demonstration) this build doesn't have | removed; the chapter explains itself in words |
| A `backup` part | kept for the record, never imported |

## Refused, with a fix offered where one is possible

| Problem | Fix in the page |
| --- | --- |
| A destination this build doesn't have | choose a supported one, or remove the button |
| A walkthrough or surface it doesn't have | choose one, or remove the button |
| A button that starts a missing sample | remove the button |
| Words too long, markup, links, absolute claims | edit the words in place |
| `previousReleaseId` that isn't a published release | unlink it |
| An improvement id this build already uses | none: prepare the package again |
| A range overlapping a published or archived release, an id or address already taken, an unmerged pull request the audit knows | none |
| Staff-only work marked public | none |

Warnings don't block: an improvement described but placed nowhere, a sample
built for an earlier change, two improvements with the same name, no `evidence`
note anywhere.

## The Discover package (format version 1)

One JSON file, named `<release-id>.discover.json`, at most 200 KB, holding exactly:

```json
{ "format": "doordie.discover-package", "formatVersion": 1, "release": { … }, "prepared": { "by": "…", "at": "ISO time", "notes": "…" } }
```

`prepared` is optional. No other top-level keys. Every object accepts only the keys listed here: an unknown key is refused.

### `release`

| Key | Rule |
| --- | --- |
| `id`, `slug` | lower-case words joined by single hyphens, at most 48 characters; not `history`. Use the same value for both. |
| `schemaVersion` | `1` |
| `revision` | `1` |
| `status` | `"draft"` (a package never publishes anything) |
| `kind`, `category` | category is one of `major-release`, `feature-update`, `experience-refinement`, `reliability-update`, `seasonal-update`; kind is `major` for `major-release`, else `minor`. Only a major release can be announced. |
| `name` | optional working name, at most 80 characters (students don't see it) |
| `title` | at most 60 characters |
| `subtitle` | at most 120 |
| `summary` | at most 320 |
| `previousReleaseId` | optional: the id of the latest published release, whose range ends before this one starts |
| `source` | `repository` (owner/name), `firstPr`, `lastPr`, `baseCommit` (main before the first PR, 40 hex), `targetCommit` (main after the last, 40 hex), `auditedAt` (ISO UTC), `includedPrs`, `excludedPrs` (ascending; together exactly every number from firstPr to lastPr; first and last must be included) |
| `availability` | `{ students, demo, public }`, each true or false |
| `announcement` | `{ enabled, announceRevision: 1, invitation }`; enabled only for a major release |
| `announcement.invitation` | optional: `headline` (3 to 90), `message` (≤ 160), `action` (≤ 32), optional `eyebrow` (≤ 40), `appearance` (`spotlight`, `calm`, `celebration`), `audience` (`everyone`, `active`), `timing` (`next_opening`, `safe_moment`) |
| `chapters` | 1 to 12 chapters (below) |
| `releaseNotes` | ids of notes to list under All changes (from `definitions.notes`) |
| `gallery` | optional, 1 to 16 exhibits (below) |
| `completion` | optional `{ headline (≤ 90), message (≤ 360) }` for the closing page |
| `definitions` | `{ features: [...], notes: [...] }`: what this release describes (below) |

### A chapter

| Key | Rule |
| --- | --- |
| `id` | an id, unique in the release; not `all-changes` or `complete` |
| `eyebrow` | optional, ≤ 24 ("Chapter 01") |
| `title` | ≤ 48 |
| `headline` | ≤ 90 |
| `introduced`, `matters` | ≤ 360 each: what changed, and why it matters to a student |
| `features` | 1 to 24 `{ feature, role }`, role `lead` or `supporting`; at least one lead; each feature in one chapter only |
| `presentation` | `{ layout, art, motion }`: layout `editorial`, `split-demo`, `gallery`, `before-after`, `quiet`; art `echo-orb`, `focus-clock`, `notebook`, `dock`, `themes`, `walkthrough`, `shield`, `horizon`; motion `still`, `calm`, `lively` |
| `demonstration` | optional `{ id, fallback: "explain" }`: a registered sample that shows one of the chapter's features |
| `actions` | up to 4 buttons, label ≤ 40: `{ kind: "open", label, destination }`, `{ kind: "surface", label, surface }`, `{ kind: "walkthrough", label, walkthrough }`, `{ kind: "demonstration", label, demonstration }`, `{ kind: "release-notes", label }` |
| `evidence` | optional false to hide the repository's before-and-after pictures |

### A gallery exhibit

`{ id, feature, chapter, label (≤ 24), headline (≤ 60), statement (≤ 200), art, size }`: the feature must be in that chapter; art `echo-orb`, `focus-ring`, `intent-structure`, `solace-paper`, `flow-stages`, `fluid-loaders`, `crimson-glass`, `dock`, `guidance`, `trust`; size `hero`, `large`, `wide`, `standard`.

### `definitions.features` (at most 80)

| Key | Rule |
| --- | --- |
| `id` | an id no improvement of this version already uses (see the registry) |
| `project` | ≤ 40, the internal project name ("ASCEND") |
| `name` | ≤ 80, what a student calls it |
| `summary`, `problem`, `benefit` | ≤ 200 each: one sentence; the difficulty it removes; what gets easier |
| `detail` | ≤ 600: a few accurate sentences |
| `sourcePrs` | 1 or more, ascending, all from this release's `includedPrs` |
| `sourceFiles` | 1 to 12 repository paths that implement it at the target commit |
| `commits` | optional, 1 to 12 commits (7 to 40 hex) |
| `evidence` | optional, ≤ 300: what you checked in the merged code (for the owner; students never see it) |
| `category` | `major-capability`, `redesign`, `navigation`, `guidance`, `reliability`, `privacy-security` |
| `availability` | one of: `{ "kind": "feature", "feature": <product feature> }`, `{ "kind": "background" }`, `{ "kind": "public" }`, `{ "kind": "echo", "input": "workspace" \| "typed" \| "voice" }`, `{ "kind": "focus" }` |
| `reach` | `any`, `cloud`, `demo`, `public` |
| `limitations` | up to 6 sentences, ≤ 200 each (may be empty) |
| `destination`, `walkthrough`, `demonstration` | optional registered ids |
| `steps` | optional, 1 to 5 short steps (≤ 140 each): "Experience it" shows them when a chapter has no sample |
| `visual` | `spotlight`, `gallery`, `card`, `list` |
| `publicSafe` | true only for what anyone may read about on the public website |
| `notesOnly` | true to list it under All changes instead of a chapter |

### `definitions.notes` (at most 60)

`{ id, title (≤ 80), detail (≤ 600), category, sourcePrs, sourceFiles?, commits? }`: smaller changes students read under All changes. Category as for features; pull requests from this release only.

### Words

Plain text only: no HTML, Markdown, links, backticks or addresses. No absolute promises ("100%", "guaranteed", "never fails", "completely secure"). Don't name retired themes, and don't offer Hindi or Hinglish speech.

### What DoOrDie does with it

- Checks everything above on the server, and refuses a range that overlaps a published release, an id it already has, or pull requests its own audit knows weren't merged.
- Replaces a presentation it doesn't draw with the nearest it does, and leaves out a sample it doesn't have, showing each change to the owner.
- Stores it as a draft. The owner previews the real pages, confirms the facts and publishes; nothing is published or announced by uploading.

## What this version of DoOrDie supports

### Destinations (`destination`, `open` actions)

| Id | Opens | Address | Where |
| --- | --- | --- | --- |
| `home` | Home | `/dashboard` | the app |
| `journal` | Daily Journal | `/journal` | the app |
| `goals` | Short Term Goals | `/goals` | the app |
| `goals-new` | a new goal in Short Term Goals | `/goals?new=1` | the app |
| `habits` | My Habits | `/habits` | the app |
| `habits-new` | a new habit in My Habits | `/habits?new=1` | the app |
| `health` | My Health | `/wellbeing` | the app |
| `roadmap` | Roadmap | `/roadmap` | the app |
| `revision` | Revision | `/revision` | the app |
| `mocks` | Mock Analytics | `/mocks` | the app |
| `mistakes` | Mistake Tracker | `/mistakes` | the app |
| `current-affairs` | Current Affairs | `/current-affairs` | the app |
| `diary` | Personal Diary | `/diary` | the app |
| `diary-new` | a new entry in your Personal Diary | `/diary?new=1` | the app |
| `announcements` | Announcements | `/announcements` | the app |
| `settings` | Settings | `/settings` | the app |
| `settings-appearance` | Appearance in Settings | `/settings#appearance` | the app |
| `settings-walkthroughs` | the walkthrough library in Settings | `/settings#walkthroughs` | the app |
| `public-home` | the DoOrDie home page | `/` | public website |
| `negative-marking-calculator` | the UPSC negative marking calculator | `/resources/upsc-negative-marking-calculator` | public website |
| `mock-test-tracker` | the UPSC mock test tracker page | `/upsc-mock-test-tracker` | public website |
| `mistake-notebook-guide` | the mistake notebook guide | `/blog/upsc-mistake-notebook` | public website |
| `public-resources` | the free preparation tools | `/resources` | public website |
| `creator` | the creator page | `/creator` | public website |
| `privacy-analytics` | how analytics consent works | `/privacy-policy#analytics` | public website |
| `demo` | the interactive demo | `/demo` | public website |

### Samples (`demonstration`)

Use one only when it shows the improvement as it works now; the owner checks it in the preview. Without one, give the feature `steps`.

| Id | Title | What a student tries | Built for |
| --- | --- | --- | --- |
| `echo-instruction-to-proposal` | From a sentence to reviewed changes | Type a study day and go through Echo's Tell, Review and Done on a sample account, with nothing of yours read or saved. | echo-typed-entry, echo-review, echo-save-outcomes |
| `focus-session-preview` | A Focus session in a minute | Choose a mode, start a sample session on a fast clock, pause it, take a break and see what the summary would add to a journal. | focus-mode, focus-journal-credit, focus-history-insights |
| `intent-goal` | Write a goal | Write a goal in your own words and see what the form understands, and which record would keep it up to date. | intent-goals |
| `intent-habit` | Write a habit | Write a habit and see whether your records keep it, or whether you tick it off yourself. | intent-habits |
| `solace-diary-writing` | Write and finish an entry | Browse a made-up diary, read an entry, write a new one, watch it save and press Finish, in a copy that keeps nothing. | diary-library, diary-reading, diary-writing, diary-autosave-finish |
| `personal-note-navigation` | Personal note | Tap Personal note on a copy of the dock and watch it arrive, then go back Home. | personal-note-shortcut |
| `dock-interaction` | The dock and its wheel | Open the command wheel on a copy of the dock and log the sample's day, so Log today turns into Logged. | radial-command-dock, log-today-crown, dock-arrivals |
| `appearance-preview` | Try every theme | Preview the four themes on real components, without changing the theme you've chosen. | four-themes, crimson-liquid-glass |
| `daily-capture-connected` | One entry, connected | Record the Daily Capture walkthrough's sample entry and see what it changes in every connected module. | form-walkthroughs, intent-connected-progress |
| `fluid-loaders` | Waiting, done well | See Liquid Ripple and Three-Body, and how each looks with reduced motion and transparency. | liquid-ripple, three-body, comfortable-motion |
| `responsive-walkthrough` | A walkthrough on a phone | See How to fill and a walkthrough on a phone, as captured from the real app. | walkthroughs-on-phones, how-to-fill |

### Walkthroughs (`walkthrough`): `home`, `daily-capture`, `focus`, `echo`, `journal`, `goals`, `habits`, `roadmap`, `subjects`, `revision`, `life`, `sleep`, `mocks`, `current-affairs`, `library`, `mistakes`, `diary`, `performance-review`, `coach`, `knowledge-graph`, `feedback`, `product-review`

### Surfaces (`surface` actions): `capture`, `focus`, `echo`, `help`, `appearance`

### Presentation

- Chapter layouts: `editorial`, `split-demo`, `gallery`, `before-after`, `quiet`. `split-demo` needs a sample; `before-after` suits a chapter with the repository's before-and-after pictures.
- Chapter art (drawn by the app from the theme): `echo-orb`, `focus-clock`, `notebook`, `dock`, `themes`, `walkthrough`, `shield`, `horizon`.
- Motion: `still`, `calm`, `lively` (reduced motion is always still).
- Gallery art: `echo-orb`, `focus-ring`, `intent-structure`, `solace-paper`, `flow-stages`, `fluid-loaders`, `crimson-glass`, `dock`, `guidance`, `trust`; sizes: `hero`, `large`, `wide`, `standard`.
- Feature visuals in a package: `spotlight`, `gallery`, `card`, `list`.
- Building blocks: an editorial introduction (`introduced`), why it matters with a Before/Now pair for each lead (`problem`, `benefit`), step-by-step explanations (`steps`), samples, the gallery, buttons to the real thing, All changes with release notes, and the closing words (`completion`).

### Before-and-after pictures (code only)

Pictures come from the repository and are tied to their improvements; a package can't add them.

| Pair | Improvement | Caption |
| --- | --- | --- |
| `intent-goal-form` | `intent-goals` | The goal form on opening, as INTENT changed it: seven fields and three choices before, one sentence after. Short Term Goals has been redesigned since; it still starts from one sentence. |
| `intent-habit-form` | `intent-habits` | The habit form on opening, as INTENT changed it: 31 choices before, one sentence after. My Habits has been redesigned since; it still starts from one sentence. |
| `solace-library` | `diary-library` | The Personal Diary on opening: a list beside an empty editor before, a library to write from and read back after. |
| `flow-echo-review` | `flow-guided-paths` | Echo's review: every detail at once before, one decision at a time after. |
| `dock` | `radial-command-dock` | The dock at the start of this release, and the dock now: Home, the Crown with Log today, and Personal note. |

### Product features (`availability.feature`): `journal`, `goals`, `life`, `revision`, `dashboard`, `roadmap`, `habits`, `coach`, `currentAffairs`, `mistakes`, `library`, `heatmap`, `subjects`, `mocks`, `knowledgeGraph`, `performanceReview`, `diary`, `announcements`, `settings`, `focus`, `echo`

### Release categories: `major-release` (Major release), `feature-update` (Feature update), `experience-refinement` (Experience refinement), `reliability-update` (Reliability update), `seasonal-update` (Seasonal update)
