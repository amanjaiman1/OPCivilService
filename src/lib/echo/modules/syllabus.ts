import type { PaperCode, RevisionItem, Subject, Topic, TopicStatus } from "@/lib/types";
import { customTopicId, normName } from "@/lib/topics";
import { applyRevision, newRevisionItem, resolveTopicId, withPassOrigin } from "@/lib/revision";
import { STATUS_CONF } from "@/lib/topic-credit";
import { STATUS_ORDER, PAPER_ORDER, subjectIdFor } from "@/lib/subjects";
import { fromISODate } from "@/lib/utils";
import { linkKey, recordFor, type RecordSource } from "../context";
import { AdapterError } from "../actions/adapters";
import { matchAmong } from "../entities/resolve";
import { nameTokens } from "../language/tokens";
import { blankItem, type WorkItem } from "../agents/work";
import type { ModuleData, ParamsOf, WarningCode } from "../types";
import type { ModuleHandler } from "./handler";
import { Checks, field, isDay, isId, isInt, isObj, isText, recordValue } from "./kit";
import { picked } from "./map";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the syllabus, the revision queue, the knowledge graph
   Statuses and confidence go through setTopicProgress, new topics
   through addTopic, new subjects through upsertSubject with the
   editor's slug id, queue items through upsertRevision with the
   Revision page's new item, a reschedule through upsertRevision with
   the item as it is and the new due date, and a link through
   addTopicLink. A new topic or subject that sounds like one the
   account has is asked about, never made by default.
   ════════════════════════════════════════════════════════════════ */

const subjectOf = (subjects: Subject[], id: string | null) => (id ? subjects.find((s) => s.id === id) : undefined);
const topicOf = (subjects: Subject[], subjectId: string | null, topicId: string | null): Topic | undefined => subjectOf(subjects, subjectId)?.topics.find((t) => t.id === topicId);

/* ── topic status and confidence ───────────────────────────── */

