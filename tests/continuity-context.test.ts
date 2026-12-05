import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, useChronicle } from "@/lib/store";
import { buildContext, syncOf, type ContinuitySource } from "@/lib/continuity/context";
import { dailyBriefing } from "@/lib/continuity/briefing";
import { learningSummary } from "@/lib/continuity/learning";
import { prioritize } from "@/lib/continuity/priority";
import type { Recommendation } from "@/lib/continuity/types";
import { ctxOf, day, goal, item, rev, source, study, subjects, TODAY, topic, weekPlan, YESTERDAY } from "./continuity/helpers";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — the context (F01–F03, F17–F19)
   One account, one day, what may be read; nothing worked out while the
   records load; every recommendation with its evidence; worked out
   again exactly when a source changes; closed features and health
   readings kept out; and one account's records never answering for
   another's.
   ════════════════════════════════════════════════════════════════ */

/** Records that give every class of recommendation something to say. */
function busy(): ContinuitySource {
  return source({
    journal: [study(YESTERDAY, [["polity", 3]]), study("2026-11-18", [["history", 2]])],
    revisions: [rev("r-fr", "polity", "p1", "Fundamental Rights", "2026-11-22")],
    plans: [weekPlan([item("i-today", "Mock answer writing", { targetDate: TODAY }), item("i-open", "Read the Economic Survey", { priority: "High" })])],
    goals: [goal({ id: "g-hours", title: "Study 40 hours this week", metric: "studyHours", target: 40 })],
  });
}

test("F01 the context is one account's and one day's: its day, week and time zone, its sources' versions, and never the diary", () => {
  const s = { ...busy(), reflections: [{ id: "d1", date: YESTERDAY, text: "A private thought" }] } as unknown as ContinuitySource;
  const ctx = ctxOf(s);
  assert.deepEqual(ctx.scope, { accountId: "acct-c", mode: "local" });
  assert.deepEqual(ctx.day, { today: TODAY, yesterday: YESTERDAY, timeZone: "Asia/Kolkata", weekStart: 1, week: { start: "2026-11-23", end: "2026-11-29" } });
  assert.deepEqual(Object.keys(ctx.records).sort(), ["books", "currentAffairs", "decisions", "focus", "goals", "habits", "journal", "lifeLog", "mistakes", "mocks", "plans", "profile", "revisions", "subjects"]);
  assert.ok(!JSON.stringify(ctx).includes("A private thought"), "the diary is never in the context");
  // The records by reference: nothing is copied.
  assert.equal(ctx.records.journal, s.journal);
  // Another account, the same records: another key.
  assert.notEqual(ctxOf(s, { accountId: "acct-d" }).versions.key, ctx.versions.key);
  // A week starting on Sunday moves the week, not the day.
  const sunday = ctxOf({ ...s, profile: { ...s.profile, weekStart: 0 } });
  assert.deepEqual(sunday.day.week, { start: "2026-11-22", end: "2026-11-28" });
});

test("F02 while the records load nothing is worked out: no recommendation, no measure, only that they're loading", () => {
  const ctx = ctxOf(busy(), { hydrated: false });
  assert.equal(ctx.phase, "loading");
  const b = dailyBriefing(ctx);
  assert.deepEqual([b.phase, b.primary, b.others.length, b.last, b.isNew], ["loading", null, 0, null, false]);
  assert.deepEqual(prioritize(ctx), { ranked: [], firstSteps: [], hidden: [] });
  const l = learningSummary(ctx);
  assert.equal(l.status, "loading");
  assert.equal(l.totals.coverage.status, "unavailable", "a loading syllabus is never 0%");
  // Once in, the same records say something.
  assert.ok(dailyBriefing(ctxOf(busy())).primary);
});

