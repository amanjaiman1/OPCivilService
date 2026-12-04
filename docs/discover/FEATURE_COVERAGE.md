# Project DISCOVER: feature coverage

> **Superseded** as the final record by [FINAL_FEATURE_COVERAGE.md](FINAL_FEATURE_COVERAGE.md), which adds the per-PR table and how #112 to #114 are handled. The chapter-by-chapter view below is still accurate.

What The Next Chapter shows, chapter by chapter, and where each released pull request appears. Generated from the catalog (`releases/the-next-chapter.ts`, `inventory.ts`, `release-notes.ts`) and the page model (`view.ts`), so it matches what the workspace draws. The audit behind it is `MERGED_PR_AUDIT.md`: 26 pull requests inspected from #86 to #111, 24 released, #90 and #109 excluded.

**In short:** 7 chapters with 48 features (15 leads, 33 supporting), 3 more features listed only in All changes (51 in all), 20 smaller fixes for students, 11 samples, 5 before-and-after comparisons from the repository's own evidence, and 10 gallery exhibits. Every one of the 24 released pull requests appears somewhere a student can see it.

## 1. By chapter

"Shown as" is what the chapter does with each feature: a card in What changed and its Before and Now in Why it matters (leads), a detail under "Also in this chapter" (supporting), a sample in Experience it, and before and after where the repository has an authentic pair.

### Chapter 01 · Intelligent Preparation

Samples: `echo-instruction-to-proposal`, `focus-session-preview`, `intent-goal`, `intent-habit`. Before and after: `intent-goal-form`, `flow-echo-review`, `intent-habit-form`.

| Feature | Role | Pull requests | Shown as |
| --- | --- | --- | --- |
| Echo: tell your study day in your own words (`echo-typed-entry`) | lead | #96, #106, #107 | card in What changed, Before/Now in Why it matters; sample `echo-instruction-to-proposal` |
| Focus Mode: Pomodoro, Deep Work, Countdown and Stopwatch (`focus-mode`) | lead | #96, #106, #107, #111 | card in What changed, Before/Now in Why it matters; sample `focus-session-preview` |
| Create a goal by writing what you want (`intent-goals`) | lead | #100, #101 | card in What changed, Before/Now in Why it matters; sample `intent-goal`; before and after |
| Review before anything is saved (`echo-review`) | supporting | #96, #106 | detail in Also in this chapter; sample `echo-instruction-to-proposal` |
| Echo says how far a save went (`echo-save-outcomes`) | supporting | #106, #107 | detail in Also in this chapter; sample `echo-instruction-to-proposal` |
| One clear path through Echo and Focus (`flow-guided-paths`) | supporting | #106, #107 | detail in Also in this chapter; before and after |
| Add focused time to your Daily Journal (`focus-journal-credit`) | supporting | #96, #106, #107 | detail in Also in this chapter |
| Focus history and insights (`focus-history-insights`) | supporting | #96, #106 | detail in Also in this chapter; sample `focus-session-preview` |
| Create a habit by writing what you want (`intent-habits`) | supporting | #100, #101 | detail in Also in this chapter; sample `intent-habit`; before and after |
| See what a save moved (`intent-connected-progress`) | supporting | #100 | detail in Also in this chapter |

### Chapter 02 · A More Personal Space

Samples: `solace-diary-writing`, `personal-note-navigation`. Before and after: `solace-library`.

| Feature | Role | Pull requests | Shown as |
| --- | --- | --- | --- |
| A Personal Diary that opens on your entries (`diary-library`) | lead | #110 | card in What changed, Before/Now in Why it matters; sample `solace-diary-writing`; before and after |
| A writing page made for writing (`diary-writing`) | lead | #110 | card in What changed, Before/Now in Why it matters; sample `solace-diary-writing` |
| Read an entry as a page (`diary-reading`) | supporting | #110 | detail in Also in this chapter; sample `solace-diary-writing` |
| Autosave, a Finish button and an honest save status (`diary-autosave-finish`) | supporting | #110 | detail in Also in this chapter; sample `solace-diary-writing` |
| Your diary stays yours (`diary-privacy-note`) | supporting | #110 | detail in Also in this chapter |
| Personal note, in the dock (`personal-note-shortcut`) | supporting | #108, #111 | detail in Also in this chapter; sample `personal-note-navigation` |

