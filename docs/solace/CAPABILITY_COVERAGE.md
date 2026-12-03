# Project SOLACE — capability coverage

Every capability the Personal Diary had before the redesign, and where it is now. The data model
(`Reflection`, the `reflections` store key), the store actions (`saveDiaryEntry`, `setDiaryFlag`,
`deleteReflection`), the database and the privacy boundaries are unchanged. No migration is needed.

Browser checks are in `tests/e2e/diary.e2e.mjs` (30 scenarios). Unit checks are in `tests/diary-session.test.ts` (17) and `tests/diary.test.ts` (9).

## Writing

| Capability | Before | Now | Checked by |
| --- | --- | --- | --- |
| Autosave 1.2 s after the last change | editor | unchanged (`AUTOSAVE_MS = 1200`), through one save path (`use-diary-saver.ts`) | e2e: no save at 0.6 s, saved by ~1.2 s; unit |
| Save on leaving the entry, the page, a hidden tab, pagehide | editor | unchanged | e2e: leave before the autosave; switch entries |
| A new entry kept only once it has words, a title or a file | editor | unchanged; a new entry emptied in the same sitting is also let go at Finish | e2e: blank, prompt-only, emptied; unit |
| Clearing an existing entry | the old words came back (bug) | saved cleared; the record stays | e2e (and after a reload); unit |
| Finish | — | new: tag resolved, uploads waited for, saved now, back to the library, entry marked | e2e: 8 scenarios |
| Title (optional), untitled naming | editor | "Give this moment a title..."; `entryTitle` unchanged | e2e: title-only |
| Date, no future days | date field | the long date as a button opening the same date input (`max = today`) | e2e: today by default; calendar's "Write for this day" |
| Category, pinned, important | top bar | Entry details (category select, two switches); also Pin and Important in the reading view's More | e2e |
| Tags (Enter or comma; Backspace removes; up to 12) | under the editor | Add tags panel; a tag still being typed is added at Finish | e2e; unit |
| Prompts (four groups), today's prompt | "Need a prompt?" | "Need inspiration?" panel while writing; "Write with this prompt" and "More prompts" in the library | e2e |
| Bold, italic, heading, lists, quote; Ctrl/Cmd+B and I | toolbar | unchanged, with tooltips; Ctrl/Cmd+Enter also finishes | — |
| Write and Preview | segmented control | Preview toggle (one row on a phone); a tap on the preview goes back to writing | — |
| Word and character counts | footer | footer, quiet | — |
| Legacy mood and gratitude | editor | editor and reading view | — |
| Attachments (private storage, deduplication, limits) | disclosure | Attach a file panel, always mounted; Finish waits for an upload; nothing half-uploaded is saved | e2e: upload during Finish, the same file twice, a file alone, account switch during an upload |
| Focus mode | desktop only; remounted the editor | Distraction-free writing on every screen size; same page, no remount; Escape leaves it | e2e: element identity, cursor, autosave through it |
| Discard a new entry / delete an entry | top bar icon | quiet button in the writing footer; Delete entry in the reading view's More, with the same confirmation and file cleanup | e2e; unit (files shared with a journal day are kept) |
| Export one entry | top bar icon | reading view → More → Export this entry (same confirmation) | — |

## Finding

| Capability | Before | Now | Checked by |
| --- | --- | --- | --- |
| List, pinned first | list | library sections: Pinned, then months (`sortEntries`, `byMonth`) | e2e; unit |
| Timeline | view switch | view switch (optional) | e2e |
| Calendar, a day's entries, write for a day | view switch | view switch (optional) | e2e |
| Search: title, words, category, tags, prompt | search field | "Find a memory..." (`filterEntries` unchanged) | e2e (tags) |
| Pinned / important / with files / category / tag / date filters | always visible | Filters panel; chips for what's in use; Clear filters | e2e: combined, cleared; unit |
| Export all or the shown | header button | More → "Export all entries (N)" / "Export the N shown"; same confirmation and warning | e2e: download and contents |
| Entry links: `/diary`, `/diary?new=1`, `/reflections` | yes | unchanged; plus `/diary?entry=…` and `/diary?write=…` so the back button works | e2e: back button |

## Reading (new)

Date, title (untitled entries are headed by their date), the prompt, the words through `DiaryText`, legacy mood and gratitude, attachments (with preview), category and tags, pinned and important marks, written and edited dates. Edit entry is the primary action; Pin, Important, Export and Delete are under More. Opening an entry saves nothing and changes no timestamp (e2e).

## Saving and sync

| State | Shown as | When |
| --- | --- | --- |
| Nothing written yet | Saves automatically | a new page |
| Change waiting for the pause, or a file uploading | Saving… / Attaching a file… | until the save |
| In the demo | Saved in this demo | the demo keeps nothing |
| Local-only build | Saved on this device | |
| Cloud, sync paused (offline, an error, a held save) | Saved on this device | e2e: offline |
| Cloud, not yet synced | Waiting to sync | |
| Cloud, a sync finished after the save | Synced | e2e |
| The browser refused to store it | Couldn't save — try again (and Try again) | e2e: storage refused, then retried |
| Deleted in another tab or device | This entry was deleted (and Save as a new entry) | e2e |
| Another account opened | Not saved: the account changed | e2e: account switch |

Finish never waits for the network: once the entry is stored on this device, the writing is done (e2e: offline Finish under 2 s).

## Privacy (unchanged)

- Only the diary page reads an entry's words. Coach, Performance Review, habits, mock analytics, reminders and goals keep the boundaries in `docs/personal-diary.md`. Their unit tests pass unchanged.
- Echo can still create an entry only with the diary's own permission, and it can't read existing entries. The Echo e2e suite passes (25/25).
- No new requests. In the e2e suite, diary words appear only in this account's own sync calls (`chronicle_save`/`chronicle_init`), and no request leaves the machine.
- Nothing is analysed: no mood scoring, sentiment or recommendations. No end-to-end encryption is claimed.
