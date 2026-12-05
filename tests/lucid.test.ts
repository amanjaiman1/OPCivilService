import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, readCloudSnapshot, SNAPSHOT_KEYS, STORE_VERSION, useChronicle } from "@/lib/store";
import { createAccountTemplate } from "@/lib/seed";
import { checkRestoreFile } from "@/lib/backup-file";
import { checkSource, type Manifest } from "@/lib/data-guardian/formats";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import { FIELD_REGISTRY } from "@/lib/echo/registry";
import type { SyntheticTarget } from "@/lib/echo/agents/distribution-agent";
import type { ActionProposal } from "@/lib/echo/types";
import { durationWords, recordSentence, spokenName } from "@/lib/continuity/guided";
import { dailyBriefing } from "@/lib/continuity/briefing";
import { learningSummary } from "@/lib/continuity/learning";
import { buildPlan } from "@/lib/continuity/planner";
import { runScenario, scenarioBase } from "@/lib/continuity/foresight";
import { goalProgress, revisionWorkload } from "@/lib/continuity/selectors";
import { echoSaves } from "@/lib/continuity/saves";
import type { ContinuitySource } from "@/lib/continuity/context";
import { answerQuestion, progressAnswers, type AwarenessData } from "@/lib/nexus/awareness";
import { discoverCatalogue, exampleNames, SHORTCUTS } from "@/lib/nexus/suggestions";
import { readConversation } from "@/lib/continuity/conversation";
import { readPlanningWords } from "@/lib/continuity/plan-words";
import { goalsModel, habitsModel, homeStage, lifeModel, planModel, reviewModel, revisionModel, studyModel } from "@/lib/genesis/home-context";
import { nextSteps, type NextStepFacts } from "@/lib/genesis/next-step";
import type { GoalData } from "@/lib/goals";
import type { ChronicleData } from "@/lib/types";
import { SYNTHETIC_ACCOUNT_PREFIX } from "@/lib/echo/config";
import { accountId, ALL_PERMISSIONS, request, snapshotOf, TODAY as ECHO_TODAY, YESTERDAY as ECHO_YESTERDAY } from "./echo/fixtures";
import { data } from "./echo/harness";
import { ctxOf, goal, item, rev, source, study, TODAY, weekPlan, YESTERDAY } from "./continuity/helpers";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · LUCID — the guided flows and the one source of truth
   LU01–LU04: what "Record my day", "More things Echo can do" and the
   four starting actions put together goes through Echo's ordinary
   reading and review, on a new account and on a lived-in one, and
   reaches what Echo can save.
   A01–A06: every figure shown in more than one place (the home, "See my
   progress", the Learning Map, the answers, the planner, the what-if)
   comes from one calculation, so they can't disagree.
   D01–D03: Echo beside the Dashboard on identical records: where they
   agree, and the differences that remain, exactly (docs/continuity/
   06-coach-retirement.md).
   DG01–DG03: Data Guardian: synthetic, non-production fixtures only; a
   backup round trip keeps every Continuity answer; LUCID keeps nothing
   new on the device or in the account.
   Every account here is synthetic (SYNTHETIC_ACCOUNT_PREFIX).
   ════════════════════════════════════════════════════════════════ */

const ID = accountId("lucid");
const AT = "2026-11-25T18:31:00+05:30";
const PLANNING = { availability: {}, estimates: {} };
const state = () => useChronicle.getState();

function freshAccount(): ChronicleData {
  return createAccountTemplate({ name: "New student", targetExam: "UPSC CSE 2027", examDate: "2027-05-30", attemptNumber: 1, optionalSubject: "", dailyHourTarget: 8, habits: [] } as never, new Date("2026-11-20T09:00:00+05:30"));
}

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
});

const propose = (text: string, d: ChronicleData) => new EchoOrchestrator().propose(request(text, { account: ID, permissions: ALL_PERMISSIONS }), snapshotOf(d, ID));
const journalParams = (p: ActionProposal) => (p.params?.action === "journal.day.apply" ? p.params : null);
const num = (p: ActionProposal) => (p.proposed?.kind === "number" ? p.proposed.value : null);

/* ── LU: the guided flows are words for Echo's own review ──── */

