import type { ISODate, JournalEntry, StudyBlock } from "@/lib/types";
import type { GoalDraft, HabitDrafts } from "@/lib/daily-capture";
import type { WeeklyTargetIntent } from "@/lib/roadmap";
import type { ActionParams, ActionProposal, EchoResult, RecordOperation } from "@/lib/echo/types";
import type { ExecutionReport } from "@/lib/echo/orchestrator";
import type { ConfirmationContract } from "@/lib/echo/confirmation";
import { applyJournalParams, applyLifeParams, journalDraftFor, type JournalDayParams, type LifeDayParams } from "@/lib/echo/actions/apply";
import { inputDef, type LifeDraft, type LifeNumberKey } from "@/lib/life-entry";
import { toDraft } from "@/lib/journal-draft";
import { formatHours, round } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════
   PROJECT ONE — Echo's saves and the day's open entry
   Echo and Daily Capture save differently. Echo saves what the student
   confirmed straight away (echo_commit for an account, the sample in
   the demo). Daily Capture keeps the day's manual edits as a draft
   until "Finish my entry", measured against the records the edit
   started from. Used together, a save from Echo lands under a draft
   that doesn't know about it, and saving the draft as it was would
   either undo Echo's change or count it twice.

   This works out, for a draft and the changes Echo just saved, what the
   draft should become. It never writes anything itself:

     1. It checks that the record now holds exactly what the record the
        draft started from would hold with Echo's changes, and nothing
        else. If something else changed it too (another device), the
        draft is left as it was, so saving still asks before replacing.
     2. Fields the student hasn't touched take the record's new value.
     3. Fields the student has touched keep the student's value, with
        Echo's change applied on top where the two simply add up: a
        topic or a revision Echo added, words appended to a reflection,
        or study time Echo was told to add ("another hour").
     4. Where the two can't both be right (Echo saved three hours of
        Polity after the student typed two, without saying "more"),
        the draft keeps the student's value and a question asks which
        is right. Finishing waits for the answer.

   Goals, habits and weekly targets are drafts of wanted states, checked
   against the records when they're saved, so a change Echo made there
   is never applied twice; only a draft that now contradicts it needs a
   question.
   ════════════════════════════════════════════════════════════════ */

/** One change Echo has just written, as the reconciliation needs it. */
export interface LandedChange {
  proposalId: string;
  /** Echo's idempotency key: the same change keeps it across retries, so it is reconciled once. */
  key: string;
  module: string;
  operation: RecordOperation;
  date: ISODate | null;
  params: ActionParams;
  /** The change was said as an addition ("another hour", "two more litres"). */
  additive: boolean;
  /** The amount before and after, in Echo's canonical units (minutes for time), when it's a number. */
  existing: number | null;
  proposed: number | null;
  /** How the review named it, for the list of what Echo saved: "Study time · Polity & Governance". */
  label: string;
  /** What it became, as the review showed it: "3h". */
  after: string | null;
}

/** States after which a change is newly in the records because of this save. */
const FRESH_IN_ACCOUNT = new Set(["cloud_synchronized", "content_verified", "conflicted"]);
const NOT_WRITTEN = new Set(["failed", "verification_failed", "cancelled", "refused", "already_applied"]);

function numberOf(v: ActionProposal["existing"]): number | null {
  return v && v.kind === "number" ? v.value : null;
}

/**
 * Whether the words for this change asked for an addition ("another hour",
 * "two more litres"). Echo adds to a reading it already has only when told
 * to (an "increment"); with nothing recorded yet it creates one either way,
 * so the clause's own quantity says whether it was said as more.
 */
export function saidAsAddition(result: Pick<EchoResult, "clauses">, p: Pick<ActionProposal, "operation" | "source" | "delta" | "proposed">): boolean {
  if (p.operation === "increment") return true;
  if (p.operation !== "create") return false;
  const clause = result.clauses.find((c) => c.index === p.source.clauseIndex) ?? result.clauses[p.source.clauseIndex];
  if (!clause) return false;
  const amount = p.delta?.kind === "number" ? p.delta.value : p.proposed?.kind === "number" ? p.proposed.value : null;
  const quantities = clause.quantities.filter((q) => q.kind !== "clock");
  // "Polity for two hours and History for another hour": the quantity that is this change's own.
  const own = quantities.length === 1 ? quantities[0] : quantities.find((q) => amount !== null && Math.abs(q.value - amount) < 1e-6);
  if (own) return own.incremental;
  return clause.mode === "add" && quantities.every((q) => q.incremental);
}

