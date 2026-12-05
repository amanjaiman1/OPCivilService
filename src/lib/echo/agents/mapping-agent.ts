import type { LifeNumberKey } from "@/lib/life-entry";
import { parseClock } from "@/lib/sleep";
import { isISODate, suggestsWeeklyTarget, weeklyTargets } from "@/lib/roadmap";
import { isManualGoal, takesManualCheckin, type EchoContext } from "../context";
import { addDaysIso } from "../language/dates";
import { EXERCISE_WORDS } from "../language/lexicon";
import { readPageNumber, unsupportedUnit } from "../language/quantities";
import { fieldById } from "../registry";
import type {
  ChangeTarget,
  Clarification,
  ClarificationChoice,
  Clause,
  ClauseIntent,
  DateResolution,
  EchoReference,
  EntityKind,
  EntityResolution,
  EntityRole,
  IntentKind,
  IntentMode,
  MappedChange,
  ModuleId,
  Notice,
  Quantity,
  ReasonCode,
  WarningCode,
} from "../types";
import { mapPhase03, PHASE03_INTENTS } from "../modules/map";

/* ════════════════════════════════════════════════════════════════
   THE FIELD MAPPING AGENT
   Turns a clause's intent, amounts, date and records into field-level
   changes against the Universal Field Registry: which field, which
   record, which value in the field's unit. One clause can hold several
   ("Polity and Economy for two hours each" is two). Where the app
   fills a value in by itself (a connected habit, a measured goal) it
   writes nothing and says so in a notice instead. Answers the person
   gave to an earlier clarification are applied here, to the change
   they name.
   ════════════════════════════════════════════════════════════════ */

export interface MappingInput {
  clause: Clause;
  intent: ClauseIntent;
  entities: EntityResolution[];
  ctx: EchoContext;
  timeFormat: "12h" | "24h";
  clarifications: Clarification[];
  /** Phase 03: the text the clause's offsets point into, for keeping words as said. */
  original?: string;
  /** Phase 03: the reference time, for reading deadlines and target dates. */
  reference?: EchoReference;
}

/** Builds one field-level change for the clause being mapped (see `mapClause`). */
export type MakeChange = (
  kind: IntentKind,
  fieldId: string,
  target: ChangeTarget,
  entities: EntityResolution[],
  amount: Quantity | null,
  value: number | null,
  extra?: {
    mode?: IntentMode;
    issues?: ReasonCode[];
    warnings?: WarningCode[];
    text?: string;
    night?: boolean;
    /**
     * Phase 03: the change isn't about a day (a new book, a goal's deadline,
     * a plan): it is measured against today, and a date said or carried in
     * the clause is not its date.
     */
    dateless?: boolean;
  },
) => MappedChange;

export interface MappingOutput {
  changes: MappedChange[];
  notices: Notice[];
}

const FIELD_OF: Partial<Record<IntentKind, string>> = {
  "study.log": "journal.study.minutes",
  "study.correct": "journal.study.subject",
  "topic.complete": "journal.completedTopics",
  "revision.record": "journal.revisionSessions",
  "roadmap.complete": "roadmap.item.status",
  "goal.progress": "goals.reading",
  "goal.milestone": "goals.milestone.done",
  "habit.check": "habits.checkin",
  "book.progress": "library.book.currentPage",
  "diary.write": "diary.entry.content",
};

const LIFE_QUANTITY: Record<LifeNumberKey, Quantity["kind"]> = {
  waterLiters: "volume",
  runKm: "distance",
  walkKm: "distance",
  exerciseMinutes: "duration",
  meditationMin: "duration",
  screenTimeMin: "duration",
  deepWorkHours: "duration",
  weightKg: "weight",
  sleepHours: "duration",
};

const HOUR_UNITS = new Set(["hour", "hours", "hr", "hrs", "h"]);
const PAGE_UNITS = new Set(["page", "pages", "pg", "pgs"]);

function clarificationsFor(key: string, all: Clarification[]): ClarificationChoice[] {
  return all.filter((c) => c.changeKey === key).map((c) => c.choice);
}

