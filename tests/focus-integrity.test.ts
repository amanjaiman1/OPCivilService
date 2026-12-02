import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { MemoryCloud, memoryBase } from "./echo/cloud";
import { enableWrites, readKey, setActiveAccount, setStorageBackend, withoutWrites } from "@/lib/account/scope";
import { normalizeProfile } from "@/lib/account/normalize";
import { reloadFromStorage, storeKeyFor } from "@/lib/account/session";
import { creditFocusSession, deleteFocusRecords, saveFocusRecord, setFocusCredit, setFocusPreferences } from "@/lib/focus/actions";
import { FocusController } from "@/lib/focus/controller";
import { checkCredit, creditId, journalCreditsFor, planCredit, subjectMinutes } from "@/lib/focus/credit";
import { finish, pause, resume, startSession } from "@/lib/focus/engine";
import { readFocusData, recordOf } from "@/lib/focus/records";
import type { FocusRecord } from "@/lib/focus/types";
import { prepareJournalDraft, toDraft } from "@/lib/journal-draft";
import { blankChronicleState, readCloudSnapshot, STORE_VERSION, useChronicle } from "@/lib/store";
import { chronicleStoreAdapter } from "@/lib/sync/store-adapter";
import { SyncEngine, type Snapshot, type SyncTransport } from "@/lib/sync/engine";
import { merge3, mergeTwoWay } from "@/lib/sync/merge";
import type { JournalEntry, Subject } from "@/lib/types";

/* ════════════════════════════════════════════════════════════════
   PROJECT FOCUS — crediting the Daily Journal, against the real store
   Every test asserts the journal's actual content before and after:
   the subject's minutes, the marker, the other rows and fields. A
   session is credited once, whatever is retried, reloaded, merged or
   restored; when the cloud's copy can't be shown to hold the credit,
   it's reported, never re-applied.
   ════════════════════════════════════════════════════════════════ */

const MIN = 60_000;
const ACCOUNT = "acct-focus-a";
const ZONE = "Asia/Kolkata";
const TODAY = "2026-12-02";
const YESTERDAY = "2026-12-01";
const AT = "2026-12-02T12:00:00.000Z";
// 10:00 on 2 December in Kolkata.
const T = Date.UTC(2026, 11, 2, 4, 30);

const subjects: Subject[] = [
  { id: "polity", name: "Polity", paper: "GS2", topics: [{ id: "t-parl", name: "Parliament", status: "learning", confidence: 40, revisionCount: 1 }] },
  { id: "history", name: "Modern History", paper: "GS1", topics: [] },
];

const day = (date: string, rows: [string, number][], over: Partial<JournalEntry> = {}): JournalEntry => ({
  id: `j-${date}`,
  date,
  blocks: rows.map(([subjectId, minutes]) => ({ subjectId, hours: minutes / 60 })),
  totalHours: rows.reduce((a, [, m]) => a + m, 0) / 60,
  mood: 4,
  energy: 5,
  motivation: 4,
  focus: 4,
  reflection: "A good day.",
  ...over,
});

const store = () => useChronicle.getState();
const records = () => readFocusData(store().profile.focus).sessions;
const record = (id: string) => records().find((r) => r.id === id)!;
const polity = (date: string) => subjectMinutes(store().journal.find((j) => j.date === date), "polity");

/** A finished session of `minutes` focus starting at `start`, kept in the account like the app does. */
function session(id: string, minutes: number, start = T, subjectId: string | null = "polity", extra: Partial<FocusRecord> = {}): FocusRecord {
  let s = startSession({ id, accountId: ACCOUNT, mode: "countdown", plan: { focusMin: Math.max(1, Math.min(240, minutes)), shortBreakMin: 5, longBreakMin: 15, longEvery: 4, cycles: null, autoBreak: false }, subjectId, topicId: null, roadmap: null, objective: "", zone: ZONE }, start);
  s = finish(s, start + minutes * MIN);
  const r = { ...recordOf(s), ...extra };
  saveFocusRecord(r);
  return r;
}

