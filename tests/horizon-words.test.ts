import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, useChronicle } from "@/lib/store";
import { readMinutes, readNumber, readPlanningWords } from "@/lib/continuity/plan-words";
import { answerQuestion, type AwarenessData } from "@/lib/nexus/awareness";
import type { Availability } from "@/lib/continuity/availability";
import type { Estimates } from "@/lib/continuity/work";
import { phase03Data, TODAY } from "./echo/fixtures";

/* ════════════════════════════════════════════════════════════════
   PROJECT HORIZON — words about the future (H23)
   Every planner request and Foresight question of the brief is read
   as planning, never as a record; records keep going to Echo's record
   pipeline; and the answers say what is recorded, what the student
   said and what is only supposed, with no projection shown as work
   done. Fixture: Wednesday 25 November 2026, a 40-hour weekly study
   goal with 7 h 30 min recorded.
   ════════════════════════════════════════════════════════════════ */

const TOMORROW = "2026-11-26";
beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(phase03Data()) });
});
const subjects = () => useChronicle.getState().subjects.map((s) => ({ id: s.id, name: s.name }));
const read = (t: string) => readPlanningWords(t, TODAY, subjects());
const answer = (t: string, availability: Availability, estimates: Estimates = {}) => answerQuestion(t, useChronicle.getState() as unknown as AwarenessData, TODAY, { health: false }, { planning: { availability, estimates } })!;

test("H23 the brief's planner requests open the planner, each for the right days and with the time said", () => {
  const plans: [string, unknown][] = [
    ["Plan my preparation today.", { purpose: "today" }],
    ["Make a plan for the rest of this week.", { purpose: "week" }],
    ["I have three hours available today.", { purpose: "today" }],
    ["Help me finish my remaining Polity topics.", { purpose: "subject", subjectId: "polity" }],
    ["I have an important revision tomorrow.", { purpose: "revisionDay", date: TOMORROW }],
    ["Adjust my remaining preparation plan.", { purpose: "adjust" }],
    ["How should I adjust my plan?", { purpose: "adjust" }],
    ["What can I realistically accomplish?", { purpose: "week" }],
    ["What can I realistically accomplish today?", { purpose: "today" }],
  ];
  for (const [t, ask] of plans) {
    const r = read(t);
    assert.ok(r && r.kind === "plan", t);
    assert.deepEqual(r.ask, ask, t);
  }
  const three = read("I have three hours available today.");
  assert.ok(three?.kind === "plan" && three.todayMinutes === 180 && three.perDayMinutes === undefined, "three hours, today, as time to plan with");
  const daily = read("I can study 2 hours a day");
  assert.ok(daily?.kind === "plan" && daily.ask.purpose === "week" && daily.perDayMinutes === 120);
});

test("H23 the brief's what-if questions are Foresight questions, each with its own target and inputs", () => {
  const cases: [string, string, unknown, unknown][] = [
    ["Can I still complete my weekly study goal?", "feasibility", {}, {}],
    ["Can I complete 120 topics in 60 days?", "custom", { custom: { kind: "topics", amount: 120, days: 60 } }, {}],
    ["What if I study six hours daily?", "whatIf", {}, { perDayMinutes: 360, uniform: true }],
    ["How many pages should I complete every day?", "pace", {}, {}],
    ["What if I miss tomorrow?", "whatIf", {}, { missed: [TOMORROW] }],
    ["Can I revise all my pending topics this week?", "revisions", { revisions: true }, {}],
    ["How much additional time would I need?", "extra", {}, {}],
    ["Can I maintain my target if I change my availability?", "explore", {}, {}],
    ["What happens if my availability changes?", "explore", {}, {}],
  ];
  for (const [t, question, ask, params] of cases) {
    const r = read(t);
    assert.ok(r && r.kind === "foresight", t);
    assert.deepEqual([r.question, r.ask, r.params], [question, ask, params], t);
  }
});

test("H23 coming back is asked for in words, and study done without recording it is recognised as such", () => {
  const comeback = (t: string) => {
    const r = read(t);
    return r?.kind === "comeback" ? { unrecorded: r.unrecorded } : r;
  };
  for (const t of ["Help me get back on track", "How can I get back on track?", "I'm back", "Make me a recovery plan"]) assert.deepEqual(comeback(t), { unrecorded: false }, t);
  for (const t of ["I studied yesterday but didn't record it", "I studied offline and forgot to log it"]) assert.deepEqual(comeback(t), { unrecorded: true }, t);
  // The day the words name goes with them, for the sentence Echo starts; none is guessed.
  const named = (t: string) => {
    const r = read(t);
    return r?.kind === "comeback" ? (r.day ?? null) : undefined;
  };
  assert.deepEqual([named("I studied yesterday but didn't record it"), named("I studied today but didn't log it"), named("I studied offline and forgot to log it")], ["2026-11-24", TODAY, null]);
});