/** The date a change is for, with "today" when nothing was said. */
function dateOf(clause: Clause, ctx: EchoContext, choices: ClarificationChoice[]): DateResolution | null {
  const chosen = choices.find((c): c is Extract<ClarificationChoice, { kind: "date" }> => c.kind === "date");
  const d = clause.effectiveDate;
  if (chosen && isISODate(chosen.date)) {
    if (!d || d.kind !== "date" || d.date !== chosen.date) {
      const allowed = !d || d.kind === "unresolved" || (d.kind === "ambiguous" && d.candidates.includes(chosen.date)) || clause.markers.includes("multiple_dates");
      if (allowed) return { kind: "date", date: chosen.date, evidence: "clarified", span: d?.span ?? [clause.span[0], clause.span[0]], text: d?.text ?? "" };
    }
  }
  if (d) return d;
  if (clause.markers.includes("multiple_dates")) return null;
  return { kind: "date", date: ctx.today, evidence: "default_today", span: [clause.span[0], clause.span[0]], text: "" };
}

/** Sleep is kept on the day you woke: "last night" is the night that ended today. */
function nightDate(clause: Clause, base: DateResolution | null, ctx: EchoContext, bedtime: string | null): DateResolution | null {
  if (!base || base.kind !== "date") return base;
  if (clause.markers.includes("last_night") || base.evidence === "last_night") return { ...base, date: ctx.today, evidence: "last_night_ends_today" };
  if (base.evidence === "default_today" || base.evidence === "clarified") return base;
  // "Yesterday I slept at 11 pm": the night that started yesterday ended today.
  if (bedtime && !clause.anchors.some((a) => a.kind === "wake") && Number(bedtime.slice(0, 2)) >= 12) {
    return { ...base, date: addDaysIso(base.date, 1), evidence: `${base.evidence}:night_starting` };
  }
  return base;
}

function selectEntity(r: EntityResolution, choices: ClarificationChoice[], ctx: EchoContext): EntityResolution {
  const chosen = choices.find((c): c is Extract<ClarificationChoice, { kind: "entity" }> => c.kind === "entity" && c.role === r.role);
  if (!chosen) return r;
  const candidate = r.candidates.find((c) => c.id === chosen.id);
  if (candidate) return { ...r, status: "resolved", selected: { ...candidate, evidence: [...candidate.evidence, "clarified"] }, candidates: r.candidates };
  const kind = roleKind(r.role);
  const indexed = ctx.entities(kind).find((e) => e.id === chosen.id);
  if (!indexed) return r;
  const c = { kind: indexed.kind, id: indexed.id, label: indexed.label, ...(indexed.parentId ? { parentId: indexed.parentId } : {}), tier: "exact" as const, score: 1, evidence: ["clarified"] };
  return { ...r, status: "resolved", selected: c, candidates: [c, ...r.candidates] };
}

/** The kind of record a role names. */
export function roleKind(role: EntityRole): EntityKind {
  if (role === "from_subject" || role === "to_subject") return "subject";
  if (role === "source_topic" || role === "target_topic") return "topic";
  return role;
}

function entityIssues(rs: EntityResolution[]): { issues: ReasonCode[]; warnings: WarningCode[] } {
  const issues: ReasonCode[] = [];
  const warnings: WarningCode[] = [];
  for (const r of rs) {
    if (r.status === "ambiguous") issues.push("ambiguous_entity");
    else if (r.status === "needs_confirmation") issues.push("fuzzy_match_needs_confirmation");
    else if (r.status === "unknown") {
      if (r.mention) issues.push("unknown_entity");
      else if (r.role === "subject") issues.push("missing_subject");
      else if (r.role === "from_subject") issues.push("correction_target_missing");
      else issues.push("missing_target");
    }
    if (r.selected?.tier === "fuzzy") warnings.push("fuzzy_entity");
    if (r.selected?.evidence.some((e) => e.startsWith("subject_of_topic"))) warnings.push("subject_from_topic");
  }
  return { issues, warnings };
}

const idOf = (rs: EntityResolution[], role: EntityRole) => rs.find((r) => r.role === role)?.selected?.id ?? null;

/** Words that edge a topic's name in a sentence without being part of it. */
const NAME_EDGE = new Set([
  "i", "ive", "maine", "main", "mai", "have", "has", "had", "just", "finally", "also", "and", "then", "so", "now", "it", "that", "this",
  "the", "a", "an", "my", "our", "topic", "topics", "chapter", "chapters", "lesson", "unit",
  "under", "in", "of", "for", "from", "on", "within", "with", "about", "to",
  "ke", "ka", "ki", "mein", "me", "ko", "kiya", "kar", "liya", "lia", "li", "diya", "hai", "hain", "tha", "thi", "ho", "gaya", "gayi", "poora", "pura",
]);
const NAME_BREAK = new Set([",", ";", "!", "?", "।", ":"]);
const GENERIC_WORDS = new Set(["weekly", "daily", "monthly", "yearly", "objective", "objectives", "target", "targets", "task", "tasks", "work", "everything", "all", "stuff", "things", "thing", "it", "one", "part", "portion", "syllabus", "goal", "goals", "habit", "habits", "plan", "studies", "study", "revision"]);

