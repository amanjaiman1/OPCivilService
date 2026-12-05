"use client";

import { useMemo } from "react";
import { ArrowRight, ChevronRight, Compass, Flag, Info, LibraryBig, Plus, TriangleAlert } from "lucide-react";
import type { RoadmapPlan } from "@/lib/types";
import { useAccount } from "@/components/account/account-session";
import { Button } from "@/components/ui/button";
import { HowToFillButton } from "@/components/walkthrough/walkthrough-button";
import {
  activePlans,
  addDays,
  carryable,
  descendantIds,
  formatDayShort,
  isArchived,
  monthKeyOf,
  monthLabel,
  monthName,
  overdueItems,
  periodClashes,
  periodLabel,
  planContext,
  planName,
  recentlyUpdated,
  timingOf,
  unplannedMonths,
  unplannedWeeks,
  upcomingMilestones,
  weekStartOf,
  yearRange,
  currentPlans,
  ownCounts,
} from "@/lib/roadmap";
import { THIS_LEVEL, activityShare, count, journeyPicture, nextStep, type JourneyPicture, type NextStep, type Station } from "@/lib/horizon";
import { cn } from "@/lib/utils";
import { LevelMark, ProgressRing, SectionHead, useHorizon } from "./horizon-bits";
import { dropStudio, useKeptStudio } from "./horizon-drafts";
import { HorizonEmptyState } from "./horizon-empty-state";
import { FinishBanner } from "./horizon-finish";
import { LivingJourney } from "./horizon-illustration";
import { useToday, useWeekStart } from "./shared";
import styles from "./horizon.module.css";
import { AskEcho } from "@/components/nexus/ask-echo";

/* ════════════════════════════════════════════════════════════════
   PROJECT HORIZON — the Journey (the Roadmap's first page)
   Where am I going? What am I working on now? What should I do next?
   How far have I come? What can I improve? In that order:
     · the heading, and the Living Journey drawn from your own plans;
     · Your next step: one action, chosen by fixed rules from your plans
       (lib/horizon.ts nextStep), with the reason when it isn't obvious;
     · Where you are now: this week, this month and this year, nearest
       first, each with its real progress;
     · then, quieter, what's coming up, what's still open from earlier
       (with ways to recover, never blame), periods not planned yet, and
       what changed lately; the figures wait behind a disclosure.
   Two plans for one period (two devices, offline) are always said.
   Nothing here creates or changes a plan.
   ════════════════════════════════════════════════════════════════ */

export function JourneyHero({ picture, reveal, children }: { picture: JourneyPicture; reveal: boolean; children?: React.ReactNode }) {
  return (
    <section className={styles.hero} aria-labelledby="horizon-title" data-reveal={reveal ? "true" : undefined}>
      <div className={styles.heroText}>
        <div className={styles.heroTitleRow}>
          <h1 id="horizon-title" className={styles.heroTitle}>
            Roadmap
          </h1>
          <HowToFillButton />
        </div>
        <p className={styles.heroStatement}>Every destination begins with a direction.</p>
        <p className={styles.heroLede}>Your ambition. Your pace. Your journey.</p>
        {children}
      </div>
      <LivingJourney picture={picture} reveal={reveal} className={styles.heroArt} />
    </section>
  );
}

