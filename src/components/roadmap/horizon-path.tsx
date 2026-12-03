"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Check, Flag, Plus } from "lucide-react";
import type { Checkpoint } from "@/lib/horizon";
import { checkpointName, nowIndex } from "@/lib/horizon";
import { planName } from "@/lib/roadmap";
import { cn } from "@/lib/utils";
import styles from "./horizon.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT HORIZON — the Horizon Path
   A plan's periods (a year's months, a month's weeks, a week's days) as
   checkpoints along one fine road. What each checkpoint shows is real:

     a check                 everything planned in it is done
     a ring, partly drawn    the share of its planned work done
     an empty ring           planned, with nothing in it yet
     a dashed ring and +     not planned yet (press to plan it)
     "Now"                   today falls in it
     a flag                  a milestone falls in it

   The road is drawn solid up to today and dotted after, which is time,
   not progress: there is no made-up percentage along it. Every
   checkpoint that leads somewhere is a button named in full ("February
   2027: 3 of 8 done"), in an ordered list, so the keyboard and screen
   readers get the same path. Across the page when there's room; down
   it, one checkpoint a row, on a phone. It draws itself once.
   ════════════════════════════════════════════════════════════════ */

export type PathVariant = "months" | "weeks" | "days";

/** The narrowest a checkpoint may be for the path to run across. */
const MIN_COLUMN: Record<PathVariant, number> = { months: 60, weeks: 88, days: 42 };

function useWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setW(el.getBoundingClientRect().width);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, w];
}

function shortSummary(p: Checkpoint, variant: PathVariant): string {
  if (p.work === "unplanned") return "Not planned";
  if (p.work === "done") return "Done";
  if (p.work === "empty") return variant === "days" ? "—" : "Empty";
  const c = p.counts;
  if (variant === "days" || !c) return p.summary.replace(" done", "");
  if (c.total) return `${c.completed}/${c.total}`;
  const items = c.objectives + c.milestones;
  return `${c.objectivesDone + c.milestonesDone}/${items}`;
}

