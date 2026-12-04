"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, Check, CheckCircle2, CircleDashed, Flag, Forward, NotebookPen, Target, TriangleAlert } from "lucide-react";
import type { PlanItem, PlanReview, RoadmapPlan } from "@/lib/types";
import { useChronicle } from "@/lib/store";
import { batchAccountWrites, didAccountSnapshotWriteFail, getActiveAccountId } from "@/lib/account/scope";
import { useAccount } from "@/components/account/account-session";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/form";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { carryable, formatDay, formatDayShort, isArchived, periodLabel, planName, timingOf } from "@/lib/roadmap";
import { count, periodNoun, reviewEvidence } from "@/lib/horizon";
import { formatHours, toISODate } from "@/lib/utils";
import { LevelMark, useHorizon } from "./horizon-bits";
import { CarrySheet } from "./horizon-carry";
import { dropReview, keepReview, keptReview } from "./horizon-drafts";
import { PlanReviewEvidence } from "./plan-review-evidence";
import { useToday } from "./shared";
import styles from "./horizon.module.css";
import { useUnsavedWork } from "@/lib/work-in-progress";

/* ════════════════════════════════════════════════════════════════
   PROJECT HORIZON — looking back
   The evidence first, from the records themselves, kept apart:
     What you planned     every objective, activity and milestone
     What you completed   only what you ticked off
     What you recorded    the Daily Journal's days, hours and topics
                          for these dates (recorded isn't completed)
     What remains         still open, deferred, carried forward
   Then three questions, all optional: What went well? What would you
   improve? What matters most next? Finish review saves the answers
   with a frozen copy of the evidence (the store's savePlanReview), reads
   them back to be sure, and returns to the plan, offering the next
   period. No score, no verdict, no praise that isn't in the records.
   ════════════════════════════════════════════════════════════════ */

type Answers = Required<Pick<PlanReview, "wentWell" | "improve" | "nextPriorities">>;

