import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createProgressStore,
  discoverStatus,
  mergeDiscoverRecords,
  nextDiscoverRecord,
  parseDiscoverRecords,
  parseRecord,
  resumeChapter,
  MAX_RELEASE_RECORDS,
  type DiscoverRecord,
  type DiscoverRecords,
  type ProgressPort,
  type ReleaseShape,
} from "@/lib/discover/progress";
import { THE_NEXT_CHAPTER } from "@/lib/discover/releases/the-next-chapter";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — discovery progress
   Small, per release, per account; resumable, replayable, dismissible;
   versioned by revision with chapters matched by stable id; strict
   about what it reads back; and never written for another account or
   from the demo.
   ════════════════════════════════════════════════════════════════ */

const AT = "2026-12-10T05:00:00.000Z";
const LATER = "2026-12-11T05:00:00.000Z";
const release: ReleaseShape = { id: THE_NEXT_CHAPTER.id, revision: 1, chapters: THE_NEXT_CHAPTER.chapters.map((c) => c.id), announceRevision: 1 };
const [c1, c2, c3] = release.chapters;

function finishAll(r: ReleaseShape, start?: DiscoverRecord): DiscoverRecord {
  let rec = start;
  for (const c of r.chapters) rec = nextDiscoverRecord(rec, { type: "chapter-done", chapter: c }, r, AT);
  return rec!;
}

test("persisted values are read strictly; anything malformed is dropped", () => {
  for (const raw of [null, undefined, "x", 42, [], [{ v: 1 }]]) assert.deepEqual(parseDiscoverRecords(raw), {});
  const parsed = parseDiscoverRecords({
    "the-next-chapter": { v: 1, status: "started", at: AT, chapters: [c1, c1, "Bad Id", 7, c2], resume: c3, seen: 1, extra: "dropped" },
    "../etc": { v: 1, status: "started", at: AT, chapters: [] },
    "bad-version": { v: 0, status: "started", at: AT, chapters: [] },
    "bad-status": { v: 1, status: "mastered", at: AT, chapters: [] },
    "bad-time": { v: 1, status: "started", at: "yesterday", chapters: [] },
    "bad-resume": { v: 1, status: "started", at: AT, chapters: [], resume: "<script>" },
    "future-release": { v: 3, status: "completed", at: AT, chapters: ["x"] },
  });
  assert.deepEqual(Object.keys(parsed).sort(), ["bad-resume", "future-release", "the-next-chapter"], "unknown future releases are kept for newer devices");
  assert.deepEqual(parsed["the-next-chapter"], { v: 1, status: "started", at: AT, chapters: [c1, c2], resume: c3, seen: 1 });
  assert.deepEqual(parsed["bad-resume"], { v: 1, status: "started", at: AT, chapters: [] });
  assert.equal(parseRecord({ v: 1.5, status: "started", at: AT, chapters: [] }), null);
});

test("at most 24 releases are kept, the most recently changed", () => {
  const many: Record<string, unknown> = {};
  for (let i = 0; i < 30; i++) many[`release-${i}`] = { v: 1, status: "started", at: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(), chapters: [] };
  const kept = parseDiscoverRecords(many);
  assert.equal(Object.keys(kept).length, MAX_RELEASE_RECORDS);
  assert.ok(kept["release-29"] && !kept["release-0"]);
});

test("progress is per release: one release's events never touch another's", () => {
  const other: ReleaseShape = { id: "spring-update", revision: 1, chapters: ["one", "two"], announceRevision: 1 };
  const store = createProgressStore({ mode: "demo", accountId: "demo", activeAccount: () => "demo" });
  store.apply(release, { type: "chapter-done", chapter: c1 }, AT);
  store.apply(other, { type: "open" }, AT);
  assert.deepEqual(store.get(release.id)!.chapters, [c1]);
  assert.deepEqual(store.get(other.id)!.chapters, []);
});

