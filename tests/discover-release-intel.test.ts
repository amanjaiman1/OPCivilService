import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyPullRequests, prFromMergeSubject, reviewList } from "../scripts/discover/intel-lib.mjs";
import { coverageOf, PR_LEDGER } from "@/lib/discover/pr-ledger";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — release intelligence, without a network
   The candidate list for the next release is worked out from the
   history alone (and GitHub's state when it's available). Replayed
   here on the shape of this release's real history: #92 combining #88,
   #89 and #91, two open pull requests, everything else merged directly.
   ════════════════════════════════════════════════════════════════ */

const sha = (n: number) => n.toString(16).padStart(40, "0");
const firstParent = [86, 87, 92, 93, 94, 95, 97, 98, 99, 100, 101, 102, 103, 96, 104, 105, 106, 107, 108, 110, 111].map((n) => ({ sha: sha(n), pr: n }));
const nested: Record<number, number[]> = { 92: [91, 89, 88] };
const github: Record<number, { state: "open" | "closed"; merged: boolean }> = { 90: { state: "open", merged: false }, 109: { state: "open", merged: false } };

test("merge subjects: GitHub's own and a combining pull request's", () => {
  assert.equal(prFromMergeSubject("Merge pull request #92 from amanjaiman1/feat/x"), 92);
  assert.equal(prFromMergeSubject("Merge #88: Keep three themes: Lavender, Light and Dark"), 88);
  assert.equal(prFromMergeSubject("Merge branch 'main' into feat/x"), null);
  assert.equal(prFromMergeSubject("feat: Merge #12 later"), null);
  assert.equal(prFromMergeSubject(undefined), null);
});

test("the history alone reproduces this release's ledger", () => {
  const classified = classifyPullRequests({ firstParent, nested, github, range: { first: 86, last: 111 } });
  const byNumber = new Map(classified.map((c: { number: number; disposition: string }) => [c.number, c.disposition]));
  for (const r of PR_LEDGER) assert.equal(byNumber.get(r.number), r.disposition, `#${r.number}`);
  const combined = classified.find((c: { number: number }) => c.number === 92);
  assert.deepEqual(combined?.carries, [88, 89, 91]);
  const review = reviewList(classified, PR_LEDGER, coverageOf);
  assert.deepEqual(review, { uncovered: [], disagreements: [], unknown: [] });
});

test("without GitHub, unmerged pull requests are unknown, never released", () => {
  const classified = classifyPullRequests({ firstParent, nested, range: { first: 86, last: 111 } });
  const open = classified.filter((c: { number: number }) => c.number === 90 || c.number === 109);
  assert.deepEqual(open.map((c: { disposition: string }) => c.disposition), ["unknown", "unknown"]);
  assert.deepEqual(reviewList(classified, PR_LEDGER, coverageOf).unknown, [90, 109]);
});

test("a pull request merged on GitHub but absent from this history is not treated as released", () => {
  const classified = classifyPullRequests({ firstParent: [], nested: {}, github: { 120: { state: "closed", merged: true } }, range: { first: 120, last: 120 } });
  assert.deepEqual(classified, [{ number: 120, disposition: "merged-elsewhere" }]);
});

test("a new merged pull request without an inventory entry is flagged for the owner", () => {
  const next = classifyPullRequests({ firstParent: [{ sha: sha(112), pr: 112 }], nested: {}, github: {}, range: { first: 112, last: 112 } });
  assert.deepEqual(reviewList(next, PR_LEDGER, coverageOf).uncovered, [112]);
});