/**
 * The changes this save wrote, newly, from Echo's own report: for a
 * signed-in account what the server saved (read back or not), in the
 * demo what was applied to the sample. Changes that were already there
 * ("already_applied") and changes that failed are left out.
 */
export function landedChanges(
  result: EchoResult | null,
  report: ExecutionReport | null,
  options: { account: boolean; contract?: ConfirmationContract | null },
): LandedChange[] {
  if (!result || !report) return [];
  const byId = new Map(result.proposals.map((p) => [p.proposalId, p] as const));
  const out: LandedChange[] = [];
  for (const a of report.actions) {
    const fresh = options.account ? FRESH_IN_ACCOUNT.has(a.state) : a.history.includes("applied_locally") && !NOT_WRITTEN.has(a.state);
    if (!fresh) continue;
    const p = byId.get(a.proposalId);
    if (!p?.params) continue;
    const item = options.contract?.items.find((i) => i.proposalId === p.proposalId);
    const records = item?.records.filter((r) => r.label && r.label !== item.field.label).map((r) => r.label) ?? [];
    out.push({
      proposalId: p.proposalId,
      key: p.idempotencyKey,
      module: p.module,
      operation: p.operation,
      date: "date" in p.params && typeof p.params.date === "string" ? p.params.date : p.effectiveDate,
      params: p.params,
      additive: saidAsAddition(result, p),
      existing: numberOf(p.existing),
      proposed: numberOf(p.proposed),
      label: [item?.field.label ?? p.fieldId, ...records].join(" · "),
      after: item?.after ?? null,
    });
  }
  return out;
}

/* ── questions ────────────────────────────────────────────────── */

/** How a chosen answer changes the drafts. Plain data, so a question survives a reload with the draft. */
export type Resolution =
  | { kind: "study"; subjectId: string; rows: StudyBlock[] }
  | { kind: "rating"; key: "mood" | "energy" | "motivation" | "focus"; value: number }
  | { kind: "life-number"; key: LifeNumberKey; value: string }
  | { kind: "life-night"; night: Pick<LifeDraft, "bedtime" | "wakeTime" | "sleepQuality"> & { sleepHours: string } }
  | { kind: "life-text"; field: "note" | "exerciseType"; value: string }
  | { kind: "goal"; goalId: string; set?: Partial<GoalDraft>; drop?: (keyof GoalDraft)[]; milestone?: { id: string; want: boolean | null } }
  | { kind: "habit"; habitId: string; want: boolean | null }
  | { kind: "weekly"; planId: string; itemId: string; intent: WeeklyTargetIntent | null }
  | { kind: "none" };

export interface QuestionOption {
  id: "mine" | "echo" | "both";
  label: string;
  resolution: Resolution;
}

/** A place where Echo's saved change and the student's unsaved one disagree. */
export interface ReconcileQuestion {
  /** Stable for the place it's about, so a second save there replaces it. */
  id: string;
  section: "day" | "life" | "goals" | "habit";
  date: ISODate;
  title: string;
  detail: string;
  options: QuestionOption[];
  /** What the draft holds until the student answers: always their own value. */
  holding: QuestionOption["id"];
}

/* ── the journal ──────────────────────────────────────────────── */

const RATINGS = ["mood", "energy", "motivation", "focus"] as const;
const LISTS = ["wins", "failures", "lessons", "tags"] as const;
const TEXTS = ["highlights", "reflection"] as const;
const LINKS = ["booksStudied", "mocksAttempted", "currentAffairs"] as const;

