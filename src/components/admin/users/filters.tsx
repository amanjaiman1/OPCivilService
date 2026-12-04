"use client";

/* ════════════════════════════════════════════════════════════════
   ADMIN → USERS: FILTERS (Project PULSE)
   Four groups, each one choice, that combine: activity, account status,
   role, and when the account joined (with a custom range on this
   device's calendar). Each choice applies at once, so the list behind
   the panel answers as you go. A popover under the button from `sm`,
   a sheet from the bottom on a phone; both on the same stack as every
   dialog, so Escape and Tab belong to whichever is on top.

   In the fallback (the activity migration hasn't run, or failed just
   now) only the previous version's filters work, one at a time: the
   rest are shown, disabled, with the reason.
   ════════════════════════════════════════════════════════════════ */

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { useOverlayLayer } from "@/components/ui/modal";
import { useMatchMedia, useMounted } from "@/lib/hooks";
import {
  FALLBACK_FILTERS,
  USER_ACTIVITY,
  USER_ACTIVITY_LABEL,
  USER_JOINED,
  USER_JOINED_LABEL,
  USER_ROLE_FILTER,
  USER_ROLE_FILTER_LABEL,
  USER_STATUS,
  USER_STATUS_LABEL,
  activeFilters,
  pickFilter,
  rangeProblem,
  type FilterGroup,
  type UserView,
} from "@/lib/platform/user-directory";
import { PresenceDot } from "./activity";
import { cn } from "@/lib/utils";

export function FilterButton({
  count,
  open,
  onClick,
  buttonRef,
  className,
}: {
  count: number;
  open: boolean;
  onClick: () => void;
  buttonRef: React.RefObject<HTMLButtonElement>;
  className?: string;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={count ? `Filters, ${count} on` : "Filters"}
      data-testid="users-filters"
      className={cn(
        "lg-clear inline-flex h-11 min-w-0 items-center justify-center gap-2 rounded-full border px-4 text-sm font-semibold tracking-snugg",
        "transition-[border-color,transform] duration-200 hover:border-paper/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45",
        count || open ? "border-accent/40 text-paper" : "border-line text-paper",
        className,
      )}
    >
      <SlidersHorizontal className="h-4 w-4 shrink-0 text-paper/60" aria-hidden />
      Filters
      {count > 0 && (
        <span className="tabular grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1.5 text-[0.68rem] font-semibold leading-none text-accent-fg" aria-hidden>
          {count}
        </span>
      )}
    </button>
  );
}

