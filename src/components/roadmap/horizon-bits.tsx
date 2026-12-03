"use client";

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { Footprints, Mountain, MoreHorizontal, Signpost, X, type LucideIcon } from "lucide-react";
import type { PlanLevel } from "@/lib/types";
import type { HorizonView, SaveWords } from "@/lib/horizon";
import { cn } from "@/lib/utils";
import styles from "./horizon.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT HORIZON — small shared pieces
   The way between views (a context the app fills in), a level's mark,
   a ring that shows real progress, an accessible More menu, a section
   heading, the save state, and the check that draws itself.
   ════════════════════════════════════════════════════════════════ */

/* ── moving between views ────────────────────────────────────────── */

export interface FinishNotice {
  kind: "plan" | "review" | "carry";
  planId: string;
  /** When the store took it, to say "Synced" only once a sync came after. */
  savedAt: string;
  isNew: boolean;
  /** The view it was announced in. */
  at: string;
  /** Words for a carry or a review. */
  text?: string;
}

export interface HorizonNav {
  view: HorizonView;
  /** Opens a view: a new place in the browser's history, or this one replaced. */
  go: (v: HorizonView, opts?: { replace?: boolean }) => void;
  /**
   * Back to `to`: the browser's own Back when the entry before this one is
   * `to` (so the page comes back where it was scrolled), otherwise `to` opens
   * in place of this view (`replace`) or after it.
   */
  leave: (to: HorizonView, opts?: { replace?: boolean; top?: boolean }) => void;
  /** The view this one was opened from, when this visit knows it. */
  origin: HorizonView | null;
  notice: FinishNotice | null;
  announce: (n: Omit<FinishNotice, "at"> & { at?: string }) => void;
  dismiss: () => void;
  /** A plan deleted from its own page: not announced as missing while the page moves on. */
  markGone: (planId: string) => void;
}

export const HorizonNavContext = createContext<HorizonNav | null>(null);

export function useHorizon(): HorizonNav {
  const ctx = useContext(HorizonNavContext);
  if (!ctx) throw new Error("useHorizon must be used inside the Roadmap");
  return ctx;
}

/* ── a level's mark ──────────────────────────────────────────────── */

/** Steps for a week (what I'll do), a signpost for a month (what I'll achieve), a summit for a year (where I'm going). */
export const LEVEL_MARK: Record<PlanLevel, LucideIcon> = { week: Footprints, month: Signpost, year: Mountain };

export function LevelMark({ level, className }: { level: PlanLevel; className?: string }) {
  const Icon = LEVEL_MARK[level];
  return (
    <span className={cn(styles.levelMark, className)} data-level={level} aria-hidden>
      <Icon className="h-[0.95rem] w-[0.95rem]" strokeWidth={1.9} />
    </span>
  );
}

/* ── a ring of real progress ─────────────────────────────────────── */

/**
 * The share done, as a ring, with a check inside when everything is. Drawn
 * for the eye only: the words beside it say the same thing, so nothing is
 * told by colour or by the ring alone.
 */
export function ProgressRing({ share, size = 44, done = false, className }: { share: number | null; size?: number; done?: boolean; className?: string }) {
  const r = 16;
  const c = 2 * Math.PI * r;
  const s = share == null ? 0 : Math.max(0, Math.min(1, share));
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} className={cn(styles.ring, className)} data-done={done ? "true" : undefined} data-empty={share == null ? "true" : undefined} aria-hidden focusable="false">
      <circle cx="20" cy="20" r={r} className={styles.ringTrack} />
      {s > 0 && <circle cx="20" cy="20" r={r} className={styles.ringValue} strokeDasharray={`${c * s} ${c}`} transform="rotate(-90 20 20)" />}
      {done && <path d="M13.5 20.5l4.2 4.2 8.6-9" className={styles.ringCheck} pathLength={1} />}
    </svg>
  );
}

/* ── More ────────────────────────────────────────────────────────── */

export interface MenuAction {
  id: string;
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  /** A line under the label. */
  note?: string;
}

