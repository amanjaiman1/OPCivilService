import type { CACategory, GoalCategory, GoalHorizon, HabitCategory, HabitSchedule, MockType, PaperCode } from "@/lib/types";
import { CA_CATEGORIES } from "@/lib/current-affairs";
import { daysBetween } from "@/lib/utils";
import { isAutomatic } from "@/lib/habit-engine";
import type { EchoContext } from "../context";
import { ComparisonBudget } from "../entities/match";
import type { MakeChange, MappingInput } from "../agents/mapping-agent";
import { EN_NUMBERS, HI_NUMBERS, WEEKDAYS } from "../language/lexicon";
import type { Clause, ClarifiedValue, EntityResolution, IntentKind, MappedChange, MockSectionDraft, ModuleAction, ModuleData, Notice, Quantity, ReasonCode, WarningCode } from "../types";
import { inSlot } from "./entities";
import { asSaid, datesIn, listOf, oneDate, quantitiesIn, textIn, tokensIn } from "./kit";

/* ════════════════════════════════════════════════════════════════
   THE FIELD MAPPING AGENT, PHASE 03
   Reads what a command or a dictation says into the fields of the
   record it is about. Words are kept as said; a part that wasn't said
   is left empty and asked for, never filled with a guess; a form's own
   default is offered as a choice the person makes, never applied by
   itself; a date said for planning ("by Sunday", "for Friday") is the
   next one, a date said about what happened the last one.
   ════════════════════════════════════════════════════════════════ */

export const PHASE03_INTENTS: ReadonlySet<IntentKind> = new Set<IntentKind>([
  "journal.text",
  "journal.link",
  "life.note",
  "topic.progress",
  "topic.create",
  "subject.create",
  "revision.add",
  "revision.schedule",
  "plan.create",
  "plan.update",
  "planItem.create",
  "planItem.update",
  "goal.create",
  "goal.update",
  "goal.link",
  "habit.create",
  "habit.update",
  "habit.correct",
  "mock.record",
  "mistake.create",
  "mistake.update",
  "ca.create",
  "ca.update",
  "book.create",
  "book.update",
  "review.answer",
  "graph.link",
  "alias.set",
  "record.attribute",
]);

type Push = (c: MappedChange) => void;

const target = <A extends ModuleAction>(action: A, data: ModuleData[A]) => ({ kind: "module" as const, action, data }) as MappedChange["target"];

/** The value the person picked for `name` in a clarification of this change, if any. */
export function picked(change: Pick<MappedChange, "clarified">, name: ClarifiedValue): string | null {
  const c = change.clarified.find((x) => x.kind === "value" && x.name === name);
  return c && c.kind === "value" ? c.value : null;
}

const capitalise = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/* ── small readers ─────────────────────────────────────────── */

const PAPERS: [RegExp, PaperCode][] = [
  [/\bgs ?(?:paper )?(?:1|one|i)\b|\bgeneral studies (?:1|one|i)\b/, "GS1"],
  [/\bgs ?(?:paper )?(?:2|two|ii)\b|\bgeneral studies (?:2|two|ii)\b/, "GS2"],
  [/\bgs ?(?:paper )?(?:3|three|iii)\b|\bgeneral studies (?:3|three|iii)\b/, "GS3"],
  [/\bgs ?(?:paper )?(?:4|four|iv)\b|\bgeneral studies (?:4|four|iv)\b/, "GS4"],
  [/\bessay\b/, "Essay"],
  [/\bcsat\b/, "CSAT"],
  [/\boptional\b/, "Optional"],
  [/\bcurrent affairs\b/, "CurrentAffairs"],
];

/** A CACategory from the words said: "international relations", "sci tech", "schemes"… */
export function caCategoryOf(words: string): CACategory | null {
  const w = ` ${words.toLowerCase().replace(/[^a-z& ]+/g, " ").replace(/\s+/g, " ").trim()} `;
  const table: [RegExp, CACategory][] = [
    [/ (international relations|international|ir|foreign policy|bilateral relations|world affairs) /, "International"],
    [/ (science and technology|science & technology|science and tech|science & tech|sci tech|s&t|science|technology) /, "Science & Tech"],
    [/ (reports and indices|reports & indices|reports|indices|index) /, "Reports & Indices"],
    [/ (government schemes|schemes|scheme) /, "Schemes"],
    [/ (polity|governance|constitution) /, "Polity"],
    [/ (economy|economics|economic) /, "Economy"],
    [/ (environment|ecology|climate) /, "Environment"],
    [/ (society|social issues|social) /, "Society"],
    [/ (geography) /, "Geography"],
    [/ (miscellaneous|misc|other) /, "Misc"],
  ];
  for (const [re, c] of table) if (re.test(w)) return c;
  return null;
}

const MISTAKE_CATEGORY: [RegExp, string][] = [
  [/\bconceptual\b/, "Conceptual"],
  [/\bfactual\b/, "Factual"],
  [/\bguess(?:ing|ed)?\b/, "Guessing"],
  [/\brevision failure\b/, "Revision Failure"],
  [/\btime pressure\b/, "Time Pressure"],
  [/\b(?:careless|silly)\b/, "Careless"],
];

const GOAL_CATEGORY: [RegExp, GoalCategory][] = [
  [/\bstudy\b/, "Study"],
  [/\bsyllabus\b/, "Syllabus"],
  [/\brevision\b/, "Revision"],
  [/\bmock(?: test)?s?\b/, "Mock tests"],
  [/\bcurrent affairs\b/, "Current affairs"],
  [/\bhealth|fitness\b/, "Health"],
  [/\bpersonal\b/, "Personal"],
];

const GOAL_HORIZON: [RegExp, GoalHorizon][] = [
  [/\bdaily\b/, "Daily"],
  [/\bweekly\b/, "Weekly"],
  [/\bmonthly\b/, "Monthly"],
  [/\bquarterly\b/, "Quarterly"],
  [/\blong[ -]?term\b/, "Long-term"],
];