export function HorizonJourney({ plans, reveal }: { plans: RoadmapPlan[]; reveal: boolean }) {
  const today = useToday();
  const weekStart = useWeekStart();
  const nav = useHorizon();
  const { accountId } = useAccount();
  const kept = useKeptStudio(accountId);
  const picture = useMemo(() => journeyPicture(plans, today, weekStart), [plans, today, weekStart]);
  const step = useMemo(() => nextStep(plans, today, weekStart), [plans, today, weekStart]);
  const clashes = useMemo(() => periodClashes(plans), [plans]);
  const notice = nav.notice && nav.notice.at === "journey" ? nav.notice : null;
  const noticePlan = notice ? plans.find((p) => p.id === notice.planId) : undefined;
  const live = activePlans(plans).length;

  const keptBanner = kept && (
    <section className={styles.keptDraft} aria-labelledby="horizon-kept-title" data-testid="horizon-kept-draft">
      <Info className="h-4 w-4 shrink-0" aria-hidden />
      <p id="horizon-kept-title" className="min-w-0 flex-1">
        You were planning <strong>{kept.label}</strong>. It isn&apos;t saved yet.
      </p>
      <span className={styles.keptActions}>
        <Button size="sm" onClick={() => nav.go({ kind: "studio", request: kept.request })} data-testid="horizon-kept-continue">
          Continue planning
        </Button>
        <button type="button" className={styles.linkButton} onClick={dropStudio}>
          Discard
        </button>
      </span>
    </section>
  );

  if (!plans.length) {
    return (
      <div className={styles.view} data-testid="horizon-journey" data-empty="true">
        <JourneyHero picture={picture} reveal={reveal} />
        {keptBanner}
        <HorizonEmptyState />
      </div>
    );
  }

  return (
    <div className={styles.view} data-testid="horizon-journey">
      <JourneyHero picture={picture} reveal={reveal}>
        <div className={styles.heroActions}>
          <Button variant="ghost" onClick={() => nav.go({ kind: "library", level: "all", find: false, overdue: false })} data-testid="horizon-my-plans">
            <LibraryBig className="h-4 w-4" aria-hidden /> My plans
            <span className={styles.countPill}>{live}</span>
          </Button>
          <Button variant="ghost" onClick={() => nav.go({ kind: "studio", request: { mode: "new" } })} data-testid="horizon-create">
            <Plus className="h-4 w-4" aria-hidden /> Create a plan
          </Button>
          {/* PROJECT NEXUS: the same Echo, opened here to plan by saying it. */}
          <AskEcho from={{ area: "roadmap" }} label="Plan with Echo" />
        </div>
      </JourneyHero>

      {notice && <FinishBanner notice={notice} plan={noticePlan} />}
      {keptBanner}

      {clashes.length > 0 && (
        <section className={styles.warning} aria-labelledby="horizon-clash-title" data-testid="horizon-clashes">
          <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
          <div className="min-w-0">
            <p id="horizon-clash-title" className="font-semibold">
              {clashes.map((g) => periodLabel(g[0])).join(", ")} {clashes.length === 1 ? "has" : "have"} more than one plan.
            </p>
            <p className={styles.warningText}>This can happen when two devices each make one while offline. Both are kept and nothing was merged for you; open them to tidy up.</p>
            <p className={styles.warningLinks}>
              {clashes.flat().map((p) => (
                <button key={p.id} type="button" className={styles.linkButton} onClick={() => nav.go({ kind: "plan", planId: p.id })}>
                  {planName(p)}
                </button>
              ))}
            </p>
          </div>
        </section>
      )}

      <NextStepCard step={step} />
      <CurrentPreparation picture={picture} plans={plans} highlight={notice?.planId} />
      <Secondary plans={plans} />
      <div className={styles.journeyFoot}>
        <Button variant="subtle" onClick={() => nav.go({ kind: "library", level: "all", find: false, overdue: false })}>
          See all my plans <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      </div>
    </div>
  );
}

/* ── your next step ──────────────────────────────────────────────── */

function NextStepCard({ step }: { step: NextStep }) {
  const nav = useHorizon();
  return (
    <section className={styles.nextStep} aria-labelledby="horizon-next-title" data-testid="horizon-next-step" data-step={step.id}>
      <span className={styles.nextMark} aria-hidden>
        <Compass className="h-5 w-5" strokeWidth={1.8} />
      </span>
      <div className={styles.nextBody}>
        <h2 id="horizon-next-title" className={styles.eyebrow}>
          Your next step
        </h2>
        <p className={styles.nextTitle} data-testid="horizon-next-title">
          {step.title}
        </p>
        <p className={styles.nextDetail}>{step.detail}</p>
        {step.reason && <p className={styles.nextReason}>{step.reason}</p>}
      </div>
      <div className={styles.nextActions}>
        <Button size="lg" onClick={() => nav.go(step.action)} data-testid="horizon-next-action" className={styles.nextButton}>
          {step.label} <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
        {step.secondary && (
          <button type="button" className={styles.linkButton} onClick={() => nav.go(step.secondary!.action)}>
            {step.secondary.label}
          </button>
        )}
      </div>
    </section>
  );
}

/* ── where you are now ───────────────────────────────────────────── */

