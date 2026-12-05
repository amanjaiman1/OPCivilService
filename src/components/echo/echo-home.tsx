"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  CalendarRange,
  ChevronDown,
  CornerDownLeft,
  Flag,
  Map as MapIcon,
  Compass,
  Mic,
  NotebookPen,
  Repeat,
  Sunrise,
  Telescope,
  TrendingUp,
  TriangleAlert,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { useToday } from "@/lib/hooks";
import { ECHO_LIMITS } from "@/lib/echo/config";
import { learningMemory, isAccountQuestion, type AwarenessData, type EchoAction } from "@/lib/nexus/awareness";
import { discoverCatalogue, exampleNames, greetingOf, SHORTCUTS, type CapabilityId, type DiscoverExample, type ShortcutId } from "@/lib/nexus/suggestions";
import type { Recommendation } from "@/lib/continuity/types";
import { LastRecorded, Remaining } from "@/components/continuity/briefing";
import { RecommendationCard } from "@/components/continuity/recommendation-card";
import { EmptyState, FreshnessIndicator } from "@/components/continuity/primitives";
import continuityStyles from "@/components/continuity/continuity.module.css";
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
import { SPEECH_TEXT } from "./labels";
import type { SignatureState } from "@/components/nexus/signature-orb";
import styles from "@/components/nexus/nexus.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — Echo's home: discover, express, understand
   What opens first. One greeting that mentions the records only when
   they say something; the signature orb, showing what Echo is really
   doing; one composer for anything (a day to record, a goal to set, a
   question about progress, a follow-up to what was said last); the most
   useful one to three suggestions, each with its reason; four shortcuts;
   and Discover Echo, every example of which is run by a test.

   ECHO CONTINUITY: the greeting is followed by what was last recorded
   (yesterday only when it was yesterday), and the suggestions are the
   daily briefing: what remains, the one recommendation to do next with
   its actions, "Not now" and "Why?", and at most two more, all from the
   priority engine (lib/continuity). Nothing is worked out while the
   records are loading, and nothing on typing.

   Choosing an example or a suggestion only fills the composer: nothing
   is sent, and nothing is saved, until the student presses Review and
   then Confirm. A question is answered here from the records and writes
   nothing.

   ECHO CONTINUITY · ONE ECHO: the identity is the workspace header's
   orb (echo-workspace.tsx), which shows the real state in every step,
   so the home starts with the greeting. The composer comes before the
   briefing (docs/continuity/03-ux.md: typing never moves it, and it is
   in the first screen at 320 px). The four shortcuts are actions:
   words to finish, the plan for today, and one question. Discover is
   by what the student wants to do, not by page.
   ════════════════════════════════════════════════════════════════ */

/** The orb's state, read from what the controller is really doing: never staged. */
export function signatureStateOf(state: EchoViewState, available = true): SignatureState {
  if (!available) return "unavailable";
  if (state.save?.phase === "saving") return "saving";
  if (state.save?.phase === "done" && state.save.report && ["applied", "conflicted"].includes(state.save.report.status)) return "verified";
  const v = state.voice.state;
  if (v === "recording") return "listening";
  if (v === "transcribing") return "processing";
  if (v === "proposing") return "understanding";
  if (state.contract && v === "proposed") {
    const c = state.contract.counts as Record<string, number>;
    return (c.ambiguous ?? 0) + (c.needs_info ?? 0) > 0 ? "clarification" : "review";
  }
  return "idle";
}


const CATEGORY_ICON: Record<CapabilityId, LucideIcon> = {
  record: NotebookPen,
  progress: TrendingUp,
  continue: BookOpen,
  plan: CalendarRange,
  recover: Sunrise,
  foresight: Telescope,
  correct: Undo2,
};
const SHORTCUT_ICON: Record<ShortcutId, LucideIcon> = { record: NotebookPen, goal: Flag, plan: CalendarRange, revise: Repeat };
/** What sending an example does, said beside it. */
const KIND_TEXT: Record<DiscoverExample["kind"], string> = {
  ask: "· answers only",
  plan: "· shows a plan, saves nothing",
  record: "· you review it first",
  create: "· you review it first",
  change: "· you review it first",
  correct: "· you review it first",
};

