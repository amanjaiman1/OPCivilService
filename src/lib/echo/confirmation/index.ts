import { ECHO_LIMITS } from "../config";
import { formatValue } from "../format";
import { fieldById } from "../registry";
import type { ActionProposal, ActionType, ClarificationOption, DownstreamCode, EchoResult, EntityRole, ModuleId, NoticeCode, ProposalState, ReasonCode, RecordField, RecordOperation, WarningCode } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the confirmation contract (echo.confirmation/1)
   Everything a confirmation screen needs, and nothing it must work
   out itself: each proposed change in the person's words (the record,
   the field, before and after, where each value came from), why
   something can't be recorded yet and the choices that would settle it,
   what Echo noticed but won't write, what wasn't understood, and which
   changes can be approved together. Every proposal needs an explicit
   yes; nothing here approves anything. Diary text never appears: the
   diary's proposals carry only their length.
   ════════════════════════════════════════════════════════════════ */

export const ECHO_CONFIRMATION_PROTOCOL = "echo.confirmation/1" as const;

/** What each reason means to the person. The record is exhaustive: a new code fails the build until it has a text. */
export const REASON_TEXT: Readonly<Record<ReasonCode, string>> = {
  invalid_request: "The request couldn't be read.",
  interpretation_invalid: "What was heard couldn't be read safely.",
  input_empty: "Nothing was said.",
  input_too_long: "That's too long to record at once. Say it in parts.",
  too_many_clauses: "That's a lot at once. Say it in two goes.",
  too_many_proposals: "That would change too many records at once. Say it in parts.",
  no_recordable_information: "Nothing here could be recorded.",
  question_not_a_record: "That's a question, not something to record.",
  intention_not_a_record: "That sounds like something you plan to do, so nothing is recorded as done. To aim for it, say “Set a goal to …” with an amount, or add it to your Roadmap.",
  topic_not_in_syllabus: "That topic isn't in the subject yet. Add it and mark it completed?",
  negated_statement: "That says what didn't happen, so nothing is recorded.",
  ambiguous_unit: "The unit isn't clear. Say it with the unit (hours, pages, km...).",
  unsupported_unit: "That unit isn't one this field keeps.",
  ambiguous_date: "Which day was it?",
  unresolved_date: "The day couldn't be worked out.",
  multiple_dates_in_clause: "More than one day was said for one thing.",
  destructive_operation_unsupported: "Echo never deletes or clears records.",
  bulk_operation_unsupported: "Echo changes one thing at a time, never everything at once.",
  operation_unsupported_in_phase: "That kind of change isn't something Echo does yet.",
  module_unsupported_in_phase: "That part of the app isn't something Echo records yet.",
  account_reference_refused: "Echo only ever works with your own account.",
  embedded_instruction_ignored: "Instructions inside what was said are ignored.",
  unknown_entity: "That doesn't match anything in your records.",
  ambiguous_entity: "That could be more than one of your records. Which one?",
  fuzzy_match_needs_confirmation: "That's close to one of your records. Is it this one?",
  missing_subject: "Which subject?",
  missing_duration: "For how long?",
  missing_value: "How much, or what exactly?",
  missing_target: "Which record is this about?",
  multiple_values_in_clause: "More than one amount was said for one thing.",
  duration_split_unknown: "How was the time split between them?",
  derived_field_not_written: "The app works this out by itself, so Echo doesn't write it.",
  ambiguous_add_or_set: "Add to what's there, or make it the total?",
  already_recorded: "That's already recorded.",
  duplicate_in_request: "That was said twice; it's recorded once.",
  conflicting_values: "Two different values were said for the same thing.",
  multiple_rows_for_subject: "That day has several rows for this subject; change them in the journal.",
  correction_target_missing: "There's nothing recorded to correct.",
  correction_conflict: "Both subjects already have time that day; change it in the journal.",
  revision_not_due: "That topic isn't due for revision yet.",
  already_completed: "That's already completed.",
  field_not_registered: "Echo can't change this kind of record yet. Edit it on its own page.",
  field_not_writable: "Echo can't change this part of your records. Edit it on its own page.",
  operation_not_allowed: "Echo can't make that kind of change to this record.",
  value_out_of_range: "That value is outside what the app accepts.",
  value_not_representable: "That value can't be stored exactly as said.",
  date_in_future: "That day hasn't happened yet.",
  date_outside_plan: "That day is outside the plan's dates.",
  day_total_exceeds_24h: "That would make more than 24 hours of study in a day.",
  sleep_interval_invalid: "Those sleep times don't make a night.",
  sleep_hours_exceed_time_in_bed: "That's more sleep than the time in bed.",
  exceeds_total_pages: "That's past the book's last page.",
  entity_missing: "That record no longer exists.",
  scope_mismatch: "This was prepared for another account or another sign-in, so it wasn't saved.",
  health_permission_required: "Health readings need your permission to be read and written.",
  diary_permission_required: "Writing to the diary needs your permission.",
  diary_requires_explicit_request: "The diary is only written when you ask for a diary entry.",
  text_too_long: "That's longer than this field keeps.",
  plan_item_not_completable: "That item can't be completed from here (deferred or carried forward).",
  measured_goal_not_writable: "That goal measures itself from your records.",
  automatic_habit_not_writable: "That habit fills in from your records by itself.",
  habit_not_active: "That habit is paused, archived or hadn't started then.",
  missing_name: "What should it be called?",
  missing_category: "Which category?",
  missing_paper: "Which paper is it for?",
  missing_metric: "How should it be measured?",
  missing_pages: "How many pages does it have?",
  missing_questions: "How many questions did the section have?",
  missing_mock_type: "Which kind of paper was it?",
  ambiguous_mock_type: "Prelims GS or CSAT?",
  missing_max_marks: "Out of how many marks?",
  mains_sections_unsupported: "Mains sections are marked by hand in the mock composer; keep the total?",
  not_queued_for_revision: "That topic isn't on your revision queue.",
  missing_section_counts: "The section's counts weren't all said.",
  missing_period: "For which period, or how often?",
  missing_relation_target: "Link it to what?",
  already_exists: "That already exists.",
  close_match_exists: "Something very like it already exists. The same, or a new one?",
  no_record_to_attach_to: "There's no record earlier in what you said for this to go into.",
  no_plan_for_period: "There's no plan for that period yet. Create the plan first.",
  several_plans_for_period: "More than one plan covers that period. Which one?",
  plan_period_taken: "That period already has a plan.",
  plan_archived: "That plan is archived.",
  score_contradicts_marking: "The score doesn't agree with the counts said under the paper's marking.",
  sections_contradict_total: "The sections don't add up to the total said. Which should be kept?",
  counts_contradict_questions: "Those counts don't add up.",
  mock_counts_need_section: "Answer counts are kept per section in the mock composer, so these weren't saved.",
  name_taken: "That name is already used.",
  relation_unsupported: "That kind of link isn't one the knowledge graph has.",
  self_link: "A topic can't be linked to itself.",
  link_exists: "Those topics are already linked.",
  deadline_in_past: "That deadline has passed.",
  target_date_in_past: "That date has passed.",
  device_day_differs: "This device's date isn't the day you meant. Check the device's date and time, then say it again.",
  review_completed: "That review is completed; its words are the record of that period.",
  alias_limit_reached: "Your account keeps as many personal words as it can.",
  alias_target_missing: "Which record should the words mean?",
  not_a_topic: "That isn't a topic in your syllabus.",
  item_carried_forward: "That item was carried forward to another plan.",
  unsupported_value: "That isn't a value Echo can record here.",
  echo_disabled: "Echo isn't turned on for this account.",
  kill_switch_engaged: "Echo is switched off for now.",
  invalid_params: "This change came back changed; it wasn't applied.",
  approval_expired: "That approval has expired. Say it again to see what it would change now.",
  execution_locked: "Another change is being applied for your account. Try again in a moment.",
  concurrent_change: "Another change reached this record at the same time. Have a look at it.",
  changed_since_plan: "This part of your plan changed since you opened it, so it's left out. Open the plan again to review the updated version.",
  receipt_unresolved: "This was applied before and the record has changed since; it wasn't applied again.",
  production_execution_disabled: "Echo doesn't apply changes to real accounts yet.",
  not_synthetic_account: "Only test accounts can be changed for now.",
  registry_version_mismatch: "This was prepared by another version of Echo. Say it again.",
  not_approved: "That change wasn't approved.",
  approval_mismatch: "What was approved isn't what was shown.",
  unknown_action: "That change isn't one Echo can make.",
  stale_precondition: "This record changed after Echo prepared the change, so nothing was saved. Review the updated version.",
  dependency_failed: "It builds on a change that wasn't applied.",
  dependency_cycle: "These changes depend on each other in a loop.",
  already_applied: "Already applied.",
  duplicate_action_id: "The same change was approved twice.",
  writer_error: "The app refused the change.",
  account_changed: "You switched accounts or signed out, so nothing was applied.",
  content_mismatch: "The record doesn't hold what was approved.",
  cloud_not_confirmed: "Saved on this device; the cloud hasn't confirmed it yet.",
  cancelled: "Cancelled.",
  server_authority_missing: "Echo couldn't reach your account to save this, so nothing was saved. Try again in a moment.",
  echo_paused: "Saving with Echo is paused for your account just now. Your words are still here; nothing was saved.",
  typed_paused: "Typed entry in Echo is paused for your account just now. Nothing was saved.",
  voice_paused: "Speaking to Echo is paused for your account just now. Type the words instead; nothing was saved.",
  not_saved: "It wasn't saved: a change in the same save couldn't be made, and Echo saves them together or not at all.",
  commit_conflict: "Your records changed on another device while this was prepared, so nothing was saved. Check the changes again.",
  account_recovered: "Your records were restored from a backup since this was prepared, so nothing was saved. Check the changes again.",
  commit_refused: "Saving this would have removed records, which Echo never does, so nothing was saved.",
  commit_outdated: "A newer version of the app saved your account. Reload the page, then save again.",
  commit_limited: "Echo has saved a lot for your account recently, so it's pausing saves for a while. Try again later; nothing was saved.",
  commit_unconfirmed: "The connection dropped before the cloud answered, so it isn't known whether this saved. Echo checks before trying again; it never saves twice.",
  commit_expired: "This was approved too long ago for your account to accept it, or this device's date and time are wrong, so nothing was saved. Check the changes again, then save.",
  commit_out_of_scope: "Your account refused this save because it would have changed more than Echo was asked to, so nothing was saved. Reload the page, then try again.",
  sync_pending: "Changes on this device are still on their way to the cloud. Wait a moment, then save again.",
  another_tab_syncs: "Your account is open in another DoOrDie tab, and Echo saves from that tab. Save there, or close it and save here.",
  offline: "You're offline. Echo saves straight to your account's cloud copy, so it needs a connection. Your words are still here.",
};

