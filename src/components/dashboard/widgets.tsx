"use client";

/* ════════════════════════════════════════════════════════════════
   Home's analytics, under Your Growth's "More insights" (Project
   GENESIS): the headline figures, the year of study, where the hours
   went, mock scores and goal progress. These are the panels the old
   Home showed on its first screen, kept with their calculations
   unchanged; GENESIS draws the greeting, today and the last fourteen
   days itself (components/dashboard/genesis).
   ════════════════════════════════════════════════════════════════ */

import { useMemo } from "react";
import { goalCapability, goalTypeOf, goalUnitWord } from "@/lib/intent/capabilities";
import Link from "next/link";
import { CalendarCheck, Clock, Flame, PieChart, Smile, Target, TrendingUp } from "lucide-react";
import { useChronicle } from "@/lib/store";
import {
  avgMood,
  buildHeatmap,
  currentStreak,
  hoursBySubject,
  lastNDaysHours,
  longestStreak,
  mockSeries,
  studyDays,
  totalHours,
} from "@/lib/selectors";
import { formatDate, formatHours, relativeDay, toISODate } from "@/lib/utils";
import { byUrgency, computeGoalProgress, type GoalData } from "@/lib/goals";
import { Panel, PanelLink, MetricCard } from "@/components/ui/panel";
import { Badge } from "@/components/ui/badge";
import { Progress, RadialProgress } from "@/components/ui/progress";
import { Heatmap } from "@/components/charts/heatmap";
import { Donut } from "@/components/charts/donut";
import { Sparkline } from "@/components/charts/sparkline";
import { cn } from "@/lib/utils";

const MOOD = ["", "Drained", "Low", "Steady", "Good", "In flow"];
const round1 = (n: number) => Math.round(n * 10) / 10;

/* ── Headline numbers ─────────────────────────────────────────── */

/** Fourteen small squares, one per day, filled where something was studied. */
function DayDots({ days }: { days: { date: string; hours: number }[] }) {
  return (
    <div className="grid grid-cols-7 gap-1" role="img" aria-label={`Studied on ${days.filter((d) => d.hours > 0).length} of the last ${days.length} days`}>
      {days.map((d) => (
        <span
          key={d.date}
          title={`${formatDate(d.date)}: ${d.hours > 0 ? formatHours(d.hours) : "nothing logged"}`}
          className={cn("h-2 w-2 rounded-full", d.hours > 0 ? "bg-[rgb(var(--bloom-1))]" : "bg-paper/15")}
        />
      ))}
    </div>
  );
}

/**
 * Streak, hours, days studied and mood, each with a small picture of the
 * last two weeks. A change against the week before is shown only when that
 * week had something to compare with.
 */
