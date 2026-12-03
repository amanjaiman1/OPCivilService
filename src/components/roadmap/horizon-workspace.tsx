"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Archive, ArchiveRestore, ChevronLeft, ChevronRight, Copy, Flag, Info, NotebookPen, Pencil, Plus, Target, Trash2, TriangleAlert } from "lucide-react";
import type { RoadmapPlan } from "@/lib/types";
import { useChronicle } from "@/lib/store";
import { batchAccountWrites, didAccountSnapshotWriteFail } from "@/lib/account/scope";
import { useAccount, useSyncStatus } from "@/components/account/account-session";
import {
  LEVEL_LABEL,
  activitiesOf,
  ancestorsOf,
  carryable,
  childrenOf,
  descendantIds,
  formatDay,
  formatDayShort,
  isArchived,
  monthKeyOf,
  monthName,
  nextPeriodStart,
  nextPlanOf,
  ownCounts,
  periodLabel,
  planName,
  plannedVsRecorded,
  previousPlanOf,
  rollupCounts,
  samePeriod,
  suggestedParent,
  timingOf,
  daysOf,
} from "@/lib/roadmap";
import { activityShare, childrenToCreate, count, monthPath, periodInWords, savedWords, summarize, weekPath, whenLabel, yearPath, type Checkpoint } from "@/lib/horizon";
import { computeGoalProgress, healthLabel } from "@/lib/goals";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { cn, formatHours, toISODate } from "@/lib/utils";
import { MonthCalendar } from "./calendar";
import { CarrySheet } from "./horizon-carry";
import { LevelMark, MoreMenu, ProgressRing, SaveBadge, SectionHead, useHorizon } from "./horizon-bits";
import { FinishBanner } from "./horizon-finish";
import { HorizonPath } from "./horizon-path";
import { WorkList } from "./horizon-work";
import { ItemForm, type ItemFormRequest } from "./item-form";
import { DeletePlanDialog, DuplicatePlanDialog } from "./plan-dialogs";
import { ExecutionBar, useGoalData, useToday, useWeekStart } from "./shared";
import styles from "./horizon.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT HORIZON — the Execution Workspace
   One plan, to work through. Its name, exact dates, where it sits
   (the breadcrumb is the hierarchy as it really is), and how much of its
   planned work is done. Then, by level:
     week   its days on the Horizon Path, my activities, objectives,
            milestones, what the journal recorded, and the review
     month  its focus, its weeks on the path (unplanned ones a press
            away, never made for you), milestones, activities, the
            month's dates, what was recorded, and the review
     year   its direction, its months on the path (a year can run on
            any dates), milestones, and the review
   Beside it: progress in figures, the goals it serves (their progress
   from Short Term Goals, never changed here), and where it sits.
   Edit, Duplicate, Archive and Delete are under More. An archived plan
   opens to be read, not changed.
   ════════════════════════════════════════════════════════════════ */

