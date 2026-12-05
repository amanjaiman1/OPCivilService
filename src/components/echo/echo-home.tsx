"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarRange, ChevronDown, ChevronRight, CornerDownLeft, Mic, NotebookPen, Repeat, Sparkles, TrendingUp, TriangleAlert, type LucideIcon } from "lucide-react";
import { useToday } from "@/lib/hooks";
import { ECHO_LIMITS } from "@/lib/echo/config";
import { learningMemory, isAccountQuestion, type AwarenessData, type EchoAction } from "@/lib/nexus/awareness";
import { greetingOf, SHORTCUTS, type ShortcutId } from "@/lib/nexus/suggestions";
import type { Recommendation } from "@/lib/continuity/types";
import { LastRecorded } from "@/components/continuity/briefing";
import { RecommendationCard } from "@/components/continuity/recommendation-card";
import { EmptyState, FreshnessIndicator } from "@/components/continuity/primitives";
import continuityStyles from "@/components/continuity/continuity.module.css";
import { Reveal } from "@/components/flow/stage";
import { phaseOf, greetingFor } from "@/lib/genesis/day-atmosphere";
import { cn } from "@/lib/utils";
import { draftOf, type EchoController, type EchoViewState } from "./controller";
import { useEchoInternals, useEchoRecords } from "./echo-runtime";
import { useEchoAction } from "./echo-actions";
import { AnswerCard } from "./echo-answer";
import { RepeatNotice } from "./echo-tell";
import { useContinuity } from "./use-continuity";
import { ComebackCard, useComebackCard } from "./echo-comeback";
import { comebackOf } from "@/lib/continuity/comeback";
import { outcomeView } from "./presentation";
import { SPEECH_TEXT } from "./labels";
import { useFlowOrigin } from "./flow";
import type { SignatureState } from "@/components/nexus/signature-orb";
import styles from "@/components/nexus/nexus.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — Echo's home: discover, express, understand
   ECHO CONTINUITY · LUCID: zero clutter. The home holds only what a
   student needs to begin, in this order:

   1. the greeting, with one line of what Echo noticed (the last day
      recorded, named as it was);
   2. the composer, for anything, typed or spoken (it stays first:
      Phase 03 measured it against the briefing first);
   3. a line for the page Echo was opened from, when it was (its own
      action, one press away);
   4. one recommendation: what to do, why, and how to begin, with
      "Why this?" and "Not now"; the others behind "N more
      suggestions";
   5. four starting actions, each into its own flow: Record my day,
      Plan my study, What should I revise?, See my progress, with
      "More things Echo can do" (a view of its own) beside their heading.

   What remains as counts, today so far, the Learning Map and the
   what-ifs moved into "See my progress"; Discover's catalogue into its
   own view. Nothing here is worked out on typing, and nothing is saved
   from here: words go to Echo's review, and a question only reads.
   ════════════════════════════════════════════════════════════════ */

/** The orb's state, read from what the controller is really doing: never staged, never ahead of a save. */
export function signatureStateOf(state: EchoViewState, available = true, demo = false): SignatureState {
  if (!available) return "unavailable";
  const s = state.save;
  if (s?.phase === "saving") return "saving";
  if (s?.phase === "failed") return "error";
  if (s?.phase === "done" && s.report) {
    // Verified only once the outcome is: a save still syncing, or only partly made, isn't a success.
    const step = outcomeView(s, state.contract, demo).step;
    if (step === "success") return "verified";
    if (step === "failed" || step === "partial") return "error";
  }
  const v = state.voice.state;
  if (v === "recording") return "listening";
  if (v === "transcribing") return "processing";
  if (v === "proposing") return "understanding";
  if (state.voice.error && state.voice.error !== "no_speech" && v === "error") return "error";
  if (state.contract && v === "proposed") {
    const c = state.contract.counts as Record<string, number>;
    return (c.ambiguous ?? 0) + (c.needs_info ?? 0) > 0 ? "clarification" : "review";
  }
  if (state.answer) return state.answer.kind === "clarify" ? "clarification" : "answer";
  return "idle";
}

