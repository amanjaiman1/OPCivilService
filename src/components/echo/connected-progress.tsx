"use client";

import { useMemo } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Check, Flag, Repeat } from "lucide-react";
import { cardEnter } from "@/components/flow/motion";
import type { ActionProposal } from "@/lib/echo/types";
import { applyJournalParams, applyLifeParams, journalDraftFor, lifeDraftFor, prepareJournal, prepareLife, type JournalDayParams, type LifeDayParams } from "@/lib/echo/actions/apply";
import { goalImpactLine, habitImpactLine, progressFeedback, type ProgressState } from "@/lib/intent/impact";
import { cn } from "@/lib/utils";
import { useEchoRecords } from "./echo-runtime";
import styles from "@/components/nexus/nexus.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — what one record moves
   After a save: each goal and habit measured by its own engine on the
   records as they were when Save was pressed and as they are now (the
   copy the save wrote), and only a real difference shown. Nothing is
   added up here, so a record can't count twice.

   Before a save: the same engines on the records as they would be with
   the reviewed changes applied, through the journal's and My Health's
   own checks. It says "would", and it's only ever a preview.
   ════════════════════════════════════════════════════════════════ */

function useProgressState(): ProgressState {
  const goals = useEchoRecords((s) => s.goals);
  const habits = useEchoRecords((s) => s.habits);
  const journal = useEchoRecords((s) => s.journal);
  const subjects = useEchoRecords((s) => s.subjects);
  const mocks = useEchoRecords((s) => s.mocks);
  const revisions = useEchoRecords((s) => s.revisions);
  const books = useEchoRecords((s) => s.books);
  const currentAffairs = useEchoRecords((s) => s.currentAffairs);
  const reflections = useEchoRecords((s) => s.reflections);
  const mistakes = useEchoRecords((s) => s.mistakes);
  const lifeLog = useEchoRecords((s) => s.lifeLog);
  const plans = useEchoRecords((s) => s.plans);
  const weekStart = useEchoRecords((s) => s.profile.weekStart);
  return useMemo(
    () => ({ goals, habits, journal, subjects, mocks, revisions, books, currentAffairs, reflections, mistakes, lifeLog, plans, profile: { weekStart } }),
    [goals, habits, journal, subjects, mocks, revisions, books, currentAffairs, reflections, mistakes, lifeLog, plans, weekStart],
  );
}

/**
 * The records as they would be with these proposals applied: My Health days
 * and journal days only, through the same pure functions Echo writes with.
 * Anything else (a new goal, a mock) moves no goal before it exists.
 */
export function previewState(base: ProgressState, proposals: ActionProposal[], today: string, timeZone: string): ProgressState {
  let lifeLog = base.lifeLog;
  let journal = base.journal;
  const lifeByDate = new Map<string, LifeDayParams[]>();
  const journalByDate = new Map<string, JournalDayParams[]>();
  for (const p of proposals) {
    if (p.state !== "valid" || !p.params) continue;
    if (p.params.action === "life.day.apply") lifeByDate.set(p.params.date, [...(lifeByDate.get(p.params.date) ?? []), p.params]);
    if (p.params.action === "journal.day.apply") journalByDate.set(p.params.date, [...(journalByDate.get(p.params.date) ?? []), p.params]);
  }
  for (const [date, params] of lifeByDate) {
    const existing = lifeLog.find((e) => e.date === date);
    let draft = lifeDraftFor(existing, date);
    for (const x of params) draft = applyLifeParams(draft, x);
    const { entry } = prepareLife(draft, today, existing, timeZone);
    if (entry) lifeLog = [...lifeLog.filter((e) => e.date !== date), entry];
  }
  for (const [date, params] of journalByDate) {
    const existing = journal.find((e) => e.date === date);
    let draft = journalDraftFor(existing, date);
    for (const x of params) draft = applyJournalParams(draft, x);
    const prepared = prepareJournal(draft, today, { journal, lifeLog });
    if (prepared.entry) journal = [...journal.filter((e) => e.date !== date), prepared.entry];
  }
  return { ...base, lifeLog, journal };
}

interface Row {
  key: string;
  kind: "goal" | "habit";
  text: string;
  done: boolean;
  from: number;
  to: number;
}