export function HorizonWorkspace({ plan, plans, item, add, carry }: { plan: RoadmapPlan; plans: RoadmapPlan[]; item?: string; add?: boolean; carry?: boolean }) {
  const goals = useChronicle((s) => s.goals);
  const subjects = useChronicle((s) => s.subjects);
  const journal = useChronicle((s) => s.journal);
  const setPlanArchived = useChronicle((s) => s.setPlanArchived);
  const setPlanParent = useChronicle((s) => s.setPlanParent);
  const addPlans = useChronicle((s) => s.addPlans);
  const goalData = useGoalData();
  const today = useToday();
  const weekStart = useWeekStart();
  const nav = useHorizon();
  const toast = useToast();

  const archived = isArchived(plans, plan);
  const canCarry = !archived && plan.level !== "year" && carryable(plans, plan).length > 0;
  const [itemReq, setItemReq] = useState<ItemFormRequest | null>(null);
  const [carryOpen, setCarryOpen] = useState(Boolean(carry && canCarry));
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [flash, setFlash] = useState<string | undefined>(item);
  const [calendar, setCalendar] = useState(false);
  useEffect(() => setFlash(item), [item]);
  // "Add an activity" and "Carry forward" open with the plan, once: the address then says only the plan.
  useEffect(() => {
    if (!add && !carry) return;
    const t = window.setTimeout(() => nav.go({ kind: "plan", planId: plan.id, ...(item ? { item } : {}) }, { replace: true }), 600);
    return () => window.clearTimeout(t);
    // As it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ancestors = useMemo(() => ancestorsOf(plans, plan).reverse(), [plans, plan]);
  const own = useMemo(() => ownCounts(plans, plan, today), [plans, plan, today]);
  const roll = useMemo(() => rollupCounts(plans, plan, today), [plans, plan, today]);
  const sum = useMemo(() => summarize(plans, plan, today), [plans, plan, today]);
  const subtree = useMemo(() => new Set([plan.id, ...descendantIds(plans, plan.id)]), [plans, plan.id]);
  const hasChildren = subtree.size > 1;
  const counts = hasChildren ? roll : own;
  const timing = timingOf(plan, today);
  const prev = previousPlanOf(plans, plan);
  const next = nextPlanOf(plans, plan);
  const twin = samePeriod(plans, plan);
  const parent = plan.parentId ? plans.find((p) => p.id === plan.parentId) : undefined;
  const offerParent = !plan.parentId && !archived ? suggestedParent(plans, plan) : undefined;
  const offerParentPlan = offerParent ? plans.find((p) => p.id === offerParent) : undefined;
  const children = childrenOf(plans, plan.id);
  const notice = nav.notice && nav.notice.at === `plan:${plan.id}` ? nav.notice : null;
  const noticePlan = notice ? plans.find((p) => p.id === notice.planId) : undefined;
  const share = activityShare(counts);
  const reviewFirst = !archived && (timing.state === "ended" || timing.daysLeft <= 1) && (plan.items?.length ?? 0) > 0;
  const reviewLabel = timing.state === "ended" ? `Review the ${plan.level}` : `Review this ${plan.level}`;

  const points = useMemo<Checkpoint[]>(
    () => (plan.level === "year" ? yearPath(plans, plan, today) : plan.level === "month" ? monthPath(plans, plan, today, weekStart) : weekPath(plan, today)),
    [plans, plan, today, weekStart],
  );
  const unplanned = useMemo(() => (archived || plan.level === "week" ? [] : childrenToCreate(plans, plan, weekStart)), [archived, plans, plan, weekStart]);

  /* Goals: the plan's own links, and goals only its activities name. */
  const linkedGoals = useMemo(() => goals.filter((g) => (plan.goalIds ?? []).includes(g.id)), [goals, plan.goalIds]);
  const viaItems = useMemo(() => {
    const ids = new Set<string>();
    for (const p of plans) if (subtree.has(p.id)) for (const it of p.items ?? []) if (it.goalId && !(plan.goalIds ?? []).includes(it.goalId)) ids.add(it.goalId);
    return goals.filter((g) => ids.has(g.id));
  }, [plans, subtree, goals, plan.goalIds]);
  const plannedFor = (goalId: string) => {
    let total = 0;
    let done = 0;
    for (const p of plans) {
      if (!subtree.has(p.id)) continue;
      for (const it of p.items ?? []) {
        if (it.kind !== "activity" || it.goalId !== goalId) continue;
        total++;
        if (it.status === "completed") done++;
      }
    }
    return { total, done };
  };
  const pvr = useMemo(() => (plan.level === "year" ? null : plannedVsRecorded(plan, journal, subjects, today)), [plan, journal, subjects, today]);
  const dueThisMonth = useMemo(() => {
    if (plan.level !== "month") return [];
    const out: { plan: RoadmapPlan; title: string; date: string; done: boolean; milestone: boolean; id: string }[] = [];
    for (const p of plans) {
      if (!subtree.has(p.id)) continue;
      for (const it of p.items ?? []) {
        if (!it.targetDate || it.targetDate < plan.start || it.targetDate > plan.end || it.status === "deferred") continue;
        out.push({ plan: p, title: it.title, date: it.targetDate, done: it.status === "completed", milestone: it.kind === "milestone", id: it.id });
      }
    }
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }, [plan, plans, subtree]);

  function planNext() {
    const ns = nextPeriodStart(plan);
    nav.go({
      kind: "studio",
      request: {
        mode: "new",
        level: plan.level,
        ...(plan.level === "week" ? { start: ns } : plan.level === "month" ? { month: monthKeyOf(ns) } : { year: Number(ns.slice(0, 4)) }),
        ...(plan.level === "week" && carryable(plans, plan).length ? { carryFrom: plan.id } : {}),
      },
    });
  }

  function onPoint(p: Checkpoint) {
    if (plan.level === "week") {
      const first = p.itemIds?.[0];
      if (!first) return;
      // Cleared first, so pressing the same day again marks it again.
      setFlash(undefined);
      requestAnimationFrame(() => setFlash(first));
      return;
    }
    if (p.plan) {
      nav.go({ kind: "plan", planId: p.plan.id });
      return;
    }
    if (archived) return;
    nav.go({
      kind: "studio",
      request: plan.level === "year" ? { mode: "new", level: "month", month: p.key, parentId: plan.id } : { mode: "new", level: "week", start: p.start, parentId: plan.id },
    });
  }

  const actionName = (p: Checkpoint) => {
    if (plan.level === "week") return p.itemIds?.length ? undefined : null;
    if (p.plan) return undefined;
    if (archived) return null;
    return plan.level === "year" ? `Plan ${p.longLabel}` : `Plan the week of ${formatDay(p.start)}`;
  };

  function addUnplanned() {
    let n = 0;
    batchAccountWrites(() => {
      n = addPlans(childrenToCreate(useChronicle.getState().plans, plan, weekStart));
    });
    if (n) toast({ title: plan.level === "year" ? `${count(n, "monthly plan", "monthly plans")} added` : `${count(n, "weekly plan", "weekly plans")} added`, description: "Empty, to fill in when you get there." });
  }

  function toggleArchived() {
    const was = Boolean(plan.archivedAt);
    setPlanArchived(plan.id, !was);
    toast({ title: was ? "Restored" : "Archived", description: was ? `“${planName(plan)}” is back in your current plans.` : `“${planName(plan)}” is kept as history.`, action: { label: "Undo", onClick: () => setPlanArchived(plan.id, was) } });
  }

  const more = [
    ...(!archived ? [{ id: "edit", label: "Edit plan", icon: Pencil, onSelect: () => nav.go({ kind: "studio", request: { mode: "edit" as const, planId: plan.id } }) }] : []),
    { id: "duplicate", label: "Duplicate…", icon: Copy, onSelect: () => setDuplicateOpen(true), note: "A fresh copy for another period" },
    ...(!plan.parentId
      ? [
          {
            id: "archive",
            label: plan.archivedAt ? "Restore" : "Archive",
            icon: plan.archivedAt ? ArchiveRestore : Archive,
            note: plan.archivedAt ? "Plan in it again" : "Kept as history, with everything inside it",
            onSelect: toggleArchived,
          },
        ]
      : []),
    { id: "delete", label: "Delete…", icon: Trash2, danger: true, onSelect: () => setDeleteOpen(true) },
  ];

  const pathTitle = plan.level === "year" ? "Month by month" : plan.level === "month" ? "Week by week" : "Day by day";
  const pathHint =
    plan.level === "year"
      ? `${points.filter((p) => p.plan).length} of ${points.length} months planned. Unplanned months are fine; plan them when you get there.`
      : plan.level === "month"
        ? `${points.filter((p) => p.plan).length} of ${points.length} weeks belonging to ${monthName(monthKeyOf(plan.start))} have a plan.`
        : `What's planned for each day.${activitiesOf(plan).some((a) => !a.targetDate) ? " Work without a date isn't on a day." : ""}`;

  return (
    <div className={styles.view} data-testid="horizon-workspace" data-level={plan.level}>
      <nav aria-label="Breadcrumb" className={styles.crumbs}>
        <button type="button" onClick={() => nav.leave({ kind: "journey" })} className={styles.crumb}>
          Roadmap
        </button>
        {ancestors.map((a) => (
          <span key={a.id} className={styles.crumbStep}>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden />
            <button type="button" onClick={() => nav.go({ kind: "plan", planId: a.id })} className={styles.crumb}>
              {planName(a)}
            </button>
          </span>
        ))}
        <span className={styles.crumbStep}>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden />
          <span className={styles.crumbHere} aria-current="page">
            {planName(plan)}
          </span>
        </span>
      </nav>

      <header className={styles.mission} data-level={plan.level}>
        <div className={styles.missionText}>
          <p className={styles.missionMeta}>
            <LevelMark level={plan.level} className={styles.inlineMark} />
            <span>{LEVEL_LABEL[plan.level]}</span>
            <span aria-hidden>·</span>
            <span data-testid="horizon-plan-period">{periodInWords(plan)}</span>
            <span className={styles.whenChip} data-when={timing.state}>
              {whenLabel(plan, today)}
            </span>
            {archived && <span className={styles.archivedChip}>Archived</span>}
          </p>
          <h1 className={styles.missionTitle}>{planName(plan)}</h1>
          {plan.focus && <p className={styles.missionFocus}>{plan.focus}</p>}
          {/* A week has no direction card: what it should leave you with is said here. */}
          {plan.level === "week" && plan.outcomes && (
            <p className={styles.directionOutcome} data-testid="horizon-week-outcomes">
              <span className={styles.groupLabel}>Expected outcomes</span> {plan.outcomes}
            </p>
          )}
        </div>
        <div className={styles.missionSide}>
          <div className={styles.missionProgress}>
            <ProgressRing share={share} done={sum.allDone} size={60} />
            <span className="min-w-0">
              <span className={styles.missionWork} data-testid="horizon-plan-progress">
                {sum.workLabel}
              </span>
              <span className={styles.missionWorkNote}>{hasChildren ? `Planned work done, with the plans inside it` : "Planned work done"}</span>
            </span>
          </div>
          <div className={styles.missionActions}>
            {prev && (
              <button type="button" className={styles.roundButton} onClick={() => nav.go({ kind: "plan", planId: prev.id })} aria-label={`Previous ${plan.level}: ${planName(prev)}`} title={planName(prev)}>
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </button>
            )}
            {next && (
              <button type="button" className={styles.roundButton} onClick={() => nav.go({ kind: "plan", planId: next.id })} aria-label={`Next ${plan.level}: ${planName(next)}`} title={planName(next)}>
                <ChevronRight className="h-4 w-4" aria-hidden />
              </button>
            )}
            {!archived && (
              <Button variant={reviewFirst ? "primary" : "outline"} size="sm" onClick={() => nav.go({ kind: "review", planId: plan.id })} data-testid="horizon-open-review">
                {reviewLabel}
              </Button>
            )}
            <MoreMenu label="More for this plan" actions={more} testId="horizon-plan-more" />
          </div>
        </div>
      </header>

      {notice && <FinishBanner notice={notice} plan={noticePlan} />}

      {archived && (
        <p className={styles.notice} data-tone="info" data-testid="horizon-archived-note">
          <Info className="h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            {plan.archivedAt
              ? `Archived on ${formatDay(toISODate(new Date(plan.archivedAt)))}. It's kept as history and stays out of your current plans. Restore it to plan in it again.`
              : `Part of an archived plan (${planName(ancestors.find((a) => a.archivedAt) ?? plan)}). It's kept as history.`}
          </span>
          {plan.archivedAt && (
            <Button size="sm" variant="outline" onClick={toggleArchived} data-testid="horizon-restore">
              <ArchiveRestore className="h-3.5 w-3.5" aria-hidden /> Restore
            </Button>
          )}
        </p>
      )}
      {twin && (
        <p className={styles.notice} data-tone="info">
          <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            Another plan also covers {periodLabel(plan)}: “{planName(twin)}”. This can happen when two devices each make one while offline. Nothing was merged for you.
          </span>
          <button type="button" onClick={() => nav.go({ kind: "plan", planId: twin.id })} className={styles.linkButton}>
            Open it
          </button>
        </p>
      )}

      {plan.level !== "week" && (
        <section className={styles.card} aria-labelledby="horizon-direction">
          <SectionHead
            id="horizon-direction"
            title={plan.level === "year" ? "Where this year is going" : "What this month is for"}
            action={
              !archived && (
                <Button variant="subtle" size="sm" onClick={() => nav.go({ kind: "studio", request: { mode: "edit", planId: plan.id } })}>
                  <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                </Button>
              )
            }
          />
          {plan.focus || plan.objectives?.length || plan.outcomes ? (
            <div className={styles.direction}>
              {plan.focus && <p className={styles.directionFocus}>{plan.focus}</p>}
              {plan.objectives?.length ? (
                <ol className={styles.directionList} aria-label="Objectives">
                  {plan.objectives.map((o, i) => (
                    <li key={i}>
                      <span className={styles.listNum} aria-hidden>
                        {i + 1}
                      </span>
                      <span className="min-w-0">{o}</span>
                    </li>
                  ))}
                </ol>
              ) : null}
              {plan.outcomes && (
                <p className={styles.directionOutcome}>
                  <span className={styles.groupLabel}>Expected outcomes</span> {plan.outcomes}
                </p>
              )}
            </div>
          ) : (
            <p className={styles.softNote}>No focus or objectives yet. A line on what this {plan.level} is mainly about makes the rest easier to plan.</p>
          )}
        </section>
      )}

      <section className={styles.card} aria-labelledby="horizon-path-title" data-testid="horizon-path-card">
        <SectionHead
          id="horizon-path-title"
          title={pathTitle}
          hint={pathHint}
          action={
            unplanned.length > 0 && (
              <Button variant="subtle" size="sm" onClick={addUnplanned}>
                <Plus className="h-3.5 w-3.5" aria-hidden /> Add the {count(unplanned.length, plan.level === "year" ? "unplanned month" : "unplanned week", plan.level === "year" ? "unplanned months" : "unplanned weeks")}
              </Button>
            )
          }
        />
        <HorizonPath points={points} label={pathTitle} variant={plan.level === "year" ? "months" : plan.level === "month" ? "weeks" : "days"} onPoint={onPoint} actionName={actionName} highlight={notice?.planId !== plan.id ? notice?.planId : undefined} testId="horizon-path" />
        {plan.level === "year" && points.some((p) => p.elsewhere) && !archived && (
          <p className={styles.softNote}>Some months have a plan that isn&apos;t part of this year. Open one and choose “Part of” to bring it in.</p>
        )}
        {plan.level === "year" && children.some((c) => c.level === "week") && (
          <div className={styles.directWeeks}>
            <p className={styles.groupLabel}>Weeks directly in this year</p>
            <ul>
              {children
                .filter((c) => c.level === "week")
                .map((w) => (
                  <li key={w.id}>
                    <button type="button" className={styles.linkButton} onClick={() => nav.go({ kind: "plan", planId: w.id })}>
                      {planName(w)}
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        )}
        {plan.level === "month" && (
          <div className={styles.calendarToggle}>
            <button type="button" className={styles.linkButton} aria-expanded={calendar} onClick={() => setCalendar((c) => !c)}>
              {calendar ? "Hide the month as a calendar" : "Show the month as a calendar"}
            </button>
            {calendar && <MonthCalendar plan={plan} plans={plans} weekStart={weekStart} today={today} />}
          </div>
        )}
      </section>

      <div className={styles.workspaceGrid}>
        <div className={styles.workspaceMain}>
          {plan.level === "week" ? (
            <>
              <div className={styles.card}>
                <WorkList plan={plan} kind="activity" today={today} readOnly={archived} flash={flash} focusAdd={add} onOpen={setItemReq} canCarry={canCarry} onCarry={() => setCarryOpen(true)} />
              </div>
              <div className={styles.card}>
                <WorkList plan={plan} kind="objective" today={today} readOnly={archived} flash={flash} onOpen={setItemReq} />
              </div>
              <div className={styles.card}>
                <WorkList plan={plan} kind="milestone" today={today} readOnly={archived} flash={flash} onOpen={setItemReq} />
              </div>
            </>
          ) : (
            <>
              <div className={styles.card}>
                <WorkList plan={plan} kind="milestone" today={today} readOnly={archived} flash={flash} onOpen={setItemReq} />
              </div>
              {(plan.level === "month" || activitiesOf(plan).length > 0) && (
                <div className={styles.card}>
                  <WorkList plan={plan} kind="activity" today={today} readOnly={archived} flash={flash} focusAdd={add} onOpen={setItemReq} canCarry={canCarry} onCarry={() => setCarryOpen(true)} />
                </div>
              )}
              {plan.items?.some((i) => i.kind === "objective") && (
                <div className={styles.card}>
                  <WorkList plan={plan} kind="objective" today={today} readOnly={archived} flash={flash} onOpen={setItemReq} />
                </div>
              )}
            </>
          )}

          {plan.level === "month" && dueThisMonth.length > 0 && (
            <section className={styles.card} aria-labelledby="horizon-dates">
              <SectionHead id="horizon-dates" title="Dates this month" hint="From this month and the weeks in it." />
              <ul className={styles.dateList}>
                {dueThisMonth.slice(0, 12).map((d) => (
                  <li key={d.id}>
                    <button type="button" className={styles.dateRow} onClick={() => (d.plan.id === plan.id ? setFlash(d.id) : nav.go({ kind: "plan", planId: d.plan.id, item: d.id }))}>
                      <span className={cn(styles.dateDay, d.done && styles.doneDay, !d.done && d.date < today && styles.lateText)}>{formatDayShort(d.date)}</span>
                      <span className="min-w-0">
                        <span className={cn(styles.dateTitle, d.done && styles.doneText)}>
                          {d.milestone && <Flag className="h-3.5 w-3.5 shrink-0" aria-label="Milestone" />} {d.title}
                        </span>
                        <span className={styles.dateMeta}>
                          {d.done ? "Done · " : ""}
                          {planName(d.plan)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {dueThisMonth.length > 12 && <p className={styles.softNote}>and {dueThisMonth.length - 12} more</p>}
            </section>
          )}

          {pvr && (
            <section className={cn(styles.card, styles.recorded)} aria-labelledby="horizon-recorded" data-testid="horizon-recorded">
              <SectionHead
                id="horizon-recorded"
                title="My recorded progress"
                icon={NotebookPen}
                hint={`What your Daily Journal recorded on these dates, beside what this ${plan.level} planned. Recorded time is what you did; it doesn't tick anything off here.`}
              />
              <dl className={styles.recordedStats}>
                <div>
                  <dt>Days logged</dt>
                  <dd>{pvr.recorded.days}</dd>
                </div>
                <div>
                  <dt>Hours logged</dt>
                  <dd>{pvr.recorded.hours ? formatHours(pvr.recorded.hours) : "0"}</dd>
                </div>
                <div>
                  <dt>Topics finished</dt>
                  <dd>{pvr.recorded.topics}</dd>
                </div>
              </dl>
              {plan.level === "week" && <RecordedDays plan={plan} today={today} />}
              {pvr.rows.length > 0 ? (
                <details className={styles.bySubject} data-testid="horizon-by-subject">
                  <summary className={styles.bySubjectSummary}>
                    Planned and recorded, by subject <span className={styles.sectionCount}>· {count(pvr.rows.length, "subject", "subjects")}</span>
                  </summary>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <caption className="sr-only">Planned activities and recorded hours by subject</caption>
                    <thead>
                      <tr>
                        <th scope="col">Subject</th>
                        <th scope="col" className={styles.num}>
                          Planned (done)
                        </th>
                        <th scope="col" className={styles.num}>
                          Recorded
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {pvr.rows.map((r) => (
                        <tr key={r.subjectId}>
                          <td>{r.name}</td>
                          <td className={styles.num}>{r.planned ? `${r.planned} (${r.done})` : "—"}</td>
                          <td className={styles.num}>{r.hours ? formatHours(r.hours) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                </details>
              ) : (
                <p className={styles.softNote}>Give activities a subject to see them next to the hours your journal recorded for it.</p>
              )}
            </section>
          )}

          {!archived ? (
            <section className={cn(styles.card, styles.reviewCard)} aria-labelledby="horizon-review-card">
              <SectionHead
                id="horizon-review-card"
                title={plan.review?.reviewedAt ? "Your review" : `Review this ${plan.level}`}
                hint={
                  plan.review?.reviewedAt
                    ? `Finished on ${formatDay(toISODate(new Date(plan.review.reviewedAt)))}. You can open it again and change your answers.`
                    : timing.state === "ended"
                      ? `This ${plan.level} has ended. See what you planned, completed and recorded, and choose what to take forward.`
                      : timing.state === "current"
                        ? `On its last day, or whenever you're ready: what you planned, completed and recorded, then three short questions.`
                        : `This ${plan.level} hasn't started yet. Its review opens any time.`
                }
              />
              <div className={styles.reviewCardActions}>
                <Button variant={reviewFirst ? "primary" : "outline"} onClick={() => nav.go({ kind: "review", planId: plan.id })}>
                  {plan.review?.reviewedAt ? "Open the review" : reviewLabel}
                </Button>
                {plan.level !== "year" &&
                  (next ? (
                    <Button variant="subtle" onClick={() => nav.go({ kind: "plan", planId: next.id })}>
                      Open {planName(next)} <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                    </Button>
                  ) : (
                    <Button variant="subtle" onClick={planNext}>
                      <Plus className="h-3.5 w-3.5" aria-hidden /> Plan the next {plan.level}
                    </Button>
                  ))}
              </div>
            </section>
          ) : (
            plan.review && (
              <section className={styles.card} aria-labelledby="horizon-review-card">
                <SectionHead id="horizon-review-card" title="Review" />
                <Button variant="outline" onClick={() => nav.go({ kind: "review", planId: plan.id })}>
                  Read the review
                </Button>
              </section>
            )
          )}
        </div>

        <aside className={styles.workspaceSide} aria-label="About this plan">
          <section className={styles.card} aria-labelledby="horizon-progress">
            <SectionHead id="horizon-progress" title="Progress" hint="Planned work only. Goals measure their own progress." level={2} />
            <ExecutionBar counts={counts} label={hasChildren ? (plan.level === "year" ? "Planned work done, with its months and weeks" : "Planned work done, with its weeks") : "Planned work done"} />
            <dl className={styles.stats}>
              <Stat label="Completed" value={counts.completed} tone="done" />
              <Stat label="In progress" value={counts.inProgress} />
              <Stat label="Not started" value={counts.notStarted} />
              <Stat label="Past their date" value={counts.overdue} tone={counts.overdue ? "late" : undefined} />
            </dl>
            {counts.deferred > 0 && (
              <p className={styles.softNote}>
                {counts.deferred} deferred{counts.carried ? `, ${counts.carried} of them carried forward` : ""}. They count as not done here.
              </p>
            )}
            {hasChildren && own.total > 0 && (
              <p className={styles.softNote}>
                In this {plan.level}&apos;s own list: {own.completed} of {own.total} done.
              </p>
            )}
            {counts.objectives > 0 && (
              <p className={styles.softLine}>
                <Target className="h-3.5 w-3.5" aria-hidden /> {counts.objectivesDone} of {counts.objectives} {counts.objectives === 1 ? "objective" : "objectives"} complete
              </p>
            )}
            {counts.milestones > 0 && (
              <p className={styles.softLine}>
                <Flag className="h-3.5 w-3.5" aria-hidden /> {counts.milestonesDone} of {counts.milestones} milestones reached
                {counts.milestonesOverdue ? ` · ${counts.milestonesOverdue} past their date` : ""}
              </p>
            )}
            <div className={styles.timeGone}>
              <p className={styles.timeGoneHead}>
                <span>Time gone</span>
                <span>
                  {timing.state === "upcoming" ? `Starts ${formatDay(plan.start)}` : timing.state === "ended" ? `Ended ${formatDay(plan.end)}` : `${count(timing.daysLeft, "day", "days")} left`}
                </span>
              </p>
              <span className={styles.timeBar} aria-hidden>
                <span style={{ width: `${timing.elapsedPct}%` }} />
              </span>
            </div>
          </section>

          <section className={styles.card} aria-labelledby="horizon-goals">
            <SectionHead
              id="horizon-goals"
              title="Goals it works towards"
              hint="Their progress comes from Short Term Goals and is never changed by this plan."
              action={
                !archived && (
                  <Button variant="subtle" size="sm" onClick={() => nav.go({ kind: "studio", request: { mode: "edit", planId: plan.id } })}>
                    {linkedGoals.length ? "Change" : "Link goals"}
                  </Button>
                )
              }
            />
            {linkedGoals.length === 0 && viaItems.length === 0 ? (
              <p className={styles.softNote}>No goals linked.</p>
            ) : (
              <ul className={styles.goalList}>
                {[...linkedGoals, ...viaItems].map((g) => {
                  const p = computeGoalProgress(g, goalData, today);
                  const mine = plannedFor(g.id);
                  return (
                    <li key={g.id} className={styles.goalItem}>
                      <Link href={`/goals?goal=${encodeURIComponent(g.id)}`} className={styles.goalLink}>
                        <Target className="h-4 w-4 shrink-0" aria-hidden />
                        <span className="min-w-0 flex-1">{g.title}</span>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden />
                      </Link>
                      <dl className={styles.goalFacts}>
                        <div>
                          <dt>Goal achievement (from Short Term Goals)</dt>
                          <dd>{g.status === "Completed" ? "Completed" : p.pct == null ? healthLabel(p.health) : `${p.pct}%`}</dd>
                        </div>
                        <div>
                          <dt>Planned for it here</dt>
                          <dd>{mine.total ? `${mine.done} of ${mine.total} done` : "No activities yet"}</dd>
                        </div>
                      </dl>
                      {!(plan.goalIds ?? []).includes(g.id) && <p className={styles.softNote}>Linked through an activity.</p>}
                    </li>
                  );
                })}
              </ul>
            )}
            {plan.level === "week" && (plan.items ?? []).some((i) => i.kind !== "activity") && (
              <p className={styles.sharedNote}>
                <Info className="h-3.5 w-3.5 shrink-0" aria-hidden /> This week&apos;s objectives and milestones are shared with Short Term Goals: one record, shown in both places.
              </p>
            )}
          </section>

          <section className={styles.card} aria-labelledby="horizon-where">
            <SectionHead id="horizon-where" title="Where it sits" />
            <div className={styles.where}>
              {parent ? (
                <p>
                  Part of{" "}
                  <button type="button" onClick={() => nav.go({ kind: "plan", planId: parent.id })} className={styles.linkButton}>
                    {planName(parent)}
                  </button>
                  {!archived && (
                    <>
                      {" · "}
                      <button type="button" onClick={() => setPlanParent([plan.id], undefined)} className={styles.quietButton}>
                        take it out
                      </button>
                    </>
                  )}
                </p>
              ) : plan.level === "year" ? (
                <p>A yearly plan sits at the top.</p>
              ) : (
                <p>
                  On its own.
                  {offerParentPlan && (
                    <>
                      {" "}
                      <button type="button" onClick={() => setPlanParent([plan.id], offerParentPlan.id)} className={styles.linkButton}>
                        Add it to {planName(offerParentPlan)}
                      </button>
                    </>
                  )}
                </p>
              )}
              {plan.level !== "week" && <p>{children.length ? `Contains ${count(children.length, "plan", "plans")}${subtree.size - 1 > children.length ? ` (${subtree.size - 1} in all)` : ""}.` : `No ${plan.level === "year" ? "monthly" : "weekly"} plans in it yet.`}</p>}
              {plan.level === "week" && !next && !archived && (
                <button type="button" onClick={planNext} className={styles.linkButton}>
                  <Plus className="h-3.5 w-3.5" aria-hidden /> Plan the week after
                </button>
              )}
            </div>
          </section>

          {plan.notes && (
            <section className={styles.card} aria-labelledby="horizon-notes">
              <SectionHead id="horizon-notes" title="Notes" />
              <p className={styles.notesText}>{plan.notes}</p>
            </section>
          )}

          <WorkspaceSaveState plan={plan} />
        </aside>
      </div>

      <ItemForm request={itemReq} onClose={() => setItemReq(null)} />
      <CarrySheet plan={plan} open={carryOpen} onClose={() => setCarryOpen(false)} />
      <DeletePlanDialog
        plan={plan}
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onDeleted={() => {
          setDeleteOpen(false);
          toast({ title: "Plan deleted" });
          nav.markGone(plan.id);
          nav.leave(parent ? { kind: "plan", planId: parent.id } : { kind: "library", level: plan.level, find: false, overdue: false }, { replace: true });
        }}
      />
      <DuplicatePlanDialog
        plan={plan}
        open={duplicateOpen}
        onClose={() => setDuplicateOpen(false)}
        onDone={(id) => {
          setDuplicateOpen(false);
          nav.go({ kind: "plan", planId: id });
        }}
      />
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: "done" | "late" }) {
  return (
    <div className={styles.stat} data-tone={tone}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/** The week's days as the journal recorded them: hours, or nothing logged, never mixed with the plan. */
function RecordedDays({ plan, today }: { plan: RoadmapPlan; today: string }) {
  const journal = useChronicle((s) => s.journal);
  const byDate = useMemo(() => new Map(journal.map((e) => [e.date, e] as const)), [journal]);
  return (
    <ol className={styles.recordedDays} aria-label="Recorded each day">
      {daysOf(plan).map((d) => {
        const e = d <= today ? byDate.get(d) : undefined;
        const name = new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short" });
        return (
          <li key={d} data-today={d === today ? "true" : undefined} data-logged={e ? "true" : undefined}>
            <span className={styles.recordedDay}>
              {name} {Number(d.slice(8))}
            </span>
            {e ? (
              <Link href={`/journal/${d}`} className={styles.recordedLink}>
                {e.totalHours > 0 ? formatHours(e.totalHours) : "Logged"}
              </Link>
            ) : (
              <span className={styles.recordedNone}>{d <= today ? "Not logged" : "To come"}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * How the plan's last change stands: on this device, on its way, in the
 * account, or not kept by this browser (with Try again, which writes the
 * plans again). Only this listens to the sync.
 */
function WorkspaceSaveState({ plan }: { plan: RoadmapPlan }) {
  const { mode } = useAccount();
  const { sync } = useSyncStatus();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(mode !== "demo" && didAccountSnapshotWriteFail());
  }, [plan.updatedAt, mode]);
  const words = savedWords(plan.updatedAt, { mode, status: sync.status, pending: sync.pending, lastSyncedAt: sync.lastSyncedAt }, failed);
  return (
    <p className={styles.updated}>
      <span>Updated {formatDay(toISODate(new Date(plan.updatedAt)))}</span>
      <SaveBadge
        words={words}
        testId="horizon-plan-save"
        onRetry={() => {
          useChronicle.setState((s) => ({ plans: [...s.plans] }));
          setFailed(mode !== "demo" && didAccountSnapshotWriteFail());
        }}
      />
    </p>
  );
}