export const WARNING_TEXT: Readonly<Record<WarningCode, string>> = {
  reduces_existing_value: "This lowers what's recorded.",
  fuzzy_entity: "Matched by a near spelling.",
  subject_from_topic: "The subject comes from the topic named.",
  date_carried_from_earlier_clause: "The day comes from earlier in what you said.",
  not_on_revision_queue: "Not on your revision queue: recorded as a revision on its own.",
  topic_completed_before: "This topic was completed on another day too.",
  revision_recall_failed: "Recorded as not remembered: the topic comes back sooner.",
  book_will_complete: "This finishes the book.",
  unit_converted: "Converted to the unit the app keeps.",
  sleep_short: "That's a short night.",
  sleep_long: "That's a long night.",
  revision_recorded_as_study_time: "Recorded as study time for the subject.",
  transliterated_name: "A name was read from another script.",
  lowers_topic_status: "This lowers the topic's status.",
  lowers_confidence: "This lowers your confidence in the topic.",
  lowers_target: "This lowers the target.",
  correct_answer_not_given: "No correct answer was said; add it in the Mistake Tracker.",
  form_default_used: "The form's default is used.",
  target_date_outside_plan: "The date is outside the plan's period.",
  reopens_item: "This reopens something completed.",
  appends_to_existing_text: "Added to what's already written.",
  existing_review_draft: "Added to the review draft you started.",
  relation_defaulted: "No kind of link was said: it's a plain 'related' link.",
  rating_not_in_library_form: "The Library's form doesn't show ratings; the rating is kept with the book.",
  subject_not_in_library_form: "The Library's form doesn't show a book's subject; it's kept with the book.",
  connected_habit_override: "This habit fills in from your records; the day is marked missed by hand.",
  unticks_check_in: "This takes back the day's check-in.",
  text_shortened_whitespace: "Extra spaces were tidied.",
  date_said_for_scheduling: "The day said is when it's planned for.",
};