/**
 * PROJECT NEXUS: the words that name a topic in "I completed the Montagu-Chelmsford Reforms under
 * Modern History": what is left once the verb, the subject, the day and the words around a name are
 * taken out, as said (its own capitals and hyphens). Null when nothing like a name is left.
 */
export function newTopicName(clause: Clause, subject: EntityResolution, original: string): string | null {
  const anchors = new Set<number>();
  for (const a of clause.anchors) if (a.kind === "complete" || a.kind === "revision") for (let k = a.token; k < a.token + a.length; k++) anchors.add(k);
  const inside = (t: { start: number; end: number }, span: readonly [number, number] | undefined) => Boolean(span) && t.start >= span![0] && t.end <= span![1];
  const dates = clause.dates.map((d) => d.span).filter((s): s is [number, number] => Array.isArray(s));
  const runs: Clause["tokens"][] = [];
  let run: Clause["tokens"] = [];
  for (const t of clause.tokens) {
    const out = NAME_BREAK.has(t.norm) || anchors.has(t.i) || inside(t, subject.span) || dates.some((s) => inside(t, s));
    if (out) {
      if (run.length) runs.push(run);
      run = [];
    } else run.push(t);
  }
  if (run.length) runs.push(run);
  const named = runs
    .map((r) => {
      let a = 0;
      let b = r.length;
      while (a < b && (NAME_EDGE.has(r[a].norm) || r[a].kind === "punct")) a++;
      while (b > a && (NAME_EDGE.has(r[b - 1].norm) || r[b - 1].kind === "punct")) b--;
      return r.slice(a, b);
    })
    .filter((r) => r.some((t) => t.kind === "word"))
    .sort((x, y) => y.length - x.length)[0];
  if (!named) return null;
  // Words that never name a topic by themselves ("my weekly …", "everything").
  if (named.every((t) => GENERIC_WORDS.has(t.norm) || t.kind !== "word")) return null;
  const text = original.slice(named[0].start, named[named.length - 1].end).replace(/\s+/g, " ").trim();
  if (text.length < 2 || text.length > 120) return null;
  return text[0].toUpperCase() + text.slice(1);
}