/**
 * The one topic in the starting syllabus Echo's reading doesn't take as a topic: "Editorials" (Current Affairs) is also a
 * word for current affairs reading (lexicon.ts), so the review asks which topic. Listed here, and in docs/continuity/
 * FINAL-REPORT.md's limitations, rather than skipped quietly.
 */
const UNREAD_TOPICS = new Set(["Editorials"]);

test("LU01 on a new account, every sentence “Record my day” can make is read as exactly that record", async () => {
  const d = freshAccount();
  assert.ok(d.subjects.length >= 5, "the starting syllabus");
  const names = d.subjects.map((s) => s.name);
  let topics = 0;
  for (const s of d.subjects) {
    const subject = spokenName(s.name, names);
    for (const minutes of [30, 45, 60, 90, 120, 180]) {
      for (const day of ["today", "yesterday"] as const) {
        const text = recordSentence({ what: "study", subject, minutes, day });
        const r = await propose(text, d);
        assert.equal(r.proposals.length, 1, `${text}: one change`);
        const [p] = r.proposals;
        assert.deepEqual([p.fieldId, p.state, p.operation, num(p), journalParams(p)?.studyMinutes?.subjectId, p.effectiveDate], ["journal.study.minutes", "valid", "create", minutes, s.id, day === "today" ? ECHO_TODAY : ECHO_YESTERDAY], text);
      }
    }
    for (const t of s.topics) {
      const text = recordSentence({ what: "topic", subject, topic: spokenName(t.name, s.topics.map((x) => x.name)), day: "today" });
      const r = await propose(text, d);
      if (UNREAD_TOPICS.has(t.name)) {
        assert.ok(r.proposals.every((p) => p.state !== "valid"), `${text}: asked, never guessed`);
        continue;
      }
      topics++;
      assert.equal(r.proposals.length, 1, `${text}: one change`);
      assert.deepEqual([r.proposals[0].fieldId, r.proposals[0].state, journalParams(r.proposals[0])?.topic?.topicId], ["journal.completedTopics", "valid", t.id], text);
    }
  }
  assert.ok(topics >= 90, `${topics} topics`);
  assert.equal(spokenName("Ethics (GS4)", names), "Ethics");
  assert.equal(spokenName("History (Optional)", ["History (Optional)", "History"]), "History (Optional)", "kept whole when the short name is another subject's");
  assert.equal(durationWords(90), "90 minutes");
  assert.equal(durationWords(60), "1 hour");
});

test("LU02 on a lived-in account, each is the record it says, or one clear question; a revision is the queue's own item", async () => {
  const d = data();
  const names = d.subjects.map((s) => s.name);
  for (const s of d.subjects) {
    const text = recordSentence({ what: "study", subject: spokenName(s.name, names), minutes: 60, day: "today" });
    const r = await propose(text, d);
    assert.equal(r.proposals.length, 1, `${text}: one change`);
    const [p] = r.proposals;
    assert.equal(p.fieldId, "journal.study.minutes", text);
    // Time already recorded for it today: Echo asks whether to add or make it the total, as it does for typed words.
    const ok = (p.state === "valid" && journalParams(p)?.studyMinutes?.subjectId === s.id) || (p.state === "ambiguous" && p.reasons.includes("ambiguous_add_or_set") && p.options.length === 2) || (p.state === "noop" && p.reasons.includes("already_recorded"));
    assert.ok(ok, `${text}: ${p.state} ${p.reasons}`);
  }
  for (const s of d.subjects) {
    // The panel offers the topics in progress, then those not started.
    for (const t of [...s.topics.filter((x) => x.status === "learning"), ...s.topics.filter((x) => x.status === "untouched")]) {
      if (UNREAD_TOPICS.has(t.name)) continue;
      const text = recordSentence({ what: "topic", subject: spokenName(s.name, names), topic: spokenName(t.name, s.topics.map((x) => x.name)), day: "today" });
      const [p, ...more] = (await propose(text, d)).proposals;
      assert.ok(p && !more.length && p.fieldId === "journal.completedTopics" && (p.state === "valid" || p.state === "noop"), `${text}: ${p?.fieldId} ${p?.state} ${p?.reasons}`);
      if (p.state === "valid") assert.equal(journalParams(p)?.topic?.topicId, t.id, text);
    }
  }
  const queue = [...d.revisions].sort((a, b) => a.nextDue.localeCompare(b.nextDue));
  assert.ok(queue.length >= 3, "a revision queue");
  for (const q of queue) {
    const text = recordSentence({ what: "revision", topic: q.topic, day: "today" });
    const [p] = (await propose(text, d)).proposals;
    // A topic not due yet: Echo asks whether it was an extra revision or the next one done early (two choices), as for typed words.
    const asked = (p?.state === "needs_info" && p.reasons.includes("revision_not_due") && p.options.length === 2) || (p?.state === "ambiguous" && p.options.length > 0);
    assert.ok(p && p.fieldId === "journal.revisionSessions" && (p.state === "valid" || p.state === "noop" || asked), `${text}: ${p?.fieldId} ${p?.state} ${p?.reasons}`);
    if (p.state === "valid") assert.equal(journalParams(p)?.revision?.revisionItemId, q.id, `${text}: the queue's own item`);
  }
});

