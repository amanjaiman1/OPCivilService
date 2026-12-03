import type { Book, BookStatus, CACategory, CurrentAffair, ISODate, Mistake, MistakeCategory, MistakeStatus, MockSection, MockTest, MockType } from "@/lib/types";
import { composeMock, emptyMock, isMainsType, mockMarks, mockTotals, MOCK_TYPES } from "@/lib/mock-analytics";
import { emptyMistake, MISTAKE_CATEGORIES, mistakeIsComplete } from "@/lib/mistakes";
import { CA_CATEGORIES, emptyCA } from "@/lib/current-affairs";
import { BOOK_STATUSES, DEFAULT_BOOK_PAGES, emptyBook } from "@/lib/books";
import { normName } from "@/lib/topics";
import { AdapterError } from "../actions/adapters";
import { nameTokens } from "../language/tokens";
import { blankItem } from "../agents/work";
import type { ModuleData, ParamsOf, RecordField } from "../types";
import type { ModuleHandler } from "./handler";
import { Checks, echoRecordId, field, isDay, isId, isInt, isNum, isObj, isText, recordValue } from "./kit";
import { picked } from "./map";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — mocks, mistakes, current affairs and books
   Each new record is the form's own starting record (emptyMock,
   emptyMistake, emptyCA, emptyBook) with what was said put in, saved
   through the store action the form saves with. A mock goes through
   the composer's rules (composeMock): with sections, the score, the
   maximum and the answer counts are worked out from them; without,
   the score and maximum are the ones said. What the form would fill in
   by itself (a category, 300 pages, out of 200) is offered as a choice,
   never written unasked. A part the app has no place for is said so,
   never stored somewhere else.
   ════════════════════════════════════════════════════════════════ */

const TEXT_MAX = 2000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayLabel = (d: ISODate) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
const dateOf = (c: { date: { kind: string; date?: ISODate } | null }): ISODate | null => (c.date?.kind === "date" ? (c.date.date ?? null) : null);

/* ── a mock ────────────────────────────────────────────────── */

const PRELIMS_TYPES: MockType[] = ["Prelims GS", "Prelims CSAT"];

/** The said sections as the composer takes them; unknown counts are 0 there, so they are checked first. */
function toSections(drafts: ModuleData["mock.create"]["sections"], questionsFromAttempts: boolean): MockSection[] {
  return drafts.map((s) => ({
    name: s.name,
    questions: s.questions ?? (questionsFromAttempts ? (s.attempted ?? undefined) : undefined),
    attempted: s.attempted ?? 0,
    correct: s.correct ?? 0,
    wrong: s.wrong ?? Math.max(0, (s.attempted ?? 0) - (s.correct ?? 0)),
    score: 0,
    max: 0,
    ...(s.timeSpent !== null ? { timeSpent: s.timeSpent } : {}),
  }));
}

/** Whether a whole-paper score agrees with the answer counts said, under the app's marking or an exact third. */
function scoreAgrees(score: number, correct: number, wrong: number, type: MockType): boolean {
  const { mark, neg } = mockMarks(type);
  return [neg, mark / 3].some((n) => Math.abs(correct * mark - wrong * n - score) <= 0.05);
}