function CurrentPreparation({ picture, plans, highlight }: { picture: JourneyPicture; plans: RoadmapPlan[]; highlight?: string }) {
  const today = useToday();
  return (
    <section className={styles.now} aria-labelledby="horizon-now-title" data-testid="horizon-now">
      <SectionHead id="horizon-now-title" title="Where you are now" hint="The plans today falls in, the nearest first." />
      <ol className={styles.nowList}>
        {[picture.week, picture.month, picture.year].map((s) => (
          <li key={s.level}>
            <NowRow station={s} plans={plans} today={today} highlight={Boolean(s.plan && s.plan.id === highlight)} />
          </li>
        ))}
      </ol>
    </section>
  );
}

function nextMilestoneFor(plans: RoadmapPlan[], plan: RoadmapPlan, today: string) {
  const scope = new Set([plan.id, ...descendantIds(plans, plan.id)]);
  return upcomingMilestones(plans, today, 400).find((m) => scope.has(m.plan.id));
}

function NowRow({ station: s, plans, today, highlight }: { station: Station; plans: RoadmapPlan[]; today: string; highlight: boolean }) {
  const nav = useHorizon();
  const weekStart = useWeekStart();
  if (!s.plan || !s.summary) {
    const request =
      s.level === "week"
        ? { mode: "new" as const, level: s.level, start: weekStartOf(today, weekStart) }
        : s.level === "month"
          ? { mode: "new" as const, level: s.level, month: monthKeyOf(today) }
          : { mode: "new" as const, level: s.level, year: Number(today.slice(0, 4)) };
    return (
      <div className={styles.nowRow} data-open="true" data-level={s.level} data-testid={`horizon-now-${s.level}`}>
        <span className={styles.nowOpen} aria-hidden>
          <LevelMark level={s.level} />
        </span>
        <span className={styles.nowText}>
          <span className={styles.nowLevel}>
            {THIS_LEVEL[s.level]} · {s.period}
          </span>
          <span className={styles.nowName} data-quiet="true">
            Not planned yet
          </span>
          <span className={styles.nowMeta}>{s.level === "year" ? "A yearly plan is optional. Plan one when you want a longer view." : s.level === "month" ? "Optional. A month can hold its weeks, or stand on its own." : "This is where activities live."}</span>
        </span>
        <Button variant="outline" size="sm" onClick={() => nav.go({ kind: "studio", request })} className={styles.nowPlan}>
          <Plus className="h-3.5 w-3.5" aria-hidden /> Plan {s.level === "week" ? "this week" : s.level === "month" ? "this month" : "this year"}
        </Button>
      </div>
    );
  }
  const plan = s.plan;
  const sum = s.summary;
  const c = sum.counts;
  const share = activityShare(c);
  const ms = nextMilestoneFor(plans, plan, today);
  const t = timingOf(plan, today);
  const facts = [
    sum.workLabel,
    c.total && c.objectives ? `${c.objectivesDone} of ${c.objectives} ${c.objectives === 1 ? "objective" : "objectives"}` : "",
    t.daysLeft === 0 ? "Last day" : `${t.daysLeft} day${t.daysLeft === 1 ? "" : "s"} left`,
    sum.parent ? `Part of ${planName(sum.parent)}` : "",
  ].filter(Boolean);
  return (
    <button
      type="button"
      className={styles.nowRow}
      data-level={s.level}
      data-highlight={highlight ? "true" : undefined}
      onClick={() => nav.go({ kind: "plan", planId: plan.id })}
      data-testid={`horizon-now-${s.level}`}
    >
      <ProgressRing share={share} done={sum.allDone} size={s.level === "week" ? 52 : 44} className={styles.nowRing} />
      <span className={styles.nowText}>
        <span className={styles.nowLevel}>
          <LevelMark level={s.level} className={styles.inlineMark} />
          {THIS_LEVEL[s.level]} · {periodLabel(plan)}
        </span>
        <span className={styles.nowName}>{planName(plan)}</span>
        <span className={styles.nowMeta}>{facts.join(" · ")}</span>
        {ms && (
          <span className={styles.nowMilestone}>
            <Flag className="h-3 w-3 shrink-0" aria-hidden /> Next milestone: {ms.item.title} · {formatDayShort(ms.date)}
          </span>
        )}
      </span>
      <ChevronRight className={styles.nowChevron} aria-hidden />
    </button>
  );
}

/* ── the quieter things ──────────────────────────────────────────── */

