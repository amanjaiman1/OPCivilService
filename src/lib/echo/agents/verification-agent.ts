import type { Book, Goal, Habit, JournalEntry, LifeEntry, Reflection, RoadmapPlan } from "@/lib/types";
import { readingOn } from "@/lib/daily-capture";
import { toDraft } from "@/lib/journal-draft";
import { completedTopicsOf, normName } from "@/lib/topics";
import { recordFor } from "../context";
import { hashText, hashValue, stableStringify } from "../hash";
import { lifeValue, subjectMinutes } from "../actions/apply";
import type { ActionProposal, DiagnosticEvent, EchoResult, ReasonCode } from "../types";
import type { AppliedWrite, DistributionResult, Outcome, SyntheticTarget } from "./distribution-agent";
import { byChangeKey } from "./distribution-agent";

/* ════════════════════════════════════════════════════════════════
   THE VERIFICATION AGENT
   Reads every written record back and compares it, field by field,
   with what was approved: the value is the proposed one (study time to
   a hundredth of a minute), and nothing else in the record changed
   except what the app derives from it (the day's total, the night's
   hours, a book's status). Then, when the target can, it pushes to
   the cloud and reads the cloud's copy back: only a record the cloud
   holds unchanged is `content_verified`. A change that is in the
   store but not confirmed in the cloud stays `applied_locally`.
   ════════════════════════════════════════════════════════════════ */

export type LocalCheck = "verified" | "mismatch" | "superseded";
export type RemoteCheck = "verified" | "mismatch" | "not_confirmed" | "not_available";

export interface VerifiedOutcome extends Outcome {
  local?: LocalCheck;
  remote?: RemoteCheck;
}

const close = (a: number | null | undefined, b: number, tolerance = 0.01) => typeof a === "number" && Math.abs(a - b) <= tolerance;
const num = (p: ActionProposal) => (p.proposed?.kind === "number" ? p.proposed.value : NaN);

/** The value a proposal is about, so the last proposal on it is the one to check. */
function scopeOf(p: ActionProposal): string {
  const x = p.params!;
  switch (x.action) {
    case "journal.day.apply":
      if (x.studyMinutes) return `study:${x.studyMinutes.subjectId}`;
      if (x.correction) return `correct:${x.correction.fromSubjectId}`;
      if (x.topic) return `topic:${x.topic.topicId}`;
      if (x.revision) return `revision:${x.revision.revisionItemId ?? normName(x.revision.topic)}`;
      return `rating:${x.rating?.key}`;
    case "life.day.apply":
      return x.night ? "night" : x.key ? `key:${x.key}` : "exerciseType";
    case "goal.reading.log":
      return `reading:${x.date}`;
    case "goal.milestone.complete":
      return `milestone:${x.milestoneId}`;
    default:
      return p.proposalId;
  }
}

/** Whether the store holds what `p` proposed. */
function holds(p: ActionProposal, state: Parameters<typeof recordFor>[0] & { reflections?: Reflection[] }): boolean {
  const x = p.params!;
  switch (x.action) {
    case "journal.day.apply": {
      const e = recordFor(state, `journal:${x.date}`) as JournalEntry | undefined;
      if (!e) return false;
      if (x.studyMinutes) return close(subjectMinutes(e, x.studyMinutes.subjectId).minutes, num(p));
      if (x.correction) return !subjectMinutes(e, x.correction.fromSubjectId).rows && subjectMinutes(e, x.correction.toSubjectId).rows > 0;
      if (x.topic) return completedTopicsOf(e).some((c) => c.topicId === x.topic!.topicId);
      if (x.revision) {
        const r = x.revision;
        return (e.revisionSessions ?? []).some((s) => (r.revisionItemId ? s.revisionItemId === r.revisionItemId : normName(s.topic) === normName(r.topic)) && (s.recalled !== false) === r.recalled);
      }
      if (x.rating) return e[x.rating.key] === x.rating.value;
      return false;
    }
    case "life.day.apply": {
      const e = recordFor(state, `life:${x.date}`) as LifeEntry | undefined;
      if (!e) return false;
      if (x.key && x.value !== undefined && !close(lifeValue(e, x.key), x.value)) return false;
      if (x.exerciseType && e.exerciseType !== x.exerciseType) return false;
      if (x.night) {
        const n = x.night;
        if (n.bedtime && e.bedtime !== n.bedtime) return false;
        if (n.wakeTime && e.wakeTime !== n.wakeTime) return false;
        if (n.hoursMinutes !== null && !close((e.sleepHours ?? NaN) * 60, n.hoursMinutes, 0.6)) return false;
        if (n.quality !== null && e.sleepQuality !== n.quality) return false;
      }
      return true;
    }
    case "roadmap.target.complete": {
      const plan = recordFor(state, `plan:${x.intent.planId}`) as RoadmapPlan | undefined;
      const item = plan?.items?.find((i) => i.id === x.intent.itemId);
      return item?.status === "completed" && item.completedOn === x.date;
    }
    case "goal.reading.log": {
      const g = recordFor(state, `goal:${x.goalId}`) as Goal | undefined;
      if (!g) return false;
      const r = readingOn(g, x.date);
      return r.onDay && close(r.value, x.value, 0.001);
    }
    case "goal.milestone.complete": {
      const g = recordFor(state, `goal:${x.goalId}`) as Goal | undefined;
      return Boolean(g?.milestones?.find((m) => m.id === x.milestoneId)?.doneOn);
    }
    case "habit.checkin.set": {
      const h = recordFor(state, `habit:${x.habitId}`) as Habit | undefined;
      return h?.log?.[x.date] === true;
    }
    case "book.progress.set": {
      const b = recordFor(state, `book:${x.bookId}`) as Book | undefined;
      return b?.currentPage === x.page;
    }
    case "diary.entry.create": {
      const r = state.reflections?.find((e) => e.id === x.entryId);
      return Boolean(r && p.proposed?.kind === "text" && hashText(r.content) === p.proposed.digest);
    }
  }
}