export const mockCreate: ModuleHandler<"mock.create"> = {
  action: "mock.create",
  module: "mocks",
  fields: ["mocks.test.identity", "mocks.test.marks", "mocks.test.marking", "mocks.test.sections"],
  writer: "upsertMock (emptyMock and composeMock: the mock composer's save)",
  order: 3,
  reconcile(change, data, virtual, request) {
    const item = blankItem(change);
    item.action = "mock.create";
    item.operation = "create";
    const date = dateOf(change);
    if (!date) return item;
    const id = echoRecordId("m", request, change);
    item.recordKey = item.writeGroup = `mock:${id}`;
    item.scopes = [`mock-new:${date}`];
    const typePick = picked(change, "type");
    const type = (data.type ?? (typePick && (MOCK_TYPES as string[]).includes(typePick) ? typePick : null)) as MockType | null;
    const name = data.name ?? picked(change, "name");
    const maxPick = picked(change, "max");
    const keep = picked(change, "keep");
    const fillQuestions = picked(change, "questions") === "attempted";
    const sectionsSaid = keep === "total" ? [] : data.sections;
    const notSaved: string[] = [];
    const wholeCounts = (["correct", "wrong", "attempted", "unattempted", "questions", "negative"] as const).filter((k) => data[k] !== null);

    // What was said, field by field, for the confirmation.
    const fields: (RecordField | null)[] = [
      name ? field("mocks.test.identity", "Name", name, data.name ? "said" : "said") : null,
      field("mocks.test.identity", "Date", date, change.date?.kind === "date" && change.date.evidence !== "default_today" ? "said" : "derived"),
      type ? field("mocks.test.identity", "Type", type) : null,
      data.provider ? field("mocks.test.identity", "Provider", data.provider) : null,
    ];

    // The kind of paper decides the marking: never guessed.
    if (!type) {
      item.reasons.push(data.typeHint === "prelims" ? "ambiguous_mock_type" : "missing_mock_type");
      const offer = data.typeHint === "prelims" ? PRELIMS_TYPES : MOCK_TYPES;
      item.options.push(...offer.map((t) => ({ id: `${change.key}:type:${t}`, label: t, choice: { kind: "value" as const, name: "type" as const, value: t } })));
    }
    if (!name) {
      item.reasons.push("missing_name");
      const suggested = `${data.provider ? `${data.provider} ` : ""}${type ?? "Mock"}${type ? " mock" : ""}, ${dayLabel(date)}`;
      item.options.push({ id: `${change.key}:name:said`, label: `Call it "${suggested}"`, choice: { kind: "value", name: "name", value: suggested } });
    }
    const mains = type ? isMainsType(type) : false;
    if (sectionsSaid.length && mains) {
      // Mains sections are marked by answer quality, not counted answers.
      item.reasons.push("mains_sections_unsupported");
      item.options.push({ id: `${change.key}:keep:total`, label: "Keep the mock's total only", choice: { kind: "value", name: "keep", value: "total" } });
    }
    const missingQuestions = sectionsSaid.filter((s) => s.questions === null);
    if (sectionsSaid.length && !mains && missingQuestions.length && !fillQuestions) {
      // The composer works a section's maximum out of its question count.
      item.reasons.push("missing_questions");
      item.options.push({ id: `${change.key}:questions:attempted`, label: missingQuestions.length === 1 ? `${missingQuestions[0].name} had ${missingQuestions[0].attempted ?? 0} questions (you attempted every one)` : "Each section had as many questions as you attempted", choice: { kind: "value", name: "questions", value: "attempted" } });
    }
    for (const s of sectionsSaid) {
      if (s.correct !== null && s.attempted !== null && s.correct > s.attempted) item.reasons.push("counts_contradict_questions");
      if (s.questions !== null && s.attempted !== null && s.attempted > s.questions) item.reasons.push("counts_contradict_questions");
      if (s.wrong !== null && s.correct !== null && s.attempted !== null && s.correct + s.wrong !== s.attempted) item.reasons.push("counts_contradict_questions");
    }
    const sections = sectionsSaid.length && !mains ? toSections(sectionsSaid, fillQuestions) : [];
    const totals = type && sections.length && sections.every((s) => s.questions !== undefined) ? mockTotals(sections, type) : null;

    // Whole-paper figures.
    let score = keep === "sections" ? null : data.score;
    let max = keep === "sections" ? null : (data.max ?? (maxPick ? Number(maxPick) : null));
    if (totals && (score !== null || max !== null) && keep !== "total") {
      const scoreDiffers = score !== null && Math.abs(totals.score - score) > 0.05;
      const maxDiffers = max !== null && totals.max !== max;
      if (scoreDiffers || maxDiffers) {
        item.reasons.push("sections_contradict_total");
        item.options.push(
          { id: `${change.key}:keep:total`, label: `Keep the ${score ?? "score"} of ${max ?? "the maximum"} you said, without the sections`, choice: { kind: "value", name: "keep", value: "total" } },
          { id: `${change.key}:keep:sections`, label: `Keep the sections: the score becomes ${totals.score} of ${totals.max}`, choice: { kind: "value", name: "keep", value: "sections" } },
        );
      }
    }
    if (totals) {
      score = totals.score;
      max = totals.max;
    }
    if (!totals && !sectionsSaid.length) {
      if (score === null) item.reasons.push("missing_value");
      if (max === null) {
        item.reasons.push("missing_max_marks");
        item.options.push({ id: `${change.key}:max:200`, label: "Out of 200 (the mock form's default)", choice: { kind: "value", name: "max", value: "200" } });
      }
    }
    // Counts for the whole paper: the composer keeps counts per section only.
    if (!sections.length && wholeCounts.length) {
      const said = wholeCounts.map((k) => `${data[k]} ${k}`).join(", ");
      notSaved.push(said);
      if (type && score !== null && data.correct !== null && data.wrong !== null && !scoreAgrees(score, data.correct, data.wrong, type)) item.reasons.push("score_contradicts_marking");
      const answered = data.correct !== null && data.wrong !== null ? data.correct + data.wrong : null;
      if (answered !== null && data.attempted !== null && answered !== data.attempted) item.reasons.push("counts_contradict_questions");
      if (answered !== null && data.questions !== null && answered > data.questions) item.reasons.push("counts_contradict_questions");
    }
    if (sections.length && data.timeTakenMin !== null && sectionsSaid.every((s) => s.timeSpent === null)) notSaved.push(`${data.timeTakenMin} min in all`);

    fields.push(
      score !== null && max !== null ? field("mocks.test.marks", "Score", `${score} of ${max}`, totals ? "derived" : maxPick && data.max === null ? "default" : "said") : null,
      ...sections.map((s) => field("mocks.test.sections", `Section: ${s.name}`, `${s.attempted} attempted, ${s.correct} correct${s.questions !== undefined ? ` of ${s.questions}` : ""}${s.timeSpent !== undefined ? `, ${s.timeSpent} min` : ""}`)),
      !sections.length && data.timeTakenMin !== null ? field("mocks.test.marking", "Time taken", `${data.timeTakenMin} min`) : null,
      notSaved.length ? field("mocks.test.marks", "Said, not saved (the mock form keeps counts per section)", notSaved.join("; ")) : null,
    );
    item.proposed = recordValue(name ?? "New mock", fields);
    if (item.reasons.length) return item;

    const draft: MockTest = {
      ...emptyMock({ id, date }),
      name: name!,
      type: type!,
      provider: data.provider ?? "",
      score: score ?? 0,
      max: max ?? 0,
      sections,
      ...(!sections.length && data.timeTakenMin !== null ? { timeTakenMin: data.timeTakenMin } : {}),
    };
    const composed = composeMock(draft);
    if (!composed.ok) {
      item.state = "needs_info";
      item.reasons.push(composed.error === "missing_name" ? "missing_name" : "missing_max_marks");
      return item;
    }
    const mock = composed.mock;
    if (mock.max <= 0 || mock.score > mock.max) {
      item.state = "invalid";
      item.reasons.push("value_out_of_range");
      return item;
    }
    // The same mock twice: by name on the day, or the same paper and marks on the day.
    const sameDay = virtual.ctx.records.mocks.filter((m) => m.date === date);
    if (sameDay.some((m) => normName(m.name) === normName(mock.name)) || virtual.created.has(`mock:${date}:${normName(mock.name)}`)) {
      item.state = virtual.created.has(`mock:${date}:${normName(mock.name)}`) ? "duplicate" : "noop";
      item.reasons.push(item.state === "duplicate" ? "duplicate_in_request" : "already_exists");
      return item;
    }
    const twin = sameDay.find((m) => m.type === mock.type && m.score === mock.score && m.max === mock.max);
    if (twin && picked(change, "create") !== "yes") {
      item.state = "ambiguous";
      item.reasons.push("close_match_exists");
      item.options.push(
        { id: `${change.key}:create:yes`, label: `Record "${mock.name}" as another mock`, choice: { kind: "value", name: "create", value: "yes" } },
        { id: `${change.key}:existing:${twin.id}`, label: `It's "${twin.name}", already recorded: add nothing`, choice: { kind: "value", name: "create", value: `existing:${twin.id}` } },
      );
      return item;
    }
    if (picked(change, "create")?.startsWith("existing:")) {
      item.state = "noop";
      item.reasons.push("already_exists");
      return item;
    }
    item.downstream = [{ module: "mocks", effect: "performance_review_figures" }, { module: "mocks", effect: "coach_evidence" }, { module: "mocks", effect: "goal_measure" }];
    item.params = { action: "mock.create", mock };
    return item;
  },
  commit(p, virtual) {
    virtual.created.add(`mock:${p.mock.date}:${normName(p.mock.name)}`);
  },
  apply(ac, p) {
    const s = ac.store.getState();
    if (s.mocks.some((m) => m.id === p.mock.id)) return { status: "already_there" };
    s.upsertMock(p.mock);
    return { status: "written" };
  },
  holds(p, state) {
    const m = state.mocks?.find((x) => x.id === p.mock.id);
    return Boolean(m && m.name === p.mock.name && m.date === p.mock.date && m.type === p.mock.type && m.score === p.mock.score && m.max === p.mock.max && (m.sections?.length ?? 0) === (p.mock.sections?.length ?? 0));
  },
  touches: (p) => [{ recordKey: `mock:${p.mock.id}`, keys: "new" }],
  check(p) {
    const m = (p as Partial<ParamsOf<"mock.create">>).mock as Partial<MockTest> | undefined;
    return new Checks()
      .ok(isObj(m) && isId(m.id) && isDay(m.date) && isText(m.name, 200), "mock")
      .ok(m && (MOCK_TYPES as string[]).includes(m.type as string), "type")
      .ok(m && isNum(m.max, 1, 10_000) && isNum(m.score, -10_000, m.max as number), "marks")
      .ok(m?.sections === undefined || Array.isArray(m.sections), "sections").problems;
  },
};

