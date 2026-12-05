"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { motion } from "framer-motion";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { EASE_OUT, useFocusTrap } from "@/components/tour/kit";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — the lesson surface
   One frame for every lesson view. A lesson the person opened covers the
   app as a dialog: the app behind is inert (keyboard and screen readers
   stay in the lesson), Tab is trapped, and focus goes back where it was
   when it closes. On a phone it is a full-height sheet that respects the
   safe areas and the on-screen keyboard; on a larger screen, a large
   panel with the page softly visible behind it.

   A first-use introduction is different: it appears beside the page as
   a small card that doesn't take focus or block anything, and one tap
   dismisses it.
   ════════════════════════════════════════════════════════════════ */

export type FrameSize = "compact" | "stage";

/**
 * How many lesson frames are on screen. Changing view (the introduction to
 * Show me, Show me to Let me try) replaces one frame with another in the same
 * commit, so the new one renders while the old is still counted: that's a
 * switch, and the scrim stays as it is instead of fading in from nothing,
 * which would flash the page behind.
 */
let framesShown = 0;

export function LessonFrame({
  size,
  label,
  describedBy,
  onDismiss,
  children,
  rootRef,
}: {
  size: FrameSize;
  /** The dialog's name: "Roadmap lesson". It stays the same from step to step. */
  label: string;
  /** The current headline, read after the name. */
  describedBy?: string;
  /** The scrim was pressed. */
  onDismiss: () => void;
  children: ReactNode;
  rootRef: RefObject<HTMLDivElement>;
}) {
  const [switching] = useState(() => framesShown > 0);
  useEffect(() => {
    framesShown += 1;
    return () => {
      framesShown -= 1;
    };
  }, []);
  useLockApp(rootRef);
  useFocusTrap(rootRef, true);
  return (
    <div ref={rootRef} className="lumen-root app-visual-overlay fixed inset-0 z-[95] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={label} aria-describedby={describedBy} data-lumen="">
      <motion.div className="lumen-scrim absolute inset-0" onClick={onDismiss} initial={switching ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} />
      <motion.div
        initial={switching ? { opacity: 0.4, scale: 0.995 } : { opacity: 0, y: 24, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.985 }}
        transition={{ duration: 0.32, ease: EASE_OUT }}
        className={cn(
          "lumen-panel relative flex w-full flex-col overflow-hidden",
          size === "compact"
            ? "max-h-[94%] rounded-t-[1.75rem] pb-[env(safe-area-inset-bottom)] sm:max-h-[min(46rem,100%)] sm:max-w-[27rem] sm:rounded-[1.75rem] sm:pb-0"
            : "h-full sm:h-[min(54rem,100%)] sm:max-w-[74rem] sm:rounded-[1.75rem]",
        )}
      >
        {children}
      </motion.div>
    </div>
  );
}

/** A first-use introduction, beside the page: it takes no focus and blocks nothing. */
export function OfferFrame({ label, describedBy, children }: { label: string; describedBy: string; children: ReactNode }) {
  return (
    <motion.div
      role="dialog"
      aria-modal="false"
      aria-label={label}
      aria-describedby={describedBy}
      initial={{ opacity: 0, y: 24, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 16, scale: 0.98 }}
      transition={{ type: "spring", stiffness: 300, damping: 28 }}
      className="lumen-root fixed inset-x-3 bottom-[calc(var(--bottom-nav-h,0px)+0.75rem)] z-[70] mx-auto max-w-[24rem] sm:inset-x-auto sm:right-5"
      data-lumen="offer"
    >
      <div className="lumen-panel relative overflow-hidden rounded-[1.6rem]">{children}</div>
    </motion.div>
  );
}

export function CloseButton({ onClick, label = "Close lesson", className }: { onClick: () => void; label?: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        "grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line bg-card/60 text-paper/70 transition-colors hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 sm:h-10 sm:w-10",
        className,
      )}
    >
      <X className="h-4 w-4" aria-hidden />
    </button>
  );
}

/**
 * While a lesson covers the app, everything behind it is inert: the app
 * shell and every other layer portalled to the body (a dialog, the Daily
 * Capture popup it may open over). So the keyboard and screen readers stay
 * in the lesson, the form underneath keeps its state untouched, and focus
 * returns where it was afterwards.
 */
export function useLockApp(rootRef: RefObject<HTMLElement>) {
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const mine = rootRef.current;
    const locked: HTMLElement[] = [];
    for (const el of Array.from(document.body.children)) {
      if (!(el instanceof HTMLElement) || (mine && el.contains(mine)) || el.hasAttribute("inert")) continue;
      el.setAttribute("inert", "");
      el.setAttribute("aria-hidden", "true");
      locked.push(el);
    }
    return () => {
      document.body.style.overflow = overflow;
      for (const el of locked) {
        el.removeAttribute("inert");
        el.removeAttribute("aria-hidden");
      }
      if (before && before !== document.body && before.isConnected) before.focus({ preventScroll: true });
    };
  }, [rootRef]);
}

/**
 * The lesson's keys. Escape closes (or closes the menu first); the arrows
 * step, Space pauses, except while typing in a practice field. The app's
 * own shortcuts (⌘K) wait until the lesson is closed.
 */
export function useLessonKeys(handlers: { close: () => void; next?: () => void; back?: () => void; toggle?: () => void }) {
  const ref = useRef(handlers);
  ref.current = handlers;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        ref.current.close();
        return;
      }
      if (e.shiftKey) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target?.closest("input, textarea, select, [contenteditable='true'], [role='radiogroup'], [role='menu']")) return;
      if (e.key === "ArrowRight" && ref.current.next) {
        e.preventDefault();
        ref.current.next();
      } else if (e.key === "ArrowLeft" && ref.current.back) {
        e.preventDefault();
        ref.current.back();
      } else if (e.key === " " && ref.current.toggle && !target?.closest("button, a")) {
        e.preventDefault();
        ref.current.toggle();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
}
