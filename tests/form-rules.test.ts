import { test } from "node:test";
import assert from "node:assert/strict";
import { composeMock, emptyMock, mockTotals } from "@/lib/mock-analytics";
import { emptyMistake, mistakeIsComplete } from "@/lib/mistakes";
import { caIsComplete, caTagsFrom, emptyCA, CA_CATEGORIES } from "@/lib/current-affairs";
import { bookIsComplete, emptyBook, DEFAULT_BOOK_PAGES } from "@/lib/books";
import { emptySubject, subjectIdFor } from "@/lib/subjects";
import { emptyGoal, goalForSave } from "@/lib/goals";
import { CA_CATEGORY_VALUES } from "@/lib/echo/registry/fields";

/* ════════════════════════════════════════════════════════════════
   The forms' save rules, moved into lib so Project Echo can reuse
   them. These pin the behaviour the forms had before the move.
   ════════════════════════════════════════════════════════════════ */

test("a mock without sections keeps the typed score and maximum, as the composer did", () => {
  const m = composeMock({ ...emptyMock({ id: "m1", date: "2026-11-25" }), name: "FLT 4", score: 110, max: 200 });
  assert.equal(m.ok, true);
  if (!m.ok) return;
  assert.deepEqual(
    { score: m.mock.score, max: m.mock.max, sections: m.mock.sections, attempted: m.mock.attempted, negative: m.mock.negative, markPerQ: m.mock.markPerQ, negPerWrong: m.mock.negPerWrong, category: m.mock.category },
    { score: 110, max: 200, sections: undefined, attempted: undefined, negative: undefined, markPerQ: 2, negPerWrong: 0.66, category: "Prelims" },
  );
});

test("a mock with sections works its totals out from them, with negative marking", () => {
  const draft = {
    ...emptyMock({ id: "m2", date: "2026-11-25" }),
    name: "Sectional 1",
    sections: [
      { name: "Polity", questions: 20, attempted: 18, correct: 15, wrong: 0, score: 0, max: 0, timeSpent: 20 },
      { name: "  ", questions: 10, attempted: 10, correct: 10, wrong: 0, score: 0, max: 0 },
    ],
  };
  const m = composeMock(draft);
  assert.equal(m.ok, true);
  if (!m.ok) return;
  assert.equal(m.mock.sections?.length, 1, "an unnamed section is dropped");
  assert.deepEqual(
    { score: m.mock.score, max: m.mock.max, attempted: m.mock.attempted, correct: m.mock.correct, wrong: m.mock.wrong, negative: m.mock.negative, unattempted: m.mock.unattempted, time: m.mock.timeTakenMin },
    { score: 28, max: 40, attempted: 18, correct: 15, wrong: 3, negative: 2, unattempted: 2, time: 20 },
  );
  assert.deepEqual(mockTotals(draft.sections, draft.type)?.score, 28);
});

test("a Mains mock keeps section marks as typed and has no negative marking", () => {
  const m = composeMock({ ...emptyMock(), name: "GS2", type: "Mains GS", sections: [{ name: "GS Paper II", attempted: 0, correct: 0, wrong: 0, score: 98, max: 250, timeSpent: 180 }] });
  assert.equal(m.ok, true);
  if (!m.ok) return;
  assert.deepEqual([m.mock.score, m.mock.max, m.mock.negative, m.mock.markPerQ, m.mock.category], [98, 250, undefined, undefined, "Mains"]);
});

test("the composer refuses a mock without a name or without maximum marks", () => {
  assert.deepEqual(composeMock({ ...emptyMock(), name: " " }), { ok: false, error: "missing_name" });
  assert.deepEqual(composeMock({ ...emptyMock(), name: "x", max: 0 }), { ok: false, error: "missing_max" });
});

test("the forms' new records keep their defaults, and accept a fixed id and date", () => {
  const mistake = emptyMistake("polity", { id: "mis-1", date: "2026-11-20" });
  assert.deepEqual([mistake.id, mistake.date, mistake.nextReview, mistake.category, mistake.status, mistake.intervalDays], ["mis-1", "2026-11-20", "2026-11-20", "Conceptual", "Open", 1]);
  assert.equal(mistakeIsComplete(mistake), false);
  assert.equal(mistakeIsComplete({ ...mistake, question: "Which article?" }), true);
  const ca = emptyCA({ id: "ca-1", date: "2026-11-20" });
  assert.deepEqual([ca.category, ca.prelimsRelevant, ca.mainsRelevant, ca.bookmarked, caIsComplete(ca)], ["Polity", true, true, false, false]);
  assert.deepEqual(caTagsFrom(" defence , cooperation,, "), ["defence", "cooperation"]);
  assert.deepEqual(CA_CATEGORIES, [...CA_CATEGORY_VALUES]);
  const book = emptyBook({ id: "book-x" });
  assert.deepEqual([book.id, book.totalPages, book.status, bookIsComplete(book)], ["book-x", DEFAULT_BOOK_PAGES, "To Read", false]);
  assert.deepEqual(emptySubject(), { id: "", name: "", paper: "GS1", topics: [], weightage: undefined });
  const goal = emptyGoal({ id: "g-1", createdOn: "2026-11-25" });
  assert.deepEqual([goal.id, goal.createdOn, goal.horizon, goal.metric, goal.target], ["g-1", "2026-11-25", "Weekly", "studyHours", 10]);
});

test("a new subject's id is a slug of its name", () => {
  assert.equal(subjectIdFor("International Relations"), "international-relations");
  assert.equal(subjectIdFor("  Art & Culture  "), "art-culture");
  assert.equal(subjectIdFor("!!!", () => "sub_fallback"), "sub_fallback");
});

test("a goal is saved trimmed, without blank milestones, and a milestone goal's target is its step count", () => {
  const g = goalForSave({ ...emptyGoal({ id: "g" }), title: "  Finish Laxmikanth ", metric: "milestones", unit: " ", milestones: [{ id: "a", title: " Part 1 " }, { id: "b", title: "  " }] });
  assert.deepEqual([g.title, g.unit, g.milestones, g.target], ["Finish Laxmikanth", undefined, [{ id: "a", title: "Part 1" }], 1]);
  const plain = goalForSave({ ...emptyGoal({ id: "h" }), title: "Hours", milestones: [] });
  assert.equal("milestones" in plain, false);
});
