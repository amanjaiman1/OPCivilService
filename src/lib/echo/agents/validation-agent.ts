import { checkSleep } from "@/lib/sleep";
import { MAX_DAY_STUDY_HOURS } from "@/lib/journal-draft";
import { inputDef } from "@/lib/life-entry";
import { applyJournalParams, applyLifeParams, dayMinutes, prepareJournal, prepareLife, representable } from "../actions/apply";
import { ACTIONS } from "../actions/registry";
import { fieldById } from "../registry";
import type { EchoOperation } from "../registry";
import type { ClarificationOption, EchoRequest, EntityResolution, ProposalState, ReasonCode } from "../types";
import type { VirtualState, WorkItem } from "./work";

/* ════════════════════════════════════════════════════════════════
   THE VALIDATION AGENT
   Decides whether a change may become a valid proposal. Every check is
   one the app already makes, run with the app's own code: the
   journal's (prepareJournalDraft: 24 hours a day, nothing in the
   future), the Life Dashboard's (entryFromDraft: each reading's range,
   whole numbers, a night's length), the Library's page count, the
   registry's allowlist. A value the store would silently round or
   clamp is refused instead, so what is approved is what is kept.
   ════════════════════════════════════════════════════════════════ */

const STATE_OF: Partial<Record<ReasonCode, ProposalState>> = {
  // invalid: fixing a word won't make these writable
  value_out_of_range: "invalid",
  value_not_representable: "invalid",
  date_in_future: "invalid",
  date_outside_plan: "invalid",
  day_total_exceeds_24h: "invalid",
  sleep_interval_invalid: "invalid",
  sleep_hours_exceed_time_in_bed: "invalid",
  exceeds_total_pages: "invalid",
  health_permission_required: "invalid",
  diary_permission_required: "invalid",
  diary_requires_explicit_request: "invalid",
  text_too_long: "invalid",
  field_not_registered: "invalid",
  field_not_writable: "invalid",
  operation_not_allowed: "invalid",
  unsupported_unit: "invalid",
  multiple_rows_for_subject: "invalid",
  correction_target_missing: "invalid",
  plan_item_not_completable: "invalid",
  entity_missing: "invalid",
  changed_since_plan: "invalid",
  habit_not_active: "invalid",
  measured_goal_not_writable: "invalid",
  automatic_habit_not_writable: "invalid",
  scope_mismatch: "invalid",
  derived_field_not_written: "invalid",
  // conflicting: two things said can't both be kept
  conflicting_values: "conflicting",
  correction_conflict: "conflicting",
  // ambiguous: one of the options shown will do
  ambiguous_entity: "ambiguous",
  fuzzy_match_needs_confirmation: "ambiguous",
  ambiguous_date: "ambiguous",
  ambiguous_add_or_set: "ambiguous",
  // needs_info: something wasn't said
  missing_subject: "needs_info",
  missing_duration: "needs_info",
  missing_value: "needs_info",
  missing_target: "needs_info",
  unknown_entity: "needs_info",
  unresolved_date: "needs_info",
  multiple_dates_in_clause: "needs_info",
  multiple_values_in_clause: "needs_info",
  duration_split_unknown: "needs_info",
  ambiguous_unit: "needs_info",
  revision_not_due: "needs_info",
  // duplicate and noop: nothing to write
  duplicate_in_request: "duplicate",
  already_recorded: "noop",
  already_completed: "noop",
  // Phase 03: what a new record or a change needs
  missing_name: "needs_info",
  missing_category: "needs_info",
  missing_paper: "needs_info",
  missing_metric: "needs_info",
  missing_pages: "needs_info",
  missing_questions: "needs_info",
  missing_section_counts: "needs_info",
  missing_period: "needs_info",
  missing_relation_target: "needs_info",
  missing_mock_type: "needs_info",
  missing_max_marks: "needs_info",
  mains_sections_unsupported: "needs_info",
  alias_target_missing: "needs_info",
  ambiguous_mock_type: "ambiguous",
  close_match_exists: "ambiguous",
  several_plans_for_period: "ambiguous",
  score_contradicts_marking: "conflicting",
  sections_contradict_total: "conflicting",
  counts_contradict_questions: "conflicting",
  already_exists: "noop",
  link_exists: "noop",
  plan_period_taken: "noop",
  no_plan_for_period: "invalid",
  not_queued_for_revision: "invalid",
  plan_archived: "invalid",
  deadline_in_past: "invalid",
  target_date_in_past: "invalid",
  review_completed: "invalid",
  alias_limit_reached: "invalid",
  not_a_topic: "invalid",
  item_carried_forward: "invalid",
  unsupported_value: "invalid",
  self_link: "invalid",
  relation_unsupported: "invalid",
  name_taken: "invalid",
};

