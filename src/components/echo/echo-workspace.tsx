"use client";

import { useEffect, useState } from "react";
import { AudioLines, ChevronLeft, Keyboard, Mic, MicOff, Settings2, ShieldCheck, Timer, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { Switch } from "@/components/ui/switch";
import { FormWalkthroughButton } from "@/components/walkthrough/walkthrough-button";
import { useWalkthrough } from "@/components/walkthrough/walkthrough-context";
import { downloadSize, productModels } from "@/lib/echo/models/manifest";
import { useChronicle } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { EchoController, EchoViewState, InputMode } from "./controller";
import { TranscriptEditor, VoicePanel } from "./echo-entry";
import { ModelSettings } from "./echo-model";
import { AliasOffer, Review } from "./echo-review";
import { useEchoInternals, useEchoState } from "./echo-runtime";
import { megabytes } from "./labels";
import styles from "./echo.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the workspace
   Opened from the dock's left sector, over any page. Say or type what
   you did; read and correct the words; see exactly what Echo would
   change, record by record; answer what it asks; then one Save. In
   the interactive demo it works on the sample records, in this tab's
   memory; for a signed-in account, Save goes to the account through the
   server (account-host.ts), and only once the server has saved it does
   anything change.

   Closing it (the cross, Escape, a tap outside, another page) turns
   the microphone off at once and stops a download; a draft waits in
   memory until the account signs out. It goes back to whatever opened
   it. Nothing here starts the microphone or a download by itself:
   each has its own button.
   ════════════════════════════════════════════════════════════════ */

type View = "entry" | "settings";

const MODES: { label: string; value: InputMode }[] = [
  { label: "Speak", value: "voice" },
  { label: "Type", value: "typed" },
];

export function EchoWorkspace({ returnFocus }: { returnFocus: HTMLElement | null }) {
  const { controller, mode, focusActive, close, paused, inputs } = useEchoInternals();
  const state = useEchoState(controller);
  const [view, setView] = useState<View>("entry");
  const { isOpen: walkthroughOpen } = useWalkthrough();
  const demo = mode === "demo";
  const v = state.voice;

  // The walkthrough plays over the workspace: nothing listens behind it.
  useEffect(() => {
    if (walkthroughOpen && v.state === "recording") controller.pause();
  }, [walkthroughOpen, v.state, controller]);

  return (
    <Modal
      open
      onClose={close}
      ariaLabel="Echo"
      returnFocus={returnFocus}
      className="sm:max-w-[min(64rem,calc(100vw-2rem))] max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:rounded-none max-sm:pt-[env(safe-area-inset-top)] sm:h-[min(52rem,calc(100dvh-2rem))] sm:max-h-[calc(100dvh-2rem)]"
      bodyClassName="flex min-h-0 flex-1 flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-6"
    >
      <div className={cn(styles.workspace, "flex min-h-0 flex-1 flex-col gap-3")} data-testid="echo-workspace" data-voice-state={v.state} data-voice-error={v.error ?? ""} data-engine={state.engine.phase}>
        <header className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className={styles.mark} aria-hidden>
              <AudioLines className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[1.15rem] font-semibold tracking-[-0.02em] text-paper">Echo</h2>
              <p className="truncate text-[0.75rem] text-paper/55">Voice data entry{demo ? " · Interactive demo" : ""}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              className={styles.round}
              onClick={() => setView(view === "settings" ? "entry" : "settings")}
              aria-pressed={view === "settings"}
              aria-label="Echo settings"
              title="Settings"
              data-testid="echo-settings-button"
            >
              <Settings2 className="h-4 w-4" aria-hidden />
            </button>
            <button type="button" className={styles.round} onClick={close} aria-label="Close Echo" title="Close (the microphone turns off)" data-testid="echo-close">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </header>

        <div className="flex flex-wrap items-center gap-1.5" data-testid="echo-status-strip">
          <span
            className={styles.chip}
            title={
              mode === "cloud"
                ? "Recognition and reading run in this browser. What you say or type isn't sent anywhere; what you save goes to your account, like any change you make in the app."
                : "Recognition and reading run in this browser. Nothing you say or type is sent anywhere."
            }
          >
            <ShieldCheck className="h-3 w-3" aria-hidden /> On this device
          </span>
          <span className={styles.chip} data-tone={v.microphoneOn ? "problem" : undefined} data-testid="echo-mic-indicator" data-on={v.microphoneOn ? "true" : "false"}>
            {v.microphoneOn ? <Mic className="h-3 w-3" aria-hidden /> : <MicOff className="h-3 w-3" aria-hidden />}
            {v.microphoneOn ? "Microphone on" : "Microphone off"}
          </span>
          {demo && <span className={styles.chip}>Sample records, this tab only</span>}
          <span className="ml-auto">
            <FormWalkthroughButton id="echo" label="How to use Echo" />
          </span>
        </div>

        {paused && (
          <p className="flex items-start gap-2 rounded-2xl border border-line bg-paper/[0.03] px-3 py-2 text-[0.78rem] text-paper/70" role="status" data-testid="echo-paused">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
            <span>Echo is paused for your account just now. Your words stay here, and nothing can be saved until it&apos;s back.</span>
          </p>
        )}

        {focusActive && (
          <p className="flex items-start gap-2 rounded-2xl border border-line bg-paper/[0.03] px-3 py-2 text-[0.78rem] text-paper/70" data-testid="echo-focus-note">
            <Timer className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
            <span>A Focus session is going. Echo leaves it alone: nothing here starts, stops or changes its timer.</span>
          </p>
        )}

        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {view === "settings" ? (
            <SettingsView state={state} controller={controller} onBack={() => setView("entry")} />
          ) : state.mode === null ? (
            <FirstUse controller={controller} full={!state.introSeen} inputs={inputs} />
          ) : (
            <Entry state={state} controller={controller} demo={demo} inputs={inputs} />
          )}
        </div>

        <p className="sr-only" role="status" aria-live="polite" data-testid="echo-live">
          {state.announcement.text}
          {state.announcement.id % 2 ? "\u200b" : ""}
        </p>
      </div>
    </Modal>
  );
}

/* ── first use ───────────────────────────────────────────────── */

function FirstUse({ controller, full, inputs }: { controller: EchoController; full: boolean; inputs: { typed: boolean; voice: boolean } }) {
  const model = inputs.voice ? productModels()[0] : undefined;
  return (
    <div className={cn(styles.enter, "mx-auto flex min-h-full max-w-[46rem] flex-col justify-center gap-4 py-2")} data-testid="echo-first-use">
      {full && (
        <div className="flex items-center gap-4">
          <span className={styles.heroOrb} aria-hidden>
            <AudioLines className="h-7 w-7 text-accent" />
          </span>
          <div className="min-w-0 space-y-1">
            <p className="text-[1.1rem] font-semibold tracking-[-0.01em] text-paper">Say what you did. Echo files it.</p>
            <p className="text-[0.86rem] leading-relaxed text-paper/70">
              Tell Echo about your day in your own words: hours studied, topics finished, revision, water, pages read. It shows exactly what it would change in your records, and saves nothing until you press Save.
            </p>
          </div>
        </div>
      )}
      {!full && <p className="text-[0.95rem] font-semibold text-paper">How would you like to tell Echo?</p>}
      <div className={styles.choices}>
        {model ? (
          <button type="button" className={styles.choice} onClick={() => controller.choose("voice")} data-testid="echo-choose-voice">
            <span className="flex items-center gap-2 text-[0.95rem] font-semibold">
              <Mic className="h-5 w-5 text-accent" aria-hidden /> Speak
            </span>
            <span className="text-[0.8rem] leading-relaxed text-paper/65">Recognised on this device, in English. It needs a one-time {megabytes(downloadSize(model))} download, and asks before it starts.</span>
          </button>
        ) : (
          <div className={cn(styles.choice, "opacity-70")} data-testid="echo-voice-off">
            <span className="flex items-center gap-2 text-[0.95rem] font-semibold">
              <MicOff className="h-5 w-5 text-paper/50" aria-hidden /> Speak
            </span>
            <span className="text-[0.8rem] leading-relaxed text-paper/65">Voice isn&apos;t offered in this version. Typing does everything voice does.</span>
          </div>
        )}
        {inputs.typed ? (
          <button type="button" className={styles.choice} onClick={() => controller.choose("typed")} data-testid="echo-choose-typed">
            <span className="flex items-center gap-2 text-[0.95rem] font-semibold">
              <Keyboard className="h-5 w-5 text-accent" aria-hidden /> Type
            </span>
            <span className="text-[0.8rem] leading-relaxed text-paper/65">Works straight away with nothing to install. English, Hindi or Hinglish.</span>
          </button>
        ) : (
          <div className={cn(styles.choice, "opacity-70")} data-testid="echo-typed-off">
            <span className="flex items-center gap-2 text-[0.95rem] font-semibold">
              <Keyboard className="h-5 w-5 text-paper/50" aria-hidden /> Type
            </span>
            <span className="text-[0.8rem] leading-relaxed text-paper/65">Typing to Echo is paused for your account just now.</span>
          </div>
        )}
      </div>
      {full && (
        <ul className="space-y-1 text-[0.78rem] text-paper/60">
          <li>· Your voice is recognised in this browser and never sent anywhere. Audio is dropped once it&apos;s written out.</li>
          <li>· You read, and can change, every word before Echo reads it.</li>
          <li>· Health readings and the diary need your permission, each time.</li>
        </ul>
      )}
    </div>
  );
}

/* ── the entry: input on the left, what it would change on the right ── */

function Entry({ state, controller, demo, inputs }: { state: EchoViewState; controller: EchoController; demo: boolean; inputs: { typed: boolean; voice: boolean } }) {
  const typed = state.mode === "typed";
  const v = state.voice;
  const busy = ["recording", "paused", "transcribing", "proposing", "executing"].includes(v.state);
  const toTyped = () => controller.choose("typed");
  return (
    <div className="space-y-3 pb-1">
      <div>
        <Segmented
          label="How to tell Echo"
          className="w-fit"
          // What's offered now, and always the one in use (turned off meanwhile, it still shows: reading it is refused).
          options={MODES.filter((m) => (m.value === "voice" ? inputs.voice : inputs.typed) || m.value === (state.mode ?? "typed"))}
          value={state.mode ?? "typed"}
          onChange={(m) => {
            if (!busy || m === "typed") controller.choose(m);
          }}
        />
      </div>
      <div className={styles.columns}>
        <div className={cn("space-y-3", styles.sticky)}>
          {!typed && <VoicePanel state={state} controller={controller} onType={toTyped} />}
          <TranscriptEditor state={state} controller={controller} typed={typed} />
        </div>
        <div className="min-w-0 space-y-3">
          <AliasOffer state={state} controller={controller} demo={demo} />
          <Review state={state} controller={controller} demo={demo} />
          {!state.contract && v.state !== "proposing" && <Waiting typed={typed} />}
        </div>
      </div>
    </div>
  );
}

function Waiting({ typed }: { typed: boolean }) {
  return (
    <section className={cn(styles.surface, "space-y-2 p-4")} data-testid="echo-review-empty">
      <p className="text-[0.9rem] font-semibold text-paper">What Echo would change shows here</p>
      <ul className="space-y-1 text-[0.8rem] leading-relaxed text-paper/65">
        <li>· {typed ? "Type what you did, then Read it." : "Record what you did, check the words, then Read it."}</li>
        <li>· Each change shows its record, what&apos;s there now and what it would be.</li>
        <li>· Echo asks when something isn&apos;t clear, and never guesses a record for you.</li>
        <li>· Nothing is saved until you press Save.</li>
      </ul>
    </section>
  );
}

/* ── settings ────────────────────────────────────────────────── */

function SettingsView({ state, controller, onBack }: { state: EchoViewState; controller: EchoController; onBack: () => void }) {
  const { mode } = useEchoInternals();
  // Re-read whenever the account's personal words change.
  useChronicle((s) => s.profile.echo?.aliases);
  const words = controller.aliases();
  const [confirmAll, setConfirmAll] = useState(false);
  return (
    <div className={cn(styles.enter, "max-w-[46rem] space-y-5 pb-2")} data-testid="echo-settings">
      <Button variant="subtle" size="sm" onClick={onBack} className="-ml-2">
        <ChevronLeft className="h-4 w-4" aria-hidden /> Back
      </Button>

      <section className="space-y-2">
        <h3 className={styles.label}>Allowed for this sitting</h3>
        {(
          [
            ["health", "Health readings", "Water, sleep, exercise and your other readings. Off until you allow it."],
            ["diary", "Diary", "A diary entry you ask for, shown word for word before it's saved. Echo never reads your diary."],
          ] as const
        ).map(([k, label, body]) => (
          <div key={k} className={cn(styles.surface, "flex items-start justify-between gap-3 p-3")}>
            <div className="min-w-0">
              <p className="text-[0.86rem] font-semibold text-paper" id={`echo-perm-${k}`}>
                {label}
              </p>
              <p className="mt-0.5 text-[0.76rem] leading-relaxed text-paper/60">{body} Turns off again when Echo closes.</p>
            </div>
            <Switch checked={state.permissions[k]} onChange={(on) => void controller.setPermission(k, on)} label={`Allow ${label.toLowerCase()} for this sitting`} describedBy={`echo-perm-${k}`} />
          </div>
        ))}
      </section>

      <section className="space-y-2" data-testid="echo-personal-words">
        <h3 className={styles.label}>Personal words</h3>
        {words.length === 0 ? (
          <p className="text-[0.8rem] leading-relaxed text-paper/60">
            None yet. When you pick one of your records for a name Echo didn&apos;t know, it can remember the name for this account, so it understands you next time.
          </p>
        ) : (
          <>
            <ul className="space-y-1.5">
              {words.map((w) => (
                <li key={w.id} className={cn(styles.surface, "flex items-center justify-between gap-3 px-3 py-2")}>
                  <span className="min-w-0 text-[0.82rem] text-paper">
                    “{w.phrase}” <span className="text-paper/55">means</span> {w.label}
                  </span>
                  <Button size="sm" variant="subtle" onClick={() => controller.removeAlias(w.id)} aria-label={`Remove “${w.phrase}”`}>
                    <Trash2 className="h-4 w-4" aria-hidden /> Remove
                  </Button>
                </li>
              ))}
            </ul>
            {confirmAll ? (
              <div className="flex flex-wrap items-center gap-2 text-[0.8rem]">
                <span className="text-paper/75">Remove every personal word for this account?</span>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    controller.removeAlias(null);
                    setConfirmAll(false);
                  }}
                  data-testid="echo-words-reset-confirm"
                >
                  Remove all
                </Button>
                <Button size="sm" variant="subtle" onClick={() => setConfirmAll(false)}>
                  Keep them
                </Button>
              </div>
            ) : (
              <Button size="sm" variant="outline" onClick={() => setConfirmAll(true)} data-testid="echo-words-reset">
                Reset personal words
              </Button>
            )}
          </>
        )}
      </section>

      <section className="space-y-2">
        <h3 className={styles.label}>Voice</h3>
        <ModelSettings engine={state.engine} controller={controller} />
      </section>

      <section className="space-y-1.5">
        <h3 className={styles.label}>Privacy</h3>
        <ul className="space-y-1 text-[0.78rem] leading-relaxed text-paper/65">
          <li>· Speech is recognised in this browser by an open model. No recording, transcript or proposal is sent anywhere, and no paid service is used.</li>
          <li>· Audio is held in memory only while recording, and dropped as soon as it&apos;s written out. It&apos;s never stored.</li>
          <li>· The transcript and what Echo proposes stay in this tab&apos;s memory, and are gone when you sign out or reload.</li>
          <li>· The microphone is on only while the orb is lit. Closing Echo, another page, or hiding the page turns it off.</li>
          {mode === "cloud" && <li>· When you press Save, the changes go to your account like any edit you make in the app, with a receipt of ids so a retry never saves them twice. Your words don&apos;t go with them.</li>}
        </ul>
      </section>
    </div>
  );
}
