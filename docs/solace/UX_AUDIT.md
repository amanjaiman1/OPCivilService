# Project SOLACE — UX audit of the Personal Diary (before the redesign)

Baseline: `main` at `37556ea` (inspected at `931a3fc` as well; the diary is the same in both).
I ran it in a local build against the mock Supabase, in Chromium, at 1440×900 and 390×844: the interactive demo's five sample entries, and a fresh synthetic account for the empty diary and attachments.
Screenshots: [`evidence/before/`](evidence/before/) (23 images, made by [`scripts/solace/baseline.mjs`](../../scripts/solace/baseline.mjs)).
This is an expert review of those screens. No students were observed using it.

## What it did well

- It saved by itself 1.2 s after the last change, and again when you left the entry, the page or the tab. A new entry was kept only once it had words, a title or a file.
- The formatting stayed plain-text Markdown, drawn by a React renderer (`DiaryText`) that never treats an entry as HTML.
- It had list, timeline and calendar views, search across title, words, tags, category and prompt, and filters.
- Every export asked first, named the file and warned that the file isn't protected.
- Privacy was well bounded: only this page reads an entry's words.

## Problems found

| Area | What the baseline showed | Evidence |
| --- | --- | --- |
| First view | On a computer, a list card and an empty "Open an entry, or start a new one" panel stood side by side. Half the screen said nothing. | `library-desktop.jpg` |
| Empty diary | A generic empty state: an icon, two sentences and a button, the same pattern as every data page. Nothing set the diary apart. | `empty-desktop.jpg` |
| Opening an entry | Clicking an entry opened it straight into editing: date and category fields, five icon buttons, the toolbar and the textarea. There was no way to just reread it. | `existing-entry-desktop.jpg` |
| Finishing | There was no end to writing. Autosave kept the words, but nothing said "done", and on a computer the editor stayed open until another entry was picked. On a phone the way back was a small "Entries" button. | `saved-desktop.jpg`, `saved-phone.jpg` |
| Save status | The status was a small grey line at the foot of the editor ("Saved 10:23 AM"). It didn't say whether the words were only on this device or also in the account. | `saved-desktop.jpg` |
| Controls | Category, pin, important, focus mode, export and delete all sat in the editor's top bar, with the same weight as each other and close to the words. Delete was one press from the writing. | `existing-entry-desktop.jpg` |
| Filters | Search, the list/timeline/calendar switch, four flag chips, a category select and up to ten tag chips were all on screen at once, above the entries. | `library-desktop.jpg`, `search-desktop.jpg` |
| Phone | The page header (title, description, How to fill, Export, New entry) took most of the first screen before any entry showed. | `library-phone.jpg` |
| Focus mode | Desktop only. It re-rendered the editor in another part of the page tree, so React mounted it again: the cursor moved, and a new entry relied on the unmount save to keep its words. | `focus-mode-desktop.jpg` |

## A save edge case found in the code

`DiaryEditor.flush()` returned early when an entry had no words, title or file (`if (!hasContent(d)) return false`). For an entry that was already in the diary, clearing all of its text meant the cleared state was never saved. The old words stayed in the store and came back when the entry was reopened. SOLACE saves the cleared entry (its record stays, emptied); the browser suite checks it, including after a reload.

`flush()` also returned `false` in several unrelated situations (unchanged, empty, nothing pending), so its result couldn't tell a caller whether a save had happened, failed, or wasn't needed. SOLACE replaces it with one decision (`decideSave` in `src/lib/diary-session.ts`) and a typed outcome.

## Baseline press counts

| Task | Presses |
| --- | --- |
| Write a new entry | 1 (New entry), then type. No end: on a phone, Entries to go back. |
| Reopen an entry to edit | 1 (the entry opens in the editor) |
| Show only important entries | 1 (the Important chip, always on screen) |
| Export everything | 2 (Export, then Download in the confirmation) |

## Principles taken into the redesign

1. One view at a time with one purpose each: the library (find), reading (revisit), writing (write).
2. One obvious way in (Write a new entry) and one obvious way out (Finish), with autosave unchanged underneath.
3. A save state that tells the truth: on this device, waiting to sync, synced, or couldn't save.
4. Optional things stay optional and out of the way: details, tags, prompts, files and filters are a press away.
5. Rereading is separate from editing, and destructive actions are kept away from the writing.
6. The diary gets a look of its own (paper, a notebook, a date like a calendar page) using only the theme's tokens.