function Secondary({ plans }: { plans: RoadmapPlan[] }) {
  const today = useToday();
  const weekStart = useWeekStart();
  const nav = useHorizon();
  const live = useMemo(() => activePlans(plans), [plans]);
  const milestones = useMemo(() => upcomingMilestones(plans, today, 60), [plans, today]);
  const overdue = useMemo(() => overdueItems(plans, today), [plans, today]);
  const recent = useMemo(() => recentlyUpdated(live, 5), [live]);
  const now = useMemo(() => currentPlans(plans, today), [plans, today]);
  const thisMonth = monthKeyOf(today);
  const thisWeek = weekStartOf(today, weekStart);
  const span = now.year ? { start: now.year.start, end: now.year.end } : yearRange(Number(today.slice(0, 4)));
  const monthsAhead = useMemo(() => unplannedMonths(plans, span.start, span.end).filter((k) => k >= thisMonth), [plans, span.start, span.end, thisMonth]);
  const weeksAhead = useMemo(() => unplannedWeeks(plans, thisMonth, weekStart).filter((s) => s >= thisWeek), [plans, thisMonth, weekStart, thisWeek]);
  const weekCounts = now.week ? ownCounts(plans, now.week, today) : null;

  const stillOpen = useMemo(() => {
    const groups = new Map<string, { plan: RoadmapPlan; n: number; first: string }>();
    for (const o of overdue) {
      if (o.item.kind === "milestone" && o.item.status === "completed") continue;
      const g = groups.get(o.plan.id) ?? { plan: o.plan, n: 0, first: o.item.id };
      g.n++;
      groups.set(o.plan.id, g);
    }
    return [...groups.values()].sort((a, b) => a.plan.end.localeCompare(b.plan.end));
  }, [overdue]);

  const panels: React.ReactNode[] = [];

  if (stillOpen.length) {
    panels.push(
      <section key="open" className={styles.panel} aria-labelledby="horizon-open-title" data-testid="horizon-still-open">
        <SectionHead id="horizon-open-title" title="Still open from earlier" level={3} hint="Your plans can change as you do. Pick up where you left off, or take the work into a new week." />
        <ul className={styles.openList}>
          {stillOpen.slice(0, 4).map(({ plan, n, first }) => {
            const ended = timingOf(plan, today).state === "ended";
            const canCarry = ended && plan.level !== "year" && carryable(plans, plan).length > 0 && !isArchived(plans, plan);
            return (
              <li key={plan.id} className={styles.openRow}>
                <p className={styles.openName}>
                  <LevelMark level={plan.level} className={styles.inlineMark} />
                  {planName(plan)}
                </p>
                <p className={styles.openMeta}>
                  {count(n, "item", "items")} still open {ended ? `after it ended on ${formatDayShort(plan.end)}` : "past their dates"}
                </p>
                <p className={styles.openActions}>
                  <button type="button" className={styles.linkButton} onClick={() => nav.go({ kind: "plan", planId: plan.id, item: first })}>
                    Continue here
                  </button>
                  {canCarry && (
                    <button type="button" className={styles.linkButton} onClick={() => nav.go({ kind: "plan", planId: plan.id, carry: true })}>
                      Carry selected work forward
                    </button>
                  )}
                  {ended && (
                    <button type="button" className={styles.linkButton} onClick={() => nav.go({ kind: "review", planId: plan.id })}>
                      Review the original plan
                    </button>
                  )}
                </p>
              </li>
            );
          })}
        </ul>
        {stillOpen.length > 4 && (
          <button type="button" className={styles.linkButton} onClick={() => nav.go({ kind: "library", level: "all", find: true, overdue: true })}>
            See all {overdue.length} open past their dates
          </button>
        )}
      </section>,
    );
  }

  if (milestones.length) {
    panels.push(
      <section key="milestones" className={styles.panel} aria-labelledby="horizon-ms-title" data-testid="horizon-milestones">
        <SectionHead id="horizon-ms-title" title="Coming up" level={3} hint="Milestones in the next 60 days, across your plans." />
        <ol className={styles.dateList}>
          {milestones.slice(0, 6).map((m) => (
            <li key={`${m.plan.id}:${m.item.id}`}>
              <button type="button" className={styles.dateRow} onClick={() => nav.go({ kind: "plan", planId: m.plan.id, item: m.item.id })}>
                <span className={styles.dateDay}>{formatDayShort(m.date)}</span>
                <span className="min-w-0">
                  <span className={styles.dateTitle}>
                    <Flag className="h-3.5 w-3.5 shrink-0" aria-hidden /> {m.item.title}
                  </span>
                  <span className={styles.dateMeta}>{planName(m.plan)}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </section>,
    );
  }

  if (weeksAhead.length || monthsAhead.length) {
    panels.push(
      <section key="gaps" className={styles.panel} aria-labelledby="horizon-gaps-title" data-testid="horizon-gaps">
        <SectionHead id="horizon-gaps-title" title="Not planned yet" level={3} hint="Coming up and still open. Leaving a period unplanned is fine." />
        {weeksAhead.length > 0 && (
          <div className={styles.gapGroup}>
            <p className={styles.groupLabel}>Weeks this month</p>
            <div className={styles.chips}>
              {weeksAhead.map((s) => (
                <button key={s} type="button" className={styles.gapChip} onClick={() => nav.go({ kind: "studio", request: { mode: "new", level: "week", start: s } })} aria-label={`Plan the week of ${formatDayShort(s)}`}>
                  <Plus className="h-3 w-3" aria-hidden /> {formatDayShort(s)} – {formatDayShort(addDays(s, 6))}
                </button>
              ))}
            </div>
          </div>
        )}
        {monthsAhead.length > 0 && (
          <div className={styles.gapGroup}>
            <p className={styles.groupLabel}>{now.year ? `Months in ${planName(now.year)}` : `Months left in ${today.slice(0, 4)}`}</p>
            <div className={styles.chips}>
              {monthsAhead.map((k) => (
                <button
                  key={k}
                  type="button"
                  className={styles.gapChip}
                  onClick={() => nav.go({ kind: "studio", request: { mode: "new", level: "month", month: k, ...(now.year ? { parentId: now.year.id } : {}) } })}
                  aria-label={`Plan ${monthLabel(k)}`}
                >
                  <Plus className="h-3 w-3" aria-hidden /> {monthName(k, true)}
                  {k.slice(0, 4) !== today.slice(0, 4) ? ` ${k.slice(0, 4)}` : ""}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>,
    );
  }

  if (recent.length > 1) {
    panels.push(
      <section key="recent" className={styles.panel} aria-labelledby="horizon-recent-title" data-testid="horizon-recent">
        <SectionHead id="horizon-recent-title" title="Recently updated" level={3} />
        <ul className={styles.recentList}>
          {recent.map((p) => (
            <li key={p.id}>
              <button type="button" className={styles.recentRow} onClick={() => nav.go({ kind: "plan", planId: p.id })}>
                <LevelMark level={p.level} />
                <span className="min-w-0 flex-1">
                  <span className={styles.recentName}>{planName(p)}</span>
                  <span className={styles.recentMeta}>{planContext(p)}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 opacity-50" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </section>,
    );
  }

  return (
    <>
      {panels.length > 0 && <div className={cn(styles.secondary, panels.length === 1 && styles.secondaryOne)}>{panels}</div>}
      <details className={styles.glance} data-testid="horizon-glance">
        <summary className={styles.glanceSummary}>Your roadmap at a glance</summary>
        <dl className={styles.glanceGrid}>
          <Glance label="This week" value={weekCounts?.total ? `${weekCounts.pct}%` : "—"} hint={weekCounts?.total ? `${weekCounts.completed} of ${weekCounts.total} activities done` : "No activities planned"} />
          <Glance label="Past their date" value={String(overdue.length)} hint={overdue.length ? "Open, with their date gone by" : "Nothing slipping"} />
          <Glance label="Milestones ahead" value={String(milestones.length)} hint="In the next 60 days" />
          <Glance
            label="Months planned"
            value={`${monthsBetweenCount(span.start, span.end) - unplannedMonths(plans, span.start, span.end).length} / ${monthsBetweenCount(span.start, span.end)}`}
            hint={now.year ? `In ${planName(now.year)}` : `In ${today.slice(0, 4)}`}
          />
          <Glance label="Plans" value={String(live.length)} hint="Not counting archived ones" />
        </dl>
      </details>
    </>
  );
}

function monthsBetweenCount(start: string, end: string): number {
  return (Number(end.slice(0, 4)) - Number(start.slice(0, 4))) * 12 + Number(end.slice(5, 7)) - Number(start.slice(5, 7)) + 1;
}

function Glance({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className={styles.glanceItem}>
      <dt className={styles.glanceLabel}>{label}</dt>
      <dd className={styles.glanceValue}>{value}</dd>
      <dd className={styles.glanceHint}>{hint}</dd>
    </div>
  );
}