/* ── a mistake ─────────────────────────────────────────────── */

export const mistakeCreate: ModuleHandler<"mistake.create"> = {
  action: "mistake.create",
  module: "mistakes",
  fields: ["mistakes.mistake.where", "mistakes.mistake.category", "mistakes.mistake.content"],
  writer: "upsertMistake (emptyMistake: the Mistake Tracker form's save)",
  order: 3,
  reconcile(change, data, virtual, request) {
    const item = blankItem(change);
    item.action = "mistake.create";
    item.operation = "create";
    const date = dateOf(change);
    if (!date || !data.subjectId) return item;
    const subject = virtual.ctx.entities("subject").find((s) => s.id === data.subjectId);
    if (!subject) {
      item.state = "invalid";
      item.reasons.push("entity_missing");
      return item;
    }
    const id = echoRecordId("mis", request, change);
    item.recordKey = item.writeGroup = `mistake:${id}`;
    item.scopes = [`mistake-new:${subject.id}:${normName(data.topic ?? "")}:${normName(data.question ?? "")}`];
    const categoryPick = picked(change, "category");
    const category = (data.category ?? (categoryPick && (MISTAKE_CATEGORIES as string[]).includes(categoryPick) ? categoryPick : null)) as MistakeCategory | null;
    const mistake: Mistake = {
      ...emptyMistake(subject.id, { id, date }),
      topic: data.topic ?? "",
      category: category ?? "Conceptual",
      question: data.question ?? "",
      userAnswer: data.userAnswer ?? "",
      correctAnswer: data.correctAnswer ?? "",
      explanation: data.explanation ?? "",
      source: data.source ?? "",
    };
    item.proposed = recordValue(mistake.topic || mistake.question || "New mistake", [
      field("mistakes.mistake.where", "Subject", subject.label, "existing"),
      mistake.topic ? field("mistakes.mistake.where", "Topic", mistake.topic) : null,
      category ? field("mistakes.mistake.category", "Category", category) : null,
      mistake.question ? field("mistakes.mistake.content", "Question", mistake.question) : null,
      mistake.userAnswer ? field("mistakes.mistake.content", "Your answer", mistake.userAnswer) : null,
      mistake.correctAnswer ? field("mistakes.mistake.content", "Correct answer", mistake.correctAnswer) : null,
      mistake.explanation ? field("mistakes.mistake.content", "Explanation", mistake.explanation) : null,
      mistake.source ? field("mistakes.mistake.content", "Source", mistake.source) : null,
      field("mistakes.mistake.where", "First review", mistake.nextReview, "derived"),
    ]);
    if ([mistake.topic, mistake.question, mistake.userAnswer, mistake.correctAnswer, mistake.explanation, mistake.source].some((t) => (t ?? "").length > TEXT_MAX)) {
      item.state = "invalid";
      item.reasons.push("text_too_long");
      return item;
    }
    // The form saves a mistake once it names a topic or the question.
    if (!mistakeIsComplete(mistake)) {
      item.state = "needs_info";
      item.reasons.push("missing_value");
      return item;
    }
    const twin = virtual.ctx.records.mistakes.find((m) => m.date === date && m.subjectId === subject.id && normName(m.topic) === normName(mistake.topic) && normName(m.question ?? "") === normName(mistake.question ?? ""));
    if (twin || virtual.created.has(item.scopes[0])) {
      item.state = twin ? "noop" : "duplicate";
      item.reasons.push(twin ? "already_exists" : "duplicate_in_request");
      return item;
    }
    if (!category) {
      item.state = "needs_info";
      item.reasons.push("missing_category");
      item.options.push(...MISTAKE_CATEGORIES.map((c) => ({ id: `${change.key}:category:${c}`, label: c, choice: { kind: "value" as const, name: "category" as const, value: c } })));
      return item;
    }
    if (!mistake.correctAnswer) item.warnings.push("correct_answer_not_given");
    item.downstream = [{ module: "mistakes", effect: "revision_scheduled" }, { module: "mistakes", effect: "coach_evidence" }];
    item.params = { action: "mistake.create", mistake };
    return item;
  },
  commit(p, virtual) {
    virtual.created.add(`mistake-new:${p.mistake.subjectId}:${normName(p.mistake.topic)}:${normName(p.mistake.question ?? "")}`);
  },
  apply(ac, p) {
    const s = ac.store.getState();
    if (s.mistakes.some((m) => m.id === p.mistake.id)) return { status: "already_there" };
    if (!s.subjects.some((x) => x.id === p.mistake.subjectId)) throw new AdapterError("rejected_by_rules", "This subject no longer exists.");
    s.upsertMistake(p.mistake);
    return { status: "written" };
  },
  holds(p, state) {
    const m = state.mistakes?.find((x) => x.id === p.mistake.id);
    return Boolean(m && m.subjectId === p.mistake.subjectId && m.topic === p.mistake.topic && m.category === p.mistake.category && m.question === p.mistake.question && m.correctAnswer === p.mistake.correctAnswer && m.status === "Open");
  },
  touches: (p) => [{ recordKey: `mistake:${p.mistake.id}`, keys: "new" }],
  check(p) {
    const m = (p as Partial<ParamsOf<"mistake.create">>).mistake as Partial<Mistake> | undefined;
    return new Checks()
      .ok(isObj(m) && isId(m.id) && isId(m.subjectId) && isDay(m.date) && isDay(m.nextReview), "mistake")
      .ok(m && (MISTAKE_CATEGORIES as string[]).includes(m.category as string), "category")
      .ok(m?.status === "Open" && m.reviewCount === 0, "fresh")
      .ok(m && [m.topic, m.question, m.userAnswer, m.correctAnswer, m.explanation, m.source].every((t) => t === undefined || (typeof t === "string" && t.length <= TEXT_MAX)), "text").problems;
  },
};

