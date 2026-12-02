# Test results

All run on branch `feat/echo-phase-01-intelligence-foundation` on
2 December 2026, on the final Phase 04 code.

| Check | Command | Result |
| --- | --- | --- |
| Types | `npx tsc --noEmit -p .` | clean |
| Lint | `npm run lint` | clean |
| Unit tests | `npm test` | **852/852** (793 before Phase 04, after merging main) |
| Focus browser suite | `npm run test:e2e:focus` | **15/15** (Chromium) |
| Focus as a Vercel Preview | `npm run test:e2e:focus -- --preview` | **2/2** |
| Dock | `npm run test:e2e:dock` | 18/18 (updated: two reserved sectors, Focus in the right) |
| Accounts | `npm run test:e2e` | 24/24 |
| Themes | `npm run test:e2e:theme` | 16/16 |
| Popup Studio | `npm run test:e2e:popups` | 13/13 |
| Admin Center (Data Guardian included) | `npm run test:e2e:admin` | 37/37 |
| Echo lab | `npm run test:e2e:echo-lab` | 15/15 |
| Database | `npm run test:db` | all checks passed |
| Echo intelligence | `npm run echo:bench` | Phase 01/02 86/86 and 118/118; Phase 03 49/49 and 61/61 (unchanged) |
| Echo coverage matrix | `node --import tsx scripts/echo-coverage.ts --check` | up to date |
| Production build | `npm run build` | compiled; First Load JS shared by all 104 kB (unchanged) |
| Bundle | `npm run perf:bundle` | app pages +1 kB (`/dashboard` 339 → 340 kB, `/journal` 363 → 364 kB); runtime 16.2 kB gz and workspace 14.6 kB gz load only when used |
| Design system | `npm run check:classes` | no off-scale opacity utilities in 581 files |
| SEO | `npm run seo:audit:local` | 0 failures, 0 warnings |

## New tests

| File | Tests | Covers |
| --- | --- | --- |
| `tests/focus-engine.test.ts` | 25 | countdown and stopwatch start; invalid plans; pause and resume twice; deadlines however late (throttling, delayed callbacks); extend; finish early; cancel; Pomodoro cycles, automatic and manual breaks, the long break, the goal; paused breaks; deep-work breaks; the stopwatch limit; refresh recovery; clock set back; unattended stopwatch and keeping its time; 12-hour gaps; revisions for stale callbacks; distractions; ending while waiting; midnight, month, year, leap day, both DST changes, two zones; whole-minute credit |
| `tests/focus-integrity.test.ts` | 25 | the 20 scenarios of the brief, against the real store, sync engine and merge, asserting the journal's content: empty day, existing time (180 → 225), several sessions, repeated and double confirmation, refresh, network failure, lost response, two tabs, two devices (same session; different sessions), the journal changed during review, account switch, sign-out during the check, an older client, a restored backup, midnight, a deleted subject, a missing Roadmap activity, a failed write, a failed verification (equal counts, different minutes); plus overlaps, pauses never credited, history deletion, validation, a backup round trip |
| `tests/focus-controller.test.ts` | 8 | reload from storage; writes only on changes and heartbeats (at most 4 in two minutes of ticks); events once and in order; double press; tabs; clearing; the rollout switch; insights and filters |
| `tests/radial-wheel.test.ts` | +1 (13) | Focus in the right sector: placement, name, dot, Help's count untouched, keys |

## The browser suite, scenario by scenario

1. The wheel has Focus in its right sector (name, label; three points across
   the quarter all press it).
2. The keyboard: Right reaches Focus, it's focus-visible, Enter opens the
   workspace with the wheel closed and one dialog; the walkthrough plays and
   starts no session; Escape closes and focus returns to the dock's button.
3. A 30-minute countdown: 20:00 left after the clock moves 10 minutes; a
   5-minute pause changes nothing.
4. Minimized: the pill is right of the dock, focus returns to the dock's
   button, another page keeps it running, the wheel shows the session dot
   and reopens the same session.
5. A refresh brings the same session back within 5 seconds of where it was.
6. Finish: the summary, the preview `0 min → 12 min (+12 min)`, the credit
   confirmed by a fresh read of the cloud copy, no second credit possible,
   no sideways scroll.
7. History shows "In journal · confirmed"; a finished session opens as a
   record, never a timer; insights count journal study apart.
8. A stopwatch left unseen for 31 minutes stops where it was last seen and
   asks; finishing keeps only what was measured.
9. Daily Capture, Help & feedback, Escape and Alt+N unchanged.
10. All four themes: workspace, timer and the wheel's sector.
11. Another account on the same browser: no session, no history.
12–15. 390×844, 320×640, 768×1024 and 844×390: the wheel, the setup, a
   running session and the pill fit, no sideways scroll, Finish reachable,
   the pill on screen and clear of the dock, nothing spilling out of it.

Preview build: a signed-in account sees no Focus (two wheel actions); the
demo runs a session and credits it to the demo's journal with nothing
written to storage and no write sent anywhere.

Time is moved by offsetting the page's `Date` only (timers and animation
frames keep real time), which is what a sleeping device looks like to the
app.

## Not run

- **Firefox and WebKit**: downloaded, but they can't start in this sandbox
  (the host lacks their system libraries and has no way to install them).
  Chromium only.
- **Real phones**: phone sizes are emulated (viewport, touch, device pixel
  ratio) in Chromium; no physical device or mobile browser was used.
- **Notifications and sound**: wired up, but no automated test plays audio
  or shows a system notification.
- **Campaigns waiting during a session**: wired (`FocusBusy` adds to the
  existing `blocked` of Popup Studio and the review invitation), but no test
  runs a campaign while a session is going.

## Evidence

`docs/focus/evidence/`: the wheel with Focus (hover, keyboard, a session
going, each theme, each screen size), setup, running, paused, minimized,
interrupted, the summary, credited, history, insights, the walkthrough,
each theme's timer, each phone and tablet layout, and the preview build
(cloud account's wheel, the demo running and credited).