/** Where words go, in EchoController.interpret's order (as tests/nexus-discover.test.ts routes them). */
function routeOf(text: string, d: AwarenessData): "conversation" | "planning" | "question" | "pipeline" {
  const subjects = d.subjects.map((s) => ({ id: s.id, name: s.name }));
  if (readConversation(text, ECHO_TODAY, subjects, null)) return "conversation";
  const planning = readPlanningWords(text, ECHO_TODAY, subjects);
  if (planning && planning.kind !== "foresight") return "planning";
  if (planning || answerQuestion(text, d, ECHO_TODAY, { health: true }, { planning: PLANNING })) return "question";
  return "pipeline";
}

test("LU03 “More things Echo can do” reaches every module Echo can save, except those it never suggests (said why)", async () => {
  const d = data();
  const aware = d as unknown as AwarenessData;
  const cats = discoverCatalogue(exampleNames(aware, ECHO_TODAY));
  const reached = new Set<string>();
  for (const c of cats) {
    for (const ex of c.examples) {
      const to = routeOf(ex.text, aware);
      // A plan saves to the Roadmap and the revision schedule; a goal's new target to the goal; a correction to the journal.
      if (to === "planning") ["roadmap", "revision"].forEach((m) => reached.add(m));
      if (to === "conversation" && ex.kind === "change") reached.add("goals");
      if (to === "conversation" && ex.kind === "correct") reached.add("journal");
      if (to !== "pipeline") continue;
      for (const p of (await propose(ex.text, d)).proposals) {
        const f = FIELD_REGISTRY.find((x) => x.id === p.fieldId);
        if (f) reached.add(f.module);
      }
    }
  }
  const saveable = new Set<string>(FIELD_REGISTRY.filter((f) => f.echo.production).map((f) => f.module));
  // Not suggested, on purpose: the Personal Diary is private (Echo needs its own permission and never offers it);
  // weekly and monthly reviews are reflections written on their page; personal words are learnt from a review, never asked for.
  const NEVER_SUGGESTED = new Set(["diary", "reviews", "profile"]);
  const missing = [...saveable].filter((m) => !reached.has(m) && !NEVER_SUGGESTED.has(m));
  assert.deepEqual(missing, [], `modules Discover never reaches: ${missing.join(", ")}`);
  for (const m of NEVER_SUGGESTED) assert.ok(saveable.has(m), `${m} is still a module Echo can save (the exclusion means something)`);
});

test("LU04 the four starting actions, Discover's ways in and the contextual entries save nothing by themselves", () => {
  const cats = discoverCatalogue(exampleNames(freshAccount() as unknown as AwarenessData, ECHO_TODAY));
  const actions = [...SHORTCUTS.map((s) => s.action), ...cats.flatMap((c) => c.guided)];
  // None of them is a write: each opens a view, asks, or prepares words (compose) that are never sent by themselves.
  const WRITES = new Set(["resolve"]);
  for (const a of actions) assert.ok(!WRITES.has(a.kind), `${a.id}: ${a.kind}`);
  assert.ok(actions.every((a) => a.kind !== "compose" || !/[.!?]$/.test(a.text ?? "")), "words to finish, not a sentence to send");
  assert.equal(new Set(actions.map((a) => a.id)).size, actions.length, "each action once");
});

/* ── A: one calculation per figure ─────────────────────────── */