test("H23 records stay records: past study, a Roadmap plan to create and NEXUS's next question go on as before", () => {
  for (const t of [
    "Today I studied Polity for 2 hours",
    "I revised Federalism",
    "Yesterday I studied Modern History for three hours",
    "I have studied three hours today",
    "Create a weekly plan for this week",
    "Add Revise Parliament to this week's Roadmap",
    "What should I study next? I have 45 minutes",
    "What did I study yesterday?",
  ])
    assert.equal(read(t), null, t);
});

test("H23 time and numbers are read exactly, in words or digits", () => {
  for (const [t, m] of [
    ["three hours", 180],
    ["2.5 hrs", 150],
    ["an hour and a half", 90],
    ["90 minutes", 90],
    ["2 hours 30 minutes", 150],
    ["half an hour", 30],
    ["forty five minutes", 45],
  ] as const)
    assert.equal(readMinutes(t), m, t);
  assert.deepEqual([readNumber("one hundred and twenty"), readNumber("a hundred"), readNumber("sixty"), readNumber("many")], [120, 100, 60, null]);
});

test("H23 the answers keep recorded, said and supposed apart, and never show a projection as the large figure", () => {
  const before = JSON.stringify(useChronicle.getState());
  // No time given: what's left is known, a shortfall is not.
  const unknown = answer("Can I still complete my weekly study goal?", {});
  assert.equal(unknown.kind, "scenario");
  assert.deepEqual(unknown.figure, { value: "32 h 30 min", unit: "to go" });
  assert.match(unknown.headline, /no time given yet/);
  assert.equal(unknown.actions?.[0].label, "Give Echo your time");
  // Four hours a day: short, said exactly, with what is recorded and what the student said.
  const short = answer("Can I still complete my weekly study goal?", { perDay: 240 });
  assert.deepEqual(short.figure, { value: "12 h 30 min", unit: "short" });
  assert.match(short.headline, /^12 h 30 min short of 40 h for “Prelims study hours”: 7 h 30 min recorded and 20 h of time to come\./);
  assert.match(short.note ?? "", /Recorded: 7 h 30 min so far, as Short Term Goals measures it/);
  assert.match(short.note ?? "", /You said: 4 h on each day\./);
  // A target said outright: yes or no first, at the student's own time for a topic.
  assert.match(answer("Can I complete 120 topics in 60 days?", { perDay: 240 }, { topic: 60 }).headline, /^Yes: 120 topics in 60 days needs 2 topics a day over 60 days, and your time holds 240 topics at 1 h each\./);
  assert.match(answer("Can I complete 120 topics in 60 days?", { perDay: 60 }, { topic: 60 }).headline, /^Not with the time you gave: .*60 topics short\./);
  assert.match(answer("Can I complete 120 topics in 60 days?", { perDay: 60 }).headline, /How long a topic takes you decides whether it fits your time\./);
  // A day marked unavailable is said as such: 59 of the 60 days.
  assert.match(answer("Can I complete 120 topics in 60 days?", { perDay: 240, off: [TOMORROW] }, { topic: 60 }).headline, /over 59 of the 60 days \(the others have no time\)/);
  // A what-if is said to be one, with its inputs in plain words; day names keep their capitals.
  const miss = answer("What if I miss tomorrow?", { perDay: 240 });
  assert.match(miss.headline, /^If you miss Thu 26 Nov: 16 h 30 min short of 40 h/);
  assert.match(miss.note ?? "", /^A what-if: .*not saved and not a plan\./);
  assert.match(answer("What if I study six hours daily?", { perDay: 240 }).headline, /^If you study 6 h on each day: 2 h 30 min short of 40 h/);
  assert.match(answer("How much additional time would I need?", { perDay: 240 }).headline, /^12 h 30 min more: 2 h 30 min more on each of the 5 days\./);
  assert.match(answer("How many pages should I complete every day?", { perDay: 240 }).headline, /^80 pages a day over 6 days: 480 pages to go for “Spectrum pages”\./);
  assert.equal(JSON.stringify(useChronicle.getState()), before, "answering writes nothing");
});