export function mapClause(input: MappingInput): MappingOutput {
  const { clause, intent, ctx } = input;
  const changes: MappedChange[] = [];
  const notices: Notice[] = [];
  if (intent.kind === "none" || intent.kind === "unsupported") return { changes, notices };

  const make: MakeChange = (kind, fieldId, target, entities, amount, value, extra = {}) => {
    const key = `c${clause.index}.${changes.length}`;
    const choices = clarificationsFor(key, input.clarifications);
    const chosenMode = choices.find((c): c is Extract<ClarificationChoice, { kind: "mode" }> => c.kind === "mode")?.mode;
    const resolved = entities.map((r) => selectEntity(r, choices, ctx));
    const { issues, warnings } = entityIssues(resolved);
    const field = fieldById(fieldId);
    let date: DateResolution | null = extra.dateless ? { kind: "date", date: ctx.today, evidence: "default_today", span: [clause.span[0], clause.span[0]], text: "" } : dateOf(clause, ctx, choices);
    if (extra.night && target.kind === "life.sleep") date = nightDate(clause, date, ctx, target.bedtime);
    const dateIssues: ReasonCode[] = [];
    if (!date) dateIssues.push("multiple_dates_in_clause");
    else if (date.kind === "ambiguous") dateIssues.push("ambiguous_date");
    else if (date.kind === "unresolved") dateIssues.push("unresolved_date");
    const mode = chosenMode && ["study.log", "life.measure", "goal.progress", "book.progress"].includes(kind) ? chosenMode : (extra.mode ?? intent.mode);
    // "Two hours, or maybe three": the amount isn't settled.
    const hedged = clause.markers.includes("hedge") && amount ? (["multiple_values_in_clause"] as ReasonCode[]) : [];
    return {
      key,
      clauseIndex: clause.index,
      source: { text: clause.text, span: clause.span },
      intent: kind,
      mode,
      category: intent.category,
      fieldId,
      module: (field?.module ?? "journal") as ModuleId,
      date,
      target: retarget(target, resolved, ctx),
      amount,
      value,
      entities: resolved,
      issues: [...new Set([...dateIssues, ...issues, ...hedged, ...(extra.issues ?? [])])],
      warnings: [...new Set([...warnings, ...(extra.warnings ?? []), ...(clause.dateInherited && !extra.dateless ? (["date_carried_from_earlier_clause"] as WarningCode[]) : [])])],
      sensitive: field ? field.privacy !== "standard" : false,
      clarified: choices,
      ...(extra.text !== undefined ? { text: extra.text } : {}),
    };
  };
  const push = (c: MappedChange) => changes.push(c);
  const q = clause.quantities;
  const of = (kind: Quantity["kind"]) => q.filter((x) => x.kind === kind);

  // Phase 03 commands and dictated words have their own mapping (modules/map.ts).
  if (PHASE03_INTENTS.has(intent.kind) || (intent.kind === "diary.write" && clause.capture?.kind === "create.diary")) {
    mapPhase03(input, make, push, (n) => notices.push(n));
    return { changes, notices };
  }

  switch (intent.kind) {
    case "study.log": {
      const subjects = input.entities.filter((r) => r.role === "subject");
      const durations = of("duration");
      const each = clause.markers.includes("each");
      if (!durations.length) {
        for (const s of subjects) push(make("study.log", FIELD_OF["study.log"]!, { kind: "journal.study", subjectId: s.selected?.id ?? null }, [s], null, null, { issues: ["missing_duration"] }));
        break;
      }
      if (subjects.length <= 1) {
        const s = subjects[0] ?? null;
        durations.forEach((d, i) => {
          const later = i > 0;
          const issues: ReasonCode[] = later && !d.incremental ? ["multiple_values_in_clause"] : [];
          push(make("study.log", FIELD_OF["study.log"]!, { kind: "journal.study", subjectId: s?.selected?.id ?? null }, s ? [s] : [], d, d.value, { mode: later ? "add" : undefined, issues }));
        });
        break;
      }
      if (durations.length === subjects.length) {
        // "Polity for two hours and History for another hour": "another" is History's alone. When an
        // amount says itself that it's more, the others are as said, neither added nor a total.
        const own = durations.some((d) => d.incremental);
        subjects.forEach((s, i) => push(make("study.log", FIELD_OF["study.log"]!, { kind: "journal.study", subjectId: s.selected?.id ?? null }, [s], durations[i], durations[i].value, own ? { mode: durations[i].incremental ? "add" : "unspecified" } : {})));
        break;
      }
      for (const s of subjects) {
        push(make("study.log", FIELD_OF["study.log"]!, { kind: "journal.study", subjectId: s.selected?.id ?? null }, [s], durations[0], each && durations.length === 1 ? durations[0].value : null, each && durations.length === 1 ? {} : { issues: ["duration_split_unknown"] }));
      }
      break;
    }

    case "study.correct": {
      push(make("study.correct", FIELD_OF["study.correct"]!, { kind: "journal.correct", fromSubjectId: idOf(input.entities, "from_subject"), toSubjectId: idOf(input.entities, "to_subject") }, input.entities, null, null));
      break;
    }

    case "topic.complete":
    case "revision.record": {
      const forgot = clause.markers.includes("forgot");
      // "Revised Economy for an hour and a half": no topic, but a subject and a time. The time is study time.
      const subjectOnly = input.entities.find((r) => r.role === "subject" && r.status === "resolved");
      const topicKnown = input.entities.some((r) => r.role === "topic" && r.status !== "unknown");
      if (intent.kind === "revision.record" && subjectOnly && !topicKnown && of("duration").length === 1) {
        const d = of("duration")[0];
        push(make("study.log", FIELD_OF["study.log"]!, { kind: "journal.study", subjectId: subjectOnly.selected!.id }, [subjectOnly], d, d.value, { mode: modeFrom(clause, d), warnings: ["revision_recorded_as_study_time"] }));
        break;
      }
      for (const t of input.entities.filter((r) => r.role === "topic")) {
        const sel = t.selected;
        const topic = sel?.kind === "topic" ? ctx.records.subjects.find((s) => s.id === sel.parentId)?.topics.find((x) => x.id === sel.id) : undefined;
        const queued = sel?.kind === "revision_item" ? ctx.records.revisions.find((r) => r.id === sel.id) : undefined;
        const subjectId = topic ? (sel?.parentId ?? null) : (queued?.subjectId ?? null);
        const name = topic?.name ?? queued?.topic ?? null;
        if (intent.kind === "topic.complete") {
          // PROJECT NEXUS: a topic the subject said beside it doesn't have yet. Its words are kept, so the
          // review can offer to add it and complete it in one save; chosen, the guess at a close match goes.
          const beside = t.status !== "resolved" ? input.entities.find((r) => r.role === "subject" && r.status === "resolved" && r.selected) : undefined;
          const newName = beside && input.original ? newTopicName(clause, beside, input.original) : null;
          const create = Boolean(newName) && clarificationsFor(`c${clause.index}.${changes.length}`, input.clarifications).some((c) => c.kind === "value" && c.name === "create" && c.value === "topic");
          if (create && beside && newName) {
            push(make("topic.complete", FIELD_OF["topic.complete"]!, { kind: "journal.topic", subjectId: beside.selected!.id, topicId: null, name: null, newName }, [beside], null, null));
            continue;
          }
          push(make("topic.complete", FIELD_OF["topic.complete"]!, { kind: "journal.topic", subjectId: subjectId ?? beside?.selected?.id ?? null, topicId: topic?.id ?? null, name, ...(newName ? { newName } : {}) }, [t], null, null));
          // A weekly objective with the same name is offered, never ticked by itself.
          const date = changes[changes.length - 1].date;
          if (topic && date?.kind === "date") {
            for (const group of weeklyTargets(ctx.records.plans, date.date)) {
              for (const item of group.items) {
                if (item.status !== "completed" && suggestsWeeklyTarget(item, [{ id: "x", name: topic.name, subjectId: subjectId ?? undefined, topicId: topic.id }])) {
                  notices.push({ code: "weekly_target_matches_topic", module: "roadmap", clauseIndex: clause.index, ref: { kind: "plan_item", id: item.id, label: item.title } });
                }
              }
            }
          }
        } else {
          push(make("revision.record", FIELD_OF["revision.record"]!, { kind: "journal.revision", subjectId, topicId: topic?.id ?? queued?.topicId ?? null, name, recalled: !forgot }, [t], null, null, { warnings: forgot ? ["revision_recall_failed"] : [] }));
        }
        // "Revised Fundamental Rights for two hours": the time is study time for its subject.
        const durations = of("duration");
        if (durations.length === 1 && t.status === "resolved") {
          const subjectRes: EntityResolution = {
            role: "subject",
            mention: t.mention,
            span: t.span,
            status: subjectId ? "resolved" : "unknown",
            selected: subjectId ? { kind: "subject", id: subjectId, label: ctx.entities("subject").find((s) => s.id === subjectId)?.label ?? subjectId, tier: "exact", score: 1, evidence: [`subject_of_topic:${sel?.id}`] } : null,
            candidates: [],
          };
          push(make("study.log", FIELD_OF["study.log"]!, { kind: "journal.study", subjectId }, [subjectRes], durations[0], durations[0].value, { mode: modeFrom(clause, durations[0]) }));
        }
      }
      break;
    }

    case "life.measure": {
      const key = intent.lifeKey!;
      const wanted = LIFE_QUANTITY[key];
      const matching = q.filter((x) => x.kind === wanted);
      const unsupported = q.find((x) => unsupportedUnit(x));
      const bare = q.filter((x) => x.kind === "count" && !x.sourceUnit);
      const exerciseWord = clause.tokens.map((t) => EXERCISE_WORDS[t.norm]).find(Boolean);
      const runOrWalk = clause.anchors.find((a) => a.kind === "run" || a.kind === "walk")?.kind;
      const exerciseType = exerciseWord ?? (key === "exerciseMinutes" && runOrWalk ? (runOrWalk === "run" ? "Run" : "Walk") : undefined);
      if (!matching.length) {
        if (key === "exerciseMinutes" && exerciseType && !q.length) {
          push(make("life.measure", "life.exerciseType", { kind: "life.exerciseType", exerciseType }, [], null, null, { mode: "set" }));
          break;
        }
        const issue: ReasonCode = unsupported ? "unsupported_unit" : bare.length ? "ambiguous_unit" : "missing_value";
        push(make("life.measure", `life.${key}`, { kind: "life.metric", key }, [], unsupported ?? bare[0] ?? null, null, { issues: [issue] }));
        break;
      }
      matching.forEach((m, i) => {
        const later = i > 0;
        push(
          make("life.measure", `life.${key}`, { kind: "life.metric", key, ...(exerciseType && key === "exerciseMinutes" ? { exerciseType } : {}) }, [], m, m.value, {
            mode: later ? "add" : undefined,
            issues: later && !m.incremental ? ["multiple_values_in_clause"] : [],
            warnings: m.sourceUnit && ["ml", "metre", "metres", "meter", "meters", "millilitre", "milliliter"].some((u) => m.sourceUnit?.startsWith(u)) ? ["unit_converted"] : [],
          }),
        );
      });
      // "Ran 5 km in 30 minutes": the time is exercise.
      if ((key === "runKm" || key === "walkKm") && of("duration").length === 1) {
        const d = of("duration")[0];
        push(make("life.measure", "life.exerciseMinutes", { kind: "life.metric", key: "exerciseMinutes", exerciseType: key === "runKm" ? "Run" : "Walk" }, [], d, d.value, { mode: modeFrom(clause, d) }));
      }
      break;
    }

    case "sleep.record": {
      const clocks = of("clock");
      const isWake = clause.anchor?.kind === "wake";
      const toClock = (c: Quantity, context: "bed" | "wake") => {
        if (!c.clock) return null;
        if (c.clock.meridiem || input.timeFormat === "24h" || c.clock.hours === 0 || c.clock.hours > 12) {
          return `${String(Math.floor(c.value / 60) % 24).padStart(2, "0")}:${String(c.value % 60).padStart(2, "0")}`;
        }
        return parseClock(`${c.clock.hours}:${String(c.clock.minutes).padStart(2, "0")}`, { format: "12h", context });
      };
      let bedtime: string | null = null;
      let wakeTime: string | null = null;
      if (isWake) wakeTime = clocks[0] ? toClock(clocks[0], "wake") : null;
      else {
        bedtime = clocks[0] ? toClock(clocks[0], "bed") : null;
        // "slept from 11 pm to 6 am"
        if (clocks[1]) wakeTime = toClock(clocks[1], "wake");
      }
      const durations = of("duration");
      const hoursMinutes = !isWake && durations.length === 1 ? durations[0].value : null;
      const quality = clause.tokens.some((t) => t.norm === "quality") ? (of("count")[0]?.value ?? null) : null;
      const issues: ReasonCode[] = [];
      if (!bedtime && !wakeTime && hoursMinutes === null && quality === null) issues.push("missing_value");
      if (clocks.length > (isWake ? 1 : 2) || durations.length > 1) issues.push("multiple_values_in_clause");
      const fieldId = bedtime ? "life.bedtime" : wakeTime ? "life.wakeTime" : hoursMinutes !== null ? "life.sleepHours" : "life.sleepQuality";
      push(make("sleep.record", fieldId, { kind: "life.sleep", bedtime, wakeTime, hoursMinutes, quality }, [], clocks[0] ?? durations[0] ?? null, null, { issues, night: true }));
      break;
    }

    case "journal.rating": {
      const key = intent.ratingKey;
      const counts = of("count");
      let value: number | null = null;
      const issues: ReasonCode[] = [];
      const frac = counts.length === 1 ? /^(\d+)\/(\d+)$/.exec(counts[0].text.replace(/\s/g, "")) : null;
      if (frac) value = Number(frac[2]) === 5 ? Number(frac[1]) : NaN;
      else if (counts.length >= 1) {
        value = counts[0].value;
        // "4 out of 5"
        if (counts.length === 2 && counts[1].value !== 5) value = NaN;
        else if (counts.length > 2) issues.push("multiple_values_in_clause");
      } else issues.push("missing_value");
      if (value !== null && Number.isNaN(value)) {
        issues.push("value_out_of_range");
        value = null;
      }
      if (!key) issues.push("missing_target");
      push(make("journal.rating", key ? `journal.${key}` : "journal.mood", { kind: "journal.rating", key: key ?? "mood" }, [], counts[0] ?? null, value, { issues }));
      break;
    }

    case "roadmap.complete": {
      for (const r of input.entities.filter((e) => e.role === "plan_item")) {
        push(make("roadmap.complete", FIELD_OF["roadmap.complete"]!, { kind: "roadmap.item", planId: r.selected?.parentId ?? null, itemId: r.selected?.id ?? null }, [r], null, null));
      }
      break;
    }

    case "goal.progress": {
      for (const r of input.entities.filter((e) => e.role === "goal")) {
        const goal = r.selected ? ctx.records.goals.find((g) => g.id === r.selected?.id) : undefined;
        if (goal && !isManualGoal(goal)) {
          notices.push({ code: "goal_measures_automatically", module: "goals", clauseIndex: clause.index, ref: { kind: "goal", id: goal.id, label: goal.title } });
          continue;
        }
        const { amount, value, issue } = goalAmount(clause, goal?.unit);
        push(make("goal.progress", FIELD_OF["goal.progress"]!, { kind: "goal.reading", goalId: r.selected?.id ?? null }, [r], amount, value, { issues: issue ? [issue] : [] }));
      }
      break;
    }

    case "goal.milestone": {
      for (const r of input.entities.filter((e) => e.role === "milestone")) {
        push(make("goal.milestone", FIELD_OF["goal.milestone"]!, { kind: "goal.milestone", goalId: r.selected?.parentId ?? null, milestoneId: r.selected?.id ?? null }, [r], null, null));
      }
      break;
    }

    case "habit.check": {
      for (const r of input.entities.filter((e) => e.role === "habit")) {
        const habit = r.selected ? ctx.records.habits.find((h) => h.id === r.selected?.id) : undefined;
        if (habit && !takesManualCheckin(habit)) {
          notices.push({ code: "habit_updates_automatically", module: "habits", clauseIndex: clause.index, ref: { kind: "habit", id: habit.id, label: habit.name } });
          continue;
        }
        push(make("habit.check", FIELD_OF["habit.check"]!, { kind: "habit.checkin", habitId: r.selected?.id ?? null }, [r], null, null));
      }
      break;
    }

    case "book.progress": {
      const page = readPageNumber(clause.tokens, 0, clause.tokens.length);
      const pages = of("pages");
      for (const r of input.entities.filter((e) => e.role === "book")) {
        const book = r.selected ? ctx.records.books.find((b) => b.id === r.selected?.id) : undefined;
        const completing = clause.anchors.some((a) => a.kind === "complete") && !page && !pages.length;
        if (page) push(make("book.progress", FIELD_OF["book.progress"]!, { kind: "book.page", bookId: r.selected?.id ?? null }, [r], null, page.page, { mode: "set" }));
        else if (pages.length === 1) push(make("book.progress", FIELD_OF["book.progress"]!, { kind: "book.page", bookId: r.selected?.id ?? null }, [r], pages[0], pages[0].value, { mode: clause.markers.includes("total") ? "set" : "add" }));
        else if (completing) push(make("book.progress", FIELD_OF["book.progress"]!, { kind: "book.page", bookId: r.selected?.id ?? null }, [r], null, book?.totalPages ?? null, { mode: "set", warnings: ["book_will_complete"] }));
        else push(make("book.progress", FIELD_OF["book.progress"]!, { kind: "book.page", bookId: r.selected?.id ?? null }, [r], null, null, { issues: [pages.length > 1 ? "multiple_values_in_clause" : "missing_value"] }));
      }
      break;
    }

    case "diary.write": {
      const anchor = clause.anchors.find((a) => a.kind === "diary");
      const after = anchor ? clause.tokens.find((t) => t.i === anchor.token + anchor.length - 1) : undefined;
      const start = after ? after.end : clause.span[0];
      const text = clause.text.slice(start - clause.span[0]).replace(/^[\s,:;.\-–—]+/, "").trim();
      push(make("diary.write", FIELD_OF["diary.write"]!, { kind: "diary.entry" }, [], null, null, { text, issues: text ? [] : ["missing_value"] }));
      break;
    }
  }
  return { changes, notices };
}

