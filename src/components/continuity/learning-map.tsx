"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ChevronDown, PenLine, Timer } from "lucide-react";
import type { ContextSnapshot, EchoAction, LearningSummary, SubjectLearning, TopicLearning } from "@/lib/continuity/types";
import { COVERAGE_BASIS } from "@/lib/continuity/learning";
import { STATUS_LABEL } from "@/lib/subjects";
import { formatDate } from "@/lib/utils";
import { Reveal } from "@/components/flow/stage";
import { EmptyState, EvidenceList, FreshnessIndicator, LearningStateBadge, MeasureView } from "./primitives";
import styles from "./continuity.module.css";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — the Learning Map
   Subject → topic → evidence → next action, from the syllabus record.
   Each subject row: its name, completed of eligible, coverage, revision
   due, and the next action. Each topic: one state (Not started, In
   progress, Completed, Revision due) and, opened, the records behind it,
   its Subject Progress status, its revision days, its recall and its
   confidence figure, each said for what it is. There is no readiness or
   mastery score anywhere: the parts are shown, never folded into one.

   Keyboard: Tab moves through it; on a subject, the arrow keys, Home and
   End move between subjects; Enter or Space opens one. Screen readers
   hear each row's figures and whether it's open.
   ════════════════════════════════════════════════════════════════ */

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Coverage as a share: "63%", "under 1%", "none yet"; never a bare 0%. */
function coverageText(m: SubjectLearning["coverage"]): string {
  if (m.status === "unavailable") return "unavailable";
  if (m.numerator === 0) return "none yet";
  const pct = Math.round(m.ratio * 100);
  return pct === 0 ? "under 1%" : `${pct}%`;
}

function ActionButton({ action, onAction, primary = false }: { action: EchoAction; onAction: (a: EchoAction) => void; primary?: boolean }) {
  const Icon = action.kind === "focus" ? Timer : action.kind === "compose" ? PenLine : ArrowRight;
  return (
    <button type="button" className={styles.action} data-primary={primary ? "true" : "false"} data-kind={action.kind} onClick={() => onAction(action)} data-testid="learning-action">
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {action.label}
    </button>
  );
}

/** One line of what the records say about a topic, the parts kept apart. */
function topicLine(t: TopicLearning): string {
  const parts: string[] = [];
  if (t.completion) parts.push(`completed ${formatDate(t.completion.date)} in the journal`);
  else if (t.marked) parts.push(`marked ${STATUS_LABEL[t.status]} in Subject Progress`);
  if (t.revision?.bucket === "overdue") parts.push(`revision overdue since ${formatDate(t.revision.nextDue)}`);
  else if (t.revision?.bucket === "dueToday") parts.push("revision due today");
  else if (t.revision) parts.push(`next revision ${formatDate(t.revision.nextDue)}`);
  if (t.passes.days.length) parts.push(`revised on ${plural(t.passes.days.length, "day")}`);
  else if (t.passes.undated) parts.push(`revised ${plural(t.passes.undated, "time")} (no days kept)`);
  if (t.recall.last && !t.recall.last.recalled) parts.push(`not recalled on ${formatDate(t.recall.last.date)}`);
  return parts.join(" · ");
}

function TopicRow({ topic, onAction, onEvidenceLink }: { topic: TopicLearning; onAction: (a: EchoAction) => void; onEvidenceLink?: () => void }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const line = topicLine(topic);
  return (
    <li className={styles.topic} data-testid="learning-topic" data-topic={topic.topicId} data-state={topic.state}>
      <button type="button" className={styles.topicToggle} aria-expanded={open} aria-controls={`${id}-detail`} onClick={() => setOpen((o) => !o)}>
        <span className="min-w-0">
          <span className={styles.topicName}>{topic.name}</span>
          {line && <span className={`${styles.topicMeta} block`}>{line}</span>}
        </span>
        <LearningStateBadge state={topic.state} />
      </button>
      <Reveal open={open} id={`${id}-detail`}>
        <div className={styles.topicDetail}>
            <p className={styles.fine}>
              Subject Progress: {STATUS_LABEL[topic.status]}. Confidence {topic.confidence.value}%: {topic.confidence.basis}
            </p>
            {topic.recall.recorded > 0 && (
              <p className={styles.fine}>
                Recall, as your journal recorded it: {topic.recall.notRecalled ? `not recalled ${plural(topic.recall.notRecalled, "time")} of ${topic.recall.recorded}` : `recalled each of ${plural(topic.recall.recorded, "time")}`}
                {topic.recall.last ? `, last on ${formatDate(topic.recall.last.date)}` : ""}.
              </p>
            )}
            <EvidenceList evidence={topic.evidence} onOpen={onEvidenceLink} />
            {topic.action && (
              <div className={styles.recActions}>
                <ActionButton action={topic.action} onAction={onAction} />
              </div>
            )}
        </div>
      </Reveal>
    </li>
  );
}