/**
 * Opened from a page: Discover on what that page is for, with examples written from the account's own
 * syllabus. (ONE ECHO: the composer's placeholder is the same everywhere; the page's examples are Discover's.)
 */
const AREA_CATEGORY: Record<string, CapabilityId> = { goals: "plan", health: "record", subjects: "continue", revision: "continue", focus: "continue", roadmap: "plan" };
const PLACEHOLDER = "Ask, plan or record your preparation…";

/** The records the home reads, one slice at a time (a selector returning a new object would re-render forever). */
function useAwareness(): AwarenessData {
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
  const briefingTitle = useRef<HTMLHeadingElement>(null);
  const runRecommendation = (a: EchoAction, rec: Recommendation) => {
    if (a.kind === "link" && a.href === "#discover") {
      setDiscover("record");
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
  const names = useMemo(() => exampleNames(data, today), [data, today]);
  const catalogue = useMemo(() => discoverCatalogue(names), [names]);
  const [discover, setDiscover] = useState<CapabilityId | null>(() => (launch?.area && AREA_CATEGORY[launch.area] ? AREA_CATEGORY[launch.area] : null));
  useEffect(() => {
    if (launch?.area && AREA_CATEGORY[launch.area]) setDiscover(AREA_CATEGORY[launch.area]);
  }, [launch?.area]);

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
  const pick = (value: string) => {
    type(value);
    window.setTimeout(() => {
      const el = field.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }, 30);
  };
  // Typing straight away from the home, as a composer should.
  useEffect(() => {
    const id = window.setTimeout(() => field.current?.focus({ preventScroll: true }), 90);
    return () => window.clearTimeout(id);
  }, []);

  const shownCategory = catalogue.find((c) => c.id === discover);
  // Typed in three languages, spoken in one: said as it is (docs/continuity/03-ux.md).
  const languages = voiceOffered ? "Type in English, Hindi or Hinglish · speak in English" : "Type in English, Hindi or Hinglish";
  const phase = phaseOf(new Date());
  const interpretingError = v.error && v.error !== "no_speech" && v.state !== "proposing";

  return (
    <div className={cn(styles.home, styles.scope)} data-testid="echo-home" data-area={launch?.area ?? "general"}>
      <header className={styles.greeting}>
        <div className="min-w-0">
          <p className={styles.eyebrow}>{greetingFor(phase)}</p>
          <h3 className={styles.title} data-stage-heading tabIndex={-1} data-testid="echo-greeting">
            {greeting.title}
          </h3>
          <div className={cn(continuityStyles.scope, "mt-1.5")} data-testid="echo-greeting-line">
            <LastRecorded briefing={briefing} />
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
          <section aria-labelledby="echo-briefing-title" className={cn(continuityStyles.scope, continuityStyles.briefing)} data-testid="echo-briefing" data-phase={briefing.phase}>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <h4 id="echo-briefing-title" ref={briefingTitle} tabIndex={-1} className={styles.sectionLabel}>
                {briefing.phase === "loading" ? "Your briefing" : briefing.primary?.class === 5 ? "Ways to begin" : "Next, from your records"}
              </h4>
              <FreshnessIndicator sync={briefing.sync} loading={briefing.phase === "loading"} onRefresh={continuity.refresh ?? undefined} refreshing={continuity.refreshing} />
            </div>
            {(briefing.sync.state === "offline" || briefing.sync.state === "paused") && <EmptyState kind="stale" />}
            {briefing.phase === "loading" ? (
              <EmptyState kind="loading" />
            ) : (
              <>
                {comeback.state === "gap" && <ComebackCard comeback={comeback} onTime={comebackCard.onTime} onUnrecorded={comebackCard.onUnrecorded} onSkip={comebackCard.onSkip} />}
                {comeback.state !== "gap" && <Remaining briefing={briefing} />}
                {briefing.primary ? (
                  <RecommendationCard rec={briefing.primary} primary onAction={runRecommendation} onNotNow={briefing.primary.class < 5 ? notNow : undefined} onEvidenceLink={close} />
                ) : (
                  <p className={continuityStyles.fine} data-testid="echo-briefing-clear">
                    Nothing is pressing in your records right now.
                  </p>
                )}
                {briefing.others.length > 0 && comeback.state !== "gap" && (
                  <div className={continuityStyles.recs} data-testid="echo-briefing-others">
                    {briefing.others.map((r) => (
                      <RecommendationCard key={r.id} rec={r} onAction={runRecommendation} onNotNow={r.class < 5 ? notNow : undefined} onEvidenceLink={close} />
                    ))}
                  </div>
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
              </>
            )}
            <div className="flex flex-wrap gap-x-1 gap-y-0.5">
              <button type="button" className={continuityStyles.quiet} onClick={() => controller.openPanel({ kind: "learning", subjectId: null })} data-testid="echo-open-map">
                <MapIcon className="h-3.5 w-3.5" aria-hidden />
                Open the Learning Map
              </button>
              {/* ONE ECHO: planning today is the "Plan today" shortcut below, once. */}
              <button type="button" className={continuityStyles.quiet} onClick={() => controller.openPanel({ kind: "foresight", ask: {}, params: {} })} data-testid="echo-open-foresight">
                <Compass className="h-3.5 w-3.5" aria-hidden />
                What if…
              </button>
            </div>
            <p className="sr-only" role="status" aria-live="polite" data-testid="echo-briefing-said">
              {said}
            </p>
          </section>

          <section aria-labelledby="echo-shortcuts-title" className="grid gap-2">
            <h4 id="echo-shortcuts-title" className="sr-only">
              Shortcuts
            </h4>
            <div className={styles.shortcuts}>
              {SHORTCUTS.map((s) => {
                const Icon = SHORTCUT_ICON[s.id];
                return (
                  <button key={s.id} type="button" className={styles.shortcut} onClick={() => action.run(s.action, field.current)} data-testid="echo-shortcut" data-shortcut={s.id} data-kind={s.action.kind}>
                    <Icon className={cn(styles.shortcutIcon, "h-4 w-4")} aria-hidden />
                    <span className={styles.shortcutLabel}>{s.label}</span>
                    <span className={styles.shortcutHint}>{s.hint}</span>
                  </button>
                );
              })}
            </div>
            <button type="button" className={styles.discoverToggle} aria-expanded={discover !== null} aria-controls="echo-discover" onClick={() => setDiscover((d) => (d === null ? "record" : null))} data-testid="echo-discover-toggle">
              {discover === null ? "Discover what Echo can do" : "Hide what Echo can do"}
              <ChevronDown className={cn("h-4 w-4 transition-transform", discover !== null && "rotate-180")} aria-hidden />
            </button>
          </section>

          {discover !== null && shownCategory && (
            <section id="echo-discover" className={styles.discover} aria-label="Discover Echo" data-testid="echo-discover" data-category={discover}>
              <div className={styles.chips} role="group" aria-label="What you want to do">
                {catalogue.map((c) => {
                  const Icon = CATEGORY_ICON[c.id];
                  return (
                    <button key={c.id} type="button" className={styles.chip} aria-pressed={c.id === discover} onClick={() => setDiscover(c.id)} data-testid="echo-discover-intention" data-category={c.id}>
                      <Icon className="h-3.5 w-3.5" aria-hidden />
                      {c.title}
                    </button>
                  );
                })}
              </div>
              <p className={styles.categorySummary}>{shownCategory.summary}</p>
              <ul className={styles.examples}>
                {shownCategory.examples.map((ex) => (
                  <li key={ex.text}>
                    <button type="button" className={styles.example} onClick={() => pick(ex.text)} data-testid="echo-example" data-kind={ex.kind}>
                      <span className={styles.exampleText}>{ex.text}</span>
                      <span className={styles.exampleDoes}>
                        {ex.does}
                        <span className={styles.exampleKind}>{KIND_TEXT[ex.kind]}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className={styles.fine}>Choosing an example puts it in the box above for you to change. Nothing is sent or saved until you review it and confirm.</p>
            </section>
          )}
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
      <p className={styles.fine}>Your words stay on this device until you confirm a change. Questions only read your records.</p>
    </div>
  );
}
