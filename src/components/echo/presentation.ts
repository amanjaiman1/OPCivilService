import type { ConfirmationContract, ConfirmationItem } from "@/lib/echo/confirmation";
import type { ActionReport, ExecutionReport } from "@/lib/echo/orchestrator";
import type { CorrectionEdit } from "@/lib/echo/session/corrections";
import type { SpeechErrorCode } from "@/lib/echo/speech/contracts";
import type { ClarificationOption, EchoPermissions, EntityRole, ModuleId, ReasonCode } from "@/lib/echo/types";
import { draftOf, type EchoViewState, type EngineState, type SaveState } from "./controller";
import { BLOCKER_TEXT, dayLabel, IN_ACCOUNT_STATES, INSTALL_TEXT, MODULE_ROUTE, outcomeOf, refusalText, saveHeadline, SPEECH_TEXT, unconfirmedSave, type Outcome, type OutcomeTone } from "./labels";
import type { VoiceBlocker } from "./voice-engine";

/* ════════════════════════════════════════════════════════════════
   PROJECT FLOW — Echo as the person sees it: Tell → Review → Done
   A pure mapping from the controller's own state (the voice session,
   the speech engine, the confirmation contract, the save) to what the
   workspace shows. Nothing here is stored or decided independently:
   the stage is read from the engine each time, so the screen can't
   say "Done" while a save runs, "Listening" once the microphone is
   off, or offer a change the contract doesn't let the person approve.

   The only things the workspace remembers itself are choices about
   the screen, never about the records: which questions the person
   skipped, which permission they declined for these words, and that
   they went back to edit them. They reset when the words change.
   ════════════════════════════════════════════════════════════════ */

export type EchoStage = "tell" | "review" | "done";

export const ECHO_STEPS = [
  { id: "tell", label: "Tell" },
  { id: "review", label: "Review" },
  { id: "done", label: "Done" },
] as const;

/** The screen's own choices for the words now on it (`key`): never part of what's saved. */
export interface FlowChoices {
  key: string;
  /** Questions passed over: their changes stay out unless answered. */
  skipped: string[];
  /** Permissions turned down for these words: their changes stay out. */
  declined: (keyof EchoPermissions)[];
  /** Back at the words from the review, which still stands until they change. */
  editing: boolean;
}

/** What the screen's choices are about: the words on screen, by request and revision. */
export function choicesKey(s: Pick<EchoViewState, "voice">): string {
  const u = s.voice.utterance;
  return u ? `${u.requestId}:${u.revision}` : "";
}

/**
 * The stage, from the engine. `previous` keeps a review on screen while it is worked
 * out again (an answer, a permission, a refresh, the rest retried), rather than
 * flashing back to the words for the moment it takes.
 */
export function echoStage(s: Pick<EchoViewState, "voice" | "contract" | "save">, previous: EchoStage | null = null, editing = false): EchoStage {
  const v = s.voice.state;
  if (s.save && s.save.phase !== "saving" && v === "done") return "done";
  if (editing && v === "proposed" && s.save?.phase !== "saving") return "tell";
  if (s.contract && (v === "proposed" || v === "executing" || v === "done")) return "review";
  if (v === "proposing" && (previous === "review" || previous === "done")) return "review";
  return "tell";
}

/* ── Tell ─────────────────────────────────────────────────────── */

export type TellStep =
  /** No way of telling chosen yet, and voice is offered: speak or type. */
  | "welcome"
  /** The typed composer (and the only way in when voice isn't offered). */
  | "compose"
  /** Words heard (or written) waiting to be checked, with the microphone at hand. */
  | "transcript"
  | "voice-check"
  | "voice-setup"
  | "voice-download"
  | "voice-preparing"
  | "voice-unavailable"
  | "voice-failed"
  | "voice-ready"
  | "requesting"
  | "listening"
  | "paused"
  | "transcribing"
  /** The microphone or recognition stopped with nothing to check. */
  | "mic-error"
  | "interpreting";

const WORDS_STATES = ["review", "error", "proposed", "done"];

