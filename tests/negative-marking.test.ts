import { test } from "node:test";
import assert from "node:assert/strict";
import { PRELIMS_PAPERS, formatMarks, penaltyPerWrong, scorePaper } from "@/lib/negative-marking";

/* The free negative marking calculator: UPSC's standard Prelims scheme,
   with exact one-third penalties (UPSC deducts a third, not 0.66). */

const ok = (r: ReturnType<typeof scorePaper>) => {
  assert.ok(r.ok, r.ok ? "" : r.error);
  return r.score;
};

test("GS Paper I: +2 for a right answer, a third of 2 off for a wrong one, nothing for a blank", () => {
  const s = ok(scorePaper(PRELIMS_PAPERS.gs, 52, 30));
  assert.equal(s.positive, 104);
  assert.equal(formatMarks(s.penalty), "20");
  assert.equal(formatMarks(s.net), "84");
  assert.equal(s.attempted, 82);
  assert.equal(s.unattempted, 18);
  assert.equal(Math.round(s.accuracy ?? 0), 63);
  assert.equal(s.qualifies, null, "GS isn't a qualifying paper");
  assert.equal(formatMarks(s.correctAnswersLost), "10", "every three wrong answers cancel one right one");
  assert.equal(formatMarks(penaltyPerWrong(PRELIMS_PAPERS.gs)), "0.67");
});

test("CSAT: +2.5 and a third of 2.5 off, qualifying at 33 per cent of 200", () => {
  const pass = ok(scorePaper(PRELIMS_PAPERS.csat, 30, 6));
  assert.equal(pass.positive, 75);
  assert.equal(formatMarks(pass.penalty), "5");
  assert.equal(formatMarks(pass.net), "70");
  assert.equal(pass.qualifyingMarks, 66);
  assert.equal(pass.qualifies, true);
  const fail = ok(scorePaper(PRELIMS_PAPERS.csat, 28, 9));
  assert.equal(formatMarks(fail.net), "62.5");
  assert.equal(fail.qualifies, false);
  // Exactly on the line qualifies.
  assert.equal(ok(scorePaper(PRELIMS_PAPERS.csat, 28, 4)).net.toFixed(4), "66.6667");
  assert.equal(formatMarks(penaltyPerWrong(PRELIMS_PAPERS.csat)), "0.83");
});

test("impossible answers are refused with the reason", () => {
  const over = scorePaper(PRELIMS_PAPERS.gs, 80, 30);
  assert.equal(over.ok, false);
  assert.match(over.ok ? "" : over.error, /100 questions/);
  for (const [c, w] of [[-1, 0], [1.5, 0], [Number.NaN, 2]]) assert.equal(scorePaper(PRELIMS_PAPERS.gs, c, w).ok, false);
});

test("no attempts means no accuracy, and all wrong can go below zero", () => {
  assert.equal(ok(scorePaper(PRELIMS_PAPERS.gs, 0, 0)).accuracy, null);
  assert.equal(formatMarks(ok(scorePaper(PRELIMS_PAPERS.gs, 0, 3)).net), "-2");
});

test("marks are shown to two places at most, without trailing zeros", () => {
  assert.equal(formatMarks(84), "84");
  assert.equal(formatMarks(83.3333), "83.33");
  assert.equal(formatMarks(62.5), "62.5");
  assert.equal(formatMarks(-0.001), "0");
});
