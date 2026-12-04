import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { listedInAllChanges, resolveRelease } from "@/lib/discover/catalog";
import { FEATURE_INVENTORY, featureEntry } from "@/lib/discover/inventory";
import { coverageOf, isReleased, ledgerSummary, PR_LEDGER, RELEASE_BOUNDARY } from "@/lib/discover/pr-ledger";
import { RELEASE_NOTES } from "@/lib/discover/release-notes";
import { THE_NEXT_CHAPTER } from "@/lib/discover/releases/the-next-chapter";
import { AUDIT_ONLY_CATEGORIES, claimIssues, inventoryIssues } from "@/lib/discover/validate";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the release inventory against the audit
   Only merged work is described; open and unmerged pull requests are
   nowhere; a change merged through the combining pull request is
   counted once; superseded work is history, not an offer; every
   included pull request is accounted for; and nothing restricted is
   presented as generally available.
   ════════════════════════════════════════════════════════════════ */

const root = process.cwd();
const released = PR_LEDGER.filter(isReleased).map((r) => r.number);
const excluded = PR_LEDGER.filter((r) => !isReleased(r)).map((r) => r.number);

test("the inventory validates: shapes, ids, availability and words", () => {
  assert.deepEqual(inventoryIssues(FEATURE_INVENTORY), []);
  assert.equal(new Set(FEATURE_INVENTORY.map((f) => f.id)).size, FEATURE_INVENTORY.length);
  assert.equal(new Set(RELEASE_NOTES.map((n) => n.id)).size, RELEASE_NOTES.length);
  for (const n of RELEASE_NOTES) {
    assert.deepEqual([...claimIssues(n.title, n.id), ...claimIssues(n.detail, n.id)], [], n.id);
    assert.ok(!FEATURE_INVENTORY.some((f) => f.id === n.id), `${n.id} is both a feature and a note`);
  }
});

test("every cited implementation file exists at this commit", () => {
  for (const item of [...FEATURE_INVENTORY, ...RELEASE_NOTES]) {
    for (const f of item.sourceFiles) assert.ok(existsSync(join(root, f)), `${item.id}: ${f}`);
  }
});

test("the ledger covers every pull request from #86 to #111, once, with exact merge data", () => {
  const numbers = PR_LEDGER.map((r) => r.number);
  assert.deepEqual(numbers, Array.from({ length: RELEASE_BOUNDARY.lastPr - RELEASE_BOUNDARY.firstPr + 1 }, (_, i) => RELEASE_BOUNDARY.firstPr + i));
  assert.match(RELEASE_BOUNDARY.baseCommit, /^[0-9a-f]{40}$/);
  assert.match(RELEASE_BOUNDARY.targetCommit, /^[0-9a-f]{40}$/);
  for (const r of PR_LEDGER) {
    if (isReleased(r)) {
      assert.match(r.mergeCommit ?? "", /^[0-9a-f]{40}$/, `#${r.number} merge commit`);
      assert.ok(r.mergedAt && Number.isFinite(Date.parse(r.mergedAt)), `#${r.number} merge time`);
      assert.ok(Date.parse(r.mergedAt!) <= Date.parse(RELEASE_BOUNDARY.auditedAt), `#${r.number} merged before the audit`);
    } else {
      assert.equal(r.mergeCommit, undefined, `#${r.number} isn't merged`);
      assert.equal(r.mergedAt, undefined);
    }
  }
  assert.equal(PR_LEDGER.at(-1)!.mergeCommit, RELEASE_BOUNDARY.targetCommit, "the target is the last included merge");
});

test("open pull requests are excluded, and appear nowhere in the release", () => {
  assert.deepEqual(excluded, [90, 109]);
  for (const n of excluded) {
    const r = PR_LEDGER.find((x) => x.number === n)!;
    assert.ok(r.disposition === "excluded-open" || r.disposition === "excluded-unmerged");
    assert.deepEqual(coverageOf(n), { features: [], releaseNotes: [] }, `#${n} is described somewhere`);
  }
  assert.deepEqual(THE_NEXT_CHAPTER.source.includedPrs, released);
  assert.deepEqual(THE_NEXT_CHAPTER.source.excludedPrs, excluded);
  const words = JSON.stringify(resolveRelease(THE_NEXT_CHAPTER));
  assert.ok(!/revelation|commercial|native app/i.test(words), "nothing from the open pull requests is advertised");
});

test("only merged changes are cited, and only from inside the range", () => {
  for (const item of [...FEATURE_INVENTORY, ...RELEASE_NOTES]) {
    for (const n of item.sourcePrs) assert.ok(released.includes(n), `${item.id} cites #${n}, which isn't released here`);
  }
});

test("the combined pull request is counted once: carried changes cite their own numbers", () => {
  const combined = PR_LEDGER.filter((r) => r.disposition === "combined");
  assert.deepEqual(combined.map((r) => r.number), [92]);
  const carried = combined[0].carries!;
  assert.deepEqual(carried, [88, 89, 91]);
  for (const n of carried) {
    const r = PR_LEDGER.find((x) => x.number === n)!;
    assert.equal(r.disposition, "merged-via-combined");
    assert.equal(r.via, 92);
  }
  for (const item of [...FEATURE_INVENTORY, ...RELEASE_NOTES]) {
    if (item.sourcePrs.includes(92)) assert.ok(!item.sourcePrs.some((n) => carried.includes(n)), `${item.id} counts #92 and a pull request it carried`);
  }
  // #92's own contribution is its follow-ups only.
  assert.deepEqual(coverageOf(92), { features: [], releaseNotes: ["help-location-wording", "combined-consistency"] });
});