export function tellStep(s: Pick<EchoViewState, "voice" | "mode" | "engine">, voiceOffered: boolean): TellStep {
  const v = s.voice;
  if (v.state === "proposing") return "interpreting";
  if (v.state === "recording" || v.state === "paused") {
    if (v.requestingMicrophone) return "requesting";
    return v.state === "recording" ? "listening" : "paused";
  }
  if (v.state === "transcribing") return "transcribing";
  const voice = s.mode === "voice" && voiceOffered;
  const draft = draftOf(s);
  if (draft && WORDS_STATES.includes(v.state)) return voice ? "transcript" : "compose";
  if (!voice) return s.mode === null && voiceOffered ? "welcome" : "compose";
  if (v.state === "error") return "mic-error";
  return engineStep(s.engine);
}

function engineStep(e: EngineState): TellStep {
  switch (e.phase) {
    case "idle":
    case "probing":
      return "voice-check";
    case "unavailable":
      return "voice-unavailable";
    case "not_installed":
    case "install_failed":
      return "voice-setup";
    case "installing":
      return "voice-download";
    case "loading":
      return "voice-preparing";
    case "load_failed":
      return "voice-failed";
    case "ready":
      return "voice-ready";
  }
}

/** The orb: only what is really happening. `none` where showing a microphone would mislead. */
export type OrbState = "dormant" | "ready" | "requesting" | "listening" | "paused" | "working" | "error" | "none";

export function orbStateOf(step: TellStep, mode: EchoViewState["mode"]): OrbState {
  switch (step) {
    case "welcome":
      return "dormant";
    case "voice-ready":
    case "transcript":
      return "ready";
    case "requesting":
      return "requesting";
    case "listening":
      return "listening";
    case "paused":
      return "paused";
    case "voice-check":
    case "voice-preparing":
    case "transcribing":
      return "working";
    case "interpreting":
      return mode === "voice" ? "working" : "none";
    case "mic-error":
      return "error";
    default:
      return "none";
  }
}

/** Where each spoken repair landed in the words, to light it up: the replaced or added text. */
export function repairRanges(text: string, repairs: readonly CorrectionEdit[]): [number, number][] {
  const out: [number, number][] = [];
  const lower = text.toLowerCase();
  let from = 0;
  for (const e of repairs) {
    if (e.kind !== "replace_amount" && e.kind !== "replace_date" && e.kind !== "add_date") continue;
    const needle = e.to.trim().toLowerCase();
    if (!needle) continue;
    let at = lower.indexOf(needle, from);
    if (at < 0) at = lower.indexOf(needle);
    if (at < 0) continue;
    out.push([at, at + needle.length]);
    from = at + needle.length;
  }
  return out.sort((a, b) => a[0] - b[0]).filter((r, i, all) => i === 0 || r[0] >= all[i - 1][1]);
}

/* ── Review ───────────────────────────────────────────────────── */

const PERMISSION_CODE: Record<keyof EchoPermissions, ReasonCode> = { health: "health_permission_required", diary: "diary_permission_required" };
const PERMISSION_CODES = new Set<ReasonCode>(Object.values(PERMISSION_CODE));
const ATTENTION = new Set(["needs_info", "ambiguous", "conflicting"]);

export interface PermissionAsk {
  kind: keyof EchoPermissions;
  /** The words that need it, as said ("drank another litre of water"); the diary's own words are never quoted. */
  said: string | null;
  /** How many changes wait on it. */
  changes: number;
}

/** Permissions a change is waiting on that haven't been given, health before the diary. */
export function permissionAsks(c: ConfirmationContract, permissions: EchoPermissions): PermissionAsk[] {
  const out: PermissionAsk[] = [];
  for (const kind of ["health", "diary"] as const) {
    if (permissions[kind]) continue;
    const code = PERMISSION_CODE[kind];
    const items = c.items.filter((i) => i.reasons.some((r) => r.code === code));
    const unresolved = c.unresolved.filter((u) => u.reason === code);
    if (!items.length && !unresolved.length) continue;
    const said = kind === "diary" ? null : (items.find((i) => i.said.trim())?.said ?? unresolved[0]?.text ?? null);
    out.push({ kind, said: said?.trim() || null, changes: items.length + unresolved.length });
  }
  return out;
}

const ROLE_NOUN: Partial<Record<EntityRole, string>> = {
  subject: "subject",
  from_subject: "subject",
  to_subject: "subject",
  topic: "topic",
  book: "book",
  goal: "goal",
  milestone: "milestone",
  habit: "habit",
  plan_item: "Roadmap activity",
  mock: "mock test",
  mistake: "mistake",
  current_affair: "news item",
};

