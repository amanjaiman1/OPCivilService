# Final feature coverage

Where every pull request in The Next Chapter's range reaches students.
Generated from the code (`src/lib/discover/pr-ledger.ts`, `inventory.ts`,
`release-notes.ts`, `releases/the-next-chapter.ts`) on 3 December 2026.
Supersedes [FEATURE_COVERAGE.md](FEATURE_COVERAGE.md) as the final record.

## The boundary

The approved range is **#86 to #111**: 26 numbers.

| Group | PRs | In the release? |
| --- | --- | --- |
| Merged on their own | #86, #87, #93 to #108, #110, #111 | Yes |
| Merged through the combined #92 | #88, #89, #91 (and #92 itself) | Yes, credited to each original PR |
| Open | #90 (native app), #109 (REVELATION) | No. A release that cites them fails validation |

That is 24 PRs released and 2 excluded.

Outside the range:

| PR | State | Handling |
| --- | --- | --- |
| #84, #85 | Closed, never merged | Not included |
| #112 (ASCEND, HORIZON, RHYTHM) | Merged 3 December 2026, after the boundary | Not added. It redesigned Goals, Habits and Roadmap, so INTENT's captions now say the pages changed since (D-04). It is the first candidate for the next release |
| #113 | This PR, open | Not in this release. The second-release fixture lists it as excluded |
| #114 (mobile Settings) | Merged 3 December 2026, after the boundary | Not added. A next-release candidate |

The validator enforces the boundary in both directions (D-03): a chapter
feature or listed note must cite at least one PR in the release's own
`includedPrs`. #112 and #114 appear only in the test fixture for a second
release (`tests/fixtures/discover/next-release.ts`), never in the
production inventory or ledger.

## Counts

| Item | Count |
| --- | --- |
| Inventory entries | 59 |
| In a chapter | 48 |
| In All changes only | 3: `search-and-shortcuts`, `echo-voice-english`, `focus-credit-verification` |
| Audit only (staff tools, or not offered yet) | 4: `data-guardian-center`, `popup-studio-admin`, `runtime-controls`, `echo-other-spoken-languages` |
| Superseded (History) | 4: `feature-tour-and-entry-guides`, `three-theme-lineup`, `dock-plus-and-pill`, `echo-demo-only-phase` |
| Release notes | 39, of which 20 are shown to students and 19 are team notes |
| Interactive demonstrations | 11 |
| Before/after evidence pairs | 5 |

Features per chapter:

| Chapter | Features |
| --- | --- |
| 1 Intelligent Preparation | 10 |
| 2 A More Personal Space | 6 |
| 3 Effortless Navigation | 4 |
| 4 Beauty in Every Detail | 5 |
| 5 Learn as You Explore | 6 |
| 6 A Stronger Foundation | 13 |
| 7 A Growing DoOrDie | 4 |

Every released PR maps to at least one feature or note. #92 has no feature
of its own: its work is credited to #88, #89 and #91, and its one note is
`help-location-wording`.

In the table, "Release notes" lists the notes students read in All changes;
where a PR has none, it gives the count of its team notes (for
administrators or developers, never shown to students).

## Per pull request

