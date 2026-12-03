import type { ActionReport, ExecutionReport } from "@/lib/echo/orchestrator";
import { REASON_TEXT } from "@/lib/echo/confirmation";
import type { SpeechErrorCode } from "@/lib/echo/speech/contracts";
import type { ModuleId, ProposalState, ReasonCode } from "@/lib/echo/types";
import type { VoiceBlocker } from "./voice-engine";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — what the workspace calls things
   Pure, so the words can be tested apart from the screen. The rule
   for outcomes is the honest one: a change is described only as far
   as Echo's own verification went. On this device and read back is
   not "synced"; synced is not "verified in your account"; and the
   demo, which has no cloud, never claims one.
   ════════════════════════════════════════════════════════════════ */

export const STATE_WORDS: Record<ProposalState, { label: string; tone: "ready" | "attention" | "blocked" | "quiet" }> = {
  valid: { label: "Ready", tone: "ready" },
  needs_info: { label: "Needs a detail", tone: "attention" },
  ambiguous: { label: "Which one?", tone: "attention" },
  conflicting: { label: "Conflicting", tone: "attention" },
  invalid: { label: "Can't record", tone: "blocked" },
  duplicate: { label: "Said twice", tone: "quiet" },
  noop: { label: "Already recorded", tone: "quiet" },
};

/** Where each module's records can be looked at afterwards. */
export const MODULE_ROUTE: Partial<Record<ModuleId, string>> = {
  journal: "/journal",
  subjects: "/subjects",
  revision: "/revision",
  roadmap: "/roadmap",
  goals: "/goals",
  habits: "/habits",
  life: "/wellbeing",
  mocks: "/mocks",
  mistakes: "/mistakes",
  currentAffairs: "/current-affairs",
  library: "/books",
  diary: "/diary",
  reviews: "/performance-review",
  knowledgeGraph: "/knowledge-graph",
};

/** "attention": in, but worth a look (a signed-in account's save that a change elsewhere met). */
export type OutcomeTone = "done" | "pending" | "attention" | "problem" | "quiet";

export interface Outcome {
  label: string;
  tone: OutcomeTone;
  detail: string | null;
}

/** States in which a signed-in account's change is in the account: the server saved it, now or on an earlier try. */
export const IN_ACCOUNT_STATES: ReadonlySet<string> = new Set(["cloud_synchronized", "content_verified", "conflicted", "already_applied"]);

/** Why the server didn't save a signed-in account's change, in a word or two; the reason's own text says the rest. */
const NOT_SAVED_LABEL: Partial<Record<ReasonCode, string>> = {
  echo_paused: "Paused",
  typed_paused: "Paused",
  voice_paused: "Paused",
  account_recovered: "Restored meanwhile",
  commit_conflict: "Changed elsewhere",
  commit_refused: "Refused",
  commit_out_of_scope: "Refused",
  commit_expired: "Expired",
  commit_limited: "Paused for now",
  commit_outdated: "Update needed",
  not_saved: "Not saved",
  server_authority_missing: "Not saved",
};

/**
 * A signed-in account's save (`report.atomic`): the server took every change
 * together or none, so a change is in the account once the server saved it,
 * whether or not it has been read back, and one the server turned away changed
 * nothing. An answer that never came is neither.
 */
function accountOutcome(a: Pick<ActionReport, "state" | "reasons" | "remote">, why: string | null): Outcome | null {
  switch (a.state) {
    case "content_verified":
      return { label: "Verified in your account", tone: "done", detail: "Saved to your account and read back from the cloud as approved." };
    case "cloud_synchronized":
      return { label: "Saved to your account", tone: "pending", detail: "Your account saved it. Echo couldn't read it back yet to check it." };
    case "already_applied":
      return { label: "Already recorded", tone: "quiet", detail: "An earlier try already saved this to your account, so it wasn't saved again." };
    case "conflicted":
      return { label: "Saved · needs a look", tone: "attention", detail: "Saved to your account, but this record changed elsewhere at the same time. Have a look at it." };
    case "failed": {
      if (a.reasons.includes("commit_unconfirmed")) return { label: "Not confirmed", tone: "pending", detail: why };
      const code = a.reasons.find((r) => NOT_SAVED_LABEL[r as ReasonCode]) as ReasonCode | undefined;
      return { label: code ? NOT_SAVED_LABEL[code]! : "Not saved", tone: "problem", detail: why };
    }
    default:
      return null;
  }
}