test("resume: where the student left off, then the first chapter not finished", () => {
  assert.equal(resumeChapter(undefined, release), c1);
  let r = nextDiscoverRecord(undefined, { type: "open", chapter: c3 }, release, AT)!;
  assert.equal(r.status, "started");
  assert.equal(resumeChapter(r, release), c3);
  r = nextDiscoverRecord(r, { type: "chapter-done", chapter: c1 }, release, AT)!;
  assert.equal(r.resume, c2, "finishing a chapter moves on to the next unfinished one");
  r = nextDiscoverRecord(r, { type: "chapter-done", chapter: c2 }, release, AT)!;
  assert.equal(resumeChapter(r, release), c3);
  assert.equal(nextDiscoverRecord(r, { type: "open", chapter: "no-such-chapter" }, release, AT), r, "an unknown chapter changes nothing");
});

test("opening a chapter isn't finishing it; finishing every chapter, or Finish, completes", () => {
  let r = nextDiscoverRecord(undefined, { type: "open" }, release, AT)!;
  for (const c of release.chapters) r = nextDiscoverRecord(r, { type: "open", chapter: c }, release, AT)!;
  assert.equal(r.status, "started");
  assert.deepEqual(r.chapters, []);
  const all = finishAll(release);
  assert.equal(all.status, "completed");
  assert.equal(all.seen, 1, "finishing also counts as having seen the announcement");
  const explicit = nextDiscoverRecord(nextDiscoverRecord(undefined, { type: "open" }, release, AT), { type: "complete" }, release, AT)!;
  assert.equal(explicit.status, "completed");
  assert.equal(discoverStatus(explicit, release), "completed");
});

test("dismissing the announcement remembers its revision, once", () => {
  const r = nextDiscoverRecord(undefined, { type: "dismiss-announcement" }, release, AT)!;
  assert.equal(r.seen, 1);
  assert.equal(r.status, "started");
  assert.equal(nextDiscoverRecord(r, { type: "dismiss-announcement" }, release, LATER), r, "a second dismissal writes nothing");
  const reannounced = { ...release, revision: 2, announceRevision: 2 };
  assert.equal(nextDiscoverRecord(r, { type: "dismiss-announcement" }, reannounced, LATER)!.seen, 2);
});

test("replaying never undoes what was finished", () => {
  const done = finishAll(release);
  const chapter = nextDiscoverRecord(done, { type: "replay-chapter", chapter: c2 }, release, LATER)!;
  assert.equal(chapter.status, "completed");
  assert.deepEqual(chapter.chapters, done.chapters);
  assert.equal(chapter.resume, c2);
  const whole = nextDiscoverRecord(done, { type: "replay-release" }, release, LATER)!;
  assert.equal(whole.status, "completed");
  assert.equal(whole.resume, c1);
  assert.equal(resumeChapter(whole, release), c1);
});

test("a new revision keeps chapters by id: added chapters make a finished release 'updated'", () => {
  const done = finishAll(release);
  const rev2: ReleaseShape = { ...release, revision: 2, chapters: [...release.chapters.filter((c) => c !== c3), "a-new-chapter"] };
  assert.equal(discoverStatus(done, rev2), "updated");
  assert.equal(resumeChapter(done, rev2), "a-new-chapter");
  const after = nextDiscoverRecord(done, { type: "chapter-done", chapter: "a-new-chapter" }, rev2, LATER)!;
  assert.equal(after.v, 2);
  assert.ok(!after.chapters.includes(c3), "a removed chapter is forgotten");
  assert.equal(discoverStatus(after, rev2), "completed");
  // A typo fix (same chapters) leaves a finished student finished.
  assert.equal(discoverStatus(done, { ...release, revision: 2 }), "completed");
});

