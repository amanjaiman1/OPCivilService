"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MotionConfig } from "framer-motion";
import { History, Mic, MicOff, Settings2, ShieldCheck, Timer, X } from "lucide-react";
import { StageIndicator, useKeyboardInset, useStageFocus } from "@/components/flow/stage";
import { Modal } from "@/components/ui/modal";
import { useWalkthrough } from "@/components/walkthrough/walkthrough-context";
import { LumenGlyph } from "@/components/walkthrough/lumen-glyph";
import { cn } from "@/lib/utils";
import { echoVoiceOffered } from "./availability";
import { DoneStage } from "./echo-outcome";
import { ReviewBackTo, ReviewStage, type ReviewBack } from "./echo-review";
import { useEchoInternals, useEchoState } from "./echo-runtime";
import { EchoSettings } from "./echo-settings";
import { EchoLearningPanel } from "./echo-learning";
import { EchoPlanPanel } from "./echo-plan";
import { EchoForesightPanel } from "./echo-foresight";
import { EchoComebackPanel } from "./echo-comeback";
import { EchoHistoryPanel } from "./echo-history";
import { EchoRecordPanel } from "./echo-record";
import { EchoProgressPanel } from "./echo-progress";
import { EchoDiscoverPanel } from "./echo-discover";
import { FlowOriginProvider, FlowSurface } from "./flow";
import { signatureStateOf } from "./echo-home";
import { TellStage } from "./echo-tell";
import { SignatureOrb } from "@/components/nexus/signature-orb";
import { choicesKey, ECHO_STEPS, echoStage, type EchoStage, type FlowChoices } from "./presentation";
import styles from "./echo.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the workspace (Project FLOW: Tell → Review → Done)
   Opened from the dock's left sector, over any page. Tell Echo what
   you did, by voice or by typing; check the words; answer what it
   asks, one thing at a time; see exactly what it would change, record
   by record; then one Confirm. In the demo it works on the sample
   records only, in this tab's memory. For a signed-in account, Confirm
   goes to the account through the server (account-host.ts), and only
   once the server has saved it does anything change.

   What a signed-in account may use is its runtime controls' to decide
   (Admin Center): the inputs offered (`inputs`), and whether Echo, or
   only its saving, is paused just now. Paused, the words stay on
   screen and Confirm waits.

   The stage on screen is worked out from the controller every render
   (presentation.ts), so it can't run ahead of the engine. Closing it
   (the cross, Escape, a tap outside, another page) turns the
   microphone off at once and stops a download; a draft waits in
   memory until the account signs out. Nothing here starts the
   microphone or a download by itself: each has its own press.
   ════════════════════════════════════════════════════════════════ */

const fresh = (key: string): FlowChoices => ({ key, skipped: [], declined: [], editing: false });

