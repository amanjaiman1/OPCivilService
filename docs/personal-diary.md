# Personal Diary

The Reflections page became the Personal Diary (`/diary`; `/reflections`
redirects there). It is private writing, kept apart from the study record.
Project SOLACE (December 2026) redesigned how it looks and moves: see
[`docs/solace/`](solace/). Code: `src/lib/diary.ts`, `src/lib/diary-session.ts`,
the page and `src/components/diary/`.

## Open. Write. Finish. Revisit.

Three views, one at a time (`components/diary/diary-app.tsx`), each with its
own place in the browser's history so a phone's back gesture returns to the
diary: the library (`/diary`), reading an entry (`/diary?entry=…`) and writing
(`/diary?write=…`; `/diary?new=1` still opens a blank page).

- **The library** welcomes you ("A little space for yourself.") with one
  action, **Write a new entry**, and a prompt for the day if it helps (Write
  with this prompt, More prompts). Then every entry: pinned first, then by
  month, each as a date like a calendar page, its title and a line of it.
  "Find a memory..." searches the title, the words, tags, category and prompt;
  **Filters** holds pinned, important, with attachments, category, tags and a
  date, and what's in use shows as chips with Clear filters. The timeline and
  the calendar are other views. **More** exports everything or only what's
  shown. With nothing written yet: "Every story starts somewhere."
- **Reading** shows the entry as written, with Edit entry, and Pin, Important,
  Export and Delete under More. Opening an entry saves nothing.
- **Writing** is a page: the date, an optional title ("Give this moment a
  title..."), and the words. Attach a file, Add tags, Need inspiration? and
  Entry details (category, important, pinned) are a press away, never needed.
  The header holds Back to diary, the save state and **Finish**.

## Saving

- It saves by itself 1.2 seconds after you stop typing, and when you leave the
  entry, the page or the tab, all through one path
  (`components/diary/use-diary-saver.ts`, decisions in `lib/diary-session.ts`).
  A new entry is kept only once it has a title, words or a file; one written
  and then emptied in the same sitting is let go. An entry that was already in
  the diary and is cleared stays, cleared (its old words don't come back).
- **Finish** adds a tag still being typed, waits for a file still uploading
  (nothing half-uploaded is saved), saves at once, and returns to the library
  with the entry marked. It doesn't wait for the network. Finish means the
  sitting is over; the entry can always be opened again.
- The header says how the save stands: Saving…, Saved on this device, Waiting
  to sync, Synced (only once a sync has finished after the save), Saved in this
  demo, or "Couldn't save — try again" when the browser refuses to store it (the
  words stay, and Try again writes them again). An entry deleted in another tab
  or device isn't written back; its words can be kept as a new entry. Nothing
  is saved once another account is open.

## Writing

- Light formatting kept as plain Markdown: **bold**, *italic*, `## ` headings,
  `- ` and `1. ` lists, `> ` quotes. The toolbar and Ctrl/Cmd+B and +I add the
  marks; Ctrl/Cmd+Enter finishes; Preview shows them. `parseDiary` turns the
  text into plain blocks that are drawn as React elements, never as HTML, so
  nothing in an entry can run.
- A date (any day up to today), a category, tags, pinned and important flags,
  optional prompts, and attachments (the same private storage, limits and
  de-duplication as journal files).
- Distraction-free writing hides everything but the title, the words, Back and
  Finish, on every screen size, without reloading the page you're writing on;
  Escape leaves it. It has nothing to do with Focus Mode's timer.

## Privacy

Only this page reads an entry's words. In particular:

- Performance Review and the Study Coach have no access: their inputs leave
  the diary out by type (`PerformanceData`, `CoachInput`).
- No habit counts diary entries, and nothing scores mood or sentiment. The old
  reflection journal's mood trend and gratitude tally are retired; an older
  entry still shows the mood and gratitude it recorded.
- A goal you set to count diary entries uses the number of entries in its
  window, nothing else.
- Files attached only in the diary don't appear in the journal's file picker.
- The reminder dispatcher receives diary entries as dates only (for the
  "diary gap" reminder), with no title, words, tags, flags, mood or files.
- Entries sync to your own account like the rest of your data; nothing else
  receives them. This is not end-to-end encryption.

## Compatibility

The type stays `Reflection` and the store key `reflections`, so every
reflection is a diary entry with its id. New optional fields: `title`, `tags`,
`category`, `pinned`, `important`, `fileIds`, `createdAt`, `updatedAt`. `mood`
and `gratitude` are kept on the entries that have them. Diary files count as
owners when unused files are cleaned up, and deleting an entry lets go of
files nothing else uses.
