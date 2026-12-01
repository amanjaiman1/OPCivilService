import assert from "node:assert/strict";
import { test } from "node:test";
import { captureLink, withoutCaptureParams } from "../src/lib/capture-routing";
import { EFFECT_LABEL, entryGuideForPath, entryGuideForSection } from "../src/lib/entry-guides";

const today = "2026-11-26";
const link = (path: string, query: string) => captureLink(path, new URLSearchParams(query), today);

test("browsing journal entries, history and analysis does not open Capture", () => {
  assert.equal(link("/journal", ""), null);
  assert.equal(link("/journal", "tab=analysis&date=2026-11-25"), null);
  assert.equal(link("/journal/history", "new=1"), null);
  assert.equal(link("/revision", "section=life"), null);
  assert.equal(link("/journal", "section=other"), null);
});

test("journal capture links restore a section and a valid historical day", () => {
  assert.deepEqual(link("/journal", "new=1"), { date: today, section: "day" });
  assert.deepEqual(link("/journal", "date=2026-11-25&section=life"), { date: "2026-11-25", section: "life" });
  assert.deepEqual(link("/journal", "new=1&section=habit"), { date: today, section: "habit" });
  assert.deepEqual(link("/journal", "date=2026-02-30"), { date: today, section: "day" });
  assert.deepEqual(link("/journal", "date=2026-11-27"), { date: today, section: "day" });
});

test("clearing consumed capture parameters keeps journal context and anchors", () => {
  const url = new URL("https://doordie.example/journal?new=1&tab=topics&section=life&date=2026-11-25#summary");
  assert.equal(withoutCaptureParams(url), "/journal?tab=topics#summary");
});

test("entry guides cover each student entry feature and its nested routes", () => {
  for (const route of [
    "/dashboard", "/journal/history", "/journal/2026-11-25", "/subjects", "/revision", "/goals", "/roadmap",
    "/habits", "/wellbeing/sleep", "/mocks", "/current-affairs", "/books", "/mistakes", "/knowledge-graph",
    "/diary", "/performance-review", "/coach",
  ]) {
    const guide = entryGuideForPath(route);
    assert.ok(guide?.steps.every(Boolean), route);
    // An example entry, field by field, and at least one thing saving does.
    assert.ok(guide?.example.title && guide.example.fields.length >= 2, route);
    assert.ok(guide.example.fields.every(([label, value]) => label.trim() && value.trim()), route);
    assert.ok(guide.effects.length >= 1, route);
    for (const e of guide.effects) {
      assert.ok(e.module.trim() && e.text.trim(), route);
      assert.ok(e.kind in EFFECT_LABEL, `${route}: ${e.kind}`);
    }
  }
  assert.equal(entryGuideForPath("/announcements"), undefined);
});

test("each Daily Capture section has the guide of the page it shares its form with", () => {
  assert.equal(entryGuideForSection("day"), entryGuideForPath("/journal"));
  assert.equal(entryGuideForSection("life"), entryGuideForPath("/wellbeing"));
  assert.equal(entryGuideForSection("goals"), entryGuideForPath("/goals"));
  assert.equal(entryGuideForSection("habit"), entryGuideForPath("/habits"));
});

test("a guide's example is text only: no guide holds anything the store could save", () => {
  // The dialog and the Capture disclosure render these as text; a guide must
  // carry no record-shaped data (ids, dates as ISO strings) that could be
  // mistaken for, or passed to, a store action.
  for (const route of ["/journal", "/revision", "/mocks", "/books", "/diary"]) {
    const text = JSON.stringify(entryGuideForPath(route));
    assert.doesNotMatch(text, /"id"\s*:/, route);
    assert.doesNotMatch(text, /\b\d{4}-\d{2}-\d{2}\b/, route);
  }
});