export function MetricGrid({ className }: { className?: string }) {
  const journal = useChronicle((s) => s.journal);
  const m = useMemo(() => {
    const days14 = lastNDaysHours(journal, 14);
    const last7 = round1(days14.slice(7).reduce((a, d) => a + d.hours, 0));
    const prev7 = round1(days14.slice(0, 7).reduce((a, d) => a + d.hours, 0));
    const active30 = lastNDaysHours(journal, 30).filter((d) => d.hours > 0).length;
    const since = days14[0]?.date ?? "";
    const moods = journal
      .filter((e) => e.date >= since && e.totalHours > 0 && e.mood > 0)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((e) => e.mood);
    const change = prev7 > 0 ? Math.round(((last7 - prev7) / prev7) * 100) : null;
    return {
      days14,
      last7,
      change,
      active30,
      moods,
      streak: currentStreak(journal),
      longest: longestStreak(journal),
      total: totalHours(journal),
      days: studyDays(journal),
      mood: avgMood(journal, 14),
    };
  }, [journal]);

  return (
    <div className={cn("grid grid-cols-2 gap-3 sm:gap-4 xl:gap-5", className)}>
      <MetricCard
        label="Study streak"
        icon={Flame}
        value={m.streak}
        unit={m.streak === 1 ? "day" : "days"}
        hint={`Best ${m.longest} ${m.longest === 1 ? "day" : "days"}`}
        chart={<DayDots days={m.days14} />}
      />
      <MetricCard
        label="Total hours"
        icon={Clock}
        value={m.total}
        unit="h"
        hint={`${formatHours(m.last7)} in the last 7 days`}
        chart={
          m.days14.some((d) => d.hours > 0) ? (
            <Sparkline values={m.days14.map((d) => d.hours)} width={96} height={34} label="Hours per day, last 14 days" />
          ) : undefined
        }
        delta={
          m.change !== null
            ? { text: `${m.change > 0 ? "+" : ""}${m.change}%`, tone: m.change > 0 ? "up" : m.change < 0 ? "down" : "neutral", label: "against the 7 days before" }
            : undefined
        }
        href="/heatmap"
      />
      <MetricCard
        label="Days studied"
        icon={CalendarCheck}
        value={m.days}
        hint={`${m.active30} of the last 30 days`}
        chart={
          <RadialProgress value={(m.active30 / 30) * 100} size={40} stroke={4} label={<span className="text-[0.6rem]">{m.active30}</span>} />
        }
      />
      <MetricCard
        label="Average mood"
        icon={Smile}
        value={m.mood ? m.mood : "—"}
        unit={m.mood ? "/ 5" : undefined}
        hint={m.mood ? `${MOOD[Math.round(m.mood)]}, last 14 days` : "Nothing logged in 14 days"}
        chart={m.moods.length >= 2 ? <Sparkline values={m.moods} width={96} height={34} label="Mood, last 14 days" /> : undefined}
      />
    </div>
  );
}

/* ── Study activity ───────────────────────────────────────────── */

