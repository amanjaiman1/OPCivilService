import { carryOver, EchoAccountRuntime, type AccountAuthority, type RuntimeRefusal } from "@/lib/echo/runtime";
import { buildConfirmation, type ConfirmationContract } from "@/lib/echo/confirmation";
import type { ExecutionReport } from "@/lib/echo/orchestrator";
import type { EchoApproval } from "@/lib/echo/actions/protocol";
import { InstallError, type InstallProgress, type ModelStatus } from "@/lib/echo/models/installer";
import { SpeechError, type SpeechErrorCode } from "@/lib/echo/speech/contracts";
import { vocabularyPrompts } from "@/lib/echo/speech/vocabulary";
import { VoiceSession, type ExecutorPort, type FollowUp, type ProposerPort, type VoiceView } from "@/lib/echo/session/voice-session";
import { ECHO_RESULT_PROTOCOL, type ActionProposal, type Clarification, type EchoPermissions, type EchoRequest, type EchoResult, type ReasonCode } from "@/lib/echo/types";
import { REGISTRY_VERSION } from "@/lib/echo/registry";
import { useChronicle } from "@/lib/store";
import type { ChronicleData, JournalEntry } from "@/lib/types";
import { answerQuestion, contextFor, goalChoiceAnswer, goalScenarioAnswer, goalStatusAnswer, isAccountQuestion, noGoalAnswer, type Answer, type AnswerScope, type AwarenessData } from "@/lib/nexus/awareness";
import { contextIsLive, readConversation, resolveGoal, targetIn, type ConversationAbout, type ConversationContext, type ConversationRead } from "@/lib/continuity/conversation";
import { correctStudy, echoSaves, undoPlan, type EchoSave } from "@/lib/continuity/saves";
import { buildPlan } from "@/lib/continuity/planner";
import { scenarioAvailability } from "@/lib/continuity/foresight";
import { formatDate } from "@/lib/utils";
import { withAvailability, type Availability } from "@/lib/continuity/availability";
import type { EchoAction, GuidedPanel } from "@/lib/continuity/types";
import type { PlanAsk, PlanChange } from "@/lib/continuity/planner";
import type { ScenarioAsk, ScenarioParams } from "@/lib/continuity/foresight";
import type { Estimates } from "@/lib/continuity/work";
import { readPlanningWords } from "@/lib/continuity/plan-words";
import { matchSubject } from "@/lib/intent/subjects";
import { plannedOperations, plannedWords } from "./plan-bridge";
import type { ProgressState } from "@/lib/intent/impact";
import { focusOf, resolveFollowUp, turnIsLive, type ConversationTurn } from "@/lib/echo/conversation/followup";
import { toISODate } from "@/lib/utils";
import type { EchoLaunchRequest } from "@/lib/echo-launch";
import { createAccountHost, type AccountHostOptions } from "./account-host";
import { createDemoHost } from "./demo-host";
import { createSampleHost, type SampleRecords } from "./sample-host";
import { unconfirmedSave } from "./labels";
import { VoiceEngine, type VoicePlan } from "./voice-engine";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the workspace's controller
   One per account session (the app shell keys Echo by account). It
   holds the account runtime over its host (the demo's, or a signed-in
   account's: components/echo/account-host.ts), the voice session that
   records, transcribes, takes repairs and edits, and what the person
   has chosen on screen: typed or voice, which proposals to save, what
   they allowed Echo to read. The workspace only draws its snapshot.

   For a signed-in account, a save the server turned away because the
   records moved on (another device saved first, or a record no longer
   looks as it did) is worked out again on the records as they are now,
   with the same request: the earlier yes carries over only when every
   change is the same addition to the same record (lib/echo/runtime/
   rebase.ts), at most three times; otherwise the new proposals are
   shown and the person confirms again.

   Every number and state it reports comes from the engine: a proposal
   is shown as Echo made it, a save as the execution report says, the
   model as Cache Storage holds it. Nothing is staged for effect.

   It keeps nothing beyond the tab's memory: no transcript, audio,
   proposal or approval is written anywhere, so a reload starts clean
   and an approval can never outlive the page that showed it.
   ════════════════════════════════════════════════════════════════ */

export type InputMode = "voice" | "typed";

export type EngineState =
  | { phase: "idle" }
  | { phase: "probing" }
  | { phase: "unavailable"; plan: VoicePlan }
  | { phase: "not_installed"; plan: VoicePlan; status: ModelStatus }
  | { phase: "installing"; plan: VoicePlan; progress: InstallProgress | null }
  | { phase: "install_failed"; plan: VoicePlan; status: ModelStatus | null; code: string; message: string }
  | { phase: "loading"; plan: VoicePlan }
  | { phase: "ready"; plan: VoicePlan; device: "webgpu" | "wasm"; fellBack: boolean; loadMs: number }
  | { phase: "load_failed"; plan: VoicePlan; code: SpeechErrorCode | string; message: string };

export interface SaveState {
  phase: "saving" | "done" | "failed";
  report: ExecutionReport | null;
  refusal: ReasonCode[] | null;
  /** The proposals that were selected for this save. */
  saved: string[];
  message?: string;
  /** The records had moved on and the save was worked out again on them: what the outcome should say. */
  notice?: "changed_elsewhere";
  /** PROJECT NEXUS: the records as they were when Save was pressed, so the outcome can show what moved. */
  before?: ProgressState;
}

/** PROJECT NEXUS: where Echo was opened from, so it can lead with what fits there (lib/echo-launch.ts). */
export type EchoLaunch = EchoLaunchRequest;

export interface AliasFlow {
  phrase: string;
  label: string;
  phase: "offer" | "proposing" | "confirm" | "saving" | "saved" | "failed";
  result: EchoResult | null;
  message?: string;
}

export interface EchoViewState {
  voice: VoiceView;
  mode: InputMode | null;
  introSeen: boolean;
  engine: EngineState;
  permissions: EchoPermissions;
  result: EchoResult | null;
  contract: ConfirmationContract | null;
  /** The proposal ids the person has ticked, in approval order. */
  selected: string[];
  save: SaveState | null;
  alias: AliasFlow | null;
  /** Why a recording stopped listening other than by the person's own press: the page was hidden. */
  interruption: "page_hidden" | null;
  /**
   * Why the review on screen is a new one after Save was pressed (a signed-in account): the
   * records changed on another device, the account was restored from a backup, or an earlier
   * try had already saved everything. The person confirms again; nothing more was saved.
   */
  notice: "changed_elsewhere" | "restored" | "already_saved" | null;
  /** Something worth saying to a screen reader, once. */
  announcement: { id: number; text: string };
  /** PROJECT NEXUS: the answer to a question about the account's own records. Reading only: nothing is proposed. */
  answer: Answer | null;
  /** PROJECT NEXUS: a short follow-up read against what was said last, or why it couldn't be. */
  followUp: { kind: "rewrite" | "unclear"; explain: string; from: string } | null;
  /** PROJECT NEXUS: where Echo was opened from. */
  launch: EchoLaunch | null;
  /**
   * ECHO CONTINUITY: a panel shown in the workspace in place of the steps: the Learning Map
   * (optionally on one subject); HORIZON's planner, on a request; Foresight, on a goal or a
   * target; the comeback after a gap. None of them writes.
   */
  panel: EchoPanel | null;
  /** ECHO CONTINUITY · HORIZON: the time and the estimates the student gave this sitting. Kept in memory for the account's session, never saved. */
  planning: { availability: Availability; estimates: Estimates };
  /** ECHO CONTINUITY · HORIZON: the plan the review on screen came from, for its outcome and the Focus that follows. */
  planReview: PlanReview | null;
}

export type EchoPanel = (
  | { kind: "learning"; subjectId: string | null }
  /** LUCID: `choose`: ask what to plan first (today, this week, a goal, this week's plan). */
  | { kind: "plan"; ask: PlanAsk; choose?: boolean }
  /** LUCID: the guided panels: recording without a command, your progress, more things Echo can do. */
  | GuidedPanel
  | { kind: "foresight"; ask: ScenarioAsk; params: ScenarioParams }
  | { kind: "comeback"; unrecorded: boolean; day?: string }
  /** ECHO CONTINUITY · ONE ECHO: what Echo saved in the last seven days, with Undo where it's safe. */
  | { kind: "history" }
) & {
  /** LUCID: the view this one was opened from ("See my progress", "More things Echo can do"): Back returns there. */
  from?: EchoPanel;
};

export interface PlanReview {
  planId: string;
  title: string;
  /** A goal change, approved on its own; or a recovery plan (the comeback's evidence key, to settle it once saved); or (ONE ECHO) an undo or a correction of a save. */
  origin: "plan" | "goal" | "recovery" | "undo" | "correction";
  /** The save an undo takes back. */
  undoOf?: string;
  /** What Echo understood, in a sentence, for the review. */
  understood?: string;
  /** What stays as it is, said in the review. */
  unchanged?: string[];
  comeback?: { fingerprint: string };
  /** What to do once it's saved: the plan's first activity, ready for Focus. */
  next: EchoAction | null;
  /** The changes as the plan described them, to read back after the save. */
  changes: PlanChange[];
  /** The request the plan answered, to go back to it from the review. */
  ask?: PlanAsk;
}

/** The slices of the records goal and habit progress is read from, as they stand. */
export function progressStateOf(s: ChronicleData): ProgressState {
  return { goals: s.goals, habits: s.habits, journal: s.journal, subjects: s.subjects, mocks: s.mocks, revisions: s.revisions, books: s.books, currentAffairs: s.currentAffairs, reflections: s.reflections, mistakes: s.mistakes, lifeLog: s.lifeLog, plans: s.plans, profile: { weekStart: s.profile?.weekStart } };
}

const INTRO_KEY = "doordie-echo-intro";
/** How many times one press of Save works the same words out again on records that moved on. */
const REBASE_ROUNDS = 3;

/** "The runtime said no" as a result the confirmation contract reads: refused, with its reasons. */
function refusedResult(request: EchoRequest, reasons: ReasonCode[]): EchoResult {
  return {
    protocol: ECHO_RESULT_PROTOCOL,
    requestId: request.requestId,
    batchId: "",
    scope: { ...request.scope },
    registryVersion: REGISTRY_VERSION,
    contextFingerprint: "",
    reference: { today: request.reference.now.slice(0, 10), timeZone: request.reference.timeZone, now: request.reference.now },
    interpreter: "",
    input: { original: request.text, normalized: request.text },
    status: "refused",
    clauses: [],
    proposals: [],
    notices: [],
    unresolved: [],
    buckets: { valid: [], invalid: [], ambiguous: [], needs_info: [], conflicting: [], duplicate: [], noop: [] },
    reasons,
    diagnostics: [],
  };
}

/** The live measurement of the microphone, while it records. */
export interface Meter {
  rmsDb: number;
  peakDb: number;
  clipped: boolean;
  speaking: boolean;
  recordedMs: number;
  speechMs: number;
  /** The microphone is on and audio is arriving: only then does anything move. */
  live: boolean;
}

/** Everything in a voice view but the level and the running length: what a re-render is worth. */
function voiceKey(v: VoiceView): string {
  const u = v.utterance;
  return JSON.stringify([
    v.state,
    v.error,
    v.notice,
    v.partial,
    v.requestingMicrophone,
    v.holdingAudio,
    v.microphoneOn,
    v.following,
    // Seconds only, so the duration shown moves once a second, not with every block.
    Math.floor(v.recordedMs / 1000),
    u && [u.id, u.revision, u.transcript, u.heard, u.question?.repair ?? null, u.applied, u.repeatOf, u.repeatConfirmed, u.clarifications.length, u.result?.batchId ?? null, u.resultRevision, u.edited],
  ]);
}

/** A target said in words, in the goal's own unit: hours for a study-time goal (minutes converted), a count otherwise; null when the units don't fit. */
const addDaysIso = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const isRefusal = (x: unknown): x is RuntimeRefusal => typeof x === "object" && x !== null && (x as RuntimeRefusal).status === "refused" && Array.isArray((x as RuntimeRefusal).reasons);

/**
 * The session's way to the runtime: everything the request carries goes through, its clarifications
 * and, for a plan, its changes as data (ECHO CONTINUITY · HORIZON), never re-read from their words.
 */
export function runtimeProposer(runtime: Pick<EchoAccountRuntime, "propose" | "approve">): ProposerPort {
  return {
    async propose(request) {
      const r = await runtime.propose({
        requestId: request.requestId,
        text: request.text,
        source: request.source,
        permissions: request.permissions,
        ...(request.clarifications ? { clarifications: request.clarifications } : {}),
        ...(request.planned?.length ? { planned: request.planned } : {}),
        ...(request.planned?.length && request.undoOf ? { undoOf: request.undoOf } : {}),
      });
      return isRefusal(r) ? refusedResult(request, r.reasons) : r;
    },
    approve(result, ids) {
      const a = runtime.approve(result, ids);
      return isRefusal(a) ? { refused: a.reasons[0] ?? "not_approved" } : a;
    },
  };
}

/** States in which a change is in the account itself: for a signed-in account, only once the server saved it. */
const IN_ACCOUNT = new Set(["cloud_synchronized", "content_verified", "conflicted", "already_applied"]);

/** Whether a save put anything in the account. The demo's writes are its sample's; a signed-in account's, the server's. */
export function reachedAccount(report: ExecutionReport, account: boolean): boolean {
  return account ? report.actions.some((a) => IN_ACCOUNT.has(a.state)) : report.actions.some((a) => a.history.includes("applied_locally"));
}

/** A save the server turned away because the records moved on: worth working out again on them. */
export function movedOn(report: ExecutionReport): boolean {
  return report.actions.some((a) => a.reasons.includes("commit_conflict") || a.reasons.includes("stale_precondition"));
}

/** The entry on screen: the session's utterance, unless the session is idle (then whatever it holds was saved and set aside). */
export function draftOf(state: Pick<EchoViewState, "voice">): VoiceView["utterance"] {
  return state.voice.state === "idle" ? null : state.voice.utterance;
}

/** Everything a proposal builds on, then the proposal: what ticking it must tick too. */
export function withPrerequisites(ids: Iterable<string>, contract: ConfirmationContract): string[] {
  const byId = new Map(contract.items.map((i) => [i.proposalId, i] as const));
  const out = new Set<string>();
  const visit = (id: string) => {
    if (out.has(id) || !byId.get(id)?.approvable) return;
    out.add(id);
    for (const d of byId.get(id)!.dependsOn) visit(d);
  };
  for (const id of ids) visit(id);
  // In the contract's own order, which approves each with what it builds on.
  return contract.approvable.filter((id) => out.has(id));
}

/** The selection without `id`, and without whatever builds on it. */
export function withoutDependents(selected: Iterable<string>, id: string, contract: ConfirmationContract): string[] {
  const byId = new Map(contract.items.map((i) => [i.proposalId, i] as const));
  const removed = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const s of selected) {
      if (removed.has(s)) continue;
      if (byId.get(s)?.dependsOn.some((d) => removed.has(d))) {
        removed.add(s);
        grew = true;
      }
    }
  }
  return contract.approvable.filter((x) => [...selected].includes(x) && !removed.has(x));
}