function rowsOf(before: ProgressState, after: ProgressState, date: string, today: string): { rows: Row[]; more: number } {
  const f = progressFeedback(before, after, date, today, { max: 6 });
  const rows: Row[] = [
    ...f.goals.map((g) => ({ key: `g:${g.goal.id}`, kind: "goal" as const, text: goalImpactLine(g), done: g.reached, from: (g.before.pct ?? 0) / 100, to: (g.after.pct ?? 0) / 100 })),
    ...f.habits.map((h) => ({ key: `h:${h.habit.id}`, kind: "habit" as const, text: habitImpactLine(h), done: h.completed, from: 0, to: h.after.done ? 1 : Math.min(1, h.after.target ? (h.after.value ?? 0) / h.after.target : 0) })),
  ];
  return { rows: rows.slice(0, 6), more: Math.max(0, rows.length - 6) };
}

/** "Run 30 km this week: 9.4 → 13.4 of 30 km", the arrow drawn (every font has it then) and read out as "to". */
function MovedText({ text }: { text: string }) {
  const at = text.lastIndexOf(" → ");
  if (at < 0) return <span>{text}</span>;
  return (
    <span>
      {`${text.slice(0, at)} `}
      <ArrowRight className="inline h-3.5 w-3.5 align-[-2px]" aria-hidden />
      <span className="sr-only">to</span>
      {` ${text.slice(at + 3)}`}
    </span>
  );
}

function Rows({ rows, more, testId, title, lede }: { rows: Row[]; more: number; testId: string; title: string; lede?: string }) {
  if (!rows.length) return null;
  return (
    <section className={cn(styles.connected, styles.scope)} aria-label={title} data-testid={testId}>
      <h4 className={styles.connectedTitle}>{title}</h4>
      {lede && <p className={styles.fine}>{lede}</p>}
      <ul className={styles.connectedList}>
        {rows.map((r, i) => (
          // LUCID: each connected effect arrives in turn (40 ms apart), its bar then moving from where it was.
          <motion.li key={r.key} {...cardEnter(i)} className={styles.connectedRow} data-kind={r.kind} data-done={r.done ? "true" : "false"} data-testid="echo-connected-row">
            <span className={styles.connectedDot} aria-hidden>
              {r.done ? <Check className="h-3.5 w-3.5" /> : r.kind === "goal" ? <Flag className="h-3.5 w-3.5" /> : <Repeat className="h-3.5 w-3.5" />}
            </span>
            <span className="min-w-0">
              <MovedText text={r.text} />
              <span className={styles.bar} aria-hidden>
                <span className={styles.barFill} style={{ width: `${Math.round(Math.max(0, Math.min(1, r.to)) * 100)}%`, ["--n-from" as string]: String(r.to > 0 ? Math.max(0, Math.min(1, r.from / r.to)) : 0) }} />
              </span>
            </span>
          </motion.li>
        ))}
      </ul>
      {more > 0 && <p className={styles.fine}>And {more} more.</p>}
    </section>
  );
}

/** The outcome: what the save really moved, read from the records before and after. */
export function ConnectedOutcome({ before, date, today }: { before: ProgressState | undefined; date: string; today: string }) {
  const now = useProgressState();
  const { rows, more } = useMemo(() => (before ? rowsOf(before, now, date, today) : { rows: [], more: 0 }), [before, now, date, today]);
  return <Rows rows={rows} more={more} testId="echo-connected-outcome" title="Connected progress" />;
}

/** The review: what saving would move, worked out on the records as they would be. Only a preview. */
export function ConnectedPreview({ proposals, selected, today, timeZone }: { proposals: ActionProposal[]; selected: string[]; today: string; timeZone: string }) {
  const now = useProgressState();
  const { rows, more } = useMemo(() => {
    try {
      const chosen = proposals.filter((p) => selected.includes(p.proposalId));
      const date = chosen.find((p) => p.effectiveDate)?.effectiveDate ?? today;
      return rowsOf(now, previewState(now, chosen, today, timeZone), date, today);
    } catch {
      return { rows: [], more: 0 };
    }
  }, [now, proposals, selected, today, timeZone]);
  // ONE ECHO: named as the review's "Connected effects", and said to be a preview.
  return <Rows rows={rows} more={more} testId="echo-connected-preview" title="Connected effects" lede="Saving this would also move these. Nothing has moved yet." />;
}