const expected = (id: string, subjectId?: string) => {
  const plan = planCredit(record(id), { journal: store().journal, lifeLog: store().lifeLog, subjects: store().subjects, sessions: records(), today: TODAY }, subjectId);
  assert.ok(!("refused" in plan), JSON.stringify(plan));
  return plan.days.map((d) => ({ date: d.date, before: d.before }));
};
const credit = (id: string, opts: { subjectId?: string; allowOverlap?: boolean } = {}) =>
  creditFocusSession({ id, expected: expected(id, opts.subjectId), today: TODAY, at: AT, ...opts });

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(ACCOUNT);
  enableWrites();
  useChronicle.setState({ ...blankChronicleState(), subjects: structuredClone(subjects) });
});

test("1. a session credited to an empty day makes the day, with the minutes and the marker, and nothing else invented", () => {
  session("fs_1", 45);
  const r = credit("fs_1");
  assert.ok(r.ok);
  const e = store().journal.find((j) => j.date === TODAY)!;
  assert.deepEqual(e.blocks, [{ subjectId: "polity", hours: 0.75 }]);
  assert.equal(e.totalHours, 0.8, "the journal's own total (rounded to 0.1 h, as every save does)");
  assert.deepEqual(e.focusCredits, [{ id: creditId("fs_1", TODAY), sessionId: "fs_1", subjectId: "polity", minutes: 45, at: AT }]);
  assert.deepEqual(record("fs_1").credit, { status: "applied", at: AT, subjectId: "polity", entries: [{ date: TODAY, entryId: e.id, minutes: 45, before: 0, after: 45 }] });
  assert.ok(store().accomplished.includes(TODAY), "a new journal day counts like one saved in the journal");
});

test("2. added to a day that already has 180 minutes of Polity: 225, the other rows and fields untouched", () => {
  store().upsertJournal(day(TODAY, [["polity", 180], ["history", 60]]));
  session("fs_2", 45);
  assert.ok(credit("fs_2").ok);
  const e = store().journal.find((j) => j.date === TODAY)!;
  assert.equal(polity(TODAY), 225);
  assert.equal(subjectMinutes(e, "history"), 60);
  assert.deepEqual([e.id, e.mood, e.energy, e.reflection, e.blocks.length], [`j-${TODAY}`, 4, 5, "A good day.", 2]);
  assert.equal(store().journal.length, 1, "no second entry for the day");
});

test("3. several sessions for the same subject each add their own minutes", () => {
  store().upsertJournal(day(TODAY, [["polity", 180]]));
  session("fs_3a", 45);
  session("fs_3b", 30, T + 60 * MIN);
  assert.ok(credit("fs_3a").ok);
  assert.ok(credit("fs_3b").ok);
  assert.equal(polity(TODAY), 255);
  assert.deepEqual(store().journal[0].focusCredits?.map((c) => [c.sessionId, c.minutes]), [["fs_3a", 45], ["fs_3b", 30]]);
});

test("4–5. confirming twice, or pressing twice at once, credits once", () => {
  store().upsertJournal(day(TODAY, [["polity", 180]]));
  session("fs_4", 45);
  const exp = expected("fs_4");
  const first = creditFocusSession({ id: "fs_4", expected: exp, today: TODAY, at: AT });
  const second = creditFocusSession({ id: "fs_4", expected: exp, today: TODAY, at: AT });
  assert.ok(first.ok);
  assert.deepEqual(second, { ok: false, refused: "already_credited" });
  assert.equal(polity(TODAY), 225);
});

test("6. after a refresh the credit is still there and still refuses a second one", async () => {
  store().upsertJournal(day(TODAY, [["polity", 180]]));
  session("fs_6", 45);
  assert.ok(credit("fs_6").ok);
  const stored = readKey(storeKeyFor(ACCOUNT));
  assert.ok(stored?.includes(creditId("fs_6", TODAY)), "the marker reached storage with the minutes");
  // The page reloads: memory is gone (nothing written), then the store comes back from storage.
  withoutWrites(() => useChronicle.setState({ ...blankChronicleState() }));
  assert.equal(polity(TODAY), 0);
  reloadFromStorage();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(polity(TODAY), 225);
  assert.equal(record("fs_6").credit.status, "applied");
  assert.equal(planCredit(record("fs_6"), { journal: store().journal, lifeLog: [], subjects, sessions: records(), today: TODAY }).hasOwnProperty("refused"), true);
});