export const topicProgress: ModuleHandler<"topic.progress.set"> = {
  action: "topic.progress.set",
  module: "subjects",
  fields: ["subjects.topic.status", "subjects.topic.confidence"],
  writer: "setTopicProgress",
  order: 3,
  reconcile(change, data, virtual) {
    const item = blankItem(change);
    item.action = "topic.progress.set";
    item.operation = "replace";
    const subjects = virtual.ctx.records.subjects;
    const topic = topicOf(subjects, data.subjectId, data.topicId);
    if (!data.subjectId || !data.topicId) return item;
    item.recordKey = item.writeGroup = `subject:${data.subjectId}`;
    item.scopes = [`topic:${data.topicId}`];
    if (!topic) {
      item.state = "invalid";
      item.reasons.push("entity_missing");
      return item;
    }
    const before = virtual.topics.get(topic.id) ?? { status: topic.status, confidence: topic.confidence };
    item.existing = recordValue(topic.name, [field("subjects.topic.status", "Status", before.status, "existing"), field("subjects.topic.confidence", "Confidence", `${before.confidence}%`, "existing")]);
    if (item.reasons.length) return item;
    // "I started studying X": learning, if it hasn't started yet.
    let status: TopicStatus = data.status ?? before.status;
    if (data.start && STATUS_ORDER.indexOf(before.status) >= STATUS_ORDER.indexOf("learning")) {
      item.state = "noop";
      item.reasons.push("already_recorded");
      item.proposed = item.existing;
      return item;
    }
    if (data.confidence !== null && (data.confidence < 0 || data.confidence > 100 || !Number.isInteger(data.confidence))) {
      item.state = "invalid";
      item.reasons.push(Number.isInteger(data.confidence) ? "value_out_of_range" : "value_not_representable");
      return item;
    }
    // setTopicProgress keeps the higher confidence when none is given, as the page does.
    const confidence = data.confidence ?? Math.max(before.confidence, STATUS_CONF[status]);
    if (data.confidence !== null && data.status === null) status = before.status;
    if (status === before.status && confidence === before.confidence) {
      item.state = "noop";
      item.reasons.push("already_recorded");
      item.proposed = item.existing;
      return item;
    }
    const warnings: WarningCode[] = [];
    if (STATUS_ORDER.indexOf(status) < STATUS_ORDER.indexOf(before.status)) warnings.push("lowers_topic_status");
    if (confidence < before.confidence) warnings.push("lowers_confidence");
    item.warnings.push(...warnings);
    item.proposed = recordValue(topic.name, [field("subjects.topic.status", "Status", status), field("subjects.topic.confidence", "Confidence", `${confidence}%`, data.confidence !== null ? "said" : "derived")]);
    item.downstream = [{ module: "subjects", effect: "goal_measure" }, { module: "subjects", effect: "coach_evidence" }];
    item.params = { action: "topic.progress.set", subjectId: data.subjectId, topicId: topic.id, status, ...(data.confidence !== null ? { confidence } : {}), expected: { status: before.status, confidence: before.confidence } };
    return item;
  },
  commit(p, virtual) {
    virtual.topics.set(p.topicId, { status: p.status, confidence: p.confidence ?? Math.max(p.expected.confidence, STATUS_CONF[p.status]) });
  },
  apply(ac, p) {
    const s = ac.store.getState();
    const t = topicOf(s.subjects, p.subjectId, p.topicId);
    if (!t) throw new AdapterError("rejected_by_rules", "This topic no longer exists.");
    s.setTopicProgress(p.subjectId, p.topicId, p.status, p.confidence);
    return { status: "written" };
  },
  holds(p, state) {
    const t = topicOf(state.subjects ?? [], p.subjectId, p.topicId);
    // A confidence that wasn't said is the store's to work out; only a said one is checked.
    return Boolean(t && t.status === p.status && (p.confidence === undefined || t.confidence === p.confidence));
  },
  touches: (p) => [{ recordKey: `subject:${p.subjectId}`, keys: [`topics.${p.topicId}.status`, `topics.${p.topicId}.confidence`, `topics.${p.topicId}.lastTouched`] }],
  // setTopicProgress stamps lastTouched from the device's clock.
  stampsDeviceDay: () => true,
  check(p) {
    const x = p as Partial<ParamsOf<"topic.progress.set">>;
    return new Checks().ok(isId(x.subjectId) && isId(x.topicId), "ids").ok(STATUS_ORDER.includes(x.status as TopicStatus), "status").ok(x.confidence === undefined || isInt(x.confidence, 0, 100), "confidence").ok(isObj(x.expected), "expected").problems;
  },
};

/* ── a new topic ───────────────────────────────────────────── */