const PRECEDENCE: ProposalState[] = ["invalid", "conflicting", "ambiguous", "needs_info", "duplicate", "noop", "valid"];

export function stateOf(reasons: ReasonCode[], hint: ProposalState | null): ProposalState {
  let best: ProposalState = hint ?? "valid";
  for (const r of reasons) {
    const s = STATE_OF[r];
    if (s && PRECEDENCE.indexOf(s) < PRECEDENCE.indexOf(best)) best = s;
  }
  return best;
}

function entityOptions(key: string, rs: EntityResolution[]): ClarificationOption[] {
  const out: ClarificationOption[] = [];
  for (const r of rs) {
    if (r.status === "resolved") continue;
    for (const c of r.candidates) out.push({ id: `${key}:${r.role}:${c.id}`, label: c.label, choice: { kind: "entity", role: r.role, id: c.id } });
  }
  return out;
}

const MODE_OPERATION: Record<string, EchoOperation> = { add: "add", set: "set", unspecified: "unspecified", mark: "mark", correct: "correct", append: "append" };

export function validate(item: WorkItem, virtual: VirtualState, request: EchoRequest): WorkItem {
  const { change } = item;
  const reasons = new Set<ReasonCode>(item.reasons);
  const warnings = new Set(item.warnings);
  const options = [...item.options];
  const ctx = virtual.ctx;
  const field = fieldById(change.fieldId);

  // ── the registry and the allowlist ──────────────────────────
  if (!field) reasons.add("field_not_registered");
  else {
    if (!field.echo.interpretation || !field.echo.adapter) reasons.add("field_not_writable");
    if (field.writability === "derived" || field.writability === "system" || field.writability === "legacy") reasons.add("derived_field_not_written");
    // A field may be written by more than one action (a check-in is set by one and taken back by another).
    if (item.action && field.echo.actions.length && !field.echo.actions.includes(item.action)) reasons.add("operation_not_allowed");
    if (item.action && !ACTIONS[item.action]?.fields.includes(field.id)) reasons.add("operation_not_allowed");
    const op = MODE_OPERATION[change.mode];
    const effective = op === "unspecified" && !field.echo.operations.includes("unspecified") ? "set" : op;
    if (!field.echo.operations.includes(effective)) reasons.add("operation_not_allowed");
    // ── permissions ───────────────────────────────────────────
    if (field.privacy === "health" && !request.permissions.health) reasons.add("health_permission_required");
    // Anything written to a Life Dashboard day (a note too) is written with the day's readings, which need the permission.
    if (item.action === "life.day.apply" && !request.permissions.health) reasons.add("health_permission_required");
    if (field.privacy === "private") {
      if (!request.permissions.diary) reasons.add("diary_permission_required");
      if (change.intent !== "diary.write") reasons.add("diary_requires_explicit_request");
    }
  }

  // ── the date ────────────────────────────────────────────────
  const d = change.date;
  if (d?.kind === "ambiguous") {
    for (const c of d.candidates) options.push({ id: `${change.key}:date:${c}`, label: c, choice: { kind: "date", date: c } });
  }
  if (d?.kind === "date" && d.date > ctx.today && (field?.dateSemantics !== "none" || d.evidence !== "default_today")) reasons.add("date_in_future");

  // ── the records named ───────────────────────────────────────
  options.push(...entityOptions(change.key, change.entities));

  // ── the value, on the record as it would be ─────────────────
  const p = item.params;
  if (p && !reasons.has("date_in_future")) {
    switch (p.action) {
      case "journal.day.apply": {
        if (p.studyMinutes && !(p.studyMinutes.minutes > 0)) reasons.add("value_out_of_range");
        if (p.studyRows && p.studyRows.rows.some((r) => !(r.hours > 0) || r.hours > MAX_DAY_STUDY_HOURS)) reasons.add("value_out_of_range");
        if (p.rating && (!Number.isInteger(p.rating.value) || p.rating.value < 1 || p.rating.value > 5)) reasons.add(Number.isInteger(p.rating.value) ? "value_out_of_range" : "value_not_representable");
        const draft = applyJournalParams(virtual.journalDraft(p.date), p);
        if (dayMinutes(draft) > MAX_DAY_STUDY_HOURS * 60 + 1e-6) reasons.add("day_total_exceeds_24h");
        else {
          const prepared = prepareJournal(draft, ctx.today, { journal: ctx.records.journal, lifeLog: ctx.records.lifeLog });
          if (prepared.error) reasons.add(p.date > ctx.today ? "date_in_future" : "day_total_exceeds_24h");
        }
        break;
      }
      case "life.day.apply": {
        if (p.key && p.value !== undefined && !representable(p.key, p.value)) reasons.add("value_not_representable");
        const draft = applyLifeParams(virtual.lifeDraft(p.date), p);
        const { errors } = prepareLife(draft, ctx.today, virtual.lifeStored(p.date), ctx.timeZone);
        if (errors.date) reasons.add("date_in_future");
        if (p.key && errors[p.key]) reasons.add("value_out_of_range");
        if (errors.sleepQuality) reasons.add("value_out_of_range");
        if (errors.sleepTimes) reasons.add("sleep_interval_invalid");
        if (errors.sleepHours) {
          // Out of the form's range, or longer than the time in bed: two different problems.
          const h = p.night?.hoursMinutes;
          const inRange = h != null && h >= inputDef("sleepHours").min * 60 && h <= inputDef("sleepHours").max * 60;
          reasons.add(inRange ? "sleep_hours_exceed_time_in_bed" : "value_out_of_range");
        }
        // Anything else on the day that can't be saved blocks the save, as it does in the form.
        if (Object.keys(errors).some((k) => k !== p.key && !["date", "sleepQuality", "sleepTimes", "sleepHours"].includes(k))) reasons.add("value_out_of_range");
        if (p.night && draft.bedtime && draft.wakeTime) {
          const check = checkSleep(p.date, draft.bedtime, draft.wakeTime, ctx.timeZone);
          if (check.ok && check.level === "short") warnings.add("sleep_short");
          if (check.ok && check.level === "long") warnings.add("sleep_long");
        }
        break;
      }
      case "goal.reading.log":
        if (!(p.value >= 0)) reasons.add("value_out_of_range");
        else if (Math.abs(Math.round(p.value * 100) / 100 - p.value) > 1e-9) reasons.add("value_not_representable");
        break;
      case "book.progress.set": {
        const book = ctx.records.books.find((b) => b.id === p.bookId);
        if (!Number.isInteger(p.page)) reasons.add("value_not_representable");
        else if (p.page < 0) reasons.add("value_out_of_range");
        else if (book && p.page > book.totalPages) reasons.add("exceeds_total_pages");
        break;
      }
      case "diary.entry.create":
        if (p.content.length > (field?.constraints.maxLength ?? 4000)) reasons.add("text_too_long");
        break;
      default:
        break;
    }
  }

  // A change Echo couldn't turn into a write is never ready: valid means there's something exact to apply.
  if (stateOf([...reasons], item.state) === "valid" && !item.params) reasons.add("interpretation_invalid");
  const all = [...reasons];
  const state = stateOf(all, item.state);
  return {
    ...item,
    state,
    reasons: all,
    warnings: [...warnings],
    options: state === "valid" ? [] : dedupeOptions(options),
    params: state === "valid" ? item.params : null,
  };
}

function dedupeOptions(options: ClarificationOption[]): ClarificationOption[] {
  const seen = new Set<string>();
  return options.filter((o) => (seen.has(o.id) ? false : (seen.add(o.id), true)));
}
