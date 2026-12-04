"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, TriangleAlert } from "lucide-react";
import { studentHasRelease } from "@/components/discover/entry/gate";
import { useDiscoverSummary } from "@/components/discover/entry/summary-context";
import { AppLink } from "@/components/layout/app-link";
import { hasOpenOverlay, subscribeOverlays } from "@/components/ui/modal";
import { ThreeBody } from "@/components/ui/loaders/three-body";
import { cancelUpdate, confirmUpdate, deferUpdate, dismissUpdated, requestUpdate, useAppUpdate, type UpdateState } from "@/lib/app-update";
import { updateProminence, waitingOn } from "@/lib/update-plan";
import { heldWork, subscribeWork, uploadsRunning } from "@/lib/work-in-progress";
import { cn } from "@/lib/utils";
import styles from "./update-capsule.module.css";

/* ════════════════════════════════════════════════════════════════
   REVEL — seamless updates, on screen
   When a newer DoOrDie is waiting (lib/app-update.ts), it says so in
   the app's own chrome rather than over the dock: on a computer as a
   capsule in the top bar, on a phone as a short banner under the top
   bar, and as a small glyph in the top bar once the student chose
   Later or is in the middle of something. Nothing is drawn when no
   update waits, and no space is kept for it.

   Its words are plain: "A better DoOrDie is ready. Update when you're
   ready." Update now first checks what's open (lib/update-plan.ts):
   it goes ahead, says what it will keep, or says what it waits for.
   Each state is what is really happening: "Saving your changes before
   updating…" only while the account sends what it has, "You're up to
   date" only after a reload that really took the new version.

   Discover's announcements are a different thing (what the team chose
   to tell students): a waiting build is never presented as one. Where a
   release has really been published, "See what's new" opens it.

   This module loads only once an update is waiting (update-entry.tsx
   decides, and owns where it's shown), so no page carries it otherwise.
   ════════════════════════════════════════════════════════════════ */

const workKey = () => `${heldWork().map((w) => `${w.key}:${w.kind}`).join("|")}#${uploadsRunning()}`;

/** How loudly the update may show itself now. */
function useProminence(update: UpdateState): "full" | "quiet" {
  useSyncExternalStore(subscribeWork, workKey, () => "");
  const overlay = useSyncExternalStore(subscribeOverlays, hasOpenOverlay, () => false);
  return updateProminence({ work: heldWork(), uploads: uploadsRunning(), overlay, deferred: update.deferred });
}

/**
 * Whether a release Release Studio has published is there to open (through
 * Discover's gate, so a build with Discover off carries none of it). Never
 * for a draft or the owner's preview of the code catalog.
 */
function usePublishedRelease(): boolean {
  const summary = useDiscoverSummary();
  return summary?.source === "published" && studentHasRelease(summary);
}

/** The glyph: an arrow rising out of a ring, the ring open where it rises. Drawn, not an icon font. */
export function UpdateGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden focusable="false" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M19.2 9.4A7.6 7.6 0 1 1 9 4.6" opacity="0.55" />
      <path d="M15 3.6h4.6v4.6" />
      <path d="M19.6 3.6l-7.4 7.4" />
      <circle cx="12" cy="12.2" r="1.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

const BUSY: Partial<Record<UpdateState["phase"], string>> = {
  preparing: "Preparing your update…",
  saving: "Saving your changes before updating…",
  activating: "Preparing your update…",
};