export const topicCreate: ModuleHandler<"topic.create"> = {
  action: "topic.create",
  module: "subjects",
  fields: ["subjects.topic.name"],
  writer: "addTopic",
  order: 3,
  reconcile(change, data, virtual) {
    const item = blankItem(change);
    item.action = "topic.create";
    item.operation = "create";
    const subjects = virtual.ctx.records.subjects;
    if (!data.subjectId || !data.name) {
      if (!data.subjectId && !item.reasons.includes("missing_subject") && !item.reasons.includes("unknown_entity")) item.reasons.push("missing_subject");
      return item;
    }
    const subject = subjectOf(subjects, data.subjectId);
    if (!subject) {
      item.state = "invalid";
      item.reasons.push("entity_missing");
      return item;
    }
    const name = data.name.trim().replace(/\s+/g, " ");
    const topicId = customTopicId(subject.id, name);
    item.recordKey = item.writeGroup = `subject:${subject.id}`;
    item.scopes = [`topic-new:${topicId}`];
    item.proposed = recordValue(name, [field("subjects.topic.name", "Topic", name), field("subjects.topic.name", "Subject", subject.name, "existing"), field("subjects.topic.status", "Status", "untouched", "default")]);
    // addTopic returns the existing topic for the same name: nothing is created twice.
    const same = subject.topics.find((t) => t.id === topicId || normName(t.name) === normName(name)) ?? (virtual.createdTopics.has(topicId) ? { name } : undefined);
    if (same) {
      item.state = virtual.createdTopics.has(topicId) ? "duplicate" : "noop";
      item.reasons.push(virtual.createdTopics.has(topicId) ? "duplicate_in_request" : "already_exists");
      return item;
    }
    // A topic that sounds like one the subject has: a mishearing, or a new one? Ask.
    const close = matchAmong(nameTokens(name), "topic", virtual.ctx.entities("topic").filter((e) => e.parentId === subject.id), virtual.ctx).filter((c) => c.tier !== "token" || c.score >= 0.7);
    if (close.length && picked(change, "create") !== "yes") {
      item.state = "ambiguous";
      item.reasons.push("close_match_exists");
      item.options.push(
        { id: `${change.key}:create:yes`, label: `Add "${name}" as a new topic in ${subject.name}`, choice: { kind: "value", name: "create", value: "yes" } },
        ...close.slice(0, 3).map((c) => ({ id: `${change.key}:existing:${c.id}`, label: `It's the existing topic "${c.label}": add nothing`, choice: { kind: "value" as const, name: "create" as const, value: `existing:${c.id}` } })),
      );
      return item;
    }
    if (picked(change, "create")?.startsWith("existing:")) {
      item.state = "noop";
      item.reasons.push("already_exists");
      return item;
    }
    item.downstream = [{ module: "subjects", effect: "goal_measure" }];
    item.params = { action: "topic.create", subjectId: subject.id, name, topicId };
    return item;
  },
  commit(p, virtual) {
    virtual.createdTopics.add(p.topicId);
  },
  apply(ac, p) {
    const s = ac.store.getState();
    const sub = s.subjects.find((x) => x.id === p.subjectId);
    if (!sub) throw new AdapterError("rejected_by_rules", "This subject no longer exists.");
    if (sub.topics.some((t) => t.id === p.topicId || normName(t.name) === normName(p.name))) return { status: "already_there" };
    const id = s.addTopic(p.subjectId, p.name);
    if (id !== p.topicId) throw new AdapterError("rejected_by_rules", "The topic was not added as expected.");
    return { status: "written" };
  },
  holds: (p, state) => Boolean(topicOf(state.subjects ?? [], p.subjectId, p.topicId)?.name === p.name),
  touches: (p) => [{ recordKey: `subject:${p.subjectId}`, keys: [`topics+${p.topicId}`] }],
  check(p) {
    const x = p as Partial<ParamsOf<"topic.create">>;
    return new Checks().ok(isId(x.subjectId), "subject").ok(isText(x.name, 120), "name").ok(typeof x.topicId === "string" && x.subjectId !== undefined && x.name !== undefined && x.topicId === customTopicId(x.subjectId, x.name.trim().replace(/\s+/g, " ")), "topic_id").problems;
  },
};

/* ── a new subject ─────────────────────────────────────────── */