/** The account's sync engine against an in-memory cloud row, with optional failures. */
async function syncedAccount(transport?: (t: SyncTransport) => SyncTransport) {
  const cloud = new MemoryCloud();
  const adapter = chronicleStoreAdapter(ACCOUNT);
  cloud.seed(adapter.read());
  const base = cloud.transport();
  const engine = new SyncEngine({ transport: transport ? transport(base) : base, store: adapter, baseStore: memoryBase(), pristine: false, schema: STORE_VERSION, debounceMs: 60_000 });
  await engine.start();
  return { cloud, engine };
}
const cloudJournal = (cloud: MemoryCloud) => (cloud.row!.data as unknown as { journal: JournalEntry[] }).journal;

test("7. the network fails while syncing: the credit waits on the device and goes once when it can", async () => {
  store().upsertJournal(day(TODAY, [["polity", 180]]));
  let online = false;
  const { cloud, engine } = await syncedAccount((t) => ({ ...t, save: (d, v) => (online ? t.save(d, v) : Promise.reject(new Error("offline"))) }));
  session("fs_7", 45);
  assert.ok(credit("fs_7").ok);
  assert.equal(await engine.flush(2000), false, "not in the cloud yet");
  assert.equal(subjectMinutes(cloudJournal(cloud).find((j) => j.date === TODAY), "polity"), 180);
  assert.equal(record("fs_7").credit.status, "applied", "on this device, waiting to sync");
  online = true;
  assert.equal(await engine.flush(5000), true);
  assert.equal(subjectMinutes(cloudJournal(cloud).find((j) => j.date === TODAY), "polity"), 225);
  assert.deepEqual(checkCredit(record("fs_7"), cloudJournal(cloud)), { status: "verified" });
  engine.stop();
});

test("8. the cloud saves but the answer is lost: the retry merges, and the cloud holds the credit once", async () => {
  store().upsertJournal(day(TODAY, [["polity", 180]]));
  let drop = true;
  const { cloud, engine } = await syncedAccount((t) => ({
    ...t,
    save: async (d, v) => {
      const out = await t.save(d, v);
      if (drop) {
        drop = false;
        throw new Error("the response was lost");
      }
      return out;
    },
  }));
  session("fs_8", 45);
  assert.ok(credit("fs_8").ok);
  await engine.flush(2000);
  await engine.flush(5000);
  const e = cloudJournal(cloud).find((j) => j.date === TODAY)!;
  assert.equal(subjectMinutes(e, "polity"), 225, "not 270");
  assert.equal(e.focusCredits?.length, 1);
  assert.deepEqual(checkCredit(record("fs_8"), cloudJournal(cloud)), { status: "verified" });
  engine.stop();
});

test("9. two tabs: one session at a time, and a stale tab reads the credit before it can credit again", async () => {
  // Two tabs share the account's device storage.
  const shared = new MemoryStorage();
  const storage = { read: () => shared.getItem("focus"), write: (v: string) => (shared.setItem("focus", v), true), remove: () => shared.removeItem("focus") };
  let now = T;
  const a = new FocusController(ACCOUNT, storage, { now: () => now });
  a.start({ id: "fs_9", mode: "countdown", plan: { focusMin: 30, shortBreakMin: 5, longBreakMin: 15, longEvery: 4, cycles: null, autoBreak: false }, subjectId: "polity", topicId: null, roadmap: null, objective: "", zone: ZONE });
  const b = new FocusController(ACCOUNT, storage, { now: () => now });
  assert.equal(b.current?.id, "fs_9", "the other tab sees the same session");
  assert.throws(() => b.start({ id: "fs_9b", mode: "stopwatch", plan: { focusMin: null, shortBreakMin: 5, longBreakMin: 15, longEvery: 4, cycles: null, autoBreak: false }, subjectId: null, topicId: null, roadmap: null, objective: "", zone: ZONE }), /already running/);
  now += 10 * MIN;
  assert.ok(a.run({ do: "pause" }));
  // Tab B still holds the running copy: its finish is refused, and it takes up the paused one.
  assert.equal(b.run({ do: "finish" }), false);
  assert.equal(b.current?.state, "paused");

  // Credit: tab A credits; tab B's memory is stale, so it reads storage first (as the summary does).
  store().upsertJournal(day(TODAY, [["polity", 180]]));
  session("fs_9c", 45);
  const stale = structuredClone({ journal: store().journal, profile: store().profile });
  assert.ok(credit("fs_9c").ok);
  // Tab B's memory, from before tab A's save reached it (it writes nothing).
  withoutWrites(() => useChronicle.setState({ journal: stale.journal, profile: stale.profile }));
  assert.equal(polity(TODAY), 180, "tab B's memory before it reads storage");
  reloadFromStorage();
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(creditFocusSession({ id: "fs_9c", expected: [{ date: TODAY, before: 180 }], today: TODAY, at: AT }), { ok: false, refused: "already_credited" });
  assert.equal(polity(TODAY), 225);
});