/** The update's words and buttons for its state, shared by the capsule's panel and the banner. */
function UpdateBody({ update, discover, compact = false }: { update: UpdateState; discover: boolean; compact?: boolean }) {
  const busy = BUSY[update.phase];
  if (busy) {
    return (
      <div className={styles.row} role="status" aria-live="polite" data-testid="update-busy" data-phase={update.phase}>
        <ThreeBody size="inline" />
        <p className={styles.title}>{busy}</p>
      </div>
    );
  }
  if (update.phase === "updated") {
    return (
      <div className={styles.row} role="status" data-testid="update-done">
        <Check className="h-4 w-4 shrink-0 text-positive" aria-hidden />
        <p className={styles.title}>You&apos;re up to date.</p>
        <button type="button" className={styles.later} onClick={dismissUpdated}>
          OK
        </button>
      </div>
    );
  }
  if (update.phase === "blocked") {
    const lines = waitingOn({ kind: "wait", work: update.work, uploads: update.uploads });
    return (
      <div data-testid="update-blocked">
        <p className={styles.title}>Finish what you&apos;re doing first</p>
        <p className={styles.text}>{update.error ?? "Updating reloads DoOrDie, and this would be lost or cut short:"}</p>
        <ul className={styles.list}>
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        <p className={styles.text}>The update waits. Once that&apos;s done, Update now works.</p>
        <div className={styles.actions}>
          <button type="button" className={styles.later} onClick={deferUpdate}>
            Later
          </button>
          <button type="button" className={styles.secondary} onClick={cancelUpdate}>
            OK
          </button>
        </div>
      </div>
    );
  }
  if (update.phase === "confirm") {
    return (
      <div data-testid="update-confirm">
        <p className={styles.title}>Your work stays on this device</p>
        <ul className={styles.list}>
          {update.work.map((w) => (
            <li key={w.key}>{w.label}</li>
          ))}
        </ul>
        <p className={styles.text}>It&apos;s kept before DoOrDie reloads, and it&apos;s here again after the update.</p>
        <div className={styles.actions}>
          <button type="button" className={styles.later} onClick={deferUpdate}>
            Later
          </button>
          <button type="button" className={styles.primary} onClick={confirmUpdate} data-testid="update-confirm-now">
            Update and keep it
          </button>
        </div>
      </div>
    );
  }
  if (update.phase === "failed") {
    return (
      <div data-testid="update-failed">
        <p className={cn(styles.title, "inline-flex items-center gap-1.5")}>
          <TriangleAlert className="h-4 w-4 text-warning" aria-hidden /> The update didn&apos;t finish
        </p>
        <p className={styles.text}>{update.error ?? "Nothing was lost."}</p>
        <div className={styles.actions}>
          <button type="button" className={styles.later} onClick={deferUpdate}>
            Later
          </button>
          <button type="button" className={styles.primary} onClick={requestUpdate} data-testid="update-retry">
            Try again
          </button>
        </div>
      </div>
    );
  }
  const elsewhere = update.phase === "elsewhere";
  return (
    <div className={compact ? styles.row : undefined} data-testid="update-available">
      <div className="min-w-0 flex-1">
        <p className={styles.title}>{elsewhere ? "DoOrDie was updated in another tab." : "A better DoOrDie is ready."}</p>
        {!compact && <p className={styles.text}>{elsewhere ? "Reload this tab when you're ready to finish updating." : "Update when you're ready."}</p>}
      </div>
      <div className={styles.actions}>
        {discover && !compact && (
          <AppLink href="/discover" className={styles.link} data-testid="update-whats-new">
            See what&apos;s new
          </AppLink>
        )}
        <button type="button" className={styles.later} onClick={deferUpdate} data-testid="update-later">
          Later
        </button>
        <button type="button" className={styles.primary} onClick={requestUpdate} data-testid="update-now">
          Update now
        </button>
      </div>
    </div>
  );
}

const SHOWN: UpdateState["phase"][] = ["available", "confirm", "blocked", "preparing", "saving", "activating", "failed", "elsewhere", "updated"];

/**
 * The update's place in the top bar. On a computer: the capsule, with its
 * words when the student isn't busy, or the glyph alone (and its words in a
 * panel when pressed). On a phone: the glyph; the banner under the bar has
 * the words.
 */
