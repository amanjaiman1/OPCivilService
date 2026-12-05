"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, CalendarDays, Mic, MicOff, Settings2, ShieldCheck, Timer } from "lucide-react";
import { format } from "date-fns";
import { StageIndicator, useKeyboardInset, useStageFocus } from "@/components/flow/stage";
import { useWalkthrough } from "@/components/walkthrough/walkthrough-context";
import { LumenGlyph } from "@/components/walkthrough/lumen-glyph";
import { dateGate, gateKey, withDay } from "@/lib/project-one/echo-gate";
import type { ISODate } from "@/lib/types";
import { cn } from "@/lib/utils";
import { echoVoiceOffered } from "./availability";
import { draftOf } from "./controller";
import { DoneStage } from "./echo-outcome";
import { ReviewStage } from "./echo-review";
import { EchoInternalsProvider, useEchoState, type EchoRuntimeHandle } from "./echo-runtime";
import { EchoSettings } from "./echo-settings";
import { TellStage } from "./echo-tell";
import { choicesKey, ECHO_STEPS, echoStage, type EchoStage, type FlowChoices } from "./presentation";
import styles from "./echo.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ONE — Echo inside Your day
   Echo's own stages (FLOW's Tell → Review → Done), on the account's one
   Echo runtime, shown inside Daily Capture instead of in a dialog of
   their own: one dialog, one focus trap, one Escape. Saving is Echo's
   own reviewed, server-authorised save (echo_commit for an account);
   Your day only reads what Echo saved, afterwards, to keep its draft in
   step (lib/project-one/reconcile.ts).

   Before Echo's changes can be saved from here, the day each one goes
   to is checked against the day open in Your day
   (lib/project-one/echo-gate.ts): a sentence without a day means
   today, and the student may be editing another one. Saving waits
   until the day is put in the words or the days Echo found are
   confirmed, for this review and this open day only.
   ════════════════════════════════════════════════════════════════ */

const fresh = (key: string): FlowChoices => ({ key, skipped: [], declined: [], editing: false });
const longDay = (d: ISODate) => format(new Date(`${d}T00:00:00`), "EEEE d MMMM");

