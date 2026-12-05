import type { CSSProperties } from "react";
import { BRAND_MARK } from "@/lib/brand/assets";
import { cn } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════
   DoOrDie's brand in the interface
   Every appearance of the emblem goes through `BrandMark`, so the brand
   changes in one place: brand/doordie-mark.png, then
   `npm run brand:assets` (scripts/brand-assets.mjs), which makes the
   sized WebPs and their versioned URLs (lib/brand/assets.ts).

     BrandMark      the emblem, sized by the caller's classes
     BrandWordmark  "DoOrDie", as the public site sets it
     BrandLogo      the two together, for the public site's header and footer

   The app's own wordmarks (the sidebar, the top bar, the Admin Center,
   sign-in) keep their own type beside a BrandMark. Styles: brand.css,
   loaded with the root layout.
   ════════════════════════════════════════════════════════════════ */

export interface BrandMarkProps {
  className?: string;
  /**
   * How wide it is drawn, in CSS pixels: the browser picks the WebP that
   * stays sharp at that width on this screen. Defaults to 28.
   */
  size?: number;
  /** Its name for assistive technology. Without one it is decorative (beside the wordmark, or inside a labelled link). */
  label?: string;
  /** In a prominent link: on hover the orb lights from within and a reflection crosses the glass, once. */
  interactive?: boolean;
  /** Below the fold: fetched when it nears the screen. */
  lazy?: boolean;
}

export function BrandMark({ className, size = 28, label, interactive = false, lazy = false }: BrandMarkProps) {
  const vars = {
    "--brand-orb-x": `${BRAND_MARK.orb.x}%`,
    "--brand-orb-y": `${BRAND_MARK.orb.y}%`,
    ...(interactive ? { "--brand-mask": `url("${BRAND_MARK.src}")` } : {}),
  } as CSSProperties;
  return (
    <span
      className={cn("brand-mark", interactive && "brand-mark--interactive", "h-7 w-7", className)}
      style={vars}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      data-brand-mark=""
    >
      {/* Pre-sized WebPs served as files, so no image optimiser runs for a 28 px mark. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={BRAND_MARK.src}
        srcSet={BRAND_MARK.srcSet}
        sizes={`${size}px`}
        width={size}
        height={size}
        alt=""
        decoding="async"
        loading={lazy ? "lazy" : "eager"}
        draggable={false}
        className="brand-mark__image"
      />
      {interactive && (
        <>
          <span className="brand-mark__glow" />
          <span className="brand-mark__sheen" />
        </>
      )}
    </span>
  );
}

/** "DoOrDie", as the public site's header and footer set it. */
export function BrandWordmark({ className }: { className?: string }) {
  return <span className={cn("font-display text-lg font-bold tracking-tightest text-paper", className)}>DoOrDie</span>;
}

/** The emblem and the wordmark together, as the public site shows its name. */
export function BrandLogo({ className, markClassName, interactive = true, lazy = false }: { className?: string; markClassName?: string; interactive?: boolean; lazy?: boolean }) {
  return (
    <span className={cn("brand-logo", className)}>
      <BrandMark className={cn("h-7 w-7", markClassName)} size={28} interactive={interactive} lazy={lazy} />
      <BrandWordmark />
    </span>
  );
}
