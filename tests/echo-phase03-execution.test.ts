import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { batchAccountWrites, enableWrites, setActiveAccount, setStorageBackend, STORE_KEY } from "@/lib/account/scope";
import { STORE_VERSION } from "@/lib/store";
import { chronicleStoreAdapter } from "@/lib/sync/store-adapter";
import { SyncEngine } from "@/lib/sync/engine";
import { activityEvents } from "@/lib/habit-engine";
import type { ChronicleData } from "@/lib/types";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import { MemoryCloud, memoryBase } from "./echo/cloud";
import { NCERT_GEO_ID, SPECTRUM_ID, TODAY, YESTERDAY } from "./echo/fixtures";
import { approveValid, clarify, copyCloud, loadPhase03, P3, proposeP3, run, snapshot, state, target } from "./echo/phase03";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — Phase 03 execution, on a synthetic account only
   Every module Phase 03 writes, through the store's own trusted
   actions, read back from the store and from a cloud copy. The
   mandatory demo runs end to end through the real sync engine.
   ════════════════════════════════════════════════════════════════ */

const DEMO =
  "Today I studied Polity for three hours and another two hours of History. I completed Fundamental Rights, revised Parliament, drank one more litre of water, ran four kilometres, completed my meditation habit, scored 110 out of 200 in my Prelims GS mock and finished my weekly History objective. I also read thirty more pages of Spectrum. Record my biggest achievement as completing Modern History.";

const minutesOn = (date: string, subjectId: string) => (state().journal.find((j) => j.date === date)?.blocks ?? []).filter((b) => b.subjectId === subjectId).reduce((a, b) => a + b.hours * 60, 0);

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
  loadPhase03();
});

test("the mandatory demo: proposed, one question asked, applied through the store's actions, read back and confirmed in the cloud", async () => {
  const cloud = new MemoryCloud();
  const adapter = chronicleStoreAdapter(P3);
  cloud.seed(adapter.read());
  const engine = new SyncEngine({ transport: cloud.transport(), store: adapter, baseStore: memoryBase(), pristine: false, schema: STORE_VERSION, debounceMs: 60_000 });
  assert.equal(await engine.start(), true);

  const echo = new EchoOrchestrator();
  const first = await proposeP3(echo, DEMO);
  assert.equal(first.status, "needs_attention");
  const mock = first.proposals.find((p) => p.action === "mock.create")!;
  assert.deepEqual([mock.state, mock.reasons], ["needs_info", ["missing_name"]]);
  // The meditation habit fills in from My Health: a notice, never a tick.
  assert.deepEqual(first.notices.map((n) => [n.code, n.ref?.label]), [["habit_updates_automatically", "Meditate 10 min"]]);

  const r = await clarify(echo, DEMO, first, { [mock.changeKey]: "Prelims GS mock" });
  assert.equal(r.status, "ok", r.proposals.filter((p) => p.state !== "valid").map((p) => `${p.changeKey}:${p.reasons}`).join(" "));
  assert.deepEqual(
    r.proposals.map((p) => p.action),
    ["journal.day.apply", "journal.day.apply", "journal.day.apply", "journal.day.apply", "life.day.apply", "life.day.apply", "mock.create", "roadmap.target.complete", "book.progress.set", "journal.day.apply"],
  );
  const report = await echo.execute(r, approveValid(echo, r), target({ flush: () => engine.flush(5_000), readRemote: async () => (cloud.row?.data ?? null) as never }));
  engine.stop();

  assert.equal(report.status, "applied");
  for (const a of report.actions) assert.equal(a.state, "content_verified", `${a.action}: ${a.reasons}`);
  // What the store holds now.
  const s = state();
  assert.equal(minutesOn(TODAY, "polity"), 180);
  assert.equal(minutesOn(TODAY, "modern-history"), 210);
  const day = s.journal.find((j) => j.date === TODAY)!;
  assert.ok(day.completedTopics?.some((c) => c.topicId === "polity-t1"));
  assert.ok(day.revisionSessions?.some((x) => x.topic === "Parliament"));
  assert.deepEqual(day.wins, ["completing Modern History"]);
  assert.equal(s.lifeLog.find((l) => l.date === TODAY)?.waterLiters, 2);
  assert.equal(s.lifeLog.find((l) => l.date === TODAY)?.runKm, 4);
  const written = s.mocks.find((m) => m.name === "Prelims GS mock, 25 Nov 2026")!;
  assert.deepEqual([written.score, written.max, written.type, written.date, written.category], [110, 200, "Prelims GS", TODAY, "Prelims"]);
  assert.equal(s.plans[0].items!.find((i) => i.id === "item-gandhi")!.status, "completed");
  assert.equal(s.books.find((b) => b.id === SPECTRUM_ID)!.currentPage, 110);
  assert.equal(s.habits.find((h) => h.id === "meditate")!.log[TODAY], undefined, "the connected habit wasn't ticked");
  // A receipt for every applied change, in the account and in the cloud, pushed in one save.
  const keys = r.proposals.map((p) => p.idempotencyKey).sort();
  assert.deepEqual((s.profile.echo?.receipts ?? []).map((x) => x.id).sort(), keys);
  const cloudProfile = cloud.row!.data.profile as ChronicleData["profile"];
  assert.deepEqual((cloudProfile.echo?.receipts ?? []).map((x) => x.id).sort(), keys);
  assert.equal(cloud.saves, 1);
  // The app's own features read what Echo wrote.
  assert.ok(activityEvents(s).some((e) => e.date === TODAY && e.kind === "study"));
});

