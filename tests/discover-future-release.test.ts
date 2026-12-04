import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_CONTEXT } from "@/lib/discover/catalog";
import { FEATURE_INVENTORY } from "@/lib/discover/inventory";
import { discoverStatus, nextDiscoverRecord, type DiscoverRecords } from "@/lib/discover/progress";
import { THE_NEXT_CHAPTER } from "@/lib/discover/releases/the-next-chapter";
import { CHAPTER_ARTS, CHAPTER_LAYOUTS, MOTION_PROFILES, type DiscoverRelease } from "@/lib/discover/schema";
import { contentFingerprint, currentRequirement } from "@/lib/discover/snapshot";
import { checkRelease, normaliseWorking, parseImport, planPublication, type StudioRow } from "@/lib/discover/studio-check";
import { briefShape, latestFor, readSummary, releasesFor, type DiscoverSummary } from "@/lib/discover/summary";
import { campaignDecision } from "@/lib/discover/announcement";
import { discoverView, historyFromBriefs, runningInventory } from "@/lib/discover/view";
import { NEXT_FEATURES, NEXT_NOTES, nextRelease } from "./fixtures/discover/next-release";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the release after The Next Chapter (Phase 04)
   A second release prepared the way the owner would: the facts of the
   pull requests merged since (#112, #114) added to the inventory, a
   manifest with its own chapters in a different arrangement, checked,
   planned and published by the same code as the first. It proves the
   platform takes another release without redesign: stable identities,
   progress kept apart, history, validation, the same presentation
   presets, publications that don't touch each other, availability, and
   no improvement told twice. Nothing here enters the app's catalog.
   ════════════════════════════════════════════════════════════════ */

const ctx = { ...DEFAULT_CONTEXT, inventory: [...FEATURE_INVENTORY, ...NEXT_FEATURES], notes: [...DEFAULT_CONTEXT.notes, ...NEXT_NOTES] };
const T1 = "2026-12-10T05:00:00.000Z";
const T2 = "2027-01-15T05:00:00.000Z";
const row = (over: Partial<StudioRow> = {}): StudioRow => ({ status: "review", workingState: "review", version: 3, currentRevision: null, announceRevision: null, publishedAt: null, ...over });

/** Publishes a release as Release Studio would, after The Next Chapter where `others` says so. */
function publish(release: DiscoverRelease, others: { key: string; status: "published"; firstPr: number; lastPr: number }[], now: string) {
  const working = normaliseWorking(structuredClone(release), { currentRevision: null, announceRevision: null });
  const { check } = checkRelease(working, { others, self: release.id }, ctx);
  assert.ok(check.ok, `${release.id}: ${JSON.stringify(check.issues.slice(0, 3))}`);
  const plan = planPublication({ row: row(), working, current: null, request: { kind: "release", fingerprint: check.fingerprint!, expectedVersion: 3, confirm: release.title }, others, self: release.id, now }, ctx);
  if (!plan.ok) throw new Error(`${release.id} wasn't planned: ${plan.reason}`);
  return plan.value;
}

const first = publish(THE_NEXT_CHAPTER, [], T1);
const second = publish(nextRelease(), [{ key: THE_NEXT_CHAPTER.id, status: "published", firstPr: 86, lastPr: 111 }], T2);
const summary: DiscoverSummary = readSummary({ source: "published", releases: [second.brief, first.brief].map((b) => ({ ...b, publishedAt: b.publishedAt })), retiredCampaigns: [] })!;

test("a second release is checked by the same rules once its facts are in the inventory, and refused before", () => {
  // Without #112 and #114's facts, the import names exactly what's missing.
  const refused = parseImport(nextRelease());
  assert.equal(refused.ok, false);
  if (!refused.ok) assert.ok(refused.issues.some((i) => /"ascend-goal-spaces" isn't in the inventory/.test(i.message)), JSON.stringify(refused.issues.slice(0, 3)));
  // With them it is a complete, valid draft.
  const imported = parseImport(nextRelease(), ctx);
  assert.ok(imported.ok, imported.ok ? "" : JSON.stringify(imported.issues.slice(0, 3)));
  // Its range can't take The Next Chapter's pull requests once that is published.
  const overlap = { ...nextRelease(), source: { ...nextRelease().source, firstPr: 111, includedPrs: [111, 112, 114] } };
  const { check } = checkRelease(normaliseWorking(overlap, { currentRevision: null, announceRevision: null }), { others: [{ key: THE_NEXT_CHAPTER.id, status: "published", firstPr: 86, lastPr: 111 }], self: overlap.id }, ctx);
  assert.ok(check.issues.some((i) => /overlap "the-next-chapter"/.test(i.message)));
});

test("no improvement is told twice: a chapter of The Next Chapter's features can't join the second release", () => {
  const retold = nextRelease();
  retold.chapters.push({ ...structuredClone(THE_NEXT_CHAPTER.chapters[0]), id: "told-again", eyebrow: "Chapter 04" });
  const { check } = checkRelease(normaliseWorking(retold, { currentRevision: null, announceRevision: null }), { others: [], self: retold.id }, ctx);
  const outside = check.issues.filter((i) => /comes from pull requests outside this release/.test(i.message));
  assert.ok(outside.length >= THE_NEXT_CHAPTER.chapters[0].features.length, JSON.stringify(check.issues.slice(0, 2)));
  // And The Next Chapter can't take a later pull request's improvement either.
  const later = structuredClone(THE_NEXT_CHAPTER);
  later.chapters[0].features.push({ feature: "ascend-goal-spaces", role: "supporting" });
  assert.ok(checkRelease(later, { others: [] }, ctx).check.issues.some((i) => /"ascend-goal-spaces" comes from pull requests outside/.test(i.message)));
});

test("stable identities and publications that don't touch each other", () => {
  assert.notEqual(first.snapshot.release.id, second.snapshot.release.id);
  assert.notEqual(first.fingerprint, second.fingerprint);
  // Publishing the second changed nothing of the first: same content, same fingerprint.
  assert.equal(contentFingerprint(first.snapshot), first.fingerprint);
  assert.equal(second.snapshot.release.previousReleaseId, THE_NEXT_CHAPTER.id);
  assert.equal(second.revision, 1);
  assert.equal(second.brief.kind, "minor");
  assert.deepEqual(second.brief.chapterIds, ["your-rhythm", "one-goal-at-a-time", "settings-on-phones"]);
  // A minor release is told quietly: no announcement of its own.
  assert.equal(second.manifest.announcement.enabled, false);
});

test("the same presentation presets, in a different arrangement, with no new code", () => {
  const presets = new Set(second.manifest.chapters.map((c) => `${c.presentation.layout}/${c.presentation.art}/${c.presentation.motion}`));
  for (const c of second.manifest.chapters) {
    assert.ok(CHAPTER_LAYOUTS.includes(c.presentation.layout) && CHAPTER_ARTS.includes(c.presentation.art) && MOTION_PROFILES.includes(c.presentation.motion), c.id);
  }
  assert.equal(presets.size, 3, "each chapter its own preset");
  assert.notDeepEqual(second.manifest.chapters.map((c) => c.presentation.layout), THE_NEXT_CHAPTER.chapters.slice(0, 3).map((c) => c.presentation.layout));
});

test("progress is kept apart per release, and history lists both, newest first", () => {
  let records: DiscoverRecords = {};
  for (const c of first.brief.chapterIds) records = { ...records, [THE_NEXT_CHAPTER.id]: nextDiscoverRecord(records[THE_NEXT_CHAPTER.id], { type: "chapter-done", chapter: c }, briefShape(first.brief), T1)! };
  assert.equal(discoverStatus(records[THE_NEXT_CHAPTER.id], briefShape(first.brief)), "completed");
  assert.equal(discoverStatus(records["a-steadier-rhythm"], briefShape(second.brief)), "new", "finishing the first starts nothing of the second");
  records = { ...records, "a-steadier-rhythm": nextDiscoverRecord(undefined, { type: "chapter-done", chapter: "your-rhythm" }, briefShape(second.brief), T2)! };
  assert.equal(discoverStatus(records["a-steadier-rhythm"], briefShape(second.brief)), "started");
  assert.equal(discoverStatus(records[THE_NEXT_CHAPTER.id], briefShape(first.brief)), "completed", "the first stays explored");
  // A chapter id of one release means nothing in the other.
  assert.equal(nextDiscoverRecord(records["a-steadier-rhythm"], { type: "chapter-done", chapter: "intelligent-preparation" }, briefShape(second.brief), T2), records["a-steadier-rhythm"]);

  const history = historyFromBriefs(summary.releases);
  assert.deepEqual(history.releases.map((r) => r.id), ["a-steadier-rhythm", "the-next-chapter"]);
  const fromSnapshots = discoverView({ kind: "history" }, { releases: [first.snapshot, second.snapshot] });
  assert.ok(fromSnapshots?.kind === "history" && fromSnapshots.releases.length === 2);
  // Each keeps its own pages and addresses.
  const older = discoverView({ kind: "release", release: THE_NEXT_CHAPTER.id }, { releases: [first.snapshot, second.snapshot], inventory: runningInventory() });
  assert.equal(older?.kind === "overview" && older.release.id, THE_NEXT_CHAPTER.id);
  const chapter = discoverView({ kind: "chapter", release: "a-steadier-rhythm", chapter: "your-rhythm" }, { releases: [first.snapshot, second.snapshot], inventory: runningInventory() });
  assert.equal(chapter?.kind === "chapter" && chapter.chapter.id, "your-rhythm");
});

test("entry points follow the newest release, keep the older one in Settings, and announce only the latest", () => {
  assert.equal(latestFor(summary, "student")?.id, "a-steadier-rhythm");
  assert.deepEqual(releasesFor(summary, "student").map((b) => b.id), ["a-steadier-rhythm", "the-next-chapter"]);
  // The Next Chapter's campaign, if still published, is no longer shown: only the latest release is announced.
  const withCampaign = { ...summary, releases: summary.releases.map((b) => (b.id === THE_NEXT_CHAPTER.id ? { ...b, popupCampaignId: "7d000000-0000-4000-8000-0000000000aa" } : b)) };
  assert.equal(campaignDecision("7d000000-0000-4000-8000-0000000000aa", withCampaign, { records: {}, onboardedAt: "2026-11-01" }), "skip");
});

test("each feature is offered as the running version has it: present once its facts ship, retired if they're taken out", () => {
  // The version that ships the second release carries its facts.
  const shipping = new Map(ctx.inventory.map((f) => [f.id, f]));
  for (const f of NEXT_FEATURES) assert.deepEqual(currentRequirement(f.id, f.availability, shipping), f.availability, f.id);
  // A version without them (this one, today) shows them as retired, never as something to open.
  const today = runningInventory();
  for (const f of NEXT_FEATURES) assert.equal(currentRequirement(f.id, f.availability, today).kind, "archived", f.id);
  // The Next Chapter's features are unaffected by the second release.
  for (const c of THE_NEXT_CHAPTER.chapters) for (const ref of c.features) assert.notEqual(currentRequirement(ref.feature, { kind: "background" }, shipping).kind, "archived", ref.feature);
});
