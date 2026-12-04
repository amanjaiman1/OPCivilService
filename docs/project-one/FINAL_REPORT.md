# Project ONE and REVEL: final report

Project ONE makes Daily Capture **Your day**, the one place to record a day,
with Echo at its centre. The dock's Crown opens it in one press and says
**Add entry**, **Update today** or **Continue entry**, and the command wheel
moved to a quick-actions button beside the dock. REVEL replaces the update
toast with a capsule that never reloads over work that would be lost.

No migrations, no new environment variables, no new endpoints, no new AI, no
production SQL or writes, and no change to `public/sw.js`. Nothing was merged
or published.

## 1. Pull request

[#117](https://github.com/amanjaiman1/OPCivilService/pull/117), from
`feat/project-one` into `main`. One pull request for both projects.

## 2. Commit

The code and the results in this report are at `a00d9f6`
(`a00d9f625113f02ed12699a0e9059e1fafc08a1d`), with current `main` (`3c67cbc`)
merged in. The commit that adds this report's final details follows it and
changes only this file.

## 3. Summary

- **Your day** asks "What did you do today?", then offers Echo ("Tell Echo
  about your day."), the four categories under "Prefer to enter it
  yourself?", and Quick log. **Review & finish** shows every change before
  saving, **Finish my entry** saves them together, and the end says what
  really happened ("Your day is recorded." and where).
- **The dock**: the Crown opens Your day in one press. A black bead to the
  left of the capsule opens the command wheel.
- **The wheel**: Add entry (a plus, in words) at the centre, My day at the
  top, Echo left, Focus right, Help at the bottom.
- **Echo inside Your day** on the account's one Echo runtime. Its saves and
  the student's own entry are combined or asked about, never counted twice,
  and Echo can't save to a different day than the one open without the
  student confirming it.
- **REVEL**: "A better DoOrDie is ready." in the top bar, Later and Update now,
  holds for unsaved and running work, a quiet handover page, and honest
  outcomes ("You're up to date.", or what didn't work and that nothing was
  lost).

What the student sees, with screenshots: [`USER_EXPERIENCE.md`](USER_EXPERIENCE.md).
The scenarios and the code map: [`README.md`](README.md).

## 4. Your day (Daily Capture)

- Opens on the overview: the question, Echo's hero (Speak only where voice is
  on for the account), the four categories with a plain status line each, and
  Quick log (+30 min of a subject, +250 ml water, sleep, mood, a manual
  habit), each with Undo and a per-button double-tap guard.
- The categories are the pages' own forms, so they save exactly what they did
  before (`saveJournalEntry`, `upsertLifeEntry`, the goal actions,
  `toggleHabit`). The Daily Journal form is reordered into Essentials,
  Reflection, Connected progress and the rest.
- Review & finish groups changes where they're written and compares them with
  what's saved. The end reports synced, on its way, or on this device only,
  and offers Done, View my day (the day's journal page) and Continue editing.
  A failed category keeps its edits and "Open … and try again" goes to it.
- Drafts are kept per account and day in the tab's sessionStorage, so the
  Crown can say Continue entry, even after a reload.
- Keyboard: Alt+N, 1 to 4, the arrow keys in the tab bar (focus survives the
  switch), Ctrl/⌘ + S to finish, Escape to close.
- Details: [`../daily-capture.md`](../daily-capture.md).

## 5. The dock

- The Crown is `aria-haspopup="dialog"` with Alt+N, named after its words:
  "Add entry. Nothing recorded in today's journal yet", "Update today. Today's
  journal has an entry; open your day to add to it", "Continue entry. Your
  unfinished entry for … is kept on this device". "Update today" never claims
  the day is complete.
- The nameplate is fixed width, sized for "Continue entry": 110 px on a phone,
  104 px below 360 px, 112 px from 1024 px. The dock is 230, 204 and 248 px
  wide. The words change during the ring animation only when they differ.
- The quick-actions button (44, 40 and 48 px) carries the wheel's glyph and
  Help's unread count. At 320 px it, the dock and Focus's minimized capsule
  fit without touching (scenario J, `tests/dock-today.test.ts`).
- The dock formats the draft's day with the browser's `toLocaleDateString`,
  so it adds no date library to every app page (`date-fns` there cost
  5.5 KB gzipped in an earlier draft of this change).
- Details: [`../radial-command-dock.md`](../radial-command-dock.md#project-one-add-entry-and-quick-actions-4-december-2026).

## 6. The wheel

- The centre says Add entry under a plus (the centre grew from 26% to 30% of
  the wheel so the words fit) and opens Your day.
- The top sector, empty until now, is My day: the Daily Journal's pages at
  `/journal`, with the route transition.
- Echo opens Your day with Echo in front wherever the account has Daily
  Capture, and its own workspace otherwise.
- Geometry, springs, keys, Liquid Glass, feature gating and the closing rules
  are unchanged. Discover's demonstration of The Next Chapter still draws the
  dock and wheel as that release shipped them.

## 7. Echo inside Your day

- Echo's own stages (Tell, Review, Done) render inside Your day's dialog on
  the account's single runtime (`echo-embedded.tsx`, `embed` and `runtime` on
  the provider). Never two Echo surfaces at once; one focus trap; one Escape.
- Saving is still Echo's reviewed, server-authorised `echo_commit`. Your day
  reads what Echo saved afterwards and reconciles its draft
  (`lib/project-one/reconcile.ts`): untouched fields take the new value,
  additive changes ("another hour") combine, conflicts become a question that
  keeps the student's value until answered, and a record changed by anything
  else is left for the save-time conflict check. Each change is reconciled
  once, by Echo's idempotency key.
- The day check (`lib/project-one/echo-gate.ts`) holds Echo's Save when its
  changes would go to a different day than the one open, until the day is put
  in the words or confirmed for that review and day.
- Details: [`../echo/WORKSPACE_UX.md`](../echo/WORKSPACE_UX.md#inside-your-day-project-one).

## 8. REVEL: app updates

- The existing service-worker lifecycle with one owner in the page
  (`lib/app-update.ts`). The registration is checked on load, focus and
  hourly, as before.
- Shown in the top bar on a computer, as a banner under it on a phone, as a
  quiet reminder after Later (8 hours, this tab) or while work is open, and
  as a fallback capsule on the sign-in screens. Nothing is drawn while no
  update waits.
- Update now plans first (`lib/update-plan.ts` over the app's work holds in
  `lib/work-in-progress.ts`): it updates, keeps what can be kept ("Update and
  keep it"), or waits for what would be lost or cut short.
- Online, the handover happens on `public/updating.html`, a standalone page
  that posts `SKIP_WAITING` after 400 ms and comes back. Its `to` parameter
  must be a same-site path.
- Outcomes are only claimed when true: "You're up to date." only when no
  worker waits after the reload; a reload-loop guard (two attempts a minute);
  ten-second timeouts that say nothing was lost; and "DoOrDie was updated in
  another tab." when another tab took it.
- Details: [`../pwa.md`](../pwa.md#rolling-out-a-new-version).

## 9. Walkthroughs and Discover

- Daily Capture's walkthrough now tells Project ONE's story: "Add entry
  opens your day", a new Echo chapter ("Tell Echo about your day", "Or enter
  it yourself"), and "Review, then finish". Its replica and contracts follow
  the new screens.
- Home's walkthrough (GENESIS, merged from `main`) and the demo guide's Daily
  Journal step now finish with Review & finish and Finish my entry.
- Discover's published content is unchanged. Its own label "Log today" stays,
  and the tests now expect the dialog it opens to be named "Your day".

## 10. Files

128 files against current `main`: 63 new and 65 changed, +11,005 and
−1,451 lines. Code (`src/`, `public/`): 64 files, +7,251 / −984. Tests: 19
files, +2,511 / −341. Docs: 44 files, 37 of them screenshots. Plus one npm
script in `package.json` (`test:e2e:project-one`).

New: `public/updating.html`; `src/lib/project-one/` (`echo-gate`,
`quick-log`, `reconcile`, `review`, `summary`); `src/lib/app-update.ts`,
`update-plan.ts`; `src/components/capture/` (`day-overview`, `day-review`,
`echo-hero`, `quick-log`, `use-echo-state`, `project-one.module.css`);
`src/components/echo/echo-embedded.tsx`; `src/components/layout/dock-quick.*`;
`src/components/pwa/update-entry.tsx`, `update-capsule.*`; three test files;
these docs and 37 evidence images.

## 11. Static checks and unit tests

Run in this sandbox on the final code, with `main` merged in:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | Pass |
| `npm run lint` | Clean |
| `npm run check:classes` | Pass (832 files) |
| `npm test` | 1361 of 1361 pass (1314 before merging `main`) |
| `npm run test:db` | Pass |
| `npm run seo:audit:local` | No warnings locally before merging `main`; passed in CI on the merged code (section 18) |

New unit tests: `tests/project-one.test.ts` (20, including real Echo engine
runs on the sample records), `tests/project-one-revel.test.ts` (15, a fake
service worker), and rewritten `tests/dock-today.test.ts` (16) and
`tests/radial-wheel.test.ts` (16). `tests/echo-isolation.test.ts` now ignores
`import type` lines, which carry no code.

## 12. Browser scenarios A to O

`npm run test:e2e:project-one` (Chromium, the local mock Supabase, a build with
`NEXT_PUBLIC_ECHO_MODE=on`): **15 of 15 pass** on the final code with `main`
merged in, which is also the run that took the screenshots. The list is in
[`README.md`](README.md#the-scenarios).

## 13. The other browser suites

Run with `--no-build` against builds of this branch. The rows marked
"merged" ran on the final code with `main` merged in. The rest ran before the
merge and before the last small change (Your day's views fading without
travel under reduced motion), which touches no path they rely on.

| Suite | Result |
| --- | --- |
| `genesis.e2e.mjs` (Home, from `main`; its Daily Capture helper updated), merged | 36 of 36 |
| `dock.e2e.mjs` (rewritten for Project ONE), merged | 24 of 24 |
| `accounts.e2e.mjs`, merged | 24 of 24 |
| `discover-one.e2e.mjs` (from `main`, a live Discover build), merged | 11 of 11 |
| `release-studio.e2e.mjs` (a live Discover build), merged | The first 7 pass. The 8th, "publishing…", times out waiting for an open dashboard's card to appear without a reload, and the suite stops there. Current `main` (`3c67cbc`) fails at the same step in this sandbox, so this branch didn't cause it |
| `accounts.e2e.mjs --phase-01` and `--phase-02` | Both pass |
| `focus.e2e.mjs` | 15 of 15 |
| `goals.e2e.mjs` | 34 of 34 |
| `habits.e2e.mjs` | 35 of 35 |
| `theme.e2e.mjs` | 18 of 18 |
| `admin.e2e.mjs` | 37 of 37 |
| `release.e2e.mjs` (Echo-on build) | 20 of 20 |
| `discover.e2e.mjs` | 28 of 28 |
| `echo.e2e.mjs` | 25 of 25 |
| `loaders.e2e.mjs` | 22 of 23. "A quick page change shows nothing" fails on `main` too, in this sandbox |

## 14. Evidence

37 screenshots in [`evidence/`](evidence/) (2.8 MB), taken by the scenario
run with `--screenshots`: phone pages as JPEG, dock close-ups as PNG.

## 15. Accessibility

- The Crown's and the quick-actions button's names start with their visible
  words (WCAG 2.5.3). The wheel stays a menu with arrow keys that move the
  way they point.
- Your day is one modal dialog: Echo inside it doesn't add a second focus
  trap. Focus returns to the Crown or the quick-actions button, whichever
  opened it.
- Live regions announce Quick log's result, Echo's state and the update's
  progress.
- Reduced motion: the Crown's invitation, the wheel's travel and Your day's
  view travel stop (the views fade). Forced colours and reduced transparency
  are handled in each new stylesheet.
- Main controls are 40 px or taller; small links are 36 px.

## 16. Performance

First-load JavaScript per route, gzipped, from the bundle analyzer
(`scripts/perf/bundle-report.mjs`) on production builds of current `main`
(`3c67cbc`, with GENESIS and Discover ONE) and this branch with `main` merged
in, both built the same way against the local mock:

| Route | main (KB) | branch (KB) | Change |
| --- | ---: | ---: | ---: |
| `/` | 142.5 | 142.1 | −0.4 |
| `/welcome` | 312.1 | 311.4 | −0.7 |
| `/login` | 312.2 | 311.5 | −0.7 |
| `/admin` | 341.6 | 340.3 | −1.3 |
| `/dashboard` | 462.5 | 462.2 | −0.3 |
| `/journal` | 478.3 | 486.9 | +8.6 |
| `/goals` | 501.2 | 508.8 | +7.6 |
| `/wellbeing` | 474.3 | 480.0 | +5.7 |
| `/diary` | 459.1 | 464.5 | +5.4 |
| `/settings` | 466.1 | 471.3 | +5.2 |
| `/habits` | 480.1 | 485.2 | +5.1 |
| `/roadmap` | 490.2 | 495.1 | +4.9 |
| `/performance-review` | 444.8 | 447.6 | +2.8 |
| `/revision` | 439.0 | 441.1 | +2.1 |
| `/knowledge-graph` | 440.2 | 442.2 | +2.0 |
| `/coach` | 455.5 | 457.0 | +1.5 |

- The public pages, sign-in and the Admin Center got slightly smaller. REVEL's
  watcher loads once the page is idle, and its capsule only when an update is
  waiting, so no page carries them up front. An earlier version added about
  30 KB to `/login` and `/admin`; making it lazy removed that.
- The largest growth is +8.6 KB (about 1.8%) on `/journal`. Measured module
  by module on `/journal` and `/goals`, about 3 to 4 KB is new code in the
  app shell (Your day's provider, the dock's draft tracking, REVEL's small
  entry, the work holds), and about 6 KB is copies of small shared modules
  (`lib/push.ts`, `confirm-dialog`, `feature-access`, `capture-provider`)
  that webpack now places in one more first-load chunk. `main` already
  carries about 40 KB of such copies on these routes. Trimming them is a
  possible follow-up.
- Your day itself still loads on demand, starting when the pointer reaches
  the Crown. These numbers were measured on the final code.
- No new polling: the registration checks are the same as before.

## 17. Security and privacy

- No new endpoints, tables, functions, policies or environment variables.
  Echo's saves still go through `echo_commit` with its server-side checks.
  Your day's saves go through the existing store actions and the versioned
  `save_chronicle_state` sync.
- `public/updating.html` takes one parameter, `to`, and navigates only to a
  path on this site (`/^\/(?![\/\\])/` rejects `//host` and `/\host`). It uses
  `location.replace`, runs no other script and loads nothing else. It reads
  the theme from `localStorage` the way `offline.html` does.
- The service worker is unchanged and still never touches `localStorage`,
  IndexedDB, Supabase traffic or mutations. Nothing new is cached.
- Drafts stay in the tab's sessionStorage, per account, as before. The update
  keeps two small sessionStorage keys (`doordie-update-later`,
  `doordie-update-reload`) holding only timestamps and a count.
- Speak is offered only where voice is on for the account; nothing starts the
  microphone or a download without the student choosing it.

## 18. CI, Vercel, migrations and environment

- CI, GitHub Actions "SEO quality", on `a00d9f6`: the pull request's run
  ([47352799473](https://github.com/amanjaiman1/OPCivilService/actions/runs/47352799473))
  passed every step of `local-build`: type check, lint, unit tests, database
  checks, and the SEO audit of a production build. The run after Vercel
  deployed ([47353308952](https://github.com/amanjaiman1/OPCivilService/actions/runs/47353308952))
  passed `preview` (the preview must not be indexable). The production audit
  doesn't run on pull requests.
- Vercel: the preview deployment succeeded
  (`npa-27-853v-8pzd3i309-amanjaiman1s-projects.vercel.app`). It sits behind
  Vercel's login, so it wasn't opened from this sandbox.
- Migrations: none. Environment variables: none new. Production SQL or
  writes: none. Every test account was local to the mock Supabase and thrown
  away.

## 19. Limitations, risks and recommendation

- Browser testing was headless Chromium only. Safari, Firefox and real phones
  weren't checked, and neither was an installed PWA.
- The update handover was designed around a Chromium behaviour seen in
  headless runs (a waiting worker stuck while the page was busy). Other
  browsers may not need the handover page; there it only adds a brief
  "Updating DoOrDie…" page before the student is back.
- Two browser checks fail here on `main` as well: `release-studio.e2e.mjs`
  stops at "publishing…" (an open dashboard's card that should appear
  without a reload), so its later scenarios didn't run on either, and one
  loader scenario fails.
- Continue entry knows only this tab's drafts. A draft in another tab or on
  another device isn't announced.
- A few calls to action elsewhere still say "Log today's study" (Study
  Coach's suggestion, a walkthrough's last step). They open Your day; their
  words weren't part of this change.
- `main` gained GENESIS (#115) and Discover ONE (#116) while this was built.
  They are merged into this branch with no textual conflicts. Home's
  walkthrough, the demo guide and `tests/e2e/genesis.e2e.mjs` were updated
  to Your day's finish flow. The older evidence scripts
  (`scripts/genesis/evidence.mjs`, `scripts/dock/diamond-crystal-evidence.mjs`,
  `scripts/fluid/visual-evidence.mjs`, `scripts/intent/visual-evidence.mjs`)
  still drive the old "Save All Changes" button; they record past releases
  and aren't run by CI.

**Recommendation:** CI and the Vercel preview are green. Merge after code
review and after someone has tried Your day and an update on a real phone
(the preview is a good place). Not merged here.