/**
 * One action's outcome in words. `demo`: the account has no cloud, so a change
 * read back on this device is "Recorded in demo", never "saved" anywhere else.
 * `atomic`: a signed-in account's save that went to the server (see accountOutcome).
 */
export function outcomeOf(a: Pick<ActionReport, "state" | "reasons" | "local" | "remote">, demo: boolean, atomic = false): Outcome {
  const reason = a.reasons.find((r) => r !== "cloud_not_confirmed") as ReasonCode | undefined;
  const why = reason ? REASON_TEXT[reason] ?? reason : null;
  const own = atomic && !demo ? accountOutcome(a, why) : null;
  if (own) return own;
  switch (a.state) {
    case "content_verified":
      return { label: "Verified in your account", tone: "done", detail: "Saved, synced, and read back from the cloud as approved." };
    case "cloud_synchronized":
      return { label: "Synced", tone: "pending", detail: "The cloud took it; its copy hasn't been read back yet." };
    case "pending_sync":
      return { label: "Waiting to sync", tone: "pending", detail: "Saved on this device; the cloud hasn't confirmed it yet." };
    case "applied_locally":
      if (a.remote === "not_confirmed") return { label: "Waiting to sync", tone: "pending", detail: "Saved on this device; the cloud hasn't confirmed it yet." };
      if (demo) return { label: "Recorded in demo", tone: "done", detail: a.local === "verified" ? "Read back from the demo's records as approved. Nothing leaves this tab." : "Recorded in the demo's records." };
      return { label: "Saved on this device", tone: "pending", detail: a.local === "verified" ? "Read back as approved. Not confirmed by the cloud." : null };
    case "already_applied":
      return { label: "Already recorded", tone: "quiet", detail: "This exact change was applied before; it wasn't applied again." };
    case "conflicted":
      return { label: "Conflict", tone: "problem", detail: why ?? "Another change reached this record at the same time. Have a look at it." };
    case "verification_failed":
      return { label: "Didn't read back as approved", tone: "problem", detail: why ?? "The record doesn't hold what was approved." };
    case "refused":
      return { label: "Not applied", tone: "problem", detail: why };
    case "failed":
      return { label: "Failed", tone: "problem", detail: why };
    case "cancelled":
      return { label: "Cancelled", tone: "quiet", detail: null };
    default:
      return { label: "Not applied", tone: "problem", detail: why };
  }
}

const changes = (n: number) => `${n} change${n === 1 ? "" : "s"}`;

/** Whether an answer from the server never came for this save: then nobody knows yet whether it saved. */
export function unconfirmedSave(report: Pick<ExecutionReport, "actions">): boolean {
  return report.actions.some((a) => a.state === "failed" && a.reasons.includes("commit_unconfirmed"));
}

/** A signed-in account's save (`report.atomic`) in one line: what the server did with it, and what was read back. */
function accountHeadline(report: ExecutionReport): { title: string; tone: OutcomeTone } {
  const n = report.actions.length;
  const count = (state: string) => report.actions.filter((a) => a.state === state).length;
  const verified = count("content_verified");
  const unread = count("cloud_synchronized");
  const conflicted = count("conflicted");
  const already = count("already_applied");
  const saved = verified + unread + conflicted;
  if (unconfirmedSave(report)) return { title: "Your account didn't answer, so it isn't known yet whether this saved", tone: "pending" };
  // Under the headline "Nothing was saved": what that means, not the same words again.
  if (!saved && !already) return { title: n === 1 ? "No record changed." : `No record changed: none of the ${n} changes went in.`, tone: "problem" };
  if (saved + already < n) return { title: `Partly saved: ${saved + already} of ${n} changes in your account`, tone: "problem" };
  if (!saved) return { title: "Already in your account: nothing was saved twice", tone: "quiet" };
  const also = already ? `; ${already} already there` : "";
  if (conflicted) return { title: `${changes(saved)} saved to your account${also}. ${conflicted === 1 ? "One record" : `${conflicted} records`} changed elsewhere at the same time`, tone: "attention" };
  if (unread) return { title: `${changes(saved)} saved to your account${also}, ${unread === saved ? "not read back yet" : `${unread} not read back yet`}`, tone: "pending" };
  return { title: `${changes(saved)} verified in your account${also}`, tone: "done" };
}