function SubjectRow({ subject, open, onToggle, onAction, onEvidenceLink }: { subject: SubjectLearning; open: boolean; onToggle: () => void; onAction: (a: EchoAction) => void; onEvidenceLink?: () => void }) {
  const id = useId();
  const counts = [
    subject.inProgress ? `${subject.inProgress} in progress` : "",
    subject.notStarted ? `${subject.notStarted} not started` : "",
    subject.due ? `${subject.due} due for revision${subject.overdue ? ` (${subject.overdue} overdue)` : ""}` : "",
  ].filter(Boolean);
  return (
    <li className={styles.subject} data-open={open ? "true" : "false"} data-testid="learning-subject" data-subject={subject.subjectId}>
      <h4 className="m-0">
        <button type="button" className={styles.subjectToggle} aria-expanded={open} aria-controls={`${id}-topics`} onClick={onToggle} data-subject-toggle="">
          <span className={styles.subjectName}>{subject.name}</span>
          <ChevronDown className={`${styles.subjectChevron} h-4 w-4`} aria-hidden />
          <span className={styles.subjectFigures}>
            {subject.eligible ? (
              <>
                <span data-testid="learning-subject-completed">
                  {subject.completed} of {subject.eligible} completed
                </span>
                <span>Coverage: {coverageText(subject.coverage)}</span>
              </>
            ) : (
              <span>No topics in this subject yet</span>
            )}
            <span data-testid="learning-subject-due">{subject.due ? `${subject.due} due for revision` : "No revision due"}</span>
          </span>
        </button>
      </h4>
      <div className={styles.subjectNext}>
        {subject.next ? (
          <>
            {/* LUCID: one way on for each subject, none of them filled in: on a list, no row competes to be first. */}
            <ActionButton action={subject.next.action} onAction={onAction} />
            <span>{subject.next.reason}</span>
          </>
        ) : (
          <span>{subject.eligible ? "Every topic here is completed and nothing is due." : "Add topics in Subject Progress to follow this subject."}</span>
        )}
      </div>
      <Reveal open={open} id={`${id}-topics`}>
            <div className={styles.subjectBody}>
              {counts.length > 0 && <p className={styles.fine}>{counts.join(" · ")}</p>}
              <MeasureView measure={subject.revisionCoverage} label="Revised at least once" scope />
            </div>
            <ul className={styles.topics} aria-label={`${subject.name} topics`}>
              {subject.topics.map((t) => (
                <TopicRow key={t.topicId} topic={t} onAction={onAction} onEvidenceLink={onEvidenceLink} />
              ))}
            </ul>
      </Reveal>
    </li>
  );
}

