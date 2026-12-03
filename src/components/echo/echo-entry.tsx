"use client";

import { useId, useRef, useState } from "react";
import { CornerDownLeft, Eraser, Keyboard, Mic, MicVocal, RotateCcw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ECHO_LIMITS } from "@/lib/echo/config";
import type { CorrectionEdit } from "@/lib/echo/session/corrections";
import { cn } from "@/lib/utils";
import { draftOf, type EchoController, type EchoViewState } from "./controller";
import { ModelPanel } from "./echo-model";
import { MeterReadout, MicrophoneOrb, orbStateOf, RecordingControls, Waveform } from "./echo-voice";
import { SPEECH_TEXT } from "./labels";
import styles from "./echo.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — saying it, or typing it
   The left of the workspace: the microphone (once the person chose
   voice and the model is here) and the transcript, which is always
   theirs to read and change before Echo reads it. Typing is the same
   box without the microphone, and needs nothing installed.

   The transcript follows the session exactly: every change of it is
   an edit, and an edit takes away whatever Echo had proposed from the
   words before (the review disappears until it's read again), so what
   is saved is always what is on screen.
   ════════════════════════════════════════════════════════════════ */

/** What a person can say, as examples that fill the box (typed) or show what to say (voice). */
export const EXAMPLES = [
  "Studied two hours of Polity today",
  "Completed Fundamental Rights",
  "Revised Parliament",
  "Drank a litre of water",
  "Read thirty pages of Spectrum",
  "Completed my weekly History objective",
];

const RECORDING = ["recording", "paused", "transcribing"] as const;
const isRecording = (s: EchoViewState) => (RECORDING as readonly string[]).includes(s.voice.state);

function repairText(e: CorrectionEdit): string {
  switch (e.kind) {
    case "replace_amount":
    case "replace_date":
      return `“${e.from}” became “${e.to}”`;
    case "add_date":
      return `added “${e.to}”`;
    case "drop_negated_amount":
      return `dropped “${e.text}”`;
    case "cancel_last":
      return `took back “${e.text}”`;
  }
}

/* ── the microphone ──────────────────────────────────────────── */

export function VoicePanel({ state, controller, onType }: { state: EchoViewState; controller: EchoController; onType: () => void }) {
  const e = state.engine;
  const v = state.voice;
  if (e.phase !== "ready" && e.phase !== "loading") {
    return (
      <section className={cn(styles.surface, "p-4")} aria-label="Voice" data-testid="echo-voice-setup">
        <ModelPanel engine={e} controller={controller} onType={onType} />
      </section>
    );
  }
  const orb = orbStateOf(state);
  const draft = draftOf(state);
  // With a draft waiting, the orb adds to it: a correction ("actually three hours") repairs it, anything else is added.
  const follows = Boolean(draft && !draft.applied && draft.transcript.trim() && (v.state === "review" || v.state === "proposed"));
  const primary = () => {
    if (v.state === "recording") controller.stop();
    else if (v.state === "paused") controller.resume();
    else controller.record(follows ? "append" : "fresh");
  };
  const resuming = v.requestingMicrophone && v.recordedMs > 0;
  const label =
    orb === "listening"
      ? "Stop and transcribe"
      : orb === "paused"
        ? "Resume recording"
        : orb === "requesting"
          ? resuming
            ? "Turning the microphone back on"
            : "Waiting for the microphone"
          : orb === "working"
            ? e.phase === "loading"
              ? "Starting the speech model"
              : v.state === "transcribing"
                ? "Transcribing"
                : "Reading it"
            : follows
              ? "Record more, or a correction"
              : "Start recording";
  const [status, hint] =
    e.phase === "loading"
      ? ["Starting the speech model…", "On this device. The first start takes a few seconds."]
      : v.requestingMicrophone
        ? resuming
          ? ["Turning the microphone back on…", "Echo listens only while the orb is lit."]
          : ["Allow the microphone", "Your browser is asking. Echo listens only while the orb is lit, and never in the background."]
        : v.state === "recording"
          ? ["Listening", "Say what you did. Press the orb, or Stop, when you're done."]
          : v.state === "paused"
            ? ["Paused", state.interruption === "page_hidden" ? "The page was hidden, so the microphone was turned off. Nothing was heard while it was away." : "The microphone is off. Resume to carry on, or stop to transcribe what you said."]
            : v.state === "transcribing"
              ? ["Transcribing on this device…", "The recording never leaves this browser, and is dropped once it's written out."]
              : v.state === "proposing"
                ? ["Reading it against your records…", "Nothing changes until you save."]
                : v.state === "error"
                  ? ["Stopped", "Nothing was recorded or changed."]
                  : follows
                  ? ["Ready for more", "Press to add to it, or to correct it: “actually three hours, not two”."]
                  : ["Ready", "Press the orb and say what you did. English for now; Hindi and Hinglish can be typed."];
  return (
    <section className={cn(styles.surface, "px-4 pb-4")} aria-label="Voice" data-testid="echo-voice">
      <MicrophoneOrb controller={controller} state={orb} onPrimary={primary} label={label} />
      <div className="mx-auto mt-1 w-full max-w-[22rem]">
        <Waveform controller={controller} />
      </div>
      <MeterReadout controller={controller} paused={v.state === "paused"} />
      <p className="mt-1 text-center text-[0.95rem] font-semibold text-paper" data-testid="echo-voice-status">
        {status}
      </p>
      <p className="mx-auto mt-0.5 max-w-[26rem] text-center text-[0.78rem] leading-relaxed text-paper/60">{hint}</p>
      <div className="mt-3">
        <RecordingControls state={state} controller={controller} />
      </div>
      {v.error && !isRecording(state) && v.state !== "proposing" && (
        <div className="mt-3 flex items-start gap-2 rounded-2xl border border-danger/30 bg-danger/[0.05] p-3 text-[0.82rem]" role="alert" data-testid="echo-error" data-code={v.error}>
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden />
          <div className="min-w-0">
            <p className="text-paper">{SPEECH_TEXT[v.error]}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {e.phase === "ready" && v.error !== "insecure_context" && v.error !== "capture_unsupported" && (
                <Button size="sm" variant="outline" onClick={primary}>
                  <Mic className="h-4 w-4" aria-hidden /> Try again
                </Button>
              )}
              <Button size="sm" variant="subtle" onClick={onType}>
                <Keyboard className="h-4 w-4" aria-hidden /> Type instead
              </Button>
            </div>
          </div>
        </div>
      )}
      {v.notice && v.notice !== "cancelled" && !isRecording(state) && (
        <p className="mt-3 text-center text-[0.78rem] text-paper/65" data-testid="echo-notice">
          {SPEECH_TEXT[v.notice]}
        </p>
      )}
      {e.phase === "ready" && e.fellBack && v.state === "idle" && (
        <p className="mt-3 text-center text-[0.72rem] text-paper/50">WebGPU couldn&apos;t run the model here, so it runs on the processor: a little slower.</p>
      )}
    </section>
  );
}

/* ── the transcript ──────────────────────────────────────────── */

export function TranscriptEditor({ state, controller, typed }: { state: EchoViewState; controller: EchoController; typed: boolean }) {
  const v = state.voice;
  const draft = draftOf(state);
  const recording = isRecording(state);
  const editable = !recording && !draft?.applied && ["idle", "review", "proposed", "error"].includes(v.state);
  // The words are the session's: the box shows the draft's transcript, and every change of it is an edit
  // (applied at once, so what's on screen is always what Echo would read). Only before there is a draft
  // (nothing typed but spaces) does the box hold its own text.
  const [loose, setLoose] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const hintId = useId();

  const change = (value: string) => {
    controller.edit(value);
    setLoose(draftOf(controller.getSnapshot()) ? "" : value);
  };
  const read = () => {
    if (draft?.transcript.trim()) void controller.interpret();
  };
  const text = draft ? draft.transcript : loose;
  const canRead = Boolean(draft && draft.transcript.trim() && (v.state === "review" || v.state === "error") && !draft.question);
  const voiceReady = state.engine.phase === "ready";
  const shown = recording ? (v.following ?? "") : text;
  const show = typed || recording || draft !== null;
  if (!show) return null;

  const placeholder = recording
    ? v.following
      ? ""
      : "Your words appear here once you stop."
    : typed
      ? "Type what you did, as you'd say it: “Studied two hours of Polity and revised Parliament”"
      : "Nothing was heard. Type it here, or record again.";

  return (
    <section className={cn(styles.surface, "space-y-3 p-4")} aria-labelledby={`${hintId}-title`} data-testid="echo-transcript">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={`${hintId}-title`} className={styles.label}>
          {typed && !draft?.heard ? "What you did" : "Transcript"}
        </h3>
        <span className="text-[0.72rem] text-paper/50">
          {recording
            ? v.following
              ? "Recording more for this…"
              : "Recording…"
            : draft?.applied
              ? "Saved: these words are locked"
              : draft?.edited
                ? "Edited by you"
                : draft && !draft.typed
                  ? "Heard on this device. Check it, and change anything that's wrong."
                  : ""}
        </span>
      </div>
      <textarea
        ref={field}
        className={styles.transcript}
        value={shown}
        onChange={(ev) => change(ev.target.value)}
        onKeyDown={(ev) => {
          if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) {
            ev.preventDefault();
            read();
          }
        }}
        readOnly={!editable}
        aria-label={typed && !draft?.heard ? "What you did" : "Transcript"}
        aria-describedby={`${hintId}-hint`}
        placeholder={placeholder}
        data-preliminary={recording ? "true" : "false"}
        data-testid="echo-transcript-text"
        rows={4}
        // Echo refuses longer input rather than cutting it (input_too_long), so the box stops there.
        maxLength={ECHO_LIMITS.maxInputChars}
        spellCheck
        {...(typed && !draft ? { "data-autofocus": "" } : {})}
      />
      <p id={`${hintId}-hint`} className="sr-only">
        Echo reads these words only when you choose Read it. Changing them takes away anything prepared from the old words. Control and Enter reads it.
      </p>

      {draft && draft.repairs.length > 0 && !draft.edited && (
        <p className="text-[0.78rem] text-paper/65" data-testid="echo-repairs">
          Corrected as you said: {draft.repairs.map(repairText).join("; ")}.
        </p>
      )}

      {draft?.question && (
        <div className="rounded-2xl border border-warning/40 bg-warning/[0.06] p-3" role="group" aria-label="Which amount did you mean?" data-testid="echo-repair-question">
          <p className="text-[0.85rem] font-semibold text-paper">Which amount did you mean?</p>
          <p className="mt-0.5 text-[0.78rem] text-paper/65">You said “{draft.question.said}”, and more than one amount could be the one to change.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {draft.question.candidates.map((c) => (
              <button key={c} type="button" className={styles.option} onClick={() => controller.answerRepair(c)}>
                {c}
              </button>
            ))}
          </div>
        </div>
      )}

      {draft?.repeatOf && !draft.repeatConfirmed && !draft.applied && (
        <div className="rounded-2xl border border-warning/40 bg-warning/[0.06] p-3" role="alert" data-testid="echo-repeat">
          <p className="text-[0.85rem] font-semibold text-paper">You saved these same words a few minutes ago</p>
          <p className="mt-0.5 text-[0.78rem] text-paper/65">Saving them again records them a second time. If it&apos;s the same thing, clear it instead.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => controller.confirmRepeat()} data-testid="echo-repeat-confirm">
              It&apos;s a separate change
            </Button>
            <Button size="sm" variant="subtle" onClick={() => controller.clear()}>
              Clear it
            </Button>
          </div>
        </div>
      )}

      {/* Typed: reading it went wrong (the voice panel tells of the microphone's and the recogniser's troubles). */}
      {typed && v.error && v.state !== "proposing" && (
        <p className="flex items-start gap-2 text-[0.8rem] text-paper/75" role="alert" data-testid="echo-error" data-code={v.error}>
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden />
          {v.error === "account_changed" ? SPEECH_TEXT.account_changed : "Echo couldn't read that just now. Nothing was changed. Try Read it again."}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {canRead && (
          <Button size="sm" onClick={read} data-testid="echo-read">
            <CornerDownLeft className="h-4 w-4" aria-hidden /> Read it
          </Button>
        )}
        {!typed && voiceReady && draft && !draft.applied && draft.transcript.trim() && (v.state === "review" || v.state === "proposed") && (
          <>
            <Button size="sm" variant="outline" onClick={() => controller.record("append")} data-testid="echo-add-voice">
              <MicVocal className="h-4 w-4" aria-hidden /> Add more by voice
            </Button>
            <Button size="sm" variant="subtle" onClick={() => controller.record("fresh")} data-testid="echo-record-again">
              <RotateCcw className="h-4 w-4" aria-hidden /> Record again
            </Button>
          </>
        )}
        {editable && draft && text.length > 0 && (
          <Button size="sm" variant="subtle" onClick={() => controller.clear()} data-testid="echo-clear">
            <Eraser className="h-4 w-4" aria-hidden /> Clear
          </Button>
        )}
      </div>

      {typed && !draft && (
        <div>
          <p className="mb-1.5 text-[0.72rem] text-paper/50">Or start from one of these:</p>
          <div className="flex flex-wrap gap-1.5">
            {EXAMPLES.map((x) => (
              <button
                key={x}
                type="button"
                className={styles.example}
                onClick={() => {
                  change(x);
                  field.current?.focus();
                }}
              >
                {x}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
