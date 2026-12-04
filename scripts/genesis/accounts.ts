/* ════════════════════════════════════════════════════════════════
   PROJECT GENESIS — made-up accounts for the Home evidence and tests
   Every account here is synthetic and built in this file (or by the
   demo's sample, src/lib/demo/sample-chronicle.ts). Nothing comes from a
   real account. Dates are relative to `now`, so the states always look
   current, and the morning sleep question is answered so nothing stands
   in front of Home.

   - fresh:       a new account straight out of setup (the three starting
                  habits setup chooses for you), nothing recorded.
   - empty:       the same with no habits at all.
   - partial:     a few days of recorded study, nothing else set up.
   - established: the interactive demo's sample (about five months).
   - heavy:       two years of daily records (scripts/perf/dataset.ts).
   ════════════════════════════════════════════════════════════════ */

import { createAccountTemplate, defaultSetup, DEFAULT_HABIT_IDS } from "../../src/lib/seed";
import { buildSampleChronicle } from "../../src/lib/demo/sample-chronicle";
import { buildDataset } from "../perf/dataset";
import { sleepDayKey, toISODate } from "../../src/lib/utils";
import { reviewPeriods } from "../../src/lib/review-builder";
import type { ChronicleData, JournalEntry, Profile } from "../../src/lib/types";

export type AccountKind = "fresh" | "empty" | "partial" | "established" | "heavy" | "calm";

export type Snapshot = ChronicleData & { themeMode?: string; lastSleepPrompt?: string; reduceTransparency?: boolean };

const daysAgo = (now: Date, n: number) => {
  const d = new Date(now);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return toISODate(d);
};

function entry(date: string, blocks: [string, number][], mood = 4): JournalEntry {
  const totalHours = Math.round(blocks.reduce((a, [, h]) => a + h, 0) * 10) / 10;
  return {
    id: `genesis-${date}`,
    date,
    blocks: blocks.map(([subjectId, hours]) => ({ subjectId, hours })),
    totalHours,
    mood,
    energy: 3,
    motivation: 4,
    focus: 4,
    highlights: "A synthetic day for the GENESIS evidence.",
  };
}

/** A fresh account as setup leaves it, for `name`, with its own options. */
function fresh(name: string, now: Date, { habits = DEFAULT_HABIT_IDS, profile = {} as Partial<Profile> } = {}): Snapshot {
  const setup = { ...defaultSetup(now), name, habits, timezone: "Asia/Kolkata" };
  const data = createAccountTemplate(setup, now);
  return { ...data, profile: { ...data.profile, ...profile }, lastSleepPrompt: sleepDayKey(now) };
}

export interface AccountOptions {
  name?: string;
  themeMode?: string;
  reduceTransparency?: boolean;
  profile?: Partial<Profile>;
  /** Leave the morning sleep question unanswered, so the check-in stands before Home. */
  sleepPrompt?: boolean;
  /** A last change to the records, given the day's ISO date helper. */
  mutate?: (data: Snapshot, day: (n: number) => string) => void;
}

export function buildAccount(kind: AccountKind, now: Date = new Date(), opts: AccountOptions = {}): Snapshot {
  const name = opts.name ?? "Meera Iyer";
  let data: Snapshot;
  if (kind === "fresh") data = fresh(name, now, { profile: opts.profile });
  else if (kind === "empty") data = fresh(name, now, { habits: [], profile: opts.profile });
  else if (kind === "partial") {
    data = fresh(name, now, { habits: [], profile: { startDate: daysAgo(now, 6), ...opts.profile } });
    data.journal = [
      entry(daysAgo(now, 3), [["polity", 2.5], ["economy", 1.5]]),
      entry(daysAgo(now, 2), [["modern-history", 3]]),
      entry(daysAgo(now, 1), [["polity", 2], ["geography", 2]], 5),
    ];
  } else if (kind === "calm") {
    // Eight days recorded, today's target met, last night's sleep written down, and nothing else
    // asked of the day (no syllabus, queue, plan, goal or habit): Home has nothing to suggest.
    data = fresh(name, now, { habits: [], profile: { startDate: daysAgo(now, 20), dailyHourTarget: 6, ...opts.profile } });
    data.subjects = [];
    data.topicLinks = [];
    data.journal = Array.from({ length: 8 }, (_, i) => entry(daysAgo(now, i), [["polity", 6]]));
    data.lifeLog = [{ id: `life-${daysAgo(now, 0)}`, date: daysAgo(now, 0), bedtime: "23:00", wakeTime: "06:30", sleepHours: 7.5 }];
    // Last week already reviewed.
    const last = reviewPeriods("Weekly", daysAgo(now, 0), 2)[1];
    data.reviews = [{ id: "review-last-week", type: "Weekly", periodLabel: last.periodLabel, startDate: last.startDate, endDate: last.endDate, status: "completed", completedAt: now.toISOString() }];
  } else {
    const sample = kind === "heavy" ? buildDataset("heavy", now) : buildSampleChronicle(now);
    data = { ...sample, profile: { ...sample.profile, name, ...opts.profile }, lastSleepPrompt: sleepDayKey(now) };
  }
  if (opts.themeMode) data.themeMode = opts.themeMode;
  if (opts.reduceTransparency !== undefined) data.reduceTransparency = opts.reduceTransparency;
  if (opts.sleepPrompt) delete data.lastSleepPrompt;
  opts.mutate?.(data, (n) => daysAgo(now, -n));
  return data;
}