const SHORTCUT_ICON: Record<ShortcutId, LucideIcon> = { record: NotebookPen, plan: CalendarRange, revise: Repeat, progress: TrendingUp };
const PLACEHOLDER = "Ask, plan or record your preparation…";

/**
 * Opened from a page (its "Ask Echo"): that page's own next step, one press away, so the student
 * doesn't start again from the general home. Each only opens a view or asks; nothing is saved.
 */
const CONTEXT: Record<string, { from: string; actions: EchoAction[] }> = {
  goals: {
    from: "Short Term Goals",
    actions: [
      { id: "ctx-goal-fits", label: "Can I reach my goal?", kind: "foresight", scenario: {} },
      { id: "ctx-goal-new", label: "Create a goal", kind: "compose", text: "Set a goal to " },
    ],
  },
  roadmap: {
    from: "the Roadmap",
    actions: [
      { id: "ctx-plan", label: "Plan my study", kind: "plan", plan: { purpose: "week" }, choose: true },
      { id: "ctx-adjust", label: "Adjust this week's plan", kind: "plan", plan: { purpose: "adjust" } },
    ],
  },
  revision: { from: "the Revision Tracker", actions: [{ id: "ctx-revise", label: "What should I revise?", kind: "ask", text: "What should I revise today?" }] },
  subjects: {
    from: "Subject Progress",
    actions: [
      { id: "ctx-topic", label: "Record a finished topic", kind: "panel", panel: { kind: "record", what: "topic" } },
      { id: "ctx-progress", label: "See my progress", kind: "panel", panel: { kind: "progress" } },
    ],
  },
  health: { from: "My Health", actions: [{ id: "ctx-health", label: "Record health", kind: "panel", panel: { kind: "record", what: "health" } }] },
  focus: { from: "Focus", actions: [{ id: "ctx-next", label: "What should I study next?", kind: "ask", text: "What should I study next?" }] },
};

/** The records the home reads, one slice at a time (a selector returning a new object would re-render forever). */
export function useAwareness(): AwarenessData {
  const journal = useEchoRecords((s) => s.journal);
  const subjects = useEchoRecords((s) => s.subjects);
  const revisions = useEchoRecords((s) => s.revisions);
  const goals = useEchoRecords((s) => s.goals);
  const habits = useEchoRecords((s) => s.habits);
  const plans = useEchoRecords((s) => s.plans);
  const mocks = useEchoRecords((s) => s.mocks);
  const mistakes = useEchoRecords((s) => s.mistakes);
  const lifeLog = useEchoRecords((s) => s.lifeLog);
  const books = useEchoRecords((s) => s.books);
  const currentAffairs = useEchoRecords((s) => s.currentAffairs);
  const reflections = useEchoRecords((s) => s.reflections);
  const weekStart = useEchoRecords((s) => s.profile.weekStart);
  const dailyHourTarget = useEchoRecords((s) => s.profile.dailyHourTarget);
  return useMemo(
    () => ({ journal, subjects, revisions, goals, habits, plans, mocks, mistakes, lifeLog, books, currentAffairs, reflections, profile: { weekStart, dailyHourTarget } }) as unknown as AwarenessData,
    [journal, subjects, revisions, goals, habits, plans, mocks, mistakes, lifeLog, books, currentAffairs, reflections, weekStart, dailyHourTarget],
  );
}

