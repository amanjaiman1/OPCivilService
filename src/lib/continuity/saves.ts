import type { EchoChange, EchoReceipt, EchoStudyRow, ISODate, JournalEntry } from "../types";
import { formatDate, fromISODate } from "../utils";
import type { PlanChange } from "./planner";
import { formatMinutes } from "./quantity";
import type { ContinuityRecords } from "./types";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · ONE ECHO — what Echo saved, and taking it back
   Echo's history, its Safe Undo and its corrections of saved study,
   read from the account's own receipts (profile.echo.receipts, kept
   seven days). A receipt says which save (batch) a change was part of
   and what it changed, as values: a subject's study rows before and
   after, a goal's target, an activity's date, a revision's due day.

   Undo and corrections never write here. They are changes for Echo's
   ordinary review (planned operations), each carrying the record as
   Echo left it, so Echo leaves out anything another device or a later
   edit has changed since (`changed_since_plan`), and refuses at
   execution if it changes while the review is open. Only what Echo
   can set back through its own actions is offered: a created record
   is removed where it lives (Echo never deletes), and a topic
   completed or a revision recorded is edited in the journal.
   ════════════════════════════════════════════════════════════════ */

export type SaveRecords = Pick<ContinuityRecords, "journal" | "goals" | "plans" | "revisions" | "subjects">;

/** Where a part stands now, against what Echo left. */
export type PartState = "asLeft" | "changedSince" | "gone" | "kept";

export interface SavePart {
  receiptId: string;
  action: string | null;
  change: EchoChange | null;
  words: string;
  state: PartState;
  /** Echo can set it back, as it stands now. */
  reversible: boolean;
  /** Why not, in plain words. */
  why?: string;
  /** Where to change it by hand. */
  href?: string;
}

export interface EchoSave {
  batch: string;
  at: string;
  parts: SavePart[];
  /** This save took back another (its batch). */
  undoOf?: string;
  /** A later save took this one back. */
  undoneBy?: string;
}

const rowsMinutes = (rows: readonly EchoStudyRow[]) => rows.reduce((n, r) => n + r.hours * 60, 0);
const same = (a: readonly EchoStudyRow[], b: readonly EchoStudyRow[]) => a.length === b.length && a.every((r, i) => Math.abs(r.hours - b[i].hours) < 1e-6 && (r.topics ?? []).join("\u0000") === (b[i].topics ?? []).join("\u0000"));
export const rowsOf = (day: Pick<JournalEntry, "blocks"> | undefined, subjectId: string): EchoStudyRow[] =>
  (day?.blocks ?? []).filter((b) => b.subjectId === subjectId && Number(b.hours) > 0).map((b) => ({ hours: Number(b.hours), ...(b.topics?.length ? { topics: [...b.topics] } : {}) }));
/** "Wed 25 Nov": a day as a save's words say it. */
export const dayWord = (iso: ISODate) => {
  const d = fromISODate(iso);
  return `${d.toLocaleDateString("en-GB", { weekday: "short" })} ${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "short" })}`;
};
const minutesWords = (m: number) => (m > 0 ? formatMinutes(m) : "none");
const subjectName = (r: SaveRecords, id: string) => r.subjects.find((s) => s.id === id)?.name ?? "a subject no longer in your syllabus";
const day = (r: SaveRecords, date: ISODate) => r.journal.find((e) => e.date === date);

/** Where a record lives, to change it by hand: the app's own routes (My Health is /wellbeing, the Library /books). */
const MANUAL: Record<string, string> = {
  journal: "/journal",
  goals: "/goals",
  roadmap: "/roadmap",
  revision: "/revision",
  habits: "/habits",
  subjects: "/subjects",
  life: "/wellbeing",
  books: "/books",
  diary: "/diary",
  mock: "/mocks",
  mistake: "/mistakes",
  ca: "/current-affairs",
  currentAffair: "/current-affairs",
  graph: "/knowledge-graph",
  review: "/performance-review",
};
const hrefOfAction = (action: string | null) => {
  const area = (action ?? "").split(".")[0];
  return MANUAL[area === "goal" ? "goals" : area === "habit" ? "habits" : area === "topic" || area === "subject" ? "subjects" : area === "book" ? "books" : area] ?? "/journal";
};
/** A private record (the diary, My Health) is named by what it is, never by what it holds. */
const QUIET_WORDS: Record<string, { created: string; other: string }> = {
  diary: { created: "Added a diary entry", other: "A change to your diary" },
  life: { created: "Added to My Health", other: "A change to My Health" },
};
const quietOf = (action: string | null) => QUIET_WORDS[(action ?? "").split(".")[0]];