export const mistakeUpdate: ModuleHandler<"mistake.update"> = {
  action: "mistake.update",
  module: "mistakes",
  fields: ["mistakes.mistake.status"],
  writer: "setMistakeStatus",
  order: 3,
  reconcile(change, data, virtual) {
    const item = blankItem(change);
    item.action = "mistake.update";
    item.operation = "replace";
    const m = data.mistakeId ? virtual.ctx.records.mistakes.find((x) => x.id === data.mistakeId) : undefined;
    if (!data.mistakeId || !data.status || item.reasons.length) return item;
    if (!m) {
      item.state = "invalid";
      item.reasons.push("entity_missing");
      return item;
    }
    item.recordKey = item.writeGroup = `mistake:${m.id}`;
    item.scopes = [`mistake:${m.id}|status`];
    item.existing = recordValue(m.topic || m.question || m.id, [field("mistakes.mistake.status", "Status", m.status, "existing")]);
    item.proposed = recordValue(m.topic || m.question || m.id, [field("mistakes.mistake.status", "Status", data.status)]);
    if (m.status === data.status) {
      item.state = "noop";
      item.reasons.push("already_recorded");
      return item;
    }
    item.params = { action: "mistake.update", mistakeId: m.id, status: data.status, expectedStatus: m.status };
    return item;
  },
  apply(ac, p) {
    const s = ac.store.getState();
    const m = s.mistakes.find((x) => x.id === p.mistakeId);
    if (!m) throw new AdapterError("rejected_by_rules", "This mistake no longer exists.");
    if (m.status === p.status) return { status: "already_there" };
    if (m.status !== p.expectedStatus) throw new AdapterError("rejected_by_rules", "The mistake's status changed elsewhere.");
    s.setMistakeStatus(p.mistakeId, p.status);
    return { status: "written" };
  },
  holds: (p, state) => state.mistakes?.find((x) => x.id === p.mistakeId)?.status === p.status,
  touches: (p) => [{ recordKey: `mistake:${p.mistakeId}`, keys: ["status"] }],
  check(p) {
    const x = p as Partial<ParamsOf<"mistake.update">>;
    const ok = (s: unknown) => ["Open", "Reviewing", "Mastered"].includes(s as MistakeStatus);
    return new Checks().ok(isId(x.mistakeId), "mistake").ok(ok(x.status) && ok(x.expectedStatus), "status").problems;
  },
};