export function EchoEmbedded({
  handle,
  day,
  today,
  onBack,
  manualNote,
}: {
  handle: EchoRuntimeHandle;
  /** The day open in Your day. */
  day: ISODate;
  today: ISODate;
  /** Back to Your day's overview: the microphone turns off, Echo's words wait in memory. */
  onBack: () => void;
  /** Unsaved entries in Your day that Echo can't see, said once. */
  manualNote: string | null;
}) {
  const { controller, mode, focusActive, paused, inputs, sample } = handle;
  const state = useEchoState(controller);
  const [view, setView] = useState<"flow" | "settings">("flow");
  const walkthrough = useWalkthrough();
  const demo = mode === "demo";
  const voiceOff = echoVoiceOffered() ? "Voice isn't switched on for your account yet." : "Voice isn't offered in this version.";
  const v = state.voice;
  const root = useRef<HTMLDivElement>(null);

  // The walkthrough plays over Echo: nothing listens behind it.
  useEffect(() => {
    if (walkthrough.isOpen && v.state === "recording") controller.pause();
  }, [walkthrough.isOpen, v.state, controller]);

  const key = choicesKey(state);
  const [stored, setStored] = useState<FlowChoices>(() => fresh(key));
  const choices = stored.key === key ? stored : fresh(key);
  const setChoices = useCallback((patch: Partial<FlowChoices>) => setStored((c) => ({ ...(c.key === key ? c : fresh(key)), ...patch })), [key]);

  const [justInstalled, setJustInstalled] = useState(false);
  useEffect(() => {
    if (state.engine.phase === "installing") setJustInstalled(true);
    else if (state.engine.phase === "not_installed" || state.engine.phase === "install_failed") setJustInstalled(false);
  }, [state.engine.phase]);
  useEffect(() => {
    if (v.state !== "idle") setJustInstalled(false);
  }, [v.state]);

  const previous = useRef<EchoStage | null>(null);
  const stage = echoStage(state, previous.current, choices.editing);
  useEffect(() => {
    previous.current = stage;
  });
  useEffect(() => {
    if (choices.editing && (v.state !== "proposed" || !state.contract)) setChoices({ editing: false });
  }, [choices.editing, v.state, state.contract, setChoices]);

  const shown = view === "settings" ? "settings" : stage;
  useStageFocus(root, shown);
  const keyboard = useKeyboardInset(root);

  /* ── which day Echo writes to ─────────────────────────────── */
  const words = draftOf(state)?.transcript ?? "";
  const gate = stage === "review" && state.save?.phase !== "saving" ? dateGate(state.contract, state.selected, day, words) : null;
  const [kept, setKept] = useState<string | null>(null);
  const keyNow = gateKey(state.contract, day);
  const held = Boolean(gate) && kept !== keyNow;
  const internals = useMemo(
    () => ({
      ...handle,
      close: onBack,
      embedded: true,
      gate: held && gate ? { reason: `Choose the day above first: this would save to ${gate.others.map(longDay).join(" and ")}, not ${longDay(day)}.` } : null,
    }),
    [handle, onBack, held, gate, day],
  );
  const useDay = () => {
    controller.edit(withDay(words, day));
    void controller.interpret();
  };

  return (
    <EchoInternalsProvider value={internals}>
      <div
        ref={root}
        className={cn(styles.workspace, "flex min-h-0 flex-1 flex-col")}
        data-testid="echo-workspace"
        data-embedded="true"
        data-voice-state={v.state}
        data-voice-error={v.error ?? ""}
        data-engine={state.engine.phase}
        data-stage={shown}
        data-keyboard={keyboard ? "open" : "closed"}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
          <button type="button" onClick={onBack} className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-[0.84rem] font-semibold text-paper/75 hover:bg-paper/[0.05] hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" data-testid="echo-back-to-day">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Your day
          </button>
          <div className={styles.tools}>
            <span className={styles.mic} data-on={v.microphoneOn ? "true" : "false"} data-testid="echo-mic-indicator">
              {v.microphoneOn ? <Mic className="h-3.5 w-3.5" aria-hidden /> : <MicOff className="h-3.5 w-3.5" aria-hidden />}
              <span className={cn(!v.microphoneOn && "max-sm:sr-only")}>{v.microphoneOn ? "Microphone on" : "Microphone off"}</span>
            </span>
            {!sample && (
              <button
                type="button"
                className={styles.round}
                onClick={() => walkthrough.open("echo")}
                onPointerEnter={walkthrough.prepare}
                onFocus={walkthrough.prepare}
                aria-haspopup="dialog"
                aria-expanded={walkthrough.isOpen}
                aria-label="Show me how Echo works"
                title="Show me how Echo works: a short lesson on example records. Nothing is saved."
                data-walkthrough-button=""
              >
                <LumenGlyph className="h-[1.05rem] w-[1.05rem]" />
              </button>
            )}
            <button type="button" className={styles.round} onClick={() => setView((x) => (x === "settings" ? "flow" : "settings"))} aria-pressed={view === "settings"} aria-label="Echo settings" title="Settings" data-testid="echo-settings-button">
              <Settings2 className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>

        {view === "flow" && <StageIndicator steps={ECHO_STEPS} current={stage} label="Echo's steps" className={styles.steps} />}

        {view === "flow" && day !== today && stage === "tell" && (
          <p className={styles.focusNote} data-testid="echo-day-note">
            <CalendarDays className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
            <span>
              You&apos;re adding to {longDay(day)}. Echo reads the day from your words, so start with it, or check it in the review.
            </span>
          </p>
        )}
        {view === "flow" && manualNote && stage !== "done" && (
          <p className={styles.focusNote} data-testid="echo-manual-note">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
            <span>{manualNote}</span>
          </p>
        )}
        {paused && view === "flow" && (
          <p className={styles.focusNote} role="status" data-testid="echo-paused">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
            <span>Echo is paused for your account just now. Your words stay here, and nothing can be saved until it&apos;s back.</span>
          </p>
        )}
        {focusActive && view === "flow" && (
          <p className={styles.focusNote} data-testid="echo-focus-note">
            <Timer className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
            <span>Your Focus session keeps running. Echo doesn&apos;t start, stop or change its timer.</span>
          </p>
        )}
        {view === "flow" && held && gate && (
          <div className={cn(styles.focusNote, "flex-wrap")} role="group" aria-label="Which day should Echo save to?" data-testid="echo-date-gate">
            <CalendarDays className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
            <span className="min-w-0 flex-1">
              Echo would save {gate.others.length === 1 ? "some of this" : "these"} to {gate.others.map(longDay).join(" and ")}, but you&apos;re adding to {longDay(day)}.
            </span>
            <span className="flex flex-wrap gap-2">
              {!gate.named && (
                <button type="button" onClick={useDay} className="rounded-full bg-accent px-3 py-1.5 text-[0.78rem] font-semibold text-accent-fg" data-testid="echo-date-use-day">
                  Use {format(new Date(`${day}T00:00:00`), "EEE d MMM")}
                </button>
              )}
              <button type="button" onClick={() => setKept(keyNow)} className="rounded-full border border-line px-3 py-1.5 text-[0.78rem] font-semibold text-paper" data-testid="echo-date-keep">
                Keep {gate.others.map((d) => format(new Date(`${d}T00:00:00`), "EEE d MMM")).join(", ")}
              </button>
            </span>
          </div>
        )}

        {view === "settings" ? (
          <EchoSettings
            state={state}
            controller={controller}
            onBack={() => setView("flow")}
            voiceOffered={inputs.voice}
            account={mode === "cloud"}
            onSetUpVoice={() => {
              setView("flow");
              controller.choose("voice");
            }}
          />
        ) : stage === "tell" ? (
          <TellStage
            state={state}
            controller={controller}
            voiceOffered={inputs.voice}
            voiceOff={voiceOff}
            typedOffered={inputs.typed}
            justInstalled={justInstalled}
            editing={choices.editing}
            onBackToReview={() => setChoices({ editing: false })}
          />
        ) : stage === "review" ? (
          <ReviewStage state={state} controller={controller} demo={demo} choices={choices} onChoices={setChoices} onEditWords={() => setChoices({ editing: true })} />
        ) : (
          <DoneStage state={state} controller={controller} demo={demo} onClose={onBack} />
        )}

        <p className="sr-only" role="status" aria-live="polite" data-testid="echo-live">
          {state.announcement.text}
          {state.announcement.id % 2 ? "\u200b" : ""}
        </p>
      </div>
    </EchoInternalsProvider>
  );
}
