import type { ISODate, JournalEntry } from "../types";
import type { DistractionCategory, FocusMode, FocusRecord } from "./types";
import { DISTRACTION_CATEGORIES, FOCUS_MODES } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT FOCUS — Focus insights
   Counted from the account's finished sessions and nothing else: no
   scores, no guesses about attention. Every figure is timer-measured
   focus ("Focus time"), kept apart from the study the Daily Journal
   records ("Journal study"), which also holds what was written in by
   hand. The two are shown side by side and never added together.
   ════════════════════════════════════════════════════════════════ */

const MIN = 60_000;

export interface FocusInsights {
  /** Timer-measured focus, completed sessions, on `today` (by the days each session covered). */
  todayMin: number;
  /** The same over the week `weekDays` lists. */
  weekMin: number;
  sessions: number;
  /** Mean focus of a completed session in the window, minutes; null with none. */
  averageMin: number | null;
  bySubject: { subjectId: string | null; minutes: number }[];
  /** Completed sessions by their focus length. */
  distribution: { label: string; count: number }[];
  /** Focus per day of the window, oldest first. */
  trend: { date: ISODate; minutes: number }[];
  focusMin: number;
  breakMin: number;
  distractions: { category: DistractionCategory | "unspecified"; count: number }[];
  /** Countdown and deep-work sessions: what was planned against what was focused. */
  planned: { plannedMin: number; focusedMin: number; sessions: number };
  /** Completed sessions not in the journal (not yet credited, or set aside). */
  uncreditedMin: number;
  /** Credited focus in the window, minutes, as the credits left it. */
  creditedMin: number;
  /** The Daily Journal's recorded study over the same days, minutes: the record of study time. */
  journalMin: number;
  byMode: Record<FocusMode, number>;
}

const BUCKETS: { label: string; upTo: number }[] = [
  { label: "Under 15 min", upTo: 15 },
  { label: "15–30 min", upTo: 30 },
  { label: "30–60 min", upTo: 60 },
  { label: "60–90 min", upTo: 90 },
  { label: "90 min or more", upTo: Infinity },
];

const credited = (r: FocusRecord) => ["applied", "synced", "verified", "conflicted"].includes(r.credit.status);

/** Insights over `days` (ISO dates, oldest first), with `today` among them. */
export function focusInsights(records: readonly FocusRecord[], journal: readonly JournalEntry[], days: readonly ISODate[], today: ISODate): FocusInsights {
  const inWindow = new Set(days);
  const completed = records.filter((r) => r.outcome === "completed" && r.days.some((d) => inWindow.has(d.date)));
  const perDay = new Map<ISODate, number>(days.map((d) => [d, 0]));
  const subjects = new Map<string | null, number>();
  const byMode = Object.fromEntries(FOCUS_MODES.map((m) => [m, 0])) as Record<FocusMode, number>;
  const distractions = new Map<DistractionCategory | "unspecified", number>();
  let focusMs = 0;
  let breakMs = 0;
  let uncreditedMs = 0;
  let creditedMin = 0;
  const planned = { plannedMin: 0, focusedMin: 0, sessions: 0 };
  const distribution = BUCKETS.map((b) => ({ label: b.label, count: 0 }));

  for (const r of completed) {
    let windowMs = 0;
    for (const d of r.days) {
      if (!inWindow.has(d.date)) continue;
      windowMs += d.ms;
      perDay.set(d.date, (perDay.get(d.date) ?? 0) + d.ms);
    }
    focusMs += windowMs;
    breakMs += r.breakMs * (r.focusMs ? windowMs / r.focusMs : 1);
    subjects.set(r.subjectId, (subjects.get(r.subjectId) ?? 0) + windowMs);
    byMode[r.mode] += windowMs / MIN;
    const minutes = r.focusMs / MIN;
    distribution[BUCKETS.findIndex((b) => minutes < b.upTo)].count++;
    for (const d of r.distractions) distractions.set(d.category ?? "unspecified", (distractions.get(d.category ?? "unspecified") ?? 0) + 1);
    if ((r.mode === "countdown" || r.mode === "deep") && r.plannedMin) {
      planned.plannedMin += r.plannedMin;
      planned.focusedMin += minutes;
      planned.sessions++;
    }
    if (credited(r)) creditedMin += (r.credit.entries ?? []).filter((e) => inWindow.has(e.date)).reduce((a, e) => a + e.minutes, 0);
    else uncreditedMs += windowMs;
  }

  const journalMin = journal.filter((j) => inWindow.has(j.date)).reduce((a, j) => a + j.blocks.reduce((b, x) => b + x.hours * 60, 0), 0);
  const round = (n: number) => Math.round(n * 10) / 10;
  return {
    todayMin: round((perDay.get(today) ?? 0) / MIN),
    weekMin: round(focusMs / MIN),
    sessions: completed.length,
    averageMin: completed.length ? round(completed.reduce((a, r) => a + r.focusMs, 0) / completed.length / MIN) : null,
    bySubject: [...subjects].map(([subjectId, ms]) => ({ subjectId, minutes: round(ms / MIN) })).sort((a, b) => b.minutes - a.minutes),
    distribution,
    trend: days.map((date) => ({ date, minutes: round((perDay.get(date) ?? 0) / MIN) })),
    focusMin: round(focusMs / MIN),
    breakMin: round(breakMs / MIN),
    distractions: [...DISTRACTION_CATEGORIES, "unspecified" as const].map((category) => ({ category, count: distractions.get(category) ?? 0 })).filter((d) => d.count > 0),
    planned: { plannedMin: round(planned.plannedMin), focusedMin: round(planned.focusedMin), sessions: planned.sessions },
    uncreditedMin: round(uncreditedMs / MIN),
    creditedMin: round(creditedMin),
    journalMin: round(journalMin),
    byMode: Object.fromEntries(Object.entries(byMode).map(([k, v]) => [k, round(v)])) as Record<FocusMode, number>,
  };
}

/** The `n` days ending `today`, oldest first. */
export function lastDays(today: ISODate, n: number): ISODate[] {
  const [y, m, d] = today.split("-").map(Number);
  const out: ISODate[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const t = new Date(Date.UTC(y, m - 1, d - i));
    out.push(t.toISOString().slice(0, 10));
  }
  return out;
}

export type HistoryFilter = {
  period: "today" | "week" | "month" | "all";
  subjectId: string | "all";
  mode: FocusMode | "all";
  status: "all" | "credited" | "uncredited" | "interrupted" | "cancelled" | "pending" | "conflicted";
};

export function filterHistory(records: readonly FocusRecord[], f: HistoryFilter, today: ISODate): FocusRecord[] {
  const window = f.period === "all" ? null : new Set(lastDays(today, f.period === "today" ? 1 : f.period === "week" ? 7 : 30));
  return records.filter((r) => {
    if (window && !r.days.some((d) => window.has(d.date)) && !window.has(r.startedAt.slice(0, 10))) return false;
    if (f.subjectId !== "all" && r.subjectId !== f.subjectId) return false;
    if (f.mode !== "all" && r.mode !== f.mode) return false;
    switch (f.status) {
      case "credited": return credited(r);
      case "uncredited": return r.outcome === "completed" && !credited(r);
      case "interrupted": return Boolean(r.interrupted);
      case "cancelled": return r.outcome === "cancelled";
      case "pending": return r.credit.status === "applied";
      case "conflicted": return r.credit.status === "conflicted";
      default: return true;
    }
  });
}
