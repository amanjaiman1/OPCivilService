import assert from "node:assert/strict";
import { test } from "node:test";
import { examCountdown, revisionsDue } from "../src/lib/shell-figures";
import { initialsOf } from "../src/lib/initials";

test("the countdown counts the days to the exam and the share of the preparation gone", () => {
  // The demo account: set up 150 days before 1 December 2026, the exam on 23 May 2027.
  const c = examCountdown({ startDate: "2026-07-04", examDate: "2027-05-23" }, "2026-12-01");
  assert.equal(c.daysLeft, 173);
  assert.ok(Math.abs(c.elapsed - (150 / 323) * 100) < 1e-9);
});

test("the countdown stays between 0 and 100 before the start and after the exam", () => {
  assert.equal(examCountdown({ startDate: "2026-07-04", examDate: "2027-05-23" }, "2027-06-01").elapsed, 100);
  assert.equal(examCountdown({ startDate: "2026-07-04", examDate: "2027-05-23" }, "2026-07-01").elapsed, 0);
  assert.equal(examCountdown({ startDate: "2027-05-23", examDate: "2027-05-23" }, "2027-05-23").elapsed, 0);
});

test("revisions due counts what is due today or earlier", () => {
  const items = [{ nextDue: "2026-11-30" }, { nextDue: "2026-12-01" }, { nextDue: "2026-12-02" }];
  assert.equal(revisionsDue(items, "2026-12-01"), 2);
  assert.equal(revisionsDue([], "2026-12-01"), 0);
});

test("initials take the first letters of up to two words", () => {
  assert.equal(initialsOf("Meera"), "M");
  assert.equal(initialsOf("  meera  rao  singh "), "MR");
  assert.equal(initialsOf(""), "?");
});