/** The save as a whole, in one line. */
export function saveHeadline(report: ExecutionReport, demo: boolean): { title: string; tone: OutcomeTone } {
  if (report.atomic && !demo) return accountHeadline(report);
  const outcomes = report.actions.map((a) => outcomeOf(a, demo));
  const done = outcomes.filter((o) => o.tone === "done").length;
  const pending = outcomes.filter((o) => o.tone === "pending").length;
  const problems = outcomes.filter((o) => o.tone === "problem").length;
  const n = report.actions.length;
  if (report.status === "nothing_to_do") return { title: "Already recorded: nothing changed", tone: "quiet" };
  // Nothing in, nothing wrong: every change was there already (or was cancelled), and none is "verified" by this save.
  if (!done && !pending && !problems) return { title: report.actions.every((a) => a.state === "already_applied") ? "Already recorded: nothing changed" : "Nothing changed", tone: "quiet" };
  if (problems && !done && !pending) return { title: `Nothing was saved (${problems} of ${n} refused or failed)`, tone: "problem" };
  if (problems) return { title: `Partly saved: ${done + pending} of ${n} changes`, tone: "problem" };
  if (pending) return { title: `${n} change${n === 1 ? "" : "s"} saved, ${pending === n ? "waiting to sync" : `${pending} waiting to sync`}`, tone: "pending" };
  return { title: demo ? `${n} change${n === 1 ? "" : "s"} recorded in the demo` : `${n} change${n === 1 ? "" : "s"} verified in your account`, tone: "done" };
}

/** What went wrong with the microphone or recognition, and what to do. Exhaustive: a new code fails the build until it has words. */
export const SPEECH_TEXT: Readonly<Record<SpeechErrorCode, string>> = {
  insecure_context: "The browser only opens the microphone on a secure page (https or localhost).",
  capture_unsupported: "This browser can't record audio. Type instead.",
  permission_denied: "The microphone wasn't allowed. Allow it for this site in the browser's settings (the icon beside the address), or type instead.",
  no_microphone: "No microphone was found. Connect one, or type instead.",
  device_in_use: "Another app is using the microphone. Close it, then try again.",
  device_disconnected: "The microphone was disconnected. What was said before it went is kept.",
  capture_failed: "The microphone didn't start. Try again, or type instead.",
  max_duration: "Recording stopped at two minutes, the longest Echo takes at once. What was said is kept.",
  model_not_installed: "The speech model isn't in this browser yet.",
  model_corrupt: "A stored model file was damaged and has been removed. Download it again.",
  model_load_failed: "The speech model didn't start on this device.",
  webgpu_failed: "The graphics processor couldn't run the model.",
  gpu_device_lost: "The graphics processor stopped responding.",
  out_of_memory: "This device ran out of memory recognising speech.",
  worker_crashed: "Recognition stopped unexpectedly. Nothing was changed. Try again.",
  worker_unavailable: "Recognition couldn't start in this browser.",
  recognition_failed: "The recording couldn't be transcribed. Nothing was changed. Try again, or type instead.",
  recognition_timeout: "Transcribing took too long on this device. Try a shorter recording, or type instead.",
  no_speech: "No speech was heard. Try again a little closer to the microphone.",
  cancelled: "Cancelled. Nothing was kept.",
  stale_result: "That transcript belonged to an earlier recording, so it was set aside.",
  account_changed: "The account changed, so the recording was dropped.",
};

/** Why an approval was refused before anything ran, for the codes that aren't Echo reasons. */
const APPROVAL_TEXT: Readonly<Record<string, string>> = {
  stale_proposals: "The transcript changed after these were prepared. Read it again before saving.",
  repeat_not_confirmed: "You recorded these same words a few minutes ago. Say whether it's a separate change first.",
  nothing_proposed: "There's nothing prepared to save.",
  approval_requires_gesture: "Saving needs a press of the Save button.",
};