const awarenessOf = (src: ContinuitySource): AwarenessData => ({ ...src, reflections: [] }) as unknown as AwarenessData;
const ask = (q: string, src: ContinuitySource) => answerQuestion(q, awarenessOf(src), TODAY, { health: false }, { planning: PLANNING });

const LIVED = (): ContinuitySource =>
  source({
    journal: [study("2026-11-20", [["polity", 4]]), study("2026-11-23", [["polity", 2]]), study(YESTERDAY, [["history", 1.5], ["polity", 1]], { completedTopics: [{ id: "c1", name: "Parliament", subjectId: "polity", topicId: "p2" }] }), study(TODAY, [["geography", 0.5]])],
    revisions: [rev("r-fr", "polity", "p1", "Fundamental Rights", "2026-11-22"), rev("r-1857", "history", "h1", "Revolt of 1857", TODAY), rev("r-parl", "polity", "p2", "Parliament", "2026-11-28"), rev("r-gone", "polity", "p-removed", "A removed topic", "2026-11-20")],
    plans: [weekPlan([item("i-today", "Mock answer writing", { targetDate: TODAY }), item("i-open", "Read the Economic Survey", { priority: "High" })])],
    goals: [goal({ id: "g-hours", title: "Study 40 hours this week", metric: "studyHours", target: 40 })],
  });

test("A01 revision due: the home, “See my progress”, the Learning Map and the answer count the same topics", () => {
  const src = LIVED();
  const ctx = ctxOf(src);
  const b = dailyBriefing(ctx);
  const l = learningSummary(ctx);
  const a = ask("Which topics are due for revision?", src)!;
  assert.deepEqual([b.important.revisionDue, b.important.revisionOverdue], [2, 1]);
  assert.deepEqual([l.totals.due, l.totals.overdue], [2, 1], "the progress view's and the map's figure");
  assert.equal(a.kind, "revisionDue");
  assert.match(a.headline, /^2 topics are due for revision, 1 of them overdue\./);
  assert.equal(l.unlinkedRevisions, 1, "the item for a removed topic is kept, and not counted");
});

test("A02 this week's study: “See my progress” shows the answer to “How much have I studied this week?” itself", () => {
  const src = LIVED();
  const p = progressAnswers(awarenessOf(src), TODAY, { health: false });
  const a = ask("How much have I studied this week?", src)!;
  assert.deepEqual(p.week, a);
  assert.equal(p.week.figure?.value, "5", "2 + 2.5 + 0.5 hours since Monday; last Friday's 4 hours are last week's");
  assert.equal(dailyBriefing(ctxOf(src)).today?.hours, 0.5, "today so far");
});

test("A03 goals: the progress view's sentence is the goals answer, and every goal figure is the Goals Engine's", () => {
  const src = LIVED();
  const ctx = ctxOf(src);
  const p = progressAnswers(awarenessOf(src), TODAY, { health: false });
  assert.deepEqual(p.goals, ask("Which goals are falling behind?", src));
  const engine = goalProgress(ctx);
  assert.equal(engine[0].current, 5, "5 of 40 hours, from the journal");
  assert.equal(dailyBriefing(ctx).important.goalsBehind, engine.filter((g) => g.health === "behind" || g.health === "atRisk").length);
  assert.match(p.goals.items[0].detail ?? "", /^5 of 40 /);
});

test("A04 syllabus completed: the progress view, the Learning Map and the answer are one summary", () => {
  const src = LIVED();
  const ctx = ctxOf(src);
  const l = learningSummary(ctx);
  assert.equal(l, learningSummary(ctx), "worked out once for the same records");
  assert.deepEqual([l.totals.completed, l.totals.eligible], [1, 8]);
  const a = ask("How many topics have I completed?", src)!;
  assert.ok(a.kind === "completed" || a.kind === "topics", a.kind);
  if (a.kind === "completed") assert.match(a.headline, /\b1\b/);
});

test("A05 the next step: the home's first recommendation is the one “What should I focus on next?” leads with", () => {
  const src = LIVED();
  const b = dailyBriefing(ctxOf(src));
  const a = ask("What should I focus on next?", src)!;
  assert.equal(a.kind, "next");
  assert.equal(a.recommendation?.id, b.primary?.id);
});