export interface Question {
  item: ConfirmationItem;
  /** What Echo asks: "Which topic did you mean?". */
  heading: string;
  /** Why it asks, in a line. */
  why: string | null;
  /** The choices the engine offered (never invented); none when only new words can settle it. */
  options: ClarificationOption[];
}

function headingOf(item: ConfirmationItem): string {
  const choice = item.options[0]?.choice;
  const codes = new Set(item.reasons.map((r) => r.code));
  if (choice?.kind === "entity") {
    const noun = ROLE_NOUN[choice.role] ?? "record";
    if (codes.has("fuzzy_match_needs_confirmation") && item.options.length === 1) return `Did you mean ${item.options[0].label}?`;
    return `Which ${noun} did you mean?`;
  }
  if (choice?.kind === "mode") return "Add to what's there, or make it the total?";
  if (choice?.kind === "date") return "Which day was it?";
  return item.reasons.find((r) => !PERMISSION_CODES.has(r.code))?.text ?? "Echo needs a detail";
}

/** Changes Echo can't prepare without the person: one question each, in the order they'd be written. */
export function questionsOf(c: ConfirmationContract): Question[] {
  const out: Question[] = [];
  for (const item of c.items) {
    if (item.approvable || item.state === "noop" || item.state === "duplicate") continue;
    if (item.reasons.some((r) => PERMISSION_CODES.has(r.code))) continue;
    if (!item.options.length && !ATTENTION.has(item.state)) continue;
    const heading = headingOf(item);
    const reason = item.reasons.find((r) => !PERMISSION_CODES.has(r.code))?.text ?? null;
    const why = [item.said ? `You said “${item.said.trim()}”.` : null, reason && reason !== heading ? reason : null].filter(Boolean).join(" ") || null;
    out.push({ item, heading, why, options: item.options });
  }
  return out;
}

export type ReviewStep =
  | { kind: "refreshing" }
  | { kind: "refused"; reasons: { code: ReasonCode; text: string }[] }
  | { kind: "permission"; ask: PermissionAsk; pending: number }
  | { kind: "question"; question: Question; pending: number; skippedBefore: string | null }
  | { kind: "changes" };

/**
 * One thing at a time: each permission a change waits on, then each question, then the
 * changes. Worked out again from the contract every time, so the count is always the
 * one that's true now (an answer can settle more than one thing, or reveal another).
 */
export function reviewStep(s: Pick<EchoViewState, "voice" | "contract" | "permissions" | "save">, choices: Pick<FlowChoices, "skipped" | "declined">): ReviewStep {
  const c = s.contract;
  if (s.voice.state === "proposing" || !c) return { kind: "refreshing" };
  if (c.refused) return { kind: "refused", reasons: c.refused.reasons };
  if (s.save?.phase === "saving" || s.voice.state === "executing") return { kind: "changes" };
  const asks = permissionAsks(c, s.permissions).filter((a) => !choices.declined.includes(a.kind));
  const questions = questionsOf(c).filter((q) => !choices.skipped.includes(q.item.changeKey));
  const pending = asks.length + questions.length;
  if (asks.length) return { kind: "permission", ask: asks[0], pending };
  if (questions.length) {
    const live = new Set(questionsOf(c).map((q) => q.item.changeKey));
    const skippedBefore = [...choices.skipped].reverse().find((k) => live.has(k)) ?? null;
    return { kind: "question", question: questions[0], pending, skippedBefore };
  }
  return { kind: "changes" };
}

/* ── one change, as a card ───────────────────────────────────── */

export type ChangeKind = "new" | "increase" | "replace" | "append" | "complete" | "already" | "unresolved" | "permission" | "blocked";

export interface ChangeCard {
  kind: ChangeKind;
  /** How it changes the record, in plain words. */
  badge: string;
  /** The field: "Study time". */
  title: string;
  /** The record it's about: "Polity & Governance". */
  record: string | null;
  /** "Today", "Yesterday", "Mon, 30 Nov". */
  when: string | null;
  values: { label: string; value: string; emphasis?: boolean }[];
}