/**
 * Study minutes Focus already put into the same day and subject (journal[].focusCredits),
 * for a proposal adding study time there: the person may be saying the same session twice.
 * Read from the journal Echo already reads; nothing of Focus's own is touched.
 */
export function focusOverlap(p: ActionProposal, journal: readonly JournalEntry[]): number {
  const params = p.params;
  if (!params || params.action !== "journal.day.apply" || !params.studyMinutes) return 0;
  const { subjectId } = params.studyMinutes;
  const day = journal.find((j) => j.date === params.date);
  return (day?.focusCredits ?? []).filter((c) => c.subjectId === subjectId).reduce((a, c) => a + c.minutes, 0);
}

export class EchoController {
  private readonly listeners = new Set<() => void>();
  private snapshot: EchoViewState;
  private readonly runtime: EchoAccountRuntime;
  readonly session: VoiceSession;
  private engineInstance: VoiceEngine | null = null;
  private generationValue = 1;
  private installHandle: { cancel(): void } | null = null;
  private announceId = 0;
  private disposed = false;
  private readonly executor: ExecutorPort<ExecutionReport | RuntimeRefusal>;
  private voiceKey = "";
  /** A signed-in account's server, when this controller serves one. */
  private readonly account: AccountAuthority | null;
  /** The records this controller's workspace shows and changes: the app's store, or Discover's sample copy. */
  private readonly records: { getState(): ReturnType<SampleRecords["getState"]> };
  /** PROJECT NEXUS: what was said last, for a follow-up: this account and session only, for a few minutes. */
  private turn: ConversationTurn | null = null;
  private accountIdNow: () => string | null = () => null;
  /** ECHO CONTINUITY: the account's sync state and open features, as the home reads them, for answers to agree with it. */
  private scope: AnswerScope | null = null;
  /** ECHO CONTINUITY: the recommendation last put in front of the student, for "Why is this relevant?". */
  private shownRecommendation: string | null = null;
  /** ECHO CONTINUITY · HORIZON: the words that opened the panel on screen, cleared when it closes. */
  private panelWords: string | null = null;
  /** ECHO CONTINUITY · ONE ECHO: what the conversation is about (a goal, a what-if, a plan, a save): ids only, ten minutes, this day. */
  private conversation: ConversationContext | null = null;