/* ── a current-affairs note ────────────────────────────────── */

const uniqueTags = (tags: string[]) => {
  const seen = new Set<string>();
  return tags.map((t) => t.trim()).filter((t) => t && !seen.has(t.toLowerCase()) && (seen.add(t.toLowerCase()), true));
};

export const caCreate: ModuleHandler<"currentAffair.create"> = {
  action: "currentAffair.create",
  module: "currentAffairs",
  fields: ["currentAffairs.item.content", "currentAffairs.item.category", "currentAffairs.item.tags", "currentAffairs.item.bookmarked"],
  writer: "upsertCurrentAffair (emptyCA: the Current Affairs form's save)",
  order: 3,
  reconcile(change, data, virtual, request) {
    const item = blankItem(change);
    item.action = "currentAffair.create";
    item.operation = "create";
    const date = dateOf(change);
    if (!date || !data.title) return item;
    const id = echoRecordId("ca", request, change);
    item.recordKey = item.writeGroup = `ca:${id}`;
    item.scopes = [`ca-new:${normName(data.title)}`];
    const pick = picked(change, "category");
    const category = (data.category ?? (pick && (CA_CATEGORIES as string[]).includes(pick) ? pick : null)) as CACategory | null;
    const note: CurrentAffair = {
      ...emptyCA({ id, date }),
      title: data.title,
      summary: data.summary ?? "",
      category: category ?? "Polity",
      tags: uniqueTags(data.tags),
      source: data.source ?? "",
      bookmarked: data.bookmarked ?? false,
    };
    item.proposed = recordValue(note.title, [
      field("currentAffairs.item.content", "Title", note.title),
      field("currentAffairs.item.content", "Date", date, "derived"),
      category ? field("currentAffairs.item.category", "Category", category) : null,
      note.tags.length ? field("currentAffairs.item.tags", "Tags", note.tags.join(", ")) : null,
      note.summary ? field("currentAffairs.item.content", "Summary", note.summary) : null,
      note.source ? field("currentAffairs.item.content", "Source", note.source) : null,
      note.bookmarked ? field("currentAffairs.item.bookmarked", "Bookmarked", "yes") : null,
      field("currentAffairs.item.tags", "Relevant to", "Prelims and Mains", "default"),
    ]);
    if ([note.title, note.summary, note.source, ...note.tags].some((t) => t.length > TEXT_MAX)) {
      item.state = "invalid";
      item.reasons.push("text_too_long");
      return item;
    }
    if (virtual.ctx.records.currentAffairs.some((c) => normName(c.title) === normName(note.title)) || virtual.created.has(item.scopes[0])) {
      item.state = virtual.created.has(item.scopes[0]) ? "duplicate" : "noop";
      item.reasons.push(item.state === "duplicate" ? "duplicate_in_request" : "already_exists");
      return item;
    }
    if (!category) {
      item.state = "needs_info";
      item.reasons.push("missing_category");
      item.options.push(...CA_CATEGORIES.map((c) => ({ id: `${change.key}:category:${c}`, label: c, choice: { kind: "value" as const, name: "category" as const, value: c } })));
      return item;
    }
    item.downstream = [{ module: "currentAffairs", effect: "coach_evidence" }];
    item.params = { action: "currentAffair.create", item: note };
    return item;
  },
  commit(p, virtual) {
    virtual.created.add(`ca-new:${normName(p.item.title)}`);
  },
  apply(ac, p) {
    const s = ac.store.getState();
    if (s.currentAffairs.some((c) => c.id === p.item.id)) return { status: "already_there" };
    s.upsertCurrentAffair(p.item);
    return { status: "written" };
  },
  holds(p, state) {
    const c = state.currentAffairs?.find((x) => x.id === p.item.id);
    return Boolean(c && c.title === p.item.title && c.category === p.item.category && JSON.stringify(c.tags) === JSON.stringify(p.item.tags) && c.bookmarked === p.item.bookmarked && c.summary === p.item.summary);
  },
  touches: (p) => [{ recordKey: `ca:${p.item.id}`, keys: "new" }],
  check(p) {
    const c = (p as Partial<ParamsOf<"currentAffair.create">>).item as Partial<CurrentAffair> | undefined;
    return new Checks()
      .ok(isObj(c) && isId(c.id) && isDay(c.date) && isText(c.title, TEXT_MAX), "item")
      .ok(c && (CA_CATEGORIES as string[]).includes(c.category as string), "category")
      .ok(Array.isArray(c?.tags) && c.tags.every((t) => isText(t, TEXT_MAX)), "tags")
      .ok(typeof c?.bookmarked === "boolean", "bookmarked").problems;
  },
};