export function CapsuleSlot({ desktop }: { desktop: boolean }) {
  const update = useAppUpdate();
  const prominence = useProminence(update);
  const discover = usePublishedRelease();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const box = useRef<HTMLDivElement>(null);
  const visible = SHOWN.includes(update.phase);
  const quiet = prominence === "quiet" && (update.phase === "available" || update.phase === "elsewhere");
  // Pressing Update now (or something going wrong) opens the panel; the first arrival doesn't.
  useEffect(() => {
    if (["confirm", "blocked", "failed"].includes(update.phase)) setOpen(true);
    if (update.phase === "none") setOpen(false);
  }, [update.phase]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  useEffect(() => {
    if (update.phase !== "updated") return;
    const t = window.setTimeout(dismissUpdated, 6000);
    return () => window.clearTimeout(t);
  }, [update.phase]);

  if (!visible) return null;
  const full = desktop && !quiet && !open && (update.phase === "available" || update.phase === "elsewhere" || update.phase === "updated" || Boolean(BUSY[update.phase]));
  return (
    <div ref={box} className={styles.slot} data-testid="update-slot" data-phase={update.phase} data-prominence={quiet ? "quiet" : "full"}>
      <AnimatePresence initial>
        {full ? (
          <motion.div key="capsule" className={styles.capsule} initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }} role="region" aria-label="App update">
            <span className={styles.glyphWrap} aria-hidden>
              <UpdateGlyph className={styles.glyph} />
            </span>
            <UpdateBody update={update} discover={false} compact />
          </motion.div>
        ) : (
          <motion.button
            key="glyph"
            type="button"
            className={cn(styles.chip, !desktop && styles.chipIcon)}
            aria-expanded={open}
            aria-controls={open ? panelId : undefined}
            onClick={() => setOpen((o) => !o)}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            data-testid="update-chip"
            title="A newer version of DoOrDie is ready"
          >
            <span className={styles.glyphWrap} aria-hidden>
              <UpdateGlyph className={styles.glyph} />
            </span>
            <span className={cn(!desktop && "sr-only")}>{update.phase === "elsewhere" ? "Reload to update" : "Update ready"}</span>
            <span className={styles.dot} aria-hidden />
          </motion.button>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {open && (
          <motion.div
            id={panelId}
            key="panel"
            className={styles.panel}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            role="region"
            aria-label="App update"
            data-testid="update-panel"
          >
            <UpdateBody update={update} discover={discover} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * On a phone, the banner under the top bar: the update in words, while the
 * student isn't in the middle of anything. In the page's flow, so it covers
 * nothing (not the dock, a dialog, a form or the keyboard), and gone when
 * there's no update.
 */
export function CapsuleBanner() {
  const update = useAppUpdate();
  const prominence = useProminence(update);
  const discover = usePublishedRelease();
  const show = (update.phase === "available" || update.phase === "elsewhere") ? prominence === "full" : Boolean(BUSY[update.phase]) || update.phase === "updated";
  return (
    <AnimatePresence initial>
      {show && (
        <motion.div
          key="banner"
          className={styles.banner}
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
          role="region"
          aria-label="App update"
          data-testid="update-banner"
          data-phase={update.phase}
        >
          <div className={styles.bannerInner}>
            <span className={styles.glyphWrap} aria-hidden>
              <UpdateGlyph className={styles.glyph} />
            </span>
            <UpdateBody update={update} discover={discover} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Where there's no top bar (sign-in, the account's own screens): a capsule at
 * the top of the screen, only while nothing is open, and never over a dialog.
 */
export function CapsuleFallback() {
  const update = useAppUpdate();
  const prominence = useProminence(update);
  const show = (update.phase === "available" || update.phase === "elsewhere" ? prominence === "full" : SHOWN.includes(update.phase));
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="fallback"
          className={styles.fallback}
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
          role="region"
          aria-label="App update"
          data-testid="update-fallback"
          data-phase={update.phase}
        >
          <span className={styles.glyphWrap} aria-hidden>
            <UpdateGlyph className={styles.glyph} />
          </span>
          <UpdateBody update={update} discover={false} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

