# Project SOLACE — final report

The Personal Diary now follows **Open. Write. Finish. Revisit.** It has three views (library, reading, writing), one at a time.
Autosave works as before: 1.2 s after the last change, and when you leave. A **Finish** button saves at once and returns you to your entries with the new one marked.
No capability was removed. The data model, store actions, database, privacy boundaries and Echo's diary permission are unchanged. No new dependencies or requests were added.

- Audit of the old diary: [UX_AUDIT.md](UX_AUDIT.md)
- Where every capability lives now: [CAPABILITY_COVERAGE.md](CAPABILITY_COVERAGE.md)
- Feature reference: [../personal-diary.md](../personal-diary.md)

## What changed

**Library.** A welcome reading "A little space for yourself." with an open notebook drawn in inline SVG from the theme's colours. The notebook opens once, when the diary opens.
- One primary action, **Write a new entry**.
- Today's prompt, with "Write with this prompt" and the prompt library behind "More prompts".
- Your entries: pinned first, then by month. Each card shows a calendar-page date, the title, a line of the entry, its category and marks.
- "Find a memory..." search, with the other filters behind **Filters** and active-filter chips with Clear filters.
- Timeline and calendar as optional views, and export under More.
- The empty diary: "Every story starts somewhere." with **Write your first entry**.

