import { cn } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — the "How to fill" mark
   A clipboard whose fields fill in: the first line writes itself, then
   the second, then a tick lands. On the How to fill buttons it plays on a loop,
   so the button shows what it's for before it's read; the motion is CSS
   (`.htf-glyph` in globals.css), and with Reduce motion it rests on the
   filled form. Elsewhere (Settings, search, the offer card) it sits
   still, in one colour. No hooks, so it renders anywhere.
   ════════════════════════════════════════════════════════════════ */

export function HtfGlyph({ className, still = false }: { className?: string; still?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      className={cn("htf-glyph", still && "htf-still", className)}
    >
      <rect x="8" y="2" width="8" height="4" rx="1" />
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
      <path className="htf-fill htf-line-1" d="M8 9h8" pathLength={1} />
      <path className="htf-fill htf-line-2" d="M8 12.5h5" pathLength={1} />
      <path className="htf-fill htf-tick" d="m8.5 17.25 1.75 1.75 3.5-3.5" pathLength={1} />
    </svg>
  );
}

/** The mark at rest, in one colour: for places that name the feature rather than open it. */
export function HtfMark({ className }: { className?: string }) {
  return <HtfGlyph still className={className} />;
}