test("F03 every recommendation stands on evidence: the record, what it's about, its day, how it was read and how current it is", () => {
  const ctx = ctxOf(busy());
  const ranked = prioritize(ctx).ranked;
  assert.deepEqual([...new Set(ranked.map((r) => r.class))], [1, 2, 3, 4]);
  for (const r of ranked) {
    assert.ok(r.evidence.length > 0, `${r.id} has evidence`);
    for (const e of r.evidence) {
      assert.ok(e.source.id && e.basis.length > 10, `${r.id}: ${JSON.stringify(e)}`);
      assert.equal(e.provenance, "local");
      assert.equal(e.current, true);
      assert.ok(!e.href || e.href.startsWith("/"), e.href);
    }
  }
  const revision = ranked.find((r) => r.id === "echo:revision:due")!;
  assert.deepEqual(revision.evidence[0].entity, { kind: "topic", id: "p1", label: "Fundamental Rights" });
  assert.equal(revision.evidence[0].date, "2026-11-22");
  // How current the facts are follows the sync state, and is said.
  assert.deepEqual(syncOf("cloud", { status: "idle", pending: false }), { state: "synced", provenance: "verified", label: "Up to date" });
  assert.equal(syncOf("cloud", { status: "idle", pending: true }).label, "Saved on this device, syncing");
  assert.deepEqual([syncOf("cloud", { status: "offline", pending: false }).state, syncOf("cloud", { status: "offline", pending: false }).provenance], ["offline", "local"]);
  assert.equal(syncOf("cloud", { status: "error", pending: false }).state, "paused");
  assert.equal(syncOf("local", null).label, "Kept on this device");
  assert.equal(syncOf("demo", null).label, "Sample records in this tab");
  const synced = ctxOf(busy(), { mode: "cloud", sync: { status: "idle", pending: false } });
  assert.ok(prioritize(synced).ranked.every((r) => r.evidence.every((e) => e.provenance === "verified")));
});

test("F17 worked out again when a source changes, and only then", () => {
  const s = busy();
  const base = ctxOf(s);
  const key = (over: Partial<ContinuitySource>, opts = {}) => ctxOf({ ...s, ...over }, opts).versions.key;
  const changes: [string, string][] = [
    ["a journal change", key({ journal: [...s.journal, study(TODAY, [["geography", 1]])] })],
    ["a Focus credit", key({ journal: s.journal.map((e) => (e.date === YESTERDAY ? { ...e, focusCredits: [{ id: "fc1", sessionId: "fs1", subjectId: "polity", minutes: 30, at: "2026-11-24T10:00:00Z" }] } : e)) })],
    ["a goal change", key({ goals: [{ ...s.goals[0], target: 35 }] })],
    ["a revision done", key({ revisions: [{ ...s.revisions[0], passes: [TODAY], lastRevised: TODAY, nextDue: "2026-11-28" }] })],
    ["a topic renamed", key({ subjects: s.subjects.map((x) => (x.id === "polity" ? { ...x, topics: x.topics.map((t) => (t.id === "p1" ? { ...t, name: "Rights" } : t)) } : x)) })],
    ["a topic deleted", key({ subjects: s.subjects.map((x) => (x.id === "polity" ? { ...x, topics: x.topics.filter((t) => t.id !== "p3") } : x)) })],
    ["a Roadmap change", key({ plans: [weekPlan([...s.plans[0].items!, item("i-new", "Ethics case studies")])] })],
    ["the day rolling over", key({}, { today: "2026-11-26" })],
    ["the health permission", key({}, { health: true })],
    ["a feature closed", key({}, { features: { roadmap: false } })],
    ["another account", key({}, { accountId: "acct-other" })],
  ];
  for (const [what, k] of changes) assert.notEqual(k, base.versions.key, what);
  // The diary, appearance or anything else outside the context: the same key, and the same results, not worked out again.
  const same = ctxOf({ ...s, ...({ reflections: [{ id: "d2", date: TODAY, text: "x" }] } as object) });
  assert.equal(same.versions.key, base.versions.key);
  assert.equal(prioritize(same), prioritize(base), "the same records and day give the very same result object");
  assert.equal(learningSummary(same), learningSummary(base));
});

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
});

test("F17 another device's sync and a restored backup (applyCloudSnapshot) change the briefing at once", () => {
  useChronicle.setState({ ...blankChronicleState(), subjects: subjects(), journal: [study("2026-11-20", [["polity", 2]])] });
  const fromStore = () => buildContext({ accountId: "acct-c", mode: "cloud", hydrated: true, sync: { status: "idle", pending: false }, today: TODAY, permissions: { health: false }, source: useChronicle.getState() });
  const before = fromStore();
  assert.equal(dailyBriefing(before).last?.date, "2026-11-20");
  // What another device saved arrives as a snapshot, the way a restored backup does.
  useChronicle.getState().applyCloudSnapshot({ journal: [study("2026-11-20", [["polity", 2]]), study(YESTERDAY, [["history", 4]])] });
  const after = fromStore();
  assert.notEqual(after.versions.journal, before.versions.journal);
  const b = dailyBriefing(after);
  assert.deepEqual([b.last?.relation, b.last?.subjects.map((x) => x.name)], ["yesterday", ["Modern History"]]);
});

