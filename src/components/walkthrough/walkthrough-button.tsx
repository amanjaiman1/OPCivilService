"use client";

import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { walkthroughMeta } from "@/lib/walkthroughs/registry";
import type { WalkthroughId } from "@/lib/walkthroughs/types";
import { LumenGlyph } from "./lumen-glyph";
import { useOptionalWalkthrough, useWalkthrough } from "./walkthrough-context";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — the Show me how control
   One invitation, in the same place everywhere: first among the page's
   own actions, beside its title (PageHeader puts it there; Home and a
   journal day place it in their own headers), and in the header of a
   workspace that has a lesson (Daily Capture, Focus Mode). It opens the
   lesson for that page, never a generic tour, and a page without a lesson
   shows none. The words are spelled out on every screen size; the name a
   screen reader hears starts with them. Until the lesson is finished it
   carries a small dot that pulses twice, then rests.
   ════════════════════════════════════════════════════════════════ */

// 44px tall on a touch screen, 40px with a mouse, like the page's other actions.
const GATE =
  "lumen-gate inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full pl-3 pr-4 text-sm font-semibold tracking-snugg text-paper sm:h-10 " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 focus-visible:ring-offset-2 focus-visible:ring-offset-ink";

/** True when the page being shown has a lesson, so headers can make room for the button. */
export function useHasPageWalkthrough(): boolean {
  return Boolean(useOptionalWalkthrough()?.contextual);
}

function NewDot() {
  return (
    <span aria-hidden className="absolute -right-0.5 -top-0.5 grid h-2.5 w-2.5 place-items-center">
      <span className="lumen-new absolute inset-0 rounded-full bg-accent/60" />
      <span className="relative h-2 w-2 rounded-full bg-accent ring-2 ring-[rgb(var(--card))]" />
    </span>
  );
}

/** The page's Show me how: opens the lesson for the page it's on. */
export function ShowMeHowButton({ className }: { className?: string }) {
  const walkthrough = useOptionalWalkthrough();
  const contextual = walkthrough?.contextual;
  if (!walkthrough || !contextual) return null;
  const { open, prepare, isOpen } = walkthrough;

  return (
    <button
      type="button"
      onClick={() => open(contextual.id)}
      onPointerEnter={prepare}
      onFocus={prepare}
      data-walkthrough-button=""
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      title="See how this page works, then try it on example records. Nothing is saved."
      className={cn(GATE, className)}
    >
      <LumenGlyph className="h-[1.15rem] w-[1.15rem] text-paper/70" />
      {/* The name starts with what's on screen (WCAG 2.5.3). */}
      <span>Show me how</span>
      <span className="sr-only"> this page works{contextual.unwatched ? " (new)" : ""}</span>
      {contextual.unwatched && <NewDot />}
    </button>
  );
}

/**
 * Show me how for a workspace that has its own lesson (Daily Capture,
 * Focus Mode, Echo's settings). `label` replaces the visible words where
 * there's room to name the feature ("Show me how Echo works").
 */
export function LearnButton({ id, label, className }: { id: WalkthroughId; label?: string; className?: string }) {
  const { open, prepare, isOpen } = useWalkthrough();
  const title = walkthroughMeta(id).title;
  const shown = label ?? "Show me how";
  return (
    <button
      type="button"
      onClick={() => open(id)}
      onPointerEnter={prepare}
      onFocus={prepare}
      data-walkthrough-button=""
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      title={`See how ${title} works, then try it on example records. Nothing is saved.`}
      className={cn(
        "lumen-gate inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full pl-2.5 pr-3.5 text-xs font-semibold text-paper/85 hover:text-paper lg:min-h-10",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45",
        className,
      )}
    >
      <LumenGlyph className="h-[1.05rem] w-[1.05rem] text-paper/70" />
      <span>{shown}</span>
      {!label && <span className="sr-only"> {title} works</span>}
    </button>
  );
}

/**
 * The first time a form with a lesson opens (Daily Capture), a quiet line
 * inside it offers the lesson: inside the form, so it never covers it or
 * stacks a second dialog, and keyboard users reach it in order. One tap
 * takes it or puts it off.
 */
export function FormLearningOffer({ form, className }: { form: string; className?: string }) {
  const walkthrough = useOptionalWalkthrough();
  const offer = walkthrough?.formOffer;
  if (!offer || offer.form !== form) return null;
  const meta = walkthroughMeta(offer.id);
  return (
    <section aria-label={`New: ${meta.title}`} className={cn("relative flex items-start gap-3 rounded-2xl border border-accent/25 bg-accent/[0.06] p-3.5 sm:items-center", className)} data-testid="lumen-form-offer">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-card text-accent shadow-soft">
        <LumenGlyph className="h-5 w-5 text-paper/70" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[0.88rem] font-semibold text-paper">New here? Let&apos;s record your first day together.</p>
        <p className="mt-0.5 text-[0.78rem] leading-relaxed text-paper/65">A short lesson on example records, then you can try it. Nothing is saved.</p>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={offer.take}
            onPointerEnter={walkthrough?.prepare}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[0.8rem] font-semibold text-accent-fg shadow-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
          >
            <LumenGlyph still className="h-4 w-4" /> Show me how
          </button>
          <button type="button" onClick={offer.dismiss} className="min-h-10 rounded-full px-3 text-[0.8rem] font-semibold text-paper/65 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45">
            Maybe later
          </button>
        </div>
      </div>
      <button type="button" onClick={offer.dismiss} aria-label="Dismiss" className="-mr-1 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-paper/50 hover:text-paper">
        <X className="h-4 w-4" aria-hidden />
      </button>
    </section>
  );
}
