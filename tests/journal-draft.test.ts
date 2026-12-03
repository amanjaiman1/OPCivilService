import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyEntry, MAX_DAY_STUDY_HOURS, prepareJournalDraft, recordedSleepFor, toDraft } from "@/lib/journal-draft";
import { emptyEntry as fromConstants, toDraft as toDraftFromConstants } from "@/components/journal/constants";
import type { JournalEntry, LifeEntry } from "@/lib/types";

/* A journal day's rules, moved from the editor to lib/journal-draft.ts unchanged. */

const TODAY = "2026-11-25";
const day = (over: Partial<JournalEntry> = {}): JournalEntry => ({ ...emptyEntry("2026-11-24"), blocks: [{ subjectId: "polity", hours: 2 }], ...over });
const none = { journal: [] as JournalEntry[], lifeLog: [] as LifeEntry[] };

test("the editor's old names are the same functions", () => {
  assert.equal(fromConstants, emptyEntry);
  assert.equal(toDraftFromConstants, toDraft);
});

test("a fresh day has the editor's defaults", () => {
  const e = emptyEntry("2026-11-24");
  assert.deepEqual([e.date, e.mood, e.energy, e.motivation, e.focus, e.totalHours, e.blocks], ["2026-11-24", 3, 3, 3, 3, 0, [{ subjectId: "", hours: 2 }]]);
  assert.match(e.id, /^j/);
});

test("rows without a subject or hours are dropped and the total is rounded to a tenth", () => {
  const r = prepareJournalDraft(day({ blocks: [{ subjectId: "polity", hours: 1.25 }, { subjectId: "", hours: 2 }, { subjectId: "economy", hours: 0 }, { subjectId: "geography", hours: 0.33 }] }), TODAY, none);
  assert.ok(r.entry);
  assert.deepEqual(r.entry.blocks, [{ subjectId: "polity", hours: 1.25 }, { subjectId: "geography", hours: 0.33 }]);
  assert.equal(r.entry.totalHours, 1.6);
});

test("a day holds at most 24 hours and can't be in the future", () => {
  assert.equal(MAX_DAY_STUDY_HOURS, 24);
  assert.ok(prepareJournalDraft(day({ blocks: [{ subjectId: "polity", hours: 24 }] }), TODAY, none).entry);
  assert.match(prepareJournalDraft(day({ blocks: [{ subjectId: "polity", hours: 20 }, { subjectId: "economy", hours: 4.5 }] }), TODAY, none).error ?? "", /more than 24 hours/);
  assert.equal(prepareJournalDraft(day({ date: "2026-11-26" }), TODAY, none).error, "Pick today or an earlier day.");
  assert.ok(prepareJournalDraft(day({ date: TODAY }), TODAY, none).entry);
});

test("the night's times come from the morning check-in, the Life Dashboard first", () => {
  const journal = [day({ wakeTime: "07:00", sleepTime: "23:00" })];
  const lifeLog: LifeEntry[] = [{ id: "life-2026-11-24", date: "2026-11-24", wakeTime: "06:15" }];
  assert.deepEqual(recordedSleepFor("2026-11-24", journal, lifeLog), { wakeTime: "06:15", sleepTime: "23:00" });
  const r = prepareJournalDraft(day({ wakeTime: "09:00", sleepTime: "01:00" }), TODAY, { journal, lifeLog });
  assert.deepEqual([r.entry?.wakeTime, r.entry?.sleepTime], ["06:15", "23:00"]);
});

test("blank writing is stored as absent and blank topic names are dropped", () => {
  const r = prepareJournalDraft(day({ highlights: "  ", reflection: " kept ", completedTopics: [{ id: "a", name: " " }, { id: "b", name: "Federalism" }] }), TODAY, none);
  assert.equal(r.entry?.highlights, undefined);
  assert.equal(r.entry?.reflection, "kept");
  assert.deepEqual(r.entry?.completedTopics?.map((c) => c.id), ["b"]);
});

test("a stored day opens as a full draft without touching the stored one", () => {
  const stored: JournalEntry = { id: "j1", date: "2026-11-24", blocks: [{ subjectId: "polity", hours: 2 }], totalHours: 2, mood: 4, energy: 4, motivation: undefined as unknown as number, focus: 2, topicsCompleted: ["Federalism"] };
  const draft = toDraft(stored);
  assert.deepEqual([draft.wins, draft.revisionSessions, draft.motivation, "topicsCompleted" in draft], [[], [], 2, false]);
  draft.blocks[0].hours = 5;
  assert.equal(stored.blocks[0].hours, 2);
  assert.equal(draft.completedTopics?.[0].name, "Federalism");
});