const signed = (delta: string) => (delta.startsWith("-") || delta.startsWith("+") ? delta : `+${delta}`);

/** What a new record is called on its card. Its own name is in the fields under the title. */
const NEW_RECORD_TITLE: Record<string, string> = {
  "goals.goal.title": "New goal",
  "habits.habit.name": "New habit",
  "subjects.topic.name": "New topic",
  "subjects.subject.name": "New subject",
  "roadmap.plan.title": "New Roadmap plan",
  "roadmap.item.title": "New Roadmap item",
};

export function changeCard(item: ConfirmationItem, today: string): ChangeCard {
  const records = item.records.filter((r) => r.label && r.label !== item.field.label).map((r) => r.label);
  const base = { title: item.field.label, record: records.length ? records.join(" · ") : null, when: dayLabel(item.date, today) };
  const before = item.before;
  const after = item.after;
  if (!item.approvable) {
    if (item.state === "noop") return { ...base, kind: "already", badge: "Already recorded", values: before || after ? [{ label: "Recorded", value: (before ?? after)! }] : [] };
    if (item.state === "duplicate") return { ...base, kind: "already", badge: "Said twice · counted once", values: [] };
    if (item.reasons.some((r) => PERMISSION_CODES.has(r.code))) return { ...base, kind: "permission", badge: "Needs your permission", values: [] };
    if (ATTENTION.has(item.state) || item.options.length) return { ...base, kind: "unresolved", badge: "Needs your answer", values: [] };
    return { ...base, kind: "blocked", badge: "Can't be saved", values: [] };
  }
  const was = before ?? "Nothing yet";
  switch (item.operation) {
    case "increment":
      return {
        ...base,
        kind: "increase",
        badge: "Adds to what's there",
        values: [{ label: "Before", value: was }, { label: "After", value: after ?? "—", emphasis: true }, ...(item.delta ? [{ label: "Adding", value: signed(item.delta) }] : [])],
      };
    case "replace":
    case "correct":
      return {
        ...base,
        kind: "replace",
        badge: item.operation === "correct" ? "Corrects what's there" : "Replaces what's there",
        values: [{ label: "Before", value: was }, { label: "After", value: after ?? "—", emphasis: true }, ...(item.delta ? [{ label: "Difference", value: signed(item.delta) }] : [])],
      };
    case "append":
      return { ...base, kind: "append", badge: "Adds to the record", values: [...(before ? [{ label: "Already there", value: before }] : []), { label: "Adding", value: after ?? "—", emphasis: true }] };
    case "complete":
    case "check":
      return { ...base, kind: "complete", badge: item.operation === "check" ? "Ticks it" : "Marks it complete", values: [{ label: "Before", value: before ?? "Not done" }, { label: "After", value: after ?? "done", emphasis: true }] };
    case "create":
      // PROJECT NEXUS: a new goal or habit is titled as what it is ("New goal"), not by its first field's label.
      return { ...base, title: NEW_RECORD_TITLE[item.field.id] ?? base.title, kind: "new", badge: "New record", values: item.fields.length || !after ? [] : [{ label: "New", value: after, emphasis: true }] };
    default:
      return { ...base, kind: "already", badge: "No change", values: [] };
  }
}

/** The modules the changes would touch, in the order they'd be written. */
export function placesOf(c: ConfirmationContract): string[] {
  return c.groups.filter((g) => g.items.some((id) => c.items.find((i) => i.proposalId === id)?.approvable)).map((g) => g.label);
}

/** What stays out of this save, and why: everything not approvable, and words not understood. */
export function excludedCount(c: ConfirmationContract, selected: number): number {
  return c.items.length - c.approvable.length + c.unresolved.length + (c.approvable.length - selected);
}

/* ── Done ─────────────────────────────────────────────────────── */

/**
 * "attention": a signed-in account's save that is in, but met a change made
 * elsewhere at the same time. "unconfirmed": its answer never came, so it
 * isn't known whether it saved; the next look at the account says.
 */
export type DoneStep = "success" | "pending" | "attention" | "partial" | "failed" | "unconfirmed" | "nothing";

export interface OutcomeRow {
  proposalId: string;
  item: ConfirmationItem | null;
  outcome: Outcome;
  /** Where the change's own lifecycle ended. */
  state: ActionReport["state"];
}