export function EchoWorkspace({ returnFocus }: { returnFocus: HTMLElement | null }) {
  const { controller, mode, focusActive, close, paused, inputs, sample } = useEchoInternals();
  const state = useEchoState(controller);
  const [view, setView] = useState<"flow" | "settings">("flow");
  const walkthrough = useWalkthrough();
  const demo = mode === "demo";
  // The build's voice, and for a signed-in account its runtime control too.
  const voiceOffered = inputs.voice;
  const voiceOff = sample ? "This sample is typed only: the microphone isn't used here." : echoVoiceOffered() ? "Voice isn't switched on for your account yet." : "Voice isn't offered in this version.";
  const v = state.voice;
  const root = useRef<HTMLDivElement>(null);

  // The walkthrough plays over the workspace: nothing listens behind it.
  useEffect(() => {
    if (walkthrough.isOpen && v.state === "recording") controller.pause();
  }, [walkthrough.isOpen, v.state, controller]);

  // The screen's own choices about these words (skipped questions, declined permissions, editing).
  const key = choicesKey(state);
  const [stored, setStored] = useState<FlowChoices>(() => fresh(key));
  const choices = stored.key === key ? stored : fresh(key);
  const setChoices = useCallback((patch: Partial<FlowChoices>) => setStored((c) => ({ ...(c.key === key ? c : fresh(key)), ...patch })), [key]);

  // Voice downloaded in this sitting and not used yet: the ready screen says so.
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
  // Leaving the review to edit ends the moment the words change, or the review goes.
  useEffect(() => {
    if (choices.editing && (v.state !== "proposed" || !state.contract)) setChoices({ editing: false });
  }, [choices.editing, v.state, state.contract, setChoices]);

  // ECHO CONTINUITY: a panel (the Learning Map; HORIZON's planner, what-if, comeback) shows in place of the steps, until Back.
  const panel = view === "flow" ? state.panel : null;
  const learning = Boolean(panel);
  const shown = view === "settings" ? "settings" : panel ? (panel.kind === "plan" ? "plan" : panel.kind) : stage;
  // LUCID FLOW: the surface moves when the view changes (the home, a panel, settings), not on every step.
  const surfaceKey = view === "settings" ? "settings" : panel ? `panel:${panel.kind}:${panel.kind === "plan" ? JSON.stringify(panel.ask) + String(Boolean(panel.choose)) : panel.kind === "discover" ? (panel.intention ?? "") : panel.kind === "record" ? (panel.what ?? "") : ""}` : "flow";
  const orbRef = useRef<HTMLSpanElement>(null);
  // LUCID: while listening, the header's orb follows the microphone's real level (never invented: no audio, no movement).
  useEffect(
    () =>
      controller.onMeter((m) => {
        const el = orbRef.current;
        if (!el) return;
        el.style.setProperty("--level", m.live ? String(Math.max(0, Math.min(1, (m.rmsDb + 60) / 48))) : "0");
      }),
    [controller],
  );
  // A review that came from a plan goes back to the plan, not to words to edit. ONE ECHO: an undo or a
  // correction goes back to Echo's history, and a goal's change asked for in words to the home.
  const planned = Boolean(state.voice.utterance?.planned?.length && state.planReview);
  const planAsk = planned ? state.planReview?.ask : undefined;
  const origin = planned ? state.planReview!.origin : null;
  const back: ReviewBack = !planned ? "words" : planAsk ? "plan" : origin === "undo" || origin === "correction" ? "history" : "home";
  useStageFocus(root, shown);
  const keyboard = useKeyboardInset(root);

  const openSettings = () => setView((x) => (x === "settings" ? "flow" : "settings"));

  return (
    <Modal
      open
      onClose={close}
      ariaLabel="Echo"
      returnFocus={returnFocus}
      className="echo-workspace sm:max-w-[min(50rem,calc(100vw-2rem))] h-full max-h-full max-sm:rounded-none max-sm:pt-[env(safe-area-inset-top)] sm:h-[min(50rem,100%)]"
      bodyClassName="flex min-h-0 flex-1 flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-7 sm:pb-6 sm:pt-4"
    >
      <MotionConfig reducedMotion="user">
      <FlowOriginProvider>
      <div
        ref={root}
        className={cn(styles.workspace, "flex min-h-0 flex-1 flex-col")}
        data-testid="echo-workspace"
        data-voice-state={v.state}
        data-voice-error={v.error ?? ""}
        data-engine={state.engine.phase}
        data-stage={shown}
        data-keyboard={keyboard ? "open" : "closed"}
      >
        <header className={styles.head}>
          <div className={styles.brand}>
            {/* ONE ECHO: one identity, the signature orb, showing what Echo is really doing in every step. */}
            <SignatureOrb ref={orbRef} state={signatureStateOf(state, inputs.typed || inputs.voice, demo)} size="small" />
            <div className={cn("min-w-0", styles.brandText)}>
              <h2 className={styles.brandName}>Echo</h2>
              <p className={styles.brandSub}>{demo ? "Interactive demo · sample records" : voiceOffered ? "Record, plan and ask, by voice or text" : "Record, plan and ask about your preparation"}</p>
            </div>
          </div>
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
            {!sample && (
              <button
                type="button"
                className={styles.round}
                onClick={() => {
                  setView("flow");
                  controller.openPanel({ kind: "history" });
                }}
                aria-pressed={panel?.kind === "history"}
                aria-label="What Echo saved"
                title="History: what Echo saved, with Undo"
                data-testid="echo-history-button"
              >
                <History className="h-4 w-4" aria-hidden />
              </button>
            )}
            <button type="button" className={styles.round} onClick={openSettings} aria-pressed={view === "settings"} aria-label="Echo settings" title="Settings" data-testid="echo-settings-button">
              <Settings2 className="h-4 w-4" aria-hidden />
            </button>
            <button type="button" className={styles.round} onClick={close} aria-label="Close Echo" title="Close (the microphone turns off)" data-testid="echo-close">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </header>

        {/* LUCID: the steps show once there is something to step through; the home is where they start. */}
        {view === "flow" && !learning && <StageIndicator steps={ECHO_STEPS} current={stage} label="Echo's steps" className={cn(styles.steps, styles.stepsFlow)} />}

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

        <FlowSurface surfaceKey={surfaceKey} kind={view === "settings" ? "settings" : panel ? "view" : "home"} className="flex min-h-0 flex-1 flex-col">
        {view === "settings" ? (
          <EchoSettings
            state={state}
            controller={controller}
            onBack={() => setView("flow")}
            voiceOffered={voiceOffered}
            account={mode === "cloud"}
            onSetUpVoice={() => {
              setView("flow");
              controller.choose("voice");
            }}
          />
        ) : panel?.kind === "learning" ? (
          <EchoLearningPanel state={state} controller={controller} />
        ) : panel?.kind === "plan" ? (
          <EchoPlanPanel key={JSON.stringify(panel.ask) + String(Boolean(panel.choose))} state={state} controller={controller} ask={panel.ask} choose={Boolean(panel.choose)} />
        ) : panel?.kind === "foresight" ? (
          <EchoForesightPanel key={JSON.stringify(panel.ask)} state={state} controller={controller} ask={panel.ask} initial={panel.params} />
        ) : panel?.kind === "comeback" ? (
          <EchoComebackPanel key={String(panel.unrecorded)} state={state} controller={controller} unrecorded={panel.unrecorded} day={panel.day} />
        ) : panel?.kind === "history" ? (
          <EchoHistoryPanel state={state} controller={controller} />
        ) : panel?.kind === "record" ? (
          <EchoRecordPanel key={panel.what ?? ""} state={state} controller={controller} what={panel.what} />
        ) : panel?.kind === "progress" ? (
          <EchoProgressPanel state={state} controller={controller} />
        ) : panel?.kind === "discover" ? (
          <EchoDiscoverPanel key={panel.intention ?? ""} state={state} controller={controller} intention={panel.intention} />
        ) : stage === "tell" ? (
          <TellStage
            state={state}
            controller={controller}
            voiceOffered={voiceOffered}
            voiceOff={voiceOff}
            typedOffered={inputs.typed}
            justInstalled={justInstalled}
            editing={choices.editing}
            onBackToReview={() => setChoices({ editing: false })}
          />
        ) : stage === "review" ? (
          <ReviewBackTo.Provider value={back}>
            <ReviewStage
              state={state}
              controller={controller}
              demo={demo}
              choices={choices}
              onChoices={setChoices}
              onEditWords={
                back === "plan" && planAsk
                  ? () => {
                      controller.startOver();
                      controller.openPanel({ kind: "plan", ask: planAsk });
                    }
                  : back === "history"
                    ? () => {
                        controller.startOver();
                        controller.openPanel({ kind: "history" });
                      }
                    : back === "home"
                      ? () => controller.startOver()
                      : () => setChoices({ editing: true })
              }
            />
          </ReviewBackTo.Provider>
        ) : (
          <DoneStage state={state} controller={controller} demo={demo} onClose={close} />
        )}
        </FlowSurface>

        <p className="sr-only" role="status" aria-live="polite" data-testid="echo-live">
          {state.announcement.text}
          {state.announcement.id % 2 ? "\u200b" : ""}
        </p>
      </div>
      </FlowOriginProvider>
      </MotionConfig>
    </Modal>
  );
}
