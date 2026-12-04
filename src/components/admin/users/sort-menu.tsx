"use client";

/* ════════════════════════════════════════════════════════════════
   ADMIN → USERS: THE ORDER (Project PULSE)
   A compact menu button that says the order in use, with the six
   orders as radio items. Keyboard: Enter, Space or the arrows open it;
   the arrows, Home and End move; Enter or Space chooses; Escape closes
   and returns to the button; Tab closes and moves on.
   ════════════════════════════════════════════════════════════════ */

import { useEffect, useId, useRef, useState } from "react";
import { ArrowDownUp, Check, ChevronDown } from "lucide-react";
import { USER_SORTS, USER_SORT_LABEL, type UserSort } from "@/lib/platform/user-directory";
import { cn } from "@/lib/utils";

const menuItems = (root: HTMLElement | null) => Array.from(root?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]:not([disabled])') ?? []);

export function SortMenu({
  value,
  onChange,
  only,
  className,
}: {
  /** The order the rows are in. */
  value: UserSort;
  onChange: (sort: UserSort) => void;
  /** In the fallback, the one order that works; the rest are shown, and disabled. */
  only?: UserSort | null;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  const items = () => menuItems(root.current);
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };

  // Opening puts focus on the chosen order, so the arrows start from it.
  useEffect(() => {
    if (!open) return;
    const all = menuItems(root.current);
    (all.find((b) => b.getAttribute("aria-checked") === "true") ?? all[0])?.focus();
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const onMenuKey = (e: React.KeyboardEvent) => {
    const all = items();
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const move = (i: number) => all[(i + all.length) % all.length]?.focus();
    if (e.key === "ArrowDown") move(at + 1);
    else if (e.key === "ArrowUp") move(at - 1);
    else if (e.key === "Home") move(0);
    else if (e.key === "End") move(all.length - 1);
    else if (e.key === "Escape") close(true);
    else if (e.key === "Tab") return setOpen(false);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div ref={root} className={cn("relative", className)}>
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Sort: ${USER_SORT_LABEL[value]}`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOpen(true);
          }
        }}
        data-testid="users-sort"
        className={cn(
          "lg-clear inline-flex h-11 w-full min-w-0 items-center gap-2 rounded-full border border-line px-3 text-[0.8125rem] font-semibold tracking-snugg text-paper sm:px-3.5 sm:text-sm",
          "transition-[border-color,transform] duration-200 hover:border-paper/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45",
          open && "border-accent/40",
        )}
      >
        <ArrowDownUp className="h-4 w-4 shrink-0 text-paper/55 max-[359px]:hidden" aria-hidden />
        <span className="hidden shrink-0 font-medium text-paper/55 sm:inline">Sort</span>
        <span className="min-w-0 flex-1 truncate text-left">{USER_SORT_LABEL[value]}</span>
        <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-paper/50 transition-transform duration-200", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Sort accounts"
          onKeyDown={onMenuKey}
          className="glass-overlay absolute right-0 top-full z-40 mt-2 w-[min(17rem,calc(100vw-2rem))] origin-top-right animate-scale-in rounded-2xl border border-line bg-card p-1.5 shadow-lift motion-reduce:animate-none"
        >
          {USER_SORTS.map((s) => {
            const checked = s === value;
            const unavailable = Boolean(only) && s !== only;
            return (
              <button
                key={s}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                disabled={unavailable}
                onClick={() => {
                  close(true);
                  if (!checked) onChange(s);
                }}
                className={cn(
                  "flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-sm transition-colors",
                  "hover:bg-[var(--nav-hover)] focus-visible:bg-[var(--nav-hover)] focus-visible:outline-none",
                  checked ? "font-semibold text-accent" : "text-paper/80",
                  unavailable && "cursor-not-allowed opacity-45 hover:bg-transparent",
                )}
              >
                <span className="min-w-0">
                  {USER_SORT_LABEL[s]}
                  {s === "active" && <span className="ml-1.5 text-xs font-medium text-paper/45">Default</span>}
                  {unavailable && <span className="block text-[0.7rem] font-normal text-paper/50">Needs the activity update</span>}
                </span>
                {checked && <Check className="h-4 w-4 shrink-0" aria-hidden />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