const hoursOf = (rows: readonly StudyBlock[], subjectId: string) => round(rows.filter((b) => b.subjectId === subjectId).reduce((a, b) => a + (Number(b.hours) || 0), 0), 4);
const counted = (rows: readonly StudyBlock[]) => rows.filter((b) => b.subjectId && Number(b.hours) > 0).map((b) => [b.subjectId, round(Number(b.hours), 4)] as const);
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** What a journal day holds that Echo can write, in a form two copies can be compared by. */
export function journalContent(entry: JournalEntry | null | undefined): string {
  if (!entry) return "null";
  const d = toDraft(entry);
  return JSON.stringify({
    blocks: counted(d.blocks),
    topics: (d.completedTopics ?? []).map((c) => c.topicId || c.name.trim().toLowerCase()),
    revisions: (d.revisionSessions ?? []).map((s) => [s.revisionItemId ?? "", s.topic.trim().toLowerCase(), s.subjectId ?? "", s.recalled !== false]),
    ratings: RATINGS.map((k) => d[k]),
    texts: TEXTS.map((k) => (d[k] ?? "").trim()),
    lists: LISTS.map((k) => d[k] ?? []),
    books: (d.booksStudied ?? []).map((b) => b.bookId ?? b.title),
    mocks: (d.mocksAttempted ?? []).map((m) => m.mockId ?? m.name),
    affairs: (d.currentAffairs ?? []).map((c) => c.caId ?? c.title),
    files: [...(d.fileIds ?? [])].sort(),
    focus: (d.focusCredits ?? []).map((c) => JSON.stringify(c)),
  });
}

export type JournalRebase =
  /** The record changed in ways that aren't Echo's alone: leave the draft, so saving asks. */
  | { kind: "diverged" }
  /**
   * The draft on top of the record as it is now. `combined` says, in words,
   * where Echo's change was added to the student's; `questions` where the
   * student has to choose.
   */
  | { kind: "rebased"; draft: JournalEntry; questions: ReconcileQuestion[]; combined: string[] };

/** Rows for one subject, in the order the draft has them, replaced by `rows`, kept where that subject's first row was. */
export function withSubjectRows(blocks: readonly StudyBlock[], subjectId: string, rows: readonly StudyBlock[]): StudyBlock[] {
  const at = blocks.findIndex((b) => b.subjectId === subjectId);
  const rest = blocks.filter((b) => b.subjectId !== subjectId);
  const copy = rows.map((r) => ({ ...r }));
  if (at < 0) return [...rest, ...copy];
  const before = blocks.slice(0, at).filter((b) => b.subjectId !== subjectId).length;
  return [...rest.slice(0, before), ...copy, ...rest.slice(before)];
}

/**
 * The day's journal draft after Echo saved `changes` for that day.
 * `base` is the record the draft started from, `theirs` the record now,
 * `mine` the draft. `subjectName` names subjects in the questions.
 */