test("A06 a goal's arithmetic: the planner and “Can I reach my goal?” use the same workload, so they say the same", () => {
  const src = LIVED();
  const ctx = ctxOf(src);
  const availability = { perDay: 180, today: 120 };
  const plan = buildPlan(ctx, { purpose: "goal", goalId: "g-hours" }, { availability, estimates: { revision: 30, topic: 60, items: { "i-today": 45, "i-open": 60 } } });
  const base = scenarioBase(ctx, { goalId: "g-hours" }, { revision: 30, topic: 60 })!;
  const actual = runScenario(base, availability, {}, false);
  const w1 = plan.goal!.workload;
  const w2 = actual.workload;
  assert.deepEqual([w1.target, w1.verified, w1.capacity.minutes, w1.shortfall, w1.status, w1.eligibleDays], [w2.target, w2.verified, w2.capacity.minutes, w2.shortfall, w2.status, w2.eligibleDays]);
});

/* ── D: beside the Dashboard, on identical records ─────────── */

function dashboard(src: ContinuitySource) {
  const { journal, revisions, plans, goals, subjects, mocks, books, currentAffairs, mistakes, lifeLog } = src;
  const studyM = studyModel(journal, mocks, revisions, TODAY, 8);
  const revision = revisionModel(revisions, TODAY);
  const plan = planModel(plans, TODAY, 1);
  const goalData: GoalData = { journal, subjects, mocks, revisions, books, currentAffairs, reflections: [], mistakes, lifeLog, plans };
  const goalsM = goalsModel(goals, goalData, TODAY);
  const habits = habitsModel([], []);
  const facts: NextStepFacts = {
    today: TODAY,
    phase: "afternoon",
    stage: homeStage({ study: studyM, plan, goals: goalsM, habits: [], revisions: revisions.length }),
    study: studyM,
    revision,
    plan,
    goals: goalsM,
    habits,
    life: lifeModel([], journal, TODAY, {} as never),
    review: reviewModel([], journal, TODAY),
    coach: [],
    coachIds: new Set(),
    can: () => true,
    putOff: {},
  };
  return { study: studyM, revision, goals: goalsM, steps: nextSteps(facts) };
}

test("D01 the same records: today's hours, the goals' figures and revision agree; the Dashboard also counts a removed topic's item", () => {
  const src = LIVED();
  const ctx = ctxOf(src);
  const dash = dashboard(src);
  const b = dailyBriefing(ctx);
  assert.equal(dash.study.todayHours, b.today?.hours, "today's hours");
  assert.deepEqual(
    dash.goals.active.map((g) => [g.goal.id, g.current, g.target, g.health]),
    goalProgress(ctx).filter((g) => g.target != null).map((g) => [g.goal.id, g.current, g.target, g.health]),
    "one Goals Engine",
  );
  // The one difference in the counts: an item whose topic is no longer in the syllabus. Echo keeps it out of "due".
  const unlinkedDue = revisionWorkload(ctx).unlinked.filter((r) => r.nextDue <= TODAY).length;
  assert.equal(unlinkedDue, 1);
  assert.equal(dash.revision.due, b.important.revisionDue + unlinkedDue);
  // Without it, the two agree exactly.
  const linked = { ...src, revisions: src.revisions.filter((r) => r.id !== "r-gone") };
  assert.equal(dashboard(linked).revision.due, dailyBriefing(ctxOf(linked)).important.revisionDue);
  assert.equal(dashboard(linked).revision.overdue, dailyBriefing(ctxOf(linked)).important.revisionOverdue);
});

test("D02 the first step: both lead with the overdue revision; the Dashboard's ranks and ids are its own (the dependent PR maps them)", () => {
  const src = LIVED();
  const b = dailyBriefing(ctxOf(src));
  const dash = dashboard(src);
  assert.equal(b.primary?.kind, "revision");
  assert.equal(dash.steps.primary?.area, "revision");
  // Different ids for the same situation: the coach's "revision:overdue", Home's "revision-due", Echo's own: documented, not hidden.
  assert.notEqual(dash.steps.primary?.id, b.primary?.id);
});

test("D03 a new account: both begin with recording, and neither claims a history", () => {
  const src = source();
  const b = dailyBriefing(ctxOf(src));
  const dash = dashboard(src);
  assert.equal(b.primary?.id, "begin-record");
  assert.equal(dash.steps.primary?.id, "first-entry");
  assert.deepEqual([b.last, b.today, b.isNew], [null, null, true]);
});

