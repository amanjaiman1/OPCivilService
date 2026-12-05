/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — how long Echo's new reading of the records takes
   The home's greeting, suggestions and Discover examples, the answers to
   questions, a goal read from My Health, the connected-progress preview
   and the offer to connect a goal kept by hand: all pure functions over
   the account's records. This times each over the made-up accounts in
   dataset.ts, in Node on this machine, the same way compute-bench.ts
   does (median of 15 runs after one warm-up). A mid-range phone is
   roughly four times slower than a laptop core.

       npx tsx scripts/perf/nexus-bench.ts
   ════════════════════════════════════════════════════════════════ */

import { buildDataset, type DatasetName } from "./dataset";
import { answerQuestion, learningMemory, recommendations, type AwarenessData } from "../../src/lib/nexus/awareness";
import { discoverCatalogue, exampleNames, greetingOf, suggestionCards } from "../../src/lib/nexus/suggestions";
import { connectionOffer } from "../../src/lib/nexus/goal-connection";
import { computeGoalProgress, type GoalData } from "../../src/lib/goals";
import { progressFeedback, type ProgressState } from "../../src/lib/intent/impact";
import { toISODate } from "../../src/lib/utils";
import type { ChronicleData, Goal } from "../../src/lib/types";

function time(fn: () => unknown, rounds = 15): number {
  fn();
  const samples: number[] = [];
  for (let i = 0; i < rounds; i++) {
    const t = performance.now();
    fn();
    samples.push(performance.now() - t);
  }
  samples.sort((a, b) => a - b);
  return Math.round(samples[Math.floor(samples.length / 2)] * 100) / 100;
}

const now = new Date();
const today = toISODate(now);
const health = { health: true };
const QUESTIONS = [
  "How much have I studied this week?",
  "Which topics are due for revision?",
  "How far have I run this week?",
  "How are my goals going?",
  "What should I focus on next?",
];
const RUN_GOAL: Goal = { id: "bench-run", title: "Run 30 km this week", horizon: "Weekly", metric: "runKm", target: 30, status: "Active", createdOn: today, category: "Health" };
const BY_HAND: Goal = { id: "bench-hand", title: "Run 50 km this month", horizon: "Monthly", metric: "manual", target: 50, unit: "km", status: "Active", createdOn: today, category: "Health" };

const rows: Record<string, Record<string, number>> = {};
for (const name of ["typical", "heavy"] as DatasetName[]) {
  const data = buildDataset(name, now) as unknown as ChronicleData;
  const aware = data as unknown as AwarenessData;
  const goalData: GoalData = { journal: data.journal, subjects: data.subjects, mocks: data.mocks, revisions: data.revisions, books: data.books, currentAffairs: data.currentAffairs, reflections: data.reflections, mistakes: data.mistakes, lifeLog: data.lifeLog, plans: data.plans };
  const r: Record<string, number> = {};
  r["records"] = data.journal.length + data.lifeLog.length + data.revisions.length + data.goals.length + data.habits.length + data.mocks.length;
  r["home: greeting (learning memory)"] = time(() => greetingOf(learningMemory(aware, today, health)));
  r["home: up to 3 suggestions"] = time(() => suggestionCards(aware, today, health));
  r["home: Discover examples"] = time(() => discoverCatalogue(exampleNames(aware, today)));
  r["recommendations (Focus, 45 min)"] = time(() => recommendations(aware, today, health, 45));
  r[`answers: ${QUESTIONS.length} questions, each`] = Math.round((time(() => QUESTIONS.forEach((q) => answerQuestion(q, aware, today, health))) / QUESTIONS.length) * 100) / 100;
  r["goal from My Health (run km, a week)"] = time(() => computeGoalProgress(RUN_GOAL, goalData, today));
  // The connected-progress preview: every goal and habit measured before and after one more run today.
  const before = { ...data, goals: [...data.goals, RUN_GOAL] } as unknown as ProgressState;
  const day = data.lifeLog.find((e) => e.date === today);
  const after = { ...before, lifeLog: [...data.lifeLog.filter((e) => e.date !== today), { ...(day ?? { id: `life-${today}`, date: today }), runKm: (day?.runKm ?? 0) + 4 }] } as unknown as ProgressState;
  r["connected progress (all goals and habits)"] = time(() => progressFeedback(before, after, today, today, { max: 6 }));
  r["offer: connect a goal kept by hand"] = time(() => connectionOffer(BY_HAND, goalData, today, data.subjects.map((s) => ({ id: s.id, name: s.name }))));
  rows[name] = r;
}

const names = Object.keys(rows.typical);
console.log(`| Calculation | typical | heavy |`);
console.log(`| --- | ---: | ---: |`);
for (const n of names) console.log(`| ${n} | ${rows.typical[n]} | ${rows.heavy[n]} |`);
console.log(`\nTimes are medians in milliseconds (records: a count, not a time), Node ${process.version}, one core of this machine.`);