export function rebaseJournal(input: {
  date: ISODate;
  base: JournalEntry | null;
  theirs: JournalEntry | null;
  mine: JournalEntry;
  changes: readonly LandedChange[];
  subjectName?: (id: string) => string;
}): JournalRebase {
  const { date, base, theirs, mine } = input;
  const ops = input.changes.filter((c) => c.params.action === "journal.day.apply" && c.date === date);
  const name = input.subjectName ?? ((id: string) => id);
  const baseDraft = journalDraftFor(base ?? undefined, date);
  // 1. The record now must be the starting record with Echo's changes, and nothing else.
  const expected = ops.reduce((d, c) => applyJournalParams(d, c.params as JournalDayParams), baseDraft);
  if (!theirs || journalContent(expected) !== journalContent(theirs)) return { kind: "diverged" };
  const startedFrom = toDraft(base ?? { ...baseDraft, totalHours: 0 });
  const now = toDraft(theirs);

  const next: JournalEntry = { ...mine, blocks: mine.blocks.map((b) => ({ ...b })) };
  const questions: ReconcileQuestion[] = [];
  const combined: string[] = [];

  // Study rows: untouched rows follow the record; a subject the student changed too is worked out per change.
  const studyOps = ops.filter((c) => (c.params as JournalDayParams).studyMinutes || (c.params as JournalDayParams).correction);
  const touched = (subjectId: string) => !same(mine.blocks.filter((b) => b.subjectId === subjectId), startedFrom.blocks.filter((b) => b.subjectId === subjectId));
  if (studyOps.length) {
    if (same(counted(mine.blocks), counted(startedFrom.blocks))) {
      // The student's rows are the starting rows (perhaps with an empty one to fill in): the record's rows, then any empty rows.
      next.blocks = [...now.blocks.map((b) => ({ ...b })), ...mine.blocks.filter((b) => !b.subjectId || !(Number(b.hours) > 0)).map((b) => ({ ...b }))];
    } else {
      for (const c of studyOps) {
        const p = c.params as JournalDayParams;
        if (p.correction) {
          const { fromSubjectId: from, toSubjectId: to } = p.correction;
          if (!touched(from) && !touched(to)) next.blocks = applyJournalParams({ ...next, blocks: next.blocks }, { action: "journal.day.apply", date, correction: p.correction }).blocks;
          else
            questions.push({
              id: `day:${date}:correct:${from}`,
              section: "day",
              date,
              title: `Study moved from ${name(from)} to ${name(to)}`,
              detail: `Echo moved the time saved for ${name(from)} to ${name(to)}, and you had changed those rows here too.`,
              holding: "mine",
              options: [
                { id: "mine", label: "Keep my rows", resolution: { kind: "none" } },
                { id: "echo", label: `Use Echo's: ${formatHours(hoursOf(now.blocks, to))} of ${name(to)}`, resolution: { kind: "study", subjectId: to, rows: now.blocks.filter((b) => b.subjectId === to) } },
              ],
            });
          continue;
        }
        const s = p.studyMinutes!;
        if (!touched(s.subjectId)) {
          // The student didn't change this subject: it follows the record.
          next.blocks = withSubjectRows(next.blocks, s.subjectId, now.blocks.filter((b) => b.subjectId === s.subjectId));
          continue;
        }
        const mineRows = mine.blocks.filter((b) => b.subjectId === s.subjectId && Number(b.hours) > 0);
        const echoRows = now.blocks.filter((b) => b.subjectId === s.subjectId);
        const added = s.mode === "replace-row" ? [] : [{ subjectId: s.subjectId, hours: s.minutes / 60 }];
        const bothRows = [...mineRows, ...added];
        if (s.mode !== "replace-row" && c.additive) {
          // Said as more ("another hour"): it adds to what the student entered.
          next.blocks = withSubjectRows(next.blocks, s.subjectId, bothRows);
          combined.push(`${name(s.subjectId)}: ${formatHours(hoursOf(mineRows, s.subjectId))} you entered + ${formatHours(s.minutes / 60)} from Echo = ${formatHours(hoursOf(bothRows, s.subjectId))}`);
          continue;
        }
        const mineH = hoursOf(mineRows, s.subjectId);
        const echoH = hoursOf(echoRows, s.subjectId);
        questions.push({
          id: `day:${date}:study:${s.subjectId}`,
          section: "day",
          date,
          title: `${name(s.subjectId)} study time`,
          detail: `You entered ${formatHours(mineH)} here, and Echo saved ${formatHours(echoH)}. Which is right?`,
          holding: "mine",
          options: [
            ...(s.mode !== "replace-row"
              ? [{ id: "both" as const, label: `Both: ${formatHours(hoursOf(bothRows, s.subjectId))} in total`, resolution: { kind: "study" as const, subjectId: s.subjectId, rows: bothRows } }]
              : []),
            { id: "echo", label: `Echo's: ${formatHours(echoH)}`, resolution: { kind: "study", subjectId: s.subjectId, rows: echoRows } },
            { id: "mine", label: `Mine: ${formatHours(mineH)}`, resolution: { kind: "study", subjectId: s.subjectId, rows: mineRows } },
          ],
        });
      }
    }
  }

  // Ratings: a rating the student set differently from Echo's is asked about.
  for (const key of RATINGS) {
    if (!ops.some((c) => (c.params as JournalDayParams).rating?.key === key)) continue;
    if (mine[key] === startedFrom[key]) next[key] = now[key];
    else if (mine[key] !== now[key]) {
      questions.push({
        id: `day:${date}:rating:${key}`,
        section: "day",
        date,
        title: `${key[0].toUpperCase()}${key.slice(1)}`,
        detail: `You chose ${mine[key]} of 5 here, and Echo saved ${now[key]} of 5.`,
        holding: "mine",
        options: [
          { id: "echo", label: `Echo's: ${now[key]} of 5`, resolution: { kind: "rating", key, value: now[key] } },
          { id: "mine", label: `Mine: ${mine[key]} of 5`, resolution: { kind: "rating", key, value: mine[key] } },
        ],
      });
    }
  }

  // Additions that can't contradict anything: topics, revisions, linked records, words and list items.
  const additions = ops.filter((c) => {
    const p = c.params as JournalDayParams;
    return p.topic || p.revision || p.text || p.link;
  });
  if (additions.length) {
    const stripped: JournalDayParams[] = additions.map((c) => {
      const p = c.params as JournalDayParams;
      return { action: "journal.day.apply", date, ...(p.topic ? { topic: p.topic } : {}), ...(p.revision ? { revision: p.revision } : {}), ...(p.text ? { text: p.text } : {}), ...(p.link ? { link: p.link } : {}) };
    });
    // Fields the student hasn't touched take the record's; the rest get Echo's additions on top.
    const merged = stripped.reduce((d, p) => applyJournalParams(d, p), { ...next, blocks: next.blocks });
    next.completedTopics = same(mine.completedTopics, startedFrom.completedTopics) ? now.completedTopics : merged.completedTopics;
    next.revisionSessions = same(mine.revisionSessions, startedFrom.revisionSessions) ? now.revisionSessions : merged.revisionSessions;
    for (const k of [...TEXTS, ...LISTS, ...LINKS]) {
      (next as unknown as Record<string, unknown>)[k] = same(mine[k], startedFrom[k]) ? now[k] : merged[k];
    }
  }
  return { kind: "rebased", draft: next, questions, combined };
}

