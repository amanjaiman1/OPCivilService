import { cn } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — the learning mark
   A lens, three points of light that come on one after another, and a
   tick they resolve into: understanding, arrived at step by step. On a
   Show me how control it plays once when it appears and once more on
   hover or focus, never on a loop, so it invites without nagging. The
   motion is CSS (`.lumen-glyph` in globals.css); with Reduce motion it
   rests on the finished tick. Elsewhere (Settings, search, cards) it sits
   still. No hooks, so it renders anywhere.
   ════════════════════════════════════════════════════════════════ */

export function LumenGlyph({ className, still = false }: { className?: string; still?: boolean }) {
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
      className={cn("lumen-glyph overflow-visible", still && "lumen-still", className)}
    >
      <circle className="lg-path" cx="12" cy="12" r="9.25" pathLength={1} strokeWidth={1.8} />
      {[7.4, 12, 16.6].map((x, i) => (
        <circle key={x} className="lg-dot" cx={x} cy={12} r={1.55} fill="rgb(var(--accent))" stroke="none" style={{ ["--i" as string]: i }} />
      ))}
      <path className="lg-tick" d="m7.6 12.3 2.95 2.95 5.85-6.2" pathLength={1} stroke="rgb(var(--accent))" strokeWidth={2.2} />
    </svg>
  );
}

/** The mark at rest: for places that name learning rather than open it. */
export function LumenMark({ className }: { className?: string }) {
  return <LumenGlyph still className={className} />;
}