/** A part's words and where it stands now. */
function partOf(receipt: EchoReceipt, change: EchoChange | null, r: SaveRecords): SavePart {
  const base = { receiptId: receipt.id, action: receipt.a ?? null, change };
  if (!change) return { ...base, words: "A change Echo saved before its history kept details", state: "kept", reversible: false, why: "Echo kept no details of this change.", href: hrefOfAction(receipt.a ?? null) };
  switch (change.k) {
    case "study": {
      const was = rowsMinutes(change.before);
      const now = rowsMinutes(change.after);
      const name = subjectName(r, change.subjectId);
      const words = was === 0 ? `${name}: ${formatMinutes(now)} on ${dayWord(change.date)}` : `${name} on ${dayWord(change.date)}: from ${minutesWords(was)} to ${minutesWords(now)}`;
      const current = rowsOf(day(r, change.date), change.subjectId);
      const asLeft = same(current, change.after);
      return { ...base, words, state: asLeft ? "asLeft" : "changedSince", reversible: asLeft, ...(asLeft ? {} : { why: "That day's study for this subject has changed since Echo saved it, so setting it back would overwrite the newer entry." }), href: "/journal" };
    }
    case "goal": {
      const goal = r.goals.find((g) => g.id === change.goalId);
      const fmt = (v: number | string | null) => (v === null ? "none" : typeof v === "number" ? String(Math.round(v * 100) / 100) : formatDate(v));
      const title = goal?.title ?? "a goal";
      const words = change.field === "target" ? `“${title}” target: from ${fmt(change.before)} to ${fmt(change.after)}` : `“${title}” deadline: from ${fmt(change.before)} to ${fmt(change.after)}`;
      if (!goal) return { ...base, words, state: "gone", reversible: false, why: "The goal is no longer active (completed, archived or deleted). Echo doesn't bring it back.", href: "/goals" };
      const now = change.field === "target" ? (goal.target ?? null) : (goal.deadline ?? null);
      const asLeft = now === change.after;
      const reversible = asLeft && change.before !== null;
      return { ...base, words, state: asLeft ? "asLeft" : "changedSince", reversible, ...(reversible ? {} : { why: asLeft ? "It had no value before, and Echo can't clear one." : "The goal has changed since Echo saved this." }), href: `/goals?goal=${goal.id}` };
    }
    case "item": {
      const plan = r.plans.find((p) => p.id === change.planId);
      const item = plan?.items?.find((i) => i.id === change.itemId);
      const words = `“${change.title}”: from ${change.before ? dayWord(change.before) : "no date"} to ${change.after ? dayWord(change.after) : "no date"}`;
      if (!item) return { ...base, words, state: "gone", reversible: false, why: "The activity or its plan is gone or archived.", href: "/roadmap" };
      const asLeft = (item.targetDate ?? null) === change.after && item.status === change.status;
      const reversible = asLeft && change.before !== null;
      return { ...base, words, state: asLeft ? "asLeft" : "changedSince", reversible, ...(reversible ? {} : { why: asLeft ? "It had no date before, and Echo can't clear a date." : "The activity has changed since Echo saved this." }), href: `/roadmap?plan=${change.planId}&item=${change.itemId}` };
    }
    case "revision": {
      const item = r.revisions.find((x) => x.id === change.itemId);
      const words = `The revision of ${change.topic}: from ${dayWord(change.before)} to ${dayWord(change.after)}`;
      if (!item) return { ...base, words, state: "gone", reversible: false, why: "The revision is no longer in your queue.", href: "/revision" };
      const asLeft = item.nextDue === change.after;
      return { ...base, words, state: asLeft ? "asLeft" : "changedSince", reversible: asLeft, ...(asLeft ? {} : { why: "The revision has been rescheduled or done since." }), href: "/revision" };
    }
    case "created":
      return { ...base, words: change.label ? `Added “${change.label}”` : (quietOf(change.what)?.created ?? "Added a new record"), state: "kept", reversible: false, why: "Echo never deletes. Remove it where it lives if you don't want it.", href: hrefOfAction(change.what) };
    case "other":
      return { ...base, words: change.label || (quietOf(receipt.a ?? null)?.other ?? "A change to the day's record"), state: "kept", reversible: false, why: "Echo can't take this kind of change back. Edit it where it lives.", href: hrefOfAction(receipt.a ?? null) };
  }
}

