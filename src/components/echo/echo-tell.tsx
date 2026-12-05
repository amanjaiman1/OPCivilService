"use client";

import { useEffect, useId, useMemo, useRef } from "react";
import { ArrowLeft, CornerDownLeft, Eraser, Keyboard, Mic, MicVocal, PenLine, RotateCcw, ShieldCheck, TriangleAlert } from "lucide-react";
import { Panel, Stage, StageHeading } from "@/components/flow/stage";
import { Button } from "@/components/ui/button";
import { ThreeBody } from "@/components/ui/loaders/three-body";
import { ECHO_LIMITS } from "@/lib/echo/config";
import type { CorrectionEdit } from "@/lib/echo/session/corrections";
import { useEchoRecords } from "./echo-runtime";
import { cn } from "@/lib/utils";
import { draftOf, type EchoController, type EchoViewState } from "./controller";
import { VoiceSetup } from "./echo-model";
import { EchoOrb, MeterReadout, RecordingControls, Waveform } from "./echo-voice";
import { echoExamples } from "./examples";
import { megabytes, SPEECH_TEXT } from "./labels";
import { MICROPHONE_FINAL, orbStateOf, repairRanges, speechTrouble, tellStep, type TellStep } from "./presentation";
import { EchoHome } from "./echo-home";
import styles from "./echo.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT FLOW — Tell: how was your study day?
   Three screens, each with one obvious next step:

     voice   the orb: enable voice, start, listen, pause, write out
     setup   voice before it's ready: what it takes, the download
     words   the words themselves: typed in the composer, or heard
             and checked ("Did I get that right?"), then Review

   Which one shows is read from the controller (presentation.ts).
   The words are always the session's own: every change to the box is
   an edit, which takes away whatever was prepared from the old words,
   so what is reviewed is always what's on screen.
   ════════════════════════════════════════════════════════════════ */

type Screen = "voice" | "setup" | "words";

function screenOf(step: TellStep): Screen {
  if (step === "compose" || step === "transcript" || step === "interpreting") return "words";
  if (step === "voice-setup" || step === "voice-download" || step === "voice-failed" || step === "voice-unavailable") return "setup";
  return "voice";
}

export function TellStage({
  state,
  controller,
  voiceOffered,
  voiceOff = "Voice isn't offered in this version.",
  typedOffered = true,
  justInstalled,
  editing,
  onBackToReview,
}: {
  state: EchoViewState;
  controller: EchoController;
  voiceOffered: boolean;
  /** Why voice isn't offered, when it isn't: off in this build, or not yet on for this account. */
  voiceOff?: string;
  /** Typing is offered (a signed-in account's runtime control can pause it). */
  typedOffered?: boolean;
  /** Voice was downloaded in this sitting and hasn't been used yet: "Voice is ready". */
  justInstalled: boolean;
  /** Back at the words from a review that still stands. */
  editing: boolean;
  onBackToReview: () => void;
}) {
  const step = tellStep(state, voiceOffered);
  const screen = screenOf(step);
  const editedWords = useRef<string | null>(null);
  const subjects = useEchoRecords((s) => s.subjects);
  const books = useEchoRecords((s) => s.books);
  const examples = useMemo(() => echoExamples({ subjects, books }), [subjects, books]);
  const toTyped = () => controller.choose("typed");
  const fill = (text: string) => {
    if (state.mode !== "typed") controller.choose("typed");
    controller.edit(text);
  };

  if (screen === "setup") {
    return (
      <Stage stageKey="tell-setup" width="narrow" testId="echo-voice-setup">
        <StageHeading title="How was your study day?" lede="Tell Echo what you accomplished. Review the changes before saving them." />
        <div className="mt-6">
          <VoiceSetup engine={state.engine} controller={controller} onType={toTyped} typedOffered={typedOffered} />
        </div>
      </Stage>
    );
  }
  // PROJECT NEXUS: the home (greeting, orb, composer, suggestions, Discover) for typing, and for the first
  // screen. Words heard by voice, and words taken back from a review to edit, keep their own screen.
  const draft = draftOf(state);
  const heard = Boolean(draft && !draft.typed);
  // Taken back from a review, the words stay on their screen while they're edited (the first change ends
  // the review, and `editing` with it) until they're read again, which leaves this stage, or cleared.
  if (editing && draft) editedWords.current = draft.id;
  else if (!draft) editedWords.current = null;
  const stillEditing = Boolean(draft && editedWords.current === draft.id);
  const home = !editing && !stillEditing && ((screen === "words" && state.mode !== "voice" && !heard) || (screen === "voice" && step === "welcome"));
  if (home) {
    // The first screen Echo opens on keeps its name (echo-first-use), as before the home replaced it.
    return (
      <Stage stageKey="tell-home" width="regular" testId={step === "welcome" ? "echo-first-use" : "echo-transcript"} data-step={step}>
        <EchoHome state={state} controller={controller} voiceOffered={voiceOffered} voiceOff={voiceOff} typedOffered={typedOffered} />
      </Stage>
    );
  }
  if (screen === "words") {
    return <WordsScreen state={state} controller={controller} step={step} voiceOffered={voiceOffered} voiceOff={voiceOff} typedOffered={typedOffered} examples={examples} onFill={fill} editing={editing} onBackToReview={onBackToReview} />;
  }
  return <VoiceScreen state={state} controller={controller} step={step} voiceOffered={voiceOffered} voiceOff={voiceOff} typedOffered={typedOffered} justInstalled={justInstalled} examples={examples} onFill={fill} onType={toTyped} />;
}