**Reading.** The entry as a page: date, title (untitled entries are headed by their date, so the first line isn't shown twice), prompt, words, attachments, category, tags, marks and legacy mood/gratitude. **Edit entry** is the primary action. Pin, Important, Export and Delete are under More. Opening an entry saves nothing.

**Writing.** A paper sheet with faint rules, under a sticky glass bar holding Back to diary, the save state and **Finish**.
- The date shows as a long-form date that opens the date picker; future days are still refused.
- "Give this moment a title..." and "Whatever is on your mind, this space is yours."
- The formatting toolbar with tooltips, and a Preview toggle.
- Attach a file, Add tags, Need inspiration? and Entry details, each a press away.
- Counts and the privacy note in the footer.
- **Distraction-free writing** on every screen size keeps the same editor mounted, so the words, cursor, pending save and uploads all carry on.

**Motion.** The notebook opens once, an entry grows from the card it was opened from, the writing page rises in, the save state crossfades, and after Finish the entry's card shows a ring and a check that draws itself. Motion uses only transform, opacity and stroke offsets. Nothing loops, and nothing moves while you read or write. Reduced motion stills all of it. Three-Body remains the only loader, used for uploads and the busy Finish.

**Walkthrough.** The diary walkthrough (version 2, so returning students see it once) shows Write a new entry, typing straight away, the save state, Finish, the entry in the library and Edit entry. It runs on its own replica, so it never touches the real diary.

## Save integrity

There is one path for every save: `commit` in `src/components/diary/use-diary-saver.ts`. What it does each time is decided by `decideSave` in `src/lib/diary-session.ts`, which returns one of five outcomes:

| Outcome | Finish then |
| --- | --- |
| `save` (including an existing entry that was cleared) | saves, reads the entry back from the store to confirm it was accepted, and returns to the library |
| `nothing-new` | returns to the library (a new entry emptied in this sitting is deleted instead) |
| `empty-new` | returns, keeping nothing ("Nothing was written, so no entry was kept.") |
| `wait-for-uploads` | waits for the upload; if it fails, asks you to retry or dismiss it |
| `deleted-elsewhere` | stays; offers "Save as a new entry" |

On top of those outcomes:
- A refused browser write (storage full or blocked) is detected with the store's own `didAccountSnapshotWriteFail()`. Finish then stays put and shows "Couldn't save — try again", and the next attempt writes the entry again.
- A switched account blocks the save.
- Every save reads the draft as it is at that moment, so a late autosave can't restore older words.
- Pressing Finish repeatedly runs it once.

**Fixed along the way:** before, clearing an existing entry never saved, so the old words came back when it was reopened. The cleared entry is now saved.

## Verification (run in this sandbox, Chromium)

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | pass |
| `npx eslint src` | pass |
| `npm run check:classes` | pass (658 files) |
| `npm test` | **1053 / 1053**, including 17 new tests in `tests/diary-session.test.ts` and the walkthrough contract tests against the new labels |
| `npm run build` | pass |
| `npm run test:e2e:diary -- --no-build` (new) | **30 / 30**: see below |
| `npm run test:e2e -- --no-build` (accounts; visits `/diary` at 390 and 1280 px, checks How to fill beside the title) | 24 / 24 |
| `npm run test:e2e:echo -- --no-build` (includes Echo's diary entry) | 25 / 25 |
| `npm run test:e2e:dock -- --no-build` | 20 / 20 |
| `npm run test:e2e:theme -- --no-build` | 16 / 16 |
| `scripts/solace/evidence.mjs`, fit | **64 / 64**: nothing scrolls sideways (every state, 4 themes, 320–1920 px, 375×667 and 1280×720) |
| `scripts/solace/evidence.mjs`, reach | **28 / 28**: Write and Finish on screen and not covered, including scrolled to the end of a long entry |

The diary suite covers:
- **Autosave:** nothing saved at 0.6 s, saved by about 1.2 s, then Synced.
- **Finish, every outcome:** right after typing (no wait), pressed four times (one record), blank, prompt only, title only, a tag still being typed, an existing entry unchanged (`updatedAt` kept) and edited (same id).
- **Clearing:** a cleared entry stays cleared, including after a reload, and an emptied new entry is deleted.
- **Leaving and navigating:** leaving the page before the autosave, switching entries, the browser's back button (no reload).
- **Distraction-free writing:** the same element, the cursor, typing and the autosave all continue.
- **Reading** changes nothing in storage.
- **Library:** pinning and Important from the reading view, combined filters and Clear filters, timeline and calendar ("Write for this day"), and Finish clearing a filter that would hide the entry.
- **Export and delete:** export contents and the "shown" variant, and delete with Cancel and confirm.
- **Failure and sync:** a browser refusing to store (Couldn't save, Try again), offline (Saved on this device, Finish under 2 s, Synced once back online), and an entry deleted in another tab (not written back; kept as new).
- **Attachments:** Finish during an upload (waits, then saves with the file), the same bytes twice (one stored file), a file-only entry.
- **Privacy and accounts:** diary words appear only in this account's own sync calls, and no request leaves the machine. An account switch during an upload leaves the next account's diary empty.
- **Phone:** at 320 and 390 px, Finish stays on screen and uncovered through a long entry.

## Press counts

| Task | Before | After |
| --- | --- | --- |
| Write a new entry and finish | 1 (no end; Entries on a phone) | 2: Write a new entry, Finish |
| Reopen an entry to edit | 1 | 2: the entry, then Edit entry. Rereading is now its own view. |
| Show only important entries | 1 | 2: Filters, Important |
| Export everything | 2 | 3: More, Export all entries, Download |

Edit, filter and export each take one more press than before, because those controls are now behind a view or a menu. Writing gets a clear end.

## Evidence

- Before: [`evidence/before/`](evidence/before/), 23 screenshots of `main`.
- After: [`evidence/after/`](evidence/after/), captured from the final build by [`scripts/solace/evidence.mjs`](../../scripts/solace/evidence.mjs):
  - `01`–`16` at 1440×900 and 390×844: empty diary, library, entries, pinned, search and filters, calendar, timeline, reading, its menu, new and existing entry editors, autosaving, saved, Synced, details, inspiration, attachments, distraction-free, the Finish transition (`13-finish-*ms`), the returned library, and save failure with its recovery
  - `themes/`: library, reading and writing in Lavender, Light, Dark and Crimson Liquid Glass, desktop and phone
  - `widths/`: library and writing from 320 to 1920 px, and short screens
  - `video/`: the beginner's journey (open, write, autosave, Finish, the saved entry, reopen, Edit entry) on desktop and phone. I checked frames from both recordings for clipping and unnecessary motion.
  - `checks.json`: every fit and reach result
- The synthetic accounts are signed up against the mock Supabase and thrown away. The demo's entries are its sample data.

## Not done or not verified

- **Browsers:** Firefox and WebKit/Safari aren't installed here; every result above is Chromium.
- **Real devices:** phones were emulated. The on-screen keyboard and the native date picker (`showPicker`) weren't tried on a real phone.
- **People:** no usability testing with students was done.
- **Account switch timing:** words typed in the last 1.2 s before an account switch aren't saved. The guard keeps them out of the other account, and the old editor had the same window.
- **Distraction-free writing** hides the diary's own controls, but the app's sidebar, top bar and dock stay, to avoid changing the global layout.
- **Demo bar measurement:** in the demo, the writing bar sits under the demo's sticky bar by measuring that bar (`[role=region][aria-label=Demo]`). If the demo bar changes, check this.
- **Performance:** no profiler measurements were taken. Only the save indicator listens to sync status; the editor and library don't re-render on sync ticks.
