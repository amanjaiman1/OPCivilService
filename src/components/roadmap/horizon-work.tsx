"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, BookOpen, ChevronDown, CornerDownRight, Eye, Flag, Forward, Pencil, Plus, Target } from "lucide-react";
import type { ISODate, PlanItem, PlanItemKind, PlanItemStatus, RoadmapPlan } from "@/lib/types";
import { useChronicle } from "@/lib/store";
import {
  ITEM_STATUSES,
  LIMITS,
  STATUS_LABEL,
  blankItem,
  findItem,
  formatDay,
  formatDayShort,
  isCarried,
  isISODate,
  isOverdue,
  outsidePlan,
  planName,
} from "@/lib/roadmap";
import { ITEM_MEANING, splitLines } from "@/lib/horizon";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { cn, formatHours } from "@/lib/utils";
import { SectionHead, prefersReducedMotion, useHorizon } from "./horizon-bits";
import type { ItemFormRequest } from "./item-form";
import styles from "./horizon.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT HORIZON — the work in a plan
   Activities, a week's objectives, or milestones, as a sequence to work
   through. Each has a control to mark it done (or reached) and to undo
   that, its title, its date and priority when they matter, and where
   it came from or went. Pressing the title opens its details in place:
   the status (in progress, deferred and the rest), its notes, the
   journal days linked to it, the goal it serves, Move up and Move down,
   and Edit details for everything else. Marking work done draws a check
   once; reaching a milestone gives a small burst. Nothing here ever
   completes a goal: a goal's own steps are ticked in Short Term Goals.
   ════════════════════════════════════════════════════════════════ */

const TITLE: Record<PlanItemKind, string> = { activity: "My activities", objective: "Objectives", milestone: "Milestones" };