/** A refusal in words: Echo's own reasons, then the session's. */
export function refusalText(code: string): string {
  return (REASON_TEXT as Record<string, string>)[code] ?? APPROVAL_TEXT[code] ?? "It wasn't saved.";
}

/** A day as the person would say it, against the request's own today: "Today", "Yesterday", "Mon, 30 Nov". */
export function dayLabel(date: string | null, today: string): string | null {
  if (!date) return null;
  if (date === today) return "Today";
  const t = Date.parse(`${today}T12:00:00Z`);
  const d = Date.parse(`${date}T12:00:00Z`);
  if (!Number.isFinite(t) || !Number.isFinite(d)) return date;
  const days = Math.round((t - d) / 86_400_000);
  if (days === 1) return "Yesterday";
  if (days === -1) return "Tomorrow";
  return new Date(d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

/** A byte count for people: "79.4 MB". */
export function megabytes(bytes: number): string {
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

/** Storage for people: "10.7 GB" from a gigabyte up, else as megabytes. */
export function storageSize(bytes: number): string {
  return bytes >= 1_000_000_000 ? `${(bytes / 1_000_000_000).toFixed(1)} GB` : megabytes(bytes);
}

/** A recording's length: "0:07". */
export function duration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Why voice can't run here, one reason at a time (the capability check's own blockers). */
export const BLOCKER_TEXT: Readonly<Record<VoiceBlocker, string>> = {
  insecure_context: "This page isn't secure (https or localhost), so the browser won't open the microphone.",
  no_workers: "This browser can't run background workers, which local recognition needs.",
  no_wasm: "This browser can't run WebAssembly, which local recognition needs.",
  no_wasm_simd: "This browser's WebAssembly lacks SIMD, so recognition would be far too slow here.",
  no_cache_storage: "This browser can't keep the model (no Cache Storage here; a private window can do this).",
  insufficient_storage: "There isn't enough free storage in this browser for the model.",
  low_memory: "This device reports too little memory for the model.",
  no_microphone_api: "This browser can't capture audio.",
  no_runtime_in_build: "This version of DoOrDie was built without the speech runtime.",
  no_approved_model: "No speech model is approved for the app yet.",
  voice_off_in_build: "Voice is switched off in this version of DoOrDie. Typing works the same way.",
};

/** A download that stopped: what happened, what was kept, and what to do next. */
export const INSTALL_TEXT: Readonly<Record<string, { what: string; kept: string; next: string }>> = {
  network_error: { what: "The download was interrupted.", kept: "Files that finished and checked out are kept; nothing half-downloaded is.", next: "Try again: only what's missing is downloaded." },
  http_error: { what: "The model host didn't send a file.", kept: "Nothing of that file was kept.", next: "Try again later." },
  size_mismatch: { what: "A file arrived with the wrong size.", kept: "It was thrown away.", next: "Try again." },
  integrity_mismatch: { what: "A file didn't match its published SHA-256, so it isn't the reviewed model.", kept: "It was thrown away; nothing unverified is ever kept.", next: "Try again. If it keeps happening, the host is serving something else: don't use voice." },
  insufficient_storage: { what: "This browser hasn't enough free storage for the model.", kept: "Nothing was downloaded.", next: "Free some space (other sites' data, an old download), then try again, or type instead." },
  quota_exceeded: { what: "The browser refused to store more.", kept: "Files stored before this one are kept.", next: "Free some space, then try again, or type instead." },
  not_approved: { what: "That model isn't offered in the app.", kept: "Nothing was downloaded.", next: "Type instead." },
  model_corrupt: { what: "A stored model file was damaged.", kept: "It was removed; the rest were checked.", next: "Download again: only the missing file comes down." },
  incomplete: { what: "Some files are still missing.", kept: "What arrived and checked out is kept.", next: "Try again." },
  failed: { what: "The download stopped.", kept: "Nothing unverified was kept.", next: "Try again." },
};