export const subjectCreate: ModuleHandler<"subject.create"> = {
  action: "subject.create",
  module: "subjects",
  fields: ["subjects.subject.name", "subjects.subject.paper"],
  writer: "upsertSubject (with the editor's slug id)",
  order: 3,
  reconcile(change, data, virtual) {
    const item = blankItem(change);
    item.action = "subject.create";
    item.operation = "create";
    if (!data.name) return item;
    const name = data.name.trim().replace(/\s+/g, " ");
    const id = subjectIdFor(name, () => "");
    const paper = (data.paper ?? picked(change, "paper")) as PaperCode | null;
    item.proposed = recordValue(name, [field("subjects.subject.name", "Subject", name), paper ? field("subjects.subject.paper", "Paper", paper, data.paper ? "said" : "said") : null]);
    if (!id) {
      item.state = "invalid";
      item.reasons.push("value_not_representable");
      return item;
    }
    item.recordKey = item.writeGroup = `subject:${id}`;
    item.scopes = [`subject-new:${id}`];
    const subjects = virtual.ctx.records.subjects;
    // The editor refuses a subject whose id another one has.
    if (subjects.some((s) => s.id === id || normName(s.name) === normName(name))) {
      item.state = "noop";
      item.reasons.push("already_exists");
      return item;
    }
    if (!paper) {
      item.state = "needs_info";
      item.reasons.push("missing_paper");
      item.options.push(...PAPER_ORDER.map((p) => ({ id: `${change.key}:paper:${p}`, label: p, choice: { kind: "value" as const, name: "paper" as const, value: p } })));
      return item;
    }
    if (!PAPER_ORDER.includes(paper)) {
      item.state = "invalid";
      item.reasons.push("unsupported_value");
      return item;
    }
    item.params = { action: "subject.create", subjectId: id, name, paper };
    return item;
  },
  apply(ac, p) {
    const s = ac.store.getState();
    if (s.subjects.some((x) => x.id === p.subjectId)) return { status: "already_there" };
    s.upsertSubject({ id: p.subjectId, name: p.name, paper: p.paper, topics: [], weightage: undefined });
    return { status: "written" };
  },
  holds: (p, state) => Boolean(state.subjects?.find((x) => x.id === p.subjectId && x.name === p.name && x.paper === p.paper)),
  touches: (p) => [{ recordKey: `subject:${p.subjectId}`, keys: "new" }],
  check(p) {
    const x = p as Partial<ParamsOf<"subject.create">>;
    return new Checks().ok(isText(x.name, 80), "name").ok(typeof x.subjectId === "string" && x.name !== undefined && x.subjectId === subjectIdFor(x.name, () => ""), "subject_id").ok(PAPER_ORDER.includes(x.paper as PaperCode), "paper").problems;
  },
};

/* ── the revision queue ────────────────────────────────────── */

export const revisionAdd: ModuleHandler<"revision.item.add"> = {
  action: "revision.item.add",
  module: "revision",
  fields: ["revision.item.create"],
  writer: "upsertRevision (newRevisionItem, as the Revision page adds one)",
  order: 3,
  reconcile(change, data, virtual, request) {
    const item = blankItem(change);
    item.action = "revision.item.add";
    item.operation = "create";
    if (!data.subjectId || !data.topicId || !data.name) return item;
    const subjects = virtual.ctx.records.subjects;
    const topic = topicOf(subjects, data.subjectId, data.topicId);
    if (!topic) {
      item.state = "invalid";
      item.reasons.push("entity_missing");
      return item;
    }
    const id = `rev_topic_${topic.id}`;
    item.recordKey = item.writeGroup = `revision:${id}`;
    item.scopes = [`revision-new:${topic.id}`];
    const date = change.date?.kind === "date" ? change.date.date : virtual.ctx.today;
    // upsertRevision keeps one item per topic: one already on the queue is left as it is.
    const queued = virtual.ctx.records.revisions.find((r) => r.topicId === topic.id || resolveTopicId(r, subjects) === topic.id);
    item.proposed = recordValue(topic.name, [field("revision.item.create", "Topic", topic.name, "existing"), field("revision.item.create", "First due", date, "derived")]);
    if (queued || virtual.createdRevisions.has(id)) {
      item.state = queued ? "noop" : "duplicate";
      item.reasons.push(queued ? "already_exists" : "duplicate_in_request");
      item.existing = queued ? recordValue(queued.topic, [field("revision.item.schedule", "Next due", queued.nextDue, "existing")]) : null;
      return item;
    }
    // New items are due straight away, measured from the request's day, not the device's.
    const fresh: RevisionItem = { ...newRevisionItem(data.subjectId, topic.name, fromISODate(date)), id, topicId: topic.id };
    // PROJECT NEXUS: revised that day already (a journal session off the queue): the item starts from that
    // revision, so it isn't due again the same day, and the pass is the session's, counted once.
    const session = (virtual.journalDay(date)?.revisionSessions ?? []).find((s) => !s.revisionItemId && normName(s.topic) === normName(topic.name) && (!s.subjectId || s.subjectId === data.subjectId));
    const revision: RevisionItem = session ? withPassOrigin(applyRevision(fresh, session.recalled !== false, fromISODate(date)), date, "journal") : fresh;
    if (session) item.proposed = recordValue(topic.name, [field("revision.item.create", "Topic", topic.name, "existing"), field("revision.item.create", "Revised", date, "said"), field("revision.item.create", "Next due", revision.nextDue, "derived")]);
    void request;
    item.downstream = [{ module: "revision", effect: "revision_scheduled" }, { module: "revision", effect: "habit_evidence" }];
    item.params = { action: "revision.item.add", item: revision };
    return item;
  },
  commit(p, virtual) {
    virtual.createdRevisions.add(p.item.id);
  },
  apply(ac, p) {
    const s = ac.store.getState();
    if (s.revisions.some((r) => r.id === p.item.id || (p.item.topicId && r.topicId === p.item.topicId))) return { status: "already_there" };
    s.upsertRevision(p.item);
    return { status: "written" };
  },
  holds: (p, state) => Boolean(state.revisions?.find((r) => r.id === p.item.id && r.nextDue === p.item.nextDue && r.topicId === p.item.topicId)),
  touches: (p) => [{ recordKey: `revision:${p.item.id}`, keys: "new" }],
  check(p) {
    const x = p as Partial<ParamsOf<"revision.item.add">>;
    const r = x.item as Partial<RevisionItem> | undefined;
    // Fresh, or fresh with the one revision of the day it was added (PROJECT NEXUS).
    const once = r?.passes?.length === 1 && r.passes[0] === r.addedOn && r.lastRevised === r.addedOn && (r.repetitions ?? 0) <= 1;
    return new Checks().ok(isObj(r), "item").ok(r && isId(r.id) && isId(r.subjectId) && isText(r.topic, 200) && isDay(r.nextDue) && isDay(r.addedOn), "item_fields").ok((r?.repetitions === 0 && r?.intervalDays === 0) || once, "fresh").problems;
  },
};

