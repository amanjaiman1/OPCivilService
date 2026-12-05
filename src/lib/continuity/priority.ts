import type { PlanItem, RoadmapPlan } from "../types";
import { carryRecommendation, coachWeeks, goalRecommendation, type Recommendation as CoachRecommendation } from "../coach";
import { nextActivity } from "../horizon";
import { formatDate, round } from "../utils";
import { hashText } from "./fingerprint";
import { withDecisions } from "./lifecycle";
import {
  continuation,
  dayKey,
  dayWords,
  goalProgress,
  lastRecorded,
  memo,
  revisionPlannedAs,
  revisionWorkload,
  roadmapCommitments,
  type Commitment,
  type DueRevision,
} from "./selectors";
import type { ContextSnapshot, EchoAction, EvidenceRef, Recommendation } from "./types";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — the priority engine
   What to do next, chosen by rules a student could check by hand, in
   five classes. A class always comes before the next one, so optional
   work can't push a fixed commitment aside:

     1  due revisions and explicit deadlines: the revision schedule's
        due and overdue topics; planned work dated today or earlier;
        a goal whose deadline is today
     2  committed work still open: last week's activities left open
        (the Study Coach's rule), the week's next open activity (the
        Roadmap's own rule)
     3  measurable goal gaps: goals behind their pace or at risk (the
        Study Coach's rule, on the Goals Engine's figures)
     4  continuing what was being learnt: the subject of the last day
        recorded, and the topic in progress or next in its list
     5  a useful first step, only when 1–4 have nothing

   Within a class: the earlier date first (the longest overdue first),
   then the plan's own priority, then its order, then the id, so the
   same records always give the same order. There are no scores.

   One activity is one recommendation: a revision planned on the Roadmap
   in so many words is shown once, with both pieces of evidence, and
   the plan's date is said when it disagrees with the schedule.
   ════════════════════════════════════════════════════════════════ */

export interface Priorities {
  /** Classes 1–4, most pressing first, with the student's decisions applied. */
  ranked: Recommendation[];
  /** Class 5, when the records don't yet say enough. */
  firstSteps: Recommendation[];
  /** Put away by the student while their evidence is unchanged. */
  hidden: Recommendation[];
}

const PRIORITY_RANK = { High: 0, Medium: 1, Low: 2 } as const;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function minutes(ctx: ContextSnapshot, fallback: number): number {
  return ctx.availability?.minutes ?? fallback;
}

function focusAction(ctx: ContextSnapshot, id: string, label: string, subjectId: string | null, topicId: string | null, objective: string, fallbackMinutes: number): EchoAction | null {
  if (!ctx.features.focus) return null;
  const m = minutes(ctx, fallbackMinutes);
  return { id, label: `${label}, ${m} min`, kind: "focus", focus: { subjectId, topicId, minutes: m, objective } };
}

const present = <T,>(xs: (T | null | undefined | false)[]): T[] => xs.filter(Boolean) as T[];

/* ── class 1: revision ─────────────────────────────────────── */

function revisionRecommendation(ctx: ContextSnapshot, due: DueRevision[], planned: Map<string, Commitment>): Recommendation | null {
  if (!due.length) return null;
  const first = due[0];
  const overdue = due.filter((d) => d.bucket === "overdue").length;
  const today = due.length - overdue;
  const title =
    due.length === 1 ? `Revise ${first.topic}` : overdue && today ? `Revise ${due.length} topics: ${overdue} overdue, ${today} due today` : overdue ? `Revise ${due.length} overdue topics` : `Revise ${due.length} topics due today`;
  const last = lastRecorded(ctx).last;
  const completedYesterday = (d: DueRevision) => d.bucket === "dueToday" && last?.relation === "yesterday" && last.completed.some((c) => c.topicId && c.topicId === d.topicId);
  const fresh = due.find(completedYesterday);
  const reason =
    fresh === first
      ? `You completed ${due.length === 1 ? "it" : first.topic} yesterday, and its first revision is due today.`
      : (first.bucket === "overdue" ? `${first.topic} has waited longest: due ${formatDate(first.item.nextDue)}, ${plural(first.overdueDays, "day")} ago.` : `Your revision schedule has ${first.topic} due today.`) +
        (fresh ? ` ${fresh.topic}, completed yesterday, has its first revision today.` : "");
  const evidence: EvidenceRef[] = due.slice(0, 6).map((d) => ({
    source: { collection: "revisions", id: d.item.id },
    entity: d.topicId ? { kind: "topic", id: d.topicId, label: d.topic } : { kind: "revision", id: d.item.id, label: d.topic },
    date: d.item.nextDue,
    basis: d.bucket === "overdue" ? `Revision Tracker: due ${formatDate(d.item.nextDue)} (${d.subjectName})` : `Revision Tracker: due today (${d.subjectName})`,
    provenance: ctx.sync.provenance,
    current: true,
    href: "/revision",
  }));
  let conflict: string | undefined;
  for (const d of due) {
    const c = planned.get(d.item.id);
    if (!c) continue;
    evidence.push({
      source: { collection: "plans", id: c.plan.id },
      entity: { kind: "planItem", id: c.item.id, label: c.item.title },
      ...(c.item.targetDate ? { date: c.item.targetDate } : {}),
      basis: c.item.targetDate ? `Roadmap: “${c.item.title}”, planned for ${formatDate(c.item.targetDate)}` : `Roadmap: “${c.item.title}”, on this week's plan`,
      provenance: ctx.sync.provenance,
      current: true,
      href: `/roadmap?plan=${c.plan.id}&item=${c.item.id}`,
    });
    if (!conflict && c.item.targetDate && c.item.targetDate > ctx.day.today) {
      conflict = `You planned “${c.item.title}” for ${formatDate(c.item.targetDate)} on your Roadmap, but your revision schedule has ${d.topic} due ${d.bucket === "overdue" ? `since ${formatDate(d.item.nextDue)}` : "today"}.`;
    }
  }
  return {
    id: "echo:revision:due",
    fingerprint: hashText(due.map((d) => `${d.item.id}:${d.bucket}`).sort().join(",")),
    class: 1,
    kind: "revision",
    title,
    reason,
    actions: present<EchoAction>([
      focusAction(ctx, "revision-focus", `Prepare Focus: revise ${first.topic}`, first.subjectId, first.topicId, `Revise ${first.topic}`, 25),
      { id: "revision-view", label: "View revision", kind: "link", href: "/revision" },
      { id: "revision-record", label: `Record a revision of ${first.topic}`, kind: "compose", text: `I revised ${first.topic} today` },
    ]),
    evidence,
    order: { date: first.item.nextDue, overdueDays: first.overdueDays },
    ...(conflict ? { conflict } : {}),
    subjectId: first.subjectId,
    topicIds: present(due.map((d) => d.topicId)),
  };
}

/* ── classes 1 and 2: the Roadmap ──────────────────────────── */

function planHref(plan: RoadmapPlan, item: PlanItem) {
  return `/roadmap?plan=${plan.id}&item=${item.id}`;
}

function plannedRecommendation(ctx: ContextSnapshot, c: Commitment, why?: string): Recommendation {
  const { plan, item } = c;
  const kind = item.kind === "milestone" ? "Milestone" : "Activity";
  const reason =
    why ??
    (c.due === "today"
      ? `${kind} planned on your Roadmap for today.`
      : c.due === "overdue"
        ? `${kind} planned for ${formatDate(item.targetDate!)} and still open.`
        : "On this week's plan and still open.");
  return {
    id: `echo:planned:${plan.id}:${item.id}`,
    fingerprint: hashText(`${item.status}|${item.targetDate ?? ""}|${c.due}|${item.priority ?? ""}`),
    class: c.due === "overdue" || c.due === "today" ? 1 : 2,
    kind: "planned",
    title: item.title,
    reason,
    actions: present<EchoAction>([
      item.subjectId ? focusAction(ctx, "planned-focus", "Prepare Focus", item.subjectId, null, item.title, 45) : null,
      { id: "planned-open", label: "Open on the Roadmap", kind: "link", href: planHref(plan, item) },
    ]),
    evidence: [
      {
        source: { collection: "plans", id: plan.id },
        entity: { kind: "planItem", id: item.id, label: item.title },
        ...(item.targetDate ? { date: item.targetDate } : {}),
        basis: `Roadmap: ${item.status === "inProgress" ? "in progress" : "not started"}${item.targetDate ? `, planned for ${formatDate(item.targetDate)}` : ", no date set"}${item.priority ? `, ${item.priority} priority` : ""}`,
        provenance: ctx.sync.provenance,
        current: true,
        href: planHref(plan, item),
      },
    ],
    order: { ...(item.targetDate ? { date: item.targetDate } : {}), priority: item.priority ?? "Medium", position: c.position },
    ...(item.subjectId ? { subjectId: item.subjectId } : {}),
    planItem: { planId: plan.id, itemId: item.id },
  };
}

/** A Study Coach recommendation, carried with its own id and evidence key, so a decision holds on both. */
function fromCoach(ctx: ContextSnapshot, rec: CoachRecommendation, cls: 1 | 2 | 3, kind: Recommendation["kind"], extra: Partial<Recommendation> = {}): Recommendation {
  return {
    id: rec.id,
    fingerprint: rec.fingerprint,
    class: cls,
    kind,
    title: rec.title,
    reason: rec.why,
    actions: [{ id: `${rec.id}:open`, label: rec.action.label, kind: "link", href: rec.action.href }],
    evidence: rec.evidence.map((e) => ({
      source: { collection: kind === "goal" ? "goals" : "plans", id: rec.id.split(":")[1] ?? rec.id },
      basis: e.text,
      ...(e.from && e.to ? { period: { start: e.from, end: e.to } } : {}),
      provenance: ctx.sync.provenance,
      current: true,
      ...(e.href ? { href: e.href } : {}),
    })),
    order: {},
    coach: true,
    ...extra,
  };
}

/* ── class 4: continuing ───────────────────────────────────── */

function continueRecommendation(ctx: ContextSnapshot): Recommendation | null {
  const { today, last } = lastRecorded(ctx);
  const day = today ?? last;
  const c = continuation(ctx, day);
  if (!c) return null;
  const hours = c.day.subjects.find((s) => s.id === c.subjectId)?.hours;
  const topic = c.topic;
  const verb = topic?.why === "inProgress" ? "Continue" : "Start";
  const reason = `${dayWords(c.day)} you studied ${c.subjectName}${hours ? ` for ${round(hours, 1)} h` : ""}.${topic ? (topic.why === "inProgress" ? ` ${topic.name} is in progress.` : ` Next in your ${c.subjectName} list: ${topic.name}.`) : ""}`;
  return {
    id: `echo:continue:${c.subjectId}`,
    fingerprint: hashText(`${c.day.date}|${topic?.id ?? ""}|${topic?.why ?? ""}`),
    class: 4,
    kind: "continue",
    title: `Continue ${c.subjectName}`,
    reason,
    actions: present<EchoAction>([
      // "Continue learning": a Focus session prepared on the topic to pick up (nothing starts by itself).
      focusAction(ctx, "continue-focus", `Continue learning: ${topic ? topic.name : c.subjectName}`, c.subjectId, topic?.id ?? null, topic ? `${verb} ${topic.name}` : `Continue ${c.subjectName}`, 45),
      { id: "continue-map", label: `See ${c.subjectName} in the Learning Map`, kind: "map", subjectId: c.subjectId },
      { id: "continue-record", label: `Record ${c.subjectName} study`, kind: "compose", text: `Today I studied ${c.subjectName} for ` },
    ]),
    evidence: c.day.evidence,
    order: { date: c.day.date },
    subjectId: c.subjectId,
    ...(topic ? { topicIds: [topic.id] } : {}),
  };
}

/* ── class 5: first steps ──────────────────────────────────── */

function firstSteps(ctx: ContextSnapshot): Recommendation[] {
  const r = ctx.records;
  const fp = hashText(`${r.subjects.length}|${r.journal.length}|${r.goals.length}`);
  const step = (id: string, title: string, reason: string, action: EchoAction, position: number): Recommendation => ({ id, fingerprint: fp, class: 5, kind: "firstStep", title, reason, actions: [action], evidence: [], order: { position } });
  const hasAnyRecord = r.journal.length + r.revisions.length + r.goals.length + r.plans.length > 0;
  if (!hasAnyRecord) {
    const subject = r.subjects[0]?.name ?? "Polity";
    return present([
      !r.subjects.length && ctx.features.subjects
        ? step("begin-subjects", "Set up your syllabus", "Add your subjects and their topics in Subject Progress. Echo then follows coverage and revision for each one.", { id: "begin-subjects", label: "Open Subject Progress", kind: "link", href: "/subjects" }, 0)
        : null,
      step("begin-record", "Tell Echo what you studied today", "It goes into your journal and your subject progress.", { id: "begin-record", label: "Try it", kind: "compose", text: `Today I studied ${subject} for two hours` }, 1),
      ctx.features.goals ? step("begin-goal", "Set your first goal", "Echo sets it up to track itself from what you record.", { id: "begin-goal", label: "Try it", kind: "compose", text: "I want to study 30 hours this week" }, 2) : null,
      step("begin-ask", "See what Echo can do", "Records, goals, habits, health, revision and questions about your progress.", { id: "discover", label: "Discover Echo", kind: "link", href: "#discover" }, 3),
    ]);
  }
  const recordedToday = lastRecorded(ctx).today;
  return recordedToday ? [] : [step("record-today", "Record today's activities", "Nothing is recorded for today yet.", { id: "record", label: "Start with what you studied", kind: "compose", text: "Today I studied " }, 0)];
}

/* ── putting it together ───────────────────────────────────── */

function compare(a: Recommendation, b: Recommendation): number {
  if (a.class !== b.class) return a.class - b.class;
  const ad = a.order.date ?? "9999-12-31";
  const bd = b.order.date ?? "9999-12-31";
  if (ad !== bd) return ad.localeCompare(bd);
  const ao = a.order.overdueDays ?? 0;
  const bo = b.order.overdueDays ?? 0;
  if (ao !== bo) return bo - ao;
  const ap = PRIORITY_RANK[a.order.priority ?? "Medium"];
  const bp = PRIORITY_RANK[b.order.priority ?? "Medium"];
  if (ap !== bp) return ap - bp;
  const apos = a.order.position ?? 0;
  const bpos = b.order.position ?? 0;
  if (apos !== bpos) return apos - bpos;
  return a.id.localeCompare(b.id);
}

function candidates(ctx: ContextSnapshot): Recommendation[] {
  if (ctx.phase === "loading") return [];
  const out: Recommendation[] = [];
  const work = revisionWorkload(ctx);
  const commitments = roadmapCommitments(ctx);

  // A revision the plan names in so many words is one activity: shown once, with both.
  const plannedRevision = new Map<string, Commitment>();
  const asRevision = new Set<string>();
  for (const c of commitments.open) {
    const d = revisionPlannedAs(c.item, work.due);
    if (d && !plannedRevision.has(d.item.id)) {
      plannedRevision.set(d.item.id, c);
      asRevision.add(c.item.id);
    }
  }
  const revision = revisionRecommendation(ctx, work.due, plannedRevision);
  if (revision) out.push(revision);

  const seen = new Set<string>();
  for (const c of commitments.dated) {
    if (asRevision.has(c.item.id) || seen.has(c.item.id)) continue;
    seen.add(c.item.id);
    out.push(plannedRecommendation(ctx, c));
  }
  // This week's next undated activity, chosen by the Roadmap's own rule (lib/horizon.ts): High priority first, then your order.
  const week = commitments.week;
  if (week) {
    const undated = { ...week, items: (week.items ?? []).filter((i) => !i.targetDate && !asRevision.has(i.id) && !seen.has(i.id)) };
    const next = nextActivity(ctx.records.plans, undated, ctx.day.today);
    const c = next ? commitments.open.find((x) => x.item.id === next.item.id) : undefined;
    if (next && c) {
      seen.add(c.item.id);
      out.push(plannedRecommendation(ctx, c, `On this week's plan and still open. ${next.why}`));
    }
  }

  if (ctx.features.roadmap && ctx.features.coach) {
    const carry = carryRecommendation(ctx.records.plans, coachWeeks(ctx.records.plans, ctx.day.today, ctx.records.profile.weekStart));
    if (carry) out.push(fromCoach(ctx, carry, 2, "carry", { order: { date: coachWeeks(ctx.records.plans, ctx.day.today, ctx.records.profile.weekStart).lastWeek.end } }));
  }

  for (const p of goalProgress(ctx)) {
    const rec = goalRecommendation(p.goal, p, ctx.day.today);
    if (!rec) continue;
    const dueToday = p.daysToDeadline === 0;
    out.push(
      fromCoach(ctx, rec, dueToday ? 1 : 3, "goal", {
        order: { ...(p.goal.deadline ? { date: p.goal.deadline } : {}), priority: p.goal.priority ?? "Medium" },
        evidence: [
          {
            source: { collection: "goals", id: p.goal.id },
            entity: { kind: "goal", id: p.goal.id, label: p.goal.title },
            ...(p.current != null ? { measure: { value: round(p.current, 1), unit: p.goal.unit || p.metric.unit } } : {}),
            period: { start: p.window.start, end: p.window.end },
            basis: `Short Term Goals: ${rec.evidence[0]?.text ?? ""} Measured as Short Term Goals measures it, from ${p.metric.source}.`.trim(),
            provenance: ctx.sync.provenance,
            current: true,
            ...(p.metric.privacy === "health" ? { permission: "health" as const } : {}),
            href: `/goals?goal=${p.goal.id}`,
          },
        ],
        // The Coach's own link, named for the goal: two goals' cards never offer the same words.
        actions: [{ id: `${rec.id}:open`, label: `Open “${p.goal.title}”`, kind: "link", href: rec.action.href }],
        ...(p.goal.linkedSubjectId ? { subjectId: p.goal.linkedSubjectId } : {}),
      }),
    );
  }

  const cont = continueRecommendation(ctx);
  if (cont) out.push(cont);
  return out;
}

/** The recommendations for this context, worked out once for the same records, day, permissions and features. */
export function prioritize(ctx: ContextSnapshot): Priorities {
  return memo("priorities", [ctx.records.journal, ctx.records.subjects, ctx.records.revisions, ctx.records.plans, ctx.records.goals, ctx.records.decisions, ctx.records.lifeLog, dayKey(ctx.day.today), keyOf(ctx)], () => {
    // While the records load there is nothing to say, not even a first step: a blank store isn't an empty account.
    if (ctx.phase === "loading") return { ranked: [], firstSteps: [], hidden: [] };
    const ranked = candidates(ctx).sort(compare);
    const { shown, hidden } = withDecisions(ranked, ctx.records.decisions);
    return { ranked: shown, firstSteps: shown.length ? [] : firstSteps(ctx), hidden };
  });
}

const keys = new Map<string, object>();
/** The rest of what the result depends on, as one stable key object. */
function keyOf(ctx: ContextSnapshot): object {
  const k = `${ctx.phase}|${ctx.versions.key}|${ctx.availability?.minutes ?? ""}|${ctx.sync.provenance}`;
  let o = keys.get(k);
  if (!o) {
    if (keys.size > 64) keys.clear();
    keys.set(k, (o = {}));
  }
  return o;
}