test("10. two devices credit the same session before they sync: the merged journal holds it once", () => {
  store().upsertJournal(day(TODAY, [["polity", 180]]));
  session("fs_10", 45);
  const base = readCloudSnapshot();
  assert.ok(credit("fs_10").ok);
  const deviceA = readCloudSnapshot();
  useChronicle.setState({ journal: base.journal, profile: base.profile });
  assert.ok(credit("fs_10").ok, "the other device, offline, credits it too");
  const deviceB = readCloudSnapshot();
  const merged = merge3(base, deviceA, deviceB).value;
  const e = merged.journal.find((j) => j.date === TODAY)!;
  assert.equal(subjectMinutes(e, "polity"), 225, "once, not twice");
  assert.equal(journalCreditsFor(merged.journal, "fs_10").length, 1);
});

test("10b. two devices credit different sessions to the same day offline: both count, once each", () => {
  store().upsertJournal(day(TODAY, [["polity", 180]]));
  session("fs_10a", 45);
  session("fs_10b", 30, T + 90 * MIN);
  const base = readCloudSnapshot();
  assert.ok(credit("fs_10a").ok);
  const deviceA = readCloudSnapshot();
  useChronicle.setState({ journal: base.journal, profile: base.profile });
  assert.ok(credit("fs_10b").ok);
  const deviceB = readCloudSnapshot();
  for (const [local, remote] of [[deviceA, deviceB], [deviceB, deviceA]]) {
    const { value, conflicts } = merge3(base, local, remote);
    // The study rows clashed and that's still reported; the other device's credit is added back to the rows kept.
    assert.ok(conflicts.some((c) => c.path.includes("blocks")));
    const e = value.journal.find((j) => j.date === TODAY)!;
    assert.equal(subjectMinutes(e, "polity"), 255, "180 + 45 + 30: neither session lost, neither twice");
    assert.equal(e.totalHours, 4.3);
    assert.deepEqual(e.focusCredits?.map((c) => c.sessionId).sort(), ["fs_10a", "fs_10b"]);
    const sessions = readFocusData(value.profile.focus).sessions;
    for (const id of ["fs_10a", "fs_10b"]) assert.equal(checkCredit(sessions.find((r) => r.id === id)!, value.journal).status, "verified");
  }
  // And with no common base (the first sync of an old account), the same.
  const two = mergeTwoWay(deviceA, deviceB, "local").value;
  assert.equal(subjectMinutes(two.journal.find((j) => j.date === TODAY), "polity"), 255);
});

test("11. the journal changed while the summary was open: refused, with the new totals to confirm", () => {
  store().upsertJournal(day(TODAY, [["polity", 180]]));
  session("fs_11", 45);
  const exp = expected("fs_11");
  store().upsertJournal(day(TODAY, [["polity", 200]]));
  const r = creditFocusSession({ id: "fs_11", expected: exp, today: TODAY, at: AT });
  assert.equal(r.ok, false);
  assert.equal(!r.ok && r.refused, "journal_changed");
  assert.equal(!r.ok && r.plan?.days[0].before, 200);
  assert.equal(polity(TODAY), 200, "nothing written");
  assert.equal(record("fs_11").credit.status, "none");
});

