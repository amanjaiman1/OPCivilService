/*
 * Text in the web's faces and roles. Colours follow the web's rules
 * (src/design/tokens.ts): `alpha` is the `text-paper/<alpha>` step the web
 * writes, raised to the theme's quiet floor where the web raises it.
 */
import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from "react-native";
import { TEXT_ROLES, fontFamily, tracking as em, type Face, type TextRole, type Weight } from "~/design/typography";
import { accentText, paper, rgb } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";

export type Tone = "paper" | "accent" | "accentFg" | "danger" | "positive" | "warning" | "info" | "ink";

export interface TextProps extends RNTextProps {
  variant?: TextRole;
  size?: number;
  weight?: Weight;
  /** Line height as a multiple of the size, as the web writes `leading-*`. */
  leading?: number;
  /** Letter spacing in em of this size, as the web writes `tracking-*`; "inherit" is the page's -0.24px. */
  trackingEm?: number | "inherit";
  tone?: Tone;
  /** The `text-paper/<alpha>` step. */
  alpha?: number;
  /** Text straight on the page, on no pane (raises quiet steps a little more on light themes). */
  onCanvas?: boolean;
  face?: Face;
  italic?: boolean;
  /** Figures that line up (`.tabular` on the web). */
  tabular?: boolean;
  color?: string;
}

export function Text({
  variant = "body",
  size,
  weight,
  leading,
  trackingEm,
  tone = "paper",
  alpha,
  onCanvas = false,
  face = "text",
  italic = false,
  tabular = false,
  color,
  style,
  maxFontSizeMultiplier = 1.8,
  ...rest
}: TextProps) {
  const t = useTheme();
  const r = TEXT_ROLES[variant] as { size: number; weight: Weight; leading: number; tracking: number | "inherit"; alpha?: number };
  const s = size ?? r.size;
  const w = weight ?? r.weight;
  const a = alpha ?? r.alpha ?? 1;
  const resolvedColor =
    color ??
    (tone === "paper" ? paper(t, a, onCanvas ? "canvas" : "pane")
      : tone === "accent" ? accentText(t)
      : tone === "accentFg" ? rgb(t, "--accent-fg", a)
      : tone === "ink" ? rgb(t, "--ink", a)
      : rgb(t, `--${tone}`, a));

  const textStyle: TextStyle = {
    fontFamily: fontFamily(face, w, italic),
    fontSize: s,
    lineHeight: Math.round(s * (leading ?? r.leading) * 100) / 100,
    letterSpacing: em(trackingEm ?? r.tracking, s),
    color: resolvedColor,
    ...(tabular ? { fontVariant: ["tabular-nums", "lining-nums"] } : null),
  };
  return <RNText maxFontSizeMultiplier={maxFontSizeMultiplier} style={[textStyle, style]} {...rest} />;
}
