import React from "react";
import { EASE, clamp, invLerp, lerp } from "../lib/anim";
import { FONT } from "../lib/palette";

/**
 * The DoOrDie mark, from the app's own geometry (src/components/layout/logo.tsx,
 * viewBox 0 0 32 32): an outer ring r 12.5, an inner ring r 7, a stem from the
 * top of the ring down to y 9 and the node at the top, r 2.4. Colours follow
 * the theme: the rings in the text colour, the stem and node in the accent.
 * `draw` (0-1) draws it on: outer ring, inner ring, stem, node.
 */
export const Mark: React.FC<{ size: number; draw?: number; ink?: string; accent?: string; glow?: number; style?: React.CSSProperties }> = ({ size, draw = 1, ink = "#111111", accent = "#D62740", glow = 0, style }) => {
  const CR = 2 * Math.PI * 12.5;
  const Cr = 2 * Math.PI * 7;
  const ring = EASE.inOut(clamp(invLerp(0, 0.55, draw)));
  const inner = EASE.inOut(clamp(invLerp(0.2, 0.7, draw)));
  const stem = EASE.out(clamp(invLerp(0.55, 0.8, draw)));
  const node = EASE.back(clamp(invLerp(0.7, 1, draw)));
  return (
    <svg viewBox="-4 -4 40 40" width={size} height={size} style={{ overflow: "visible", ...style }}>
      <defs>
        <radialGradient id="mk-halo">
          <stop offset="0%" stopColor={accent} stopOpacity={0.55} />
          <stop offset="100%" stopColor={accent} stopOpacity={0} />
        </radialGradient>
      </defs>
      <circle cx="16" cy="16" r="12.5" fill="none" stroke={ink} strokeOpacity={0.3} strokeWidth={1.5} strokeLinecap="round" strokeDasharray={CR} strokeDashoffset={CR * (1 - ring)} transform="rotate(-90 16 16)" />
      <circle cx="16" cy="16" r="7" fill="none" stroke={ink} strokeOpacity={0.15} strokeWidth={1.5} strokeDasharray={Cr} strokeDashoffset={Cr * (1 - inner)} transform="rotate(-90 16 16)" />
      <line x1="16" y1="3.5" x2="16" y2={3.5 + 5.5 * stem} stroke={accent} strokeOpacity={0.5} strokeWidth={1.5} strokeLinecap="round" opacity={stem > 0 ? 1 : 0} />
      {glow > 0 && <circle cx="16" cy="3.5" r={9 * node} fill="url(#mk-halo)" opacity={glow} />}
      <circle cx="16" cy="3.5" r={2.4 * node} fill={accent} />
    </svg>
  );
};

/** "DoOrDie" in Comfortaa 700, as the app writes it; letters arrive one by one. */
export const Wordmark: React.FC<{ size: number; p?: number; color?: string; style?: React.CSSProperties }> = ({ size, p = 1, color = "#111111", style }) => (
  <div style={{ fontFamily: FONT.brand, fontWeight: 700, fontSize: size, letterSpacing: "-0.02em", color, whiteSpace: "nowrap", ...style }}>
    {"DoOrDie".split("").map((ch, i) => {
      const q = EASE.out(clamp(p * 1.6 - i * 0.09));
      return (
        <span key={i} style={{ display: "inline-block", opacity: q, transform: `translateY(${(1 - q) * 0.25}em)`, filter: q < 0.98 ? `blur(${lerp(8, 0, q)}px)` : undefined }}>
          {ch}
        </span>
      );
    })}
  </div>
);