test("F18 a closed feature's records aren't surfaced; health readings only with permission; the diary's goals never", () => {
  const s = busy();
  const ids = (r: Recommendation[]) => r.map((x) => x.id);
  const open = ids(prioritize(ctxOf(s)).ranked);
  assert.ok(open.includes("echo:revision:due") && open.some((i) => i.startsWith("echo:planned:")) && open.includes("goal:g-hours"));
  const noRevision = ctxOf(s, { features: { revision: false } });
  assert.deepEqual(noRevision.records.revisions, []);
  assert.ok(!ids(prioritize(noRevision).ranked).includes("echo:revision:due"));
  assert.equal(learningSummary(noRevision).totals.due, 0);
  assert.ok(!ids(prioritize(ctxOf(s, { features: { roadmap: false } })).ranked).some((i) => i.startsWith("echo:planned:")));
  assert.ok(!ids(prioritize(ctxOf(s, { features: { goals: false } })).ranked).includes("goal:g-hours"));
  // Focus closed: no Focus session is offered anywhere.
  const noFocus = prioritize(ctxOf(s, { features: { focus: false } })).ranked;
  assert.ok(noFocus.every((r) => r.actions.every((a) => a.kind !== "focus")));

  // A running goal is read from My Health: out without the permission, and said to be.
  const run = goal({ id: "g-run", title: "Run 20 km", metric: "runKm", target: 20 });
  const diary = goal({ id: "g-diary", title: "Write in the diary", metric: "reflectionsWritten", target: 5 });
  const withHealth = { ...s, goals: [...s.goals, run, diary], lifeLog: [{ id: "l1", date: YESTERDAY, running: { km: 2 } }] } as unknown as ContinuitySource;
  const without = ctxOf(withHealth);
  assert.deepEqual([without.records.goals.map((g) => g.id), without.records.lifeLog.length, without.withheld], [["g-hours"], 0, { healthGoals: 1, diaryGoals: 1 }]);
  assert.equal(dailyBriefing(without).withheldHealthGoals, 1);
  const allowed = ctxOf(withHealth, { health: true });
  assert.deepEqual([allowed.records.goals.map((g) => g.id), allowed.records.lifeLog.length, allowed.withheld], [["g-hours", "g-run"], 1, { healthGoals: 0, diaryGoals: 1 }]);
  // My Health closed as a feature: the permission alone doesn't open it.
  assert.equal(ctxOf(withHealth, { health: true, features: { life: false } }).permissions.health, false);
  // Health readings are never used to infer anything else: with or without them, the study recommendations are the same.
  const study1 = prioritize(without).ranked.filter((r) => r.kind !== "goal").map((r) => r.id);
  const study2 = prioritize(allowed).ranked.filter((r) => r.kind !== "goal").map((r) => r.id);
  assert.deepEqual(study1, study2);
});

test("F19 one account's records never answer for another's", () => {
  const a = busy();
  const b = source({ journal: [study(YESTERDAY, [["geography", 5]])], subjects: [{ id: "geography", name: "Geography", paper: "GS1", topics: [topic("g1", "Monsoon", "learning")] }] });
  const ca = ctxOf(a, { accountId: "acct-a" });
  const cb = ctxOf(b, { accountId: "acct-b" });
  const pa = prioritize(ca);
  const pb = prioritize(cb);
  assert.notEqual(pa, pb);
  assert.ok(!JSON.stringify(pb).includes("Fundamental Rights"));
  assert.ok(!JSON.stringify(learningSummary(cb)).includes("Polity"));
  assert.deepEqual(dailyBriefing(cb).last?.subjects.map((s) => s.name), ["Geography"]);
  // The same records under another account are another context: nothing is shared by a key.
  assert.notEqual(ctxOf(a, { accountId: "acct-b" }).versions.key, ca.versions.key);

  // The store swapped for another account (as signing in again does): the context reads the new records.
  useChronicle.setState({ ...blankChronicleState(), ...(a as object) });
  const first = buildContext({ accountId: "acct-a", mode: "cloud", hydrated: true, today: TODAY, permissions: { health: false }, source: useChronicle.getState() });
  useChronicle.setState({ ...blankChronicleState(), ...(b as object) });
  const second = buildContext({ accountId: "acct-b", mode: "cloud", hydrated: true, today: TODAY, permissions: { health: false }, source: useChronicle.getState() });
  assert.ok(dailyBriefing(first).primary);
  assert.ok(!JSON.stringify(dailyBriefing(second)).includes("Polity"));
  void day;
});
