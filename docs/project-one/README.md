# Project ONE and REVEL

**Project ONE** makes Daily Capture the one place a student records the day.
It opens as **Your day**, asks "What did you do today?", and puts Echo,
the four categories (Daily Journal, Life, Goals, Habits) and a Quick log on one
page. The dock's Crown opens it in one press and says what that press finds:
**Add entry**, **Update today** or **Continue entry**. The command wheel moved
to a quick-actions button of its own beside the dock.

**REVEL** replaces the old "A new version is ready → Reload" toast. A newer
build now waits quietly in the top bar ("A better DoOrDie is ready."), never
reloads over work that would be lost, keeps what can be kept, and says
honestly whether the update finished.

Nothing new is stored. There are no migrations, no new environment variables,
no new endpoints, no new AI and no change to `public/sw.js`. Echo's engine,
its reviewed save (`echo_commit`) and the account's persistence and sync are
reused as they are.

## Where to read

| Topic | Document |
| --- | --- |
| What the student sees, step by step, with screenshots | [`USER_EXPERIENCE.md`](USER_EXPERIENCE.md) |
| The final report: tests, performance, security, limitations | [`FINAL_REPORT.md`](FINAL_REPORT.md) |
| Your day in detail: overview, categories, review, saving, drafts | [`../daily-capture.md`](../daily-capture.md) |
| The dock, the Crown, the quick-actions button and the wheel | [`../radial-command-dock.md`](../radial-command-dock.md#project-one-add-entry-and-quick-actions-4-december-2026) |
| Echo inside Your day, the day check and reconciliation | [`../echo/WORKSPACE_UX.md`](../echo/WORKSPACE_UX.md#inside-your-day-project-one) |
| REVEL: app updates and the handover page | [`../pwa.md`](../pwa.md#rolling-out-a-new-version) |

## The scenarios

`tests/e2e/project-one.e2e.mjs` runs each of these in Chromium against the
local mock Supabase, with real accounts that are thrown away at the end. The
screenshots in [`evidence/`](evidence/) are taken by the same run
(`--screenshots`).

| | Scenario | Evidence |
| --- | --- | --- |
| A | A new day: the Crown says Add entry, and one press opens Your day on its question, Echo, the four categories and Quick log | [dock](evidence/a-dock-add-entry-390.png), [phone](evidence/a-your-day-390.jpg), [categories](evidence/a-your-day-categories-390.jpg), [computer](evidence/a-your-day-1440.jpg) |
| B | Entering it yourself: Daily Journal, Review & finish, Finish my entry, then "Your day is recorded." with where it's saved | [review](evidence/b-review-1440.jpg), [done](evidence/b-done-1440.jpg) |
| C | Quick log adds to the open entry in one tap, with Undo; a double tap counts once; nothing is saved until finishing | [quick log](evidence/c-quick-log-390.jpg) |
| D | An unfinished entry survives closing and a reload: the Crown says Continue entry and brings it back; Discard lets it go | [dock](evidence/d-dock-continue-entry-390.png), [restored](evidence/d-continue-390.jpg) |
| E | Echo inside Your day: Type, review and one yes save to the account; Your day then shows what Echo saved | [review](evidence/e-echo-review-1440.jpg), [done](evidence/e-echo-done-1440.jpg), [after](evidence/e-your-day-after-echo-1440.jpg) |
| F | Two hours typed, then Echo told "another hour": three hours, combined in words, no question, saved once | [combined](evidence/f-combined-review-1440.jpg) |
| G | Two hours typed, then Echo saved three without saying more: a question, holding the student's own two, and Finish waits for it | [question](evidence/g-question-390.jpg) |
| H | Your day on yesterday: Echo's changes for today wait until the day is in the words, then save to yesterday | [day check](evidence/h-date-gate-1440.jpg) |
| I | The wheel: Add entry at the centre, My day at the top, Echo opening Your day with Echo in front, Focus and Help | [wheel](evidence/i-wheel-390.jpg), [Echo in Your day](evidence/i-echo-in-your-day-390.jpg) |
| J | At 320 px the quick-actions button, the dock and Focus's minimized capsule all fit, with nothing touching | [dock](evidence/j-dock-focus-320.png), [page](evidence/j-dock-focus-320-page.jpg) |
| K | A newer build waits in the top bar; Later quiets it; Update now reloads once and says "You're up to date." | [computer](evidence/k-update-ready-1440.jpg), [phone](evidence/k-update-banner-390.jpg), [after Later](evidence/k-update-later-390.jpg), [panel](evidence/k-update-panel-1440.jpg), [up to date](evidence/k-up-to-date-1440.jpg) |
| L | The update waits for a goal being set up, keeps a diary entry and Your day's draft, then brings them back after it | [waits](evidence/l-update-waits-1440.jpg), [keeps](evidence/l-update-keeps-1440.jpg) |
| M | A version that never takes over is reported after ten seconds with nothing lost; Try again works; another tab is told it was updated there | [failed](evidence/m-update-failed-1440.jpg), [elsewhere](evidence/m-updated-elsewhere-1440.jpg) |
| N | The keyboard: Enter on the Crown opens Your day and Escape closes it, focus back on the Crown; Alt+N opens it and 1 to 4 open the categories | [Goals by keyboard](evidence/n-keyboard-goals-1440.jpg) |
| O | Lavender, Light, Dark and Crimson Liquid Glass at 320, 390, 768 and 1440 px: Your day fits and nothing scrolls sideways | [Lavender](evidence/o-lavender-390.jpg), [Light](evidence/o-light-390.jpg), [Dark](evidence/o-dark-390.jpg), [Crimson](evidence/o-crimson-390.jpg) (and `-1440`) |

Phone screenshots are JPEG; the dock close-ups are PNG. The 37 files take
2.8 MB.

## Running it

```bash
npx playwright install chromium                    # once
npm run test:e2e:project-one                       # builds with NEXT_PUBLIC_ECHO_MODE=on, then runs A to O
npm run test:e2e:project-one -- --no-build         # reuse the last build
npm run test:e2e:project-one -- --only=K,L,M       # just those scenarios
npm run test:e2e:project-one -- --screenshots      # also refresh docs/project-one/evidence
```

The update scenarios (K, L, M) write a newer `public/sw.js` while the server
runs, so a newer worker really installs and waits, and put the file back as it
was whatever happens.

The unit tests are `tests/project-one.test.ts` (Your day's pure parts and the
reconciliation, run on the real Echo engine), `tests/project-one-revel.test.ts`
(the update's plan and phases against a fake service worker),
`tests/dock-today.test.ts` and `tests/radial-wheel.test.ts`. They run with
`npm test`.

## The code

| Part | Files |
| --- | --- |
| Your day's overview, Echo hero, Quick log, review and end | `src/components/capture/day-overview.tsx`, `echo-hero.tsx`, `quick-log.tsx`, `day-review.tsx`, `use-echo-state.ts`, `project-one.module.css` |
| The workspace that holds them | `src/components/capture/capture-workspace.tsx` |
| What each category says, Quick log's additions, the review's lines (pure) | `src/lib/project-one/summary.ts`, `quick-log.ts`, `review.ts` |
| Echo's saves and the open draft (pure) | `src/lib/project-one/reconcile.ts` |
| Which day Echo saves to (pure) | `src/lib/project-one/echo-gate.ts` |
| Echo's stages inside Your day | `src/components/echo/echo-embedded.tsx` (and `echo-provider.tsx`, `echo-runtime.tsx`) |
| The Crown's words and names, the dock's layout (pure) | `src/lib/dock-today.ts` |
| The dock and the quick-actions button | `src/components/layout/bottom-nav.tsx`, `dock-today.tsx`, `dock-quick.tsx` |
| The wheel's actions and bindings | `src/lib/radial-actions.ts`, `src/components/layout/use-radial-actions.ts` |
| What a reload would cost (the app's work holds) | `src/lib/work-in-progress.ts` |
| When an update may go ahead (pure) | `src/lib/update-plan.ts` |
| The waiting worker and Update now | `src/lib/app-update.ts` |
| Where the update shows, loaded only when needed | `src/components/pwa/update-entry.tsx`, `update-capsule.tsx` |
| The handover page | `public/updating.html` |
| Daily Capture's walkthrough | `src/lib/walkthroughs/definitions.ts`, `schema.ts`, `contracts.ts` |