/** Puts the selected records' ids into the target after a clarification. */
/**
 * The target as the entities stand after the person's answers: a record they picked
 * ("which one?", "is it this one?") fills in what the first reading couldn't.
 */
function retarget(t: ChangeTarget, rs: EntityResolution[], ctx: EchoContext): ChangeTarget {
  const id = (role: EntityRole) => rs.find((r) => r.role === role)?.selected;
  switch (t.kind) {
    case "journal.study":
      return { ...t, subjectId: id("subject")?.id ?? t.subjectId };
    case "journal.topic":
    case "journal.revision": {
      // As the first reading does for a match: a syllabus topic, or an item on the revision queue.
      const sel = id("topic");
      if (!sel || t.name) return t;
      const topic = sel.kind === "topic" ? ctx.records.subjects.find((s) => s.id === sel.parentId)?.topics.find((x) => x.id === sel.id) : undefined;
      const queued = sel.kind === "revision_item" ? ctx.records.revisions.find((r) => r.id === sel.id) : undefined;
      const name = topic?.name ?? queued?.topic ?? null;
      if (!name) return t;
      const subjectId = topic ? (sel.parentId ?? null) : (queued?.subjectId ?? null);
      const topicId = topic?.id ?? (t.kind === "journal.revision" ? (queued?.topicId ?? null) : null);
      return { ...t, subjectId, topicId, name };
    }
    case "journal.correct":
      return { ...t, fromSubjectId: id("from_subject")?.id ?? t.fromSubjectId, toSubjectId: id("to_subject")?.id ?? t.toSubjectId };
    case "roadmap.item": {
      const s = id("plan_item");
      return s ? { ...t, planId: s.parentId ?? t.planId, itemId: s.id } : t;
    }
    case "goal.reading":
      return { ...t, goalId: id("goal")?.id ?? t.goalId };
    case "goal.milestone": {
      const s = id("milestone");
      return s ? { ...t, goalId: s.parentId ?? t.goalId, milestoneId: s.id } : t;
    }
    case "habit.checkin":
      return { ...t, habitId: id("habit")?.id ?? t.habitId };
    case "book.page":
      return { ...t, bookId: id("book")?.id ?? t.bookId };
    default:
      return t;
  }
}