export function HorizonReview({ plan, plans, onFinished }: { plan: RoadmapPlan; plans: RoadmapPlan[]; onFinished: (r: { planId: string; savedAt: string }) => void }) {
  const journal = useChronicle((s) => s.journal);
  const today = useToday();
  const nav = useHorizon();
  const confirm = useConfirm();
  const { mode, accountId } = useAccount();
  const archived = isArchived(plans, plan);
  const evidence = useMemo(() => reviewEvidence(plans, plan, journal, today), [plans, plan, journal, today]);
  const initial: Answers = { wentWell: plan.review?.wentWell ?? "", improve: plan.review?.improve ?? "", nextPriorities: plan.review?.nextPriorities ?? "" };
  const kept = keptReview(accountId, plan.id) as Answers | null;
  const [answers, setAnswersRaw] = useState<Answers>(() => kept ?? initial);
  const answersRef = useRef(answers);
  const setAnswers = (a: Answers) => {
    answersRef.current = a;
    setAnswersRaw(a);
  };
  const [phase, setPhase] = useState<"idle" | "saving">("idle");
  const [problem, setProblem] = useState<string | null>(null);
  const [carryOpen, setCarryOpen] = useState(false);
  const busy = useRef(false);
  const finished = useRef(false);
  const owner = useRef(getActiveAccountId());
  const dirty = answers.wentWell !== initial.wentWell || answers.improve !== initial.improve || answers.nextPriorities !== initial.nextPriorities;
  const t = timingOf(plan, today);
  const noun = plan.level;
  const canCarry = !archived && plan.level !== "year" && carryable(plans, plan).length > 0;
  const reviewedOn = plan.review?.reviewedAt ? formatDay(toISODate(new Date(plan.review.reviewedAt))) : null;

  // Unsaved changes: nothing that waits for a calm moment (a release's announcement) interrupts them.
  useUnsavedWork("horizon-review", dirty, "Your weekly review");

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (finished.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Left without Finish review: the answers wait here for when it's opened again.
  useEffect(
    () => () => {
      if (finished.current || !accountId) return;
      const a = answersRef.current;
      if (a.wentWell !== initial.wentWell || a.improve !== initial.improve || a.nextPriorities !== initial.nextPriorities) keepReview(accountId, plan.id, a);
      else dropReview(plan.id);
    },
    // As it closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  async function back() {
    if (dirty && !archived) {
      const ok = await confirm({
        title: "Leave the review without finishing it?",
        description: "What you've written here isn't saved yet. It's kept until you come back, or you can let it go.",
        confirmLabel: "Leave",
        cancelLabel: "Keep writing",
        tone: "default",
        consequence: "Your answers wait here until you finish the review.",
      });
      if (!ok) return;
    }
    nav.leave({ kind: "plan", planId: plan.id }, { replace: true });
  }

  function finish() {
    if (busy.current || finished.current || archived) return;
    busy.current = true;
    setPhase("saving");
    setProblem(null);
    try {
      if (getActiveAccountId() !== owner.current) {
        setProblem("Another account is open now, so this review wasn't saved to it.");
        return;
      }
      const a = answersRef.current;
      const store = useChronicle.getState();
      const before = store.plans;
      if (!before.some((p) => p.id === plan.id)) {
        setProblem("This plan was deleted in another tab or on another device, so the review can't be saved.");
        return;
      }
      const stamp = before.find((p) => p.id === plan.id)?.review?.reviewedAt ?? "";
      batchAccountWrites(() => store.savePlanReview(plan.id, { wentWell: a.wentWell, improve: a.improve, nextPriorities: a.nextPriorities }));
      const saved = useChronicle.getState().plans.find((p) => p.id === plan.id);
      const r = saved?.review;
      const same = (x: string | undefined, y: string) => (x ?? "") === y.trim();
      if (!r?.reviewedAt || r.reviewedAt === stamp || !r.snapshot || !same(r.wentWell, a.wentWell) || !same(r.improve, a.improve) || !same(r.nextPriorities, a.nextPriorities)) {
        setProblem("Something went wrong while saving the review. What you wrote is still here. Try again.");
        return;
      }
      if (mode !== "demo" && didAccountSnapshotWriteFail()) {
        useChronicle.setState({ plans: before });
        setProblem("This browser didn't keep the review, so it isn't saved yet. What you wrote is still here. Try again.");
        return;
      }
      finished.current = true;
      dropReview(plan.id);
      onFinished({ planId: plan.id, savedAt: saved!.updatedAt });
    } catch {
      setProblem("Something went wrong while saving the review. What you wrote is still here. Try again.");
    } finally {
      busy.current = false;
      setPhase("idle");
    }
  }

  const planned = evidence.planned;
  const completed = evidence.completed;
  const plannedCount = planned.activity.length + planned.objective.length + planned.milestone.length;
  const completedCount = completed.activity.length + completed.objective.length + completed.milestone.length;
  const remaining = evidence.open.length + evidence.deferred.length + evidence.carried.length;
  const rec = evidence.recorded;

  return (
    <div className={styles.view} data-testid="horizon-review">
      <button type="button" className={styles.backLink} onClick={() => void back()}>
        <ArrowLeft className="h-4 w-4" aria-hidden /> {planName(plan)}
      </button>
      <header className={styles.reviewHead}>
        <p className={styles.eyebrow}>
          <LevelMark level={plan.level} className={styles.inlineMark} /> Review and reflection
        </p>
        <h1 className={styles.pageTitle}>Review {periodNoun(plan.level)}</h1>
        <p className={styles.pageLede}>
          {planName(plan)} · {periodLabel(plan)}
          {t.state === "current" ? ` · ${t.daysLeft === 0 ? "its last day" : `${count(t.daysLeft, "day", "days")} left`}` : t.state === "upcoming" ? " · it hasn't started yet" : ` · ended ${formatDay(plan.end)}`}
        </p>
        {reviewedOn && <p className={styles.softNote}>You last finished this review on {reviewedOn}. Finishing again keeps your answers and takes a fresh copy of the evidence.</p>}
      </header>

      {archived && (
        <p className={styles.notice} data-tone="info">
          <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden /> This plan is archived, so its review can be read but not changed.
        </p>
      )}

      <section className={styles.evidence} aria-labelledby="horizon-evidence-title">
        <h2 id="horizon-evidence-title" className="sr-only">
          The evidence
        </h2>
        <EvidencePanel id="planned" title="What you planned" figure={count(plannedCount, "item", "items")} icon={<CircleDashed className="h-4 w-4" aria-hidden />}>
          <KindLines items={planned} empty="Nothing was planned in it." />
        </EvidencePanel>
        <EvidencePanel id="completed" title="What you completed" figure={`${completedCount} of ${plannedCount}`} icon={<CheckCircle2 className="h-4 w-4" aria-hidden />} tone="done">
          <KindLines items={completed} empty="Nothing ticked off yet." />
        </EvidencePanel>
        <EvidencePanel id="recorded" title="What you recorded" figure={rec.days ? count(rec.days, "journal day", "journal days") : "No journal days"} icon={<NotebookPen className="h-4 w-4" aria-hidden />} tone="recorded">
          {rec.days ? (
            <>
              <p className={styles.evidenceLine}>
                {formatHours(rec.hours)} of study and {count(rec.topics, "topic", "topics")} finished, recorded in your Daily Journal on these dates.
              </p>
              <p className={styles.evidenceDays}>
                {rec.entries.slice(-10).map((e, i) => (
                  <span key={e.date}>
                    {i > 0 && " · "}
                    <Link href={`/journal/${e.date}`} className={styles.inlineLink}>
                      {formatDayShort(e.date)}
                    </Link>
                  </span>
                ))}
                {rec.entries.length > 10 && ` and ${rec.entries.length - 10} more`}
              </p>
              <p className={styles.softNote}>Recorded time is what you did; it doesn&apos;t tick anything off here.</p>
            </>
          ) : (
            <p className={styles.evidenceLine}>Nothing recorded in the journal for these dates yet.</p>
          )}
        </EvidencePanel>
        <EvidencePanel id="remains" title="What remains" figure={count(remaining, "item", "items")} icon={<Forward className="h-4 w-4" aria-hidden />}>
          {remaining ? (
            <>
              <TitleGroup label="Still open" items={evidence.open} />
              <TitleGroup label="Deferred" items={evidence.deferred} />
              <TitleGroup label="Carried forward" items={evidence.carried} />
              {canCarry && (
                <Button variant="outline" size="sm" onClick={() => setCarryOpen(true)} className="mt-2" data-testid="horizon-review-carry">
                  <Forward className="h-3.5 w-3.5" aria-hidden /> Carry selected work forward
                </Button>
              )}
            </>
          ) : (
            <p className={styles.evidenceLine}>Nothing left open.</p>
          )}
        </EvidencePanel>
      </section>

      <form
        className={styles.reflect}
        onSubmit={(e) => {
          e.preventDefault();
          finish();
        }}
        aria-labelledby="horizon-reflect-title"
      >
        <h2 id="horizon-reflect-title" className={styles.sectionTitle}>
          Reflect <span className={styles.sectionCount}>· optional</span>
        </h2>
        <p className={styles.sectionHint}>A line or two is plenty. Every question can be left blank.</p>
        <fieldset disabled={archived || phase === "saving"} className={styles.reflectFields}>
          <Field label="What went well?">
            <Textarea value={answers.wentWell} onChange={(e) => setAnswers({ ...answers, wentWell: e.target.value })} maxLength={1000} className="min-h-[92px]" data-testid="horizon-went-well" />
          </Field>
          <Field label="What would you improve?">
            <Textarea value={answers.improve} onChange={(e) => setAnswers({ ...answers, improve: e.target.value })} maxLength={1000} className="min-h-[92px]" data-testid="horizon-improve" />
          </Field>
          <Field label="What matters most next?">
            <Textarea value={answers.nextPriorities} onChange={(e) => setAnswers({ ...answers, nextPriorities: e.target.value })} maxLength={1000} className="min-h-[92px]" data-testid="horizon-next-priorities" />
          </Field>
        </fieldset>
        {problem && (
          <p className={styles.notice} data-tone="problem" role="alert" data-testid="horizon-review-failure">
            <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden /> {problem}
          </p>
        )}
        {!archived && (
          <div className={styles.reflectActions}>
            <Button variant="ghost" type="button" onClick={() => void back()}>
              Back to the plan
            </Button>
            <Button type="submit" size="lg" busy={phase === "saving"} data-testid="horizon-finish-review">
              {phase !== "saving" && <Check className="h-4 w-4" strokeWidth={2.6} aria-hidden />}
              Finish review
            </Button>
          </div>
        )}
      </form>

      {plan.review?.snapshot && (
        <details className={styles.savedReview} data-testid="horizon-saved-review">
          <summary className={styles.glanceSummary}>Saved activity snapshot{reviewedOn ? ` · ${reviewedOn}` : ""}</summary>
          <div className="mt-3 space-y-3">
            <PlanReviewEvidence snapshot={plan.review.snapshot} />
            {(plan.review.wentWell || plan.review.improve || plan.review.nextPriorities) && (
              <dl className={styles.savedAnswers}>
                {(
                  [
                    ["What went well?", plan.review.wentWell],
                    ["What would you improve?", plan.review.improve],
                    ["What matters most next?", plan.review.nextPriorities],
                  ] as const
                ).map(([q, a]) => (
                  <div key={q}>
                    <dt className={styles.groupLabel}>{q}</dt>
                    <dd className="whitespace-pre-wrap text-sm text-paper/80">{a || "—"}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </details>
      )}

      <p className={styles.reviewFoot}>
        <Link href="/performance-review" className={styles.inlineLink}>
          Open Performance Review
        </Link>{" "}
        for the {noun}&apos;s full figures: study time, mocks, revision and habits.
      </p>

      <CarrySheet plan={plan} open={carryOpen} onClose={() => setCarryOpen(false)} />
    </div>
  );
}

function EvidencePanel({ id, title, figure, icon, tone, children }: { id: string; title: string; figure: string; icon: React.ReactNode; tone?: "done" | "recorded"; children: React.ReactNode }) {
  return (
    <section className={styles.evidencePanel} aria-labelledby={`horizon-ev-${id}`} data-tone={tone} data-testid={`horizon-evidence-${id}`}>
      <h3 id={`horizon-ev-${id}`} className={styles.evidenceTitle}>
        <span className={styles.evidenceIcon}>{icon}</span>
        {title}
        <span className={styles.evidenceFigure}>{figure}</span>
      </h3>
      {children}
    </section>
  );
}

function KindLines({ items, empty }: { items: Record<PlanItem["kind"], PlanItem[]>; empty: string }) {
  const groups = [
    { label: "Activities", list: items.activity, icon: <BookOpen className="h-3.5 w-3.5" aria-hidden /> },
    { label: "Objectives", list: items.objective, icon: <Target className="h-3.5 w-3.5" aria-hidden /> },
    { label: "Milestones", list: items.milestone, icon: <Flag className="h-3.5 w-3.5" aria-hidden /> },
  ].filter((g) => g.list.length);
  if (!groups.length) return <p className={styles.evidenceLine}>{empty}</p>;
  return (
    <div className={styles.kindLines}>
      {groups.map((g) => (
        <TitleGroup key={g.label} label={`${g.label} · ${g.list.length}`} items={g.list} icon={g.icon} />
      ))}
    </div>
  );
}

function TitleGroup({ label, items, icon }: { label: string; items: PlanItem[]; icon?: React.ReactNode }) {
  if (!items.length) return null;
  const shown = items.slice(0, 6);
  return (
    <div className={styles.titleGroup}>
      <p className={styles.groupLabel}>
        {icon} {label}
      </p>
      <ul className={styles.titleList}>
        {shown.map((it) => (
          <li key={it.id}>{it.title}</li>
        ))}
        {items.length > shown.length && <li className={styles.softNote}>and {items.length - shown.length} more</li>}
      </ul>
    </div>
  );
}
