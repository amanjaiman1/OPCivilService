import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuestion, isAccountQuestion, learningMemory, recommendations, type AwarenessData } from "@/lib/nexus/awareness";
import { greetingOf, suggestionCards } from "@/lib/nexus/suggestions";
import { focusOf, resolveFollowUp, turnIsLive, FOLLOW_UP_TTL_MS, type ConversationTurn } from "@/lib/echo/conversation/followup";
import { propose } from "./echo/harness";
import { ALL_PERMISSIONS, TODAY, YESTERDAY, phase03Data } from "./echo/fixtures";
import type { ChronicleData } from "@/lib/types";

/* PROJECT NEXUS — awareness, memory, suggestions and follow-ups, from the records only. */

const fixture = (): AwarenessData => phase03Data() as unknown as AwarenessData;
const blank = (): AwarenessData => ({ journal: [], subjects: fixture().subjects, revisions: [], goals: [], habits: [], plans: [], mocks: [], mistakes: [], lifeLog: [], books: [], currentAffairs: [], reflections: [], profile: { weekStart: 1, dailyHourTarget: 8 } });
const ask = (q: string, d = fixture(), health = true) => answerQuestion(q, d, TODAY, { health })!;

test("a question is recognised as a question; a record or a command isn't", () => {
  assert.equal(isAccountQuestion("How much have I studied today?"), true);
  assert.equal(isAccountQuestion("Which topics are due for revision"), true);
  assert.equal(isAccountQuestion("I studied Polity for two hours"), false);
  assert.equal(answerQuestion("I ran 4 km today", fixture(), TODAY, { health: true }), null);
});

test("study time today, this week, and for one subject, from the journal", () => {
  const today = ask("How much have I studied today?");
  assert.deepEqual([today.kind, today.figure?.value, today.period?.label], ["study", "1.5", "today"]);
  assert.match(today.headline, /1\.5 hours today/);
  const polity = ask("How much Polity have I studied this week?");
  assert.equal(polity.kind, "study");
  assert.match(polity.understood, /Polity/);
  assert.equal(polity.figure?.value, "3", "yesterday's 3 hours of Polity, this week");
  assert.deepEqual(polity.sources, [{ label: "Daily Journal", href: "/journal" }]);
});

test("revision due, topics revised by pass history, goals behind, mocks", () => {
  const due = ask("Which topics are due for revision?");
  assert.equal(due.kind, "revisionDue");
  assert.ok(due.items.some((i) => i.label === "Fundamental Rights" && /overdue/.test(i.detail ?? "")));
  assert.ok(due.actions.some((a) => a.kind === "focus" && a.focus?.minutes === 25));
  assert.equal(ask("What topics should I revise today?").kind, "revisionDue");
  const revised = ask("How many Polity topics have I revised this week?");
  assert.equal(revised.kind, "revisionsDone");
  assert.equal(ask("Which goals are falling behind?").kind, "goals");
  assert.equal(ask("How many mocks have I attempted?").kind, "mocks");
});

test("health answers need the health permission, and never guess", () => {
  const denied = ask("How far have I run this week?", fixture(), false);
  assert.deepEqual([denied.kind, denied.needsPermission, denied.figure], ["health", "health", undefined]);
  const allowed = ask("How far have I run this week?");
  assert.equal(allowed.figure?.value, "3", "yesterday's 3 km");
  // Goals read from My Health aren't listed without the permission.
  const d = fixture();
  d.goals = [...d.goals, { id: "g-run", title: "Run 30 km", horizon: "Weekly", metric: "runKm", target: 30, status: "Active", createdOn: "2026-11-23" }];
  assert.ok(!answerQuestion("Which goals are falling behind?", d, TODAY, { health: false })!.items.some((i) => i.label === "Run 30 km"));
  assert.match(answerQuestion("Which goals are falling behind?", d, TODAY, { health: false })!.note ?? "", /without your permission/);
});

test("a question Echo can't answer says so and offers ones it can", () => {
  const a = ask("What is my probability of clearing prelims?");
  assert.equal(a.kind, "unsupported");
  assert.ok(a.actions.length > 0 && a.actions.every((x) => x.kind === "compose"));
});

