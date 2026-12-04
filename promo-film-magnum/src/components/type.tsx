import React from "react";
import { EASE, clamp, invLerp, lerp } from "../lib/anim";
import { FONT } from "../lib/palette";

export interface Word {
  w: string;
  /** Editorial accent: Playfair Display italic. */
  serif?: boolean;
  color?: string;
  weight?: number;
}

/** "Every *extraordinary* dream" → words, with *stars* marking the serif accents. */
export const words = (s: string, color?: string): Word[] =>
  s.split(" ").map((w) => (w.startsWith("*") ? { w: w.replace(/\*/g, ""), serif: true, color } : { w, color }));

/**
 * Kinetic typography: each line rises through its own mask, word by word,
 * from a soft blur into focus, with letter spacing settling as it lands.
 * Leaves with a gentle lift and fade. Times in seconds of the caller's clock.
 */
export const Super: React.FC<{
  t: number;
  at: number;
  out?: number;
  lines: Word[][];
  size?: number;
  color?: string;
  weight?: number;
  align?: "left" | "center" | "right";
  stagger?: number;
  dur?: number;
  lineGap?: number;
  tracking?: number;
  style?: React.CSSProperties;
  shadow?: string;
}> = ({ t, at, out, lines, size = 72, color = "#fff", weight = 300, align = "center", stagger = 0.075, dur = 0.9, lineGap = 1.18, tracking = -0.02, style, shadow }) => {
  const leave = out === undefined ? 0 : EASE.inOut(invLerp(out - 0.55, out, t));
  if (t < at - 0.05 || (out !== undefined && t > out + 0.05)) return null;
  let k = 0;
  return (
    <div
      style={{
        position: "absolute",
        textAlign: align,
        fontFamily: FONT.sans,
        fontWeight: weight,
        fontSize: size,
        lineHeight: lineGap,
        color,
        opacity: 1 - leave,
        transform: `translateY(${-leave * size * 0.25}px)`,
        textShadow: shadow,
        ...style,
      }}
    >
      {lines.map((line, li) => (
        <div key={li} style={{ overflow: "hidden", paddingBottom: size * 0.16, marginBottom: -size * 0.16, whiteSpace: "nowrap" }}>
          {line.map((wd, wi) => {
            const start = at + (k++) * stagger;
            const p = EASE.out(clamp(invLerp(start, start + dur, t)));
            const blur = (1 - p) * size * 0.09;
            return (
              <span
                key={wi}
                style={{
                  display: "inline-block",
                  marginRight: wi < line.length - 1 ? "0.28em" : 0,
                  transform: `translateY(${(1 - p) * 0.9}em)`,
                  opacity: clamp(p * 1.4),
                  filter: blur > 0.3 ? `blur(${blur}px)` : undefined,
                  letterSpacing: `${lerp(tracking + 0.06, tracking, p)}em`,
                  fontFamily: wd.serif ? FONT.serif : undefined,
                  fontStyle: wd.serif ? "italic" : undefined,
                  fontWeight: wd.serif ? 400 : wd.weight,
                  color: wd.color,
                }}
              >
                {wd.w}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
};

/** A small spaced caption: an eyebrow over a statement, or a status tag. */
export const Eyebrow: React.FC<{ t: number; at: number; out?: number; text: string; color?: string; size?: number; style?: React.CSSProperties }> = ({ t, at, out, text, color = "rgba(255,255,255,0.7)", size = 18, style }) => {
  const p = EASE.out(clamp(invLerp(at, at + 0.8, t)));
  const q = out === undefined ? 0 : EASE.inOut(invLerp(out - 0.45, out, t));
  if (p <= 0 || q >= 1) return null;
  return (
    <div
      style={{
        position: "absolute",
        fontFamily: FONT.sans,
        fontWeight: 500,
        fontSize: size,
        letterSpacing: `${lerp(0.5, 0.28, p)}em`,
        textTransform: "uppercase",
        color,
        opacity: p * (1 - q),
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {text}
    </div>
  );
};

/** A pill tag, like the app's own status labels ("Rolling out · Try it in the demo"). */
export const Tag: React.FC<{ t: number; at: number; out?: number; children: React.ReactNode; dark?: boolean; style?: React.CSSProperties }> = ({ t, at, out, children, dark, style }) => {
  const p = EASE.out(clamp(invLerp(at, at + 0.7, t)));
  const q = out === undefined ? 0 : EASE.inOut(invLerp(out - 0.4, out, t));
  if (p <= 0 || q >= 1) return null;
  return (
    <div
      style={{
        position: "absolute",
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "9px 18px 9px 14px",
        borderRadius: 999,
        fontFamily: FONT.sans,
        fontSize: 19,
        fontWeight: 500,
        letterSpacing: "0.01em",
        whiteSpace: "nowrap",
        color: dark ? "rgba(255,255,255,0.88)" : "#3A2F34",
        background: dark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.72)",
        border: dark ? "1px solid rgba(255,255,255,0.16)" : "1px solid rgba(214,39,64,0.18)",
        boxShadow: dark ? "none" : "0 10px 30px rgba(120,40,60,0.10)",
        opacity: p * (1 - q),
        transform: `translateY(${(1 - p) * 10}px)`,
        ...style,
      }}
    >
      <span style={{ width: 8, height: 8, borderRadius: 8, background: "#D62740", boxShadow: "0 0 12px rgba(214,39,64,0.8)" }} />
      {children}
    </div>
  );
};