export function EchoHome({
  state,
  controller,
  voiceOffered,
  voiceOff,
  typedOffered,
}: {
  state: EchoViewState;
  controller: EchoController;
  voiceOffered: boolean;
  voiceOff: string;
  typedOffered: boolean;
}) {
  const data = useAwareness();
  const today = useToday();
  const field = useRef<HTMLTextAreaElement>(null);
  const action = useEchoAction(controller, state);
  const markOrigin = useFlowOrigin();
  const launch = state.launch;
  const health = state.permissions.health;
  const memory = useMemo(() => learningMemory(data, today, { health }), [data, today, health]);
  const greeting = greetingOf(memory);
  const { close } = useEchoInternals();
  const continuity = useContinuity(state, controller);
  // ECHO CONTINUITY · HORIZON: after three whole days with nothing recorded, a calm welcome back.
  const comeback = useMemo(() => comebackOf(continuity.ctx), [continuity.ctx]);
  const comebackCard = useComebackCard(state, controller, comeback, continuity.ctx.day.today);
  const briefing = continuity.briefing;
  const [said, setSaid] = useState("");
  const [more, setMore] = useState(false);
  const briefingTitle = useRef<HTMLHeadingElement>(null);
  const run = (a: EchoAction, from?: Element | null) => {
    markOrigin(from ?? null);
    action.run(a, field.current);
  };
  const runRecommendation = (a: EchoAction, rec: Recommendation) => {
    if (a.kind === "link" && a.href === "#discover") {
      controller.openPanel({ kind: "discover", intention: "record" });
      return;
    }
    // Its main action means the student accepted it, which isn't the same as doing it.
    if (a.id === rec.actions[0]?.id) continuity.accept(rec);
    action.run(a, field.current);
  };
  const notNow = (rec: Recommendation) => {
    const ok = continuity.notNow(rec);
    setSaid(ok ? `Put away until its records change: ${rec.title}.` : "That suggestion has changed since it was shown. Here is the current one.");
    window.setTimeout(() => briefingTitle.current?.focus({ preventScroll: true }), 30);
  };

  const v = state.voice;
  const draft = draftOf(state);
  const text = draft ? draft.transcript : "";
  const interpreting = v.state === "proposing";
  const editable = Boolean(!draft?.applied && ["idle", "review", "proposed", "error"].includes(v.state));
  // As before the home: words said again soon can still be read; the review flags the repeat and Save waits for a yes.
  const canSend = Boolean(text.trim()) && editable && !interpreting && typedOffered && !draft?.question;
  const asking = isAccountQuestion(text);
  const send = () => {
    if (canSend) void controller.interpret();
  };
  const type = (value: string) => {
    if (state.mode !== "typed") controller.choose("typed");
    controller.edit(value);
  };
  // Typing straight away from the home, as a composer should.
  useEffect(() => {
    const id = window.setTimeout(() => field.current?.focus({ preventScroll: true }), 90);
    return () => window.clearTimeout(id);
  }, []);

  // Typed in three languages, spoken in one: said as it is (docs/continuity/03-ux.md).
  const languages = voiceOffered ? "Type in English, Hindi or Hinglish · speak in English" : "Type in English, Hindi or Hinglish";
  const phase = phaseOf(new Date());
  const interpretingError = v.error && v.error !== "no_speech" && v.state !== "proposing";
  const context = launch?.area ? CONTEXT[launch.area] : undefined;
  const gap = comeback.state === "gap";
  const others = gap ? [] : briefing.others;

  return (
    <div className={cn(styles.home, styles.scope)} data-testid="echo-home" data-area={launch?.area ?? "general"} data-phase={briefing.phase}>
      <header className={styles.greeting}>
        <div className="min-w-0">
          <p className={styles.eyebrow}>{greetingFor(phase)}</p>
          <h3 className={styles.title} data-stage-heading tabIndex={-1} data-testid="echo-greeting">
            {greeting.title}
          </h3>
          <div className={cn(continuityStyles.scope, "mt-1")} data-testid="echo-greeting-line">
            {briefing.isNew ? (
              // A new account: what Echo is for, in one sentence, and no history claimed.
              <p className={styles.line} data-testid="echo-purpose">
                Echo helps you record, plan and revise your preparation. Start with one of these, or just type.
              </p>
            ) : (
              <LastRecorded briefing={briefing} compact />
            )}
          </div>
        </div>
      </header>

      <div className={styles.composer}>
        <label className="sr-only" htmlFor="echo-composer">
          Tell Echo, or ask it
        </label>
        <textarea
          id="echo-composer"
          ref={field}
          className={styles.field}
          value={text}
          onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          // ONE ECHO: with the keyboard up on a small phone, the whole box (its Review button too) is brought into view, once the keyboard has risen.
          onFocus={(e) => {
            const box = e.currentTarget.parentElement;
            window.setTimeout(() => box?.scrollIntoView({ block: "nearest" }), 250);
          }}
          readOnly={!editable || interpreting || !typedOffered}
          placeholder={PLACEHOLDER}
          maxLength={ECHO_LIMITS.maxInputChars}
          rows={2}
          spellCheck
          data-testid="echo-transcript-text"
          aria-describedby="echo-composer-hint"
        />
        <div className={styles.composerBar}>
          <span id="echo-composer-hint" className={styles.composerHint} data-testid="echo-composer-hint">
            {asking ? (
              "A question: answered from your records, nothing changes"
            ) : (
              <>
                {languages}
                <span className="max-sm:hidden"> · Enter to review</span>
              </>
            )}
          </span>
          <div className={styles.composerActions}>
            {voiceOffered && (
              <button type="button" className={styles.micButton} onClick={() => controller.choose("voice")} aria-label="Speak instead" title="Speak instead" data-testid="echo-choose-voice">
                <Mic className="h-4 w-4" aria-hidden />
              </button>
            )}
            <button type="button" className={styles.send} onClick={send} disabled={!canSend} data-testid="echo-read" aria-busy={interpreting}>
              {interpreting ? "Reading…" : asking ? "Ask" : "Review"}
              {!interpreting && <CornerDownLeft className="h-4 w-4" aria-hidden />}
            </button>
          </div>
        </div>
      </div>

      {state.followUp && (
        <p className={styles.understood} data-kind={state.followUp.kind} role="status" data-testid="echo-followup">
          {state.followUp.kind === "rewrite" ? (
            <span>
              <strong>Read with what you said before.</strong> {state.followUp.explain}
            </span>
          ) : (
            <span>
              <strong>Echo can&apos;t tell what that refers to.</strong> {state.followUp.explain}
            </span>
          )}
        </p>
      )}
      {draft?.repeatOf && !draft.repeatConfirmed && !draft.applied && <RepeatNotice controller={controller} className="mt-0" />}
      {interpretingError && (
        <p className={styles.understood} data-kind="unclear" role="alert" data-testid="echo-error" data-code={v.error ?? ""}>
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{v.error === "account_changed" ? SPEECH_TEXT.account_changed : "Echo couldn't read that just now. Nothing was changed. Try again."}</span>
        </p>
      )}

      {state.answer && <AnswerCard answer={state.answer} state={state} controller={controller} />}

      {state.answer ? null : !text.trim() && (
        <>
          {context && (
            <div className={styles.context} data-testid="echo-context" data-area={launch?.area}>
              <span className={styles.contextFrom}>From {context.from}</span>
              <div className={styles.contextActions}>
                {context.actions.map((a) => (
                  <button key={a.id} type="button" className={styles.contextAction} onClick={(e) => run(a, e.currentTarget)} data-testid="echo-context-action" data-kind={a.kind}>
                    {a.label}
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </button>
                ))}
              </div>
            </div>
          )}

          <section aria-labelledby="echo-briefing-title" className={cn(continuityStyles.scope, styles.next)} data-testid="echo-briefing" data-phase={briefing.phase}>
            <div className={styles.nextHead}>
              <h4 id="echo-briefing-title" ref={briefingTitle} tabIndex={-1} className={styles.sectionLabel}>
                {briefing.phase === "loading" ? "Your next step" : gap ? "Welcome back" : briefing.primary?.class === 5 ? "Ways to begin" : "Your next step"}
              </h4>
              <FreshnessIndicator sync={briefing.sync} loading={briefing.phase === "loading"} onRefresh={continuity.refresh ?? undefined} refreshing={continuity.refreshing} />
            </div>
            {(briefing.sync.state === "offline" || briefing.sync.state === "paused") && <EmptyState kind="stale" />}
            {briefing.phase === "loading" ? (
              <EmptyState kind="loading" />
            ) : gap ? (
              // The welcome back is the one thing to do: nothing competes with it (LUCID §17).
              <ComebackCard comeback={comeback} onTime={comebackCard.onTime} onUnrecorded={comebackCard.onUnrecorded} onSkip={comebackCard.onSkip} />
            ) : briefing.primary ? (
              <RecommendationCard key={briefing.primary.id} rec={briefing.primary} primary onAction={runRecommendation} onNotNow={briefing.primary.class < 5 ? notNow : undefined} onEvidenceLink={close} />
            ) : (
              <p className={continuityStyles.fine} data-testid="echo-briefing-clear">
                Nothing is pressing in your records right now.
              </p>
            )}
            {others.length > 0 && (
              <>
                <button type="button" className={continuityStyles.quiet} aria-expanded={more} aria-controls="echo-more-suggestions" onClick={() => setMore((m) => !m)} data-testid="echo-more-suggestions-toggle">
                  {more ? "Fewer suggestions" : `${others.length} more ${others.length === 1 ? "suggestion" : "suggestions"}`}
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                </button>
                <Reveal open={more} id="echo-more-suggestions">
                  <div className={continuityStyles.recs} data-testid="echo-briefing-others">
                    {others.map((r) => (
                      <RecommendationCard key={r.id} rec={r} onAction={runRecommendation} onNotNow={r.class < 5 ? notNow : undefined} onEvidenceLink={close} />
                    ))}
                  </div>
                </Reveal>
              </>
            )}
            {briefing.hidden > 0 && (
              <p className={continuityStyles.fine} data-testid="echo-briefing-hidden">
                {briefing.hidden === 1 ? "One suggestion you set aside isn't shown." : `${briefing.hidden} suggestions you set aside aren't shown.`} {briefing.hidden === 1 ? "It comes" : "They come"} back when {briefing.hidden === 1 ? "its" : "their"} records change.
              </p>
            )}
            {briefing.withheldHealthGoals > 0 && (
              <p className={continuityStyles.fine} data-testid="echo-briefing-withheld">
                {briefing.withheldHealthGoals === 1 ? "A goal read from My Health isn't" : `${briefing.withheldHealthGoals} goals read from My Health aren't`} included without your permission to read health readings.
              </p>
            )}
            <p className="sr-only" role="status" aria-live="polite" data-testid="echo-briefing-said">
              {said}
            </p>
          </section>

          <section aria-labelledby="echo-start-title" className="grid gap-1.5">
            {/* The four starting actions, and everything else Echo does one press away, beside their heading. */}
            <div className={styles.nextHead}>
              <h4 id="echo-start-title" className={styles.sectionLabel}>
                Start here
              </h4>
              <button type="button" className={styles.discoverToggle} onClick={(e) => run({ id: "more", label: "More things Echo can do", kind: "panel", panel: { kind: "discover" } }, e.currentTarget)} data-testid="echo-discover-toggle">
                <Sparkles className="h-4 w-4" aria-hidden />
                More things Echo can do
                <ChevronRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <div className={styles.shortcuts}>
              {SHORTCUTS.map((s) => {
                const Icon = SHORTCUT_ICON[s.id];
                return (
                  <button key={s.id} type="button" className={styles.shortcut} onClick={(e) => run(s.action, e.currentTarget)} data-testid="echo-shortcut" data-shortcut={s.id} data-kind={s.action.kind}>
                    <Icon className={cn(styles.shortcutIcon, "h-4 w-4")} aria-hidden />
                    <span className={styles.shortcutLabel}>{s.label}</span>
                    <span className={styles.shortcutHint}>{s.hint}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}

      {!voiceOffered && (
        <p className={styles.fine} data-testid="echo-voice-off">
          {voiceOff} Typing does everything voice does.
        </p>
      )}
      {!typedOffered && (
        <p className={styles.fine} data-testid="echo-typed-off">
          Typing to Echo is paused for your account just now. Your words stay here.
        </p>
      )}
    </div>
  );
}