export function ActivityPanel({ className }: { className?: string }) {
  const journal = useChronicle((s) => s.journal);
  const cells = useMemo(() => buildHeatmap(journal, 364), [journal]);
  const yearHours = Math.round(cells.reduce((a, c) => a + c.hours, 0));
  const activeDays = cells.filter((c) => c.hours > 0).length;
  const longest = longestStreak(journal);
  const perActive = activeDays ? round1(yearHours / activeDays) : 0;

  return (
    <Panel
      className={className}
      eyebrow="Study activity"
      title="A year of preparation, day by day"
      action={<PanelLink href="/heatmap">Full view</PanelLink>}
    >
      <Heatmap cells={cells} label="Study hours by day" />
      <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { k: "Hours this year", v: `${yearHours}h` },
          { k: "Active days", v: activeDays },
          { k: "Per active day", v: perActive ? formatHours(perActive) : "—" },
          { k: "Longest streak", v: `${longest} ${longest === 1 ? "day" : "days"}` },
        ].map((s) => (
          <div key={s.k} className="inset-panel px-3.5 py-3">
            <dt className="text-[0.7rem] text-paper/60">{s.k}</dt>
            <dd className="tabular mt-1 text-[1.05rem] font-semibold tracking-[-0.02em] text-paper">{s.v}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

/* ── Study performance ────────────────────────────────────────── */

export function FocusPanel({ className }: { className?: string }) {
  const journal = useChronicle((s) => s.journal);
  const subjects = useChronicle((s) => s.subjects);
  const data = hoursBySubject(journal, subjects, 30)
    .filter((s) => s.hours > 0)
    .slice(0, 6)
    .map((s) => ({ label: s.name, value: s.hours }));
  const total = Math.round(data.reduce((a, s) => a + s.value, 0));

  return (
    <Panel
      className={className}
      eyebrow="Last 30 days"
      title="Where the hours went"
      icon={PieChart}
      action={<PanelLink href="/subjects">Subjects</PanelLink>}
    >
      {data.length ? (
        <Donut segments={data} size={132} thickness={15} centerLabel={`${total}h`} centerSub="total" />
      ) : (
        <p className="py-6 text-center text-[0.82rem] text-paper/60">Log study hours to see the subject split.</p>
      )}
    </Panel>
  );
}

/* ── Mock performance ─────────────────────────────────────────── */

export function MockPanel({ className }: { className?: string }) {
  const mocks = useChronicle((s) => s.mocks);
  const stats = useMemo(() => {
    const prelims = mockSeries(mocks, "Prelims GS");
    const series = prelims.length ? prelims : mockSeries(mocks);
    const type = prelims.length ? "Prelims GS" : null;
    const latest = series[series.length - 1];
    const prev = series[series.length - 2];
    const best = series.reduce((b, s) => Math.max(b, s.pct), 0);
    const avg = series.length ? Math.round(series.reduce((a, s) => a + s.pct, 0) / series.length) : 0;
    // The weakest section of the latest mock, by share of marks: a real
    // improvement area, from what was recorded.
    const latestMock = latest ? [...mocks].sort((a, b) => a.date.localeCompare(b.date)).filter((m) => (type ? m.type === type : true)).at(-1) : undefined;
    const weakest = latestMock?.sections
      ?.filter((s) => s.max > 0)
      .map((s) => ({ name: s.name, pct: Math.round((s.score / s.max) * 100) }))
      .sort((a, b) => a.pct - b.pct)[0];
    return { series, type, latest, prev, best, avg, weakest, areas: latestMock?.weakAreas ?? [] };
  }, [mocks]);
  const delta = stats.latest && stats.prev ? stats.latest.pct - stats.prev.pct : null;

  return (
    <Panel
      className={className}
      eyebrow="Mock performance"
      title={stats.type ? "Prelims GS" : stats.series.length ? "All mocks" : "No mocks yet"}
      icon={TrendingUp}
      action={<PanelLink href="/mocks">Analytics</PanelLink>}
    >
      {!stats.latest ? (
        <p className="text-[0.82rem] leading-relaxed text-paper/65">
          Log a mock test to see your scores over time, your best and the section that needs the most work.
        </p>
      ) : (
        <div className="space-y-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="tabular text-[2rem] font-semibold leading-none tracking-[-0.04em] text-paper">{stats.latest.pct}%</p>
              <p className="mt-1.5 text-[0.75rem] text-paper/65">
                Latest · {relativeDay(stats.latest.date, toISODate(new Date()))}
                {delta !== null && delta !== 0 && (
                  <span className={cn("ml-1.5 font-semibold", delta > 0 ? "text-positive" : "text-danger")}>
                    {delta > 0 ? "+" : ""}
                    {delta} pts
                  </span>
                )}
              </p>
            </div>
            {stats.series.length >= 2 && (
              <Sparkline
                values={stats.series.slice(-10).map((s) => s.pct)}
                width={128}
                height={46}
                tone={delta !== null && delta < 0 ? "down" : "up"}
                label="Mock scores, most recent ten"
              />
            )}
          </div>
          <dl className="grid grid-cols-3 gap-2">
            {[
              { k: "Mocks", v: stats.series.length },
              { k: "Best", v: `${stats.best}%` },
              { k: "Average", v: `${stats.avg}%` },
            ].map((s) => (
              <div key={s.k} className="inset-panel px-3 py-2.5">
                <dt className="text-[0.68rem] text-paper/60">{s.k}</dt>
                <dd className="tabular mt-0.5 text-[0.95rem] font-semibold text-paper">{s.v}</dd>
              </div>
            ))}
          </dl>
          {(stats.weakest || stats.areas.length > 0) && (
            <div>
              <p className="eyebrow mb-1.5">To work on</p>
              <div className="flex flex-wrap gap-1.5">
                {stats.weakest && (
                  <Badge tone="warning">
                    {stats.weakest.name} · {stats.weakest.pct}%
                  </Badge>
                )}
                {stats.areas.slice(0, 3).map((a) => (
                  <Badge key={a}>{a}</Badge>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

/* ── Goals ────────────────────────────────────────────────────── */

const HEALTH: Record<string, { label: string; tone: "positive" | "warning" | "danger" | "default" }> = {
  achieved: { label: "Achieved", tone: "positive" },
  onTrack: { label: "On track", tone: "positive" },
  atRisk: { label: "At risk", tone: "warning" },
  behind: { label: "Behind", tone: "danger" },
  missed: { label: "Missed", tone: "danger" },
};

export function GoalsPanel({ className }: { className?: string }) {
  const goals = useChronicle((s) => s.goals);
  const journal = useChronicle((s) => s.journal);
  const subjects = useChronicle((s) => s.subjects);
  const mocks = useChronicle((s) => s.mocks);
  const revisions = useChronicle((s) => s.revisions);
  const books = useChronicle((s) => s.books);
  const currentAffairs = useChronicle((s) => s.currentAffairs);
  const reflections = useChronicle((s) => s.reflections);
  const mistakes = useChronicle((s) => s.mistakes);
  const lifeLog = useChronicle((s) => s.lifeLog);
  const plans = useChronicle((s) => s.plans);

  /**
   * Progress is computed the same way the Goals page computes it, from the same
   * module, so the two pages never disagree.
   */
  const active = useMemo(() => {
    const data: GoalData = { journal, subjects, mocks, revisions, books, currentAffairs, reflections, mistakes, lifeLog, plans };
    return goals
      .filter((g) => g.status === "Active")
      .map((g) => computeGoalProgress(g, data))
      .filter((p) => p.target != null)
      .sort(byUrgency) // whatever is slipping earns the space
      .slice(0, 4);
  }, [goals, journal, subjects, mocks, revisions, books, currentAffairs, reflections, mistakes, lifeLog, plans]);
  const activeCount = goals.filter((g) => g.status === "Active").length;

  return (
    <Panel
      className={className}
      eyebrow="Short Term Goals"
      title={activeCount ? `${activeCount} in motion` : "No active goals"}
      icon={Target}
      action={<PanelLink href="/goals">All goals</PanelLink>}
    >
      {active.length === 0 ? (
        <p className="text-[0.82rem] leading-relaxed text-paper/65">
          Say what you want to achieve, such as &ldquo;Study 40 hours this week&rdquo;, and its progress will show
          here.
        </p>
      ) : (
        <ul className="space-y-4">
          {active.map((p) => {
            const h = HEALTH[p.health];
            return (
              <li key={p.goal.id}>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <Link href={`/goals?goal=${encodeURIComponent(p.goal.id)}`} className="min-w-0 truncate text-[0.84rem] font-medium text-paper hover:text-accent">
                    {p.goal.title}
                  </Link>
                  {h && <Badge tone={h.tone}>{h.label}</Badge>}
                </div>
                <Progress
                  value={p.pct ?? 0}
                  className="h-2"
                  label={`${p.goal.title}: ${p.pct ?? 0}% of target`}
                  tone={
                    p.health === "achieved" || p.health === "onTrack"
                      ? "positive"
                      : p.health === "behind" || p.health === "missed"
                        ? "danger"
                        : p.health === "atRisk"
                          ? "warning"
                          : "accent"
                  }
                />
                <p className="tabular mt-1 text-[0.7rem] text-paper/60">
                  {goalCapability(goalTypeOf(p.goal)).percent
                    ? `${p.current ?? 0}% of ${p.target}%`
                    : `${p.current ?? 0} of ${p.target} ${goalUnitWord(goalCapability(goalTypeOf(p.goal)), p.target, p.goal.unit) || p.goal.unit || p.metric.unit}`}
                  {p.pct != null && !goalCapability(goalTypeOf(p.goal)).percent && ` · ${Math.round(p.pct)}%`}
                  <span className="text-paper/45"> · {p.tracked ? `Updates from ${p.metric.source}` : "You update it"}</span>
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
