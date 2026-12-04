import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { DRAFT_TTL_MS, draftDates, eraseDrafts, pruneDrafts, readDraft, writeDraft } from "@/components/capture/draft-store";
import { draftFromEntry } from "@/lib/life-entry";
import { emptyEntry } from "@/lib/journal-draft";
import { MemoryStorage } from "./memory-storage";

const day = "2026-12-04";
const storage = new MemoryStorage();
const key = (account: string) => `upsc-capture-draft:${account}:${day}`;
const g = globalThis as unknown as Record<string, unknown>;
beforeEach(() => {
  storage.clear();
  g.window = { sessionStorage: storage };
});
after(() => delete g.window);

test("drafts survive same-tab account changes and are only restored by their owner", () => {
  const life = { ...draftFromEntry(day), note: "A private note" };
  assert.equal(writeDraft("alice", day, { life }), true);
  assert.deepEqual(draftDates("alice"), [day]);
  assert.deepEqual(draftDates("bob"), []);
  assert.equal(readDraft("bob", day), null);

  storage.setItem(key("bob"), storage.getItem(key("alice"))!);
  assert.equal(readDraft("bob", day), null, "the envelope's owner must match the lookup");
  assert.equal(readDraft("alice", day)?.life?.note, life.note);
  eraseDrafts("bob");
  assert.equal(readDraft("alice", day)?.life?.note, life.note);
});

test("malformed, wrong-day and expired drafts are purged, including inactive accounts", () => {
  const at = new Date().toISOString();
  const draft = { v: 1, at, life: draftFromEntry(day) };
  const invalid = [
    "{", JSON.stringify({ ...draft, life: { ...draft.life, numbers: [] } }),
    JSON.stringify({ ...draft, life: draftFromEntry("2026-12-03") }),
    JSON.stringify({ ...draft, questions: [{ date: day, options: null }] }),
    JSON.stringify({ ...draft, at: new Date(Date.now() - DRAFT_TTL_MS).toISOString() }),
    '{"v":1,"at":"' + at + '","habits":{"__proto__":true}}',
  ];
  for (const raw of invalid) {
    storage.setItem(key("other"), raw);
    pruneDrafts();
    assert.equal(storage.getItem(key("other")), null);
    assert.deepEqual(draftDates("other"), []);
  }
});

test("legacy recovery keeps edits and sheds embedded photo data and foreign file references", () => {
  const draft = emptyEntry(day);
  draft.reflection = "Keep these words";
  draft.attachments = [{ id: "old", kind: "image", name: "old.png", dataUrl: "data:image/png;base64," + "a".repeat(1_100_000) }];
  const snapshot = { draft, sessionFiles: [], replaced: {}, goalIds: [], scheduleRevision: true };
  storage.setItem(key("alice"), JSON.stringify({ v: 1, at: new Date().toISOString(), journal: snapshot }));
  assert.equal(readDraft("alice", day)?.journal?.draft.reflection, draft.reflection);
  assert.doesNotMatch(storage.getItem(key("alice"))!, /data:image|attachments/);

  const hash = "a".repeat(64);
  const record = { id: "file", sha256: hash, path: `bob/${hash}`, name: "file", type: "text/plain", size: 5, addedAt: new Date().toISOString() };
  assert.equal(writeDraft("alice", day, { journal: { ...snapshot, sessionFiles: [{ record, created: true }] } }), false);
  record.path = `alice/${hash}`;
  assert.equal(writeDraft("alice", day, { journal: { ...snapshot, sessionFiles: [{ record, created: true }] } }), true);
  assert.equal(readDraft("alice", day)?.journal?.sessionFiles[0].record.path, record.path);
});

test("a readable legacy draft is recovered even when storage refuses to rewrite it", () => {
  const readOnly = new MemoryStorage();
  const entry = JSON.stringify({ v: 1, at: new Date().toISOString(), life: { ...draftFromEntry(day), note: "keep me" } });
  readOnly.setItem(key("alice"), entry);
  readOnly.setItem = () => { throw new Error("Storage is read-only"); };
  g.window = { sessionStorage: readOnly };
  assert.equal(readDraft("alice", day)?.life?.note, "keep me");
  assert.equal(readOnly.getItem(key("alice")), entry);
});