/* ── the voice screen ─────────────────────────────────────────── */

function Examples({ examples, onPick, title = "For example" }: { examples: string[]; onPick: (text: string) => void; title?: string }) {
  if (!examples.length) return null;
  return (
    <div className={styles.examples}>
      <p className={styles.examplesTitle}>{title}</p>
      <ul className={styles.exampleList}>
        {examples.map((x) => (
          <li key={x}>
            <button type="button" className={styles.example} onClick={() => onPick(x)} data-testid="echo-example">
              {x}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Privacy() {
  return (
    <p className={styles.privacy}>
      <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden />
      <span>Your voice and words stay on this device. Nothing is saved until you confirm.</span>
    </p>
  );
}

function VoiceScreen({
  state,
  controller,
  step,
  voiceOffered,
  voiceOff,
  typedOffered,
  justInstalled,
  examples,
  onFill,
  onType,
}: {
  state: EchoViewState;
  controller: EchoController;
  step: TellStep;
  voiceOffered: boolean;
  voiceOff: string;
  typedOffered: boolean;
  justInstalled: boolean;
  examples: string[];
  onFill: (text: string) => void;
  onType: () => void;
}) {
  const v = state.voice;
  const e = state.engine;
  const orb = orbStateOf(step, state.mode);
  const resuming = v.requestingMicrophone && v.recordedMs > 0;
  const recording = step === "listening" || step === "paused" || step === "requesting";
  const trouble = step === "mic-error" && v.error ? speechTrouble(v.error) : null;

  const heading: { title: string; lede: string } =
    step === "requesting"
      ? { title: resuming ? "Turning the microphone back on…" : "Allow the microphone", lede: "Your browser is asking. Echo listens only while the orb is lit, and never in the background." }
      : step === "listening"
        ? { title: "Listening…", lede: "Say what you accomplished. Stop when you're done to check the words." }
        : step === "paused"
          ? {
              title: "Paused",
              lede:
                state.interruption === "page_hidden"
                  ? "The page was hidden, so the microphone was turned off. Nothing was heard while it was away."
                  : "The microphone is off. Resume to carry on, or stop to check your words.",
            }
          : step === "transcribing"
            ? { title: "Writing out what you said…", lede: "On this device. The recording is dropped once it's written out." }
            : step === "voice-preparing"
              ? { title: justInstalled ? "Voice is almost ready" : "Preparing voice…", lede: "Starting the speech model on this device. The first start takes a few seconds." }
              : step === "mic-error" && trouble
                ? { title: trouble.title, lede: "" }
                : step === "voice-ready" && justInstalled
                  ? { title: "Voice is ready", lede: "Press the orb and say what you accomplished. Nothing records until you do." }
                  : { title: "How was your study day?", lede: "Tell Echo what you accomplished. Review the changes before saving them." };

  const press =
    step === "welcome"
      ? () => controller.choose("voice")
      : step === "voice-ready"
        ? () => controller.record("fresh")
        : step === "listening"
          ? () => controller.stop()
          : step === "paused"
            ? () => controller.resume()
            : step === "mic-error" && v.error && !MICROPHONE_FINAL.has(v.error) && e.phase === "ready"
              ? () => controller.record("fresh")
              : undefined;

  const orbLabel =
    step === "welcome"
      ? "Enable voice"
      : step === "voice-check"
        ? "Checking this device…"
        : step === "voice-preparing"
          ? "Preparing voice…"
          : step === "voice-ready"
            ? justInstalled
              ? "Start recording"
              : "Start speaking"
            : step === "requesting"
              ? "Waiting for the microphone"
              : step === "listening"
                ? "Stop"
                : step === "paused"
                  ? "Resume"
                  : step === "transcribing"
                    ? "Writing it out…"
                    : step === "mic-error"
                      ? press
                        ? "Try again"
                        : "Voice stopped"
                      : "Echo";

  return (
    <Stage stageKey="tell-voice" width="narrow" testId={step === "welcome" ? "echo-first-use" : "echo-voice"} data-step={step}>
      <div className={styles.voiceScreen}>
        <StageHeading title={heading.title} lede={heading.lede || undefined} />
        {v.following && recording && (
          <p className={styles.following}>
            <span className={styles.followingLabel}>Adding to</span> “{v.following}”
          </p>
        )}
        <div className={styles.orbStage}>
          <EchoOrb controller={controller} state={orb} label={orbLabel} onPress={press} testId={step === "welcome" ? "echo-choose-voice" : "echo-orb"} />
        </div>
        {recording && (
          <div className={styles.liveBlock}>
            <Waveform controller={controller} />
            <MeterReadout controller={controller} paused={step === "paused"} />
          </div>
        )}
        <p className="sr-only" data-testid="echo-voice-status">
          {step === "voice-ready" ? "Ready" : step === "listening" ? "Listening" : step === "paused" ? "Paused" : step === "transcribing" ? "Transcribing" : step === "requesting" ? "Allow the microphone" : step === "voice-check" ? "Checking" : step === "voice-preparing" ? "Starting the speech model" : ""}
        </p>
        {step === "voice-check" && (
          <p className={styles.statusLine} role="status" data-testid="echo-probing">
            Checking what this device can run. Nothing downloads, and the microphone stays off.
          </p>
        )}
        {recording ? (
          <RecordingControls state={state} controller={controller} />
        ) : step === "welcome" || step === "voice-ready" || step === "mic-error" ? (
          <div className={styles.secondaryRow}>
            {step === "welcome" && <p className={styles.orbHint}>Echo checks this device first. Nothing downloads without your yes.</p>}
            {typedOffered ? (
              <Button variant="outline" size="lg" onClick={onType} data-testid="echo-choose-typed">
                <Keyboard className="h-4 w-4" aria-hidden /> {step === "welcome" ? "Start typing" : "I'd rather type"}
              </Button>
            ) : (
              <p className={styles.statusLine} data-testid="echo-typed-off">
                Typing to Echo is paused for your account just now.
              </p>
            )}
          </div>
        ) : null}
        {trouble && (
          <div className={styles.troubleInline} role="alert" data-testid="echo-error" data-code={v.error ?? ""}>
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
            <div className="min-w-0">
              <p className="text-paper">{SPEECH_TEXT[v.error!]}</p>
              <p className="mt-1 text-paper/60">{press ? (typedOffered ? "Press the orb to try again, or type it instead." : "Press the orb to try again.") : typedOffered ? "Typing does everything voice does." : ""}</p>
              {typedOffered && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={onType}>
                    <Keyboard className="h-4 w-4" aria-hidden /> Type instead
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
        {(step === "welcome" || step === "voice-ready") && typedOffered && <Examples examples={examples} onPick={onFill} title={step === "voice-ready" ? "Try saying, or tap one to type it" : "Or start from one of these"} />}
        {step === "voice-ready" && e.phase === "ready" && e.fellBack && <p className={styles.statusLine}>WebGPU couldn&apos;t run the model here, so it runs on the processor: a little slower.</p>}
        {!recording && step !== "transcribing" && <Privacy />}
        {!voiceOffered && <p className={styles.statusLine}>{voiceOff}</p>}
      </div>
    </Stage>
  );
}

/* ── the words ────────────────────────────────────────────────── */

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

/** The words, in a box that grows with them; spoken corrections lit up behind the text until it's edited. */
function WordsEditor({
  value,
  onChange,
  onSubmit,
  readOnly,
  marks,
  placeholder,
  label,
  describedBy,
  preliminary,
  autoFocus,
  field,
}: {
  value: string;
  onChange: (text: string) => void;
  onSubmit: () => void;
  readOnly: boolean;
  marks: [number, number][];
  placeholder: string;
  label: string;
  describedBy: string;
  preliminary: boolean;
  autoFocus: boolean;
  field: React.RefObject<HTMLTextAreaElement>;
}) {
  const pieces: { text: string; mark: boolean }[] = [];
  let at = 0;
  for (const [s, e] of marks) {
    if (s > at) pieces.push({ text: value.slice(at, s), mark: false });
    pieces.push({ text: value.slice(s, e), mark: true });
    at = e;
  }
  pieces.push({ text: value.slice(at), mark: false });
  return (
    <div className={styles.editor} data-readonly={readOnly ? "true" : "false"}>
      <div className={styles.editorMirror} aria-hidden>
        {pieces.map((p, i) => (p.mark ? <mark key={i}>{p.text}</mark> : <span key={i}>{p.text}</span>))}
        {"\u200b "}
      </div>
      <textarea
        ref={field}
        className={styles.editorField}
        value={value}
        onChange={(ev) => onChange(ev.target.value)}
        onKeyDown={(ev) => {
          if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) {
            ev.preventDefault();
            onSubmit();
          }
        }}
        readOnly={readOnly}
        aria-label={label}
        aria-describedby={describedBy}
        placeholder={placeholder}
        data-preliminary={preliminary ? "true" : "false"}
        data-testid="echo-transcript-text"
        rows={4}
        // Echo refuses longer input rather than cutting it (input_too_long), so the box stops there.
        maxLength={ECHO_LIMITS.maxInputChars}
        spellCheck
        {...(autoFocus ? { "data-autofocus": "" } : {})}
      />
    </div>
  );
}

function WordsScreen({
  state,
  controller,
  step,
  voiceOffered,
  voiceOff,
  typedOffered,
  examples,
  onFill,
  editing,
  onBackToReview,
}: {
  state: EchoViewState;
  controller: EchoController;
  step: TellStep;
  voiceOffered: boolean;
  voiceOff: string;
  typedOffered: boolean;
  examples: string[];
  onFill: (text: string) => void;
  editing: boolean;
  onBackToReview: () => void;
}) {
  const v = state.voice;
  const draft = draftOf(state);
  const interpreting = v.state === "proposing";
  const typedMode = state.mode !== "voice";
  const heard = Boolean(draft && !draft.typed && draft.heard);
  const editable = Boolean(!draft?.applied && ["idle", "review", "proposed", "error"].includes(v.state));
  const field = useRef<HTMLTextAreaElement>(null);
  const hintId = useId();
  // Before there is a draft the box holds nothing: the first character typed makes one.
  const text = draft ? draft.transcript : "";
  // Typed words can be read only while typing is offered (a signed-in account's control can pause it).
  const canRead = Boolean(draft && draft.transcript.trim() && (v.state === "review" || v.state === "error") && !draft.question && (typedOffered || !draft.typed));
  const backToReview = editing && v.state === "proposed" && Boolean(state.contract);
  const voiceReady = state.engine.phase === "ready";
  const marks = draft && !draft.edited ? repairRanges(text, draft.repairs) : [];
  const noSpeech = v.error === "no_speech" && !text.trim();
  const read = () => {
    if (canRead) void controller.interpret();
  };

  // Typing from the welcome screen or an example: the cursor goes to the end of the words.
  useEffect(() => {
    const el = field.current;
    if (!el || !typedMode || document.activeElement === el) return;
    if (draft && !draft.typed) return;
    const id = window.setTimeout(() => {
      if (!el.isConnected) return;
      el.focus({ preventScroll: true });
      el.setSelectionRange(el.value.length, el.value.length);
    }, 80);
    return () => window.clearTimeout(id);
    // Only as the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const title = noSpeech ? "No speech was heard" : heard ? "Did I get that right?" : draft && !typedMode ? "Check your words" : "What did you accomplish?";
  const lede = noSpeech
    ? "Try again a little closer to the microphone, or type it instead."
    : heard
      ? "These are the words Echo heard on this device. Change anything it got wrong."
      : "Write it the way you'd say it. You'll see every change before anything is saved.";
  const interpretingErrorTyped = v.error && v.error !== "no_speech" && v.state !== "proposing";

  return (
    <Stage stageKey="tell-words" width="regular" testId="echo-transcript" data-step={step}>
      <div className={styles.wordsScreen}>
        <StageHeading title={title} lede={lede} id={`${hintId}-title`} />
        {state.engine.phase === "installing" && typedMode && (
          <p className={styles.backgroundNote} role="status">
            <ThreeBody size="inline" /> Voice is downloading in the background
            {state.engine.progress?.total ? `: ${megabytes(state.engine.progress.loaded)} of ${megabytes(state.engine.progress.total)}` : ""}.
            <button type="button" className={styles.linkButton} onClick={() => controller.choose("voice")}>
              Show
            </button>
          </p>
        )}

        <WordsEditor
          value={text}
          onChange={(value) => controller.edit(value)}
          onSubmit={read}
          readOnly={!editable || interpreting}
          marks={marks}
          placeholder={heard || !typedMode ? "Nothing was heard. Type it here, or record again." : "For example: I studied Polity for two hours and revised Parliament."}
          label={heard ? "Transcript" : "What did you accomplish?"}
          describedBy={`${hintId}-hint`}
          preliminary={false}
          autoFocus={typedMode && !draft}
          field={field}
        />
        <p id={`${hintId}-hint`} className="sr-only">
          Echo reads these words only when you choose Review changes. Changing them takes away anything prepared from the old words. Control and Enter does it too.
        </p>
        <div className={styles.editorMeta}>
          <span>{typedMode ? "English, Hindi or Hinglish" : draft?.edited ? "Edited by you" : heard ? "Heard on this device" : ""}</span>
          <span className="tabular" aria-hidden={text.length < ECHO_LIMITS.maxInputChars - 200}>
            {text.length >= ECHO_LIMITS.maxInputChars - 200 ? `${text.length.toLocaleString("en-IN")} / ${ECHO_LIMITS.maxInputChars.toLocaleString("en-IN")}` : ""}
          </span>
        </div>

        {draft && draft.repairs.length > 0 && !draft.edited && (
          <p className={styles.repairs} data-testid="echo-repairs">
            Corrected as you said: {draft.repairs.map(repairText).join("; ")}.
          </p>
        )}

        {draft?.question && (
          <Panel tone="attention" className="mt-3 p-4" role="group" aria-label="Which amount did you mean?" data-testid="echo-repair-question">
            <p className="text-[0.92rem] font-semibold text-paper">Which amount did you mean?</p>
            <p className="mt-0.5 text-[0.8rem] text-paper/65">You said “{draft.question.said}”, and more than one amount could be the one to change.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {draft.question.candidates.map((c) => (
                <button key={c} type="button" className={styles.option} onClick={() => controller.answerRepair(c)}>
                  {c}
                </button>
              ))}
            </div>
          </Panel>
        )}

        {draft?.repeatOf && !draft.repeatConfirmed && !draft.applied && (
          <RepeatNotice controller={controller} />
        )}

        {v.notice && v.notice !== "cancelled" && (
          <p className={styles.notice} data-testid="echo-notice">
            {SPEECH_TEXT[v.notice]}
          </p>
        )}
        {v.error === "no_speech" && text.trim() && (
          <p className={styles.notice} role="status" data-testid="echo-error" data-code="no_speech">
            No speech was heard in that recording. Your words below are as they were.
          </p>
        )}

        {interpretingErrorTyped && (
          <p className={styles.troubleLine} role="alert" data-testid="echo-error" data-code={v.error ?? ""}>
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
            <span>{v.error === "account_changed" ? SPEECH_TEXT.account_changed : heard || !typedMode ? SPEECH_TEXT[v.error!] : "Echo couldn't read that just now. Nothing was changed. Try Review changes again."}</span>
          </p>
        )}

        <div className={styles.primaryRow}>
          {backToReview ? (
            <Button size="lg" onClick={onBackToReview} data-testid="echo-back-to-review" className={styles.primaryWide}>
              <ArrowLeft className="h-4 w-4" aria-hidden /> Back to the review
            </Button>
          ) : (
            <Button size="lg" onClick={read} disabled={!canRead && !interpreting} busy={interpreting} data-testid="echo-read" className={styles.primaryWide}>
              {!interpreting && <CornerDownLeft className="h-4 w-4" aria-hidden />}
              {interpreting ? "Reading it…" : "Review changes"}
            </Button>
          )}
        </div>
        {interpreting && (
          <p className={styles.statusLine} role="status" data-testid="echo-interpreting">
            Reading it against your records. Nothing changes until you confirm.
          </p>
        )}

        <div className={styles.secondaryActions}>
          {!typedMode && voiceReady && draft && !draft.applied && editable && (
            <>
              <Button size="sm" variant="subtle" onClick={() => field.current?.focus()} data-testid="echo-edit-words">
                <PenLine className="h-4 w-4" aria-hidden /> Edit words
              </Button>
              {draft.transcript.trim() && (
                <Button size="sm" variant="subtle" onClick={() => controller.record("append")} data-testid="echo-add-voice">
                  <MicVocal className="h-4 w-4" aria-hidden /> Record more
                </Button>
              )}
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
          {!typedMode && !interpreting && typedOffered && (
            <Button size="sm" variant="subtle" onClick={() => controller.choose("typed")} data-testid="echo-switch-typed">
              <Keyboard className="h-4 w-4" aria-hidden /> Type instead
            </Button>
          )}
          {typedMode && voiceOffered && !text && (
            <Button size="sm" variant="subtle" onClick={() => controller.choose("voice")} data-testid="echo-switch-voice">
              <Mic className="h-4 w-4" aria-hidden /> Use voice instead
            </Button>
          )}
        </div>

        {typedMode && !draft && <Examples examples={examples} onPick={(x) => { onFill(x); window.setTimeout(() => field.current?.focus(), 0); }} title="Or start from one of these" />}
        {typedMode && !typedOffered && (
          <p className={styles.statusLine} data-testid="echo-typed-off">
            Typing to Echo is paused for your account just now. Your words stay here.
          </p>
        )}
        {!voiceOffered && (
          <p className={styles.statusLine} data-testid="echo-voice-off">
            {voiceOff} Typing does everything voice does.
          </p>
        )}
        {!draft && <Privacy />}
      </div>
    </Stage>
  );
}

/** The same words saved a few minutes ago: they can't be saved again until the person says it's separate. */
export function RepeatNotice({ controller, className }: { controller: EchoController; className?: string }) {
  return (
    <Panel tone="attention" className={cn("mt-3 p-4", className)} role="alert" data-testid="echo-repeat">
      <p className="text-[0.92rem] font-semibold text-paper">You saved these same words a few minutes ago</p>
      <p className="mt-0.5 text-[0.8rem] text-paper/65">Saving them again records them a second time. If it&apos;s the same thing, clear it instead.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => controller.confirmRepeat()} data-testid="echo-repeat-confirm">
          It&apos;s a separate change
        </Button>
        <Button size="sm" variant="subtle" onClick={() => controller.clear()}>
          Clear it
        </Button>
      </div>
    </Panel>
  );
}