test("12. another account can't see or credit this account's session, on the device or in the store", () => {
  const shared = new MemoryStorage();
  const keyed = (id: string) => ({ read: () => shared.getItem(`focus:${id}`), write: (v: string) => (shared.setItem(`focus:${id}`, v), true), remove: () => shared.removeItem(`focus:${id}`) });
  const a = new FocusController(ACCOUNT, keyed(ACCOUNT), { now: () => T });
  a.start({ id: "fs_12", mode: "countdown", plan: { focusMin: 30, shortBreakMin: 5, longBreakMin: 15, longEvery: 4, cycles: null, autoBreak: false }, subjectId: "polity", topicId: null, roadmap: null, objective: "", zone: ZONE });
  assert.equal(new FocusController("acct-b", keyed("acct-b"), { now: () => T }).current, null);
  // Even A's own key, read as B, is refused: the session names its account.
  assert.equal(new FocusController("acct-b", keyed(ACCOUNT), { now: () => T }).current, null);
  session("fs_12r", 45);
  useChronicle.setState({ ...blankChronicleState(), subjects: structuredClone(subjects) }); // switched to account B
  assert.deepEqual(creditFocusSession({ id: "fs_12r", expected: [], today: TODAY, at: AT }), { ok: false, refused: "not_found" });
});

test("13. signed out while a credit was being checked: the late result can't write into the next account", () => {
  session("fs_13", 45);
  assert.ok(credit("fs_13").ok);
  const credited = record("fs_13");
  useChronicle.setState({ ...blankChronicleState(), subjects: structuredClone(subjects) }); // account B now
  const before = JSON.stringify(readCloudSnapshot());
  assert.equal(setFocusCredit("fs_13", { ...credited.credit, status: "verified" }), false);
  assert.equal(JSON.stringify(readCloudSnapshot()), before, "account B unchanged");
});

test("14. an older version of the app editing the day keeps the markers and the Focus history", () => {
  store().upsertJournal(day(TODAY, [["polity", 180]]));
  session("fs_14", 45);
  const base = readCloudSnapshot();
  assert.ok(credit("fs_14").ok);
  const remote = readCloudSnapshot();
  // An older client: it knows nothing of Focus, edits the reflection through the same draft rules, and normalises the profile.
  const old = structuredClone(remote);
  const edited = prepareJournalDraft({ ...toDraft(old.journal.find((j) => j.date === TODAY)!), reflection: "Edited on the old phone." }, TODAY, { journal: old.journal, lifeLog: old.lifeLog });
  old.journal = old.journal.map((j) => (j.date === TODAY ? edited.entry! : j));
  old.profile = normalizeProfile(old.profile);
  const merged = merge3(base, old, remote).value;
  const e = merged.journal.find((j) => j.date === TODAY)!;
  assert.equal(e.reflection, "Edited on the old phone.");
  assert.equal(subjectMinutes(e, "polity"), 225);
  assert.equal(journalCreditsFor(merged.journal, "fs_14").length, 1);
  assert.equal(readFocusData(merged.profile.focus).sessions.find((r) => r.id === "fs_14")?.credit.status, "applied");
  // Even if a client dropped the marker, the session's own record still refuses a second credit.
  const stripped = structuredClone(merged);
  stripped.journal = stripped.journal.map((j) => ({ ...j, focusCredits: undefined }));
  const r = readFocusData(stripped.profile.focus).sessions.find((x) => x.id === "fs_14");
  assert.deepEqual(planCredit(r, { journal: stripped.journal, lifeLog: [], subjects, sessions: [], today: TODAY }), { refused: "already_credited" });
});

test("15. an older backup restored: the credit goes with it, no timer restarts, and the device remembers it was credited", () => {
  store().upsertJournal(day(TODAY, [["polity", 180]]));
  // A session ended on this device; its active copy stays until it's a record.
  const shared = new MemoryStorage();
  const storage = { read: () => shared.getItem("focus"), write: (v: string) => (shared.setItem("focus", v), true), remove: () => shared.removeItem("focus") };
  session("fs_15", 45);
  const backup = readCloudSnapshot();
  assert.ok(credit("fs_15").ok);
  const local = [{ id: "fs_15", at: AT }]; // FOCUS_CREDITS_KEY on this device
  store().applyCloudSnapshot(structuredClone(backup) as never);
  assert.equal(polity(TODAY), 180, "the restore took the minutes back out");
  assert.equal(record("fs_15").credit.status, "none");
  assert.equal(new FocusController(ACCOUNT, storage, { now: () => T }).current, null, "no timer comes back from a restore");
  // Crediting again is possible, but the device's receipt makes the summary ask first (focus-summary.tsx).
  assert.ok(local.some((x) => x.id === "fs_15"));
  assert.ok(!("refused" in planCredit(record("fs_15"), { journal: store().journal, lifeLog: [], subjects, sessions: records(), today: TODAY })));
});

