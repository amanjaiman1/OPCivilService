"use client";

import { PHONE_EVIDENCE } from "@/lib/discover/evidence";
import styles from "../discover.module.css";
import type { DemoProps } from "../demo-stage";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — "A walkthrough on a phone"
   Nothing runs: two screenshots captured from this build's own app on
   a 390-pixel phone (docs/discover/evidence/phase02/source), How to
   fill beside a page's title and a walkthrough playing. To play one
   for real, "Use it yourself" opens the walkthrough player.
   ════════════════════════════════════════════════════════════════ */

export function PhoneEvidence(_props: DemoProps) {
  return (
    <div className="grid gap-3" data-testid="discover-phone-evidence">
      <div className={styles.phones}>
        {PHONE_EVIDENCE.map((img) => (
          <figure key={img.src} className="grid gap-2">
            <div className={styles.phone}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a pre-sized WebP from public/, shown as is */}
              <img src={img.src} width={img.width} height={img.height} alt={img.alt} loading="lazy" decoding="async" />
            </div>
          </figure>
        ))}
      </div>
      <p className={styles.small}>Captured from the app on a 390-pixel-wide phone.</p>
    </div>
  );
}
