"use client";

import { useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Search, CornerDownLeft, ArrowUp, ArrowDown, X } from "lucide-react";
import { searchableNavItems } from "@/lib/nav";
import { allowedNav, useFeatureAccess } from "@/components/features/feature-access";
import { cn } from "@/lib/utils";
import { useWalkthrough } from "@/components/walkthrough/walkthrough-context";
import { useOverlayLayer } from "@/components/ui/modal";
import { LumenMark } from "@/components/walkthrough/lumen-glyph";
import { beginRouteTransition } from "./route-transition";

/** A page to go to, or this page's walkthrough. */
interface PaletteItem {
  key: string;
  label: string;
  short: string;
  icon: ComponentType<{ className?: string }>;
  /** What a search is matched against, each in lower case. */
  terms: string[];
  href?: string;
  /** Opens the current page's walkthrough instead of navigating. */
  walkthrough?: boolean;
}

const ITEMS: PaletteItem[] = [
  ...searchableNavItems.map((i) => ({
    key: i.href,
    label: i.label,
    short: i.short,
    icon: i.icon,
    terms: [i.label, i.short, i.href].map((t) => t.toLowerCase()),
    href: i.href,
  })),
  {
    key: "walkthrough",
    label: "Show me how this page works",
    short: "A short lesson on example records, then try it yourself",
    icon: LumenMark,
    terms: ["show me how", "show me", "how to", "learn", "lesson", "learning centre", "help", "guide", "tutorial", "walkthrough", "tour", "demonstration", "how to fill", "htf", "fill"],
    walkthrough: true,
  },
];

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const isTopLayer = useOverlayLayer(open);
  const walkthrough = useWalkthrough();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const access = useFeatureAccess();
  const results = useMemo(() => {
    // The walkthrough entry only appears on a page that has one.
    const items = ITEMS.filter((i) => (i.walkthrough ? Boolean(walkthrough.contextual) : !i.href || allowedNav([{ href: i.href }], access).length > 0));
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((i) => i.terms.some((t) => t.includes(q)));
  }, [query, access, walkthrough.contextual]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(0);
      const before = document.activeElement;
      const timer = window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 40);
      return () => {
        window.clearTimeout(timer);
        if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
      };
    }
  }, [open]);

  // Escape closes it wherever focus is: the input only takes focus a moment
  // after opening, and a quick Escape before that must not be lost.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || !isTopLayer()) return;
      e.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, isTopLayer]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  function go(item: PaletteItem) {
    if (item.walkthrough) {
      onClose();
      if (walkthrough.contextual) walkthrough.open(walkthrough.contextual.id);
      return;
    }
    if (!item.href) return;
    // A programmatic push raises no click, so the progress bar has to be told
    // explicitly or navigating from the palette shows no feedback at all. With
    // the destination, so choosing the page already open starts nothing.
    beginRouteTransition(item.href);
    router.push(item.href);
    onClose();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.max(0, Math.min(a + 1, results.length - 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = results[active];
      if (item) go(item);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="app-visual-overlay fixed inset-0 z-50 flex items-start justify-center px-3 pb-2 pt-2 sm:px-4 lg:pt-[12vh]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
        >
          <div
            className="absolute inset-0 bg-scrim/45 backdrop-blur-md"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-label="Search"
            className="glass-on-scrim app-dialog relative flex max-h-full w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-line bg-card shadow-lift"
          >
            <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 sm:gap-3 sm:px-4">
              <Search className="h-4 w-4 shrink-0 text-paper/40" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Search pages: journal, mocks, sleep…"
                aria-label="Search pages"
                className="h-12 min-w-0 flex-1 bg-transparent text-[0.95rem] sm:h-14 text-paper placeholder:text-paper/35 focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close search"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-paper/60 hover:bg-paper/[0.06]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="no-scrollbar min-h-0 max-h-[52dvh] overflow-y-auto overscroll-contain p-2">
              {results.length === 0 && (
                <p className="px-3 py-8 text-center text-sm text-paper/40">
                  No modules match “{query}”.
                </p>
              )}
              {results.map((item, i) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    onClick={() => go(item)}
                    onPointerEnter={item.walkthrough ? walkthrough.prepare : undefined}
                    onMouseEnter={() => setActive(i)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors",
                      i === active ? "bg-[var(--nav-active)] shadow-[inset_0_0_0_1px_var(--nav-active-ring)]" : "hover:bg-[var(--nav-hover)]",
                    )}
                  >
                    <span
                      className={cn(
                        "grid h-9 w-9 shrink-0 place-items-center rounded-xl",
                        i === active ? "bg-accent text-accent-fg" : "bg-accent/10 text-accent",
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-paper">
                        {item.label}
                      </span>
                      <span className="block truncate text-xs text-paper/40">
                        {item.short}
                      </span>
                    </span>
                    {i === active && (
                      <CornerDownLeft className="h-4 w-4 text-paper/40" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="hidden shrink-0 items-center gap-4 border-t border-line px-4 py-2.5 text-[0.65rem] text-paper/35 lg:flex [@media(pointer:coarse)]:hidden">
              <span className="flex items-center gap-1">
                <ArrowUp className="h-3 w-3" />
                <ArrowDown className="h-3 w-3" /> navigate
              </span>
              <span className="flex items-center gap-1">
                <CornerDownLeft className="h-3 w-3" /> open
              </span>
              <span className="ml-auto font-brand font-semibold">DoOrDie</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
