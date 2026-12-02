import { emptyEntry, prepareJournalDraft, toDraft } from "../journal-draft";
import type { ISODate, JournalEntry, LifeEntry, Subject } from "../types";
import { creditMinutes } from "./days";
import type { FocusCreditEntry, FocusJournalCredit, FocusRecord } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT FOCUS — crediting a session to the Daily Journal
   The journal is the record of study time; Focus only adds to it, and
   only when the person confirms. A credit adds the session's focused
   minutes to the subject's study on each day it covered (split at
   midnight in the session's zone), through the same draft rules every
   journal save uses, and leaves a marker on each day it touched
   (`focusCredits`, `<session>@<date>`) in the same record as the
   minutes, so the two always travel together: into storage, through
   sync and into every backup.

   A session is credited at most once. Before anything is written, the
   journal itself is checked for the session's markers, as well as the
   session's own record; either one says "already credited". Nothing
   here derives totals of its own: goals, habits, Subject Progress and
   the Performance Review read the journal as they always have.
   ════════════════════════════════════════════════════════════════ */

const MIN = 60_000;

/** The marker id a session leaves on one day. */
export const creditId = (sessionId: string, date: ISODate) => `${sessionId}@${date}`;

/** The account's journal days that carry this session's markers. */
export function journalCreditsFor(journal: readonly JournalEntry[], sessionId: string): { date: ISODate; credit: FocusJournalCredit }[] {
  const out: { date: ISODate; credit: FocusJournalCredit }[] = [];
  for (const e of journal) for (const c of e.focusCredits ?? []) if (c?.sessionId === sessionId) out.push({ date: e.date, credit: c });
  return out;
}

/** A subject's study minutes on a journal day. */
export function subjectMinutes(entry: JournalEntry | null | undefined, subjectId: string): number {
  if (!entry) return 0;
  return Math.round(entry.blocks.filter((b) => b.subjectId === subjectId).reduce((a, b) => a + b.hours * 60, 0) * 1000) / 1000;
}

export type CreditRefusal =
  | "not_found"
  | "not_completed"
  | "already_credited"
  | "no_subject"
  | "unknown_subject"
  | "too_short"
  | "future_day"
  | "day_too_long"
  | "overlaps_credited";

export const CREDIT_REFUSAL_TEXT: Record<CreditRefusal, string> = {
  not_found: "This session isn't in your Focus history any more.",
  not_completed: "Only a finished session can be added to the journal.",
  already_credited: "This session is already in your Daily Journal.",
  no_subject: "Choose the subject you studied, so the journal knows where the time goes.",
  unknown_subject: "That subject isn't in your Subject Progress any more. Choose another.",
  too_short: "Less than a minute was measured, so there's nothing to add.",
  future_day: "This session's time falls on a day that hasn't come yet on this device. Check the device's date.",
  day_too_long: "Adding it would take a day past 24 hours of study. Check that day in the journal first.",
  overlaps_credited: "This session overlaps one already in your journal. The same time can't be counted twice.",
};

export interface CreditDay {
  date: ISODate;
  minutes: number;
  /** The subject's minutes that day before and after. */
  before: number;
  after: number;
  /** The day has no journal entry yet: one is made. */
  newDay: boolean;
}

export interface CreditPlan {
  record: FocusRecord;
  subjectId: string;
  topicName: string | null;
  days: CreditDay[];
  minutes: number;
  /** Credited sessions this one overlaps in time (on another device, say). Shown, and it refuses unless confirmed. */
  overlaps: FocusRecord[];
}

export interface CreditContext {
  journal: readonly JournalEntry[];
  lifeLog: readonly LifeEntry[];
  subjects: readonly Subject[];
  sessions: readonly FocusRecord[];
  today: ISODate;
}

/** Sessions already credited whose time overlaps this one's. */
export function overlappingCredited(record: FocusRecord, sessions: readonly FocusRecord[]): FocusRecord[] {
  const a0 = Date.parse(record.startedAt);
  const a1 = Date.parse(record.endedAt);
  return sessions.filter((r) => {
    if (r.id === record.id || !["applied", "synced", "verified", "conflicted"].includes(r.credit.status)) return false;
    const b0 = Date.parse(r.startedAt);
    const b1 = Date.parse(r.endedAt);
    // At least a minute in common: back-to-back sessions don't overlap.
    return Math.min(a1, b1) - Math.max(a0, b0) >= MIN;
  });
}

/**
 * What crediting would do, day by day, or why it can't. `subjectId` is the
 * person's choice when the session had none (or they corrected it).
 */
