import type { ISODate } from "../types";
import { latestDecisions } from "../coach";
import { daysBetween, formatDate } from "../utils";
import { addDays } from "../roadmap";
import { hashText } from "./fingerprint";
import { continuation, goalProgress, lastRecorded, revisionWorkload, roadmapCommitments, type DayRecord } from "./selectors";
import type { ContextSnapshot } from "./types";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · HORIZON — coming back after a gap
   A gap is read from recorded preparation only: journal days with
   study, completed topics or revision; revision passes; Roadmap work
   completed. Opening the app, signing in, answering the sleep prompt,
   logging health readings or ticking a habit are not preparation and
   never close a gap. While the records load there is no state at all:
   an empty store is never a gap.

   The threshold is three complete local days with nothing recorded
   (the blueprint's starting figure, to be checked with students): the
   last record on the 21st and today the 25th leave the 22nd, 23rd and
   24th, three whole days, so Echo offers to help pick up. Today is
   never counted: it isn't over.

     new          nothing has ever been recorded: a first step, no "welcome back"
     continuing   recorded today, or within the threshold
     gap          three or more complete days without a record
     dismissed    the student chose Skip; it stays away while the last
                  record is the same (the Study Coach's decision log)
     planned      a recovery plan was saved for this gap; same rule

   The student can ask for a recovery plan at any time, gap or not.
   What Echo says is factual and calm: the last day recorded, what it
   was, at most three counts that need them. No streaks, no blame.
   ════════════════════════════════════════════════════════════════ */

/** Complete local days without a recorded study activity before Echo offers to help pick up. */
export const GAP_DAYS = 3;

export const COMEBACK_ID = "echo:comeback";

export type ComebackState = "loading" | "new" | "continuing" | "gap" | "dismissed" | "planned";

export interface ComebackCount {
  key: "overdue" | "commitments" | "deadlines";
  count: number;
  label: string;
  href: string;
}

export interface Comeback {
  state: ComebackState;
  /** The last day before today with preparation recorded. */
  last: DayRecord | null;
  /** Complete days since then with nothing recorded (today not counted). */
  gapDays: number;
  /** The subject and topic to pick up, from the last day recorded. */
  subject: { id: string; name: string } | null;
  /** `inProgress`: marked Learning in Subject Progress; otherwise the next one not started in the list. */
  topic: { id: string; name: string; inProgress: boolean } | null;
  /** At most three, each above zero. */
  counts: ComebackCount[];
  /** The evidence a decision holds against: the last day recorded. */
  fingerprint: string;
  title: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function comebackOf(ctx: ContextSnapshot): Comeback {
  const empty: Comeback = { state: "loading", last: null, gapDays: 0, subject: null, topic: null, counts: [], fingerprint: "", title: "" };
  if (ctx.phase === "loading") return empty;
  const r = ctx.records;
  const { today, last } = lastRecorded(ctx);
  const fingerprint = hashText(`comeback|${last?.date ?? "none"}`);
  if (r.journal.length + r.revisions.length + r.goals.length + r.plans.length === 0 || (!last && !today)) {
    return { ...empty, state: "new", fingerprint, title: "What would you like to start with?" };
  }
  const gapDays = today ? 0 : last ? Math.max(0, daysBetween(last.date, ctx.day.today) - 1) : 0;
  const c = continuation(ctx, today ?? last);
  const counts = countsOf(ctx);
  const base: Comeback = {
    ...empty,
    state: "continuing",
    last,
    gapDays,
    subject: c ? { id: c.subjectId, name: c.subjectName } : null,
    topic: c?.topic ? { id: c.topic.id, name: c.topic.name, inProgress: c.topic.why === "inProgress" } : null,
    counts,
    fingerprint,
    title: "Ready to continue?",
  };
  if (today || gapDays < GAP_DAYS) return base;
  const decision = latestDecisions(r.decisions).get(COMEBACK_ID);
  if (decision && decision.fingerprint === fingerprint) return { ...base, state: decision.status === "dismissed" ? "dismissed" : "planned" };
  return { ...base, state: "gap" };
}

/** What waits, counted from the canonical records: overdue revisions, overdue Roadmap work, goals due within a week and behind. */
function countsOf(ctx: ContextSnapshot): ComebackCount[] {
  const w = revisionWorkload(ctx);
  const overdueWork = roadmapCommitments(ctx).dated.filter((c) => c.due === "overdue" && c.item.kind === "activity");
  const soon = goalProgress(ctx).filter((p) => p.daysToDeadline !== null && p.daysToDeadline >= 0 && p.daysToDeadline <= 7 && (p.health === "behind" || p.health === "atRisk"));
  const out: ComebackCount[] = [];
  if (w.overdue) out.push({ key: "overdue", count: w.overdue, label: `${plural(w.overdue, "revision")} overdue`, href: "/revision" });
  if (overdueWork.length) out.push({ key: "commitments", count: overdueWork.length, label: `${plural(overdueWork.length, "planned activity", "planned activities")} past ${overdueWork.length === 1 ? "its" : "their"} date`, href: "/roadmap" });
  if (soon.length) out.push({ key: "deadlines", count: soon.length, label: `${plural(soon.length, "goal")} due within a week`, href: "/goals" });
  return out.slice(0, 3);
}

/** "Your last recorded study activity was Modern History, on 18 Nov 2026." */
export function lastActivityWords(c: Comeback): string | null {
  if (!c.last) return null;
  const what = c.subject?.name ?? c.last.subjects[0]?.name ?? c.last.completed[0]?.name ?? c.last.revised[0]?.topic ?? c.last.commitments[0]?.title;
  const when = c.last.relation === "yesterday" ? "yesterday" : `on ${formatDate(c.last.date)}`;
  return what ? `Your last recorded study activity was ${what}, ${when}.` : `Your last recorded study activity was ${when}.`;
}

/**
 * The words to start recording a day that wasn't, for the student to finish ("Yesterday I studied "):
 * the day they named, else the day after the last record, and never a day after yesterday unless
 * they said today. Nothing is filled in beyond the day.
 */
export function missingDayWords(c: Pick<Comeback, "last">, today: ISODate, named?: ISODate): string {
  const yesterday = addDays(today, -1);
  const after = c.last ? addDays(c.last.date, 1) : yesterday;
  const day = named && named <= today ? named : after < yesterday ? after : yesterday;
  return day === today ? "Today I studied " : day === yesterday ? "Yesterday I studied " : `On ${formatDate(day)} I studied `;
}

/** The decision to record when the student skips, or saves a recovery plan for this gap. */
export function comebackDecision(c: Pick<Comeback, "fingerprint">, status: "dismissed" | "applied") {
  return { recId: COMEBACK_ID, status, title: status === "dismissed" ? "Skipped the welcome back" : "Saved a recovery plan", fingerprint: c.fingerprint };
}

export type { ISODate };
