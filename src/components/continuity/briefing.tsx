"use client";

import type { Briefing } from "@/lib/continuity/briefing";
import { daySummary, dayWords } from "@/lib/continuity/selectors";
import { formatDate } from "@/lib/utils";
import styles from "./continuity.module.css";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — what was last recorded, and what remains
   The briefing's first two answers. The day is named as it was:
   "Yesterday" only when it was yesterday, otherwise its date and how
   long ago. What remains is a few counts the student can check; a count
   of zero is left out rather than shown.
   ════════════════════════════════════════════════════════════════ */

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "Yesterday · 4.5 h of Modern History and 4 h of Ethics", or the real date when it wasn't yesterday. */
export function LastRecorded({ briefing }: { briefing: Briefing }) {
  const { last, today } = briefing;
  if (briefing.phase === "loading") {
    return (
      <p className={styles.lastLine} role="status" data-testid="continuity-last" data-relation="loading">
        <span className={styles.lastWhat}>Loading your records…</span>
      </p>
    );
  }
  if (briefing.isNew) return null;
  return (
    <div className="grid gap-1.5">
      {last ? (
        <p className={styles.lastLine} data-testid="continuity-last" data-relation={last.relation} data-date={last.date}>
          <span className={styles.lastWhen}>{last.relation === "yesterday" ? "Yesterday" : `Last recorded: ${formatDate(last.date)}, ${plural(last.daysAgo, "day")} ago`}</span>
          <span className={styles.lastWhat}>{daySummary(last)}</span>
        </p>
      ) : (
        <p className={styles.lastLine} data-testid="continuity-last" data-relation="none">
          <span className={styles.lastWhat}>Nothing is recorded before today yet.</span>
        </p>
      )}
      {today && (
        <p className={styles.lastLine} data-testid="continuity-today">
          <span className={styles.lastWhen}>{dayWords(today)} so far</span>
          <span className={styles.lastWhat}>{daySummary(today)}</span>
        </p>
      )}
    </div>
  );
}

/** What remains important, as counts: revision due, planned work, goals behind. Nothing when nothing remains. */
export function Remaining({ briefing }: { briefing: Briefing }) {
  const i = briefing.important;
  const items = [
    i.revisionDue ? { key: "rev", tone: "due", text: `${plural(i.revisionDue, "revision")} due${i.revisionOverdue ? `, ${i.revisionOverdue} overdue` : ""}` } : null,
    i.plannedOverdue ? { key: "late", tone: "due", text: `${plural(i.plannedOverdue, "planned activity", "planned activities")} past ${i.plannedOverdue === 1 ? "its" : "their"} date` } : null,
    i.plannedToday ? { key: "today", tone: "", text: `${plural(i.plannedToday, "activity", "activities")} planned for today` } : null,
    i.goalsBehind ? { key: "goals", tone: "", text: `${plural(i.goalsBehind, "goal")} behind pace` } : null,
  ].filter((x): x is { key: string; tone: string; text: string } => Boolean(x));
  if (!items.length) return null;
  return (
    <ul className={styles.important} aria-label="What remains" data-testid="continuity-important">
      {items.map((r) => (
        <li key={r.key} className={styles.importantItem} data-tone={r.tone}>
          {r.text}
        </li>
      ))}
    </ul>
  );
}
