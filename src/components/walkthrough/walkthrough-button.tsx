"use client";

import { cn } from "@/lib/utils";
import { HtfGlyph } from "./htf-glyph";
import { useOptionalWalkthrough, useWalkthrough } from "./walkthrough-context";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — the "How to fill" button
   On the page itself, beside the page's title (PageHeader puts it there;
   Home and a journal day place it in their own headers), so it reads as
   part of the page it explains. It opens the walkthrough for that page,
   not a generic tour: on Goals it shows how to fill the goal form, on
   Revision how to mark a revision. A page with no walkthrough shows none,
   so it never opens something irrelevant. The label is spelled out on
   every screen size. Until the page's walkthrough has been watched it
   carries a dot. Its mark (htf-glyph.tsx) is a form filling itself in.
   ════════════════════════════════════════════════════════════════ */

// 44px tall on a touch screen, 40px with a mouse, like the page's other actions.
const BUTTON =
  "lg-clear relative inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-line px-3.5 text-sm font-semibold sm:h-10 sm:px-4 tracking-snugg text-paper transition-all duration-200 hover:-translate-y-px hover:border-paper/25 " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 focus-visible:ring-offset-2 focus-visible:ring-offset-ink";

/** True when the page being shown has a walkthrough, so headers can make room for the button. */
export function useHasPageWalkthrough(): boolean {
  return Boolean(useOptionalWalkthrough()?.contextual);
}

export function HowToFillButton({ className }: { className?: string }) {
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
      // Also pauses the mark's loop while the walkthrough is open (globals.css).
      aria-expanded={isOpen}
      title="Watch the form on this page fill itself in. Nothing is saved."
      className={cn(BUTTON, className)}
    >
      <HtfGlyph className="h-4 w-4 text-accent" />
      {/* The name starts with what's on screen (WCAG 2.5.3). */}
      <span>How to fill</span>
      <span className="sr-only"> the form on this page{contextual.unwatched ? " (new)" : ""}</span>
      {contextual.unwatched && (
        <span aria-hidden className="absolute -right-0.5 -top-0.5 grid h-2.5 w-2.5 place-items-center">
          <span className="tour-new absolute inset-0 rounded-full bg-accent/60" />
          <span className="relative h-2 w-2 rounded-full bg-accent ring-2 ring-[rgb(var(--card))]" />
        </span>
      )}
    </button>
  );
}

/**
 * The "How to fill" control for a form that opens its own walkthrough
 * (Daily Capture's footer). It names the form it's in rather than the page.
 * `label` names it otherwise, for a workspace that isn't a form ("How to use
 * Echo"); the walkthrough it opens is the same kind.
 */
export function FormWalkthroughButton({ id, label }: { id: Parameters<ReturnType<typeof useWalkthrough>["open"]>[0]; label?: string }) {
  const { open, prepare, isOpen } = useWalkthrough();
  if (label) {
    return (
      <button
        type="button"
        onClick={() => open(id)}
        onPointerEnter={prepare}
        onFocus={prepare}
        data-walkthrough-button=""
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        title="Watch it work on sample records. Nothing is saved."
        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-paper/75 hover:bg-paper/[0.05] hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent min-h-11"
      >
        <HtfGlyph className="h-5 w-5 lg:h-4 lg:w-4" />
        <span>{label}</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => open(id)}
      onPointerEnter={prepare}
      onFocus={prepare}
      data-walkthrough-button=""
      aria-haspopup="dialog"
      // Also pauses the mark's loop while the walkthrough covers the form.
      aria-expanded={isOpen}
      title="Watch this form fill itself in. Nothing is saved."
      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-paper/75 hover:bg-paper/[0.05] hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent min-h-11"
    >
      <HtfGlyph className="h-5 w-5 lg:h-4 lg:w-4" />
      <span>How to fill</span>
      <span className="sr-only"> this form</span>
    </button>
  );
}
