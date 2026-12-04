"use client";

import { badgeText } from "@/lib/radial-wheel";
import styles from "./dock-quick.module.css";

/* ════════════════════════════════════════════════════════════════
   THE QUICK-ACTIONS BUTTON — its face
   A bead of the dock's own black glass beside the capsule, on its left
   (Focus's minimized session sits on its right). Its glyph is the
   command wheel it opens, drawn small: four facets round a lit core,
   one for each sector. Open, the facets turn into a ×. It carries the
   count of what the wheel has waiting (Help's answers) while the wheel
   is closed. Nothing moves at rest; with reduced motion it swaps still.
   ════════════════════════════════════════════════════════════════ */

export function QuickActionsFace({ open, badge }: { open: boolean; badge: number }) {
  return (
    <span className={styles.face} data-open={open ? "true" : undefined}>
      <svg viewBox="0 0 24 24" focusable="false" aria-hidden className={styles.glyph} data-dock-part="quick-glyph">
        <path className={styles.facet} d="M12 2.6l2.55 2.55L12 7.7 9.45 5.15z" />
        <path className={styles.facet} d="M21.4 12l-2.55 2.55L16.3 12l2.55-2.55z" />
        <path className={styles.facet} d="M12 21.4l-2.55-2.55L12 16.3l2.55 2.55z" />
        <path className={styles.facet} d="M2.6 12l2.55-2.55L7.7 12l-2.55 2.55z" />
        <circle className={styles.core} cx="12" cy="12" r="2.05" />
      </svg>
      <svg viewBox="0 0 24 24" focusable="false" aria-hidden className={styles.cross} data-dock-part="quick-cross" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
        <path d="M7 7l10 10M17 7L7 17" />
      </svg>
      {badge > 0 && (
        <span aria-hidden className={styles.badge} data-dock-part="badge">
          {badgeText(badge)}
        </span>
      )}
    </span>
  );
}