/* ── the Life Dashboard ───────────────────────────────────────── */

/** Readings that add up over a day, where "both" can mean adding them. */
const ADDITIVE: ReadonlySet<LifeNumberKey> = new Set(["waterLiters", "walkKm", "runKm", "exerciseMinutes", "meditationMin", "deepWorkHours"]);
const NIGHT = ["bedtime", "wakeTime", "sleepQuality"] as const;

const num = (s: string | undefined) => {
  const t = (s ?? "").trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};
const sameNumber = (a: string | undefined, b: string | undefined) => {
  const x = num(a);
  const y = num(b);
  return x === null || y === null ? (a ?? "").trim() === (b ?? "").trim() : Math.abs(x - y) < 1e-9;
};
const text = (n: number, key: LifeNumberKey) => String(inputDef(key).integer ? Math.round(n) : round(n, 2));
const show = (s: string, key: LifeNumberKey) => (s.trim() ? `${s.trim()} ${inputDef(key).unit}` : "nothing");

/** What a Life day holds, for comparing two copies. */
export function lifeContent(d: LifeDraft): string {
  const numbers = Object.fromEntries(Object.entries(d.numbers).map(([k, v]) => [k, num(v)]));
  return JSON.stringify({ numbers, bedtime: d.bedtime || "", wakeTime: d.wakeTime || "", quality: d.sleepQuality ?? null, exercise: d.exerciseType || "", note: (d.note ?? "").trim() });
}

export type LifeRebase = { kind: "diverged" } | { kind: "rebased"; draft: LifeDraft; questions: ReconcileQuestion[]; combined: string[] };