export function planCredit(record: FocusRecord | undefined, ctx: CreditContext, subjectId?: string | null): CreditPlan | { refused: CreditRefusal } {
  if (!record) return { refused: "not_found" };
  if (record.outcome !== "completed") return { refused: "not_completed" };
  if (["applied", "synced", "verified", "conflicted"].includes(record.credit.status) || journalCreditsFor(ctx.journal, record.id).length) return { refused: "already_credited" };
  const sid = subjectId ?? record.subjectId;
  if (!sid) return { refused: "no_subject" };
  const subject = ctx.subjects.find((s) => s.id === sid);
  if (!subject) return { refused: "unknown_subject" };
  const split = creditMinutes(record.days);
  const minutes = split.reduce((a, d) => a + d.minutes, 0);
  if (minutes < 1) return { refused: "too_short" };
  if (split.some((d) => d.date > ctx.today)) return { refused: "future_day" };
  const topic = record.topicId && sid === record.subjectId ? subject.topics.find((t) => t.id === record.topicId) : undefined;
  const days: CreditDay[] = [];
  for (const d of split) {
    const entry = ctx.journal.find((j) => j.date === d.date) ?? null;
    const before = subjectMinutes(entry, sid);
    const dayTotal = entry ? entry.blocks.reduce((a, b) => a + b.hours * 60, 0) : 0;
    if (dayTotal + d.minutes > 24 * 60) return { refused: "day_too_long" };
    days.push({ date: d.date, minutes: d.minutes, before, after: Math.round((before + d.minutes) * 1000) / 1000, newDay: !entry });
  }
  return { record, subjectId: sid, topicName: topic?.name ?? null, days, minutes, overlaps: overlappingCredited(record, ctx.sessions) };
}

/**
 * One day's entry with the credit in: the minutes on the subject's first
 * study row (or a new row for it), the topic named on that row, and the
 * marker. Then the same checks every journal save makes.
 */
export function creditedEntry(
  existing: JournalEntry | null,
  day: CreditDay,
  plan: Pick<CreditPlan, "subjectId" | "topicName" | "record">,
  ctx: Pick<CreditContext, "journal" | "lifeLog" | "today">,
  at: string,
): JournalEntry {
  const draft = existing ? toDraft(existing) : { ...emptyEntry(day.date), blocks: [] };
  const blocks = draft.blocks.map((b) => ({ ...b }));
  const row = blocks.find((b) => b.subjectId === plan.subjectId);
  const hours = (minutes: number) => Math.round((minutes / 60) * 1e6) / 1e6;
  if (row) {
    row.hours = hours(row.hours * 60 + day.minutes);
    if (plan.topicName && !(row.topics ?? []).includes(plan.topicName)) row.topics = [...(row.topics ?? []), plan.topicName];
  } else {
    blocks.push({ subjectId: plan.subjectId, hours: hours(day.minutes), ...(plan.topicName ? { topics: [plan.topicName] } : {}) });
  }
  const marker: FocusJournalCredit = { id: creditId(plan.record.id, day.date), sessionId: plan.record.id, subjectId: plan.subjectId, minutes: day.minutes, at };
  const prepared = prepareJournalDraft({ ...draft, blocks, focusCredits: [...(draft.focusCredits ?? []).filter((c) => c.id !== marker.id), marker] }, ctx.today, {
    journal: [...ctx.journal],
    lifeLog: [...ctx.lifeLog],
  });
  if (!prepared.entry) throw new Error(prepared.error);
  return prepared.entry;
}

/** The entries a credit leaves on the record, for read-back and for the history. */
export function creditEntries(plan: CreditPlan, saved: readonly JournalEntry[]): FocusCreditEntry[] {
  return plan.days.map((d) => ({
    date: d.date,
    entryId: saved.find((j) => j.date === d.date)?.id ?? "",
    minutes: d.minutes,
    before: d.before,
    after: d.after,
  }));
}

/* ── read-back ───────────────────────────────────────────────── */

export type CreditCheck =
  /** Every day holds the marker, and the subject's minutes are what the credit left. */
  | { status: "verified" }
  /** The marker is there but the minutes changed since (an edit elsewhere): the credit is in, the day moved on. */
  | { status: "verified"; changedSince: ISODate[] }
  /** A day lost the credit: its marker or the minutes are gone. Never re-applied by itself. */
  | { status: "conflicted"; problem: string; dates: ISODate[] };

/**
 * Whether a copy of the journal (the cloud's, read fresh) holds a credit:
 * each day's marker, and at least the subject's minutes it left. Exactly
 * the minutes left is "verified"; more (studied more since) is verified
 * with the day noted; fewer, or no marker, is a conflict.
 */
export function checkCredit(record: FocusRecord, journal: readonly JournalEntry[] | null | undefined): CreditCheck {
  const entries = record.credit.entries ?? [];
  const subjectId = record.credit.subjectId ?? record.subjectId;
  if (!entries.length || !subjectId) return { status: "conflicted", problem: "The credit names no journal days.", dates: [] };
  if (!journal) return { status: "conflicted", problem: "The cloud copy has no journal.", dates: entries.map((e) => e.date) };
  const missing: ISODate[] = [];
  const changed: ISODate[] = [];
  for (const e of entries) {
    const day = journal.find((j) => j.date === e.date);
    const marker = day?.focusCredits?.find((c) => c.id === creditId(record.id, e.date));
    const minutes = subjectMinutes(day, subjectId);
    if (!day || !marker || marker.minutes !== e.minutes || minutes + 0.01 < e.minutes) missing.push(e.date);
    else if (Math.abs(minutes - e.after) > 0.01) changed.push(e.date);
  }
  if (missing.length) return { status: "conflicted", problem: `The journal for ${missing.join(", ")} doesn't hold this session's minutes.`, dates: missing };
  return changed.length ? { status: "verified", changedSince: changed } : { status: "verified" };
}