test("every included pull request maps to at least one feature or release note", () => {
  for (const n of released) {
    const c = coverageOf(n);
    assert.ok(c.features.length + c.releaseNotes.length > 0, `#${n} isn't described anywhere`);
  }
});

test("superseded work is history: archived, pointing at its replacement, never offered", () => {
  const superseded = FEATURE_INVENTORY.filter((f) => f.status === "superseded");
  assert.ok(superseded.length >= 4);
  const placed = new Set(THE_NEXT_CHAPTER.chapters.flatMap((c) => c.features.map((f) => f.feature)));
  for (const f of superseded) {
    assert.equal(f.category, "superseded");
    assert.equal(f.availability.kind, "archived");
    const next = featureEntry(f.supersededBy!);
    assert.ok(next && next.status !== "superseded", `${f.id} points at a live entry`);
    assert.ok(!placed.has(f.id));
    assert.ok(!listedInAllChanges(f, THE_NEXT_CHAPTER));
  }
  // The replaced dock look and the three-theme lineup are recorded with the pull requests that replaced them.
  assert.deepEqual(featureEntry("dock-plus-and-pill")!.sourcePrs, [89, 97, 111]);
  assert.deepEqual(featureEntry("three-theme-lineup")!.sourcePrs, [88, 94]);
});

test("restricted and staff-only work is never presented as generally available", () => {
  for (const f of FEATURE_INVENTORY.filter((x) => x.category === "restricted" || x.category === "administration")) {
    assert.equal(f.notesOnly, true, f.id);
    assert.equal(f.publicSafe, false, f.id);
  }
  const voice = featureEntry("echo-voice-english")!;
  assert.deepEqual(voice.availability, { kind: "echo", input: "voice" });
  assert.ok(voice.limitations.some((l) => /English only/.test(l)));
  assert.equal(featureEntry("echo-other-spoken-languages")!.availability.kind, "unreleased");
  assert.ok(!listedInAllChanges(featureEntry("echo-other-spoken-languages")!, THE_NEXT_CHAPTER));
  assert.deepEqual(featureEntry("data-guardian-center")!.availability, { kind: "permission", permission: "recovery.manage" });
  assert.ok(!listedInAllChanges(featureEntry("data-guardian-center")!, THE_NEXT_CHAPTER), "recovery tools aren't listed for students");
  // Echo and Focus are described with the controls that gate them, never as on for everyone.
  for (const f of FEATURE_INVENTORY.filter((x) => x.project === "ECHO" || x.project === "FOCUS")) {
    assert.ok(["echo", "focus", "archived", "unreleased"].includes(f.availability.kind), `${f.id}: ${f.availability.kind}`);
    if (f.status !== "superseded") assert.equal(f.status, "shipped-default-off", f.id);
  }
  const words = JSON.stringify(resolveRelease(THE_NEXT_CHAPTER));
  assert.ok(!/super admin|service.role|recovery key|DATA_GUARDIAN_|echo_commit|platform_/i.test(words), "no administrative or operational detail in student-facing words");
});

test("every student-facing feature has exactly one place: a chapter, or All changes", () => {
  const placed = THE_NEXT_CHAPTER.chapters.flatMap((c) => c.features.map((f) => f.feature));
  assert.equal(new Set(placed).size, placed.length);
  for (const f of FEATURE_INVENTORY) {
    const audit = AUDIT_ONLY_CATEGORIES.includes(f.category) || f.category === "restricted";
    if (!audit && !f.notesOnly) assert.ok(placed.includes(f.id), `${f.id} has no chapter`);
    if (f.notesOnly) assert.ok(!placed.includes(f.id), `${f.id} is notes-only but has a chapter`);
  }
  const resolved = resolveRelease(THE_NEXT_CHAPTER);
  const listed = new Set(resolved.allChanges.features.map((f) => f.id));
  for (const id of placed) assert.ok(listed.has(id), `${id} isn't in All changes`);
  // Student-visible release notes are all listed, and only those.
  assert.deepEqual([...THE_NEXT_CHAPTER.releaseNotes].sort(), RELEASE_NOTES.filter((n) => n.studentVisible).map((n) => n.id).sort());
});

test("every feature's pull requests and the ledger agree on what each pull request did", () => {
  const summary = ledgerSummary();
  assert.deepEqual(summary, { inspected: 26, released: 24, excluded: 2, combined: 1, mergedViaCombined: 3 });
  // Each feature is cited by the pull requests that made it, and each of those is released.
  for (const f of FEATURE_INVENTORY) {
    for (const n of f.sourcePrs) assert.ok(coverageOf(n).features.includes(f.id), `${f.id} and #${n}`);
  }
  // The distinct improvements the release describes: live features plus release notes (superseded entries are history).
  const live = FEATURE_INVENTORY.filter((f) => f.status !== "superseded");
  assert.ok(live.length >= 45, `${live.length} live features`);
  assert.ok(RELEASE_NOTES.length >= 35, `${RELEASE_NOTES.length} release notes`);
});