  constructor(
    private readonly options: {
      mode: () => string;
      clock?: { now(): Date };
      account?: Omit<AccountHostOptions, "mode" | "permissions" | "generation" | "clock">;
      /** Discover's sample (sample-host.ts): its own records in memory, never the person's. */
      sample?: { records: SampleRecords; alive: () => boolean };
    },
  ) {
    let introSeen = false;
    try {
      introSeen = window.sessionStorage.getItem(INTRO_KEY) === "1";
    } catch {
      introSeen = false;
    }
    const permissions: EchoPermissions = { health: false, diary: false };
    const shared = { mode: options.mode, permissions: () => this.snapshot.permissions, generation: () => this.generationValue, clock: options.clock };
    // Discover's sample gets its own host over its own records; a signed-in account gets its own host; the demo (and anything else) the demo's, which acts only on the sample.
    const host = options.sample
      ? createSampleHost({ records: options.sample.records, alive: options.sample.alive, permissions: shared.permissions, generation: shared.generation, clock: options.clock })
      : options.mode() === "cloud" && options.account
        ? createAccountHost({ ...options.account, ...shared })
        : createDemoHost(shared);
    this.records = options.sample ? options.sample.records : useChronicle;
    this.account = host.account ?? null;
    this.accountIdNow = () => host.session.accountId();
    this.runtime = new EchoAccountRuntime(host);
    const runtime = this.runtime;
    const proposer = runtimeProposer(runtime);
    const account = Boolean(this.account);
    this.executor = {
      async execute(result: EchoResult, approval: EchoApproval) {
        const report = await runtime.execute(result, approval);
        if (isRefusal(report)) return { applied: false, report };
        return { applied: reachedAccount(report, account), report };
      },
    };
    const clock = options.clock ?? { now: () => new Date() };
    this.session = new VoiceSession({
      capture: { start: (h) => this.engine().capture.start(h), stop: () => this.engineInstance?.capture.stop() },
      recognizer: { transcribe: (j) => this.engine().recognizer.transcribe(j), cancelRecording: (id, c) => this.engineInstance?.recognizer.cancelRecording(id, c), setGeneration: (g) => this.engine().recognizer.setGeneration(g) },
      echo: proposer,
      scope: () => {
        const id = host.session.accountId();
        return id ? { accountId: id, generation: this.generationValue } : null;
      },
      snapshot: () => host.snapshot(),
      reference: () => ({ now: clock.now().toISOString(), timeZone: host.preferences().timeZone, ...(host.preferences().weekStart !== undefined ? { weekStart: host.preferences().weekStart } : {}) }),
      permissions: () => this.snapshot.permissions,
      // English only in Phase 05; the vocabulary prompt is for English speech.
      settings: { language: "en", prompt: vocabularyPrompts(), providerId: "echo-app-whisper-base-int8", partialEveryMs: Number.MAX_SAFE_INTEGER },
      clock: { now: () => clock.now().getTime() },
      onChange: (voice) => this.onVoice(voice),
    });
    this.snapshot = {
      voice: this.session.view(),
      mode: null,
      introSeen,
      engine: { phase: "idle" },
      permissions,
      result: null,
      contract: null,
      selected: [],
      save: null,
      alias: null,
      interruption: null,
      notice: null,
      announcement: { id: 0, text: "" },
      answer: null,
      followUp: null,
      launch: null,
      panel: null,
      planning: { availability: {}, estimates: {} },
      planReview: null,
    };
  }

  /* ── the store side ──────────────────────────────────────── */

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = (): EchoViewState => this.snapshot;