test("nothing changes, nothing is written", () => {
  const r = nextDiscoverRecord(undefined, { type: "chapter-done", chapter: c1 }, release, AT)!;
  assert.equal(nextDiscoverRecord(r, { type: "chapter-done", chapter: c1 }, release, LATER), r);
  const done = finishAll(release);
  assert.equal(nextDiscoverRecord(done, { type: "complete" }, release, LATER), done);
});

test("two devices: chapters from both, the newer revision, completion and the higher announcement kept", () => {
  const a: DiscoverRecord = { v: 1, status: "started", at: AT, chapters: [c1], resume: c2 };
  const b: DiscoverRecord = { v: 1, status: "completed", at: LATER, chapters: [c2, c3], seen: 1 };
  assert.deepEqual(mergeDiscoverRecords(a, b), { v: 1, status: "completed", at: LATER, chapters: [c1, c2, c3].sort(), seen: 1 });
  const newer: DiscoverRecord = { v: 2, status: "started", at: AT, chapters: [] };
  assert.equal(mergeDiscoverRecords(b, newer).status, "started", "completion of an older revision doesn't complete a newer one");
  assert.equal(mergeDiscoverRecords(b, newer).v, 2);
  assert.deepEqual(mergeDiscoverRecords(a, b), mergeDiscoverRecords(b, a), "the merge doesn't depend on order");
});

function port(): ProgressPort & { saved: DiscoverRecords | null; writes: number } {
  const p = {
    saved: null as DiscoverRecords | null,
    writes: 0,
    read: () => p.saved,
    write(records: DiscoverRecords) {
      p.saved = records;
      p.writes++;
    },
  };
  return p;
}

test("each account writes only its own records, and never during a switch", () => {
  const alicePort = port();
  const bobPort = port();
  let active = "alice";
  const alice = createProgressStore({ mode: "cloud", accountId: "alice", port: alicePort, activeAccount: () => active });
  const bob = createProgressStore({ mode: "cloud", accountId: "bob", port: bobPort, activeAccount: () => active });
  alice.apply(release, { type: "chapter-done", chapter: c1 }, AT);
  assert.equal(alicePort.writes, 1);
  assert.equal(bobPort.writes, 0);
  assert.equal(bob.get(release.id), undefined, "bob doesn't see alice's progress");
  active = "bob"; // the switch is under way: alice's store must not write any more
  alice.apply(release, { type: "chapter-done", chapter: c2 }, AT);
  assert.equal(alicePort.writes, 1);
  assert.deepEqual(alicePort.saved![release.id].chapters, [c1]);
  bob.apply(release, { type: "open" }, AT);
  assert.equal(bobPort.writes, 1);
  assert.equal(alicePort.saved![release.id].chapters.length, 1);
});

test("the demo and pages without an account keep progress in memory only", () => {
  const p = port();
  const demo = createProgressStore({ mode: "demo", accountId: "demo", port: p, activeAccount: () => "demo" });
  assert.equal(demo.persistent, false);
  demo.apply(release, { type: "complete" }, AT);
  assert.equal(demo.get(release.id)!.status, "completed");
  assert.equal(p.writes, 0, "demo progress never reaches an account");
  const visitor = createProgressStore({ mode: null, accountId: null, port: p, activeAccount: () => null });
  visitor.apply(release, { type: "open" }, AT);
  assert.equal(p.writes, 0);
  const local = createProgressStore({ mode: "local", accountId: "local", port: p, activeAccount: () => "local" });
  assert.equal(local.persistent, true, "a local-only account keeps it with its own records");
});

test("a record holds only what it must: no words, no timings, no counts", () => {
  const r = finishAll(release, nextDiscoverRecord(undefined, { type: "dismiss-announcement" }, release, AT));
  for (const key of Object.keys(r)) assert.ok(["v", "status", "at", "chapters", "resume", "seen"].includes(key), key);
  assert.ok(Buffer.byteLength(JSON.stringify({ [release.id]: r })) < 400, "a few hundred bytes per release");
});