/* ── DG: Data Guardian ──────────────────────────────────────── */

test("DG01 only synthetic, non-production accounts here, and Data Guardian refuses a synthetic backup for production recovery", () => {
  assert.ok(ID.startsWith(SYNTHETIC_ACCOUNT_PREFIX));
  assert.ok(accountId("nexus-discover").startsWith(SYNTHETIC_ACCOUNT_PREFIX));
  const manifest = { source: { label: "synthetic", table: "public.chronicle_state" } } as unknown as Manifest;
  const r = checkSource(manifest, "production");
  assert.equal(r.ok, false);
  assert.match((r as { error: string }).error, /test backup\. It can't be used for production recovery/);
});

const target = (): SyntheticTarget => ({ kind: "synthetic", accountId: ID, store: useChronicle, generation: () => 1 });

test("DG02 a backup round trip keeps every Continuity answer, and Echo's History, exactly", async () => {
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(data()) });
  // One save through Echo first, so there's a receipt in the account.
  const echo = new EchoOrchestrator();
  const proposed = await echo.propose(request("Today I studied Geography for 45 minutes", { account: ID, permissions: ALL_PERMISSIONS }), snapshotOf(state() as unknown as ChronicleData, ID));
  const valid = proposed.proposals.filter((p) => p.state === "valid");
  assert.equal(valid.length, 1);
  const approval = echo.approve(proposed, valid.map((p) => p.proposalId), AT);
  if ("refused" in approval) throw new Error(approval.refused);
  assert.equal((await echo.execute(proposed, approval, target(), { now: AT })).status, "applied");

  const read = () => {
    const s = state() as unknown as ChronicleData & AwarenessData;
    const ctx = ctxOf({ ...(s as unknown as ContinuitySource), coach: s.coach ?? { decisions: [], briefings: [] }, profile: { weekStart: 1, dailyHourTarget: 8, timezone: "Asia/Kolkata" } });
    const b = dailyBriefing(ctx);
    return {
      briefing: [b.primary?.id, b.others.map((r) => r.id), b.important, b.last?.date, b.today?.hours],
      learning: learningSummary(ctx).totals,
      progress: progressAnswers(s, TODAY, { health: false }),
      saves: echoSaves(s.profile.echo?.receipts, ctx.records),
      plan: buildPlan(ctx, { purpose: "today" }, { availability: { today: 120 }, estimates: { revision: 30 } }).allocation,
    };
  };
  const before = read();
  assert.ok(before.saves.length >= 1, "the save is in History");

  // The backup file as "Download my data" and a Data Guardian recovery write it; checked, then restored.
  const file = JSON.stringify({ app: "the-upsc-chronicle", schemaVersion: STORE_VERSION, account: { id: "0e000000-0000-4000-8000-000000000005" }, dataGuardian: { backupId: "20261202T020621953Z-a15782", snapshotVersion: 7 }, data: readCloudSnapshot() });
  const checked = checkRestoreFile(file, { accountId: "0e000000-0000-4000-8000-000000000005", appSchema: STORE_VERSION, knownKeys: SNAPSHOT_KEYS });
  assert.ok(checked.ok && checked.kind === "recovery", checked.ok ? checked.kind : checked.message);
  const restored = (JSON.parse(file) as { data: Partial<ChronicleData> }).data;
  useChronicle.setState({ ...blankChronicleState(), ...restored });
  assert.deepEqual(read(), before);
});

test("DG03 LUCID keeps nothing new: the backed-up keys are Phase 03's, and the planner's time and the open view live in memory only", () => {
  // As at Phase 03's head (9c97bb6): LUCID added no key.
  assert.deepEqual([...SNAPSHOT_KEYS].sort(), [
    "accomplished", "books", "coach", "currentAffairs", "exercise", "files", "goals", "habits", "journal", "lastSleepPrompt", "lifeLog", "milestones", "mistakes", "mocks",
    "notify", "notifyState", "plans", "profile", "reduceTransparency", "reflections", "reviews", "revisions", "selection", "sleep", "subjects", "themeMode", "topicLinks",
  ]);
  const snap = readCloudSnapshot() as Record<string, unknown>;
  for (const k of ["panel", "planning", "availability", "estimates", "lucid", "discover"]) assert.ok(!(k in snap), `${k} isn't backed up`);
});
