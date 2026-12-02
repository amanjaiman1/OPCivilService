import { cn } from "@/lib/utils";
import { ThreeBody, type LoaderSize } from "./three-body";

/**
 * A wait inside the app, drawn with Three-Body, at the right scale for what
 * it stands in for:
 *
 *   page     in place of a page, in the shell's content area
 *   section  in place of part of a page (a list, a panel); give it the
 *            height of what's coming, so nothing jumps when it arrives
 *   inline   beside a few words, in a row
 *
 * It is the status itself (`role="status"`, polite), named by its visible
 * label or, with none, by `srLabel`. A page or section wait appears only
 * once it has lasted longer than a glance (120ms), so a quick one shows
 * nothing; `late` is a word added after a few seconds ("Still loading the
 * page…"). Both are CSS, so there is no timer to start or clear, and the
 * moment the wait ends the element is simply gone.
 */
export interface LoadingStateProps {
  scope?: "page" | "section" | "inline";
  /** Shown with the particles: "Loading admin data…". */
  label?: string;
  /** Read to screen readers when there's no visible label. */
  srLabel?: string;
  /** Added after a few seconds, while it's still waiting. Only what's true: the wait goes on. */
  late?: string;
  size?: LoaderSize;
  /** Hold back for 120ms before showing. On by default for pages and sections. */
  delay?: boolean;
  className?: string;
  /** For a section, the height of what's coming. */
  style?: React.CSSProperties;
}

export function LoadingState({ scope = "section", label, srLabel = "Loading", late, size, delay, className, style }: LoadingStateProps) {
  const held = delay ?? scope !== "inline";
  if (scope === "inline") {
    return (
      <span
        role="status"
        data-scope="inline"
        data-delay={held ? "" : undefined}
        className={cn("fluid-wait inline-flex items-center gap-2", className)}
        style={style}
      >
        <ThreeBody size={size ?? "inline"} />
        {label ? <span>{label}</span> : <span className="sr-only">{srLabel}</span>}
      </span>
    );
  }
  return (
    <div
      role="status"
      data-scope={scope}
      data-delay={held ? "" : undefined}
      className={cn("fluid-wait grid place-items-center", scope === "page" ? "min-h-[60dvh]" : "min-h-32 py-6", className)}
      style={style}
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <ThreeBody size={size ?? "standard"} />
        {label ? <p className="text-sm text-paper/60">{label}</p> : <span className="sr-only">{srLabel}</span>}
        {late && <p className="fluid-wait__late text-xs text-paper/55">{late}</p>}
      </div>
    </div>
  );
}
