"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarRange,
  ChevronDown,
  CornerDownLeft,
  Dumbbell,
  Flag,
  Library,
  ListChecks,
  MessageCircleQuestion,
  Mic,
  Repeat,
  Timer,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { useToday } from "@/lib/hooks";
import { ECHO_LIMITS } from "@/lib/echo/config";
import { learningMemory, isAccountQuestion, type AwarenessData } from "@/lib/nexus/awareness";
import { discoverCatalogue, exampleNames, greetingOf, SHORTCUTS, suggestionCards, type CapabilityId } from "@/lib/nexus/suggestions";
import { phaseOf, greetingFor } from "@/lib/genesis/day-atmosphere";
import { cn } from "@/lib/utils";
import { draftOf, type EchoController, type EchoViewState } from "./controller";
import { useEchoRecords } from "./echo-runtime";
import { useEchoAction } from "./echo-actions";
import { AnswerCard } from "./echo-answer";
import { RepeatNotice } from "./echo-tell";
import { SPEECH_TEXT } from "./labels";
import { SignatureOrb, type SignatureState } from "@/components/nexus/signature-orb";
import styles from "@/components/nexus/nexus.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — Echo's home: discover, express, understand
   What opens first. One greeting that mentions the records only when
   they say something; the signature orb, showing what Echo is really
   doing; one composer for anything (a day to record, a goal to set, a
   question about progress, a follow-up to what was said last); the most
   useful one to three suggestions, each with its reason; four shortcuts;
   and Discover Echo, every example of which is run by a test.

   Choosing an example or a suggestion only fills the composer: nothing
   is sent, and nothing is saved, until the student presses Review and
   then Confirm. A question is answered here from the records and writes
   nothing.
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
  daily: BookOpen,
  goals: Flag,
  habits: Repeat,
  health: Dumbbell,
  topics: ListChecks,
  planning: CalendarRange,
  progress: MessageCircleQuestion,
  focus: Timer,
  library: Library,
};