test("an applied change never applies twice: not on a resubmission, not after a reload, not on another device", async () => {
  // "Another twenty pages" is an increment: only the receipt can tell that it was already added.
  const text = "I read 20 more pages of Spectrum. Add Inflation to my revision queue.";
  const echo = new EchoOrchestrator();
  const { result, report } = await run(text, { echo, request: { requestId: "same-request" } });
  assert.equal(report.status, "applied");
  assert.equal(state().books.find((b) => b.id === SPECTRUM_ID)!.currentPage, 100);
  // The same request again, from a fresh page (no memory of the run): the account's receipts say it's done.
  const fresh = new EchoOrchestrator();
  const again = await proposeP3(fresh, text, { requestId: "same-request" });
  assert.deepEqual(again.proposals.map((p) => [p.state, p.reasons[p.reasons.length - 1]]), [["noop", "already_applied"], ["noop", "already_exists"]]);
  // The old approval replayed on that page: refused as already applied, nothing written twice.
  const replay = await fresh.execute(result, approveValid(fresh, result), target());
  assert.deepEqual(replay.actions.map((a) => a.state), ["already_applied", "already_applied"]);
  assert.equal(state().books.find((b) => b.id === SPECTRUM_ID)!.currentPage, 100, "not 120");
  assert.equal(state().revisions.filter((r) => r.topicId === "economy-t3").length, 1);
  // Another device: a store that only has the synced records (receipts included).
  const synced = JSON.parse(JSON.stringify(state())) as ChronicleData;
  loadPhase03(synced);
  const elsewhere = await new EchoOrchestrator().execute(result, approveValid(fresh, result), target());
  assert.deepEqual(elsewhere.actions.map((a) => a.state), ["already_applied", "already_applied"]);
});

test("a change and its receipt reach the device's storage in one write", async () => {
  const backend = new MemoryStorage();
  let writes = 0;
  const counting = { ...backend, get length() { return backend.length; }, key: (i: number) => backend.key(i), getItem: (k: string) => backend.getItem(k), removeItem: (k: string) => backend.removeItem(k), setItem: (k: string, v: string) => { if (k === `${STORE_KEY}:${P3}`) writes++; backend.setItem(k, v); } };
  setStorageBackend(counting as unknown as Storage);
  setActiveAccount(P3);
  enableWrites();
  const echo = new EchoOrchestrator();
  const r = await proposeP3(echo, "Mark Federalism as learning. Add a book titled Indian Art and Culture by Nitin Singhania with 500 pages.");
  writes = 0;
  const report = await echo.execute(r, approveValid(echo, r), target({ batchWrites: batchAccountWrites }));
  assert.equal(report.status, "applied");
  assert.equal(writes, 2, "one storage write per record written, each holding the change and its receipt");
  const persisted = JSON.parse(backend.getItem(`${STORE_KEY}:${P3}`)!).state as ChronicleData;
  assert.ok(persisted.books.some((b) => b.title === "Indian Art and Culture"));
  assert.equal(persisted.profile.echo?.receipts?.length, 2);
});

