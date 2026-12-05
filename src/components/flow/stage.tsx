"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check } from "lucide-react";
import { useMatchMedia } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { FLOW_EASE, FLOW_MS, stageEnter } from "./motion";
import styles from "./flow.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT FLOW — the guided stage
   The pieces both workspaces are built from, and nothing else: the
   quiet three-step indicator (Tell · Review · Done, Choose · Focus ·
   Accomplish), a stage that arrives with one purposeful motion and
   takes the keyboard's focus with it, the heading every stage opens
   with, and the footer that keeps the one primary action in reach.

   Pure presentation. It knows nothing of Echo or Focus: each
   workspace works out its own stage from its controller and hands it
   here, so a stage on screen can never disagree with the engine.
   ════════════════════════════════════════════════════════════════ */

export interface FlowStep {
  id: string;
  label: string;
}

/** Where the person is in the journey: done, here, next. Not a control: the stages follow what's happening. */
export function StageIndicator({ steps, current, label, className }: { steps: readonly FlowStep[]; current: string; label: string; className?: string }) {
  const at = Math.max(0, steps.findIndex((s) => s.id === current));
  return (
    <ol className={cn(styles.steps, className)} aria-label={label} data-testid="flow-steps" data-current={current}>
      {steps.map((s, i) => {
        const state = i < at ? "done" : i === at ? "current" : "upcoming";
        return (
          <li key={s.id} className={styles.step} data-state={state} aria-current={state === "current" ? "step" : undefined}>
            <span className={styles.stepDot} aria-hidden>
              {state === "done" && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
            </span>
            <span className={styles.stepLabel}>{s.label}</span>
            {state !== "current" && <span className="sr-only">{state === "done" ? ", done" : ", next"}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * One stage of a workspace: a column that fills the space under the header, its body
 * scrolling on its own and its footer (when it has one) fixed at the bottom, so the
 * primary action is never below the fold. Re-key it (`stageKey`) to bring it in again.
 */
export function Stage({
  stageKey,
  children,
  footer,
  className,
  bodyClassName,
  width = "regular",
  testId,
  ...data
}: {
  stageKey: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** How wide the content may grow: a single purpose reads best narrow. */
  width?: "narrow" | "regular" | "wide";
  testId?: string;
} & Record<`data-${string}`, string | undefined>) {
  return (
    <motion.div key={stageKey} {...stageEnter()} className={cn(styles.stage, className)} data-testid={testId} data-flow-stage={stageKey} {...data}>
      <div className={cn(styles.stageBody, "no-scrollbar")} data-flow-scroll="">
        <div className={cn(styles.stageInner, styles[`w-${width}`], bodyClassName)}>{children}</div>
      </div>
      {footer ? (
        <div className={styles.footer}>
          <div className={cn(styles.footerInner, styles[`w-${width}`])}>{footer}</div>
        </div>
      ) : null}
    </motion.div>
  );
}

/** The question a stage asks, and the line under it. Focus lands here when a stage replaces the control that was pressed. */
export function StageHeading({
  title,
  lede,
  eyebrow,
  align = "center",
  id,
  className,
  titleTestId,
}: {
  title: ReactNode;
  lede?: ReactNode;
  eyebrow?: ReactNode;
  align?: "center" | "start";
  id?: string;
  className?: string;
  titleTestId?: string;
}) {
  return (
    <header className={cn(styles.heading, align === "center" && styles.headingCenter, className)}>
      {eyebrow ? <p className={styles.eyebrow}>{eyebrow}</p> : null}
      <h3 id={id} className={styles.title} tabIndex={-1} data-stage-heading="" data-testid={titleTestId}>
        {title}
      </h3>
      {lede ? <p className={styles.lede}>{lede}</p> : null}
    </header>
  );
}

/**
 * When the stage changes and the control that had focus went with the old one, focus moves
 * to the new stage's heading, so the keyboard and a screen reader carry on from there rather
 * than from the top of the page. Focus that is still somewhere sensible is left alone.
 */
export function useStageFocus(root: RefObject<HTMLElement | null>, key: string) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const id = window.requestAnimationFrame(() => {
      const box = root.current;
      if (!box) return;
      const active = document.activeElement as HTMLElement | null;
      const lost = !active || active === document.body || !active.isConnected || !box.contains(active);
      if (!lost) return;
      box.querySelector<HTMLElement>("[data-stage-heading]")?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(id);
  }, [key, root]);
}

/**
 * How much of the layout the on-screen keyboard covers, in pixels (0 with no keyboard): the
 * visual viewport's shortfall. Set as `--flow-kb` on `root`, so a stage's body can scroll its
 * last field clear of the keyboard and its footer can step aside while the keyboard is up.
 */
export function useKeyboardInset(root: RefObject<HTMLElement | null>): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!vv) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const covered = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
        // Under 80px is browser chrome moving, not a keyboard.
        const kb = covered >= 80 ? covered : 0;
        root.current?.style.setProperty("--flow-kb", `${kb}px`);
        setOpen(kb > 0);
      });
    };
    measure();
    vv.addEventListener("resize", measure);
    vv.addEventListener("scroll", measure);
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener("resize", measure);
      vv.removeEventListener("scroll", measure);
    };
  }, [root]);
  return open;
}

/**
 * A section that opens and closes in place under the control that owns it (which says
 * so with aria-expanded and aria-controls). Its contents aren't in the page while it's
 * closed, so nothing in a closed section can take the keyboard's focus.
 */
export function Reveal({ open, id, children, className }: { open: boolean; id: string; children: ReactNode; className?: string }) {
  // ECHO CONTINUITY · LUCID: with reduced motion it opens and closes at once (height and opacity too, not only transforms).
  const reduce = useMatchMedia("(prefers-reduced-motion: reduce)");
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          id={id}
          key={id}
          // Clipped only while it opens or closes: open, a focused field's ring shows in full, and
          // nothing is made wider than the stage (which would let it scroll sideways).
          initial={{ height: 0, opacity: 0, overflow: "hidden" }}
          animate={{ height: "auto", opacity: 1, transitionEnd: { overflow: "visible" } }}
          exit={{ height: 0, opacity: 0, overflow: "hidden" }}
          transition={{ duration: reduce ? 0 : FLOW_MS.stage / 1000, ease: FLOW_EASE }}
          className={className}
        >
          <div className="pb-1 pt-1">{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** A quiet panel of facts or choices: the theme's glass, solid with reduced transparency. */
export function Panel({ children, className, tone, ...rest }: { children: ReactNode; className?: string; tone?: "accent" | "attention" | "danger" | "quiet" } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn(styles.panel, className)} data-tone={tone} {...rest}>
      {children}
    </div>
  );
}