function modeFrom(clause: Clause, q: Quantity): IntentMode {
  if (clause.markers.includes("total")) return "set";
  return q.incremental || clause.markers.includes("incremental") ? "add" : "unspecified";
}

/** A goal's amount in the goal's own unit. */
function goalAmount(clause: Clause, unit: string | undefined): { amount: Quantity | null; value: number | null; issue: ReasonCode | null } {
  const u = (unit ?? "").trim().toLowerCase();
  const counts = clause.quantities.filter((q) => q.kind === "count" && !unsupportedUnit(q));
  const durations = clause.quantities.filter((q) => q.kind === "duration");
  const pages = clause.quantities.filter((q) => q.kind === "pages");
  if (durations.length === 1 && HOUR_UNITS.has(u)) return { amount: durations[0], value: durations[0].value / 60, issue: null };
  if (durations.length === 1 && (u === "min" || u === "mins" || u === "minutes")) return { amount: durations[0], value: durations[0].value, issue: null };
  if (pages.length === 1 && PAGE_UNITS.has(u)) return { amount: pages[0], value: pages[0].value, issue: null };
  if (counts.length === 1) return { amount: counts[0], value: counts[0].value, issue: null };
  if (counts.length > 1) return { amount: counts[0], value: null, issue: "multiple_values_in_clause" };
  if (durations.length || pages.length) return { amount: durations[0] ?? pages[0], value: null, issue: "ambiguous_unit" };
  return { amount: null, value: null, issue: "missing_value" };
}

