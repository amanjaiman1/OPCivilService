"use client";

import { forwardRef } from "react";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import styles from "./nexus.module.css";

/* PROJECT NEXUS — Echo's signature orb. It shows only what Echo is really doing (the workspace
   reads the state from the controller: components/echo/echo-home.tsx signatureStateOf), moves
   only while listening, reading or saving, and is still under reduced motion. ECHO CONTINUITY ·
   ONE ECHO: it is the workspace header's mark (size "small"), so the same orb is there in every
   step, from the home to the saved outcome. LUCID: while listening its ring follows the
   microphone's real level (--level, set from the meter; 0 with no audio); "answer" turns
   attention to an answer once, and "error" says calmly that something didn't finish. */

export type SignatureState = "idle" | "listening" | "processing" | "understanding" | "clarification" | "review" | "saving" | "verified" | "answer" | "error" | "unavailable";

const SIGNATURE_TEXT: Record<SignatureState, string> = {
  idle: "Echo is ready",
  listening: "Echo is listening",
  processing: "Echo is writing out what you said",
  understanding: "Echo is reading it against your records",
  clarification: "Echo has a question for you",
  review: "Echo is ready for you to review",
  saving: "Echo is saving",
  verified: "Saved and checked",
  answer: "Echo has an answer for you",
  error: "Something didn't finish. See what Echo says below",
  unavailable: "Echo isn't available just now",
};

export const SignatureOrb = forwardRef<HTMLSpanElement, { state: SignatureState; size?: "small" }>(function SignatureOrb({ state, size }, ref) {
  return (
    <span ref={ref} className={styles.orb} data-state={state} data-size={size} role="img" aria-label={SIGNATURE_TEXT[state]} title={SIGNATURE_TEXT[state]} data-testid="echo-signature-orb">
      <span className={styles.orbHalo} aria-hidden />
      <span className={styles.orbCore} aria-hidden />
      <span className={styles.orbRing} aria-hidden />
      <Sparkles className={cn(styles.orbGlyph, size === "small" ? "h-4 w-4" : "h-5 w-5")} aria-hidden />
    </span>
  );
});
