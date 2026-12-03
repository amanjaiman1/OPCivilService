# Project RHYTHM: capability coverage

Every capability the old page had, where it lives now, and what checks it. Browser scenarios are in `tests/e2e/habits.e2e.mjs` (35 scenarios) unless another suite is named; unit tests in `tests/rhythm.test.ts` (12) and the engine's own `tests/habit-engine.test.ts`.

| Capability | Before | After | Checked by |
| --- | --- | --- | --- |
| Build from one sentence (INTENT) | Build a habit dialog | Habit Studio | habits e2e; `test:e2e:intent` |
| One question when needed (how often?) | Dialog | Studio, When "Not chosen yet" | habits e2e; `test:e2e:intent` |
| Templates; fields set by hand kept | Dialog | Studio | `test:e2e:intent`; habits e2e (keyboard) |
| Starting habits at onboarding | Onboarding | Unchanged | accounts e2e (scenario 1, phase 01) |
| Examples on the empty page | Four presets that opened the dialog | Five example sentences that fill the Studio and save nothing | habits e2e |
| Manual check-in, and taking it back | Today's row | Today's row, then Done today | habits e2e |
| Automatic from Daily Journal | Row + link | Row + link, no check | habits e2e (Daily Capture hours) |
| From My Health, Revision, Roadmap | Row + link | Same | habits e2e (a revision recalled in Revision counts once); `test:e2e:roadmap` |
| Hybrid (mark done yourself) | Row, Detail | Row ("Mark done myself"), journey | habits e2e |
| A record changed or cleared recalculates | Yes | Yes, nothing stored | habits e2e (6.5 h, then 2 h, then 0) |
| Revision deduplication | Engine | Engine, unchanged | `tests/habit-engine.test.ts` ("a pass recorded twice counts once"); habits e2e (one recall, one more topic) |
| Chosen days, rest days | Schedule | Studio; "Not today" with the next day due | habits e2e |
| Days per week versus a weekly total | Dialog | Studio, said differently; no check for a total | habits e2e |
| Week start | Roadmap setting | Same setting; calendars follow it | habits e2e (Sunday, then Monday) |
| Corrections: done, missed, an amount, clear | Detail dialog | Journey, with the note that the record is unchanged | habits e2e (journal day compared before and after) |
| Streaks, consistency | Cards, table, detail | Cards, journey; table on request | habits e2e (account and demo); `tests/rhythm.test.ts` |
| Five-week history | Card grid | Compact Rhythm Calendar with symbols, week results for weekly habits | habits e2e (demo); `tests/rhythm.test.ts` |
| Eight-week consistency | Detail | Journey | habits e2e (demo) |
| Month calendar, records behind a day | Detail | Journey | habits e2e (demo) |
| Consistency table (week, month, 90 days, streak · best) | Always shown, scrolled sideways on phones | "Compare consistency", rows on phones | habits e2e |
| Pause, resume, archive, restore, delete | Detail dialog | Journey settings; restore from Archived habits | habits e2e |
| Edit under the same id, history kept | Edit dialog | Studio, Finish editing, writes only what changed | habits e2e (every other stored field identical) |
| A check-in made in another tab during an edit | Overwritten fields could be lost | Kept: only changed fields are written | habits e2e |
| A habit deleted elsewhere while edited | Not handled | Not written back; Keep it as a new habit | habits e2e |
| "Let DoOrDie track this" for a manual habit | Card | Card and Studio, never switched over unasked | `tests/rhythm.test.ts` (patch); visual |
| Reminder time, description, category, icon, start counting from | Dialog, More options | Studio, More options | habits e2e (More options state); evidence |
| Repeated Finish | One habit per press | One habit, however many presses | habits e2e |
| Storage refused | Silent | Couldn't save, Try again, saves once | habits e2e |
| Offline, then sync | Silent | Saved on this device, then Synced | habits e2e |
| Account switch | n/a | Nothing written to the next account | habits e2e |
| Deep links (`?new=1`, `&intent=`, `?habit=`) | Yes | Yes, plus `?edit=` | habits e2e |
| Daily Capture habit tab | Check-off, link to build | Unchanged; its check-off is the same check-in | habits e2e |
| Dashboard habits panel, coach, reviews, notifications | Engine | Unchanged components and engine | `npm test`; accounts e2e |
| Walkthrough | v2 | v3: Begin · Repeat · Recover · Continue, isolated replica | `npm test` (contracts, isolation); habits e2e (playing it changes no stored habit) |
| Themes, reduced motion, phones | Partly | All four themes, reduced motion, 320 px and up | habits e2e; evidence (57 fit checks) |

## Not covered, or covered only partly

- **Feature access per account:** the mock has one all-access provider, so a habit reading a module that's switched off can't be reached in a browser.
- **Reminders:** they ask the engine, which is unchanged; the browser suite doesn't wait for a reminder.
- **Echo:** Echo's habit check-ins go through the store as before; the Echo suite passes, but no scenario records a habit through Echo.
- **Revision deduplication across a journal session and a queue pass on the same day:** covered by the engine's unit tests, not driven in the browser.
- **Firefox and WebKit:** not installed here. Chromium only.