export const NOTICE_TEXT: Readonly<Record<NoticeCode, string>> = {
  habit_updates_automatically: "This habit fills in from your records by itself, so Echo doesn't tick it.",
  goal_measures_automatically: "This goal measures itself from your records, so Echo doesn't change its figure.",
  weekly_target_matches_topic: "A weekly target has the same name. Say so if it's done too.",
  folded_into_earlier_record: "These words went into the record made just before.",
  goal_figure_measured: "This goal's figure is measured from your records; its target and deadline can change.",
};

/** What else in DoOrDie follows a change, in the person's words (the registry's `downstream`). */
export const DOWNSTREAM_TEXT: Readonly<Record<DownstreamCode, string>> = {
  syllabus_credit: "Subject Progress credits the topic.",
  revision_scheduled: "The topic joins your revision queue.",
  revision_advanced: "The revision queue moves the topic on.",
  habit_evidence: "Habits that read this record update themselves.",
  goal_measure: "Goals measured from it recalculate.",
  performance_review_figures: "Your Performance Review figures include it.",
  coach_evidence: "Study Coach reads it.",
  journal_sleep_mirrored: "The journal's sleep times follow.",
  sleep_hours_derived: "Hours asleep are worked out from the times.",
  accomplished_day: "The day can count as accomplished.",
  weekly_target_journal_link: "The weekly target links to the journal day.",
  book_status: "The book's status follows its page.",
  goal_current_figure: "The goal's current figure changes.",
  topic_added: "The topic joins its subject in Subject Progress.",
};

