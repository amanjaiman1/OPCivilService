import { test } from "node:test";
import assert from "node:assert/strict";
import { merge3 } from "@/lib/sync/merge";
import { mergeDiscoverRecords, type DiscoverRecord } from "@/lib/discover/progress";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — two devices' exploration records merge quietly
   lib/sync/merge.ts takes no imports, so it carries its own copy of
   lib/discover/progress.ts's merge rule. These tests hold the two
   equal on generated pairs, and check that a clash between devices is
   never reported to the student as a conflict.
   ════════════════════════════════════════════════════════════════ */

const CHAPTERS = ["intelligent-preparation", "a-more-personal-space", "effortless-navigation", "beauty-in-every-detail"];

function record(seed: number): DiscoverRecord {
  const pick = CHAPTERS.filter((_, i) => (seed >> i) & 1);
  const r: DiscoverRecord = {
    v: 1 + (seed % 3),
    status: seed % 5 === 0 ? "completed" : "started",
    at: new Date(Date.UTC(2026, 11, 10, seed % 24)).toISOString(),
    chapters: pick,
  };
  if (seed % 2) r.resume = CHAPTERS[seed % CHAPTERS.length];
  if (seed % 7 === 0) r.seen = 1 + (seed % 2);
  return r;
}

const profileWith = (rec: DiscoverRecord | undefined) => ({ profile: { name: "Sample", discover: rec ? { "the-next-chapter": rec } : undefined } });

test("the merge's copy of the rule is progress.ts's rule, on generated pairs", () => {
  for (let a = 0; a < 40; a++) {
    for (let b = 0; b < 40; b += 3) {
      const ra = record(a);
      const rb = record(b + 101);
      const base = profileWith({ v: 1, status: "started", at: "2026-12-01T00:00:00.000Z", chapters: [] });
      const { value, conflicts } = merge3(base, profileWith(ra), profileWith(rb));
      const merged = (value as ReturnType<typeof profileWith>).profile.discover!["the-next-chapter"];
      // Both devices changed the record: the quiet rule decides, and nothing is reported.
      if (JSON.stringify(ra) !== JSON.stringify(rb)) {
        assert.deepEqual(merged, mergeDiscoverRecords(ra, rb), `pair ${a}/${b}`);
        assert.deepEqual(conflicts.filter((c) => c.path.startsWith("profile.discover")), [], `pair ${a}/${b} reported a conflict`);
      }
    }
  }
});

test("a record only one device changed is taken as it is", () => {
  const base = profileWith(undefined);
  const mine = profileWith(record(3));
  const { value, conflicts } = merge3(base, mine, base);
  assert.deepEqual((value as ReturnType<typeof profileWith>).profile.discover, mine.profile.discover);
  assert.deepEqual(conflicts, []);
});
