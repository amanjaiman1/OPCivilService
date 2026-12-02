import type { Review, ReviewQuestionKey } from "@/lib/types";
import { findReview, isCompleted, legacyListsOf, measurePeriod, recentPeriods, REVIEW_QUESTIONS, answersOf, type PerformanceData } from "@/lib/performance";
import { ECHO_ALIAS_LIMIT } from "@/lib/echo-account";
import { AdapterError } from "../actions/adapters";
import { stableId } from "../hash";
import { nameTokens } from "../language/tokens";
import { MAX_ALIAS_WORDS } from "../personalization";
import { blankItem } from "../agents/work";
import type { EntityKind, ParamsOf } from "../types";
import type { ModuleHandler } from "./handler";
import { Checks, echoRecordId, field, isDay, isId, isObj, isText, recordValue, shownText } from "./kit";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — Performance Review answers and personal words
   An answer goes into the review of the period said, as the review
   editor saves a draft: the draft's answers, the older lists kept in
   step (legacyListsOf), the period's live figures, through
   upsertReview. A completed review is never changed: its figures and
   words are the record of that period. A personal alias ("Laxmi
   means my Laxmikanth") is kept in the account's own profile through
   confirmEchoAlias, so it follows the person to every device and is
   never used for anyone else.
   ════════════════════════════════════════════════════════════════ */

const ANSWER_MAX = 4000;
const KEYS = REVIEW_QUESTIONS.map((q) => q.key);

/** The review period said: this week's or last week's, this month's or last month's, this year's or last year's. */
export function reviewPeriod(type: "Weekly" | "Monthly" | "Yearly", offset: 0 | -1, today: string) {
  return recentPeriods(type, today, 2)[offset === 0 ? 0 : 1];
}

const lines = (t: string | undefined) => (t ?? "").split(/\n+/).map((x) => x.trim()).filter(Boolean);

export const reviewAnswer: ModuleHandler<"review.answer.record"> = {
  action: "review.answer.record",
  module: "reviews",
  fields: ["reviews.review.answers", "reviews.review.period", "reviews.review.status"],
  writer: "upsertReview (the review editor's draft save: answers, legacyListsOf, the period's live figures)",
  order: 6,
  reconcile(change, data, virtual, request) {
    const item = blankItem(change);
    item.action = "review.answer.record";
    item.operation = "append";
    const key = data.key as ReviewQuestionKey | null;
    if (!key || !data.text) {
      if (!key && !item.reasons.length) item.reasons.push("missing_target");
      return item;
    }
    if (!KEYS.includes(key)) {
      item.state = "invalid";
      item.reasons.push("unsupported_value");
      return item;
    }
    const ctx = virtual.ctx;
    const period = reviewPeriod(data.periodType, data.offset, ctx.today);
    const existing = findReview(ctx.records.reviews, period);
    const question = REVIEW_QUESTIONS.find((q) => q.key === key)!;
    const text = data.text.trim();
    const id = existing?.id ?? echoRecordId("rev", request, change);
    item.recordKey = item.writeGroup = `review:${id}`;
    item.scopes = [`review:${period.key}|${key}`];
    const before = existing ? answersOf(existing)[key] : undefined;
    item.existing = before ? shownText(before) : null;
    if (existing && isCompleted(existing)) {
      item.state = "invalid";
      item.reasons.push("review_completed");
      return item;
    }
    if (lines(before).includes(text)) {
      item.state = "noop";
      item.reasons.push("already_recorded");
      item.proposed = item.existing;
      return item;
    }
    // A line of its own in the answer, as the editor's lists read it.
    const after = before?.trim() ? `${before.trim()}\n${text}` : text;
    if (after.length > ANSWER_MAX) {
      item.state = "invalid";
      item.reasons.push("text_too_long");
      return item;
    }
    if (existing) item.warnings.push("existing_review_draft");
    if (before?.trim()) item.warnings.push("appends_to_existing_text");
    item.proposed = recordValue(`${period.type} review, ${period.label}`, [
      field("reviews.review.answers", question.label, after, before ? "existing" : "said"),
      field("reviews.review.answers", "Review", existing ? "The draft you started" : "A new draft", existing ? "existing" : "derived"),
    ]);
    const answers = { ...(existing ? answersOf(existing) : {}), [key]: after };
    const review: Review = {
      ...(existing ?? {}),
      id,
      type: period.type,
      periodLabel: period.label,
      startDate: period.startDate,
      endDate: period.endDate,
      status: "draft",
      answers,
      ...legacyListsOf(answers),
    };
    item.params = { action: "review.answer.record", review, key, text: after, isNew: !existing };
    return item;
  },
  apply(ac, p) {
    const s = ac.store.getState();
    const period = { type: p.review.type, key: "", label: p.review.periodLabel, startDate: p.review.startDate, endDate: p.review.endDate };
    const current = findReview(s.reviews, period);
    if (current && current.id !== p.review.id) throw new AdapterError("rejected_by_rules", "Another review for this period was started.");
    if (current && isCompleted(current)) throw new AdapterError("rejected_by_rules", "This review was completed.");
    if (current && (current.answers?.[p.key as ReviewQuestionKey] ?? "") === p.text) return { status: "already_there" };
    if (p.isNew && current) throw new AdapterError("rejected_by_rules", "A review for this period appeared.");
    // As the editor's draft save: the period's figures as they are now, which stay live in a draft.
    const live = measurePeriod(s as unknown as PerformanceData, period, ac.today, ac.now);
    s.upsertReview({ ...p.review, totalHours: live.studyHours, mocksTaken: live.mocks.taken });
    return { status: "written" };
  },
  holds(p, state) {
    const r = state.reviews?.find((x) => x.id === p.review.id);
    return Boolean(r && r.status === "draft" && r.answers?.[p.key as ReviewQuestionKey] === p.text && r.startDate === p.review.startDate && r.type === p.review.type);
  },
  touches: (p) => [{ recordKey: `review:${p.review.id}`, keys: p.isNew ? "new" : ["answers", "wins", "struggles", "lessons", "nextFocus", "status", "totalHours", "mocksTaken", "updatedAt"] }],
  check(p) {
    const x = p as Partial<ParamsOf<"review.answer.record">>;
    const r = x.review as Partial<Review> | undefined;
    return new Checks()
      .ok(isObj(r) && isId(r.id) && ["Weekly", "Monthly", "Yearly"].includes(r.type as string) && isDay(r.startDate) && isDay(r.endDate), "review")
      .ok(r?.status === "draft", "draft")
      .ok(KEYS.includes(x.key as ReviewQuestionKey), "key")
      .ok(isText(x.text, ANSWER_MAX), "text")
      .ok(typeof x.isNew === "boolean", "is_new").problems;
  },
};

/* ── personal words ────────────────────────────────────────── */

const ALIAS_KINDS: EntityKind[] = ["subject", "topic", "book", "habit", "goal"];

/** One id per phrase and kind, so the same alias confirmed on two devices is one alias. */
export function aliasIdOf(accountId: string, phrase: string[], kind: EntityKind): string {
  return stableId("al", { accountId, phrase: phrase.join(" "), kind });
}

export const aliasSet: ModuleHandler<"personal.alias.set"> = {
  action: "personal.alias.set",
  module: "profile",
  fields: ["profile.echo.aliases"],
  writer: "confirmEchoAlias (profile.echo.aliases)",
  order: 8,
  reconcile(change, data, virtual, request) {
    const item = blankItem(change);
    item.action = "personal.alias.set";
    item.operation = "create";
    if (!data.phrase || !data.recordId || !data.kind || item.reasons.length) {
      if (data.phrase && !data.recordId && !item.reasons.length) item.reasons.push("alias_target_missing");
      return item;
    }
    const ctx = virtual.ctx;
    const phrase = nameTokens(data.phrase);
    const target = ctx.entities(data.kind).find((e) => e.id === data.recordId);
    if (!ALIAS_KINDS.includes(data.kind) || !target) {
      item.state = "invalid";
      item.reasons.push("alias_target_missing");
      return item;
    }
    const aliasId = aliasIdOf(request.scope.accountId, phrase, data.kind);
    item.recordKey = item.writeGroup = `alias:${aliasId}`;
    item.scopes = [`alias:${data.kind}:${phrase.join(" ")}`];
    item.proposed = recordValue(`"${data.phrase}"`, [field("profile.echo.aliases", "Means", target.label, "existing"), field("profile.echo.aliases", "Kept for", "This account only, on every device it signs in to", "derived")]);
    if (!phrase.length || phrase.length > MAX_ALIAS_WORDS) {
      item.state = "invalid";
      item.reasons.push("value_out_of_range");
      return item;
    }
    // The words are another record's own name: they already mean that one.
    const named = ctx.entities(data.kind).find((e) => e.id !== target.id && e.names.some((n) => n.join(" ") === phrase.join(" ")));
    if (named) {
      item.state = "conflicting";
      item.reasons.push("name_taken");
      return item;
    }
    const same = ctx.personal.find((a) => a.kind === data.kind && a.phrase.join(" ") === phrase.join(" "));
    if (same) {
      item.existing = recordValue(`"${data.phrase}"`, [field("profile.echo.aliases", "Means", ctx.entities(same.kind).find((e) => e.id === same.recordId)?.label ?? same.recordId, "existing")]);
      if (same.recordId === target.id) {
        item.state = "noop";
        item.reasons.push("already_recorded");
        return item;
      }
      item.operation = "replace";
    }
    if (!same && ctx.personal.length >= ECHO_ALIAS_LIMIT) {
      item.state = "invalid";
      item.reasons.push("alias_limit_reached");
      return item;
    }
    item.params = { action: "personal.alias.set", phrase, kind: data.kind, recordId: target.id, aliasId };
    return item;
  },
  apply(ac, p) {
    const s = ac.store.getState();
    const there = s.profile.echo?.aliases?.find((a) => a.id === p.aliasId);
    if (there && there.recordId === p.recordId) return { status: "already_there" };
    if (!s.confirmEchoAlias({ id: p.aliasId, phrase: p.phrase.join(" "), kind: p.kind, recordId: p.recordId, at: ac.now })) throw new AdapterError("rejected_by_rules", "This account keeps as many personal words as it may.");
    return { status: "written" };
  },
  holds(p, state) {
    const a = state.profile?.echo?.aliases?.find((x) => x.id === p.aliasId) as { phrase?: string; kind?: string; recordId?: string } | undefined;
    return Boolean(a && a.phrase === p.phrase.join(" ") && a.kind === p.kind && a.recordId === p.recordId);
  },
  touches: (p) => [{ recordKey: `alias:${p.aliasId}`, keys: ["phrase", "kind", "recordId", "at"] }],
  check(p) {
    const x = p as Partial<ParamsOf<"personal.alias.set">>;
    return new Checks()
      .ok(Array.isArray(x.phrase) && x.phrase.length >= 1 && x.phrase.length <= MAX_ALIAS_WORDS && x.phrase.every((w) => isText(w, 40)), "phrase")
      .ok(ALIAS_KINDS.includes(x.kind as EntityKind), "kind")
      .ok(isId(x.recordId) && isId(x.aliasId), "ids").problems;
  },
};