/** "Slept at 11 pm" then "woke up at 6": one night, one change. */
export function mergeNights(changes: MappedChange[]): MappedChange[] {
  const out: MappedChange[] = [];
  for (const c of changes) {
    const prev = out[out.length - 1];
    if (
      prev && prev.intent === "sleep.record" && c.intent === "sleep.record" && prev.target.kind === "life.sleep" && c.target.kind === "life.sleep" &&
      prev.date?.kind === "date" && c.date?.kind === "date" && sameNight(prev, c) && !prev.issues.length && !c.issues.length
    ) {
      const a = prev.target;
      const b = c.target;
      const wakeDate = prev.date.date;
      const merged: ChangeTarget = { kind: "life.sleep", bedtime: a.bedtime ?? b.bedtime, wakeTime: b.wakeTime ?? a.wakeTime, hoursMinutes: a.hoursMinutes ?? b.hoursMinutes, quality: a.quality ?? b.quality };
      out[out.length - 1] = {
        ...prev,
        source: { text: `${prev.source.text} … ${c.source.text}`, span: [prev.source.span[0], c.source.span[1]] },
        target: merged,
        date: { ...prev.date, date: wakeDate },
        // The wake-up's date is the night's own, not one carried from elsewhere.
        warnings: [...new Set([...prev.warnings, ...c.warnings.filter((w) => w !== "date_carried_from_earlier_clause")])],
      };
      continue;
    }
    out.push(c);
  }
  return out;
}

function sameNight(a: MappedChange, b: MappedChange): boolean {
  if (a.date?.kind !== "date" || b.date?.kind !== "date") return false;
  // The bedtime clause may have moved its date to the wake day; the wake clause inherited the said one.
  const inherited = b.warnings.includes("date_carried_from_earlier_clause") || b.date.evidence === "last_night_ends_today";
  return a.date.date === b.date.date || (inherited && addDaysIso(b.date.date, 1) === a.date.date);
}
