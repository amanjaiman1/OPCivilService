/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — npm run continuity:bench
   How long the briefing and the Learning Map take to work out: after a
   change (new arrays, as the store makes them) and when nothing changed
   (a re-render on a keystroke), on the demo's sample and on a heavy
   synthetic account. Offline, made-up records only.
   ════════════════════════════════════════════════════════════════ */

import { buildContext, dailyBriefing, learningSummary, type ContinuitySource } from "../src/lib/continuity";
import { buildSampleChronicle } from "../src/lib/demo/sample-chronicle";
import { addDays } from "../src/lib/roadmap";
import type { Goal, JournalEntry, RevisionItem, RoadmapPlan, Subject } from "../src/lib/types";

const TODAY = "2026-11-25";

function heavy(): ContinuitySource {
  const statuses = ["untouched", "learning", "revised", "mastered"] as const;
  const subjects: Subject[] = Array.from({ length: 20 }, (_, s) => ({
    id: `s${s}`,
    name: `Subject ${s}`,
    paper: "GS1",
    topics: Array.from({ length: 50 }, (_, t) => ({ id: `s${s}-t${t}`, name: `Topic ${s}.${t}`, status: statuses[(s + t) % 4], confidence: 40, revisionCount: t % 3 })),
  }));
  const journal: JournalEntry[] = Array.from({ length: 730 }, (_, i) => {
    const s = i % 20;
    return {
      id: `j${i}`,
      date: addDays(TODAY, -i),
      blocks: [
        { subjectId: `s${s}`, hours: 3 },
        { subjectId: `s${(s + 7) % 20}`, hours: 2 },
      ],
      totalHours: 5,
      mood: 3,
      energy: 3,
      motivation: 3,
      focus: 3,
      completedTopics: [{ id: `c${i}`, name: `Topic ${s}.${i % 50}`, subjectId: `s${s}`, topicId: `s${s}-t${i % 50}` }],
      revisionSessions: i % 3 ? [] : [{ topic: `Topic ${s}.${(i + 5) % 50}`, subjectId: `s${s}`, recalled: i % 2 === 0 }],
    };
  });
  const revisions: RevisionItem[] = Array.from({ length: 600 }, (_, i) => ({
    id: `r${i}`,
    subjectId: `s${i % 20}`,
    topicId: `s${i % 20}-t${i % 50}`,
    topic: `Topic ${i % 20}.${i % 50}`,
    addedOn: "2026-01-01",
    nextDue: addDays(TODAY, (i % 40) - 20),
    intervalDays: 7,
    repetitions: 2,
    confidence: 3,
    passes: [addDays(TODAY, -(i % 90) - 7), addDays(TODAY, -(i % 90))],
  }));
  const plans: RoadmapPlan[] = Array.from({ length: 52 }, (_, w) => ({
    id: `w${w}`,
    level: "week",
    start: addDays("2026-11-23", -7 * w),
    end: addDays("2026-11-29", -7 * w),
    items: Array.from({ length: 8 }, (_, k) => ({
      id: `w${w}-i${k}`,
      kind: "activity" as const,
      title: `Plan item ${k}`,
      status: k % 3 ? ("notStarted" as const) : ("completed" as const),
      targetDate: addDays("2026-11-23", -7 * w + (k % 7)),
      subjectId: `s${k}`,
      createdAt: "2026-01-01T00:00:00Z",
      ...(k % 3 ? {} : { completedOn: addDays("2026-11-23", -7 * w + (k % 7)) }),
    })),
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  }));
  const goals: Goal[] = Array.from({ length: 12 }, (_, g) => ({ id: `g${g}`, title: `Goal ${g}`, horizon: "Weekly", metric: g % 2 ? "studyHours" : "topicsCompleted", target: 30, status: "Active", createdOn: "2026-11-01" }));
  return { journal, subjects, revisions, plans, goals, habits: [], mocks: [], books: [], currentAffairs: [], mistakes: [], lifeLog: [], profile: { weekStart: 1, dailyHourTarget: 8 }, coach: { decisions: [], briefings: [] } };
}

function measure(name: string, base: ContinuitySource) {
  const ctxOf = (source: ContinuitySource, accountId: string) => buildContext({ accountId, mode: "cloud", hydrated: true, today: TODAY, permissions: { health: false }, source });
  const changed: number[] = [];
  for (let i = 0; i < 12; i++) {
    // A change: the store hands over new arrays.
    const source = { ...base, journal: [...base.journal], subjects: [...base.subjects], revisions: [...base.revisions], plans: [...base.plans], goals: [...base.goals] };
    const t = performance.now();
    const ctx = ctxOf(source, `a${i}`);
    dailyBriefing(ctx);
    learningSummary(ctx);
    changed.push(performance.now() - t);
  }
  const warm = ctxOf(base, "a");
  dailyBriefing(warm);
  learningSummary(warm);
  const t = performance.now();
  for (let i = 0; i < 1000; i++) {
    const ctx = ctxOf(base, "a");
    dailyBriefing(ctx);
    learningSummary(ctx);
  }
  const unchanged = (performance.now() - t) / 1000;
  const sorted = changed.slice(2).sort((a, b) => a - b);
  const topics = base.subjects.reduce((n, s) => n + s.topics.length, 0);
  console.log(`${name}: ${base.journal.length} journal days, ${topics} topics, ${base.revisions.length} revision items, ${base.plans.length} plans, ${base.goals.length} goals`);
  console.log(`  after a change: median ${sorted[Math.floor(sorted.length / 2)].toFixed(1)} ms, slowest ${sorted[sorted.length - 1].toFixed(1)} ms`);
  console.log(`  nothing changed: ${(unchanged * 1000).toFixed(0)} µs`);
}

measure("demo sample", buildSampleChronicle(new Date(`${TODAY}T09:00:00`)) as unknown as ContinuitySource);
measure("heavy synthetic account", heavy());