### Chapter 03 · Effortless Navigation

Samples: `dock-interaction`. Before and after: `dock`.

| Feature | Role | Pull requests | Shown as |
| --- | --- | --- | --- |
| The command wheel (`radial-command-dock`) | lead | #89, #96, #97, #111 | card in What changed, Before/Now in Why it matters; sample `dock-interaction`; before and after |
| Log today shows how today stands (`log-today-crown`) | lead | #97, #111 | card in What changed, Before/Now in Why it matters; sample `dock-interaction` |
| A clearer menu (`navigation-hierarchy`) | supporting | #87 | detail in Also in this chapter |
| Home and Personal note greet you (`dock-arrivals`) | supporting | #108 | detail in Also in this chapter; sample `dock-interaction` |

### Chapter 04 · Beauty in Every Detail

Samples: `appearance-preview`, `fluid-loaders`. Before and after: none.

| Feature | Role | Pull requests | Shown as |
| --- | --- | --- | --- |
| Four themes, saved with your account (`four-themes`) | lead | #88, #94 | card in What changed, Before/Now in Why it matters; sample `appearance-preview` |
| Crimson Liquid Glass (`crimson-liquid-glass`) | lead | #94 | card in What changed, Before/Now in Why it matters; sample `appearance-preview` |
| Liquid Ripple when the app starts (`liquid-ripple`) | supporting | #103 | detail in Also in this chapter; sample `fluid-loaders` |
| One loading animation for every other wait (`three-body`) | supporting | #103, #104 | detail in Also in this chapter; sample `fluid-loaders` |
| Motion that respects your settings (`comfortable-motion`) | supporting | #94, #103, #108, #110, #111 | detail in Also in this chapter |

### Chapter 05 · Learn as You Explore

Samples: `daily-capture-connected`, `responsive-walkthrough`. Before and after: none.

| Feature | Role | Pull requests | Shown as |
| --- | --- | --- | --- |
| Walkthroughs that fill in the form for you (`form-walkthroughs`) | lead | #89, #95, #106, #110 | card in What changed, Before/Now in Why it matters; sample `daily-capture-connected` |
| How to fill, beside every page title (`how-to-fill`) | lead | #89, #95 | card in What changed, Before/Now in Why it matters; sample `responsive-walkthrough` |
| Walkthroughs that fit phones (`walkthroughs-on-phones`) | supporting | #95 | detail in Also in this chapter; sample `responsive-walkthrough` |
| UPSC negative marking calculator (`negative-marking-calculator`) | supporting | #91 | detail in Also in this chapter |
| How mock tests and mistakes are tracked (`mock-test-tracker-guide`) | supporting | #91 | detail in Also in this chapter |
| The mistake notebook guide (`mistake-notebook-guide`) | supporting | #91 | detail in Also in this chapter |

### Chapter 06 · A Stronger Foundation

Samples: none (a quiet chapter). Before and after: none.

| Feature | Role | Pull requests | Shown as |
| --- | --- | --- | --- |
| Safer Restore from file (`restore-from-file-safeguards`) | lead | #93 | card in What changed, Before/Now in Why it matters |
| Encrypted backups kept outside the app (`independent-backups`) | lead | #93 | card in What changed, Before/Now in Why it matters |
| Echo records each approved change once (`echo-duplicate-protection`) | supporting | #96, #107 | detail in Also in this chapter |
| Echo works without an outside AI service (`echo-private-processing`) | supporting | #96, #107 | detail in Also in this chapter |
| Signing in returns you only to DoOrDie (`safe-sign-in-return`) | supporting | #86 | detail in Also in this chapter |
| Stronger browser protections (`browser-protections`) | supporting | #86, #98 | detail in Also in this chapter |
| Deleting an account needs a recent sign-in (`deletion-reauthentication`) | supporting | #86 | detail in Also in this chapter |
| No marketing tags inside the app (`analytics-kept-off-app`) | supporting | #91, #107 | detail in Also in this chapter |
| Clear cookie choices on the public site (`cookie-choices`) | supporting | #105 | detail in Also in this chapter |
| Goal and habit forms that always close cleanly (`reliable-goal-habit-forms`) | supporting | #101 | detail in Also in this chapter |
| Reminders without duplicates (`reliable-reminders`) | supporting | #86 | detail in Also in this chapter |
| Pages move to the new day at midnight (`day-rollover`) | supporting | #86 | detail in Also in this chapter |
| Easier to use with a keyboard and a screen reader (`accessibility-pass`) | supporting | #86, #95, #103 | detail in Also in this chapter |