const HABIT_CATEGORY: [RegExp, HabitCategory][] = [
  [/\bstudy\b/, "Study"],
  [/\brevision\b/, "Revision"],
  [/\bsleep\b/, "Sleep"],
  [/\bhealth|fitness|exercise\b/, "Health"],
  [/\bmind|meditation|mindfulness\b/, "Mind"],
  [/\bplanning\b/, "Planning"],
];

const first = <T>(table: [RegExp, T][], words: string): T | null => table.find(([re]) => re.test(words))?.[1] ?? null;

/** The number a word or digits say ("five", "5", "paanch"). */
function smallNumber(word: string): number | null {
  if (/^\d+$/.test(word)) return Number(word);
  return EN_NUMBERS[word] ?? HI_NUMBERS[word] ?? null;
}

/** A habit's schedule from the words: "every morning", "five days a week", "on weekdays", "on Mondays and Thursdays". */
export function scheduleOf(words: string): HabitSchedule | null {
  const w = words.toLowerCase();
  const weekly = /\b(\w+) (?:days|times) (?:a|per|each|every) week\b/.exec(w);
  if (weekly) {
    const n = smallNumber(weekly[1]);
    if (n !== null && n >= 1 && n <= 7) return n === 7 ? { kind: "daily" } : { kind: "weekly", timesPerWeek: n };
  }
  if (/\b(?:on )?(?:week ?days|every weekday)\b/.test(w)) return { kind: "weekdays", days: [1, 2, 3, 4, 5] };
  const days = [...w.matchAll(/\b(sundays?|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?)\b/g)].map((m) => WEEKDAYS[m[1].replace(/s$/, "")]).filter((d) => d !== undefined);
  if (days.length && /\b(?:on|every)\b/.test(w)) return { kind: "weekdays", days: [...new Set(days)].sort() };
  if (/\b(?:daily|every day|everyday|each day|every (?:morning|evening|night|afternoon)|each (?:morning|evening|night))\b/.test(w)) return { kind: "daily" };
  return null;
}

/** The kind of mock from the words said. "Prelims" alone could be GS or CSAT: not guessed. */
function mockTypeOf(words: string): MockType | "prelims" | null {
  const w = words.toLowerCase();
  if (/\bcsat\b/.test(w)) return "Prelims CSAT";
  if (/\bprelims? (?:gs|general studies|paper (?:1|one|i))\b|\bgs prelims?\b/.test(w)) return "Prelims GS";
  if (/\bmains? (?:gs|general studies)\b|\bgs (?:paper )?(?:[1-4]|one|two|three|four|i{1,3}|iv) mains?\b/.test(w)) return "Mains GS";
  if (/\bessay\b/.test(w)) return "Mains Essay";
  if (/\boptional\b/.test(w)) return "Mains Optional";
  if (/\bsectional\b/.test(w)) return "Sectional";
  if (/\bprelims?\b/.test(w)) return "prelims";
  return null;
}