export interface OutcomeView {
  step: DoneStep;
  /** The headline: honest about how far the save went. */
  title: string;
  /** The save in one line, from the report ("6 changes recorded in the demo"). */
  summary: string;
  tone: OutcomeTone;
  /** Changes that are in (on this device at least) or were already there. */
  completed: OutcomeRow[];
  /** Changes that weren't applied and need a look. */
  remaining: OutcomeRow[];
  /** Where to look at what changed. */
  places: { module: ModuleId; label: string; href: string }[];
  /** Why nothing was saved, when nothing was. */
  reasons: string[];
}

export function outcomeView(save: SaveState, contract: ConfirmationContract | null, demo: boolean): OutcomeView {
  if (save.phase === "failed" || !save.report) {
    const reasons = save.refusal?.length ? save.refusal.map(refusalText) : [save.message ?? "Saving failed before anything changed."];
    return { step: "failed", title: "Nothing was saved", summary: "No record changed.", tone: "problem", completed: [], remaining: [], places: [], reasons };
  }
  const report = save.report;
  const head = saveHeadline(report, demo);
  const atomic = report.atomic && !demo;
  const rows: OutcomeRow[] = report.actions.map((a: ActionReport) => ({ proposalId: a.proposalId, item: contract?.items.find((i) => i.proposalId === a.proposalId) ?? null, outcome: outcomeOf(a, demo, atomic), state: a.state }));
  if (atomic) return accountView(report, rows, contract, head);
  const remaining = rows.filter((r) => r.outcome.tone === "problem");
  const completed = rows.filter((r) => r.outcome.tone !== "problem");
  const changed = completed.filter((r) => r.outcome.tone === "done" || r.outcome.tone === "pending");
  const places = placesFor(changed, contract);
  let step: DoneStep;
  let title: string;
  if (report.status === "nothing_to_do" || (!remaining.length && !changed.length)) {
    step = "nothing";
    title = "Already recorded";
  } else if (remaining.length && changed.length) {
    step = "partial";
    title = "Some changes were saved. Let's review what remains.";
  } else if (remaining.length) {
    step = "failed";
    title = "Nothing was saved";
  } else if (changed.some((r) => r.outcome.tone === "pending")) {
    step = "pending";
    title = "Saved on this device";
  } else {
    step = "success";
    title = "Your progress is recorded.";
  }
  const reasons = step === "failed" ? detailsOf(remaining) : [];
  return { step, title, summary: head.title, tone: head.tone, completed, remaining, places, reasons };
}

function detailsOf(rows: OutcomeRow[]): string[] {
  return [...new Set(rows.map((r) => r.outcome.detail).filter((d): d is string => Boolean(d)))];
}

function placesFor(changed: OutcomeRow[], contract: ConfirmationContract | null): OutcomeView["places"] {
  const modules = [...new Set(changed.map((r) => r.item?.module).filter((m): m is ModuleId => Boolean(m && MODULE_ROUTE[m])))];
  return modules.map((m) => ({ module: m, label: contract?.groups.find((g) => g.module === m)?.label ?? m, href: MODULE_ROUTE[m]! }));
}

/**
 * A signed-in account's save (the report is atomic): the server saved every
 * change in it together, or none. What's in is what the server saved, read
 * back or not, and a conflict found on reading back is in too, with a look
 * asked for. A save the server turned away is "Nothing was saved", and one
 * whose answer never came is said to be unknown, never saved or unsaved.
 */
function accountView(report: ExecutionReport, rows: OutcomeRow[], contract: ConfirmationContract | null, head: { title: string; tone: OutcomeTone }): OutcomeView {
  const completed = rows.filter((r) => IN_ACCOUNT_STATES.has(r.state));
  const remaining = rows.filter((r) => !IN_ACCOUNT_STATES.has(r.state));
  const changed = completed.filter((r) => r.state !== "already_applied");
  const places = placesFor(changed, contract);
  const unconfirmed = unconfirmedSave(report);
  let step: DoneStep;
  let title: string;
  if (unconfirmed) {
    step = "unconfirmed";
    title = "Not confirmed yet";
  } else if (!completed.length) {
    step = "failed";
    title = "Nothing was saved";
  } else if (remaining.length) {
    step = "partial";
    title = "Some changes were saved. Let's review what remains.";
  } else if (!changed.length) {
    step = "nothing";
    title = "Already recorded";
  } else if (changed.some((r) => r.state === "conflicted")) {
    step = "attention";
    title = "Saved, but a record changed at the same time";
  } else if (changed.some((r) => r.state === "cloud_synchronized")) {
    step = "pending";
    title = "Saved to your account";
  } else {
    step = "success";
    title = "Your progress is recorded.";
  }
  const reasons = step === "failed" || step === "unconfirmed" ? detailsOf(remaining) : [];
  return { step, title, summary: head.title, tone: head.tone, completed, remaining, places, reasons };
}

