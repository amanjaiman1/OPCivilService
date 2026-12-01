"use client";

import { cn } from "@/lib/utils";
import { HtfGlyph } from "./htf-glyph";
import { useWalkthrough } from "./walkthrough-context";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — the HTF ("How to fill") button
   In the top bar of every entry page. It opens the walkthrough for the
   page you're on, not a generic application tour: on Goals it shows how
   to fill the goal form, on Revision how to mark a revision. A page with
   no walkthrough hides it, so it never launches something irrelevant.
   Until that page's walkthrough has been watched it carries a dot.
   Its mark (htf-glyph.tsx) is a form filling itself in, over and over,
   so the button shows what it's for before it's read.
   ════════════════════════════════════════════════════════════════ */

export function WalkthroughButton({ variant }: { variant: "pill" | "icon" }) {
  const { contextual, open, prepare, isOpen } = useWalkthrough();
  if (!contextual) return null;
  // The accessible name starts with the visible "HTF" (WCAG 2.5.3), then says it.
  const label = `HTF: how to fill the form on this page${contextual.unwatched ? " (new)" : ""}`;

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => open(contextual.id)}
        onPointerEnter={prepare}
        onFocus={prepare}
        data-walkthrough-button=""
        aria-label={label}
        title="HTF · How to fill the form on this page"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className={cn(
          "lg-clear relative inline-flex items-center justify-center rounded-full text-paper/70 transition-all duration-200 hover:text-paper",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45",
          variant === "pill" ? "h-10 gap-2 px-3.5 text-[0.8rem] font-semibold tracking-snugg" : "h-10 w-10",
        )}
      >
        <HtfGlyph className={variant === "pill" ? "h-4 w-4" : "h-5 w-5"} />
        {variant === "pill" && <span aria-hidden>HTF</span>}
        {contextual.unwatched && (
          <span aria-hidden className="absolute right-1 top-1 grid h-2.5 w-2.5 place-items-center">
            <span className="tour-new absolute inset-0 rounded-full bg-accent/60" />
            <span className="relative h-2 w-2 rounded-full bg-accent ring-2 ring-[rgb(var(--card))]" />
          </span>
        )}
      </button>
    </div>
  );
}

/**
 * The HTF control for a form that opens its own walkthrough (Daily Capture's
 * header). It names the form it's in rather than the page.
 */
export function FormWalkthroughButton({ id, label = "HTF" }: { id: Parameters<ReturnType<typeof useWalkthrough>["open"]>[0]; label?: string }) {
  const { open, prepare, isOpen } = useWalkthrough();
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
      aria-label={`${label}: how to fill this form`}
      title={`${label} · How to fill this form`}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-paper/75 hover:bg-paper/[0.05] hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent min-h-11"
    >
      <HtfGlyph className="h-5 w-5 lg:h-4 lg:w-4" />
      <span>{label}</span>
    </button>
  );
}