| PR | Title | Disposition | Features (where students meet them) | Release notes |
| --- | --- | --- | --- | --- |
| #86 | Quality audit: security, reliability, guidance and accessibility | included | safe-sign-in-return (Ch 6 A Stronger Foundation); browser-protections (Ch 6 A Stronger Foundation); deletion-reauthentication (Ch 6 A Stronger Foundation); day-rollover (Ch 6 A Stronger Foundation); reliable-reminders (Ch 6 A Stronger Foundation); accessibility-pass (Ch 6 A Stronger Foundation); feature-tour-and-entry-guides (History (superseded)) | page-headings, feedback-read-state |
| #87 | Reorder the navigation and rename Goals and the Life Dashboard | included | navigation-hierarchy (Ch 3 Effortless Navigation) | 1 team notes |
| #88 | Keep three themes: Lavender, Light and Dark | merged-via-combined (via #92) | four-themes (Ch 4 Beauty in Every Detail); three-theme-lineup (History (superseded)) | retired-themes-fallback |
| #89 | Replace the tour with per-form walkthroughs, and introduce the Radial Command Dock | merged-via-combined (via #92) | radial-command-dock (Ch 3 Effortless Navigation); form-walkthroughs (Ch 5 Learn as You Explore); how-to-fill (Ch 5 Learn as You Explore); feature-tour-and-entry-guides (History (superseded)); dock-plus-and-pill (History (superseded)) | walkthrough-progress-sync |
| #90 | Phase 05: native app (work in progress) | excluded-open | — | — |
| #91 | Project Search Dominance — Comprehensive SEO, Indexing, Performance and Organic Growth Transformation | merged-via-combined (via #92) | negative-marking-calculator (Ch 5 Learn as You Explore); mock-test-tracker-guide (Ch 5 Learn as You Explore); mistake-notebook-guide (Ch 5 Learn as You Explore); analytics-kept-off-app (Ch 6 A Stronger Foundation); public-discovery (Ch 7 A Growing DoOrDie) | social-cards |
| #92 | Combine #88, #89 and #91: three themes, form walkthroughs and the Radial Command Dock, and the SEO transformation | combined | — | help-location-wording |
| #93 | Data Guardian Backup & Recovery Center in the Admin Center (Phase 06B) | included | restore-from-file-safeguards (Ch 6 A Stronger Foundation); independent-backups (Ch 6 A Stronger Foundation); data-guardian-center (Audit only) | 1 team notes |
| #94 | Introduce the Crimson Liquid Glass Theme (Lavender Stays the Default) | included | four-themes (Ch 4 Beauty in Every Detail); crimson-liquid-glass (Ch 4 Beauty in Every Detail); comfortable-motion (Ch 4 Beauty in Every Detail); three-theme-lineup (History (superseded)) | older-tab-update |
| #95 | How to fill on each page, spelled out, and a walkthrough that fits phones | included | search-and-shortcuts (All changes); form-walkthroughs (Ch 5 Learn as You Explore); how-to-fill (Ch 5 Learn as You Explore); walkthroughs-on-phones (Ch 5 Learn as You Explore); accessibility-pass (Ch 6 A Stronger Foundation) | 1 team notes |
| #96 | Project Echo Phases 01–06 and Project Focus: release candidate, safe to merge with everything off | included | echo-typed-entry (Ch 1 Intelligent Preparation); echo-review (Ch 1 Intelligent Preparation); echo-voice-english (All changes); echo-other-spoken-languages (Audit only); focus-mode (Ch 1 Intelligent Preparation); focus-journal-credit (Ch 1 Intelligent Preparation); focus-history-insights (Ch 1 Intelligent Preparation); radial-command-dock (Ch 3 Effortless Navigation); echo-duplicate-protection (Ch 6 A Stronger Foundation); echo-private-processing (Ch 6 A Stronger Foundation); echo-demo-only-phase (History (superseded)) | microphone-off-by-default |
| #97 | Dock: turn the bare + into a Log today button that shows how today stands | included | radial-command-dock (Ch 3 Effortless Navigation); log-today-crown (Ch 3 Effortless Navigation); dock-plus-and-pill (History (superseded)) | invitation-time-limit |
| #98 | Introduce Popup Studio — Intelligent In-App Campaigns, YouTube Videos and Student Engagement | included | browser-protections (Ch 6 A Stronger Foundation); interactive-notices (Ch 7 A Growing DoOrDie); popup-studio-admin (Audit only) | popup-answer-retention |
| #99 | Introduce Aman Jaiman Creator Page — Premium Professional Identity and Personal Brand SEO | included | creator-page (Ch 7 A Growing DoOrDie) | 2 team notes |
| #100 | Project INTENT — Intelligent Goal, Habit, Roadmap and Progress Experience | included | intent-goals (Ch 1 Intelligent Preparation); intent-habits (Ch 1 Intelligent Preparation); intent-connected-progress (Ch 1 Intelligent Preparation) | goal-period-fix, weekly-habit-targets |
| #101 | Fix: the page stops responding after saving a goal or habit | included | intent-goals (Ch 1 Intelligent Preparation); intent-habits (Ch 1 Intelligent Preparation); reliable-goal-habit-forms (Ch 6 A Stronger Foundation) | — |
| #102 | Project First Impression — Exceptional DoOrDie Homepage Redesign | included | first-impression-home (Ch 7 A Growing DoOrDie); creator-page (Ch 7 A Growing DoOrDie) | home-film-bytes |
| #103 | Project FLUID — Unified Premium Loading Experience | included | liquid-ripple (Ch 4 Beauty in Every Detail); three-body (Ch 4 Beauty in Every Detail); comfortable-motion (Ch 4 Beauty in Every Detail); accessibility-pass (Ch 6 A Stronger Foundation) | coach-answers-at-once |
| #104 | Fix Echo and Focus loading indicators after PR #96 | included | three-body (Ch 4 Beauty in Every Detail) | echo-focus-loaders |
| #105 | Professional cookie consent: equal choices, Cookie settings and real withdrawal | included | cookie-choices (Ch 6 A Stronger Foundation) | privacy-policy-consent |
| #106 | Project FLOW — The Complete Echo & Focus Experience Transformation | included | echo-typed-entry (Ch 1 Intelligent Preparation); echo-review (Ch 1 Intelligent Preparation); echo-save-outcomes (Ch 1 Intelligent Preparation); echo-voice-english (All changes); focus-mode (Ch 1 Intelligent Preparation); focus-journal-credit (Ch 1 Intelligent Preparation); focus-history-insights (Ch 1 Intelligent Preparation); flow-guided-paths (Ch 1 Intelligent Preparation); form-walkthroughs (Ch 5 Learn as You Explore) | echo-focus-walkthroughs-v2 |
| #107 | Echo & Focus public release, integrated with FLOW: typed Echo for accounts, hardened echo_commit, runtime controls | included | echo-typed-entry (Ch 1 Intelligent Preparation); echo-save-outcomes (Ch 1 Intelligent Preparation); echo-voice-english (All changes); echo-other-spoken-languages (Audit only); focus-mode (Ch 1 Intelligent Preparation); focus-journal-credit (Ch 1 Intelligent Preparation); flow-guided-paths (Ch 1 Intelligent Preparation); echo-duplicate-protection (Ch 6 A Stronger Foundation); echo-private-processing (Ch 6 A Stronger Foundation); focus-credit-verification (All changes); analytics-kept-off-app (Ch 6 A Stronger Foundation); runtime-controls (Audit only); echo-demo-only-phase (History (superseded)) | 3 team notes |
| #108 | Dock: Personal note button for the Personal Diary, and animated Home and Personal note | included | personal-note-shortcut (Ch 2 A More Personal Space); dock-arrivals (Ch 3 Effortless Navigation); comfortable-motion (Ch 4 Beauty in Every Detail) | focus-capsule-position |
| #109 | Project REVELATION — DoOrDie 2.0 Official Cinematic Commercial | excluded-open | — | — |
| #110 | Project SOLACE — Premium Personal Diary Experience | included | diary-library (Ch 2 A More Personal Space); diary-reading (Ch 2 A More Personal Space); diary-writing (Ch 2 A More Personal Space); diary-autosave-finish (Ch 2 A More Personal Space); diary-privacy-note (Ch 2 A More Personal Space); comfortable-motion (Ch 4 Beauty in Every Detail); form-walkthroughs (Ch 5 Learn as You Explore) | diary-walkthrough-v2 |
| #111 | Project CROWN — Diamond Crystal Dock Experience | included | focus-mode (Ch 1 Intelligent Preparation); personal-note-shortcut (Ch 2 A More Personal Space); radial-command-dock (Ch 3 Effortless Navigation); log-today-crown (Ch 3 Effortless Navigation); comfortable-motion (Ch 4 Beauty in Every Detail); dock-plus-and-pill (History (superseded)) | wheel-origin |

A feature appears under every PR that contributed to it, so the feature
column counts each feature more than once across rows; the inventory holds
each once.

## How it is kept true

- `npm run discover:validate` runs the validator over the catalog: each
  feature placed once, known ids only, and the own-PR rule.
- `tests/discover-manifest.test.ts` checks that the source range accounts
  for every PR in it, and that releases follow one another without
  overlapping.
- `tests/discover-inventory.test.ts` checks that the ledger covers #86 to
  #111 once with exact merge data, that open PRs appear nowhere, that only
  merged changes inside the range are cited, that every included PR maps to
  a feature or note, and that every cited implementation file exists.
- Each feature is offered as the running version has it: a feature whose
  code is removed later is shown as retired, not as new
  (`tests/discover-future-release.test.ts`).