/** Each module Phase 03 writes: what's said, the questions answered, and what the store must hold after. */
const CASES: { name: string; text: string; picks?: Record<string, string>; holds: (s: ReturnType<typeof state>) => unknown }[] = [
  { name: "a topic's status", text: "Mark Federalism as learning", holds: (s) => s.subjects.find((x) => x.id === "polity")!.topics.find((t) => t.id === "polity-t5")!.status === "learning" },
  { name: "a topic's confidence", text: "Set my confidence in Parliament to 80 percent", holds: (s) => s.subjects.find((x) => x.id === "polity")!.topics.find((t) => t.id === "polity-t3")!.confidence === 80 },
  { name: "a new topic", text: "Add a topic called Constitutional Morality under Polity", holds: (s) => s.subjects.find((x) => x.id === "polity")!.topics.some((t) => t.name === "Constitutional Morality") },
  { name: "a new subject", text: "Add a new subject called Public Administration under GS2", holds: (s) => s.subjects.some((x) => x.name === "Public Administration" && x.paper === "GS2") },
  { name: "a revision queue item", text: "Add Inflation to my revision queue", holds: (s) => s.revisions.some((r) => r.topicId === "economy-t3" && r.nextDue === TODAY) },
  { name: "a revision rescheduled", text: "Reschedule my revision of DPSP for Friday", holds: (s) => s.revisions.find((r) => r.id === "rev-dpsp")!.nextDue === "2026-11-27" },
  { name: "a knowledge-graph link", text: "Create a prerequisite relationship between Fundamental Rights and Judicial Review", holds: (s) => s.topicLinks.some((l) => l.source === "polity-t1" && l.target === "polity-judicial-review" && l.relation === "prerequisite") },
  { name: "a week plan", text: "Create a weekly plan for next week", holds: (s) => s.plans.some((p) => p.level === "week" && p.start === "2026-11-30") },
  { name: "a plan's note", text: "Add a note to this week's plan: focus on answer writing", holds: (s) => s.plans.find((p) => p.id === "plan-week-48")!.notes === "focus on answer writing" },
  { name: "a planned objective", text: "Create an objective to complete Environment by Sunday", holds: (s) => s.plans.find((p) => p.id === "plan-week-48")!.items!.some((i) => i.title === "Complete Environment" && i.kind === "objective" && i.targetDate === "2026-11-29") },
  { name: "an item's priority", text: "Make the Revise Fundamental Rights activity high priority", holds: (s) => s.plans[0].items!.find((i) => i.id === "item-fr")!.priority === "High" },
  { name: "a new goal", text: "Create a goal to read NCERT Geography by 15 December", picks: { "c0.0": "track it by hand" }, holds: (s) => s.goals.some((g) => g.title === "Read NCERT Geography" && g.deadline === "2026-12-15" && g.metric === "manual") },
  { name: "a goal's target", text: "Increase my Spectrum pages goal target to 600", holds: (s) => s.goals.find((g) => g.id === "g-reading")!.target === 600 },
  { name: "a goal's note", text: "Add a note to my Economy lectures goal: finish the banking chapter first", holds: (s) => s.goals.find((g) => g.id === "g-lectures")!.notes?.some((n) => n.text === "finish the banking chapter first" && n.date === TODAY) },
  { name: "a goal's status", text: "Mark my Economy lectures goal as paused", holds: (s) => s.goals.find((g) => g.id === "g-lectures")!.status === "Paused" },
  { name: "a day linked to a goal", text: "Link today to my answer writing goal", holds: (s) => s.goals.find((g) => g.id === "g-answers")!.journalDates?.includes(TODAY) },
  { name: "a new habit", text: "Start a new habit of reading editorials every morning", holds: (s) => s.habits.some((h) => h.name === "Reading editorials" && (h.source ?? "manual") === "manual" && h.schedule?.kind === "daily") },
  { name: "a habit's schedule", text: "Change my meditation habit to five days a week", holds: (s) => JSON.stringify(s.habits.find((h) => h.id === "meditate")!.schedule) === JSON.stringify({ kind: "weekly", timesPerWeek: 5 }) },
  { name: "a connected habit's day marked missed", text: "I didn't complete my meditation habit yesterday", holds: (s) => s.habits.find((h) => h.id === "meditate")!.overrides?.[YESTERDAY]?.kind === "missed" },
  { name: "a mock with its name", text: "I scored 110 out of 200 in my Prelims GS mock called Vision IAS Test 13. My mock had sixty-five correct answers and thirty incorrect answers.", holds: (s) => s.mocks.some((m) => m.name === "Vision IAS Test 13" && m.score === 110 && m.max === 200 && m.provider === "Vision IAS" && m.correct === undefined) },
  { name: "a mistake, said over three sentences", text: "Record a conceptual mistake in Polity about Article 32. I wrongly thought that only High Courts issue writs. The correct answer is that the Supreme Court also has writ jurisdiction.", holds: (s) => s.mistakes.some((m) => m.topic === "Article 32" && m.category === "Conceptual" && m.userAnswer === "only High Courts issue writs" && m.correctAnswer === "the Supreme Court also has writ jurisdiction" && m.status === "Open") },
  { name: "a mistake's status", text: "Mark my Article 32 mistake as mastered", holds: (s) => s.mistakes.find((m) => m.id === "mis-article-32")!.status === "Mastered" },
  { name: "a current-affairs note, filed and tagged", text: "Add a current affairs note titled India-France Strategic Partnership. Put it under international relations and tag it defence cooperation.", holds: (s) => s.currentAffairs.some((c) => c.title === "India-France Strategic Partnership" && c.category === "International" && c.tags.includes("defence cooperation")) },
  { name: "a note bookmarked", text: "Bookmark my RBI Repo Rate Decision note", holds: (s) => s.currentAffairs.find((c) => c.id === "ca-repo-rate")!.bookmarked === true },
  { name: "a new book", text: "Add a book titled Indian Art and Culture by Nitin Singhania with 500 pages", holds: (s) => s.books.some((b) => b.title === "Indian Art and Culture" && b.author === "Nitin Singhania" && b.totalPages === 500 && b.currentPage === 0) },
  { name: "a book's status", text: "Mark NCERT Geography Class 11 as reading", holds: (s) => s.books.find((b) => b.id === NCERT_GEO_ID)!.status === "Reading" },
  { name: "a book's rating", text: "Rate Spectrum 5 stars", holds: (s) => s.books.find((b) => b.id === SPECTRUM_ID)!.rating === 5 },
  { name: "a review answer in the draft", text: "For this week's review, what went well was finishing Polity revision", holds: (s) => s.reviews.find((r) => r.id === "rev-week-48")!.answers?.wentWell === "Kept the morning revision every day.\nfinishing Polity revision" },
  { name: "a review answer in a new draft", text: "For last week's review, my priorities for next week are Economy and two mocks", holds: (s) => s.reviews.some((r) => r.type === "Weekly" && r.startDate === "2026-11-16" && r.status === "draft" && r.answers?.priorities === "Economy and two mocks" && r.nextFocus?.[0] === "Economy and two mocks") },
  { name: "a personal word", text: "Remember that the red book means my Laxmikanth", holds: (s) => s.profile.echo?.aliases?.some((a) => a.phrase === "red book" && a.recordId === "book-0" && a.kind === "book") },
  { name: "the day's lessons", text: "I learned that I need to revise concepts immediately after completing them", holds: (s) => s.journal.find((j) => j.date === TODAY)!.lessons?.includes("I need to revise concepts immediately after completing them") },
  { name: "the day's tags", text: "Tag today as revision day and low energy", holds: (s) => JSON.stringify(s.journal.find((j) => j.date === TODAY)!.tags) === JSON.stringify(["revision day", "low energy"]) },
  { name: "a mock linked to the day", text: "Add my Vision IAS Prelims Test 12 mock to today's journal", holds: (s) => s.journal.find((j) => j.date === TODAY)!.mocksAttempted?.some((m) => m.mockId === "m-vision-12") },
  { name: "a health note", text: "Add a health note: knee pain after the run", holds: (s) => s.lifeLog.find((l) => l.date === TODAY)!.note === "knee pain after the run" },
  { name: "a titled diary entry", text: "Create a diary entry titled A Productive Day. Today I felt focused and calm.", holds: (s) => s.reflections.some((r) => r.id.startsWith("rf_echo_") && r.title === "A Productive Day" && r.content === "Today I felt focused and calm.") },
];