const PROVIDERS: [RegExp, string][] = [
  [/\bvision(?: ias)?\b/i, "Vision IAS"],
  [/\bforum(?: ?ias)?\b/i, "ForumIAS"],
  [/\binsights?(?: on india| ias)?\b/i, "Insights IAS"],
  [/\bvajiram(?: (?:and|&) ravi)?\b/i, "Vajiram & Ravi"],
  [/\bdrishti(?: ias)?\b/i, "Drishti IAS"],
  [/\bnext ?ias\b/i, "NEXT IAS"],
  [/\brau'?s(?: ias)?\b/i, "Rau's IAS"],
  [/\bshankar(?: ias)?\b/i, "Shankar IAS"],
];

/* ── the module mappers ────────────────────────────────────── */

/** Intents whose change isn't about a day: measured against today, whatever date the clause says or carries. */
const DATELESS: ReadonlySet<IntentKind> = new Set<IntentKind>([
  "topic.progress",
  "topic.create",
  "subject.create",
  "revision.add",
  "revision.schedule",
  "plan.create",
  "plan.update",
  "planItem.create",
  "planItem.update",
  "goal.create",
  "habit.create",
  "habit.update",
  "mistake.update",
  "ca.update",
  "book.create",
  "book.update",
  "review.answer",
  "graph.link",
  "alias.set",
]);

export function mapPhase03(input: MappingInput, makeChange: MakeChange, push: Push, _notice: (n: Notice) => void): void {
  const { clause, intent, ctx } = input;
  // A goal's note is dated (the day it was written); its target, deadline and status aren't.
  const dateless = DATELESS.has(intent.kind) || (intent.kind === "goal.update" && clause.capture?.kind !== "goal.note");
  const make: MakeChange = (kind, fieldId, t, entities, amount, value, extra = {}) => makeChange(kind, fieldId, t, entities, amount, value, { ...extra, dateless: extra.dateless ?? dateless });
  const original = input.original ?? clause.text;
  const cap = clause.capture;
  const body = cap?.text ?? "";
  const s = intent.slots ?? {};
  const ent = input.entities;
  const reference = input.reference ?? { now: `${ctx.today}T12:00:00Z`, timeZone: ctx.timeZone };
  const future = (range: [number, number] | undefined) => (range ? oneDate(datesIn(clause, range, reference, "future")) : null);
  const bodyRange: [number, number] | undefined = cap ? [cap.body[0], cap.body[1]] : undefined;

  switch (intent.kind) {
    case "journal.text": {
      const field = intent.textField!;
      const values = field === "tags" ? listOf(body) : body ? [asSaid(body)] : [];
      push(make("journal.text", `journal.${field}`, { kind: "journal.text", field, values }, [], null, null, { issues: values.length ? [] : ["missing_value"] }));
      return;
    }
    case "life.note": {
      const text = asSaid(body);
      push(make("life.note", "life.note", { kind: "life.note", text }, [], null, null, { issues: text ? [] : ["missing_value"] }));
      return;
    }
    case "diary.write": {
      // "Create a diary entry titled A Productive Day. Today I felt …": the title is the first sentence.
      const titled = cap ? clause.tokens.some((t) => t.i >= cap.cue[0] && t.i < cap.cue[1] && ["titled", "called", "named"].includes(t.norm)) : false;
      let title: string | undefined;
      let content = cap?.text ?? "";
      if (titled) {
        const m = /^(.+?[.!?।])\s+(.+)$/su.exec(content);
        if (m) {
          title = asSaid(m[1]);
          content = m[2].trim();
        } else {
          title = asSaid(content);
          content = "";
        }
      }
      push(make("diary.write", "diary.entry.content", { kind: "diary.entry", ...(title ? { title } : {}) }, [], null, null, { text: content, issues: content ? [] : ["missing_value"] }));
      return;
    }
    case "topic.progress": {
      const topic = ent.find((r) => r.role === "topic") ?? null;
      const value = s.value ? quantitiesIn(clause, s.value).find((q) => q.kind === "count") ?? null : null;
      const percentSaid = tokensIn(clause, s.value).some((t) => t.norm === "percent" || t.norm === "%" || t.norm === "per");
      const issues: ReasonCode[] = [];
      let confidence: number | null = null;
      if (s.value) {
        if (!value) issues.push("missing_value");
        else if (!percentSaid && value.value <= 5) issues.push("ambiguous_unit");
        else confidence = value.value;
      }
      const sel = topic?.selected;
      const data: ModuleData["topic.progress.set"] = { subjectId: sel?.parentId ?? null, topicId: sel?.id ?? null, status: intent.topicStatus ?? null, confidence, start: intent.mode === "mark" };
      push(make("topic.progress", confidence !== null ? "subjects.topic.confidence" : "subjects.topic.status", target("topic.progress.set", data), topic ? [topic] : [], value, confidence, { issues }));
      return;
    }
    case "topic.create": {
      // "Constitutional Morality under Indian Polity": the subject is the last "under/in/to/for" phrase that names one.
      const split = splitTrailingEntity(input, bodyRange, ["under", "in", "to", "for", "into"], "subject");
      const name = asSaid(split.head);
      push(make("topic.create", "subjects.topic.name", target("topic.create", { subjectId: split.entity?.selected?.id ?? null, name: name || null }), split.entity ? [split.entity] : [{ role: "subject", mention: "", span: [clause.span[0], clause.span[0]], status: "unknown", selected: null, candidates: [] }], null, null, { issues: name ? [] : ["missing_name"] }));
      return;
    }
    case "subject.create": {
      const words = body.toLowerCase();
      const paper = first(PAPERS, words);
      // The name is what's left without "paper GS2", "under GS2", "for Essay".
      const name = asSaid(body.replace(/\s*(?:,|\(|\bunder\b|\bin\b|\bfor\b|\bof\b|\bpaper\b)?\s*(?:paper\s*)?(?:gs\s*(?:paper\s*)?(?:[1-4]|one|two|three|four|i{1,3}|iv)|general studies\s*(?:[1-4]|one|two|three|four)|essay|csat|optional)\)?\s*$/i, ""));
      push(make("subject.create", "subjects.subject.name", target("subject.create", { name: name || null, paper }), [], null, null, { issues: name ? [] : ["missing_name"] }));
      return;
    }
    case "revision.add": {
      const topic = ent.find((r) => r.role === "topic") ?? null;
      const sel = topic?.selected;
      push(make("revision.add", "revision.item.create", target("revision.item.add", { subjectId: sel?.parentId ?? null, topicId: sel?.id ?? null, name: sel?.label ?? null }), topic ? [topic] : [], null, null));
      return;
    }
    case "revision.schedule": {
      const r = ent[0] ?? null;
      const d = future(s.date);
      const issues: ReasonCode[] = d && "problem" in d ? [d.problem] : !d ? ["unresolved_date"] : [];
      const itemId = r?.selected?.kind === "revision_item" ? r.selected.id : r?.selected?.kind === "topic" ? (ctx.records.revisions.find((x) => x.topicId === r.selected!.id)?.id ?? null) : null;
      // The date said is where the revision goes, not the day of the clause (the change is dateless).
      push(make("revision.schedule", "revision.item.schedule", target("revision.item.reschedule", { itemId, nextDue: d && "date" in d ? d.date : null }), r ? [r] : [], null, null, { issues, warnings: ["date_said_for_scheduling"] }));
      return;
    }
    case "graph.link": {
      const rel = intent.evidence.find((e) => e.startsWith("relation:"))?.slice("relation:".length) ?? "related";
      const a = ent.find((r) => r.role === "source_topic") ?? null;
      const b = ent.find((r) => r.role === "target_topic") ?? null;
      const said = intent.evidence.some((e) => e === `relation:${rel}`) && rel !== "related";
      push(make("graph.link", "knowledgeGraph.link", target("graph.link.create", { source: a?.selected?.id ?? null, target: b?.selected?.id ?? null, relation: rel }), [a, b].filter((x): x is EntityResolution => Boolean(x)), null, null, { warnings: said ? [] : ["relation_defaulted"] }));
      return;
    }
    case "planItem.create":
      return mapPlanItemCreate(input, make, push, original, reference);
    case "plan.create":
      return mapPlanCreate(input, make, push, reference);
    case "plan.update": {
      const plan = planForDate(ctx, ctx.today, weekOffsetFromCue(clause));
      push(make("plan.update", "roadmap.plan.notes", target("roadmap.plan.update", { planId: plan.plan?.id ?? null, focus: null, notes: asSaid(body) || null }), [], null, null, { issues: [...plan.issues, ...(body ? [] : (["missing_value"] as ReasonCode[]))] }));
      return;
    }
    case "planItem.update": {
      const r = ent.find((x) => x.role === "plan_item") ?? null;
      const d = s.date ? future(s.date) : null;
      const issues: ReasonCode[] = s.date ? (d && "problem" in d ? [d.problem] : !d ? ["unresolved_date"] : []) : [];
      const fieldId = intent.priority ? "roadmap.item.priority" : s.date ? "roadmap.item.targetDate" : "roadmap.item.status";
      push(make("planItem.update", fieldId, target("roadmap.item.update", { planId: r?.selected?.parentId ?? null, itemId: r?.selected?.id ?? null, priority: intent.priority ?? null, targetDate: d && "date" in d ? d.date : null, status: intent.planItemStatus ?? null }), r ? [r] : [], null, null, { issues, ...(s.date ? { warnings: ["date_said_for_scheduling"] as WarningCode[] } : {}) }));
      return;
    }
    case "goal.create":
      return mapGoalCreate(input, make, push, original, reference);
    case "goal.update": {
      const r = ent.find((x) => x.role === "goal") ?? null;
      const goal = r?.selected ? ctx.records.goals.find((g) => g.id === r.selected!.id) : undefined;
      if (cap?.kind === "goal.note") {
        push(make("goal.update", "goals.note", target("goal.update", { goalId: goal?.id ?? null, target: null, unit: null, deadline: null, status: null, note: asSaid(body) || null }), r ? [r] : [], null, null, { issues: body ? [] : ["missing_value"] }));
        return;
      }
      if (intent.goalStatus) {
        push(make("goal.update", "goals.goal.status", target("goal.update", { goalId: goal?.id ?? null, target: null, unit: null, deadline: null, status: intent.goalStatus, note: null }), r ? [r] : [], null, null));
        return;
      }
      if (s.date) {
        const d = future(s.date);
        const issues: ReasonCode[] = d && "problem" in d ? [d.problem] : !d ? ["unresolved_date"] : [];
        push(make("goal.update", "goals.goal.deadline", target("goal.update", { goalId: goal?.id ?? null, target: null, unit: null, deadline: d && "date" in d ? d.date : null, status: null, note: null }), r ? [r] : [], null, null, { issues, warnings: ["date_said_for_scheduling"] }));
        return;
      }
      const qs = quantitiesIn(clause, s.value);
      const q = qs[0] ?? null;
      const unit = q?.sourceUnit ? unitWord(q) : null;
      const value = q ? (q.kind === "duration" && goal?.unit && /^h|hour|hrs?$/.test(goal.unit.toLowerCase()) ? q.value / 60 : q.value) : null;
      const issues: ReasonCode[] = !q ? ["missing_value"] : qs.length > 1 ? ["multiple_values_in_clause"] : [];
      // "Increase … to 200" says which way it moves; reconciliation checks the number agrees.
      const verb = clause.tokens[0]?.norm ?? "";
      const direction = ["increase", "raise"].includes(verb) ? "up" : ["lower", "reduce"].includes(verb) ? "down" : null;
      push(make("goal.update", "goals.goal.target", target("goal.update", { goalId: goal?.id ?? null, target: value, unit, deadline: null, status: null, note: null, direction }), r ? [r] : [], q, value, { issues, mode: "set" }));
      return;
    }
    case "goal.link": {
      const r = ent.find((x) => x.role === "goal") ?? null;
      push(make("goal.link", "goals.journalDates", target("goal.link.day", { goalId: r?.selected?.id ?? null }), r ? [r] : [], null, null));
      return;
    }
    case "habit.create": {
      // "a new habit of reading editorials every morning": the name is what's left without "of" and the schedule.
      const said = cap?.detail || body.replace(/\b(?:for|on|at)?\s*(?:every|each|daily|weekdays?|\w+ (?:days|times) (?:a|per|each|every) week).*$/i, "");
      const name = capitalise(asSaid(said.replace(/^(?:of|to|for|called|named|titled)\s+/i, "")));
      const schedule = scheduleOf(body) ?? scheduleOf(cap?.detail ?? "");
      const category = first(HABIT_CATEGORY, `${cap?.detail ?? ""} ${body}`.toLowerCase());
      push(make("habit.create", "habits.habit.name", target("habit.create", { name: name || null, schedule, category }), [], null, null, { issues: name ? [] : ["missing_name"] }));
      return;
    }
    case "habit.update": {
      const r = ent.find((x) => x.role === "habit") ?? null;
      const valueWords = textIn(clause, s.value, original).toLowerCase();
      if (s.name) {
        const name = capitalise(asSaid(textIn(clause, s.name, original)));
        push(make("habit.update", "habits.habit.name", target("habit.update", { habitId: r?.selected?.id ?? null, name: name || null, schedule: null, target: null }), r ? [r] : [], null, null, { issues: name ? [] : ["missing_name"] }));
        return;
      }
      if (intent.evidence.includes("habit_target")) {
        const q = quantitiesIn(clause, s.value)[0] ?? null;
        push(make("habit.update", "habits.habit.schedule", target("habit.update", { habitId: r?.selected?.id ?? null, name: null, schedule: null, target: q ? q.value : null, unit: q ? (q.kind === "count" && !q.sourceUnit ? null : q.unit) : null }), r ? [r] : [], q, q?.value ?? null, { issues: q ? [] : ["missing_value"] }));
        return;
      }
      const schedule = scheduleOf(`${valueWords} days a week`) ?? scheduleOf(valueWords);
      push(make("habit.update", "habits.habit.schedule", target("habit.update", { habitId: r?.selected?.id ?? null, name: null, schedule, target: null }), r ? [r] : [], null, null, { issues: schedule ? [] : ["unsupported_value"] }));
      return;
    }
    case "habit.correct": {
      const r = ent.find((x) => x.role === "habit") ?? null;
      // A habit you tick yourself loses its tick; a connected one gets its day marked missed.
      const habit = r?.selected ? ctx.records.habits.find((h) => h.id === r.selected!.id) : undefined;
      const fieldId = habit && !isAutomatic(habit) ? "habits.checkin" : "habits.override";
      push(make("habit.correct", fieldId, target("habit.correct", { habitId: r?.selected?.id ?? null, done: false }), r ? [r] : [], null, null, { mode: "correct" }));
      return;
    }
    case "mock.record":
      return mapMock(input, make, push, original);
    case "mistake.create": {
      const cueWords = cap ? tokensIn(clause, cap.cue).map((t) => t.norm).join(" ") : "";
      const category = first(MISTAKE_CATEGORY, cueWords);
      // "in Polity about Article 32": the subject after "in", the topic after "about/on/regarding".
      const m = /^(?:in|for)\s+(.+?)(?:\s+(?:about|on|regarding|related to|in the topic of)\s+(.+))?$/i.exec(body) ?? /^(?:about|on|regarding)\s+(.+?)(?:\s+(?:in|for)\s+(.+))?$/i.exec(body);
      let subjectRange: [number, number] | undefined;
      let topic = "";
      if (m) {
        const aboutFirst = /^(?:about|on|regarding)\b/i.test(body);
        const subjectText = aboutFirst ? (m[2] ?? "") : m[1];
        topic = asSaid(aboutFirst ? m[1] : (m[2] ?? ""));
        subjectRange = rangeOfText(clause, bodyRange, subjectText, original);
      }
      const subject = subjectRange ? inSlot({ clause, intent, ctx, original, budget: new ComparisonBudget(200), earlierTopics: [] }, subjectRange, ["subject"], "subject") : { role: "subject" as const, mention: "", span: [clause.span[0], clause.span[0]] as [number, number], status: "unknown" as const, selected: null, candidates: [] };
      const data: ModuleData["mistake.create"] = { subjectId: subject.selected?.id ?? null, topic: topic || null, category, question: null, userAnswer: null, correctAnswer: null, explanation: null, source: null };
      push(make("mistake.create", "mistakes.mistake.where", target("mistake.create", data), [subject], null, null));
      return;
    }
    case "mistake.update": {
      const r = ent.find((x) => x.role === "mistake") ?? null;
      push(make("mistake.update", "mistakes.mistake.status", target("mistake.update", { mistakeId: r?.selected?.id ?? null, status: intent.mistakeStatus ?? null }), r ? [r] : [], null, null));
      return;
    }
    case "ca.create": {
      // An inline "under International Relations" at the end is the category when it names one.
      let title = body;
      let category: CACategory | null = null;
      const inline = /^(.*\S)\s+(?:under|in|filed under)\s+(.+)$/i.exec(body);
      if (inline && caCategoryOf(inline[2]) && inline[2].split(/\s+/).length <= 4) {
        title = inline[1];
        category = caCategoryOf(inline[2]);
      }
      title = asSaid(title);
      push(make("ca.create", "currentAffairs.item.content", target("currentAffair.create", { title: title || null, summary: null, category, tags: [], source: null, bookmarked: null }), [], null, null, { issues: title ? [] : ["missing_name"] }));
      return;
    }
    case "ca.update": {
      const r = ent.find((x) => x.role === "current_affair") ?? null;
      const tags = intent.attribute === "tags" ? listOf(textIn(clause, s.value, original)) : [];
      push(make("ca.update", intent.attribute === "tags" ? "currentAffairs.item.tags" : "currentAffairs.item.bookmarked", target("currentAffair.update", { caId: r?.selected?.id ?? null, bookmarked: intent.attribute === "bookmark" ? true : null, tags, category: null }), r ? [r] : [], null, null));
      return;
    }
    case "book.create":
      return mapBookCreate(input, make, push, original);
    case "book.update": {
      const r = ent.find((x) => x.role === "book") ?? null;
      let rating: number | null = null;
      const issues: ReasonCode[] = [];
      if (!intent.bookStatus) {
        const v = textIn(clause, s.value, original).toLowerCase();
        const n = smallNumber(v.split(/\s+/)[0] ?? "");
        if (n === null) issues.push("missing_value");
        else rating = n;
      }
      push(make("book.update", intent.bookStatus ? "library.book.status" : "library.book.rating", target("book.update", { bookId: r?.selected?.id ?? null, status: intent.bookStatus ?? null, rating }), r ? [r] : [], null, rating, { issues, ...(rating !== null ? { warnings: ["rating_not_in_library_form"] as WarningCode[] } : {}) }));
      return;
    }
    case "review.answer": {
      const cueWords = cap ? tokensIn(clause, cap.cue).map((t) => t.norm).join(" ") : "";
      const periodType = /\bmonth/.test(cueWords) ? "Monthly" : /\byear/.test(cueWords) ? "Yearly" : "Weekly";
      const offset = /\blast\b/.test(cueWords) ? -1 : 0;
      const text = asSaid(body);
      push(make("review.answer", "reviews.review.answers", target("review.answer.record", { periodType, offset, key: cap?.detail ?? null, text: text || null }), [], null, null, { issues: text ? [] : ["missing_value"] }));
      return;
    }
    case "alias.set": {
      // "the red book", "my Laxmi": the words themselves, without the article or possessive around them.
      const phrase = asSaid(textIn(clause, s.x, original).replace(/^["'“‘]|["'”’]$/g, "")).replace(/^(?:the|my|a|an|mera|meri)\s+/i, "");
      const r = ent[0] ?? null;
      push(make("alias.set", "profile.echo.aliases", target("personal.alias.set", { phrase: phrase || null, kind: r?.selected?.kind ?? null, recordId: r?.selected?.id ?? null }), r ? [r] : [], null, null, { issues: phrase ? [] : ["missing_name"] }));
      return;
    }
    case "journal.link": {
      const r = ent[0] ?? null;
      const field = r?.selected?.kind === "book" ? "booksStudied" : r?.selected?.kind === "current_affair" ? "currentAffairs" : "mocksAttempted";
      push(make("journal.link", `journal.${field}`, { kind: "journal.link", field, refId: r?.selected?.id ?? null }, r ? [r] : [], null, null));
      return;
    }
    case "record.attribute":
      // Folded into the record an earlier clause creates (orchestrator: foldIntoOpenRecord); never a change of its own.
      return;
    default:
      return;
  }
}

export function emptyMockData(): ModuleData["mock.create"] {
  return { mockId: null, name: null, type: null, provider: null, score: null, max: null, correct: null, wrong: null, attempted: null, unattempted: null, questions: null, negative: null, timeTakenMin: null, sections: [] };
}

/** The unit word of an amount, as the goal form keeps units ("pages", "hrs", "lectures"). */
function unitWord(q: Quantity): string | null {
  switch (q.kind) {
    case "pages":
      return "pages";
    case "duration":
      return q.sourceUnit && /^(h|hr|hrs|hour|hours|ghant)/.test(q.sourceUnit) ? "hrs" : "min";
    default:
      return q.sourceUnit ?? null;
  }
}

/** The token range of `text` inside `range`, by matching words. */
function rangeOfText(clause: Clause, range: [number, number] | undefined, text: string, original: string): [number, number] | undefined {
  if (!range || !text.trim()) return undefined;
  const ts = tokensIn(clause, range);
  const at = original.indexOf(text.trim(), ts[0]?.start ?? 0);
  if (at < 0) return undefined;
  const end = at + text.trim().length;
  const inside = ts.filter((t) => t.start >= at && t.end <= end);
  return inside.length ? [inside[0].i, inside[inside.length - 1].i + 1] : undefined;
}

/**
 * Splits "<head> <preposition> <record>" at the last preposition whose
 * words are fully a record of `kind`; otherwise the whole text is the head.
 */
function splitTrailingEntity(input: MappingInput, range: [number, number] | undefined, preps: string[], role: "subject"): { head: string; entity: EntityResolution | null } {
  const { clause, intent, ctx } = input;
  const original = input.original ?? clause.text;
  const ts = tokensIn(clause, range);
  for (let k = ts.length - 2; k >= 1; k--) {
    if (!preps.includes(ts[k].norm)) continue;
    const tail: [number, number] = [ts[k + 1].i, ts[ts.length - 1].i + 1];
    const r = inSlot({ clause, intent, ctx, original, budget: new ComparisonBudget(400), earlierTopics: [] }, tail, ["subject"], role);
    if (r.status === "resolved" || r.status === "ambiguous") return { head: original.slice(ts[0].start, ts[k - 1].end), entity: r };
  }
  return { head: ts.length ? original.slice(ts[0].start, ts[ts.length - 1].end) : "", entity: null };
}

/* ── the Roadmap ───────────────────────────────────────────── */

/** "next week", "this month", "next year" in the cue: which period's plan. */
function weekOffsetFromCue(clause: Clause): { level: "week" | "month" | "year"; offset: number } {
  const cap = clause.capture;
  const words = cap ? tokensIn(clause, cap.cue).map((t) => t.norm) : clause.tokens.map((t) => t.norm);
  const level = words.some((w) => w.startsWith("month")) ? "month" : words.some((w) => w.startsWith("year")) ? "year" : "week";
  const offset = words.includes("next") || words.includes("coming") ? 1 : 0;
  return { level, offset };
}

function planForDate(ctx: EchoContext, date: string, at: { level: "week" | "month" | "year"; offset: number }): { plan: EchoContext["records"]["plans"][number] | null; issues: ReasonCode[] } {
  const day = at.offset ? shiftPeriod(date, at.level, at.offset, ctx.weekStart) : date;
  const plans = ctx.records.plans.filter((p) => p.level === at.level && !p.archivedAt && p.start <= day && day <= p.end);
  if (!plans.length) return { plan: null, issues: ["no_plan_for_period"] };
  if (plans.length > 1) return { plan: null, issues: ["several_plans_for_period"] };
  return { plan: plans[0], issues: [] };
}

function shiftPeriod(date: string, level: "week" | "month" | "year", n: number, weekStart: number): string {
  void weekStart;
  const [y, m, d] = date.split("-").map(Number);
  const t = level === "week" ? new Date(Date.UTC(y, m - 1, d + 7 * n)) : level === "month" ? new Date(Date.UTC(y, m - 1 + n, Math.min(d, 28))) : new Date(Date.UTC(y + n, m - 1, Math.min(d, 28)));
  return t.toISOString().slice(0, 10);
}

function mapPlanItemCreate(input: MappingInput, make: MakeChange, push: Push, original: string, reference: NonNullable<MappingInput["reference"]>): void {
  const { clause, intent, ctx } = input;
  const cap = clause.capture!;
  const cueWords = tokensIn(clause, cap.cue).map((t) => t.norm);
  const itemKind = cueWords.includes("objective") ? "objective" : cueWords.includes("milestone") ? "milestone" : "activity";
  let title = cap.detail ?? cap.text;
  let targetDate: string | null = null;
  const issues: ReasonCode[] = [];
  // "… by Sunday", "… on Friday": the target date, the next one.
  if (!cap.detail) {
    const m = /^(.+?)\s+(?:by|on|before|due)\s+(.+)$/i.exec(title);
    if (m) {
      const range = rangeOfText(clause, [cap.body[0], cap.body[1]], m[2], original);
      const d = range ? oneDate(datesIn(clause, range, reference, "future")) : null;
      if (d && "date" in d) {
        targetDate = d.date;
        title = m[1];
      } else if (d) issues.push(d.problem);
    }
  }
  const priority = /\b(high|medium|low) priority\b/i.exec(title)?.[1];
  if (priority) title = title.replace(/,?\s*(?:with\s+)?(?:high|medium|low) priority\b/i, "");
  title = capitalise(asSaid(title));
  // The plan: the one the cue names ("next week's Roadmap"), else the one holding the target date, else this week's.
  const at = weekOffsetFromCue(clause);
  const found = cap.detail ? planForDate(ctx, ctx.today, at) : planForDate(ctx, targetDate ?? ctx.today, { level: "week", offset: 0 });
  // The subject the title names, when it names one exactly ("Modern History", "complete Environment").
  const subjectWords = title.replace(/^(?:complete|finish|revise|study|read|cover|do)\s+/i, "");
  const range = rangeOfText(clause, cap.detail ? findDetailRange(clause, cap) : [cap.body[0], cap.body[1]], subjectWords, original);
  const subject = range ? inSlot({ clause, intent, ctx, original, budget: new ComparisonBudget(200), earlierTopics: [] }, range, ["subject"], "subject") : null;
  const data: ModuleData["roadmap.item.create"] = {
    planId: found.plan?.id ?? null,
    itemKind,
    title: title || null,
    subjectId: subject?.status === "resolved" ? (subject.selected?.id ?? null) : null,
    targetDate,
    priority: priority ? (capitalise(priority.toLowerCase()) as "High" | "Medium" | "Low") : null,
  };
  push(make("planItem.create", "roadmap.item.title", target("roadmap.item.create", data), subject?.status === "resolved" ? [subject] : [], null, null, { issues: [...issues, ...found.issues, ...(title ? [] : (["missing_name"] as ReasonCode[]))] }));
}

function findDetailRange(clause: Clause, cap: NonNullable<Clause["capture"]>): [number, number] | undefined {
  // The detail is the gap of the cue: between its first word and "to".
  const cue = tokensIn(clause, cap.cue);
  const toAt = cue.findIndex((t, k) => k > 0 && ["to", "in", "into", "on"].includes(t.norm));
  return toAt > 1 ? [cue[1].i, cue[toAt].i] : undefined;
}

function mapPlanCreate(input: MappingInput, make: MakeChange, push: Push, reference: NonNullable<MappingInput["reference"]>): void {
  const { clause, ctx } = input;
  const cap = clause.capture!;
  const cueWords = tokensIn(clause, cap.cue).map((t) => t.norm);
  const all = `${cueWords.join(" ")} ${cap.text.toLowerCase()}`;
  const level: "week" | "month" | "year" = /\b(?:monthly|month)\b/.test(all) ? "month" : /\b(?:yearly|year|annual)\b/.test(all) ? "year" : "week";
  const issues: ReasonCode[] = [];
  let at: string | null = ctx.today;
  let year: number | null = null;
  const body: [number, number] = [cap.body[0], cap.body[1]];
  const yearWord = /\b(20\d\d)\b/.exec(cap.text)?.[1];
  if (/\bnext (?:week|month|year)\b/i.test(cap.text)) at = shiftPeriod(ctx.today, level, 1, ctx.weekStart);
  else if (level === "year" && yearWord) year = Number(yearWord);
  else {
    const d = oneDate(datesIn(clause, body, reference, "future"));
    if (d && "date" in d) at = d.date;
    else if (d) issues.push(d.problem);
  }
  const title = /\b(?:titled|called|named)\s+(.+?)(?:\s+(?:with|focus(?:ing)? on)\b.*)?$/i.exec(cap.text)?.[1];
  const focus = /\bfocus(?:ing)?(?: is)? on\s+(.+)$/i.exec(cap.text)?.[1];
  push(make("plan.create", "roadmap.plan.period", target("roadmap.plan.create", { level, at, year, title: title ? asSaid(title) : null, focus: focus ? asSaid(focus) : null }), [], null, null, { issues }));
}

/* ── goals ─────────────────────────────────────────────────── */

function mapGoalCreate(input: MappingInput, make: MakeChange, push: Push, original: string, reference: NonNullable<MappingInput["reference"]>): void {
  const { clause, intent, ctx } = input;
  const cap = clause.capture!;
  const detail = (cap.detail ?? "").toLowerCase();
  let title = cap.text;
  let deadline: string | null = null;
  const issues: ReasonCode[] = [];
  const m = /^(.+?)\s+(?:by|before|until|till|due)\s+(.+)$/i.exec(title);
  if (m) {
    const range = rangeOfText(clause, [cap.body[0], cap.body[1]], m[2], original);
    const d = range ? oneDate(datesIn(clause, range, reference, "future")) : null;
    if (d && "date" in d) {
      deadline = d.date;
      title = m[1];
    } else if (d) issues.push(d.problem);
  }
  const qs = quantitiesIn(clause, [cap.body[0], cap.body[1]]);
  const amount = qs.find((q) => q.kind === "pages" || q.kind === "count" || q.kind === "duration") ?? null;
  const category = first(GOAL_CATEGORY, `${detail} ${title.toLowerCase()}`);
  const horizon = first(GOAL_HORIZON, detail);
  const subjectWords = title.replace(/^(?:complete|finish|revise|study|read|cover|master)\s+/i, "");
  const range = rangeOfText(clause, [cap.body[0], cap.body[1]], subjectWords, original);
  const subject = range ? inSlot({ clause, intent, ctx, original, budget: new ComparisonBudget(200), earlierTopics: [] }, range, ["subject"], "subject") : null;
  const data: ModuleData["goal.create"] = {
    title: capitalise(asSaid(title)) || null,
    category,
    horizon: horizon ?? (deadline ? horizonFor(ctx.today, deadline) : null),
    metric: null,
    target: amount ? amount.value : null,
    unit: amount ? unitWord(amount) : null,
    deadline,
    subjectId: subject?.status === "resolved" ? (subject.selected?.id ?? null) : null,
  };
  const change = make("goal.create", "goals.goal.title", target("goal.create", data), subject?.status === "resolved" ? [subject] : [], amount, amount?.value ?? null, { issues: [...issues, ...(data.title ? [] : (["missing_name"] as ReasonCode[]))] });
  push(change);
}

/** A goal's horizon from how far away its deadline is: the window it covers. */
export function horizonFor(today: string, deadline: string): GoalHorizon {
  const days = daysBetween(today, deadline);
  if (days <= 1) return "Daily";
  if (days <= 7) return "Weekly";
  if (days <= 31) return "Monthly";
  if (days <= 92) return "Quarterly";
  return "Long-term";
}

/* ── the library ───────────────────────────────────────────── */

function mapBookCreate(input: MappingInput, make: MakeChange, push: Push, original: string): void {
  const { clause, intent, ctx } = input;
  const cap = clause.capture!;
  let rest = cap.text;
  let totalPages: number | null = null;
  const pages = /(?:,?\s*(?:with|of|having|it has)\s+)?(\d+|[a-z -]+?)\s+pages?\b/i.exec(rest);
  if (pages) {
    const range = rangeOfText(clause, [cap.body[0], cap.body[1]], pages[0].trim(), original);
    const q = range ? quantitiesIn(clause, range).find((x) => x.kind === "pages") : undefined;
    if (q && Number.isInteger(q.value)) {
      totalPages = q.value;
      rest = (rest.slice(0, pages.index) + rest.slice(pages.index + pages[0].length)).trim();
    }
  }
  let author: string | null = null;
  const by = /^(.*\S)\s+by\s+([A-Z][\w.'&-]*(?:\s+[A-Z][\w.'&-]*){0,4})$/.exec(rest);
  if (by) {
    rest = by[1];
    author = by[2];
  }
  const split = splitTrailingEntity(input, rangeOfText(clause, [cap.body[0], cap.body[1]], rest, original), ["for", "on"], "subject");
  const subject = split.entity && split.entity.status === "resolved" && split.entity.selected?.tier !== "token" ? split.entity : null;
  const title = asSaid(subject ? split.head : rest);
  void intent;
  void ctx;
  push(make("book.create", "library.book.details", target("book.create", { title: title || null, author, totalPages, subjectId: subject?.selected?.id ?? null, status: null }), subject ? [subject] : [], null, null, { issues: title ? [] : ["missing_name"] }));
}

/* ── mocks ─────────────────────────────────────────────────── */

const COUNT_WORDS: [RegExp, keyof Pick<ModuleData["mock.create"], "correct" | "wrong" | "attempted" | "unattempted" | "questions">][] = [
  [/^(?:correct|right)\b/, "correct"],
  [/^(?:incorrect|wrong|wrongly)\b/, "wrong"],
  [/^(?:unattempted|left|skipped|unanswered|not attempted)\b/, "unattempted"],
  [/^(?:questions|qs|mcqs)\b/, "questions"],
];

/** The figures a mock clause says, read from its amounts and the words after them. */
export function mockFigures(clause: Clause, quantities: Quantity[], original: string): Partial<ModuleData["mock.create"]> & { issues: ReasonCode[] } {
  const out: Partial<ModuleData["mock.create"]> & { issues: ReasonCode[] } = { issues: [] };
  const words = clause.tokens;
  const after = (q: Quantity) => words.filter((t) => t.i >= q.tokens[1]).slice(0, 3).map((t) => t.norm).join(" ");
  const before = (q: Quantity) => words.filter((t) => t.i < q.tokens[0]).slice(-3).map((t) => t.norm).join(" ");
  const counts = quantities.filter((q) => q.kind === "count" || (q.kind === "duration" && false));
  for (let k = 0; k < counts.length; k++) {
    const q = counts[k];
    const a = after(q);
    const b = before(q);
    // "110 out of 200", "110/200"
    if (/^out of\b/.test(a) && counts[k + 1] && !/^questions?\b/.test(words.find((t) => t.i === counts[k + 1].tokens[1])?.norm ?? "")) {
      out.score = q.value;
      out.max = counts[k + 1].value;
      k++;
      continue;
    }
    const frac = /^(\d+(?:\.\d+)?)\/(\d+)$/.exec(q.text.replace(/\s/g, ""));
    if (frac) {
      out.score = Number(frac[1]);
      out.max = Number(frac[2]);
      continue;
    }
    if (/^out of$/.test(b.split(" ").slice(-2).join(" ")) && /^questions?\b/.test(a)) {
      out.questions = q.value;
      continue;
    }
    if (/\b(?:attempted|attempt|answered|tried)$/.test(b) || /^(?:attempted|attempts)\b/.test(a)) {
      out.attempted = q.value;
      continue;
    }
    if (/\b(?:scored|score|got|marks? of|score of|scoring)$/.test(b) || /^marks?\b/.test(a)) {
      out.score = q.value;
      continue;
    }
    const word = COUNT_WORDS.find(([re]) => re.test(a));
    if (word) {
      const key = word[1];
      if (out[key] != null) out.issues.push("multiple_values_in_clause");
      out[key] = q.value;
      continue;
    }
    if (/\bnegative(?: marking)?$/.test(b) || /^(?:marks? )?(?:to|in|from|for) negative/.test(a) || /\blost$/.test(b)) {
      out.negative = q.value;
    }
  }
  const time = quantities.find((q) => q.kind === "duration");
  if (time) out.timeTakenMin = time.value;
  void original;
  return out;
}

function mapMock(input: MappingInput, make: MakeChange, push: Push, original: string): void {
  const { clause } = input;
  const words = clause.tokens.map((t) => t.norm).join(" ");
  const type = mockTypeOf(words);
  const providerHit = PROVIDERS.find(([re]) => re.test(clause.text));
  const named = /\b(?:called|named|titled)\s+(.+?)(?:\s+(?:and|today|yesterday|where|with)\b.*)?$/i.exec(clause.text)?.[1];
  const figures = mockFigures(clause, clause.quantities, original);
  const data: ModuleData["mock.create"] = {
    ...emptyMockData(),
    name: named ? asSaid(named) : null,
    type: type === "prelims" ? null : type,
    typeHint: type === "prelims" ? "prelims" : null,
    provider: providerHit?.[1] ?? null,
    score: figures.score ?? null,
    max: figures.max ?? null,
    correct: figures.correct ?? null,
    wrong: figures.wrong ?? null,
    attempted: figures.attempted ?? null,
    unattempted: figures.unattempted ?? null,
    questions: figures.questions ?? null,
    negative: figures.negative ?? null,
    timeTakenMin: figures.timeTakenMin ?? null,
  };
  // "Prelims" alone could be GS or CSAT: the handler asks (ambiguous_mock_type).
  push(make("mock.record", "mocks.test.marks", target("mock.create", data), [], null, data.score, { issues: [...figures.issues] }));
}

/** A mock section said in a later clause: "In Polity, I attempted twenty questions and got sixteen correct." */
export function sectionFrom(clause: Clause, sectionText: string, original: string, timeOnly: boolean): MockSectionDraft {
  const figures = mockFigures(clause, clause.quantities, original);
  const time = clause.quantities.find((q) => q.kind === "duration");
  // In "attempted twenty questions and got sixteen correct" the first count is attempts.
  const qs = clause.quantities.filter((q) => q.kind === "count");
  const attempted = figures.attempted ?? (qs.length === 2 && figures.correct === qs[1].value ? qs[0].value : null);
  return {
    name: capitalise(asSaid(sectionText)),
    questions: timeOnly ? null : (figures.questions ?? null),
    attempted: timeOnly ? null : attempted,
    correct: timeOnly ? null : (figures.correct ?? null),
    wrong: timeOnly ? null : (figures.wrong ?? null),
    timeSpent: time ? time.value : null,
    clauseIndex: clause.index,
  };
}

/** Category words a later clause says about a new current-affairs note or mistake: "under international relations". */
export { CA_CATEGORIES };