export const caUpdate: ModuleHandler<"currentAffair.update"> = {
  action: "currentAffair.update",
  module: "currentAffairs",
  fields: ["currentAffairs.item.bookmarked", "currentAffairs.item.tags", "currentAffairs.item.category"],
  writer: "toggleBookmark (only when not bookmarked yet) and upsertCurrentAffair (tags, category)",
  order: 3,
  reconcile(change, data, virtual) {
    const item = blankItem(change);
    item.action = "currentAffair.update";
    item.operation = "replace";
    const c = data.caId ? virtual.ctx.records.currentAffairs.find((x) => x.id === data.caId) : undefined;
    if (!data.caId || item.reasons.length) return item;
    if (!c) {
      item.state = "invalid";
      item.reasons.push("entity_missing");
      return item;
    }
    item.recordKey = item.writeGroup = `ca:${c.id}`;
    if (data.bookmarked) {
      item.scopes = [`ca:${c.id}|bookmark`];
      item.existing = { kind: "flag", value: c.bookmarked };
      item.proposed = { kind: "flag", value: true };
      if (c.bookmarked) {
        item.state = "noop";
        item.reasons.push("already_recorded");
        return item;
      }
      item.params = { action: "currentAffair.update", caId: c.id, bookmarked: true };
      return item;
    }
    if (data.category) {
      item.scopes = [`ca:${c.id}|category`];
      item.existing = recordValue(c.title, [field("currentAffairs.item.category", "Category", c.category, "existing")]);
      item.proposed = recordValue(c.title, [field("currentAffairs.item.category", "Category", data.category)]);
      if (c.category === data.category) {
        item.state = "noop";
        item.reasons.push("already_recorded");
        return item;
      }
      item.params = { action: "currentAffair.update", caId: c.id, category: data.category };
      return item;
    }
    item.operation = "append";
    item.scopes = [`ca:${c.id}|tags`];
    const have = new Set(c.tags.map((t) => t.toLowerCase()));
    const add = uniqueTags(data.tags).filter((t) => !have.has(t.toLowerCase()));
    item.existing = c.tags.length ? { kind: "list", items: c.tags } : null;
    item.proposed = { kind: "list", items: [...c.tags, ...add] };
    if (!data.tags.length) {
      item.state = "needs_info";
      item.reasons.push("missing_value");
      return item;
    }
    if (!add.length) {
      item.state = "noop";
      item.reasons.push("already_recorded");
      return item;
    }
    item.params = { action: "currentAffair.update", caId: c.id, addTags: add };
    return item;
  },
  apply(ac, p) {
    const s = ac.store.getState();
    const c = s.currentAffairs.find((x) => x.id === p.caId);
    if (!c) throw new AdapterError("rejected_by_rules", "This note no longer exists.");
    if (p.bookmarked) {
      // toggleBookmark flips: only ever called on a note that isn't bookmarked.
      if (c.bookmarked) return { status: "already_there" };
      s.toggleBookmark(p.caId);
      return { status: "written" };
    }
    if (p.category) {
      if (c.category === p.category) return { status: "already_there" };
      s.upsertCurrentAffair({ ...c, category: p.category });
      return { status: "written" };
    }
    const have = new Set(c.tags.map((t) => t.toLowerCase()));
    const add = (p.addTags ?? []).filter((t) => !have.has(t.toLowerCase()));
    if (!add.length) return { status: "already_there" };
    s.upsertCurrentAffair({ ...c, tags: [...c.tags, ...add] });
    return { status: "written" };
  },
  holds(p, state) {
    const c = state.currentAffairs?.find((x) => x.id === p.caId);
    if (!c) return false;
    if (p.bookmarked && !c.bookmarked) return false;
    if (p.category && c.category !== p.category) return false;
    if (p.addTags && !p.addTags.every((t) => c.tags.some((x) => x.toLowerCase() === t.toLowerCase()))) return false;
    return true;
  },
  touches: (p) => [{ recordKey: `ca:${p.caId}`, keys: p.bookmarked ? ["bookmarked"] : p.category ? ["category"] : ["tags"] }],
  check(p) {
    const x = p as Partial<ParamsOf<"currentAffair.update">>;
    return new Checks()
      .ok(isId(x.caId), "item")
      .ok([x.bookmarked, x.addTags, x.category].filter((v) => v !== undefined).length === 1, "one_change")
      .ok(x.bookmarked === undefined || x.bookmarked === true, "bookmark")
      .ok(x.addTags === undefined || (Array.isArray(x.addTags) && x.addTags.length > 0 && x.addTags.every((t) => isText(t, TEXT_MAX))), "tags")
      .ok(x.category === undefined || (CA_CATEGORIES as string[]).includes(x.category), "category").problems;
  },
};