for (const c of CASES) {
  test(`writes ${c.name} through the trusted store action, verified in the store and the cloud`, async () => {
    const cloud = copyCloud();
    const { result, report } = await run(c.text, { picks: c.picks, target: { flush: cloud.flush, readRemote: cloud.readRemote } });
    assert.ok(result.proposals.length > 0, `${c.name}: nothing proposed (${result.status} ${result.reasons})`);
    assert.equal(report.status, "applied", `${c.name}: ${report.actions.map((a) => `${a.action} ${a.state} ${a.reasons}`).join("; ")} | ${result.proposals.map((p) => `${p.changeKey} ${p.state} ${p.reasons}`).join("; ")}`);
    for (const a of report.actions) assert.equal(a.state, "content_verified", `${c.name}: ${a.action} ${a.reasons}`);
    assert.ok(c.holds(state()), `${c.name}: the store doesn't hold it`);
    assert.equal(cloud.pushes(), 1);
  });
}

test("a personal word, once confirmed, names the record in later requests (and only for this account)", async () => {
  await run("Remember that the red book means my Laxmikanth");
  const echo = new EchoOrchestrator();
  const later = await proposeP3(echo, "read 20 more pages of the red book");
  const p = later.proposals[0];
  assert.deepEqual([p.action, p.state, p.evidence.entities[0]?.id, p.evidence.entities[0]?.tier], ["book.progress.set", "valid", "book-0", "personal_alias"]);
  // Another account handed the same records but none of the words: the phrase means nothing there.
  const other = await echo.propose({ ...later, scope: { accountId: "echo-synthetic:other", generation: 1 }, requestId: "x", text: "read 20 more pages of the red book", source: { kind: "typed", providerId: "t" }, reference: { now: "2026-11-25T18:30:00+05:30", timeZone: "Asia/Kolkata" }, permissions: { health: false, diary: false } } as never, { ...snapshot("echo-synthetic:other"), profile: { timezone: "Asia/Kolkata" } });
  assert.notEqual(other.proposals[0]?.state, "valid");
});