/** The day's Life draft after Echo saved `changes` for that day (drafts are the form's strings). */
export function rebaseLife(input: { date: ISODate; base: LifeDraft; theirs: LifeDraft; mine: LifeDraft; changes: readonly LandedChange[] }): LifeRebase {
  const { date, base, theirs, mine } = input;
  const ops = input.changes.filter((c) => c.params.action === "life.day.apply" && c.date === date);
  const expected = ops.reduce((d, c) => applyLifeParams(d, c.params as LifeDayParams), base);
  if (lifeContent(expected) !== lifeContent(theirs)) return { kind: "diverged" };
  const next: LifeDraft = { ...mine, numbers: { ...mine.numbers } };
  const questions: ReconcileQuestion[] = [];
  const combined: string[] = [];

  for (const c of ops) {
    const p = c.params as LifeDayParams;
    if (p.key && p.value !== undefined) {
      const key = p.key;
      const label = inputDef(key).label;
      if (sameNumber(mine.numbers[key], base.numbers[key]) || sameNumber(mine.numbers[key], theirs.numbers[key])) {
        next.numbers[key] = theirs.numbers[key];
        continue;
      }
      const m = num(mine.numbers[key]) ?? 0;
      const b = num(base.numbers[key]) ?? 0;
      const t = num(theirs.numbers[key]) ?? 0;
      const both = text(t + (m - b), key);
      if (c.additive && ADDITIVE.has(key)) {
        // Said as more: it adds to what the student entered.
        next.numbers[key] = both;
        combined.push(`${label}: ${show(mine.numbers[key], key)} you entered + ${round(t - b, 2)} ${inputDef(key).unit} from Echo = ${show(both, key)}`);
        continue;
      }
      questions.push({
        id: `life:${date}:${key}`,
        section: "life",
        date,
        title: label,
        detail: `You entered ${show(mine.numbers[key], key)} here, and Echo saved ${show(theirs.numbers[key], key)}.`,
        holding: "mine",
        options: [
          ...(ADDITIVE.has(key) && t > b && m > b ? [{ id: "both" as const, label: `Both: ${show(both, key)}`, resolution: { kind: "life-number" as const, key, value: both } }] : []),
          { id: "echo", label: `Echo's: ${show(theirs.numbers[key], key)}`, resolution: { kind: "life-number", key, value: theirs.numbers[key] } },
          { id: "mine", label: `Mine: ${show(mine.numbers[key], key)}`, resolution: { kind: "life-number", key, value: mine.numbers[key] } },
        ],
      });
    }
    if (p.night) {
      const touched = NIGHT.some((k) => (mine[k] ?? "") !== (base[k] ?? "")) || !sameNumber(mine.numbers.sleepHours, base.numbers.sleepHours);
      if (!touched) {
        for (const k of NIGHT) (next as unknown as Record<string, unknown>)[k] = theirs[k];
        next.numbers.sleepHours = theirs.numbers.sleepHours;
      } else if (NIGHT.some((k) => (mine[k] ?? "") !== (theirs[k] ?? "")) || !sameNumber(mine.numbers.sleepHours, theirs.numbers.sleepHours)) {
        const night = (d: LifeDraft) => [d.bedtime && `bed ${d.bedtime}`, d.wakeTime && `up ${d.wakeTime}`, d.numbers.sleepHours.trim() && `${d.numbers.sleepHours.trim()} h`, d.sleepQuality ? `quality ${d.sleepQuality}/5` : ""].filter(Boolean).join(", ") || "nothing";
        questions.push({
          id: `life:${date}:night`,
          section: "life",
          date,
          title: "Last night's sleep",
          detail: `You entered ${night(mine)} here, and Echo saved ${night(theirs)}.`,
          holding: "mine",
          options: [
            { id: "echo", label: "Echo's night", resolution: { kind: "life-night", night: { bedtime: theirs.bedtime, wakeTime: theirs.wakeTime, sleepQuality: theirs.sleepQuality, sleepHours: theirs.numbers.sleepHours } } },
            { id: "mine", label: "My night", resolution: { kind: "life-night", night: { bedtime: mine.bedtime, wakeTime: mine.wakeTime, sleepQuality: mine.sleepQuality, sleepHours: mine.numbers.sleepHours } } },
          ],
        });
      }
    }
    if (p.exerciseType) {
      if (mine.exerciseType === base.exerciseType) next.exerciseType = theirs.exerciseType;
      else if (mine.exerciseType !== theirs.exerciseType)
        questions.push({
          id: `life:${date}:exerciseType`,
          section: "life",
          date,
          title: "Activity",
          detail: `You chose ${mine.exerciseType || "nothing"} here, and Echo saved ${theirs.exerciseType || "nothing"}.`,
          holding: "mine",
          options: [
            { id: "echo", label: `Echo's: ${theirs.exerciseType}`, resolution: { kind: "life-text", field: "exerciseType", value: theirs.exerciseType } },
            { id: "mine", label: `Mine: ${mine.exerciseType || "none"}`, resolution: { kind: "life-text", field: "exerciseType", value: mine.exerciseType } },
          ],
        });
    }
    if (p.note !== undefined) {
      const was = (base.note ?? "").trim();
      const now = (theirs.note ?? "").trim();
      if ((mine.note ?? "").trim() === was) next.note = theirs.note;
      else if (now.startsWith(was) && now.length > was.length) {
        // Echo added words to the note: they go after the student's own.
        const added = now.slice(was.length).trim();
        next.note = [(mine.note ?? "").trim(), added].filter(Boolean).join(" ").slice(0, 280);
      } else if ((mine.note ?? "").trim() !== now)
        questions.push({
          id: `life:${date}:note`,
          section: "life",
          date,
          title: "A line about the day",
          detail: "You changed the day's note here, and Echo saved a different one.",
          holding: "mine",
          options: [
            { id: "echo", label: "Echo's note", resolution: { kind: "life-text", field: "note", value: theirs.note } },
            { id: "mine", label: "My note", resolution: { kind: "life-text", field: "note", value: mine.note } },
          ],
        });
    }
  }
  return { kind: "rebased", draft: next, questions, combined };
}

