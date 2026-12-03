import { test } from "node:test";
import assert from "node:assert/strict";
import type { Reflection } from "@/lib/types";
import { NO_DIARY_FILTER } from "@/lib/diary";
import {
  AUTOSAVE_MS,
  MAX_TAGS,
  activeFilters,
  dateTile,
  decideSave,
  draftSignature,
  hasWords,
  isFiltering,
  letGoOfEmpty,
  librarySections,
  revealEntry,
  saveLabel,
  tidyEntry,
  withPendingTag,
  type SaveStatus,
} from "@/lib/diary-session";

const entry = (over: Partial<Reflection> & { id: string }): Reflection => ({ date: "2026-12-03", content: "", ...over });
const saved = (r: Reflection) => draftSignature(r);

/* ── what a save does ────────────────────────────────────────── */

test("autosave still waits 1.2 seconds after the last change", () => {
  assert.equal(AUTOSAVE_MS, 1200);
});

test("a new entry with nothing in it is never kept; words, a title or a file make it an entry", () => {
  const base = { lastSaved: null, unsavedFiles: 0, uploading: false, existsInStore: false, kept: false };
  assert.equal(decideSave({ ...base, draft: entry({ id: "a" }) }), "empty-new");
  // A prompt, tags or a category alone aren't an entry.
  assert.equal(decideSave({ ...base, draft: entry({ id: "a", prompt: "What went well?", tags: ["calm"], category: "Idea" }) }), "empty-new");
  assert.equal(decideSave({ ...base, draft: entry({ id: "a", content: "  \n " }) }), "empty-new");
  assert.equal(decideSave({ ...base, draft: entry({ id: "a", content: "A quiet day." }) }), "save");
  assert.equal(decideSave({ ...base, draft: entry({ id: "a", title: "Mock day" }) }), "save", "a title alone");
  assert.equal(decideSave({ ...base, draft: entry({ id: "a", fileIds: ["f1"] }) }), "save", "a file alone");
});

test("an unchanged entry isn't saved again, but a changed flag, tag, date or file is", () => {
  const r = entry({ id: "a", content: "Words", tags: ["calm"] });
  const base = { lastSaved: saved(r), unsavedFiles: 0, uploading: false, existsInStore: true, kept: true };
  assert.equal(decideSave({ ...base, draft: r }), "nothing-new");
  assert.equal(decideSave({ ...base, draft: { ...r, pinned: true } }), "save");
  assert.equal(decideSave({ ...base, draft: { ...r, important: true } }), "save");
  assert.equal(decideSave({ ...base, draft: { ...r, tags: ["calm", "mock"] } }), "save");
  assert.equal(decideSave({ ...base, draft: { ...r, date: "2026-12-01" } }), "save");
  assert.equal(decideSave({ ...base, draft: { ...r, prompt: "What went well?" } }), "save");
  assert.equal(decideSave({ ...base, draft: { ...r, category: "Worry" } }), "save");
  // A file uploaded in this sitting and not yet saved is a change, even with the same ids.
  assert.equal(decideSave({ ...base, draft: r, unsavedFiles: 1 }), "save");
});

test("clearing an entry that was in the diary saves it cleared: its old words don't come back", () => {
  const was = entry({ id: "a", content: "Something I'd rather not keep." });
  const cleared = { ...was, content: "" };
  assert.equal(hasWords(cleared), false);
  assert.equal(decideSave({ draft: cleared, lastSaved: saved(was), unsavedFiles: 0, uploading: false, existsInStore: true, kept: true }), "save");
});

test("nothing half-uploaded is saved: a running upload makes the save wait", () => {
  const r = entry({ id: "a", content: "With a photo" });
  assert.equal(decideSave({ draft: r, lastSaved: null, unsavedFiles: 0, uploading: true, existsInStore: false, kept: false }), "wait-for-uploads");
});

test("an entry deleted elsewhere after it was opened is not written back", () => {
  const r = entry({ id: "a", content: "Words, then more words" });
  assert.equal(decideSave({ draft: r, lastSaved: saved({ ...r, content: "Words" }), unsavedFiles: 0, uploading: false, existsInStore: false, kept: true }), "deleted-elsewhere");
  // A new entry not yet kept isn't "deleted": it saves.
  assert.equal(decideSave({ draft: r, lastSaved: null, unsavedFiles: 0, uploading: false, existsInStore: false, kept: false }), "save");
});