/** Echo's saves from the account's receipts, newest first: one entry per confirmation. */
export function echoSaves(receipts: readonly EchoReceipt[] | undefined, records: SaveRecords): EchoSave[] {
  const byBatch = new Map<string, EchoReceipt[]>();
  // Receipts are kept in the order they were made: the last index breaks a tie between saves made at the same moment.
  const order = new Map<string, number>();
  (receipts ?? []).forEach((r, i) => {
    if (!r.b) return;
    byBatch.set(r.b, [...(byBatch.get(r.b) ?? []), r]);
    order.set(r.b, i);
  });
  const saves: EchoSave[] = [...byBatch.entries()].map(([batch, list]) => {
    const at = list.map((x) => x.at).sort()[0];
    const parts = list.flatMap((x) => (x.c?.length ? x.c.map((c) => partOf(x, c, records)) : [partOf(x, null, records)]));
    const undoOf = list.find((x) => x.u)?.u;
    return { batch, at, parts: dedupe(parts), ...(undoOf ? { undoOf } : {}) };
  });
  for (const s of saves) if (s.undoOf) {
    const original = saves.find((x) => x.batch === s.undoOf);
    if (original && !original.undoneBy) original.undoneBy = s.batch;
  }
  return saves.sort((a, b) => b.at.localeCompare(a.at) || (order.get(b.batch) ?? 0) - (order.get(a.batch) ?? 0));
}

