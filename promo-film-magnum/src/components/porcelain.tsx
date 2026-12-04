import React from "react";
import { AbsoluteFill } from "remotion";

/**
 * Environment B, the Porcelain Universe, as a backdrop: a luminous white
 * space with a soft horizon, sculpted curves at the edges and a crimson
 * warmth behind the subject. Gradients only, so it costs nothing at 4K.
 */
export const Porcelain: React.FC<{ glow?: number; horizon?: number; arcs?: number; drift?: number; tint?: string }> = ({ glow = 1, horizon = 0.62, arcs = 1, drift = 0, tint = "214,39,64" }) => (
  <AbsoluteFill style={{ background: "#F4EEEB" }}>
    <AbsoluteFill style={{ background: `linear-gradient(180deg, #FBF8F7 0%, #F6F0EE ${horizon * 100 - 8}%, #EDE4E1 ${horizon * 100}%, #F3ECE9 ${horizon * 100 + 6}%, #E9DFDC 100%)` }} />
    <AbsoluteFill style={{ background: `radial-gradient(60% 46% at ${50 + drift}% ${horizon * 100 - 6}%, rgba(255,255,255,0.95), rgba(255,255,255,0) 70%)` }} />
    <AbsoluteFill style={{ background: `radial-gradient(34% 26% at ${50 + drift}% ${horizon * 100 - 4}%, rgba(${tint},${0.16 * glow}), rgba(${tint},0) 70%)`, mixBlendMode: "multiply" }} />
    {arcs > 0 && (
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, opacity: arcs }}>
        <defs>
          <linearGradient id="arcfade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#B9A9A6" stopOpacity="0" />
            <stop offset="55%" stopColor="#B9A9A6" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#B9A9A6" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 1, 2].map((i) => (
          <ellipse key={`l${i}`} cx={-260 + i * 40 - drift * 6} cy={540} rx={700 - i * 90} ry={980} fill="none" stroke="url(#arcfade)" strokeWidth={2} />
        ))}
        {[0, 1, 2].map((i) => (
          <ellipse key={`r${i}`} cx={2180 - i * 40 - drift * 6} cy={540} rx={700 - i * 90} ry={980} fill="none" stroke="url(#arcfade)" strokeWidth={2} />
        ))}
        <ellipse cx={960 + drift * 4} cy={horizon * 1080 + 330} rx={1500} ry={360} fill="none" stroke="#C9BAB6" strokeOpacity={0.18} strokeWidth={1.5} />
      </svg>
    )}
  </AbsoluteFill>
);
