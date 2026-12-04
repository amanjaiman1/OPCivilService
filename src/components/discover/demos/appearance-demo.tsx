"use client";

import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { appearanceEngine, type AppearanceDemoAction, type AppearanceDemoState } from "@/lib/discover/demos/appearance";
import { surfaceFor } from "@/lib/theme";
import { cn } from "@/lib/utils";
import styles from "../discover.module.css";
import type { DemoProps } from "../demo-stage";
import { useDemoSession } from "./use-session";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — "Try every theme"
   Each theme's tokens apply to whatever element carries its
   data-surface attribute (globals.css), so a preview is one element
   wearing another theme: the cards, the bar and the button inside it
   are the app's own, in that theme's colours. The theme you chose
   stays as it was: nothing here touches the document, the account or
   the device. Reduce transparency is previewed the same way.
   ════════════════════════════════════════════════════════════════ */

/** Each theme's look in one strip, from its own tokens. */
function Strip({ surface }: { surface: string }) {
  return <span className={styles.swatchStrip} data-surface={surface} aria-hidden />;
}

export function AppearanceDemo({ id, owner }: DemoProps) {
  const { state, dispatch } = useDemoSession<AppearanceDemoState, AppearanceDemoAction>(id, "appearance", appearanceEngine, owner);
  if (!state) return null;
  const s = state;
  return (
    <div className="grid gap-4" data-testid="discover-appearance" data-preview={s.mode}>
      <div className={styles.swatches} role="group" aria-label="Themes">
        {s.options.map((o) => (
          <button key={o.id} type="button" className={styles.swatch} aria-pressed={s.mode === o.id} onClick={() => dispatch({ type: "preview", mode: o.id })} data-testid={`discover-theme-${o.id}`}>
            <Strip surface={surfaceFor(o.id)} />
            <span className="flex items-center gap-1.5">
              {s.mode === o.id && <Check className="h-3.5 w-3.5" aria-hidden />}
              {o.label}
            </span>
          </button>
        ))}
      </div>
      <label className={styles.toggleRow}>
        <input type="checkbox" checked={s.reducedTransparency} onChange={(e) => dispatch({ type: "transparency", reduced: e.target.checked })} data-testid="discover-theme-transparency" />
        Preview with Reduce transparency
      </label>
      {/* The preview: this element wears the theme, and everything inside it follows. */}
      <div {...s.scope} className={styles.themeStage} data-testid="discover-theme-stage" aria-label={`${s.label} preview`} role="img">
        <div className={styles.themeRow}>
          <p className={styles.themeHeading}>Good morning</p>
          <span className={styles.themeChip}>{s.label}</span>
        </div>
        <div className={styles.themeCard}>
          <p className={styles.themeLabel}>Today&apos;s study</p>
          <p className={styles.themeValue}>4 h 30 min</p>
          <div className={styles.bar}>
            <div className={styles.barFill} style={{ width: "64%" }} />
          </div>
        </div>
        <div className={cn(styles.themeCard, styles.themeCardGlass)}>
          <p className={styles.themeLabel}>Next revision</p>
          <p className={styles.themeValue}>Fundamental Rights</p>
        </div>
        <div className={styles.themeRow}>
          <Button size="sm" tabIndex={-1} aria-hidden>
            Log today
          </Button>
          <Button size="sm" variant="outline" tabIndex={-1} aria-hidden>
            Open Focus
          </Button>
        </div>
      </div>
      <p className={styles.small}>Your own theme stays as you chose it. To change it, use Appearance below.</p>
    </div>
  );
}
