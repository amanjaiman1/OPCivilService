import { batchAccountWrites } from "../account/scope";
import { useChronicle } from "../store";
import type { ISODate } from "../types";
import { creditEntries, creditedEntry, journalCreditsFor, planCredit, type CreditPlan, type CreditRefusal } from "./credit";
import { readFocusData, validPrefs, validRecord, withRecord } from "./records";
import type { FocusAccountData, FocusCredit, FocusCreditEntry, FocusPreferences, FocusRecord } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT FOCUS — what Focus changes in the account
   Every write Focus makes, in one place, through the account's store:
   its own data in `profile.focus`, and the journal through the store's
   own `saveJournalEntry` (the same save the journal and Daily Capture
   use). Kept out of the store module itself so pages that never open
   Focus don't load it.
   ════════════════════════════════════════════════════════════════ */

const state = () => useChronicle.getState();
const setFocus = (focus: FocusAccountData) => useChronicle.setState((s) => ({ profile: { ...s.profile, focus } }));

/** Keeps a finished session in the account's history, or replaces it. */
export function saveFocusRecord(record: FocusRecord): void {
  const valid = validRecord(record);
  if (!valid) throw new Error("That Focus session can't be kept: it doesn't check out.");
  setFocus(withRecord(state().profile.focus, valid));
}

/** What the person may change on a finished session before it's credited: its subject, topic and notes. */
export function editFocusRecord(id: string, patch: { subjectId?: string | null; topicId?: string | null; note?: string }): boolean {
  const s = state();
  const r = (s.profile.focus?.sessions ?? []).find((x) => x?.id === id);
  if (!r || !["none", "kept"].includes(r.credit?.status)) return false;
  const next: FocusRecord = { ...r };
  if (patch.subjectId !== undefined) {
    next.subjectId = patch.subjectId && s.subjects.some((x) => x.id === patch.subjectId) ? patch.subjectId : null;
    if (next.subjectId !== r.subjectId) next.topicId = null;
  }
  if (patch.topicId !== undefined) {
    const subject = s.subjects.find((x) => x.id === next.subjectId);
    next.topicId = patch.topicId && subject?.topics.some((t) => t.id === patch.topicId) ? patch.topicId : null;
  }
  if (patch.note !== undefined) {
    const note = patch.note.trim().slice(0, 500);
    if (note) next.note = note;
    else delete next.note;
  }
  setFocus(withRecord(s.profile.focus, next));
  return true;
}

/** Records what checking a credit against the cloud found (or that the person set the session aside). False for a session this account doesn't have. */
export function setFocusCredit(id: string, credit: FocusCredit): boolean {
  const s = state();
  const r = (s.profile.focus?.sessions ?? []).find((x) => x?.id === id);
  if (!r) return false;
  const next = validRecord({ ...r, credit });
  if (!next) return false;
  setFocus(withRecord(s.profile.focus, next));
  return true;
}

/** Deletes Focus history (the sessions' details only). Journal time a session added stays in the journal. */
export function deleteFocusRecords(ids: string[]): number {
  const s = state();
  const drop = new Set(ids);
  const before = s.profile.focus?.sessions ?? [];
  const sessions = before.filter((r) => !drop.has(r?.id));
  if (sessions.length === before.length) return 0;
  setFocus({ ...(s.profile.focus ?? { v: 1 }), v: 1, sessions });
  return before.length - sessions.length;
}

/** Saves the account's Focus preferences, checked; null resets them. */
export function setFocusPreferences(prefs: FocusPreferences | null): void {
  const focus: FocusAccountData = { ...(state().profile.focus ?? { v: 1 }), v: 1 };
  if (prefs) focus.prefs = validPrefs(prefs);
  else delete focus.prefs;
  setFocus(focus);
}

export type CreditResult = { ok: true; plan: CreditPlan; entries: FocusCreditEntry[] } | { ok: false; refused: CreditRefusal | "journal_changed"; plan?: CreditPlan };

/**
 * Credits a finished session to the Daily Journal, once: each day's minutes
 * and marker through the store's `saveJournalEntry`, then the session's
 * credit, in one batch (storage and sync get all of it or none). Everything
 * is re-checked against the account as it is now; if the journal changed
 * since the person saw the totals (`expected`), it refuses so they confirm
 * again with the new ones.
 */
export function creditFocusSession(input: { id: string; subjectId?: string | null; expected: { date: ISODate; before: number }[]; allowOverlap?: boolean; today: ISODate; at: string }): CreditResult {
  const { id, subjectId, expected, allowOverlap, today, at } = input;
  const s = state();
  const sessions = readFocusData(s.profile.focus).sessions;
  const record = sessions.find((r) => r.id === id);
  const plan = planCredit(record, { journal: s.journal, lifeLog: s.lifeLog, subjects: s.subjects, sessions, today }, subjectId);
  if ("refused" in plan) {
    // The journal already holds it (another tab, another device): the record says so too.
    if (plan.refused === "already_credited" && record && ["none", "kept"].includes(record.credit.status)) {
      const found = journalCreditsFor(s.journal, id);
      if (found.length) setFocusCredit(id, { status: "applied", at: found[0].credit.at, subjectId: found[0].credit.subjectId, entries: found.map((f) => ({ date: f.date, entryId: s.journal.find((j) => j.date === f.date)?.id ?? "", minutes: f.credit.minutes, before: 0, after: 0 })) });
    }
    return { ok: false, refused: plan.refused };
  }
  if (plan.overlaps.length && !allowOverlap) return { ok: false, refused: "overlaps_credited", plan };
  const changed = plan.days.length !== expected.length || plan.days.some((d) => {
    const e = expected.find((x) => x.date === d.date);
    return !e || Math.abs(e.before - d.before) > 0.01;
  });
  if (changed) return { ok: false, refused: "journal_changed", plan };
  // Every day is built and checked before anything is written: all of it or none.
  const built = plan.days.map((d) => ({ day: d, entry: creditedEntry(s.journal.find((j) => j.date === d.date) ?? null, d, plan, { journal: s.journal, lifeLog: s.lifeLog, today }, at) }));
  return batchAccountWrites(() => {
    for (const { day, entry } of built) {
      const result = state().saveJournalEntry({ entry, scheduleRevision: false });
      // A new journal day counts like one saved in the journal (the streak and the ring).
      if (result.isNewDay && day.newDay) state().markAccomplished(day.date);
    }
    const after = state();
    const entries = creditEntries(plan, after.journal);
    const r = readFocusData(after.profile.focus).sessions.find((x) => x.id === id)!;
    const credited: FocusRecord = { ...r, subjectId: plan.subjectId, topicId: plan.subjectId === r.subjectId ? r.topicId : null, credit: { status: "applied", at, subjectId: plan.subjectId, entries } };
    setFocus(withRecord(after.profile.focus, credited));
    return { ok: true as const, plan, entries };
  });
}