/* ── when voice can't go on ──────────────────────────────────── */

export interface Trouble {
  /** What happened, as a person would put it. */
  title: string;
  /** What it means, and what to do. */
  body: string;
  /** The precise reason, for whoever wants it. */
  technical: string | null;
}

const INSTALL_TITLE: Record<string, string> = {
  insufficient_storage: "Not enough storage",
  quota_exceeded: "Not enough storage",
  network_error: "The download was interrupted",
  http_error: "The download was interrupted",
  size_mismatch: "A downloaded file didn't check out",
  integrity_mismatch: "A downloaded file didn't check out",
  model_corrupt: "A stored voice file was damaged",
  incomplete: "The download didn't finish",
  not_approved: "This voice model isn't offered",
  failed: "The download didn't finish",
};

/** A stopped download or a model that wouldn't start, in words. Null when the engine is fine. */
export function engineTrouble(e: EngineState): Trouble | null {
  if (e.phase === "install_failed") {
    const t = INSTALL_TEXT[e.code] ?? INSTALL_TEXT.failed;
    return { title: INSTALL_TITLE[e.code] ?? INSTALL_TITLE.failed, body: `${t.what} ${t.kept} ${t.next}`, technical: `${e.code}: ${e.message}` };
  }
  if (e.phase === "load_failed") {
    const title = e.code === "out_of_memory" ? "This device ran out of memory" : e.code === "gpu_device_lost" ? "The graphics processor stopped responding" : "The voice model could not be prepared";
    return { title, body: "Nothing was recorded or changed. Try again, check the stored files, or type instead.", technical: `${e.code}: ${e.message}` };
  }
  if (e.phase === "unavailable") {
    const blockers: VoiceBlocker[] = e.plan.blockers.length ? e.plan.blockers : ["no_microphone_api"];
    const title = blockers.includes("voice_off_in_build")
      ? "Voice isn't offered in this version"
      : blockers.includes("insufficient_storage")
        ? "Not enough storage"
        : blockers.includes("insecure_context")
          ? "Voice needs a secure page"
          : "This browser can't run local voice recognition";
    return { title, body: blockers.map((b) => BLOCKER_TEXT[b]).join(" "), technical: blockers.join(", ") };
  }
  return null;
}

const SPEECH_TITLE: Partial<Record<SpeechErrorCode, string>> = {
  permission_denied: "Microphone access was denied",
  no_microphone: "No microphone was found",
  device_in_use: "The microphone is busy",
  device_disconnected: "The microphone was disconnected",
  capture_failed: "The microphone didn't start",
  capture_unsupported: "This browser can't record audio",
  insecure_context: "Voice needs a secure page",
  no_speech: "No speech was heard",
  recognition_failed: "The recording couldn't be written out",
  recognition_timeout: "Writing it out took too long",
  worker_crashed: "Recognition stopped unexpectedly",
  worker_unavailable: "Recognition couldn't start",
  out_of_memory: "This device ran out of memory",
  model_load_failed: "The voice model could not be prepared",
  model_corrupt: "A stored voice file was damaged",
  model_not_installed: "The voice model isn't in this browser",
  account_changed: "The account changed",
  max_duration: "Recording stopped at two minutes",
};

export function speechTrouble(code: SpeechErrorCode): Trouble {
  return { title: SPEECH_TITLE[code] ?? "Voice stopped", body: SPEECH_TEXT[code], technical: code };
}

/** Errors a fresh attempt at the microphone can't fix. */
export const MICROPHONE_FINAL = new Set<SpeechErrorCode>(["insecure_context", "capture_unsupported"]);