export const revisionReschedule: ModuleHandler<"revision.item.reschedule"> = {
  action: "revision.item.reschedule",
  module: "revision",
  fields: ["revision.item.schedule"],
  writer: "upsertRevision (the item as it is, with the new due date, as the Revision page's edit form)",
  order: 3,
  reconcile(change, data, virtual) {
    const item = blankItem(change);
    item.action = "revision.item.reschedule";
    item.operation = "replace";
    const queued = data.itemId ? virtual.ctx.records.revisions.find((r) => r.id === data.itemId) : undefined;
    if (!data.itemId) {
      if (!item.reasons.length) item.reasons.push("not_queued_for_revision");
      return item;
    }
    if (!queued) {
      item.state = "invalid";
      item.reasons.push("entity_missing");
      return item;
    }
    item.recordKey = item.writeGroup = `revision:${queued.id}`;
    item.scopes = [`revision:${queued.id}|due`];
    item.existing = recordValue(queued.topic, [field("revision.item.schedule", "Next due", queued.nextDue, "existing")]);
    if (!data.nextDue || item.reasons.length) return item;
    item.proposed = recordValue(queued.topic, [field("revision.item.schedule", "Next due", data.nextDue)]);
    if (data.nextDue < virtual.ctx.today) {
      item.state = "invalid";
      item.reasons.push("target_date_in_past");
      return item;
    }
    if (queued.nextDue === data.nextDue) {
      item.state = "noop";
      item.reasons.push("already_recorded");
      return item;
    }
    item.params = { action: "revision.item.reschedule", itemId: queued.id, nextDue: data.nextDue, expectedNextDue: queued.nextDue };
    return item;
  },
  apply(ac, p) {
    const s = ac.store.getState();
    const r = s.revisions.find((x) => x.id === p.itemId);
    if (!r) throw new AdapterError("rejected_by_rules", "This revision item no longer exists.");
    if (r.nextDue === p.nextDue) return { status: "already_there" };
    if (r.nextDue !== p.expectedNextDue) throw new AdapterError("rejected_by_rules", "The item was rescheduled elsewhere.");
    s.upsertRevision({ ...r, nextDue: p.nextDue });
    return { status: "written" };
  },
  holds: (p, state) => state.revisions?.find((r) => r.id === p.itemId)?.nextDue === p.nextDue,
  touches: (p) => [{ recordKey: `revision:${p.itemId}`, keys: ["nextDue"] }],
  check(p) {
    const x = p as Partial<ParamsOf<"revision.item.reschedule">>;
    return new Checks().ok(isId(x.itemId), "item").ok(isDay(x.nextDue) && isDay(x.expectedNextDue), "dates").problems;
  },
};