/* ── goals, habits, weekly targets and the day's goal links ───── */

/**
 * Questions where a goal draft now contradicts what Echo saved. A draft
 * holds wanted states measured at save time, so everything else is already
 * right: a reading Echo logged that the draft doesn't touch stays, and a
 * milestone the draft also ticks isn't ticked twice.
 */
export function goalQuestions(input: {
  date: ISODate;
  drafts: Readonly<Record<string, GoalDraft>>;
  changes: readonly LandedChange[];
  goalTitle?: (id: string) => string;
  milestoneTitle?: (goalId: string, id: string) => string;
}): ReconcileQuestion[] {
  const { date, drafts } = input;
  const title = input.goalTitle ?? ((id: string) => id);
  const out: ReconcileQuestion[] = [];
  for (const c of input.changes) {
    const p = c.params;
    if (p.action === "goal.reading.log" && p.date === date) {
      const draft = drafts[p.goalId];
      if (draft?.value === undefined) continue;
      const mine = Number(draft.value.trim());
      if (!Number.isFinite(mine) || Math.abs(mine - p.value) < 1e-9) continue;
      const before = c.existing ?? 0;
      const both = round(p.value + (mine - before), 2);
      out.push({
        id: `goals:${date}:${p.goalId}:reading`,
        section: "goals",
        date,
        title: title(p.goalId),
        detail: `You entered a total of ${mine} here, and Echo saved ${p.value}.`,
        holding: "mine",
        options: [
          ...(mine > before && p.value > before ? [{ id: "both" as const, label: `Both: ${both}`, resolution: { kind: "goal" as const, goalId: p.goalId, set: { value: String(both) } } }] : []),
          { id: "echo", label: `Echo's: ${p.value}`, resolution: { kind: "goal", goalId: p.goalId, drop: ["value"] } },
          { id: "mine", label: `Mine: ${mine}`, resolution: { kind: "none" } },
        ],
      });
    }
    if (p.action === "goal.milestone.complete" && p.date === date) {
      if (drafts[p.goalId]?.milestones?.[p.milestoneId] !== false) continue;
      const m = input.milestoneTitle?.(p.goalId, p.milestoneId) ?? "A step";
      out.push({
        id: `goals:${date}:${p.goalId}:milestone:${p.milestoneId}`,
        section: "goals",
        date,
        title: `${title(p.goalId)}: ${m}`,
        detail: "Echo marked this step done, and you had unticked it here.",
        holding: "mine",
        options: [
          { id: "echo", label: "Keep it done", resolution: { kind: "goal", goalId: p.goalId, milestone: { id: p.milestoneId, want: null } } },
          { id: "mine", label: "Untick it", resolution: { kind: "none" } },
        ],
      });
    }
    if (p.action === "goal.update" && p.status) {
      const draft = drafts[p.goalId];
      if (!draft?.status || draft.status === p.status) continue;
      out.push({
        id: `goals:${date}:${p.goalId}:status`,
        section: "goals",
        date,
        title: title(p.goalId),
        detail: `You set it to ${draft.status} here, and Echo saved ${p.status}.`,
        holding: "mine",
        options: [
          { id: "echo", label: `Echo's: ${p.status}`, resolution: { kind: "goal", goalId: p.goalId, drop: ["status"] } },
          { id: "mine", label: `Mine: ${draft.status}`, resolution: { kind: "none" } },
        ],
      });
    }
  }
  return out;
}