  private update(patch: Partial<EchoViewState>) {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const l of [...this.listeners]) l();
  }

  private announce(text: string) {
    this.update({ announcement: { id: ++this.announceId, text } });
  }

  private engine(): VoiceEngine {
    if (!this.engineInstance) this.engineInstance = new VoiceEngine();
    return this.engineInstance;
  }

  /* ── the meter: every block of audio, apart from the rest ── */

  private readonly meterListeners = new Set<(m: Meter) => void>();
  private meter: Meter = { rmsDb: -120, peakDb: -120, clipped: false, speaking: false, recordedMs: 0, speechMs: 0, live: false };

  /** The live level, about twelve times a second while recording: for the orb and the waveform only, drawn without a re-render. */
  onMeter = (fn: (m: Meter) => void): (() => void) => {
    this.meterListeners.add(fn);
    fn(this.meter);
    return () => this.meterListeners.delete(fn);
  };

  get currentMeter(): Meter {
    return this.meter;
  }

  private onVoice(voice: VoiceView) {
    const live = voice.state === "recording" && voice.microphoneOn && !voice.requestingMicrophone;
    this.meter = { ...voice.level, recordedMs: voice.recordedMs, speechMs: voice.speechMs, live };
    for (const l of [...this.meterListeners]) l(this.meter);
    // Only a change of something other than the level re-renders the workspace.
    const key = voiceKey(voice);
    if (key === this.voiceKey) return;
    this.voiceKey = key;
    const prev = this.snapshot.voice;
    const u = voice.utterance;
    const result = u?.result && u.resultRevision === u.revision ? u.result : null;
    const changed = result !== this.snapshot.result;
    // PROJECT NEXUS: what this request is about, for a follow-up after it ("make it 40 hours instead").
    if (changed && result && u && result.proposals.length) this.rememberTurn(u.transcript, result, false);
    const contract = changed ? (result ? buildConfirmation(result) : null) : this.snapshot.contract;
    // A new result starts with every valid change ticked; a result gone takes its ticks (and anything approved) with it.
    const selected = changed ? (contract ? [...contract.approvable] : []) : this.snapshot.selected;
    // A save being worked out again on moved records keeps saying so while the new proposals arrive.
    const save = this.holdSave ?? (changed && voice.state !== "done" ? null : this.snapshot.save);
    // Listening again (or anything else the person did since) ends what the page's hiding interrupted.
    const interruption = voice.state === "paused" ? this.snapshot.interruption : null;
    const notice = this.holdSave || !changed ? this.snapshot.notice : null;
    this.update({ voice, result, contract, selected, save, interruption, notice });
    if (prev.state !== voice.state) this.announceState(voice, prev);
  }

  private announceState(voice: VoiceView, prev: VoiceView) {
    const words: Partial<Record<VoiceView["state"], string>> = {
      recording: "Recording. Echo is listening.",
      paused: "Paused. The microphone is off.",
      transcribing: "Recording stopped. Transcribing on this device.",
      proposing: "Reading it against your records.",
    };
    if (voice.state === "review" && prev.state === "transcribing") this.announce(voice.error === "no_speech" ? "No speech was heard." : "Transcript ready to review.");
    else if (voice.state === "proposed" && this.snapshot.contract) {
      const c = this.snapshot.contract;
      this.announce(`${c.counts.valid} change${c.counts.valid === 1 ? "" : "s"} ready to review${c.unresolved.length || c.counts.needs_info + c.counts.ambiguous ? ", and some things need you" : ""}.`);
    } else if (voice.state === "idle" && ["recording", "paused", "transcribing"].includes(prev.state)) this.announce("Recording cancelled. Nothing was kept.");
    else if (words[voice.state]) this.announce(words[voice.state]!);
  }

  /* ── first use and input mode ────────────────────────────── */

  choose(mode: InputMode) {
    // Discover's sample leaves no trace in the tab: the real Echo still shows its intro the first time.
    if (!this.options.sample) {
      try {
        window.sessionStorage.setItem(INTRO_KEY, "1");
      } catch {
        // Storage blocked: the intro shows again next time.
      }
    }
    // Typing instead in the middle of a recording: the microphone goes off, and what was said is written out to type over.
    if (mode === "typed" && (this.session.state === "recording" || this.session.state === "paused")) void this.session.stop();
    this.update({ mode, introSeen: true });
    if (mode === "voice") void this.probe();
  }

  /* ── voice: device, model, recogniser ────────────────────── */

  async probe(): Promise<void> {
    if (this.snapshot.engine.phase !== "idle" && this.snapshot.engine.phase !== "unavailable") return;
    this.update({ engine: { phase: "probing" } });
    try {
      const plan = await this.engine().probe();
      if (!plan.available || !plan.capture) return this.update({ engine: { phase: "unavailable", plan } });
      const status = await this.engine().status();
      if (!status.installed) return this.update({ engine: { phase: "not_installed", plan, status } });
      await this.load(plan);
    } catch (e) {
      const plan = this.engineInstance?.currentPlan;
      if (plan) this.update({ engine: { phase: "load_failed", plan, code: (e as SpeechError).code ?? "model_load_failed", message: (e as Error).message } });
      else this.update({ engine: { phase: "idle" } });
    }
  }

  /** Downloads the approved model. Only from the person's press of Download. */
  install() {
    const e = this.snapshot.engine;
    if (e.phase !== "not_installed" && e.phase !== "install_failed") return;
    const plan = e.plan;
    this.update({ engine: { phase: "installing", plan, progress: null } });
    this.announce("Downloading the speech model.");
    const handle = this.engine().install((progress) => {
      if (this.snapshot.engine.phase === "installing") this.update({ engine: { phase: "installing", plan, progress } });
    });
    this.installHandle = handle;
    handle.done.then(
      async (status) => {
        this.installHandle = null;
        if (!status.installed) return this.update({ engine: { phase: "install_failed", plan, status, code: "incomplete", message: "Some files are still missing." } });
        this.announce("Speech model installed and checked.");
        await this.load(plan);
      },
      async (err: unknown) => {
        this.installHandle = null;
        const status = await this.engine().status().catch(() => null);
        const code = err instanceof InstallError ? ((err as InstallError & { workerCode?: string }).workerCode ?? err.code) : "network_error";
        this.update({ engine: { phase: code === "cancelled" ? "not_installed" : "install_failed", plan, status: status as ModelStatus, code, message: (err as Error)?.message ?? "The download stopped." } as EngineState });
        this.announce(code === "cancelled" ? "Download cancelled." : "The download stopped.");
      },
    );
  }

  cancelInstall() {
    this.installHandle?.cancel();
  }

  private async load(plan: VoicePlan) {
    this.update({ engine: { phase: "loading", plan } });
    try {
      const r = await this.engine().load();
      this.update({ engine: { phase: "ready", plan: this.engine().currentPlan ?? plan, device: r.device, fellBack: r.fellBack, loadMs: r.loadMs } });
      this.announce("Voice is ready.");
    } catch (e) {
      const code = e instanceof SpeechError ? e.code : "model_load_failed";
      if (code === "model_corrupt") {
        // A stored file no longer matches its hash: it was removed; the rest are checked, and the download is offered again.
        await this.engine().repair().catch(() => undefined);
        const status = await this.engine().status();
        return this.update({ engine: { phase: "install_failed", plan, status, code, message: "A stored model file was damaged and has been removed. Download it again." } });
      }
      this.update({ engine: { phase: "load_failed", plan, code, message: (e as Error)?.message ?? "The model didn't start." } });
    }
  }

  async retryLoad() {
    const e = this.snapshot.engine;
    if (e.phase === "load_failed") await this.load(e.plan);
  }

  /** Re-checks the stored model against its hashes (removing what fails), then reports what's left. */
  async repairModel() {
    const e = this.snapshot.engine;
    if (!("plan" in e)) return;
    const { removed } = await this.engine().repair();
    const status = await this.engine().status();
    this.announce(removed.length ? `${removed.length} damaged file${removed.length === 1 ? " was" : "s were"} removed.` : "Every stored file matches.");
    if (status.installed) await this.load(e.plan);
    else this.update({ engine: { phase: "not_installed", plan: e.plan, status } });
  }

  async removeModel() {
    const e = this.snapshot.engine;
    if (!("plan" in e)) return;
    this.session.cancel();
    await this.engine().remove();
    const status = await this.engine().status();
    this.update({ engine: { phase: "not_installed", plan: e.plan, status } });
    this.announce("Speech model removed from this browser.");
  }

  /* ── recording ───────────────────────────────────────────── */

  record(followUp: FollowUp = "fresh") {
    if (this.snapshot.engine.phase !== "ready") return;
    void this.session.start({ followUp });
  }

  pause() {
    this.session.pause();
  }

  resume() {
    void this.session.resume();
  }

  stop() {
    void this.session.stop();
  }

  cancel() {
    this.session.cancel();
  }

  /* ── the transcript ──────────────────────────────────────── */

  typed(text: string) {
    if (!text.trim()) return;
    this.session.typed(text);
  }

  /**
   * The text on screen changed. With no draft (nothing yet, or only a saved entry left
   * behind), it starts a typed one; otherwise it replaces the draft's words, and every
   * proposal and answer made from the old words stops counting.
   */
  edit(text: string) {
    // New words: an answer or a follow-up note about the old ones no longer stands.
    if (this.snapshot.answer || this.snapshot.followUp) this.update({ answer: null, followUp: null });
    const v = this.snapshot.voice;
    const u = v.utterance;
    if (!u || u.applied || v.state === "idle") {
      if (text.trim()) this.session.typed(text);
      return;
    }
    this.session.edit(text);
  }

  answerRepair(candidate: string) {
    this.session.answerRepair(candidate);
  }

  confirmRepeat() {
    this.session.confirmRepeat();
  }

  /** Clears the draft: nothing of it is kept. */
  clear() {
    this.session.cancel();
    this.update({ save: null, alias: null, answer: null, followUp: null });
  }

  /* ── interpretation, clarification, permissions ──────────── */

  async interpret(): Promise<void> {
    const u = this.snapshot.voice.utterance;
    if (!u) return;
    const text = u.transcript;
    // ECHO CONTINUITY · HORIZON: a reviewed plan's changes are proposed as they are: no words to read.
    if (u.planned?.length) {
      await this.session.propose(u.clarifications);
      return;
    }
    // ECHO CONTINUITY · ONE ECHO: a goal to show, change or imagine; a follow-up on what's on screen; a save to correct or undo.
    // A review still open is the follow-up turn's to change (below): corrections then go to the words, not to a save.
    if (!u.clarifications.length) {
      const now = (this.options.clock ?? { now: () => new Date() }).now();
      const pending = turnIsLive(this.turn, { accountId: this.accountIdNow(), generation: this.generationValue }, now.getTime()) && !this.turn!.saved;
      const read = readConversation(text, toISODate(now), (this.records.getState().subjects ?? []).map((x) => ({ id: x.id, name: x.name })), this.liveConversation());
      if (read && !(pending && (read.kind === "correct" || read.kind === "undo")) && (await this.converse(read))) return;
    }
    // Words about the future aren't records: a plan, picking up after a gap, a what-if.
    if (!u.clarifications.length) {
      const today = toISODate((this.options.clock ?? { now: () => new Date() }).now());
      const read = readPlanningWords(text, today, (this.records.getState().subjects ?? []).map((x) => ({ id: x.id, name: x.name })));
      if (read?.kind === "plan") {
        const a = this.snapshot.planning.availability;
        const availability = read.todayMinutes !== undefined ? withAvailability(a, { today: read.todayMinutes }, today) : read.perDayMinutes !== undefined ? withAvailability(a, { perDay: read.perDayMinutes }) : a;
        this.panelWords = u.id;
        this.remember({ kind: "plan", ask: read.ask });
        this.update({ planning: { ...this.snapshot.planning, availability }, panel: { kind: "plan", ask: read.ask }, answer: null, followUp: null });
        this.announce(read.understood);
        return;
      }
      if (read?.kind === "comeback") {
        this.panelWords = u.id;
        this.update({ panel: { kind: "comeback", unrecorded: read.unrecorded, ...(read.day ? { day: read.day } : {}) }, answer: null, followUp: null });
        this.announce(read.understood);
        return;
      }
      if (read?.kind === "foresight") {
        // ONE ECHO: a what-if with no goal of its own is about the goal the conversation is on.
        const about = this.liveConversation()?.about;
        const goalId = about?.kind === "goal" ? about.goalId : about?.kind === "scenario" ? about.ask.goalId : undefined;
        if (goalId && !read.ask.goalId && !read.ask.custom && !read.ask.revisions && ["whatIf", "feasibility", "extra", "explore"].includes(read.question)) {
          const answer = goalScenarioAnswer(this.continuityNow(), goalId, read.params, this.snapshot.planning, read.understood);
          if (answer) {
            this.show(answer);
            this.remember({ kind: "scenario", ask: { goalId }, params: read.params, last: read.params.perDayMinutes != null ? "perDay" : read.params.missed?.length ? "missed" : null });
            return;
          }
        }
        if (this.ask(text)) return;
      }
    }
    // PROJECT NEXUS: a question about the account's own records is answered from them, and nothing is proposed.
    if (isAccountQuestion(text) && !u.clarifications.length) {
      const answer = this.ask(text);
      if (answer) return;
    }
    // A short follow-up is read against what was said last, and shown as the whole sentence it stands for.
    const now = (this.options.clock ?? { now: () => new Date() }).now();
    const live = turnIsLive(this.turn, { accountId: this.accountIdNow(), generation: this.generationValue }, now.getTime()) ? this.turn : null;
    const subjects = (this.records.getState().subjects ?? []).map((x) => ({ id: x.id, name: x.name, match: (w: string) => { const m = matchSubject(w, [{ id: x.id, name: x.name }]); return Boolean(m && m.kind === "one"); } }));
    const f = u.clarifications.length ? { kind: "none" as const } : resolveFollowUp(text, live, toISODate(now), subjects);
    if (f.kind === "unclear") {
      this.update({ followUp: { kind: "unclear", explain: f.explain, from: text }, answer: null });
      this.announce(f.explain);
      return;
    }
    if (f.kind === "rewrite") {
      this.session.edit(f.text);
      this.update({ followUp: { kind: "rewrite", explain: f.explain, from: text }, answer: null });
      this.announce(`Read as: ${f.text}`);
    } else if (this.snapshot.answer) this.update({ answer: null });
    const next = this.snapshot.voice.utterance;
    if (!next) return;
    await this.session.propose(next.clarifications);
  }

  /** PROJECT NEXUS: answers a question from the records. Reading only; null when it isn't a question. */
  ask(text: string): Answer | null {
    const records = this.records.getState() as unknown as AwarenessData;
    const today = toISODate((this.options.clock ?? { now: () => new Date() }).now());
    const answer = answerQuestion(text, records, today, { health: this.snapshot.permissions.health }, { scope: this.scope ?? undefined, recommendationId: this.shownRecommendation, planning: this.snapshot.planning });
    if (!answer) return null;
    if (answer.recommendation) this.shownRecommendation = answer.recommendation.id;
    // ONE ECHO: a what-if answered can be followed up ("Actually, use five"); a goal's answer, changed ("Make it 40 hours").
    const scenario = answer.actions.find((x) => x.kind === "foresight")?.scenario;
    if (answer.kind === "scenario" && scenario) {
      const { params, ...ask } = scenario;
      this.remember({ kind: "scenario", ask, params: params ?? {}, last: params?.target ? "target" : params?.perDayMinutes != null ? "perDay" : params?.missed?.length ? "missed" : null });
    }
    this.update({ answer, followUp: null, panel: null });
    this.announce(answer.headline);
    return answer;
  }

  /* ── ECHO CONTINUITY · ONE ECHO: the conversation ─────────── */

  private conversationScope() {
    const now = (this.options.clock ?? { now: () => new Date() }).now();
    return { accountId: this.accountIdNow(), generation: this.generationValue, day: toISODate(now), health: this.snapshot.permissions.health, now: now.getTime() };
  }

  /** What the conversation is about, if it can still be referred to: else nothing, and Echo asks. */
  private liveConversation(): ConversationContext | null {
    const s = this.conversationScope();
    if (contextIsLive(this.conversation, s, s.now)) return this.conversation;
    this.conversation = null;
    return null;
  }

  private remember(about: ConversationAbout) {
    const s = this.conversationScope();
    if (!s.accountId) return;
    this.conversation = { accountId: s.accountId, generation: s.generation, day: s.day, at: s.now, health: s.health, about };
  }

  /** The Continuity context of these records, as the answers read it. */
  private continuityNow() {
    const s = this.conversationScope();
    return contextFor(this.records.getState() as unknown as AwarenessData, s.day, { health: s.health }, { scope: this.scope ?? undefined });
  }

  /** Echo's saves of the last seven days, from the account's receipts. */
  saves(): EchoSave[] {
    const s = this.records.getState() as unknown as ChronicleData;
    return echoSaves(s.profile?.echo?.receipts, this.continuityNow().records);
  }

  private show(answer: Answer) {
    this.update({ answer, followUp: null, panel: null });
    this.announce(answer.headline);
  }

  /** A clarification's choice, or a request read from the conversation: carried out. Reads and reviews only. */
  async resolveConversation(read: ConversationRead): Promise<void> {
    await this.converse(read);
  }

  /** Echo's answer to a request about the conversation: an answer, a choice, or a review. True when it was handled. */
  private async converse(read: ConversationRead): Promise<boolean> {
    const ctx = this.continuityNow();
    const today = ctx.day.today;
    const goalOf = (pick: Extract<ConversationRead, { goal: unknown }>["goal"]) => resolveGoal(ctx, pick);
    switch (read.kind) {
      case "goalStatus": {
        const goals = goalOf(read.goal);
        if (goals.length !== 1) {
          this.show(goals.length ? goalChoiceAnswer(read, goals) : noGoalAnswer(read));
          return true;
        }
        this.show(goalStatusAnswer(ctx, goals[0], this.snapshot.planning));
        this.remember({ kind: "goal", goalId: goals[0].goal.id });
        return true;
      }
      case "goalChange": {
        const goals = goalOf(read.goal);
        if (goals.length !== 1) {
          this.show(goals.length ? goalChoiceAnswer(read, goals) : noGoalAnswer(read));
          return true;
        }
        const p = goals[0];
        const target = targetIn(p, read.value, read.unit);
        if (target === null) {
          this.show({ kind: "clarify", understood: read.understood, headline: `“${p.goal.title}” isn't counted in ${read.unit}.`, items: [], sources: [{ label: "Short Term Goals", href: `/goals?goal=${p.goal.id}` }], note: "Say the new target in the goal's own unit.", actions: [] });
          return true;
        }
        if (target === p.goal.target) {
          this.show({ kind: "goal", understood: read.understood, headline: `“${p.goal.title}” already has a target of ${target}${p.goal.unit ? ` ${p.goal.unit}` : ""}.`, items: [], sources: [{ label: "Short Term Goals", href: `/goals?goal=${p.goal.id}` }], actions: [] });
          this.remember({ kind: "goal", goalId: p.goal.id });
          return true;
        }
        const unit = p.goal.unit ? ` ${p.goal.unit}` : "";
        await this.proposePlan([{ kind: "changeGoal", goalId: p.goal.id, title: p.goal.title, field: "target", from: p.goal.target ?? null, to: target, label: `Change “${p.goal.title}” from ${p.goal.target ?? "no target"}${unit} to ${target}${unit}` }], { planId: `goal:${p.goal.id}`, title: "Your goal", origin: "goal", next: null, understood: `A new target for “${p.goal.title}”: ${target}${unit} instead of ${p.goal.target ?? "none"}${unit}.`, unchanged: [`Its period, ${p.goal.horizon.toLowerCase()}, and everything recorded towards it`] });
        this.remember({ kind: "goal", goalId: p.goal.id });
        return true;
      }
      case "goalWhatIf": {
        const goals = goalOf(read.goal);
        if (goals.length !== 1) {
          this.show(goals.length ? goalChoiceAnswer(read, goals) : noGoalAnswer(read));
          return true;
        }
        const target = targetIn(goals[0], read.value, read.unit);
        if (target === null) {
          this.show(noGoalAnswer(read));
          return true;
        }
        const answer = goalScenarioAnswer(ctx, goals[0].goal.id, { target }, this.snapshot.planning, read.understood);
        if (!answer) return false;
        this.show(answer);
        this.remember({ kind: "scenario", ask: { goalId: goals[0].goal.id }, params: { target }, last: "target" });
        return true;
      }
      case "scenario": {
        const answer = read.ask.goalId ? goalScenarioAnswer(ctx, read.ask.goalId, read.params, this.snapshot.planning, read.understood) : null;
        if (!answer) return false;
        this.show(answer);
        this.remember({ kind: "scenario", ask: read.ask, params: read.params, last: read.last });
        return true;
      }
      case "useProposal": {
        const about = this.liveConversation()?.about;
        if (about?.kind === "scenario" && about.params.target && about.ask.goalId) {
          // The hypothetical target, made a real one: a goal change to review on its own.
          const goal = goalOf({ id: about.ask.goalId })[0];
          if (!goal) return false;
          return this.converse({ kind: "goalChange", goal: { id: goal.goal.id }, value: about.params.target, unit: null, understood: "Use the target you just explored" });
        }
        if (about?.kind === "scenario") {
          // The hypothetical time, as the planner's time: a plan to review, as Foresight's "Use this plan".
          this.setAvailability(scenarioAvailability(this.snapshot.planning.availability, about.params));
          this.openPanel({ kind: "plan", ask: about.ask.goalId ? { purpose: "goal", goalId: about.ask.goalId } : { purpose: "week" } });
          this.announce("The plan, with that time. Nothing is saved until you confirm it.");
          return true;
        }
        if (about?.kind === "plan") {
          const plan = buildPlan(ctx, about.ask, this.snapshot.planning);
          if (!plan.changes.length) {
            this.openPanel({ kind: "plan", ask: about.ask });
            return true;
          }
          await this.proposePlan(plan.changes, { planId: plan.id, title: plan.title, origin: about.ask.purpose === "recovery" ? "recovery" : "plan", next: plan.next, ask: about.ask });
          return true;
        }
        return false;
      }
      case "undo": {
        const save = this.saveFor(read.which);
        if (!save) {
          this.show({ kind: "clarify", understood: read.understood, headline: read.which === "context" ? "That save is no longer in Echo's history." : "Echo has saved nothing in the last seven days to undo.", items: [], sources: [], actions: [{ id: "history", label: "See what Echo saved", kind: "history" }] });
          return true;
        }
        return this.proposeUndo(save);
      }
      case "correct": {
        const save = this.saveFor(read.which);
        if (!save) {
          this.show({ kind: "clarify", understood: read.understood, headline: "Which entry? Echo keeps the last seven days of what it saved.", items: [], sources: [], actions: [{ id: "history", label: "See what Echo saved", kind: "history" }] });
          return true;
        }
        if (read.correction.kind === "date" && read.correction.to === null) {
          // The smallest question: which day it was, from the days that have happened.
          const days = [1, 2, 3, 4, 5, 6].map((i) => addDaysIso(today, -i)).filter((d) => !save.parts.some((p) => p.change?.k === "study" && p.change.date === d));
          this.show({ kind: "clarify", understood: read.understood, headline: "Which day was it?", items: [], sources: [], actions: [today, ...days].filter((d) => !save.parts.some((p) => p.change?.k === "study" && p.change.date === d)).slice(0, 5).map((d) => ({ id: `day-${d}`, label: d === today ? "Today" : d === addDaysIso(today, -1) ? "Yesterday" : formatDate(d), kind: "resolve" as const, resolve: { ...read, correction: { kind: "date" as const, to: d } } })) });
          return true;
        }
        const result = correctStudy(save, read.correction as Parameters<typeof correctStudy>[1], ctx.records, today, read.subjectId);
        if (!result.ok) {
          this.show({ kind: "clarify", understood: read.understood, headline: result.explain, items: [], sources: [{ label: "Daily Journal", href: result.href }], actions: [{ id: "history", label: "See what Echo saved", kind: "history" }] });
          return true;
        }
        await this.proposePlan(result.changes, { planId: `correct:${save.batch}`, title: "A correction", origin: "correction", next: null, understood: result.understood, unchanged: result.unchanged });
        return true;
      }
    }
  }

  /** The save a request means: the one just made (still the context's), or the latest one not yet undone. */
  private saveFor(which: "context" | "last"): EchoSave | null {
    const list = this.saves();
    if (which === "context") {
      const about = this.liveConversation()?.about;
      return about?.kind === "saved" ? (list.find((s) => s.batch === about.batch) ?? null) : null;
    }
    return list.find((s) => !s.undoOf && !s.undoneBy) ?? null;
  }

  /** A correction of a saved study entry, chosen in Echo's history: for review, or the reason it can't be. */
  async proposeCorrection(save: EchoSave, correction: Parameters<typeof correctStudy>[1]): Promise<ReturnType<typeof correctStudy>> {
    const ctx = this.continuityNow();
    const result = correctStudy(save, correction, ctx.records, ctx.day.today);
    if (result.ok) await this.proposePlan(result.changes, { planId: `correct:${save.batch}`, title: "A correction", origin: "correction", next: null, understood: result.understood, unchanged: result.unchanged });
    return result;
  }

  /** Undo a save: its inverse changes, for Echo's ordinary review. What can't be undone is said in the review. */
  async proposeUndo(save: EchoSave): Promise<boolean> {
    const plan = undoPlan(save, this.continuityNow().records);
    if (plan.refused) {
      const headline = plan.refused === "undone" ? "That save has already been undone." : plan.refused === "isUndo" ? "That was an undo. Echo doesn't undo an undo: record the change again if you want it back." : "Nothing in that save can be set back by Echo now.";
      this.show({ kind: "clarify", understood: "Undo a save", headline, items: plan.stays.map((x) => ({ label: x.words, detail: x.why, ...(x.href ? { href: x.href } : {}) })), sources: [], actions: [{ id: "history", label: "See what Echo saved", kind: "history" }] });
      return true;
    }
    await this.proposePlan(plan.changes, { planId: `undo:${save.batch}`, title: "Undo", origin: "undo", undoOf: save.batch, next: null, understood: `Undo what Echo saved at ${new Date(save.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} on ${formatDate(save.at.slice(0, 10))}.`, unchanged: plan.stays.map((x) => `${x.words}: ${x.why}`) });
    return true;
  }

  /** PROJECT NEXUS: where Echo was opened from, and any words to start with. */
  setLaunch(launch: EchoLaunch | null) {
    // Opened again after a save that went through in full: a fresh start at the home. An outcome
    // that still needs something (part saved, failed, not confirmed yet) stays until it's dealt with.
    const s = this.snapshot.save;
    if (s?.phase === "done" && s.report?.status === "applied" && !this.saving) this.startOver();
    this.update({ launch });
    if (launch?.text && !this.snapshot.voice.utterance) {
      if (this.snapshot.mode !== "typed") this.choose("typed");
      this.session.typed(launch.text);
    }
  }

  dismissAnswer() {
    this.update({ answer: null, followUp: null });
  }

  /* ── ECHO CONTINUITY ─────────────────────────────────────── */

  /** A panel in the workspace: the Learning Map, the planner, Foresight, the comeback. Reading only. */
  openPanel(panel: EchoPanel) {
    // Opened from an answer: the question was answered, and its words go when the panel closes.
    const u = this.snapshot.voice.utterance;
    if (this.snapshot.answer && u && !u.result && !u.applied) this.panelWords = u.id;
    // ONE ECHO: what's on screen is what "use that plan" or "actually, use five" refers to.
    if (panel.kind === "plan") this.remember({ kind: "plan", ask: panel.ask });
    else if (panel.kind === "foresight") this.remember({ kind: "scenario", ask: panel.ask.goalId || panel.ask.custom || panel.ask.revisions ? panel.ask : (this.liveConversation()?.about.kind === "goal" ? { goalId: (this.liveConversation()!.about as { goalId: string }).goalId } : panel.ask), params: panel.params, last: null });
    // LUCID: a view opened from "See my progress" or "More things Echo can do" goes back there, not to the home.
    const current = this.snapshot.panel;
    const from = !panel.from && current && current.kind !== panel.kind && (current.kind === "progress" || current.kind === "discover") ? current : panel.from;
    this.update({ panel: from ? { ...panel, from } : panel, answer: null });
  }

  /** LUCID: Back: to the view this one was opened from, when there is one, otherwise to Echo's home. */
  backPanel() {
    const from = this.snapshot.panel?.from;
    if (!from) return this.closePanel();
    this.update({ panel: from });
  }

  /* ── ECHO CONTINUITY · HORIZON ───────────────────────────── */

  /** The time the student gave: for this sitting only, and every plan and what-if made from it again. */
  setAvailability(availability: Availability) {
    this.update({ planning: { ...this.snapshot.planning, availability } });
  }

  /** How long things take, as the student said. */
  setEstimates(estimates: Estimates) {
    this.update({ planning: { ...this.snapshot.planning, estimates } });
  }

  /**
   * A plan the student chose to save, as Echo's ordinary review: each change is one of
   * Echo's own actions, reconciled and validated against the records as they are now,
   * and nothing is saved until they confirm it there.
   */
  async proposePlan(changes: PlanChange[], review: Omit<PlanReview, "changes">): Promise<void> {
    if (!changes.length) return;
    const draft = this.snapshot.voice.utterance;
    // A previous outcome on screen, or other words in the box: start a new entry first, as "Record something else" does.
    if (draft?.applied || this.snapshot.save || (draft && !draft.planned?.length)) this.startOver();
    if (this.snapshot.mode !== "typed") this.choose("typed");
    this.update({ panel: null, answer: null, followUp: null, planReview: { ...review, changes: [...changes] } });
    this.session.planned(plannedWords(changes), plannedOperations(changes), review.undoOf);
    await this.session.propose();
  }

  closePanel() {
    if (!this.snapshot.panel) return;
    // Words that only asked for this panel ("I have three hours today") have done their work: Back
    // returns to the home and its briefing, not to the request still sitting in the composer.
    const u = this.snapshot.voice.utterance;
    const asked = this.panelWords !== null && u?.id === this.panelWords && !u.result && !u.applied;
    this.panelWords = null;
    this.update({ panel: null });
    if (asked) this.clear();
  }

  /** The recommendation the home is showing first, so "Why is this relevant?" explains that one. */
  noteRecommendation(id: string | null) {
    this.shownRecommendation = id;
  }

  /** The account's sync state and open features, so answers read the context the home reads. */
  setScope(scope: AnswerScope | null) {
    this.scope = scope;
  }

  private rememberTurn(text: string, result: EchoResult, saved: boolean) {
    const accountId = this.accountIdNow();
    if (!accountId) return;
    const s = this.records.getState() as unknown as ChronicleData;
    const focus = focusOf(result, (id) => s.subjects.find((x) => x.id === id)?.name);
    const now = (this.options.clock ?? { now: () => new Date() }).now().getTime();
    this.turn = { accountId, generation: this.generationValue, at: now, text, saved, focus };
  }

  /** The person's answer to one of Echo's questions: the same request, worked out again with it. */
  async answer(changeKey: string, choice: Clarification["choice"]): Promise<void> {
    const u = this.snapshot.voice.utterance;
    if (!u) return;
    const same = (a: Clarification["choice"], b: Clarification["choice"]) =>
      a.kind === b.kind && (a.kind !== "value" || (b.kind === "value" && a.name === b.name)) && (a.kind !== "entity" || (b.kind === "entity" && a.role === b.role));
    const next = [...u.clarifications.filter((c) => !(c.changeKey === changeKey && same(c.choice, choice))), { changeKey, choice }];
    await this.session.propose(next);
    // A record picked for a name that wasn't an exact one: offer to remember the name, for this account only.
    if (choice.kind === "entity") this.offerAlias(changeKey, choice.id);
  }

  async setPermission(kind: keyof EchoPermissions, on: boolean): Promise<void> {
    this.update({ permissions: { ...this.snapshot.permissions, [kind]: on } });
    // What was proposed with the old permissions no longer stands.
    if (this.snapshot.result) await this.interpret();
  }

  /* ── selecting and saving ────────────────────────────────── */

  toggle(proposalId: string) {
    const c = this.snapshot.contract;
    if (!c || !c.approvable.includes(proposalId) || this.snapshot.save?.phase === "saving") return;
    const on = this.snapshot.selected.includes(proposalId);
    this.update({ selected: on ? withoutDependents(this.snapshot.selected, proposalId, c) : withPrerequisites([...this.snapshot.selected, proposalId], c) });
  }

  setAll(on: boolean) {
    const c = this.snapshot.contract;
    if (!c) return;
    this.update({ selected: on ? [...c.approvable] : [] });
  }

  /** The explicit save: from a pointer or a key press on the Save button, never from speech. */
  save(via: "pointer" | "keyboard"): Promise<void> {
    const run = this.runSave(via);
    this.saving = run;
    run
      .finally(() => {
        if (this.saving === run) this.saving = null;
      })
      .catch(() => undefined);
    return run;
  }

  private saving: Promise<void> | null = null;
  /** While a save is worked out again on moved records: the "saving" the screen keeps showing. */
  private holdSave: SaveState | null = null;

  private async runSave(via: "pointer" | "keyboard"): Promise<void> {
    const c = this.snapshot.contract;
    if (!c || !this.snapshot.selected.length || this.snapshot.save?.phase === "saving") return;
    let ids = withPrerequisites(this.snapshot.selected, c);
    let approval = this.session.approve(ids, via, new Date().toISOString());
    if ("refused" in approval) {
      this.update({ save: { phase: "failed", report: null, refusal: [approval.refused as ReasonCode], saved: ids } });
      this.announce("Nothing was saved.");
      return;
    }
    // PROJECT NEXUS: the records as they stand before anything is written, so the outcome can show what moved.
    const before = progressStateOf(this.records.getState() as unknown as ChronicleData);
    this.update({ save: { phase: "saving", report: null, refusal: null, saved: ids, before }, notice: null });
    this.announce("Saving.");
    try {
      let report = await this.session.execute(approval, this.executor);
      let rebased = false;
      // A signed-in account whose records moved on meanwhile: the same words, on the records as they are now.
      for (let round = 0; this.account && report && round < REBASE_ROUNDS; round++) {
        const recovered = isRefusal(report) ? report.reasons.includes("account_recovered") : report.actions.some((a) => a.reasons.includes("account_recovered"));
        if (!recovered && (isRefusal(report) || !movedOn(report))) break;
        const before = this.snapshot.result;
        const u = this.snapshot.voice.utterance;
        if (!before || !u) break;
        const metaBefore = this.runtime.proposalMeta(before);
        this.holdSave = { phase: "saving", report: null, refusal: null, saved: ids };
        let next: EchoResult | null;
        try {
          await this.account.catchUp();
          next = await this.session.propose(u.clarifications, { retry: true });
        } finally {
          this.holdSave = null;
        }
        if (!next) break;
        const metaNext = this.runtime.proposalMeta(next);
        const decision = carryOver(before, ids, next, recovered || (metaNext?.recovery ?? 0) > (metaBefore?.recovery ?? 0));
        if (decision.kind === "carry") {
          ids = decision.ids;
          this.update({ selected: ids });
          approval = this.session.approve(ids, via, new Date().toISOString());
          if (!("refused" in approval)) {
            rebased = true;
            report = await this.session.execute(approval, this.executor);
            continue;
          }
        }
        // The person confirms again: the new proposals are on screen, with what they had ticked still ticked.
        const keys = new Set(before.proposals.filter((p) => ids.includes(p.proposalId)).map((p) => p.idempotencyKey));
        const contract = this.snapshot.contract;
        const ticked = contract ? contract.approvable.filter((id) => keys.has(next!.proposals.find((p) => p.proposalId === id)?.idempotencyKey ?? "")) : [];
        const notice = decision.kind === "done" ? "already_saved" : decision.kind === "confirm" && decision.why === "recovered" ? "restored" : "changed_elsewhere";
        this.update({ save: null, notice, selected: contract ? withPrerequisites(ticked.length ? ticked : contract.approvable, contract) : [] });
        this.announce(
          notice === "already_saved"
            ? "It was already saved: nothing more to do."
            : notice === "restored"
              ? "Your records were restored from a backup since this was prepared. Check the changes again, then save."
              : "Your records changed on another device. Check the changes again, then save.",
        );
        return;
      }
      if (!report) return this.update({ save: { phase: "failed", report: null, refusal: ["not_approved"], saved: ids, message: "The proposals changed before saving." } });
      if (isRefusal(report)) {
        this.update({ save: { phase: "failed", report: null, refusal: report.reasons, saved: ids } });
        this.announce("Nothing was saved.");
        return;
      }
      this.update({ save: { phase: "done", report, refusal: null, saved: ids, before, ...(rebased ? { notice: "changed_elsewhere" as const } : {}) } });
      this.announce(saveAnnouncement(report));
      // What was saved can be followed up: "add another two kilometres".
      const u = this.snapshot.voice.utterance;
      const r = this.snapshot.result;
      if (u && r && report.status !== "refused" && report.status !== "failed" && report.status !== "cancelled") {
        this.rememberTurn(u.transcript, r, true);
        // ONE ECHO: what was just saved, for "That was History, not Polity", "I meant 40 minutes", "Undo that".
        this.remember({ kind: "saved", batch: report.batchId });
      }
    } catch (e) {
      this.holdSave = null;
      this.update({ save: { phase: "failed", report: null, refusal: null, saved: ids, message: (e as Error)?.message } });
      this.announce("Saving failed. Nothing is known to have changed.");
    }
  }

  /** After a partial save: the same request again. What was applied shows as applied; nothing applies twice. */
  async retryRemaining(): Promise<void> {
    const u = this.snapshot.voice.utterance;
    if (!u) return;
    this.update({ save: null, notice: null });
    // A signed-in account: first what the cloud has now, so a try whose answer was lost shows as saved.
    if (this.account) await this.account.catchUp();
    await this.session.propose(u.clarifications, { retry: true });
  }

  /** Starts a new entry after a save: the screen clears, the records stay. */
  startOver() {
    this.session.cancel();
    // What was said last stays (this.turn), so "add another two kilometres" still has something to refer to.
    this.update({ save: null, alias: null, selected: [], notice: null, answer: null, followUp: null, planReview: null });
  }

  /** ECHO CONTINUITY · ONE ECHO: the review's Cancel. Nothing is saved and the words go; Echo says so. */
  cancelReview() {
    this.startOver();
    this.announce("Cancelled. Nothing was saved.");
  }

  /**
   * ECHO CONTINUITY · LUCID: words a guided choice put together ("Today I studied Polity & Governance for
   * 2 hours"), read exactly as typed words are: the same interpretation, the same review, the same Confirm.
   * There is no second way to save.
   */
  async proposeWords(text: string): Promise<void> {
    const words = text.trim();
    if (!words) return;
    const draft = this.snapshot.voice.utterance;
    if (draft?.applied || this.snapshot.save || draft?.planned?.length) this.startOver();
    if (this.snapshot.mode !== "typed") this.choose("typed");
    this.update({ panel: null, answer: null, followUp: null });
    this.edit(words);
    await this.interpret();
  }

  /* ── personal words ──────────────────────────────────────── */

  private offerAlias(changeKey: string, recordId: string) {
    const r = this.snapshot.result;
    if (!r) return;
    for (const c of r.clauses) {
      for (const e of c.entities) {
        const picked = e.candidates.find((x) => x.id === recordId) ?? (e.selected?.id === recordId ? e.selected : null);
        if (!picked || picked.tier === "exact" || picked.tier === "alias") continue;
        const phrase = e.mention.trim();
        if (!phrase || phrase.toLowerCase() === picked.label.toLowerCase() || phrase.split(/\s+/).length > 5) continue;
        this.update({ alias: { phrase, label: picked.label, phase: "offer", result: null } });
        return;
      }
    }
    void changeKey;
  }

  async rememberAlias(): Promise<void> {
    const a = this.snapshot.alias;
    if (!a || a.phase !== "offer") return;
    this.update({ alias: { ...a, phase: "proposing" } });
    const r = await this.runtime.propose({ requestId: `alias-${Date.now().toString(36)}`, text: `Remember that "${a.phrase}" means ${a.label}`, permissions: { health: false, diary: false } });
    if (isRefusal(r) || !r.proposals.some((p) => p.state === "valid" && p.action === "personal.alias.set")) {
      return this.update({ alias: { ...a, phase: "failed", result: null, message: "Echo couldn't make that a personal word." } });
    }
    this.update({ alias: { ...a, phase: "confirm", result: r } });
  }

  async confirmAlias(): Promise<void> {
    const a = this.snapshot.alias;
    if (!a?.result || a.phase !== "confirm") return;
    const ids = a.result.proposals.filter((p) => p.state === "valid" && p.action === "personal.alias.set").map((p) => p.proposalId);
    const approval = this.runtime.approve(a.result, ids);
    if (isRefusal(approval) || "refused" in approval) return this.update({ alias: { ...a, phase: "failed", message: "It wasn't saved." } });
    this.update({ alias: { ...a, phase: "saving" } });
    const report = await this.runtime.execute(a.result, approval);
    const ok = !isRefusal(report) && reachedAccount(report, Boolean(this.account));
    this.update({ alias: { ...a, phase: ok ? "saved" : "failed", message: ok ? undefined : "It wasn't saved." } });
    this.announce(ok ? `Echo will read "${a.phrase}" as ${a.label} for this account.` : "The personal word wasn't saved.");
  }

  dismissAlias() {
    this.update({ alias: null });
  }

  /** This account's personal words, as the store keeps them. */
  aliases(): { id: string; phrase: string; label: string }[] {
    const s = this.records.getState() as unknown as ChronicleData;
    const labels = new Map<string, string>();
    for (const b of s.books) labels.set(b.id, b.title);
    for (const sub of s.subjects) {
      labels.set(sub.id, sub.name);
      for (const t of sub.topics) labels.set(t.id, t.name);
    }
    for (const g of s.goals) labels.set(g.id, g.title);
    for (const h of s.habits) labels.set(h.id, h.name);
    return (s.profile.echo?.aliases ?? []).map((a) => ({ id: a.id, phrase: a.phrase, label: labels.get(a.recordId) ?? "a record no longer here" }));
  }

  removeAlias(id: string | null) {
    this.records.getState().removeEchoAliases(id);
    this.announce(id ? "Personal word removed." : "Every personal word removed.");
    this.update({});
  }

  /* ── leaving ─────────────────────────────────────────────── */

  /**
   * The workspace closed: the microphone goes off now, and a download stops; a draft
   * waits in memory for when it opens again. What the person allowed (health, diary)
   * was for this sitting: it resets, and proposals made with it are worked out again
   * without it. A save already running finishes first, with what it was approved with.
   */
  closed() {
    if (["recording", "paused", "transcribing"].includes(this.session.state)) this.session.cancel();
    this.installHandle?.cancel();
    // Opened again, Echo starts at its home, not inside the Learning Map.
    if (this.snapshot.panel) this.update({ panel: null });
    const reset = () => {
      if (this.disposed) return;
      const had = this.snapshot.permissions.health || this.snapshot.permissions.diary;
      this.update({ permissions: { health: false, diary: false } });
      if (had && this.snapshot.result && this.session.state === "proposed") void this.interpret();
    };
    if (this.saving) void this.saving.finally(reset).catch(() => undefined);
    else reset();
  }

  /** The page is going away or hidden: no listening in the background. */
  hidden(going: boolean) {
    const listening = ["recording", "paused", "transcribing"].includes(this.session.state);
    if (going) {
      // Gone (or into the back-forward cache): the recording ends; a draft on screen stays in memory.
      if (listening) this.session.cancel();
    } else if (this.session.state === "recording") {
      this.session.pause();
      this.update({ interruption: "page_hidden" });
      this.announce("Paused: the page was hidden, so the microphone was turned off.");
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.generationValue++;
    this.turn = null;
    this.scope = null;
    this.shownRecommendation = null;
    this.session.onAccountChanged();
    this.session.dispose();
    this.engineInstance?.dispose();
    this.listeners.clear();
  }
}