/* ── the knowledge graph ───────────────────────────────────── */

/** The relations the app's links carry (TopicLink.relation; the starting syllabus uses all four). */
export const LINK_RELATIONS = ["related", "leads to", "prerequisite", "contrast"] as const;

export const graphLink: ModuleHandler<"graph.link.create"> = {
  action: "graph.link.create",
  module: "knowledgeGraph",
  fields: ["knowledgeGraph.link"],
  writer: "addTopicLink",
  order: 3,
  reconcile(change, data, virtual) {
    const item = blankItem(change);
    item.action = "graph.link.create";
    item.operation = "create";
    const topics = virtual.ctx.entities("topic");
    const a = topics.find((t) => t.id === data.source);
    const b = topics.find((t) => t.id === data.target);
    if (!data.source || !data.target) {
      if (!item.reasons.length) item.reasons.push("missing_relation_target");
      return item;
    }
    if (!a || !b) {
      item.state = "invalid";
      item.reasons.push("not_a_topic");
      return item;
    }
    const relation = data.relation ?? "related";
    item.recordKey = item.writeGroup = `link:${linkKey(a.id, b.id)}`;
    item.scopes = [`link:${linkKey(a.id, b.id)}`];
    item.proposed = recordValue(`${a.label} → ${b.label}`, [field("knowledgeGraph.link", "From", a.label, "existing"), field("knowledgeGraph.link", "To", b.label, "existing"), field("knowledgeGraph.link", "Relation", relation, item.warnings.includes("relation_defaulted") ? "default" : "said")]);
    if (a.id === b.id) {
      item.state = "invalid";
      item.reasons.push("self_link");
      return item;
    }
    if (!(LINK_RELATIONS as readonly string[]).includes(relation)) {
      item.state = "invalid";
      item.reasons.push("relation_unsupported");
      return item;
    }
    // addTopicLink keeps one link per pair, either way round.
    const existing = virtual.ctx.records.topicLinks.find((l) => linkKey(l.source, l.target) === linkKey(a.id, b.id));
    if (existing || virtual.createdLinks.has(linkKey(a.id, b.id))) {
      item.state = existing ? "noop" : "duplicate";
      item.reasons.push(existing ? "link_exists" : "duplicate_in_request");
      return item;
    }
    item.params = { action: "graph.link.create", source: a.id, target: b.id, relation };
    return item;
  },
  commit(p, virtual) {
    virtual.createdLinks.add(linkKey(p.source, p.target));
  },
  apply(ac, p) {
    const s = ac.store.getState();
    const known = new Set(s.subjects.flatMap((x) => x.topics.map((t) => t.id)));
    if (!known.has(p.source) || !known.has(p.target)) throw new AdapterError("rejected_by_rules", "A topic of this link no longer exists.");
    if (s.topicLinks.some((l) => linkKey(l.source, l.target) === linkKey(p.source, p.target))) return { status: "already_there" };
    s.addTopicLink(p.source, p.target, p.relation);
    return { status: "written" };
  },
  holds(p, state) {
    const link = recordFor(state as RecordSource, `link:${linkKey(p.source, p.target)}`) as { source: string; target: string; relation?: string } | undefined;
    return Boolean(link && link.source === p.source && link.target === p.target && (link.relation ?? "related") === p.relation);
  },
  touches: (p) => [{ recordKey: `link:${linkKey(p.source, p.target)}`, keys: "new" }],
  // addTopicLink stamps createdOn from the device's clock.
  stampsDeviceDay: () => true,
  check(p) {
    const x = p as Partial<ParamsOf<"graph.link.create">>;
    return new Checks().ok(isId(x.source) && isId(x.target), "topics").ok(x.source !== x.target, "self").ok((LINK_RELATIONS as readonly string[]).includes(x.relation ?? ""), "relation").problems;
  },
};

export type { ModuleData, WorkItem };
