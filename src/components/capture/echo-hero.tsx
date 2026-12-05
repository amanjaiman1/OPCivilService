"use client";

import { AudioLines, Keyboard, Languages, Mic, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import styles from "./project-one.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ONE — Echo, at the centre of Your day
   The first thing on the page to reach for: an orb of the theme's own
   accent and two plain choices, Speak and Type. It loads nothing of
   Echo until one is chosen, and never starts the microphone or a
   download: Speak opens Echo's own voice set-up, which asks first.

   The orb says only what is true now. At rest it's still; it turns a
   thin ring of light while Echo is getting ready or reading words, and
   it greys out when Echo can't be used. What Echo can record is said in
   the words under it, and so is which languages work: typed English,
   Hindi and Hinglish, spoken English only (speech has no other model).
   ════════════════════════════════════════════════════════════════ */

export type HeroState = "ready" | "preparing" | "processing" | "question" | "review" | "saved" | "unavailable";

const STATE_WORDS: Record<HeroState, string | null> = {
  ready: null,
  preparing: "Getting Echo ready…",
  processing: "Echo is reading your words…",
  question: "Echo has a question for you",
  review: "Echo's changes are ready to review",
  saved: "Echo saved your changes",
  unavailable: null,
};

export function EchoOrb({ state, className }: { state: HeroState; className?: string }) {
  return (
    <span className={cn(styles.orb, className)} data-state={state} aria-hidden data-testid="day-echo-orb">
      <span className={styles.orbRing} />
      <AudioLines className={styles.orbWave} strokeWidth={2.2} />
    </span>
  );
}

export function EchoHero({
  state,
  voice,
  typed,
  unavailable,
  onSpeak,
  onType,
  resume,
}: {
  state: HeroState;
  /** Speech is offered here (the build's English model, and the account's control). */
  voice: boolean;
  /** Typing to Echo is offered. */
  typed: boolean;
  /** Why Echo can't be used just now, when it can't. */
  unavailable: string | null;
  onSpeak: () => void;
  onType: () => void;
  /** Echo has words or a review waiting: one button goes back to it. */
  resume: string | null;
}) {
  const shown = unavailable ? "unavailable" : state;
  return (
    <section className={styles.hero} aria-labelledby="day-echo-title" data-testid="day-echo">
      <EchoOrb state={shown} />
      <h3 id="day-echo-title" className={styles.heroTitle}>
        Tell Echo, or ask it.
      </h3>
      <p className={styles.heroText}>Record your study, topics, revision and health, set a goal, or ask how your preparation is going. You review every change first.</p>
      {STATE_WORDS[shown] && (
        <p className={styles.heroState} role="status" data-testid="day-echo-state">
          {STATE_WORDS[shown]}
        </p>
      )}
      {unavailable ? (
        <p className={cn(styles.heroText, "mt-4 font-medium text-paper/75")} role="status" data-testid="day-echo-unavailable">
          {unavailable}
        </p>
      ) : resume ? (
        <div className={styles.heroActions}>
          <button type="button" className={cn(styles.heroButton, styles.heroPrimary)} onClick={onType} data-testid="day-echo-resume">
            <AudioLines className="h-4 w-4" aria-hidden /> {resume}
          </button>
        </div>
      ) : (
        <div className={styles.heroActions}>
          {voice && (
            <button type="button" className={cn(styles.heroButton, styles.heroPrimary)} onClick={onSpeak} data-testid="day-echo-speak">
              <Mic className="h-4 w-4" aria-hidden /> Speak
            </button>
          )}
          {typed && (
            <button type="button" className={cn(styles.heroButton, voice ? styles.heroSecondary : styles.heroPrimary)} onClick={onType} data-testid="day-echo-type">
              <Keyboard className="h-4 w-4" aria-hidden /> Type
            </button>
          )}
        </div>
      )}
      <div className={styles.heroMeta}>
        <span>
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> You review every change before it&apos;s saved
        </span>
        <span>
          <Languages className="h-3.5 w-3.5" aria-hidden />
          {voice ? "Type in English, Hindi or Hinglish · speak in English" : "Type in English, Hindi or Hinglish"}
        </span>
      </div>
    </section>
  );
}