const AREA_CATEGORY: Record<string, CapabilityId> = { goals: "goals", health: "health", subjects: "topics", revision: "topics", focus: "focus", roadmap: "planning" };
const AREA_PLACEHOLDER: Record<string, string> = {
  goals: "For example: I want to run 30 km this week",
  health: "For example: I ran 4 km today",
  subjects: "For example: I completed Fundamental Rights in Polity today",
  revision: "For example: Which topics are due for revision?",
  focus: "For example: What should I focus on next? I have 45 minutes",
  roadmap: "For example: Add Modern History revision to this week's Roadmap",
};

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
  const cards = useMemo(() => suggestionCards(data, today, { health }).filter((c) => c.action.kind !== "focus" || action.focusAvailable), [data, today, health, action.focusAvailable]);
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

  const order = launch?.area && AREA_CATEGORY[launch.area] ? [AREA_CATEGORY[launch.area], ...SHORTCUTS.map((s) => s.id).filter((id) => id !== AREA_CATEGORY[launch.area!])] : SHORTCUTS.map((s) => s.id);
  const shortcuts = order.slice(0, 4).map((id) => SHORTCUTS.find((s) => s.id === id) ?? { id, label: catalogue.find((c) => c.id === id)?.title ?? id, hint: catalogue.find((c) => c.id === id)?.summary.split(";")[0] ?? "" });
  const shownCategory = catalogue.find((c) => c.id === discover);
  const phase = phaseOf(new Date());
  const interpretingError = v.error && v.error !== "no_speech" && v.state !== "proposing";

  return (
    <div className={cn(styles.home, styles.scope)} data-testid="echo-home" data-area={launch?.area ?? "general"}>
      <header className={styles.greeting}>
        <SignatureOrb state={signatureStateOf(state, typedOffered || voiceOffered)} />
        <div className="min-w-0">
          <p className={styles.eyebrow}>{greetingFor(phase)}</p>
          <h3 className={styles.title} data-stage-heading tabIndex={-1} data-testid="echo-greeting">
            {greeting.title}
          </h3>
          {greeting.line && (
            <p className={styles.line} data-personal={greeting.personal ? "true" : "false"} data-testid="echo-greeting-line">
              {greeting.line}
            </p>
          )}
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
          readOnly={!editable || interpreting || !typedOffered}
          placeholder={(launch?.area && AREA_PLACEHOLDER[launch.area]) || "Tell Echo what you did, set a goal, or ask about your progress"}
          maxLength={ECHO_LIMITS.maxInputChars}
          rows={2}
          spellCheck
          data-testid="echo-transcript-text"
          aria-describedby="echo-composer-hint"
        />
        <div className={styles.composerBar}>
          <span id="echo-composer-hint" className={styles.composerHint}>
            {asking ? "A question: answered from your records, nothing changes" : "English, Hindi or Hinglish · Enter to review"}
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
          {cards.length > 0 && (
            <section aria-labelledby="echo-suggestions-title" className="grid gap-2">
              <h4 id="echo-suggestions-title" className={styles.sectionLabel}>
                {memory.hasAnyRecord ? "Suggested from your records" : "Ways to begin"}
              </h4>
              <div className={styles.cards} data-count={String(cards.length)} data-testid="echo-suggestions">
                {cards.map((c, i) => (
                  <button
                    key={c.id}
                    type="button"
                    className={styles.card}
                    data-primary={i === 0 ? "true" : "false"}
                    onClick={() => (c.action.kind === "link" && c.action.href === "#discover" ? setDiscover("daily") : action.run(c.action, field.current))}
                    data-testid="echo-suggestion"
                  >
                    <span className="min-w-0">
                      <span className={styles.cardTitle}>{c.title}</span>
                      <span className={cn(styles.cardReason, "block")}>{c.reason}</span>
                    </span>
                    <span className={styles.cardGo}>
                      {c.action.label}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <section aria-label="What Echo can do" className="grid gap-2">
            <div className={styles.shortcuts}>
              {shortcuts.map((s) => {
                const Icon = CATEGORY_ICON[s.id];
                return (
                  <button key={s.id} type="button" className={styles.shortcut} aria-pressed={discover === s.id} onClick={() => setDiscover((d) => (d === s.id ? null : s.id))} data-testid="echo-shortcut" data-category={s.id}>
                    <Icon className={cn(styles.shortcutIcon, "h-4 w-4")} aria-hidden />
                    <span className={styles.shortcutLabel}>{s.label}</span>
                    <span className={styles.shortcutHint}>{s.hint}</span>
                  </button>
                );
              })}
            </div>
            <button type="button" className={styles.discoverToggle} aria-expanded={discover !== null} aria-controls="echo-discover" onClick={() => setDiscover((d) => (d === null ? "daily" : null))} data-testid="echo-discover-toggle">
              {discover === null ? "Discover everything Echo can do" : "Hide what Echo can do"}
              <ChevronDown className={cn("h-4 w-4 transition-transform", discover !== null && "rotate-180")} aria-hidden />
            </button>
          </section>

          {discover !== null && shownCategory && (
            <section id="echo-discover" className={styles.discover} aria-label="Discover Echo" data-testid="echo-discover">
              <div className={styles.chips} role="group" aria-label="Kinds of things Echo does">
                {catalogue.map((c) => (
                  <button key={c.id} type="button" className={styles.chip} aria-pressed={c.id === discover} onClick={() => setDiscover(c.id)}>
                    {c.title}
                  </button>
                ))}
              </div>
              <p className={styles.categorySummary}>{shownCategory.summary}</p>
              <ul className={styles.examples}>
                {shownCategory.examples.map((ex) => (
                  <li key={ex.text}>
                    <button type="button" className={styles.example} onClick={() => pick(ex.text)} data-testid="echo-example">
                      <span className={styles.exampleText}>{ex.text}</span>
                      <span className={styles.exampleDoes}>
                        {ex.does}
                        <span className={styles.exampleKind}>{ex.kind === "ask" ? "· answers only" : "· you review it first"}</span>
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