/* ── a book ────────────────────────────────────────────────── */

const TITLE_STOP = new Set(["a", "an", "the", "of", "for", "and", "to", "in", "on", "s"]);
const titleWords = (t: string) => new Set(nameTokens(t).map((w) => w.replace(/'s$/, "")).filter((w) => !TITLE_STOP.has(w)));

/** Books whose titles share most of their words with this one ("Struggle for Independence" and "India's Struggle for Independence"). */
function closeTitles(title: string, books: Book[]): Book[] {
  const a = titleWords(title);
  return books.filter((b) => {
    const w = titleWords(b.title);
    const shared = [...a].filter((x) => w.has(x)).length;
    return shared >= 2 && shared >= 0.6 * Math.min(a.size, w.size);
  });
}

export const bookCreate: ModuleHandler<"book.create"> = {
  action: "book.create",
  module: "library",
  fields: ["library.book.details", "library.book.status"],
  writer: "upsertBook (emptyBook: the Library form's save)",
  order: 6,
  reconcile(change, data, virtual, request) {
    const item = blankItem(change);
    item.action = "book.create";
    item.operation = "create";
    if (!data.title) return item;
    const id = echoRecordId("book", request, change);
    item.recordKey = item.writeGroup = `book:${id}`;
    item.scopes = [`book-new:${normName(data.title)}`];
    const pagesPick = picked(change, "pages");
    const totalPages = data.totalPages ?? (pagesPick ? Number(pagesPick) : null);
    const subject = data.subjectId ? virtual.ctx.entities("subject").find((s) => s.id === data.subjectId) : undefined;
    const book: Book = {
      ...emptyBook({ id }),
      title: data.title,
      author: data.author ?? "",
      totalPages: totalPages ?? DEFAULT_BOOK_PAGES,
      status: data.status ?? "To Read",
      ...(subject ? { subjectId: subject.id } : {}),
    };
    item.proposed = recordValue(book.title, [
      field("library.book.details", "Title", book.title),
      book.author ? field("library.book.details", "Author", book.author) : null,
      totalPages !== null ? field("library.book.details", "Pages", String(totalPages), data.totalPages !== null ? "said" : "default") : null,
      field("library.book.status", "Status", book.status, data.status ? "said" : "default"),
      subject ? field("library.book.details", "Subject", subject.label, "said") : null,
    ]);
    if (book.title.length > 200 || book.author.length > 200) {
      item.state = "invalid";
      item.reasons.push("text_too_long");
      return item;
    }
    const books = virtual.ctx.records.books;
    if (books.some((b) => normName(b.title) === normName(book.title)) || virtual.created.has(item.scopes[0])) {
      item.state = virtual.created.has(item.scopes[0]) ? "duplicate" : "noop";
      item.reasons.push(item.state === "duplicate" ? "duplicate_in_request" : "already_exists");
      return item;
    }
    // A title that sounds like a book the account has: the same book, or a new one? Ask.
    // Titles are compared with titles (an author's name in common makes no two books alike).
    const close = closeTitles(book.title, books).map((b) => ({ id: b.id, label: b.author ? `${b.title} (${b.author})` : b.title }));
    if (close.length && picked(change, "create") !== "yes") {
      item.state = "ambiguous";
      item.reasons.push("close_match_exists");
      item.options.push(
        { id: `${change.key}:create:yes`, label: `Add "${book.title}" as a new book`, choice: { kind: "value", name: "create", value: "yes" } },
        ...close.slice(0, 3).map((c) => ({ id: `${change.key}:existing:${c.id}`, label: `It's "${c.label}", already in the Library: add nothing`, choice: { kind: "value" as const, name: "create" as const, value: `existing:${c.id}` } })),
      );
      return item;
    }
    if (picked(change, "create")?.startsWith("existing:")) {
      item.state = "noop";
      item.reasons.push("already_exists");
      return item;
    }
    if (totalPages === null) {
      item.state = "needs_info";
      item.reasons.push("missing_pages");
      item.options.push({ id: `${change.key}:pages:${DEFAULT_BOOK_PAGES}`, label: `${DEFAULT_BOOK_PAGES} pages (the Library form's default)`, choice: { kind: "value", name: "pages", value: String(DEFAULT_BOOK_PAGES) } });
      return item;
    }
    if (!Number.isInteger(totalPages) || totalPages < 1 || totalPages > 20_000) {
      item.state = "invalid";
      item.reasons.push("value_out_of_range");
      return item;
    }
    if (subject) item.warnings.push("subject_not_in_library_form");
    item.downstream = [{ module: "library", effect: "goal_measure" }];
    item.params = { action: "book.create", book };
    return item;
  },
  commit(p, virtual) {
    virtual.created.add(`book-new:${normName(p.book.title)}`);
  },
  apply(ac, p) {
    const s = ac.store.getState();
    if (s.books.some((b) => b.id === p.book.id)) return { status: "already_there" };
    s.upsertBook(p.book);
    return { status: "written" };
  },
  holds(p, state) {
    const b = state.books?.find((x) => x.id === p.book.id);
    return Boolean(b && b.title === p.book.title && b.author === p.book.author && b.totalPages === p.book.totalPages && b.status === p.book.status && b.currentPage === 0);
  },
  touches: (p) => [{ recordKey: `book:${p.book.id}`, keys: "new" }],
  check(p) {
    const b = (p as Partial<ParamsOf<"book.create">>).book as Partial<Book> | undefined;
    return new Checks()
      .ok(isObj(b) && isId(b.id) && isText(b.title, 200) && typeof b.author === "string", "book")
      .ok(b && isInt(b.totalPages, 1, 20_000) && b.currentPage === 0, "pages")
      .ok(b && BOOK_STATUSES.includes(b.status as BookStatus), "status").problems;
  },
};

export const bookUpdate: ModuleHandler<"book.update"> = {
  action: "book.update",
  module: "library",
  fields: ["library.book.status", "library.book.rating"],
  writer: "upsertBook (the book as it is, with the status or rating changed)",
  order: 6,
  reconcile(change, data, virtual) {
    const item = blankItem(change);
    item.action = "book.update";
    item.operation = "replace";
    const b = data.bookId ? virtual.ctx.records.books.find((x) => x.id === data.bookId) : undefined;
    if (!data.bookId || item.reasons.length) return item;
    if (!b) {
      item.state = "invalid";
      item.reasons.push("entity_missing");
      return item;
    }
    item.recordKey = item.writeGroup = `book:${b.id}`;
    if (data.status) {
      item.scopes = [`book:${b.id}|status`];
      item.existing = recordValue(b.title, [field("library.book.status", "Status", b.status, "existing")]);
      item.proposed = recordValue(b.title, [field("library.book.status", "Status", data.status)]);
      // Finishing a book is its last page (book.progress.set), which also dates it, as the Library does.
      if (data.status === "Completed") {
        item.state = "invalid";
        item.reasons.push("operation_not_allowed");
        return item;
      }
      if (b.status === data.status) {
        item.state = "noop";
        item.reasons.push("already_recorded");
        return item;
      }
      if (b.status === "Completed") item.warnings.push("reopens_item");
      item.params = { action: "book.update", bookId: b.id, status: data.status };
      return item;
    }
    item.scopes = [`book:${b.id}|rating`];
    item.unit = "rating";
    item.existing = b.rating !== undefined ? { kind: "number", value: b.rating, unit: "rating" } : null;
    if (data.rating === null) return item;
    item.proposed = { kind: "number", value: data.rating, unit: "rating" };
    if (!Number.isInteger(data.rating) || data.rating < 1 || data.rating > 5) {
      item.state = "invalid";
      item.reasons.push("value_out_of_range");
      return item;
    }
    if (b.rating === data.rating) {
      item.state = "noop";
      item.reasons.push("already_recorded");
      return item;
    }
    item.params = { action: "book.update", bookId: b.id, rating: data.rating };
    return item;
  },
  apply(ac, p) {
    const s = ac.store.getState();
    const b = s.books.find((x) => x.id === p.bookId);
    if (!b) throw new AdapterError("rejected_by_rules", "This book no longer exists.");
    s.upsertBook({ ...b, ...(p.status ? { status: p.status } : {}), ...(p.rating !== undefined ? { rating: p.rating } : {}) });
    return { status: "written" };
  },
  holds(p, state) {
    const b = state.books?.find((x) => x.id === p.bookId);
    return Boolean(b && (!p.status || b.status === p.status) && (p.rating === undefined || b.rating === p.rating));
  },
  touches: (p) => [{ recordKey: `book:${p.bookId}`, keys: p.status ? ["status"] : ["rating"] }],
  check(p) {
    const x = p as Partial<ParamsOf<"book.update">>;
    return new Checks()
      .ok(isId(x.bookId), "book")
      .ok((x.status === undefined) !== (x.rating === undefined), "one_change")
      .ok(x.status === undefined || (BOOK_STATUSES.includes(x.status as BookStatus) && x.status !== "Completed"), "status")
      .ok(x.rating === undefined || isInt(x.rating, 1, 5), "rating").problems;
  },
};