export function saveAnnouncement(report: ExecutionReport): string {
  if (report.atomic) return accountAnnouncement(report);
  // Applied, and not undone by a save that didn't happen (a signed-in account's working copy).
  const done = report.actions.filter((a) => a.history.includes("applied_locally") && a.state !== "failed" && a.state !== "verification_failed").length;
  if (report.status === "applied") return `${done} change${done === 1 ? "" : "s"} recorded.`;
  if (report.status === "partially_applied") return `${done} of ${report.actions.length} changes recorded; the rest weren't.`;
  if (report.status === "nothing_to_do") return "Nothing needed saving: it was already recorded.";
  return "Nothing was saved.";
}

/** A signed-in account's save, said as the server left it: saved together, turned away, or not known yet. */
function accountAnnouncement(report: ExecutionReport): string {
  if (unconfirmedSave(report)) return "It isn't known yet whether this saved: your account didn't answer. Check again before saving anything else.";
  const n = report.actions.length;
  const count = (state: string) => report.actions.filter((a) => a.state === state).length;
  const conflicted = count("conflicted");
  const unread = count("cloud_synchronized");
  const saved = count("content_verified") + unread + conflicted;
  const already = count("already_applied");
  const changes = (k: number) => `${k} change${k === 1 ? "" : "s"}`;
  if (!saved && !already) return "Nothing was saved.";
  if (!saved) return "It was already saved: nothing more to do.";
  if (saved + already < n) return `${saved + already} of ${n} changes are in your account; the rest weren't saved.`;
  if (conflicted) return `${changes(saved)} saved to your account, but a record changed elsewhere at the same time. Have a look at it.`;
  if (unread) return `${changes(saved)} saved to your account. It hasn't been read back yet.`;
  return `${changes(saved)} recorded in your account.`;
}