/** How a change is made, in the person's words. */
export const OPERATION_TEXT: Readonly<Record<RecordOperation, string>> = {
  create: "New",
  increment: "Add",
  replace: "Replace",
  append: "Add to",
  complete: "Complete",
  check: "Mark",
  correct: "Correct",
  noop: "No change",
};

const MODULE_LABEL: Record<ModuleId, string> = {
  journal: "Daily Journal",
  subjects: "Subject Progress",
  revision: "Revision",
  roadmap: "Roadmap",
  goals: "Short Term Goals",
  habits: "My Habits",
  life: "My Health",
  mocks: "Mock Analytics",
  mistakes: "Mistake Tracker",
  currentAffairs: "Current Affairs",
  library: "Library",
  diary: "Personal Diary",
  reviews: "Performance Review",
  knowledgeGraph: "Knowledge Graph",
  profile: "Your words",
  coach: "Coach",
  files: "Files",
  settings: "Settings",
  retired: "Retired",
};

export interface ConfirmationItem {
  proposalId: string;
  changeKey: string;
  module: ModuleId;
  moduleLabel: string;
  field: { id: string; label: string };
  action: ActionType | null;
  state: ProposalState;
  /** What was said that this came from (diary text never). */
  said: string;
  date: string | null;
  /** The record as it is and as it would be, for a screen to show. */
  before: string | null;
  after: string | null;
  /** A record created or changed field by field, with where each value came from. */
  fields: RecordField[];
  reasons: { code: ReasonCode; text: string }[];
  warnings: { code: WarningCode; text: string }[];
  /** Choices that would settle it; a clarification on the same request applies one. */
  options: ClarificationOption[];
  /** Approving it requires approving these too. */
  dependsOn: string[];
  approvable: boolean;
  sensitive: boolean;
  /** How the record changes: "Add" 2 h to what's there, "Replace" it, "New"… */
  operation: RecordOperation;
  operationText: string;
  /** The amount added or taken away, for an increment or a replacement of a number. */
  delta: string | null;
  /** The records it names, by the names the Entity Agent matched in this account. */
  records: { role: EntityRole; id: string; label: string }[];
  /** What else in the app follows from it. */
  downstream: { code: DownstreamCode; text: string }[];
}

export interface ConfirmationContract {
  protocol: typeof ECHO_CONFIRMATION_PROTOCOL;
  requestId: string;
  batchId: string;
  scope: EchoResult["scope"];
  /** Every change needs the person's explicit yes. */
  requiresConfirmation: true;
  /** After this the approval is refused (approval_expired). */
  expiresAt: string | null;
  items: ConfirmationItem[];
  /** The items by module, in the order they'd be written. */
  groups: { module: ModuleId; label: string; items: string[] }[];
  notices: { code: NoticeCode; text: string; module: ModuleId; label?: string }[];
  unresolved: { text: string; reason: ReasonCode; reasonText: string }[];
  counts: Record<ProposalState, number>;
  /** Valid proposals, in an order that approves each with what it builds on. */
  approvable: string[];
  /** The request was refused or produced nothing to change. */
  refused: { reasons: { code: ReasonCode; text: string }[] } | null;
}

