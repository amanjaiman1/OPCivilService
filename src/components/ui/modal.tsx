"use client";

import { useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useMounted } from "@/lib/hooks";
import { cn } from "@/lib/utils";

/**
 * A shared stack of open modals so that nested/stacked dialogs cooperate:
 *  - the body scroll-lock is reference-counted (it only releases once the
 *    last open modal closes), and
 *  - the Escape key only closes the top-most modal.
 */
const modalStack: object[] = [];

export const hasOpenOverlay = () => modalStack.length > 0;

const overlayListeners = new Set<() => void>();

/**
 * Calls `listener` whenever a modal or another overlay layer opens or closes,
 * for something light that gives way to them, like the dock's command wheel.
 * It's called as a layer opens, before the layer notes where focus was, so
 * the listener can still hand focus somewhere that will be there to return
 * to. Returns the unsubscribe.
 */
export function subscribeOverlays(listener: () => void): () => void {
  overlayListeners.add(listener);
  return () => {
    overlayListeners.delete(listener);
  };
}

function overlaysChanged() {
  for (const listener of Array.from(overlayListeners)) listener();
}

function lockScroll() {
  if (modalStack.length === 1) document.body.style.overflow = "hidden";
}
function unlockScroll() {
  if (modalStack.length === 0) document.body.style.overflow = "";
}

/**
 * Puts a layer that isn't a Modal (a panel with its own scrim) on the same
 * stack while `open`, so a dialog underneath leaves Escape and Tab to it.
 * Returns whether it's the top-most layer, for its own key handling.
 */
export function useOverlayLayer(open: boolean): () => boolean {
  const token = useRef<object | null>(null);
  useEffect(() => {
    if (!open) return;
    const mine = {};
    token.current = mine;
    modalStack.push(mine);
    lockScroll();
    overlaysChanged();
    return () => {
      const idx = modalStack.indexOf(mine);
      if (idx >= 0) modalStack.splice(idx, 1);
      unlockScroll();
      if (token.current === mine) token.current = null;
      overlaysChanged();
    };
  }, [open]);
  return useCallback(() => token.current !== null && modalStack[modalStack.length - 1] === token.current, []);
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  className,
  ariaLabel,
  returnFocus,
  placement = "center",
  bodyClassName,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  /** The dialog's accessible name when it draws its own heading instead of `title`. */
  ariaLabel?: string;
  returnFocus?: HTMLElement | null;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  /**
   * `corner`: from a small screen up, it opens at the bottom right, above
   * the floating button that opened it, over a lighter scrim. On a phone it's
   * the usual sheet either way.
   */
  placement?: "center" | "corner";
  /** In place of the body's padding, for content that draws its own edges (a campaign's media). */
  bodyClassName?: string;
}) {
  const mounted = useMounted();
  const panel = useRef<HTMLDivElement>(null);
  // Read through a ref, so a parent re-rendering with a new inline handler
  // doesn't re-register this dialog (which used to move it above a newer one
  // and let it take the Escape key).
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const token = {};
    modalStack.push(token);
    lockScroll();
    overlaysChanged();
    const before = returnFocus ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    const isTop = () => modalStack[modalStack.length - 1] === token;

    // Focus moves into the dialog: a field marked `data-autofocus`, else the
    // first text field, else the dialog itself, so the keyboard starts here.
    const focusIn = window.setTimeout(() => {
      const root = panel.current;
      if (!root || root.contains(document.activeElement)) return;
      const target =
        root.querySelector<HTMLElement>("[data-autofocus]") ??
        root.querySelector<HTMLElement>("input:not([type=hidden]):not([disabled]):not([type=checkbox]):not([type=radio]), textarea:not([disabled])") ??
        root;
      target.focus({ preventScroll: true });
    }, 60);

    const handler = (e: KeyboardEvent) => {
      if (!isTop()) return;
      // Only the top-most modal reacts to Escape.
      if (e.key === "Escape") {
        closeRef.current();
        return;
      }
      // Tab stays inside the dialog.
      if (e.key !== "Tab" || !panel.current) return;
      const items = Array.from(
        panel.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.getClientRects().length > 0);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement as HTMLElement | null;
      if (e.shiftKey && (current === first || current === panel.current || !panel.current.contains(current))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (current === last || !panel.current.contains(current))) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", handler);
    return () => {
      window.clearTimeout(focusIn);
      window.removeEventListener("keydown", handler);
      const idx = modalStack.indexOf(token);
      if (idx >= 0) modalStack.splice(idx, 1);
      unlockScroll();
      overlaysChanged();
      // Back where you were.
      if (before && before.isConnected && before !== document.body) before.focus({ preventScroll: true });
    };
  }, [open, returnFocus]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className={cn(
            "app-visual-overlay fixed inset-0 z-50 flex items-end justify-center p-0",
            placement === "corner"
              ? "sm:items-end sm:justify-end sm:pb-[calc(var(--bottom-nav-h,0px)+1.25rem)] sm:pr-5"
              : "sm:items-center sm:p-4",
          )}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
        >
          <div
            className={cn(
              "absolute inset-0",
              placement === "corner" ? "bg-scrim/45 backdrop-blur-md sm:bg-scrim/15 sm:backdrop-blur-[2px]" : "bg-scrim/45 backdrop-blur-md",
            )}
            onClick={onClose}
          />
          <motion.div
            ref={panel}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={ariaLabel ?? title}
            initial={{ opacity: 0, scale: placement === "corner" ? 0.94 : 0.98, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: placement === "corner" ? 0.94 : 0.98, y: 8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className={cn(
              "glass-on-scrim app-dialog relative flex max-h-[92%] w-full flex-col overflow-hidden rounded-t-3xl border border-line bg-card shadow-lift focus:outline-none sm:max-w-lg sm:rounded-3xl",
              placement === "corner" && "sm:max-h-[min(44rem,100%,calc(100dvh-var(--bottom-nav-h,0px)-var(--help-fab-space,0px)-2.5rem))] sm:origin-bottom-right",
              className,
            )}
          >
            {(title || description) && (
              <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
                <div className="min-w-0">
                  {title && (
                    <h2 className="text-[1.08rem] font-semibold tracking-[-0.02em] text-paper">
                      {title}
                    </h2>
                  )}
                  {description && (
                    <p className="mt-0.5 text-[0.84rem] text-paper/60">{description}</p>
                  )}
                </div>
                <button
                  onClick={onClose}
                  aria-label="Close"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line text-paper/60 transition-colors hover:bg-paper/[0.06] hover:text-paper"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
            <div
              data-modal-scroll
              className={cn("no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain", bodyClassName ?? "px-4 py-4 sm:px-5 sm:py-5")}
            >
              {children}
            </div>
            {footer && (
              <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3.5 sm:px-5">
                {footer}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