export function HorizonPath({
  points,
  label,
  variant,
  onPoint,
  actionName,
  highlight,
  reveal = true,
  testId,
}: {
  points: Checkpoint[];
  /** What the path is, for screen readers: "Month by month". */
  label: string;
  variant: PathVariant;
  /** A checkpoint pressed. Absent for checkpoints that lead nowhere. */
  onPoint?: (p: Checkpoint) => void;
  /** The name of a checkpoint's action when it isn't opening a plan ("Plan January 2027"); null: not pressable. */
  actionName?: (p: Checkpoint) => string | null | undefined;
  /** A plan just saved: its checkpoint is marked. */
  highlight?: string;
  reveal?: boolean;
  testId?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const n = points.length;
  const across = width > 0 && width / n >= MIN_COLUMN[variant];
  const now = nowIndex(points);
  const col = n ? width / n : 0;
  const cy = 22;
  const centers = points.map((_, i) => (i + 0.5) * col);

  return (
    <div ref={ref} className={styles.path} data-layout={across ? "across" : "down"} data-variant={variant} data-reveal={reveal ? "true" : undefined} data-testid={testId}>
      {across && n > 1 && (
        <svg className={styles.pathRoute} width={width} height={44} viewBox={`0 0 ${width} 44`} aria-hidden focusable="false">
          {centers.slice(0, -1).map((x, i) => {
            const x2 = centers[i + 1];
            const a = i % 2 === 0 ? -5 : 5;
            const d = `M${x} ${cy}C${x + col * 0.42} ${cy + a} ${x2 - col * 0.42} ${cy - a} ${x2} ${cy}`;
            const travelled = i + 1 <= now;
            const mx = (x + x2) / 2;
            return (
              <g key={i} data-travelled={travelled ? "true" : undefined}>
                {travelled && <path d={d} className={styles.pathGlow} />}
                {/* Only the drawn-in stretch is measured as 1: the dashes ahead need real lengths. */}
                <path d={d} pathLength={travelled ? 1 : undefined} className={cn(styles.pathLine, travelled ? styles.pathTravelled : styles.pathAhead)} style={{ "--i": i } as React.CSSProperties} />
                {!travelled && <path d={`M${mx - 2.2} ${cy - 3.2}L${mx + 1.6} ${cy}L${mx - 2.2} ${cy + 3.2}`} className={styles.pathArrow} />}
              </g>
            );
          })}
        </svg>
      )}
      <ol className={styles.pathList} aria-label={label} style={across ? ({ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` } as React.CSSProperties) : undefined}>
        {points.map((p, i) => {
          const action = actionName?.(p);
          const name = action ? `${action}${p.when === "current" ? ", now" : ""}` : checkpointName(p);
          const pressable = Boolean(onPoint) && action !== null && Boolean(p.plan || action || (p.itemIds && p.itemIds.length > 0));
          const inner = (
            <>
              <span className={styles.cpNode} data-work={p.work} aria-hidden>
                <Ring share={p.share} work={p.work} />
                {p.work === "done" ? <Check className={styles.cpGlyph} strokeWidth={3} /> : p.work === "unplanned" && pressable ? <Plus className={styles.cpGlyph} strokeWidth={2.6} /> : null}
              </span>
              <span className={styles.cpText} aria-hidden>
                <span className={styles.cpLabel}>{across ? p.label : p.longLabel}</span>
                <span className={styles.cpSummary}>{across ? shortSummary(p, variant) : p.summary}</span>
                {!across && p.elsewhere && <span className={styles.cpElsewhere}>{p.elsewhere.plan ? `In ${planName(p.elsewhere.plan)}` : "On its own"}</span>}
                {!across && p.milestones.length > 0 && (
                  <span className={styles.cpMilestones}>
                    <Flag className="h-3 w-3 shrink-0" />
                    {p.milestones.length === 1 ? p.milestones[0].title : `${p.milestones.length} milestones`}
                  </span>
                )}
              </span>
              {p.when === "current" && (
                <span className={styles.cpNow} aria-hidden>
                  Now
                </span>
              )}
              {across && p.milestones.length > 0 && (
                <span className={styles.cpFlag} aria-hidden title={p.milestones.map((m) => m.title).join(", ")}>
                  <Flag className="h-2.5 w-2.5" />
                  {p.milestones.length > 1 ? p.milestones.length : null}
                </span>
              )}
            </>
          );
          return (
            <li
              key={p.key}
              className={styles.cp}
              data-work={p.work}
              data-when={p.when}
              data-travelled={i <= now ? "true" : undefined}
              data-run={i < now ? "travelled" : "ahead"}
              data-last={i === n - 1 ? "true" : undefined}
              data-highlight={highlight && p.plan?.id === highlight ? "true" : undefined}
              style={{ "--i": i } as React.CSSProperties}
            >
              {pressable ? (
                <button type="button" className={styles.cpButton} aria-label={name} aria-current={p.when === "current" ? "date" : undefined} onClick={() => onPoint!(p)} data-testid="horizon-checkpoint" data-key={p.key}>
                  {inner}
                </button>
              ) : (
                <div className={styles.cpButton} data-static="true" data-key={p.key} aria-current={p.when === "current" ? "date" : undefined}>
                  {inner}
                  <span className="sr-only">{name}</span>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Ring({ share, work }: { share: number | null; work: Checkpoint["work"] }) {
  const r = 14;
  const c = 2 * Math.PI * r;
  const s = share == null ? 0 : Math.max(0, Math.min(1, share));
  return (
    <svg viewBox="0 0 36 36" className={styles.cpRing} focusable="false">
      <circle cx="18" cy="18" r={r} className={styles.cpTrack} data-dashed={work === "unplanned" ? "true" : undefined} />
      {work !== "unplanned" && s > 0 && <circle cx="18" cy="18" r={r} className={styles.cpValue} strokeDasharray={`${c * s} ${c}`} transform="rotate(-90 18 18)" />}
    </svg>
  );
}