export function WorkList({
  plan,
  kind,
  today,
  readOnly,
  flash,
  focusAdd,
  onOpen,
  onCarry,
  canCarry,
  headingLevel = 2,
}: {
  plan: RoadmapPlan;
  kind: PlanItemKind;
  today: ISODate;
  readOnly: boolean;
  /** An item to bring into view and mark for a moment. */
  flash?: string;
  focusAdd?: boolean;
  onOpen: (req: ItemFormRequest) => void;
  onCarry?: () => void;
  canCarry?: boolean;
  headingLevel?: 2 | 3;
}) {
  const plans = useChronicle((s) => s.plans);
  const goals = useChronicle((s) => s.goals);
  const subjects = useChronicle((s) => s.subjects);
  const journal = useChronicle((s) => s.journal);
  const savePlanItem = useChronicle((s) => s.savePlanItem);
  const setPlanItemStatus = useChronicle((s) => s.setPlanItemStatus);
  const movePlanItem = useChronicle((s) => s.movePlanItem);
  const nav = useHorizon();
  const toast = useToast();
  const items = useMemo(() => (plan.items ?? []).filter((i) => i.kind === kind), [plan.items, kind]);
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [lit, setLit] = useState<string | undefined>(flash);
  const [just, setJust] = useState<Set<string>>(() => new Set());
  const [said, setSaid] = useState("");
  const addRef = useRef<HTMLInputElement>(null);
  const full = (plan.items?.length ?? 0) >= LIMITS.items;
  const isMilestone = kind === "milestone";
  const noun = kind;
  const article = kind === "milestone" ? "a" : "an";
  const done = items.filter((i) => i.status === "completed").length;
  const hid = `work-${kind}-${plan.id}`;
  const journalDays = useMemo(() => new Map(journal.map((e) => [e.date, e] as const)), [journal]);

  useEffect(() => {
    if (!flash || !items.some((i) => i.id === flash)) return;
    setLit(flash);
    setOpen((o) => o ?? null);
    const el = document.getElementById(`item-${flash}`);
    el?.scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    const t = window.setTimeout(() => setLit(undefined), 2600);
    return () => window.clearTimeout(t);
  }, [flash, items]);

  const focusOnce = useRef(focusAdd);
  useEffect(() => {
    if (!focusOnce.current || readOnly) return;
    focusOnce.current = false;
    const t = window.setTimeout(() => {
      addRef.current?.scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
      addRef.current?.focus({ preventScroll: true });
    }, 120);
    return () => window.clearTimeout(t);
  }, [readOnly]);

  function add(titles: string[]) {
    const room = LIMITS.items - (plan.items?.length ?? 0);
    const list = titles.map((t) => t.trim()).filter(Boolean);
    if (!list.length || room <= 0) return;
    const long = list.find((t) => t.length > LIMITS.itemTitle);
    if (long) {
      toast({ title: `Keep each ${noun} under ${LIMITS.itemTitle} characters`, description: `“${long.slice(0, 40)}…” is longer. Nothing was added.` });
      return;
    }
    for (const t of list.slice(0, room)) {
      const item = blankItem(kind, t);
      if (isISODate(due)) item.targetDate = due;
      savePlanItem(plan.id, item);
    }
    if (list.length > 1) toast({ title: `${Math.min(list.length, room)} ${kind === "activity" ? "activities" : `${kind}s`} added` });
    setTitle("");
    setDue("");
    requestAnimationFrame(() => addRef.current?.focus());
  }

  function toggle(it: PlanItem) {
    const finishing = it.status !== "completed";
    setPlanItemStatus(plan.id, it.id, finishing ? "completed" : "notStarted");
    setSaid(finishing ? (isMilestone ? `“${it.title}” reached.` : `“${it.title}” done.`) : `“${it.title}” reopened.`);
    if (finishing) {
      setJust((s) => new Set(s).add(it.id));
      window.setTimeout(
        () =>
          setJust((s) => {
            const n = new Set(s);
            n.delete(it.id);
            return n;
          }),
        1400,
      );
    }
  }

  const H = headingLevel === 2 ? 2 : 3;
  return (
    <section className={styles.work} aria-labelledby={hid} data-kind={kind} data-testid={`horizon-work-${kind}`}>
      <SectionHead
        id={hid}
        level={H}
        title={TITLE[kind]}
        count={items.length ? `${done} of ${items.length} ${isMilestone ? "reached" : kind === "objective" ? "complete" : "done"}` : undefined}
        hint={
          kind === "activity"
            ? plan.level === "week"
              ? "What you'll actually do this week."
              : `Work planned for the ${plan.level} as a whole. Each week can have its own list too.`
            : kind === "objective"
              ? plan.level === "week"
                ? `${ITEM_MEANING.objective} These also appear in Short Term Goals, as one shared record: tick one here or there and both show it.`
                : ITEM_MEANING.objective
              : plan.level === "week"
                ? `${ITEM_MEANING.milestone} A week's milestones also appear in Short Term Goals, as one shared record.`
                : `${ITEM_MEANING.milestone} Checkpoints with a date: “Finish Unit 1 by the 31st”.`
        }
        action={
          canCarry && onCarry && !readOnly ? (
            <Button variant="subtle" size="sm" onClick={onCarry}>
              <Forward className="h-3.5 w-3.5" aria-hidden /> Carry unfinished forward
            </Button>
          ) : undefined
        }
      />
      <p className="sr-only" role="status" aria-live="polite">
        {said}
      </p>

      {items.length > 0 ? (
        <ol className={styles.workList}>
          {items.map((it, i) => {
            const carried = isCarried(plans, it);
            const overdue = isOverdue(it, plan, today);
            const goal = it.goalId ? goals.find((g) => g.id === it.goalId) : undefined;
            const goalMilestone = goal?.milestones?.find((m) => m.id === it.goalMilestoneId);
            const subject = it.subjectId ? subjects.find((s) => s.id === it.subjectId) : undefined;
            const to = carried ? findItem(plans, it.carriedTo) : null;
            const from = it.carriedFrom ? findItem(plans, it.carriedFrom) : null;
            const isDone = it.status === "completed";
            const expanded = open === it.id;
            const detailsId = `item-${it.id}-details`;
            return (
              <li
                key={it.id}
                id={`item-${it.id}`}
                className={styles.workItem}
                data-status={it.status}
                data-kind={kind}
                data-carried={carried ? "true" : undefined}
                data-highlight={lit === it.id ? "true" : undefined}
                data-just={just.has(it.id) ? "true" : undefined}
                data-testid="horizon-item"
              >
                <button
                  type="button"
                  onClick={() => toggle(it)}
                  disabled={carried || readOnly}
                  aria-pressed={isDone}
                  aria-label={isDone ? `Mark “${it.title}” not done` : isMilestone ? `Mark “${it.title}” reached` : `Mark “${it.title}” complete`}
                  className={styles.check}
                  data-shape={isMilestone ? "round" : "square"}
                >
                  <span className={styles.checkBox}>
                    {isDone && (
                      <svg viewBox="0 0 16 16" className={styles.checkMark} aria-hidden>
                        <path d="M3.5 8.5l3 3 6-7" pathLength={1} />
                      </svg>
                    )}
                    {isMilestone && !isDone && <Flag className="h-3 w-3" aria-hidden />}
                  </span>
                  {isMilestone && just.has(it.id) && (
                    <span className={styles.burst} aria-hidden>
                      {[0, 1, 2, 3, 4, 5].map((n) => (
                        <span key={n} style={{ "--a": `${n * 60}deg` } as React.CSSProperties} />
                      ))}
                    </span>
                  )}
                </button>
                <div className={styles.workBody}>
                  <button type="button" className={styles.workTitle} aria-expanded={expanded} aria-controls={detailsId} onClick={() => setOpen(expanded ? null : it.id)}>
                    <span className={cn(styles.workTitleText, isDone && styles.doneText)}>{it.title}</span>
                    <ChevronDown className={cn(styles.workChevron, expanded && "rotate-180")} aria-hidden />
                  </button>
                  <p className={styles.workMeta}>
                    {(it.status === "inProgress" || it.status === "deferred") && !carried && (
                      <span className={styles.statusChip} data-status={it.status}>
                        {STATUS_LABEL[it.status]}
                      </span>
                    )}
                    {(it.targetDate || overdue) && (
                      <span className={cn(overdue && styles.lateText)}>
                        {overdue
                          ? it.targetDate
                            ? `Planned for ${formatDayShort(it.targetDate)}, still open`
                            : `Still open after the ${plan.level} ended`
                          : `${isMilestone ? "Due" : "By"} ${formatDayShort(it.targetDate!)}`}
                      </span>
                    )}
                    {kind === "activity" && it.priority && it.priority !== "Medium" && <span>{it.priority} priority</span>}
                    {outsidePlan(it, plan) && <span className={styles.lateText}>Outside this {plan.level}</span>}
                    {subject && <span>{subject.name}</span>}
                    {it.category && <span>{it.category}</span>}
                    {goal && (
                      <span className={styles.metaGoal}>
                        <Target className="h-3 w-3 shrink-0" aria-hidden /> Serves “{goal.title}”
                      </span>
                    )}
                    {(it.journalDates?.length ?? 0) > 0 && (
                      <span>
                        <BookOpen className="inline h-3 w-3 align-[-1px]" aria-hidden /> {it.journalDates!.length} journal day{it.journalDates!.length === 1 ? "" : "s"}
                      </span>
                    )}
                    {from && (
                      <span>
                        <CornerDownRight className="inline h-3 w-3 align-[-1px]" aria-hidden /> From {planName(from.plan)}
                      </span>
                    )}
                    {to && (
                      <button type="button" className={styles.metaLink} onClick={() => nav.go({ kind: "plan", planId: to.plan.id, item: to.item.id })}>
                        <Forward className="inline h-3 w-3 align-[-1px]" aria-hidden /> Carried to {planName(to.plan)}
                      </button>
                    )}
                  </p>
                  {isDone && goalMilestone && !goalMilestone.doneOn && goal && (
                    <p className={styles.goalNote}>
                      Done here. The goal&apos;s step “{goalMilestone.title}” is still open:{" "}
                      <Link href={`/goals?goal=${encodeURIComponent(goal.id)}`} className={styles.inlineLink}>
                        tick it in Short Term Goals
                      </Link>{" "}
                      if it&apos;s finished.
                    </p>
                  )}
                  {expanded && (
                    <div id={detailsId} className={styles.workDetails}>
                      {it.description && <p className={styles.workDesc}>{it.description}</p>}
                      {it.notes && <p className={styles.workNotes}>{it.notes}</p>}
                      {kind !== "milestone" && (
                        <label className={styles.inlineField}>
                          <span>Status</span>
                          <Select
                            value={it.status}
                            onChange={(e) => {
                              const v = e.target.value as PlanItemStatus;
                              setPlanItemStatus(plan.id, it.id, v);
                              setSaid(`“${it.title}”: ${STATUS_LABEL[v].toLowerCase()}.`);
                              if (v === "completed") setJust((s) => new Set(s).add(it.id));
                            }}
                            disabled={carried || readOnly}
                            aria-label={`Status of “${it.title}”`}
                            className="h-9 w-auto min-w-[9rem] py-1 text-[0.8rem]"
                          >
                            {ITEM_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {STATUS_LABEL[st]}
                              </option>
                            ))}
                          </Select>
                        </label>
                      )}
                      {carried && <p className={styles.softNote}>Carried forward. Bring it back here from Edit details to change it.</p>}
                      {it.status === "completed" && it.completedOn && <p className={styles.softNote}>Completed on {formatDay(it.completedOn)}.</p>}
                      {(it.journalDates?.length ?? 0) > 0 && (
                        <p className={styles.softNote}>
                          Journal days:{" "}
                          {it.journalDates!.map((d, j) => (
                            <span key={d}>
                              {j > 0 && ", "}
                              {journalDays.has(d) ? (
                                <Link href={`/journal/${d}`} className={styles.inlineLink}>
                                  {formatDayShort(d)}
                                  {journalDays.get(d)!.totalHours > 0 ? ` (${formatHours(journalDays.get(d)!.totalHours)})` : ""}
                                </Link>
                              ) : (
                                formatDayShort(d)
                              )}
                            </span>
                          ))}
                          . Linking a day records where you did the work; it doesn&apos;t mark it done.
                        </p>
                      )}
                      {goal && (
                        <p className={styles.softNote}>
                          A link to the goal “{goal.title}”. Its progress comes from Short Term Goals and doesn&apos;t change when this is done.{" "}
                          <Link href={`/goals?goal=${encodeURIComponent(goal.id)}`} className={styles.inlineLink}>
                            Open the goal
                          </Link>
                        </p>
                      )}
                      <div className={styles.workDetailActions}>
                        {!readOnly && (
                          <>
                            <Button variant="subtle" size="sm" onClick={() => movePlanItem(plan.id, it.id, -1)} disabled={i === 0} aria-label={`Move “${it.title}” up`}>
                              <ArrowUp className="h-3.5 w-3.5" aria-hidden /> Up
                            </Button>
                            <Button variant="subtle" size="sm" onClick={() => movePlanItem(plan.id, it.id, 1)} disabled={i === items.length - 1} aria-label={`Move “${it.title}” down`}>
                              <ArrowDown className="h-3.5 w-3.5" aria-hidden /> Down
                            </Button>
                          </>
                        )}
                        <Button variant="ghost" size="sm" onClick={() => onOpen({ planId: plan.id, item: it })}>
                          {readOnly ? <Eye className="h-3.5 w-3.5" aria-hidden /> : <Pencil className="h-3.5 w-3.5" aria-hidden />} {readOnly ? "See all details" : "Edit details"}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
                <button type="button" onClick={() => onOpen({ planId: plan.id, item: it })} aria-label={readOnly ? `View “${it.title}”` : `Edit “${it.title}”`} className={styles.rowIcon}>
                  {readOnly ? <Eye className="h-4 w-4" aria-hidden /> : <Pencil className="h-4 w-4" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        readOnly && <p className={styles.softNote}>No {kind === "activity" ? "activities" : `${kind}s`}.</p>
      )}

      {!readOnly && (
        <form
          className={styles.quickAdd}
          onSubmit={(e) => {
            e.preventDefault();
            add([title]);
          }}
        >
          <Input
            ref={addRef}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onPaste={(e) => {
              const lines = splitLines(e.clipboardData.getData("text"));
              if (lines.length < 2) return;
              e.preventDefault();
              add(lines);
            }}
            placeholder={items.length ? `Add ${article} ${noun}…` : kind === "activity" ? "Add your first activity, e.g. Read chapter 1" : `Add ${article} ${noun}…`}
            aria-label={`New ${noun}`}
            maxLength={LIMITS.itemTitle}
            className={styles.quickInput}
            disabled={full}
            data-testid={`horizon-new-${kind}`}
          />
          <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label={isMilestone ? "Due date (optional)" : "Target date (optional)"} className={styles.quickDate} disabled={full} />
          <Button type="submit" variant="ghost" disabled={!title.trim() || full} aria-label={`Add ${noun}`} className={styles.quickButton}>
            <Plus className="h-4 w-4" aria-hidden /> Add
          </Button>
        </form>
      )}
      {full && !readOnly && <p className={styles.softNote}>A plan holds up to {LIMITS.items} items. Split the work across another plan.</p>}
    </section>
  );
}