/** Two changes of one save to the same subject's day are one: the save's rows before and after it. */
function dedupe(parts: SavePart[]): SavePart[] {
  const seen = new Set<string>();
  return parts.filter((p) => {
    if (p.change?.k !== "study") return true;
    const k = `${p.change.date}|${p.change.subjectId}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/* ── Safe Undo ──────────────────────────────────────────────── */

export interface UndoPlan {
  batch: string;
  /** The changes that set the save back, each from the value Echo left. */
  changes: PlanChange[];
  /** What stays, and why, with where to change it. */
  stays: { words: string; why: string; href?: string }[];
  /** Why nothing can be undone, when nothing can. */
  refused?: "undone" | "isUndo" | "nothingReversible";
}

/** The undo of a save, worked out against the records as they are now. Writes nothing. */
export function undoPlan(save: EchoSave, records: SaveRecords): UndoPlan {
  const out: UndoPlan = { batch: save.batch, changes: [], stays: [] };
  if (save.undoneBy) return { ...out, refused: "undone" };
  if (save.undoOf) return { ...out, refused: "isUndo" };
  for (const p of save.parts) {
    const c = p.change;
    if (!p.reversible || !c || c.k === "created" || c.k === "other") {
      out.stays.push({ words: p.words, why: p.why ?? "Echo can't take this back.", ...(p.href ? { href: p.href } : {}) });
      continue;
    }
    switch (c.k) {
      case "study":
        out.changes.push(studyChange("Undo", records, c.date, c.subjectId, c.after, c.before, `undo:${p.receiptId}`));
        break;
      case "goal": {
        const goal = records.goals.find((g) => g.id === c.goalId)!;
        const v = (x: number | string | null) => (typeof x === "number" ? `${Math.round(x * 100) / 100}${goal.unit ? ` ${goal.unit}` : ""}` : x ? formatDate(x) : "none");
        out.changes.push({ kind: "changeGoal", goalId: c.goalId, title: goal.title, field: c.field, from: c.after, to: c.before as number | ISODate, label: `Undo: “${goal.title}” ${c.field} back to ${v(c.before)} (now ${v(c.after)})` });
        break;
      }
      case "item":
        out.changes.push({ kind: "dateActivity", planId: c.planId, itemId: c.itemId, title: c.title, status: c.status, date: c.before!, from: c.after, taskId: `undo:${p.receiptId}`, label: `Undo: “${c.title}” back to ${dayWord(c.before!)}` });
        break;
      case "revision":
        out.changes.push({ kind: "moveRevision", itemId: c.itemId, topic: c.topic, date: c.before, from: c.after, taskId: `undo:${p.receiptId}`, label: `Undo: the revision of ${c.topic} back to ${dayWord(c.before)}` });
        break;
    }
  }
  if (!out.changes.length) out.refused = "nothingReversible";
  return out;
}

/** One subject's rows on a day set from `from` to `to`, in words: "Undo: Polity & Governance on Fri 4 Dec, from 3 h to 1 h". */
function studyChange(verb: string, records: SaveRecords, date: ISODate, subjectId: string, from: EchoStudyRow[], to: EchoStudyRow[], taskId: string): PlanChange {
  return { kind: "studyRows", date, subjectId, subjectName: subjectName(records, subjectId), rows: to, expected: from, taskId, label: `${verb}: ${subjectName(records, subjectId)} on ${dayWord(date)}, from ${minutesWords(rowsMinutes(from))} to ${minutesWords(rowsMinutes(to))}` };
}

/* ── corrections of saved study ─────────────────────────────── */

export type StudyCorrection =
  | { kind: "subject"; toSubjectId: string }
  | { kind: "minutes"; minutes: number }
  | { kind: "date"; to: ISODate }
  /** The study was already credited by a Focus session: Echo's entry counts it twice. */
  | { kind: "focusDuplicate" };

export type CorrectionResult =
  | { ok: true; changes: PlanChange[]; understood: string; unchanged: string[] }
  | { ok: false; reason: "noStudy" | "severalStudy" | "changedSince" | "notAdditive" | "severalRows" | "sameSubject" | "sameDate" | "futureDate" | "noFocus" | "dayFull"; explain: string; href: string };

/** The rows Echo's save added to a subject's day, when all it did was add rows (the usual "I studied … for …"). */
function contribution(before: readonly EchoStudyRow[], after: readonly EchoStudyRow[]): EchoStudyRow[] | null {
  const left = [...after];
  for (const b of before) {
    const i = left.findIndex((a) => Math.abs(a.hours - b.hours) < 1e-6 && (a.topics ?? []).join("\u0000") === (b.topics ?? []).join("\u0000"));
    if (i < 0) return null;
    left.splice(i, 1);
  }
  return left.length ? left : null;
}

/**
 * A correction of study Echo saved ("That was History, not Polity", "I meant 40 minutes", "It was
 * yesterday", "I already logged this in Focus"), as changes for Echo's review. Only Echo's own rows
 * move: the day's other entries, and other subjects, stay exactly as they are.
 */
export function correctStudy(save: EchoSave, correction: StudyCorrection, records: SaveRecords, today: ISODate, subjectId?: string): CorrectionResult {
  const study = save.parts.filter((p) => p.change?.k === "study" && (!subjectId || (p.change.k === "study" && p.change.subjectId === subjectId)));
  const fail = (reason: Extract<CorrectionResult, { ok: false }>["reason"], explain: string, href = "/journal"): CorrectionResult => ({ ok: false, reason, explain, href });
  if (!study.length) return fail("noStudy", "That save has no study time to correct.");
  if (study.length > 1) {
    // The example names the save's own subjects, in words Echo reads as this correction (O17).
    const names = study.map((p) => (p.change?.k === "study" ? subjectName(records, p.change.subjectId) : "")).filter(Boolean);
    return fail("severalStudy", `That save recorded more than one subject. Say which one was wrong, for example “That was ${names[1] ?? "History"}, not ${names[0] ?? "Polity"}”.`);
  }
  const part = study[0];
  const c = part.change as Extract<EchoChange, { k: "study" }>;
  const name = subjectName(records, c.subjectId);
  if (part.state !== "asLeft") return fail("changedSince", `${name} on ${dayWord(c.date)} has changed since Echo saved it, so Echo won't move it. Edit the day in the Journal.`);
  const added = contribution(c.before, c.after);
  if (!added) return fail("notAdditive", `That save changed ${name}'s time on ${dayWord(c.date)} from ${minutesWords(rowsMinutes(c.before))} to ${minutesWords(rowsMinutes(c.after))} rather than adding to it. Edit the day in the Journal, or undo the save.`);
  const addedMinutes = rowsMinutes(added);
  const stripTopics = (rows: EchoStudyRow[]) => rows.map((r) => ({ hours: r.hours }));
  const change = (date: ISODate, id: string, from: EchoStudyRow[], to: EchoStudyRow[], verb = "Correct"): PlanChange => studyChange(verb, records, date, id, from, to, `correct:${part.receiptId}:${id}:${date}`);
  const others = (date: ISODate, except: string[]) =>
    [...new Set((day(records, date)?.blocks ?? []).filter((b) => Number(b.hours) > 0 && !except.includes(b.subjectId)).map((b) => b.subjectId))].map((id) => `${subjectName(records, id)} on ${dayWord(date)}`);
  switch (correction.kind) {
    case "subject": {
      if (correction.toSubjectId === c.subjectId) return fail("sameSubject", `That entry is already ${name}.`);
      const to = correction.toSubjectId;
      const toNow = rowsOf(day(records, c.date), to);
      return {
        ok: true,
        understood: `The ${formatMinutes(addedMinutes)} Echo saved on ${dayWord(c.date)} was ${subjectName(records, to)}, not ${name}.`,
        changes: [change(c.date, c.subjectId, c.after, c.before), change(c.date, to, toNow, [...toNow, ...stripTopics(added)])],
        unchanged: [...(c.before.length ? [`${name}'s other ${minutesWords(rowsMinutes(c.before))} that day`] : []), ...others(c.date, [c.subjectId, to])],
      };
    }
    case "minutes": {
      if (added.length > 1) return fail("severalRows", `That save added ${added.length} entries for ${name}. Edit the day in the Journal to change one of them.`);
      if (!(correction.minutes > 0) || correction.minutes > 24 * 60) return fail("dayFull", "That isn't a time Echo can record for one entry.");
      const row = { ...added[0], hours: correction.minutes / 60 };
      return {
        ok: true,
        understood: `The entry was ${formatMinutes(correction.minutes)}, not ${formatMinutes(addedMinutes)}.`,
        changes: [change(c.date, c.subjectId, c.after, [...c.before, row])],
        unchanged: [...(c.before.length ? [`${name}'s other ${minutesWords(rowsMinutes(c.before))} that day`] : []), ...others(c.date, [c.subjectId])],
      };
    }
    case "date": {
      if (correction.to === c.date) return fail("sameDate", `That entry is already on ${dayWord(c.date)}.`);
      if (correction.to > today) return fail("futureDate", "Study can't be recorded on a day that hasn't happened yet.");
      const there = rowsOf(day(records, correction.to), c.subjectId);
      return {
        ok: true,
        understood: `The ${formatMinutes(addedMinutes)} of ${name} was on ${dayWord(correction.to)}, not ${dayWord(c.date)}.`,
        changes: [change(c.date, c.subjectId, c.after, c.before), change(correction.to, c.subjectId, there, [...there, ...added])],
        unchanged: [...others(c.date, [c.subjectId]), ...others(correction.to, [c.subjectId])],
      };
    }
    case "focusDuplicate": {
      const credited = (day(records, c.date)?.focusCredits ?? []).filter((f) => f.subjectId === c.subjectId).reduce((n, f) => n + f.minutes, 0);
      // Focus Mode is a dialog, not a page: the time it credits is the day's study in the Daily Journal.
      if (!credited) return fail("noFocus", `Focus has no session credited to ${name} on ${dayWord(c.date)}, so nothing was counted twice.`);
      return {
        ok: true,
        understood: `Focus already credited ${formatMinutes(credited)} of ${name} on ${dayWord(c.date)}; Echo's ${formatMinutes(addedMinutes)} counted the same study again.`,
        changes: [change(c.date, c.subjectId, c.after, c.before, "Remove the repeat")],
        unchanged: [`The Focus session's ${formatMinutes(credited)}`, ...others(c.date, [c.subjectId])],
      };
    }
  }
}

/* ── why a goal's figure went down ──────────────────────────── */

/** Echo's own corrections and undos of study inside a period: the changes Echo knows of that took time away. */
export function studyReductions(saves: readonly EchoSave[], period: { start: ISODate; end: ISODate }, records: SaveRecords): { words: string; at: string }[] {
  const out: { words: string; at: string }[] = [];
  for (const s of saves) {
    for (const p of s.parts) {
      if (p.change?.k !== "study") continue;
      const c = p.change;
      if (c.date < period.start || c.date > period.end) continue;
      const lost = rowsMinutes(c.before) - rowsMinutes(c.after);
      if (lost > 1e-6) out.push({ words: `${subjectName(records, c.subjectId)} on ${dayWord(c.date)} went from ${minutesWords(rowsMinutes(c.before))} to ${minutesWords(rowsMinutes(c.after))}${s.undoOf ? " (an undo)" : ""}`, at: s.at });
    }
  }
  return out;
}