export function LearningMap({
  summary,
  sync,
  initialSubjectId = null,
  onAction,
  onBack,
  onEvidenceLink,
  journalEmpty = false,
  backLabel = "Back to Echo",
}: {
  summary: LearningSummary;
  sync: ContextSnapshot["sync"];
  /** Opened on one subject (from "See Polity in the Learning Map"). */
  initialSubjectId?: string | null;
  onAction: (a: EchoAction) => void;
  onBack: () => void;
  /** Where Back goes, in words (LUCID: "Back to your progress" when the map was opened from there). */
  backLabel?: string;
  onEvidenceLink?: () => void;
  /** Nothing is in the journal yet: said as such, rather than as nothing completed. */
  journalEmpty?: boolean;
}) {
  const [open, setOpen] = useState<Set<string>>(() => new Set(initialSubjectId ? [initialSubjectId] : []));
  const list = useRef<HTMLUListElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  // Opened on a subject: that subject's row is where focus and the view start.
  useEffect(() => {
    if (!initialSubjectId) {
      heading.current?.focus({ preventScroll: true });
      return;
    }
    setOpen((o) => new Set(o).add(initialSubjectId));
    const row = list.current?.querySelector<HTMLElement>(`[data-subject="${CSS.escape(initialSubjectId)}"] [data-subject-toggle]`);
    row?.scrollIntoView({ block: "start", behavior: "auto" });
    row?.focus({ preventScroll: true });
  }, [initialSubjectId]);

  const toggle = (id: string) =>
    setOpen((o) => {
      const next = new Set(o);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // The accordion's keys: up and down, first and last.
  const onKeyDown = (e: React.KeyboardEvent<HTMLUListElement>) => {
    const target = e.target as HTMLElement;
    if (!target.hasAttribute("data-subject-toggle")) return;
    const toggles = [...(list.current?.querySelectorAll<HTMLElement>("[data-subject-toggle]") ?? [])];
    const at = toggles.indexOf(target);
    const go = e.key === "ArrowDown" ? at + 1 : e.key === "ArrowUp" ? at - 1 : e.key === "Home" ? 0 : e.key === "End" ? toggles.length - 1 : null;
    if (go === null || at < 0) return;
    e.preventDefault();
    toggles[Math.max(0, Math.min(toggles.length - 1, go))]?.focus();
  };

  const t = summary.totals;
  return (
    <section className={styles.map} aria-labelledby="learning-map-title" data-testid="learning-map" data-status={summary.status}>
      <div className={styles.mapHead}>
        <h3 id="learning-map-title" ref={heading} tabIndex={-1} className={styles.mapTitle} data-stage-heading="">
          Learning Map
        </h3>
        <button type="button" className={styles.quiet} onClick={onBack} data-testid="learning-map-back">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          {backLabel}
        </button>
      </div>
      <FreshnessIndicator sync={sync} loading={summary.status === "loading"} />
      {(sync.state === "offline" || sync.state === "paused") && <EmptyState kind="stale" />}

      {summary.status === "loading" ? (
        <EmptyState kind="loading" />
      ) : summary.status === "noSubjects" ? (
        <EmptyState kind="noSubjects">
          <ActionButton action={{ id: "subjects", label: "Open Subject Progress", kind: "link", href: "/subjects" }} onAction={onAction} primary />
        </EmptyState>
      ) : summary.status === "noTopics" ? (
        <EmptyState kind="noSyllabus">
          <ActionButton action={{ id: "subjects", label: "Open Subject Progress", kind: "link", href: "/subjects" }} onAction={onAction} primary />
        </EmptyState>
      ) : (
        <>
          <div className={styles.mapTotals} data-testid="learning-totals">
            <MeasureView measure={t.coverage} label="Syllabus completed" />
            <MeasureView measure={t.revisionCoverage} label="Revised at least once" scope />
            <p className={styles.fine}>
              {t.due ? `${plural(t.due, "topic")} due for revision${t.overdue ? `, ${t.overdue} overdue` : ""}.` : "Nothing is due for revision today."}
              {summary.unlinkedRevisions > 0 &&
                ` ${plural(summary.unlinkedRevisions, "item")} in your revision queue ${summary.unlinkedRevisions === 1 ? "is for a topic" : "are for topics"} no longer in your syllabus, so ${summary.unlinkedRevisions === 1 ? "it isn't" : "they aren't"} counted.`}
            </p>
            <ul className={styles.legend} aria-label="What the states mean">
              {(["notStarted", "inProgress", "completed", "revisionDue"] as const).map((s) => (
                <li key={s}>
                  <LearningStateBadge state={s} />
                </li>
              ))}
            </ul>
          </div>
          {t.completed === 0 && <EmptyState kind={journalEmpty ? "noJournal" : "noCompleted"} />}
          {summary.revisionItems === 0 && <EmptyState kind="noRevisions" />}
          <ul className={styles.subjects} ref={list} onKeyDown={onKeyDown} aria-label="Subjects">
            {summary.subjects.map((s) => (
              <SubjectRow key={s.subjectId} subject={s} open={open.has(s.subjectId)} onToggle={() => toggle(s.subjectId)} onAction={onAction} onEvidenceLink={onEvidenceLink} />
            ))}
          </ul>
          <p className={styles.fine}>
            Completed: {COVERAGE_BASIS.charAt(0).toLowerCase() + COVERAGE_BASIS.slice(1)}. Confidence is shown as Subject Progress keeps it, never as mastery, and there is no readiness score: each part is shown as it&apos;s recorded.
          </p>
        </>
      )}
    </section>
  );
}