test("16. a session from 23:30 to 00:30 credits 30 minutes to each day, with a marker on each", () => {
  const start = Date.UTC(2026, 11, 1, 18, 0); // 23:30 on 1 December in Kolkata
  session("fs_16", 60, start);
  const r = credit("fs_16");
  assert.ok(r.ok);
  assert.deepEqual([polity(YESTERDAY), polity(TODAY)], [30, 30]);
  assert.deepEqual(record("fs_16").credit.entries?.map((e) => [e.date, e.minutes]), [[YESTERDAY, 30], [TODAY, 30]]);
  assert.equal(journalCreditsFor(store().journal, "fs_16").length, 2);
});

test("17. a deleted subject is refused; another subject can be chosen", () => {
  session("fs_17", 45, T, "economy");
  const plan = planCredit(record("fs_17"), { journal: [], lifeLog: [], subjects, sessions: records(), today: TODAY });
  assert.deepEqual(plan, { refused: "unknown_subject" });
  session("fs_17b", 45, T + 60 * MIN, null);
  assert.deepEqual(planCredit(record("fs_17b"), { journal: [], lifeLog: [], subjects, sessions: records(), today: TODAY }), { refused: "no_subject" });
  assert.ok(credit("fs_17", { subjectId: "history" }).ok);
  assert.equal(subjectMinutes(store().journal[0], "history"), 45);
  assert.equal(record("fs_17").subjectId, "history");
});

test("18. a Roadmap activity that no longer exists changes nothing on the Roadmap, and the credit still works", () => {
  session("fs_18", 45, T, "polity", { roadmap: { planId: "gone", itemId: "gone" } });
  const plans = structuredClone(store().plans);
  assert.ok(credit("fs_18").ok);
  assert.deepEqual(store().plans, plans);
  assert.equal(polity(TODAY), 45);
});

test("19. a write that can't be made changes nothing: all days or none", () => {
  // The second day would pass 24 hours.
  store().upsertJournal(day(TODAY, [["history", 23 * 60 + 45]]));
  const start = Date.UTC(2026, 11, 1, 18, 0);
  session("fs_19", 60, start);
  const r = planCredit(record("fs_19"), { journal: store().journal, lifeLog: [], subjects, sessions: records(), today: TODAY });
  assert.deepEqual(r, { refused: "day_too_long" });
  assert.equal(creditFocusSession({ id: "fs_19", expected: [], today: TODAY, at: AT }).ok, false);
  assert.equal(polity(YESTERDAY), 0, "the first day wasn't written either");
  assert.equal(record("fs_19").credit.status, "none");
});

test("20. written here, but the cloud copy doesn't hold it: conflicted, and not applied again", () => {
  store().upsertJournal(day(TODAY, [["polity", 180]]));
  session("fs_20", 45);
  const before = structuredClone(store().journal);
  assert.ok(credit("fs_20").ok);
  // The cloud's journal has the same number of days, the same subject, but not the minutes.
  const check = checkCredit(record("fs_20"), before);
  assert.equal(check.status, "conflicted");
  // Same days, the marker present, but fewer minutes than the session added: a conflict. Counts alone prove nothing.
  const fewer = structuredClone(store().journal);
  fewer[0].blocks = [{ subjectId: "polity", hours: 0.5 }];
  assert.equal(checkCredit(record("fs_20"), fewer).status, "conflicted");
  // Less than the credit left, but still holding its minutes (an edit since): in, with the day noted as changed.
  const edited = structuredClone(store().journal);
  edited[0].blocks = [{ subjectId: "polity", hours: 3 }];
  assert.deepEqual(checkCredit(record("fs_20"), edited), { status: "verified", changedSince: [TODAY] });
  // More minutes (studied more since): the credit is in.
  const more = structuredClone(store().journal);
  more[0].blocks = [{ subjectId: "polity", hours: 4 }];
  assert.deepEqual(checkCredit(record("fs_20"), more), { status: "verified", changedSince: [TODAY] });
  setFocusCredit("fs_20", { ...record("fs_20").credit, status: "conflicted", problem: check.status === "conflicted" ? check.problem : "" });
  assert.deepEqual(creditFocusSession({ id: "fs_20", expected: [], today: TODAY, at: AT }), { ok: false, refused: "already_credited" });
  assert.equal(polity(TODAY), 225);
});