test("answering never changes the records", () => {
  const d = fixture();
  const before = JSON.stringify(d);
  for (const q of ["How much have I studied today?", "Which topics are due for revision?", "Which goals are falling behind?", "What should I focus on next?", "How far have I run this week?", "What did I study yesterday?"]) answerQuestion(q, d, TODAY, { health: true });
  assert.equal(JSON.stringify(d), before);
});

test("memory: yesterday's completed topic and its first revision today; nothing made up without records", () => {
  const d = fixture();
  d.journal = d.journal.map((e) => (e.date === YESTERDAY ? { ...e, completedTopics: [{ id: "tc_polity-t3", name: "Parliament", subjectId: "polity", topicId: "polity-t3" }] } : e));
  d.revisions = [...d.revisions, { id: "rev_topic_polity-t3", subjectId: "polity", topicId: "polity-t3", topic: "Parliament", addedOn: YESTERDAY, nextDue: TODAY, intervalDays: 0, repetitions: 0, confidence: 3 }];
  const m = learningMemory(d, TODAY, { health: false });
  assert.deepEqual(m.revisitToday, ["Parliament"]);
  const g = greetingOf(m);
  assert.equal(g.line, "Yesterday you completed Parliament. Its first revision is due today.");
  // ECHO CONTINUITY: everything due is one revision recommendation, the longest-waiting first, naming yesterday's completion.
  const cards = suggestionCards(d, TODAY, { health: false });
  assert.equal(cards[0].id, "echo:revision:due");
  assert.match(cards[0].reason, /Parliament, completed yesterday, has its first revision today\./);
  assert.ok(cards[0].recommendation.evidence.some((e) => e.entity?.id === "polity-t3"));
  assert.ok(cards.length <= 3);
  // With nothing else due, the card is Parliament's own.
  const solo = suggestionCards({ ...d, revisions: d.revisions.filter((r) => r.id === "rev_topic_polity-t3") }, TODAY, { health: false }).find((c) => c.id === "echo:revision:due")!;
  assert.equal(solo.title, "Revise Parliament");
  assert.equal(solo.reason, "You completed it yesterday, and its first revision is due today.");

  // No record yesterday: no continuity is claimed.
  const quiet = fixture();
  quiet.journal = quiet.journal.filter((e) => e.date !== YESTERDAY);
  const q = greetingOf(learningMemory(quiet, TODAY, { health: false }));
  assert.ok(!/yesterday/i.test(`${q.title} ${q.line ?? ""}`));
});

test("a brand-new account gets ways to begin, never invented history", () => {
  const d = blank();
  const g = greetingOf(learningMemory(d, TODAY, { health: false }));
  assert.deepEqual([g.title, g.line, g.personal], ["What would you like to accomplish today?", null, false]);
  const cards = suggestionCards(d, TODAY, { health: false });
  assert.deepEqual(cards.map((c) => c.id), ["begin-record", "begin-goal", "begin-ask"]);
  assert.equal(recommendations(d, TODAY, { health: false }).length, 0);
  assert.equal(answerQuestion("What should I focus on next?", d, TODAY, { health: false })!.headline, "Nothing is pressing in your records right now.");
});

test("what to focus on next: reasons from the records, and the time said sizes the Focus session", () => {
  const a = ask("What should I study next? I have 45 minutes");
  assert.equal(a.kind, "next");
  assert.ok(a.items.length > 0 && a.items.every((i) => (i.detail ?? "").length > 0), "every suggestion has its reason");
  assert.ok(a.actions.some((x) => x.kind === "focus" && x.focus?.minutes === 45));
});

/* ── follow-ups ─────────────────────────────────────────────── */

const turn = (over: Partial<ConversationTurn>): ConversationTurn => ({ accountId: "a", generation: 1, at: 1000, text: "", saved: false, focus: {}, ...over });

test("a follow-up changes what is still being reviewed: 'make it 40 hours instead'", () => {
  const r = resolveFollowUp("Make it 40 hours instead", turn({ text: "I want to study 30 hours this week" }), TODAY);
  // ONE ECHO (Phase 03): a correction before Confirm says that nothing was saved yet.
  assert.deepEqual(r, { kind: "rewrite", text: "I want to study 40 hours this week", explain: "The same as before, with 40 hours. Nothing was saved yet." });
  const d = resolveFollowUp("Change the deadline to Sunday", turn({ text: "I want to run 30 km this week", focus: { goal: { title: "Run 30 km this week", metric: "runKm", target: 30, horizon: "Weekly", createdOn: TODAY } } }), TODAY);
  assert.deepEqual(d.kind === "rewrite" && d.text, "I want to run 30 km by sunday");
});

