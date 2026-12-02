import { cn } from "@/lib/utils";

/**
 * Three-Body (Uiverse.io, dovatgabriel, MIT): the one animation for a wait
 * inside DoOrDie. Three particles turn every 2s and wobble every 0.8s, in
 * the theme's accent. Drawn by `loaders.css`, so it needs no JavaScript and
 * renders on the server.
 *
 * Sizes, all the same animation:
 *   inline    16px  in a button or a line of text
 *   small     24px  a form, a small card, the top bar
 *   standard  35px  a page or a section (the source's own size)
 *   large     48px  a long wait with nothing else to look at
 *
 * Decorative by default: whatever it sits in usually says what's loading
 * ("Saving…"). Give it a `label` when nothing else does, and it becomes a
 * polite status with that name.
 */
export type LoaderSize = "inline" | "small" | "standard" | "large";

export interface ThreeBodyProps {
  size?: LoaderSize;
  /** `current` takes the text colour, for a filled control such as a primary button. */
  tone?: "accent" | "current";
  /** Announced to screen readers when nothing around it already says what's loading. */
  label?: string;
  className?: string;
}

export function ThreeBody({ size = "standard", tone = "accent", label, className }: ThreeBodyProps) {
  const orbit = (
    <span
      aria-hidden="true"
      data-size={size}
      data-tone={tone === "current" ? "current" : undefined}
      className={cn("fluid-three-body", !label && className)}
    >
      <span className="fluid-three-body__dot" />
      <span className="fluid-three-body__dot" />
      <span className="fluid-three-body__dot" />
    </span>
  );
  if (!label) return orbit;
  return (
    <span role="status" className={cn("inline-flex", className)}>
      {orbit}
      <span className="sr-only">{label}</span>
    </span>
  );
}