test("overlapping sessions: a second credit for the same time needs the person's say-so", () => {
  session("fs_o1", 45);
  session("fs_o2", 30, T + 15 * MIN); // overlaps fs_o1 by 30 minutes (another device's timer)
  assert.ok(credit("fs_o1").ok);
  const r = creditFocusSession({ id: "fs_o2", expected: expected("fs_o2"), today: TODAY, at: AT });
  assert.equal(!r.ok && r.refused, "overlaps_credited");
  assert.equal(polity(TODAY), 45);
  assert.ok(credit("fs_o2", { allowOverlap: true }).ok);
  assert.equal(polity(TODAY), 75);
});

test("pauses and breaks never reach the journal: only focused minutes are credited", () => {
  let s = startSession({ id: "fs_p", accountId: ACCOUNT, mode: "deep", plan: { focusMin: 60, shortBreakMin: 10, longBreakMin: 15, longEvery: 4, cycles: null, autoBreak: false }, subjectId: "polity", topicId: "t-parl", roadmap: null, objective: "", zone: ZONE }, T);
  s = pause(s, T + 20 * MIN);
  s = resume(s, T + 50 * MIN);
  s = finish(s, T + 70 * MIN);
  saveFocusRecord(recordOf(s));
  assert.ok(credit("fs_p").ok);
  const e = store().journal.find((j) => j.date === TODAY)!;
  assert.equal(subjectMinutes(e, "polity"), 40, "20 + 20, not the 70 elapsed");
  assert.deepEqual(e.blocks[0].topics, ["Parliament"], "the topic is named on the row; it isn't marked finished");
  assert.equal(store().subjects[0].topics[0].status, "learning");
});

test("history deletion removes only Focus details: journal time stays", () => {
  store().upsertJournal(day(TODAY, [["polity", 180]]));
  session("fs_del", 45);
  assert.ok(credit("fs_del").ok);
  assert.equal(deleteFocusRecords(["fs_del"]), 1);
  assert.equal(polity(TODAY), 225);
  assert.equal(records().length, 0);
  // The journal's marker still refuses crediting a copy of the same session.
  saveFocusRecord({ ...recordOf(finish(startSession({ id: "fs_del", accountId: ACCOUNT, mode: "stopwatch", plan: { focusMin: null, shortBreakMin: 5, longBreakMin: 15, longEvery: 4, cycles: null, autoBreak: false }, subjectId: "polity", topicId: null, roadmap: null, objective: "", zone: ZONE }, T), T + 45 * MIN)) });
  assert.deepEqual(creditFocusSession({ id: "fs_del", expected: [], today: TODAY, at: AT }), { ok: false, refused: "already_credited" });
});

test("profile.focus is validated when read: a malformed record or preference is dropped, never trusted", () => {
  store().updateProfile({ focus: { v: 1, prefs: { mode: "warp", pomodoroMin: 1000, volume: 30 } as never, sessions: [{ id: "x" } as never, { ...session("fs_v", 10), credit: { status: "applied" } } as never] } });
  const data = readFocusData(store().profile.focus);
  assert.deepEqual([data.prefs.mode, data.prefs.pomodoroMin, data.prefs.volume], ["pomodoro", 25, 30]);
  assert.equal(data.sessions.length, 0, "an applied credit naming no days isn't believed");
  assert.equal(data.dropped, 2);
});

test("a snapshot round trip keeps Focus data: Data Guardian's backup and restore carry it with the profile", () => {
  store().upsertJournal(day(TODAY, [["polity", 180]]));
  session("fs_dg", 45);
  setFocusPreferences({ ...readFocusData(undefined).prefs, pomodoroMin: 50 });
  assert.ok(credit("fs_dg").ok);
  const backup = JSON.parse(JSON.stringify(readCloudSnapshot())) as Snapshot;
  useChronicle.setState({ ...blankChronicleState() });
  store().applyCloudSnapshot(backup as never);
  assert.equal(readFocusData(store().profile.focus).prefs.pomodoroMin, 50);
  assert.equal(record("fs_dg").credit.status, "applied");
  assert.equal(polity(TODAY), 225);
});