/** Blank text and empty lists are "not recorded", however a save spells them. */
const blank = (v: unknown) => (v === "" || (Array.isArray(v) && v.length === 0) ? undefined : v);
const differs = (a: unknown, b: unknown) => stableStringify(blank(a)) !== stableStringify(blank(b));

function changedKeys(a: Record<string, unknown> | undefined, b: Record<string, unknown> | undefined): string[] {
  const keys = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]);
  return [...keys].filter((k) => differs(a?.[k], b?.[k]));
}

/** Whether a write changed nothing it shouldn't have. */
function untouchedElsewhere(write: AppliedWrite, state: Parameters<typeof recordFor>[0]): boolean {
  for (const [key, beforeRaw] of write.before) {
    if (beforeRaw === undefined) continue; // a record this write created
    const after = recordFor(state, key);
    if (after === undefined) return false;
    const params = write.proposals.filter((p) => p.recordKey === key).map((p) => p.params!);
    if (key.startsWith("journal:")) {
      const b = toDraft(beforeRaw as JournalEntry) as unknown as Record<string, unknown>;
      const a = toDraft(after as JournalEntry) as unknown as Record<string, unknown>;
      const allowed = new Set(["blocks", "totalHours", "completedTopics", "revisionSessions", "sleepTime", "wakeTime"]);
      for (const x of params) if (x.action === "journal.day.apply" && x.rating) allowed.add(x.rating.key);
      if (changedKeys(b, a).some((k) => !allowed.has(k))) return false;
      // Rows of subjects nobody asked about are as they were.
      const touched = new Set(params.flatMap((x) => (x.action === "journal.day.apply" ? [x.studyMinutes?.subjectId, x.correction?.fromSubjectId, x.correction?.toSubjectId] : [])).filter(Boolean));
      const rows = (e: JournalEntry) => e.blocks.filter((r) => !touched.has(r.subjectId)).map((r) => [r.subjectId, r.hours]);
      if (differs(rows(beforeRaw as JournalEntry), rows(after as JournalEntry))) return false;
      // Nothing was removed from the day's lists.
      const keep = (list: unknown[] | undefined, next: unknown[] | undefined) => (list ?? []).every((x) => (next ?? []).some((y) => !differs(x, y)));
      const bj = beforeRaw as JournalEntry;
      const aj = after as JournalEntry;
      if (!keep(bj.revisionSessions, aj.revisionSessions)) return false;
      if (!(completedTopicsOf(bj) ?? []).every((c) => completedTopicsOf(aj).some((d) => (c.topicId ? d.topicId === c.topicId : normName(d.name) === normName(c.name))))) return false;
    } else if (key.startsWith("life:")) {
      const allowed = new Set<string>();
      for (const x of params) {
        if (x.action !== "life.day.apply") continue;
        if (x.key) allowed.add(x.key);
        if (x.exerciseType) allowed.add("exerciseType");
        if (x.night) ["bedtime", "wakeTime", "sleepHours", "sleepHoursSource", "sleepTimezone", "sleepQuality"].forEach((k) => allowed.add(k));
      }
      if (changedKeys(beforeRaw as Record<string, unknown>, after as Record<string, unknown>).some((k) => !allowed.has(k))) return false;
    } else if (key.startsWith("plan:")) {
      const b = beforeRaw as RoadmapPlan;
      const a = after as RoadmapPlan;
      const ids = new Set(params.flatMap((x) => (x.action === "roadmap.target.complete" ? [x.intent.itemId] : [])));
      if (changedKeys(b as unknown as Record<string, unknown>, a as unknown as Record<string, unknown>).some((k) => k !== "items" && k !== "updatedAt")) return false;
      const others = (p: RoadmapPlan) => (p.items ?? []).filter((i) => !ids.has(i.id));
      if (differs(others(b), others(a))) return false;
    } else if (key.startsWith("goal:")) {
      const allowed = new Set(["current", "progressLog", "milestones"]);
      if (changedKeys(beforeRaw as Record<string, unknown>, after as Record<string, unknown>).some((k) => !allowed.has(k))) return false;
    } else if (key.startsWith("habit:")) {
      if (changedKeys(beforeRaw as Record<string, unknown>, after as Record<string, unknown>).some((k) => k !== "log")) return false;
    } else if (key.startsWith("book:")) {
      const allowed = new Set(["currentPage", "status", "finishedOn"]);
      if (changedKeys(beforeRaw as Record<string, unknown>, after as Record<string, unknown>).some((k) => !allowed.has(k))) return false;
    }
  }
  return true;
}