test("a new entry this sitting kept and then emptied is let go at Finish; one that existed before stays", () => {
  const empty = entry({ id: "a" });
  assert.equal(letGoOfEmpty({ createdHere: true, kept: true, draft: empty }), true);
  assert.equal(letGoOfEmpty({ createdHere: false, kept: true, draft: empty }), false);
  assert.equal(letGoOfEmpty({ createdHere: true, kept: false, draft: empty }), false);
  assert.equal(letGoOfEmpty({ createdHere: true, kept: true, draft: entry({ id: "a", title: "Kept" }) }), false);
});

test("a tag typed but not added is added at Finish, tidied, once, and never past the limit", () => {
  const r = entry({ id: "a", tags: ["calm"] });
  assert.deepEqual(withPendingTag(r, "  #Exam Stress ").tags, ["calm", "exam stress"]);
  assert.equal(withPendingTag(r, "Calm"), r, "already there");
  assert.equal(withPendingTag(r, "  "), r, "nothing typed");
  const full = entry({ id: "b", tags: Array.from({ length: MAX_TAGS }, (_, i) => `t${i}`) });
  assert.equal(withPendingTag(full, "one more"), full);
});

test("empty fields are left off when saved, and the title is trimmed", () => {
  const t = tidyEntry(entry({ id: "a", content: "x", title: "  Mock day ", prompt: "", category: "", tags: [], pinned: false, important: false }));
  assert.deepEqual(t, { id: "a", date: "2026-12-03", content: "x", title: "Mock day" });
});

/* ── how a save is said ─────────────────────────────────────── */

const at = "2026-12-03T10:00:00.000Z";
const savedHere: SaveStatus = { phase: "saved", at, durability: "device" };
const idle = { changes: false, uploads: false };

test("the save says Saving… while a change waits, and never claims more than happened", () => {
  assert.equal(saveLabel({ phase: "blank" }, { mode: "cloud" }, idle).text, "Saves automatically");
  assert.equal(saveLabel(savedHere, { mode: "cloud" }, { changes: true, uploads: false }).text, "Saving…");
  assert.equal(saveLabel(savedHere, { mode: "cloud" }, { changes: true, uploads: true }).text, "Attaching a file…");
  assert.equal(saveLabel({ phase: "saved", at, durability: "demo" }, { mode: "demo" }, idle).text, "Saved in this demo");
  assert.equal(saveLabel(savedHere, { mode: "local" }, idle).text, "Saved on this device");
});

test("Synced only once a sync has finished after the save; before that, waiting, or on this device when it can't go on", () => {
  assert.equal(saveLabel(savedHere, { mode: "cloud", status: "synced", pending: false, lastSyncedAt: "2026-12-03T10:00:03.000Z" }, idle).text, "Synced");
  // A sync that finished before this save doesn't count.
  assert.equal(saveLabel(savedHere, { mode: "cloud", status: "synced", pending: false, lastSyncedAt: "2026-12-03T09:59:00.000Z" }, idle).text, "Waiting to sync");
  assert.equal(saveLabel(savedHere, { mode: "cloud", status: "syncing", pending: true, lastSyncedAt: null }, idle).text, "Waiting to sync");
  const offline = saveLabel(savedHere, { mode: "cloud", status: "offline", pending: true, lastSyncedAt: null }, idle);
  assert.equal(offline.text, "Saved on this device");
  assert.match(offline.detail, /offline/);
  assert.equal(saveLabel(savedHere, { mode: "cloud", status: "held", pending: true, lastSyncedAt: null }, idle).text, "Saved on this device");
});

test("a save the browser refused says so and offers to try again; the other failures say what happened", () => {
  const storage = saveLabel({ phase: "failed", reason: "storage" }, { mode: "cloud" }, idle);
  assert.equal(storage.text, "Couldn't save — try again");
  assert.equal(storage.tone, "problem");
  assert.equal(storage.retry, true);
  assert.equal(saveLabel({ phase: "failed", reason: "error" }, { mode: "local" }, idle).retry, true);
  assert.equal(saveLabel({ phase: "failed", reason: "deleted" }, { mode: "cloud" }, idle).retry, false);
  assert.equal(saveLabel({ phase: "failed", reason: "account" }, { mode: "cloud" }, idle).text, "Not saved: the account changed");
  // A failure is said even while more changes wait.
  assert.equal(saveLabel({ phase: "failed", reason: "storage" }, { mode: "cloud" }, { changes: true, uploads: false }).tone, "problem");
});

