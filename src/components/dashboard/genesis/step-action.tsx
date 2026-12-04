"use client";

import Link from "next/link";
import { ArrowRight, NotebookPen } from "lucide-react";
import { useCapture } from "@/components/capture/capture-provider";
import { cn } from "@/lib/utils";
import type { StepAction, StepTarget } from "@/lib/genesis/next-step";
import styles from "./genesis.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT GENESIS — doing a step
   A step is only ever a way somewhere: Daily Capture opened in place
   (the existing provider, the same way the dock and Alt+N open it), a
   link to the page that owns the work, or a scroll to a part of Home.
   Nothing here records anything.
   ════════════════════════════════════════════════════════════════ */

const TARGET_ID: Record<StepTarget, string> = {
  "today-habits": "genesis-today-habits",
  growth: "genesis-growth",
  explore: "genesis-explore",
};

/** Brings a part of Home into view and puts focus on its heading. */
export function goToPart(target: StepTarget) {
  const el = document.getElementById(TARGET_ID[target]);
  if (!el) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
  const heading = (el.matches("[tabindex]") ? el : el.querySelector<HTMLElement>("[data-genesis-focus]")) as HTMLElement | null;
  heading?.focus({ preventScroll: true });
}

export function StepActionControl({
  action,
  tone,
  primary,
  className,
}: {
  action: StepAction;
  tone: "accent" | "quiet" | "plain";
  /** Marks Home's one dominant action (and lets the measurements find it). */
  primary?: boolean;
  className?: string;
}) {
  const capture = useCapture();
  // The app's own materials: bg-accent carries each theme's gloss and lit edge, glass-ghost its clear glass.
  const cls = cn(
    tone === "accent" ? cn("bg-accent text-accent-fg shadow-accent", styles.cta) : tone === "quiet" ? cn("glass-ghost", styles.ctaQuiet) : styles.ctaPlain,
    className,
  );
  const mark = primary ? { "data-genesis-primary": "" } : {};

  if (action.kind === "capture") {
    if (!capture.available) return null;
    return (
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => capture.open(action.section ? { section: action.section } : {})}
        onFocus={capture.prepare}
        onPointerEnter={capture.prepare}
        className={cls}
        {...mark}
      >
        {tone === "accent" && <NotebookPen className="h-4 w-4 shrink-0" aria-hidden />}
        <span>{action.label}</span>
      </button>
    );
  }
  if (action.kind === "scroll") {
    return (
      <button type="button" onClick={() => goToPart(action.target)} className={cls} {...mark}>
        <span>{action.label}</span>
        <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
      </button>
    );
  }
  return (
    <Link href={action.href} className={cls} {...mark}>
      <span>{action.label}</span>
      <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
    </Link>
  );
}