test("a follow-up after a save: another 2 km adds; 'actually 3 km' corrects; its revision is the topic's", () => {
  const ran = turn({ saved: true, text: "I ran 4 km today", focus: { life: { key: "runKm", date: TODAY } } });
  assert.deepEqual(resolveFollowUp("Add another two kilometres", ran, TODAY), { kind: "rewrite", text: "I ran another 2 km today", explain: "Added to what you recorded, on the same day." });
  assert.equal((resolveFollowUp("Actually make it 3 km", ran, TODAY) as { text: string }).text, "Actually, I ran 3 km today");
  const topic = turn({ saved: true, focus: { topic: { name: "Fundamental Rights" } } });
  assert.equal((resolveFollowUp("Schedule its revision tomorrow", topic, TODAY) as { text: string }).text, "Reschedule my revision of Fundamental Rights for tomorrow");
  const goal = turn({ saved: true, focus: { goal: { title: "Run 30 km this week", metric: "runKm", target: 30, horizon: "Weekly", createdOn: "2026-11-23", deadline: "2026-11-29" } } });
  assert.equal((resolveFollowUp("Create a habit for that goal", goal, TODAY) as { text: string }).text, "Create a habit to run 4.5 km every day");
});

test("a follow-up with nothing to refer to is said so; a whole sentence isn't a follow-up", () => {
  assert.equal(resolveFollowUp("Make it 40 hours instead", null, TODAY).kind, "unclear");
  assert.equal(resolveFollowUp("Schedule its revision tomorrow", turn({}), TODAY).kind, "unclear");
  assert.equal(resolveFollowUp("I studied Polity for another 2 hours", turn({}), TODAY).kind, "none");
  assert.equal(resolveFollowUp("Create a habit to revise every day", turn({}), TODAY).kind, "none");
});

test("what was said last belongs to its account and session, and only for a few minutes", () => {
  const t = turn({ at: 1000 });
  assert.equal(turnIsLive(t, { accountId: "a", generation: 1 }, 1000 + FOLLOW_UP_TTL_MS - 1), true);
  assert.equal(turnIsLive(t, { accountId: "a", generation: 1 }, 1000 + FOLLOW_UP_TTL_MS + 1), false);
  assert.equal(turnIsLive(t, { accountId: "b", generation: 1 }, 1001), false, "another account never sees it");
  assert.equal(turnIsLive(t, { accountId: "a", generation: 2 }, 1001), false, "signing out and in starts again");
  assert.equal(turnIsLive(t, { accountId: null, generation: 1 }, 1001), false);
});

test("follow-ups rewritten by Echo are read by Echo's own pipeline", async () => {
  const data = phase03Data();
  const first = await propose("I want to study 30 hours this week", { data, permissions: ALL_PERMISSIONS });
  const t = turn({ text: "I want to study 30 hours this week", focus: focusOf(first, (id) => (data as ChronicleData).subjects.find((s) => s.id === id)?.name) });
  assert.equal(t.focus.goal?.metric, "studyHours");
  const r = resolveFollowUp("Make it 40 hours instead", t, TODAY);
  const again = await propose((r as { text: string }).text, { data, permissions: ALL_PERMISSIONS });
  assert.equal((again.proposals[0].params as { goal: { target: number } }).goal.target, 40);
  const habit = resolveFollowUp("Create a habit for that goal", { ...t, saved: true }, TODAY);
  const h = await propose((habit as { text: string }).text, { data, permissions: ALL_PERMISSIONS });
  assert.deepEqual([h.proposals[0]?.action, h.proposals[0]?.state], ["habit.create", "valid"]);
  const sched = await propose("Reschedule my revision of Fundamental Rights for tomorrow", { data, permissions: ALL_PERMISSIONS });
  assert.deepEqual([sched.proposals[0]?.action, sched.proposals[0]?.state], ["revision.item.reschedule", "valid"]);
});