/** Questions where a check-in draft now contradicts a check-in Echo saved. */
export function habitQuestions(input: { date: ISODate; drafts: Readonly<HabitDrafts>; changes: readonly LandedChange[]; habitName?: (id: string) => string }): ReconcileQuestion[] {
  const name = input.habitName ?? ((id: string) => id);
  const out: ReconcileQuestion[] = [];
  for (const c of input.changes) {
    const p = c.params;
    if (p.action === "habit.checkin.set" && p.date === input.date && input.drafts[p.habitId] === false) {
      out.push({
        id: `habit:${input.date}:${p.habitId}`,
        section: "habit",
        date: input.date,
        title: name(p.habitId),
        detail: "Echo checked this habit in, and you had unticked it here.",
        holding: "mine",
        options: [
          { id: "echo", label: "Keep the check-in", resolution: { kind: "habit", habitId: p.habitId, want: null } },
          { id: "mine", label: "Untick it", resolution: { kind: "none" } },
        ],
      });
    }
    if (p.action === "habit.correct" && p.date === input.date && p.habitId in input.drafts) {
      out.push({
        id: `habit:${input.date}:${p.habitId}`,
        section: "habit",
        date: input.date,
        title: name(p.habitId),
        detail: "Echo corrected this habit for the day, and you had changed its check-in here.",
        holding: "mine",
        options: [
          { id: "echo", label: "Keep Echo's correction", resolution: { kind: "habit", habitId: p.habitId, want: null } },
          { id: "mine", label: "Keep my check-in", resolution: { kind: "none" } },
        ],
      });
    }
  }
  return out;
}

/** Questions where a weekly-target draft now contradicts a target Echo completed. */
export function weeklyQuestions(input: { date: ISODate; intents: readonly WeeklyTargetIntent[]; changes: readonly LandedChange[]; itemTitle?: (planId: string, itemId: string) => string }): ReconcileQuestion[] {
  const out: ReconcileQuestion[] = [];
  for (const c of input.changes) {
    const p = c.params;
    if (p.action !== "roadmap.target.complete" || p.date !== input.date) continue;
    const mine = input.intents.find((i) => i.planId === p.intent.planId && i.itemId === p.intent.itemId);
    if (!mine || mine.complete) continue;
    const t = input.itemTitle?.(p.intent.planId, p.intent.itemId) ?? "A weekly target";
    out.push({
      id: `day:${input.date}:weekly:${p.intent.itemId}`,
      section: "day",
      date: input.date,
      title: t,
      detail: "Echo marked this weekly target complete, and you had marked it not done here.",
      holding: "mine",
      options: [
        { id: "echo", label: "Keep it complete", resolution: { kind: "weekly", planId: p.intent.planId, itemId: p.intent.itemId, intent: null } },
        { id: "mine", label: "Mark it not done", resolution: { kind: "weekly", planId: p.intent.planId, itemId: p.intent.itemId, intent: { ...mine, expectedStatus: "completed" } } },
      ],
    });
  }
  return out;
}

/**
 * The goals the day's journal should be linked to, after the links changed
 * in the records (Echo linking a goal, say): the student's own additions and
 * removals stand, and every other change in the records is taken.
 */
export function mergeLinks(base: readonly string[], mine: readonly string[], theirs: readonly string[]): string[] {
  const b = new Set(base);
  const m = new Set(mine);
  const out = new Set<string>();
  for (const id of theirs) if (!(b.has(id) && !m.has(id))) out.add(id); // in the records, unless the student removed it
  for (const id of mine) if (!b.has(id)) out.add(id); // the student's additions
  return [...out];
}

/** The same question again replaces the older one: one per place. */
export function mergeQuestions(existing: readonly ReconcileQuestion[], next: readonly ReconcileQuestion[]): ReconcileQuestion[] {
  const ids = new Set(next.map((q) => q.id));
  return [...existing.filter((q) => !ids.has(q.id)), ...next];
}
