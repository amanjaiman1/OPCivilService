"use client";

import { forwardRef, type ComponentProps, type ReactNode } from "react";
import { AppLink } from "@/components/layout/app-link";
import { describeAvailability, type Availability } from "@/lib/discover/availability";
import { cn } from "@/lib/utils";
import styles from "./discover.module.css";
import { useDiscoverEnv } from "./env";

/**
 * A link of the workspace: the app's own link in the app; in Release
 * Studio's preview, a link that moves between the preview's pages (or says
 * where it would go), so nothing leaves the preview.
 */
export const WorkspaceLink = forwardRef<HTMLAnchorElement, ComponentProps<typeof AppLink>>(function WorkspaceLink({ href, onClick, ...rest }, ref) {
  const env = useDiscoverEnv();
  if (env.preview) {
    const to = typeof href === "string" ? href : String(href.pathname ?? "/");
    return (
      <a
        ref={ref}
        href={to}
        {...rest}
        onClick={(e) => {
          onClick?.(e);
          if (e.defaultPrevented) return;
          e.preventDefault();
          env.navigate(to);
        }}
      />
    );
  }
  return <AppLink ref={ref} href={href} onClick={onClick} {...rest} />;
});

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the small parts every view shares
   A link that looks like the app's buttons (ui/button.tsx's primary and
   clear glass, for links, which a <button> can't be), the availability
   line, and a numbered step heading.
   ════════════════════════════════════════════════════════════════ */

const BASE =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold tracking-snugg transition-all duration-200 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 focus-visible:ring-offset-2 focus-visible:ring-offset-ink select-none";
const VARIANT = {
  primary: "bg-accent text-accent-fg shadow-accent hover:brightness-[1.06] hover:-translate-y-px",
  outline: "lg-clear text-paper border border-line hover:border-paper/30 hover:-translate-y-px",
  subtle: "lg-clear text-paper/70 hover:text-paper",
} as const;

export function linkButtonClass(variant: keyof typeof VARIANT = "primary", className?: string) {
  return cn(BASE, VARIANT[variant], className);
}

export function ButtonLink({ variant = "primary", className, ...props }: ComponentProps<typeof AppLink> & { variant?: keyof typeof VARIANT }) {
  return <WorkspaceLink {...props} className={linkButtonClass(variant, className)} />;
}

/** The dot's tone for each availability state: on, try in the demo, waiting, or not for this viewer. */
function tone(a: Availability): string {
  if (a.state === "available") return a.deviceCheck ? styles.dotWait : styles.dotOn;
  if (a.state === "demo") return styles.dotDemo;
  if (a.state === "pending" || a.state === "eligible-accounts" || a.state === "admin-disabled") return styles.dotWait;
  return "";
}

/** "Available to you", "Try it in the demo", "Coming later": the words availability.ts gives, never more. */
export function AvailabilityTag({ availability, sentence = false, className }: { availability: Availability; sentence?: boolean; className?: string }) {
  const words = describeAvailability(availability);
  return (
    <span className={cn(styles.availability, className)} data-availability={availability.state}>
      <span className={cn(styles.availabilityDot, tone(availability))} aria-hidden />
      <span>
        <span className={styles.availabilityLabel}>{words.label}</span>
        {sentence && <span className={styles.availabilitySentence}> {words.sentence}</span>}
      </span>
    </span>
  );
}

export function StepHead({ number, id, title, children }: { number: string; id: string; title: string; children?: ReactNode }) {
  return (
    <div className={styles.stepHead}>
      <span className={styles.stepNumber} aria-hidden>
        {number}
      </span>
      <div className="min-w-0">
        <h2 id={id} className={styles.stepTitle}>
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}

/** Two digits, as the chapters number themselves: "01". */
export const twoDigits = (n: number) => String(n).padStart(2, "0");