/* ── the library ─────────────────────────────────────────────── */

const list = [
  entry({ id: "old", date: "2026-10-30", content: "October" }),
  entry({ id: "pin", date: "2026-11-02", content: "Pinned one", pinned: true }),
  entry({ id: "dec", date: "2026-12-01", content: "December", important: true, category: "Worry", tags: ["mock"] }),
  entry({ id: "nov", date: "2026-11-20", content: "November", fileIds: ["f"] }),
];

test("pinned entries come first, as their own section; the rest go by month, newest first", () => {
  const s = librarySections(list);
  assert.deepEqual(
    s.map((x) => [x.key, x.entries.map((e) => e.id)]),
    [
      ["pinned", ["pin"]],
      ["2026-12", ["dec"]],
      ["2026-11", ["nov"]],
      ["2026-10", ["old"]],
    ],
  );
  assert.equal(s[0].label, "Pinned");
  assert.equal(s[1].label, "December 2026");
  assert.deepEqual(librarySections([]), []);
});

test("filters in use show as chips, each removable, and searching counts as filtering", () => {
  assert.equal(isFiltering(NO_DIARY_FILTER), false);
  assert.equal(isFiltering({ ...NO_DIARY_FILTER, query: "  " }), false);
  const f = { ...NO_DIARY_FILTER, query: "mock", flag: "important" as const, category: "Worry", tag: "mock", date: "2026-12-01" };
  const chips = activeFilters(f, (d) => `day ${d}`);
  assert.deepEqual(
    chips.map((c) => c.label),
    ["“mock”", "Important", "Worry", "#mock", "day 2026-12-01"],
  );
  assert.equal(chips[1].without.flag, "all");
  assert.equal(chips[4].without.date, null);
  assert.equal(activeFilters({ ...NO_DIARY_FILTER, flag: "files" }, String)[0].label, "With attachments");
});

test("after Finish the library shows the entry: filters that hide it are cleared, the calendar moves to its month or gives way to the list", () => {
  const e = list[2];
  const shown = { filter: { ...NO_DIARY_FILTER, query: "december" }, view: "list" as const, month: "2026-12" };
  assert.deepEqual(revealEntry(e, shown), shown, "already shown: nothing moves");
  const hidden = { filter: { ...NO_DIARY_FILTER, flag: "pinned" as const }, view: "timeline" as const, month: "2026-12" };
  assert.deepEqual(revealEntry(e, hidden), { filter: NO_DIARY_FILTER, view: "timeline", month: "2026-12" });
  const elsewhere = { filter: NO_DIARY_FILTER, view: "calendar" as const, month: "2026-10" };
  assert.deepEqual(revealEntry(e, elsewhere), { filter: NO_DIARY_FILTER, view: "calendar", month: "2026-12" });
  const otherDay = { filter: { ...NO_DIARY_FILTER, date: "2026-11-20" }, view: "calendar" as const, month: "2026-11" };
  assert.deepEqual(revealEntry(e, otherDay), { filter: NO_DIARY_FILTER, view: "list", month: "2026-12" });
});

test("a card's date tile reads like a calendar page", () => {
  assert.deepEqual(dateTile("2026-12-03"), { day: "03", month: "Dec", weekday: "Thu", year: "2026" });
});

/* ── attachments the diary owns ─────────────────────────────── */

test("deleting an entry lets go of files only it held, never a file a journal day also holds", async () => {
  const { pruneFiles } = await import("@/lib/files");
  const file = (id: string) => ({ id, sha256: id, path: `u/${id}`, name: `${id}.txt`, type: "text/plain", size: 1, addedAt: "2026-12-01T00:00:00Z" });
  const files = [file("only-diary"), file("shared")];
  const journal = [{ date: "2026-12-01", fileIds: ["shared"] }] as never[];
  // The entry that held both is deleted: the remaining diary holds nothing.
  const out = pruneFiles({ files, journal, goals: [], lifeLog: [], reflections: [] });
  assert.deepEqual(
    out.files.map((f) => f.id),
    ["shared"],
  );
  assert.deepEqual(out.unusedPaths, ["u/only-diary"]);
  // While an entry holds a file, it stays.
  assert.equal(pruneFiles({ files, journal, goals: [], lifeLog: [], reflections: [{ fileIds: ["only-diary"] }] }).removed.length, 0);
});
