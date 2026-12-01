"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { usePathname } from "next/navigation";
import { House, MessageCircleQuestion } from "lucide-react";
import { CaptureTrigger } from "@/components/capture/capture-trigger";
import { useCapture } from "@/components/capture/capture-provider";
import { useFeatureAccess } from "@/components/features/feature-access";
import { useHelpFeedback } from "@/components/help/help-feedback";
import { helpBadgeText, helpButtonLabel } from "@/lib/dock";
import { canAccessFeature } from "@/lib/features";
import { useMatchMedia } from "@/lib/hooks";
import { isActivePath } from "@/lib/nav";
import { AppLink } from "./app-link";
import styles from "./bottom-nav.module.css";

type LensSide = "home" | "help";
const TAP_PREVIEW_MS = 260;

export function QuickActionsDock() {
  const [hoveredSide, setHoveredSide] = useState<LensSide | null>(null);
  const [tappedSide, setTappedSide] = useState<LensSide | null>(null);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const desktop = useMatchMedia("(min-width: 1024px)");
  const { available } = useCapture();
  const access = useFeatureAccess();
  const help = useHelpFeedback();
  const helpBadge = help ? helpBadgeText(help.unseen) : null;
  const home = canAccessFeature(access, "dashboard");
  const homeActive = isActivePath(usePathname(), "/dashboard");
  const visible = home || available || Boolean(help);

  useEffect(() => {
    if (!visible) return;
    const root = document.documentElement;
    root.dataset.quickActionsDock = "true";
    return () => { delete root.dataset.quickActionsDock; };
  }, [visible]);

  useEffect(() => () => clearTimeout(tapTimer.current), []);

  function previewSide(event: PointerEvent, side: LensSide) {
    if (available && event.pointerType === "mouse" && desktop) {
      setHoveredSide(side);
    }
  }

  function resetLens() {
    setHoveredSide(null);
  }

  function resetForClick() {
    resetLens();
    clearTimeout(tapTimer.current);
    setTappedSide(null);
  }

  function previewTap(side: LensSide, afterPreview?: () => void) {
    if (!available || desktop || !window.matchMedia("(prefers-reduced-motion: no-preference)").matches) {
      afterPreview?.();
      return;
    }

    setTappedSide(side);
    // Let the lens reach Help before the sheet covers the dock.
    tapTimer.current = setTimeout(() => {
      setTappedSide(null);
      afterPreview?.();
    }, TAP_PREVIEW_MS);
  }

  if (!visible) return null;

  return (
    <nav data-quick-actions aria-label="Quick actions" className={`${styles.wrap} pointer-events-none fixed inset-x-0 z-30 flex items-center justify-center`}>
      <div
        className={`${styles.dock} ${available ? "" : styles.compact}`}
        data-lens-side={(desktop ? hoveredSide : tappedSide) ?? "center"}
        onPointerLeave={resetLens}
        onPointerCancel={resetLens}
        onClickCapture={resetForClick}
      >
        {available && (
          <span className={styles.lensTrack} aria-hidden="true">
            <span className={styles.lens} data-dock-lens />
          </span>
        )}
        {home && (
          <AppLink
            href="/dashboard"
            aria-label="Home"
            aria-current={homeActive ? "page" : undefined}
            onPointerEnter={(event) => previewSide(event, "home")}
            onNavigate={() => previewTap("home")}
            onPointerLeave={resetLens}
            className={`${styles.action} ${styles.home}`}
          >
            <House aria-hidden className={styles.house} />
          </AppLink>
        )}
        {available && <CaptureTrigger className={styles.capture} />}
        {help && (
          <button
            type="button"
            aria-label={helpButtonLabel(help.unseen)}
            aria-haspopup="dialog"
            aria-expanded={help.isOpen}
            data-testid="help-feedback-button"
            onPointerEnter={(event) => previewSide(event, "help")}
            onPointerLeave={resetLens}
            onClick={() => previewTap("help", help.open)}
            className={`${styles.action} ${styles.help}`}
          >
            <span className={styles.helpIcon} aria-hidden="true">
              <MessageCircleQuestion />
              {helpBadge && <span className={styles.badge}>{helpBadge}</span>}
            </span>
          </button>
        )}
      </div>
    </nav>
  );
}