/**
 * The actions used less often, a press away: a button that opens a menu.
 * Arrow keys move through it, Escape closes it and gives focus back.
 */
export function MoreMenu({ label, actions, className, testId, align = "right" }: { label: string; actions: MenuAction[]; className?: string; testId?: string; align?: "right" | "left" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const items = () => [...(ref.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? [])];
    requestAnimationFrame(() => items()[0]?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close(true);
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
      const list = items();
      if (!list.length) return;
      e.preventDefault();
      const i = list.indexOf(document.activeElement as HTMLButtonElement);
      const next = e.key === "Home" ? 0 : e.key === "End" ? list.length - 1 : e.key === "ArrowDown" ? (i + 1) % list.length : (i - 1 + list.length) % list.length;
      list[next]?.focus();
    };
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && close(false);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open, close]);

  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        ref={button}
        type="button"
        className={styles.roundButton}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((o) => !o)}
        data-testid={testId}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden />
      </button>
      {open && (
        <div id={menuId} role="menu" aria-label={label} className={styles.menu} data-align={align}>
          {actions.map((a) => (
            <button
              key={a.id}
              type="button"
              role="menuitem"
              disabled={a.disabled}
              className={styles.menuItem}
              data-danger={a.danger ? "true" : undefined}
              onClick={() => {
                close(false);
                a.onSelect();
              }}
              data-testid={testId ? `${testId}-${a.id}` : undefined}
            >
              {a.icon && <a.icon className="h-4 w-4 shrink-0" aria-hidden />}
              <span className="min-w-0">
                <span className="block">{a.label}</span>
                {a.note && <span className={styles.menuNote}>{a.note}</span>}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── a section's heading ─────────────────────────────────────────── */

/** A heading for a part of a view, its count kept with it ("My activities · 2 of 3 done"), and an action at its end. */
export function SectionHead({
  id,
  title,
  count,
  hint,
  action,
  level = 2,
  icon: Icon,
}: {
  id: string;
  title: string;
  count?: string;
  hint?: React.ReactNode;
  action?: React.ReactNode;
  level?: 2 | 3;
  icon?: LucideIcon;
}) {
  const H = level === 2 ? "h2" : "h3";
  return (
    <div className={styles.sectionHead}>
      <div className="min-w-0">
        <H id={id} className={styles.sectionTitle}>
          {Icon && <Icon className={styles.sectionIcon} aria-hidden />}
          {title}
          {count && <span className={styles.sectionCount}> · {count}</span>}
        </H>
        {hint && <p className={styles.sectionHint}>{hint}</p>}
      </div>
      {action && <div className={styles.sectionAction}>{action}</div>}
    </div>
  );
}

/* ── where a save stands ─────────────────────────────────────────── */

export function SaveBadge({ words, onRetry, testId }: { words: SaveWords; onRetry?: () => void; testId?: string }) {
  return (
    <span className={styles.saveBadge} data-tone={words.tone} data-testid={testId} title={words.detail}>
      <span className={styles.saveDot} aria-hidden />
      <span data-testid={testId ? `${testId}-text` : undefined}>{words.text}</span>
      <span className="sr-only">. {words.detail}</span>
      {words.tone === "problem" && onRetry && (
        <button type="button" className={styles.linkButton} onClick={onRetry}>
          Try again
        </button>
      )}
    </span>
  );
}

/* ── the check that draws itself ─────────────────────────────────── */

export function DrawnCheck({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn(styles.drawnCheck, className)} aria-hidden focusable="false">
      <circle cx="12" cy="12" r="10" pathLength={1} />
      <path d="M7.5 12.5l3 3 6-6.5" pathLength={1} />
    </svg>
  );
}

/** A small close control for notices. */
export function Dismiss({ onClick, label = "Dismiss" }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} className={styles.dismiss} aria-label={label}>
      <X className="h-4 w-4" aria-hidden />
    </button>
  );
}

/** True with reduced motion asked for, read once. */
export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