function Group<T extends string>({
  legend,
  options,
  labels,
  value,
  onPick,
  allowed,
}: {
  legend: string;
  options: readonly T[];
  labels: Record<T, string>;
  value: T;
  onPick: (v: T) => void;
  /** In the fallback, the options that work. */
  allowed?: readonly string[];
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="eyebrow mb-2">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => {
          const off = Boolean(allowed) && !allowed!.includes(o);
          return (
            <label key={o} className={cn("relative", off ? "cursor-not-allowed" : "cursor-pointer")}>
              <input
                type="radio"
                name={name}
                value={o}
                checked={value === o}
                disabled={off}
                onChange={() => onPick(o)}
                className="peer sr-only"
              />
              <span
                className={cn(
                  "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-xs font-semibold text-paper/70 transition-colors duration-150 sm:min-h-8 sm:px-3",
                  "hover:border-paper/25 hover:text-paper",
                  "peer-checked:border-accent/40 peer-checked:bg-accent/15 peer-checked:text-accent",
                  "peer-focus-visible:ring-2 peer-focus-visible:ring-accent/45 peer-focus-visible:ring-offset-1 peer-focus-visible:ring-offset-card",
                  "peer-disabled:opacity-40 peer-disabled:hover:border-line peer-disabled:hover:text-paper/70",
                )}
              >
                {o === "online" && <PresenceDot state="online" />}
                {labels[o]}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

const n = (v: number) => v.toLocaleString("en-IN");

function Panel({
  anchor,
  view,
  onChange,
  onReset,
  onClose,
  fallback,
  total,
  loading,
}: {
  anchor: React.RefObject<HTMLButtonElement>;
  view: UserView;
  onChange: (view: UserView) => void;
  onReset: () => void;
  onClose: () => void;
  fallback: boolean;
  total: number | null;
  loading: boolean;
}) {
  const desktop = useMatchMedia("(min-width: 640px)");
  const panel = useRef<HTMLDivElement>(null);
  const isTop = useOverlayLayer(true);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  const problem = rangeProblem(view);
  const chosen = activeFilters(view).length;

  // From `sm`, under the button, kept on screen as the page scrolls or resizes. Placed before
  // the first paint, so it never shows anywhere else (and can take focus at once).
  useLayoutEffect(() => {
    if (!desktop) {
      setPos(null);
      return;
    }
    const measure = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      const width = Math.min(600, window.innerWidth - 24);
      const left = Math.min(Math.max(12, r.left), window.innerWidth - width - 12);
      const top = r.bottom + 8;
      setPos({ top, left, width, maxHeight: Math.max(280, window.innerHeight - top - 12) });
    };
    measure();
    let frame = 0;
    const place = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [desktop, anchor]);

  // Room for all of it: rather than make the panel scroll inside, the page moves up (as far as
  // keeps the toolbar in view), once, as it opens.
  const roomMade = useRef(false);
  useEffect(() => {
    const box = panel.current;
    const body = box?.querySelector<HTMLElement>("[data-filter-body]");
    const button = anchor.current;
    if (!desktop || !pos || roomMade.current || !box || !body || !button) return;
    roomMade.current = true;
    const natural = box.offsetHeight - body.clientHeight + body.scrollHeight;
    const short = natural - (window.innerHeight - pos.top - 12);
    if (short <= 0) return;
    let scroller: HTMLElement | null = button.parentElement;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    if (!scroller) return;
    const most = button.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 12;
    const by = Math.min(short, most);
    if (by > 8) {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      scroller.scrollBy({ top: by, behavior: still ? "auto" : "smooth" });
    }
  }, [desktop, pos, anchor]);

  // Read through a ref: the page passes a new handler on every render, and each choice renders.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Opening puts focus on the first group's choice, once the panel is in place (a hidden panel
  // can't take focus); choosing afterwards leaves it where it is.
  const ready = !desktop || pos !== null;
  const focused = useRef(false);
  useEffect(() => {
    if (!ready || focused.current) return;
    focused.current = true;
    const first = panel.current?.querySelector<HTMLElement>("input:checked:not([disabled])") ?? panel.current;
    first?.focus({ preventScroll: true });
  }, [ready]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const box = panel.current;
      if (!box || !isTop()) return;
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      // Tab stays in the panel. A radio group is one stop: its checked option.
      const stops = Array.from(
        box.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]):not([type=radio]), input[type=radio]:checked:not([disabled])"),
      ).filter((el) => el.getClientRects().length > 0);
      if (!stops.length) return;
      const first = stops[0];
      const last = stops[stops.length - 1];
      const at = document.activeElement;
      if (!box.contains(at) || (e.shiftKey && (at === first || at === box)) || (!e.shiftKey && at === last)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isTop]);

  const pick = (group: FilterGroup) => (value: string) => onChange(pickFilter(view, group, value, fallback));
  const allowed = (group: FilterGroup) => (fallback ? FALLBACK_FILTERS[group] : undefined);
  const showLabel = loading ? "Updating…" : total === null ? "Done" : `Show ${n(total)} ${total === 1 ? "account" : "accounts"}`;

  return (
    <>
      <motion.div
        className="fixed inset-0 z-[55] bg-scrim/40 backdrop-blur-sm sm:bg-transparent sm:backdrop-blur-none"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }}
        onClick={onClose}
      />
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label="Filter accounts"
        tabIndex={-1}
        initial={{ opacity: 0, y: desktop ? -6 : 16, scale: desktop ? 0.98 : 1 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: desktop ? -4 : 12, scale: desktop ? 0.98 : 1 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        style={pos ? { top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxHeight } : undefined}
        className={cn(
          "glass-overlay fixed z-[56] flex flex-col overflow-hidden border border-line bg-card shadow-lift outline-none",
          // A phone: a sheet from the bottom, clear of the home indicator.
          "inset-x-2 bottom-2 max-h-[min(88dvh,46rem)] rounded-3xl pb-[env(safe-area-inset-bottom)]",
          "sm:inset-x-auto sm:bottom-auto sm:origin-top-left sm:rounded-3xl sm:pb-0",
          desktop && !pos && "invisible",
        )}
        data-testid="users-filter-panel"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <p className="text-[0.95rem] font-semibold tracking-snugg text-paper">Filters</p>
            <p className="mt-0.5 text-xs text-paper/55">
              {fallback
                ? "One at a time until the activity update runs."
                : chosen
                  ? `${chosen} on. Each applies at once, and they combine.`
                  : "Each applies at once, and they combine."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filters"
            className="-mr-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-paper/55 transition-colors hover:bg-[var(--nav-hover)] hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <div data-filter-body className="no-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 sm:space-y-4 sm:px-5">
          <Group legend="Activity" options={USER_ACTIVITY} labels={USER_ACTIVITY_LABEL} value={view.activity} onPick={pick("activity")} allowed={allowed("activity")} />
          <Group legend="Account status" options={USER_STATUS} labels={USER_STATUS_LABEL} value={view.status} onPick={pick("status")} allowed={allowed("status")} />
          <Group legend="Role" options={USER_ROLE_FILTER} labels={USER_ROLE_FILTER_LABEL} value={view.role} onPick={pick("role")} allowed={allowed("role")} />
          <div>
            <Group legend="Registration" options={USER_JOINED} labels={USER_JOINED_LABEL} value={view.joined} onPick={pick("joined")} allowed={allowed("joined")} />
            {view.joined === "range" && (
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <label className="min-w-0">
                  <span className="mb-1.5 block text-[0.72rem] font-semibold text-paper/60">First day</span>
                  <Input
                    type="date"
                    value={view.from}
                    max={view.to || undefined}
                    onChange={(e) => onChange({ ...view, from: e.target.value })}
                    aria-describedby={problem ? "users-range-problem" : undefined}
                  />
                </label>
                <label className="min-w-0">
                  <span className="mb-1.5 block text-[0.72rem] font-semibold text-paper/60">Last day</span>
                  <Input
                    type="date"
                    value={view.to}
                    min={view.from || undefined}
                    onChange={(e) => onChange({ ...view, to: e.target.value })}
                    aria-describedby={problem ? "users-range-problem" : undefined}
                  />
                </label>
                <p id="users-range-problem" role="status" className={cn("col-span-2 text-[0.72rem]", problem ? "font-medium text-warning" : "text-paper/50")}>
                  {problem ?? "Both days included, on this device's calendar."}
                </p>
              </div>
            )}
          </div>
          {fallback && (
            <p role="status" className="rounded-2xl border border-line bg-paper/[0.03] px-3.5 py-3 text-xs leading-relaxed text-paper/65">
              Activity filters and combined filters need{" "}
              <code className="break-all text-[0.68rem]">supabase/migrations/20261229120000_admin_users_activity.sql</code>. Until it runs, Users lists the
              newest accounts first.
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5">
          <Button variant="ghost" size="sm" onClick={onReset} disabled={!chosen && view.joined !== "range"}>
            Reset filters
          </Button>
          <Button size="sm" onClick={onClose}>
            {showLabel}
          </Button>
        </div>
      </motion.div>
    </>
  );
}

/** The panel, in a portal (fixed to the screen, whatever the page's own layers). */
export function FilterPanel(props: React.ComponentProps<typeof Panel> & { open: boolean }) {
  const mounted = useMounted();
  const { open, ...rest } = props;
  if (!mounted) return null;
  return createPortal(
    <MotionConfig reducedMotion="user">
      <AnimatePresence>{open && <Panel {...rest} />}</AnimatePresence>
    </MotionConfig>,
    document.body,
  );
}

/** The filters in use as chips, each removable, and Reset. */
export function ActiveFilters({ view, onRemove }: { view: UserView; onRemove: (group: FilterGroup) => void }) {
  const chips = activeFilters(view);
  if (!chips.length) return null;
  return (
    <ul aria-label="Filters on" className="flex min-w-0 flex-wrap items-center gap-1.5">
      {chips.map((c) => (
        <li key={c.group} className="min-w-0 max-w-full">
          <span className="inline-flex max-w-full animate-fade-in-fast items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 py-1 pl-3 pr-1 text-xs font-semibold text-accent motion-reduce:animate-none">
            {c.group === "activity" && view.activity === "online" && <PresenceDot state="online" />}
            <span className="truncate">{c.label}</span>
            <button
              type="button"
              onClick={() => onRemove(c.group)}
              aria-label={`Remove filter: ${c.label}`}
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-accent/80 transition-colors hover:bg-accent/15 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
            >
              <X className="h-3 w-3" aria-hidden />
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
}