export interface VerifyInput {
  result: EchoResult;
  target: SyntheticTarget;
  distribution: DistributionResult;
}

export interface VerificationResult {
  outcomes: VerifiedOutcome[];
  diagnostics: DiagnosticEvent[];
}

export async function verify({ target, distribution }: VerifyInput): Promise<VerificationResult> {
  const diagnostics: DiagnosticEvent[] = [];
  const outcomes = distribution.outcomes.map((o) => ({ ...o }) as VerifiedOutcome);
  const byId = new Map(outcomes.map((o) => [o.proposalId, o] as const));
  const fail = (o: VerifiedOutcome, reason: ReasonCode) => {
    o.local = "mismatch";
    if (o.lifecycle.state === "applied_locally") o.lifecycle.to("verification_failed", reason);
  };

  // ── read back from the store ────────────────────────────────
  const state = target.store.getState();
  for (const write of distribution.writes) {
    const clean = untouchedElsewhere(write, state);
    // The last proposal on each value is the one the record should hold.
    const last = new Map<string, ActionProposal>();
    for (const p of [...write.proposals].sort(byChangeKey)) last.set(`${p.recordKey}|${scopeOf(p)}`, p);
    for (const p of write.proposals) {
      const o = byId.get(p.proposalId)!;
      const final = last.get(`${p.recordKey}|${scopeOf(p)}`)!;
      if (!clean) fail(o, "content_mismatch");
      else if (final.proposalId !== p.proposalId) o.local = holds(final, state) ? "superseded" : (fail(o, "content_mismatch"), "mismatch");
      else if (holds(p, state)) o.local = "verified";
      else fail(o, "content_mismatch");
    }
  }

  // ── then the cloud ──────────────────────────────────────────
  const written = outcomes.filter((o) => o.lifecycle.state === "applied_locally");
  if (written.length) {
    let confirmed = false;
    if (target.flush) {
      try {
        confirmed = await target.flush();
      } catch {
        confirmed = false;
      }
    }
    const remote = confirmed && target.readRemote ? await target.readRemote().catch(() => null) : null;
    for (const o of written) {
      const p = o.proposal!;
      if (!target.flush || !target.readRemote) {
        o.remote = "not_available";
        continue;
      }
      if (!confirmed || !remote) {
        o.remote = "not_confirmed";
        if (!o.lifecycle.reasons.includes("cloud_not_confirmed")) o.lifecycle.reasons.push("cloud_not_confirmed");
        continue;
      }
      const key = p.recordKey!;
      const cloud = remote as Parameters<typeof holds>[1];
      let same: boolean;
      if (key.startsWith("diary:")) same = holds(p, cloud);
      else {
        // The cloud holds the very record the store does, and with it the approved value.
        const recordSame = hashValue(recordFor(cloud, key) ?? null) === hashValue(recordFor(state, key) ?? null);
        same = recordSame && (o.local === "superseded" || holds(p, cloud));
      }
      if (same) {
        o.remote = "verified";
        o.lifecycle.to("content_verified");
      } else {
        o.remote = "mismatch";
        if (!o.lifecycle.reasons.includes("cloud_not_confirmed")) o.lifecycle.reasons.push("cloud_not_confirmed");
      }
    }
  }
  for (const s of ["content_verified", "applied_locally", "verification_failed"] as const) {
    const n = outcomes.filter((o) => o.lifecycle.state === s).length;
    if (n) diagnostics.push({ stage: "verification", code: s, count: n });
  }
  return { outcomes, diagnostics };
}