### Chapter 07 · A Growing DoOrDie

Samples: none (a quiet chapter). Before and after: none.

| Feature | Role | Pull requests | Shown as |
| --- | --- | --- | --- |
| Notices, polls and short surveys in the app (`interactive-notices`) | lead | #98 | card in What changed, Before/Now in Why it matters |
| A home page that shows the product (`first-impression-home`) | lead | #102 | card in What changed, Before/Now in Why it matters |
| Meet the creator (`creator-page`) | supporting | #99, #102 | detail in Also in this chapter |
| Easier to find DoOrDie (`public-discovery`) | supporting | #91 | detail in Also in this chapter |

## 2. Also in All changes

Features with no chapter of their own, listed under "Also in this release": `echo-voice-english` (#96, #106, #107), `search-and-shortcuts` (#95) and `focus-credit-verification` (#107). The 20 student-facing smaller fixes follow under "Smaller fixes", each with its pull requests under Technical details. Administrator and developer notes stay in `FEATURE_INVENTORY.md`.

## 3. The gallery

| Exhibit | Feature | Chapter | Headline |
| --- | --- | --- | --- |
| ECHO (hero) | `echo-typed-entry` | 01 | Your words become progress. |
| FOCUS (large) | `focus-mode` | 01 | Make time for what matters. |
| INTENT (wide) | `intent-goals` | 01 | Think it. Create it. Achieve it. |
| SOLACE (large) | `diary-library` | 02 | A little space for yourself. |
| FLOW (standard) | `flow-guided-paths` | 01 | Everything feels simpler. |
| DOCK (wide) | `radial-command-dock` | 03 | Everything within reach. |
| CRIMSON LIQUID GLASS (large) | `crimson-liquid-glass` | 04 | A new expression of preparation. |
| FLUID (standard) | `three-body` | 04 | Even the smallest moments matter. |
| HOW TO FILL (wide) | `form-walkthroughs` | 05 | Never wonder where to begin. |
| FOUNDATION (standard) | `restore-from-file-safeguards` | 06 | Built with care, beyond what you see. |

Each exhibit opens its chapter at its feature (`#feature`); a supporting feature opens with its details expanded.

## 4. Before and after

Only pairs a project captured for its own pull request, copied to `public/discover/evidence` as WebP by `scripts/discover/evidence-assets.mjs`:

| Pair | Feature | Pull request | Kind |
| --- | --- | --- | --- |
| `intent-goal-form` | `intent-goals` | #100 | side by side |
| `intent-habit-form` | `intent-habits` | #100 | side by side |
| `flow-echo-review` | `flow-guided-paths` | #106 | slider |
| `solace-library` | `diary-library` | #110 | slider |
| `dock` | `radial-command-dock` | #111 | side by side |

The themes and the loaders have no authentic "before" (the earlier states aren't in the repository's evidence), so their chapter explains them with the current interface and its samples instead of a made-up comparison.

## 5. By pull request

| PR | Where Discover shows it |
| --- | --- |
| #86 | `safe-sign-in-return` (Chapter 06), `browser-protections` (Chapter 06), `deletion-reauthentication` (Chapter 06), `day-rollover` (Chapter 06), `reliable-reminders` (Chapter 06), `accessibility-pass` (Chapter 06), `page-headings` (smaller fix), `feedback-read-state` (smaller fix) |
| #87 | `navigation-hierarchy` (Chapter 03) |
| #88 | `four-themes` (Chapter 04), `retired-themes-fallback` (smaller fix) |
| #89 | `radial-command-dock` (Chapter 03), `form-walkthroughs` (Chapter 05), `how-to-fill` (Chapter 05), `walkthrough-progress-sync` (smaller fix) |
| #91 | `negative-marking-calculator` (Chapter 05), `mock-test-tracker-guide` (Chapter 05), `mistake-notebook-guide` (Chapter 05), `analytics-kept-off-app` (Chapter 06), `public-discovery` (Chapter 07), `social-cards` (smaller fix) |
| #92 | `help-location-wording` (smaller fix) |
| #93 | `restore-from-file-safeguards` (Chapter 06), `independent-backups` (Chapter 06) |
| #94 | `four-themes` (Chapter 04), `crimson-liquid-glass` (Chapter 04), `comfortable-motion` (Chapter 04), `older-tab-update` (smaller fix) |
| #95 | `search-and-shortcuts` (All changes), `form-walkthroughs` (Chapter 05), `how-to-fill` (Chapter 05), `walkthroughs-on-phones` (Chapter 05), `accessibility-pass` (Chapter 06) |
| #96 | `echo-typed-entry` (Chapter 01), `echo-review` (Chapter 01), `echo-voice-english` (All changes), `focus-mode` (Chapter 01), `focus-journal-credit` (Chapter 01), `focus-history-insights` (Chapter 01), `radial-command-dock` (Chapter 03), `echo-duplicate-protection` (Chapter 06), `echo-private-processing` (Chapter 06), `microphone-off-by-default` (smaller fix) |
| #97 | `radial-command-dock` (Chapter 03), `log-today-crown` (Chapter 03), `invitation-time-limit` (smaller fix) |
| #98 | `browser-protections` (Chapter 06), `interactive-notices` (Chapter 07), `popup-answer-retention` (smaller fix) |
| #99 | `creator-page` (Chapter 07) |
| #100 | `intent-goals` (Chapter 01), `intent-habits` (Chapter 01), `intent-connected-progress` (Chapter 01), `goal-period-fix` (smaller fix), `weekly-habit-targets` (smaller fix) |
| #101 | `intent-goals` (Chapter 01), `intent-habits` (Chapter 01), `reliable-goal-habit-forms` (Chapter 06) |
| #102 | `first-impression-home` (Chapter 07), `creator-page` (Chapter 07), `home-film-bytes` (smaller fix) |
| #103 | `liquid-ripple` (Chapter 04), `three-body` (Chapter 04), `comfortable-motion` (Chapter 04), `accessibility-pass` (Chapter 06), `coach-answers-at-once` (smaller fix) |
| #104 | `three-body` (Chapter 04), `echo-focus-loaders` (smaller fix) |
| #105 | `cookie-choices` (Chapter 06), `privacy-policy-consent` (smaller fix) |
| #106 | `echo-typed-entry` (Chapter 01), `echo-review` (Chapter 01), `echo-save-outcomes` (Chapter 01), `echo-voice-english` (All changes), `focus-mode` (Chapter 01), `focus-journal-credit` (Chapter 01), `focus-history-insights` (Chapter 01), `flow-guided-paths` (Chapter 01), `form-walkthroughs` (Chapter 05), `echo-focus-walkthroughs-v2` (smaller fix) |
| #107 | `echo-typed-entry` (Chapter 01), `echo-save-outcomes` (Chapter 01), `echo-voice-english` (All changes), `focus-mode` (Chapter 01), `focus-journal-credit` (Chapter 01), `flow-guided-paths` (Chapter 01), `echo-duplicate-protection` (Chapter 06), `echo-private-processing` (Chapter 06), `focus-credit-verification` (All changes), `analytics-kept-off-app` (Chapter 06) |
| #108 | `personal-note-shortcut` (Chapter 02), `dock-arrivals` (Chapter 03), `comfortable-motion` (Chapter 04), `focus-capsule-position` (smaller fix) |
| #110 | `diary-library` (Chapter 02), `diary-reading` (Chapter 02), `diary-writing` (Chapter 02), `diary-autosave-finish` (Chapter 02), `diary-privacy-note` (Chapter 02), `comfortable-motion` (Chapter 04), `form-walkthroughs` (Chapter 05), `diary-walkthrough-v2` (smaller fix) |
| #111 | `focus-mode` (Chapter 01), `personal-note-shortcut` (Chapter 02), `radial-command-dock` (Chapter 03), `log-today-crown` (Chapter 03), `comfortable-motion` (Chapter 04), `wheel-origin` (smaller fix) |

#90 (closed without merging) and #109 (open) are not in the release: nothing of either is described.