const STATES: ProposalState[] = ["valid", "invalid", "ambiguous", "needs_info", "conflicting", "duplicate", "noop"];

function item(p: ActionProposal, labels: ReadonlyMap<string, string>): ConfirmationItem {
  const f = fieldById(p.fieldId);
  const record = (v: ActionProposal["proposed"]) => (v?.kind === "record" ? v.fields : []);
  const downstream = [...new Set<DownstreamCode>([...(f?.downstream ?? []), ...p.downstream.map((d) => d.effect)])];
  return {
    operation: p.operation,
    operationText: OPERATION_TEXT[p.operation] ?? p.operation,
    delta: p.delta && (p.operation === "increment" || p.operation === "replace") ? formatValue(p.delta) : null,
    records: p.evidence.entities.map((e) => ({ role: e.role, id: e.id, label: labels.get(e.id) ?? e.id })),
    downstream: p.state === "valid" ? downstream.map((code) => ({ code, text: DOWNSTREAM_TEXT[code] })) : [],
    proposalId: p.proposalId,
    changeKey: p.changeKey,
    module: p.module,
    moduleLabel: MODULE_LABEL[p.module] ?? p.module,
    field: { id: p.fieldId, label: f?.name ?? p.fieldId },
    action: p.action,
    state: p.state,
    said: p.module === "diary" ? "" : p.source.text,
    date: p.effectiveDate,
    before: p.existing ? formatValue(p.existing) : null,
    after: p.proposed ? formatValue(p.proposed) : null,
    fields: record(p.proposed),
    reasons: p.reasons.map((code) => ({ code, text: REASON_TEXT[code] ?? code })),
    warnings: p.warnings.map((code) => ({ code, text: WARNING_TEXT[code] ?? code })),
    options: p.options,
    dependsOn: p.dependsOn,
    approvable: p.state === "valid" && Boolean(p.params),
    sensitive: p.sensitive,
  };
}

/** The confirmation for a result: what a screen shows before the person says yes. */
export function buildConfirmation(result: EchoResult): ConfirmationContract {
  // Each record's name as the Entity Agent matched it in this account's records.
  const labels = new Map<string, string>();
  for (const c of result.clauses) for (const e of c.entities) for (const cand of [e.selected, ...e.candidates]) if (cand) labels.set(cand.id, cand.label);
  const items = result.proposals.map((p) => item(p, labels));
  const groups = new Map<ModuleId, string[]>();
  for (const i of items) groups.set(i.module, [...(groups.get(i.module) ?? []), i.proposalId]);
  const counts = Object.fromEntries(STATES.map((s) => [s, items.filter((i) => i.state === s).length])) as Record<ProposalState, number>;
  // Each approvable change after what it builds on: approving a prefix of this list is always allowed.
  const valid = new Set(items.filter((i) => i.approvable).map((i) => i.proposalId));
  const order: string[] = [];
  const visit = (id: string, seen = new Set<string>()) => {
    if (order.includes(id) || seen.has(id) || !valid.has(id)) return;
    seen.add(id);
    for (const d of items.find((i) => i.proposalId === id)?.dependsOn ?? []) visit(d, seen);
    order.push(id);
  };
  for (const i of items) visit(i.proposalId);
  const expires = Date.parse(result.reference.now);
  return {
    protocol: ECHO_CONFIRMATION_PROTOCOL,
    requestId: result.requestId,
    batchId: result.batchId,
    scope: { ...result.scope },
    requiresConfirmation: true,
    expiresAt: Number.isFinite(expires) ? new Date(expires + ECHO_LIMITS.approvalTtlMs).toISOString() : null,
    items,
    groups: [...groups.entries()].map(([module, ids]) => ({ module, label: MODULE_LABEL[module] ?? module, items: ids })),
    notices: result.notices.map((n) => ({ code: n.code, text: NOTICE_TEXT[n.code], module: n.module, ...(n.ref ? { label: n.ref.label } : {}) })),
    unresolved: result.unresolved.map((u) => ({ text: u.text, reason: u.reason, reasonText: REASON_TEXT[u.reason] ?? u.reason })),
    counts,
    approvable: order,
    refused: result.status === "refused" || result.status === "stale_account" ? { reasons: result.reasons.map((code) => ({ code, text: REASON_TEXT[code] ?? code })) } : null,
  };
}
