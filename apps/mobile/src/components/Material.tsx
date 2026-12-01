/*
 * Draws one of the web's materials (src/design/materials.ts) on a view.
 *
 * Layers, back to front, as a browser paints a box:
 *   1. outer shadows, on the outer view (not clipped)
 *   2. the backdrop blur, clipped to the corners
 *   3. the background colour, then the gradient layers
 *   4. inset shadows (the lit rims) and the border
 *   5. the children
 */
import { useMemo, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from "react-native";
import { BlurView } from "expo-blur";
import { splitTopLevel } from "@/lib/design/css-values";
import { CAN_BLUR, blurIntensity, blurTint, useBlurTarget } from "~/design/blur";
import type { MaterialSpec } from "~/design/materials";
import { useTheme } from "~/theme/ThemeProvider";

export type Radius =
  | number
  | { topLeft?: number; topRight?: number; bottomLeft?: number; bottomRight?: number };

function radiusStyle(radius: Radius | undefined): ViewStyle {
  if (radius === undefined) return {};
  if (typeof radius === "number") return { borderRadius: radius };
  return {
    borderTopLeftRadius: radius.topLeft ?? 0,
    borderTopRightRadius: radius.topRight ?? 0,
    borderBottomLeftRadius: radius.bottomLeft ?? 0,
    borderBottomRightRadius: radius.bottomRight ?? 0,
  };
}

/** Splits a CSS shadow list into the shadows drawn outside the box and the inset ones. */
export function splitShadows(boxShadow: string | undefined): { outer?: string; inset?: string } {
  if (!boxShadow) return {};
  const all = splitTopLevel(boxShadow).filter((s) => !/^0 0 (#0000|rgba\(0, 0, 0, 0\))$/.test(s));
  const inset = all.filter((s) => /(^|\s)inset(\s|$)/.test(s));
  const outer = all.filter((s) => !/(^|\s)inset(\s|$)/.test(s));
  return { outer: outer.length ? outer.join(", ") : undefined, inset: inset.length ? inset.join(", ") : undefined };
}

export interface MaterialProps extends Omit<ViewProps, "style"> {
  spec: MaterialSpec & { borderRightColor?: string };
  radius?: Radius;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

export function Material({ spec, radius, style, children, ...rest }: MaterialProps) {
  const { theme } = useTheme();
  const target = useBlurTarget();
  const corners = radiusStyle(radius);
  const { outer, inset } = useMemo(() => splitShadows(spec.boxShadow), [spec.boxShadow]);

  const fill: ViewStyle = {
    backgroundColor: spec.backgroundColor,
    ...(spec.backgroundImage ? { backgroundImage: spec.backgroundImage } : null),
    ...(inset ? { boxShadow: inset } : null),
    ...(spec.borderWidth ? { borderWidth: spec.borderWidth, borderColor: spec.borderColor } : null),
    ...(spec.borderRightColor ? { borderRightWidth: 1, borderRightColor: spec.borderRightColor } : null),
  } as ViewStyle;

  // The box model is CSS's: a border takes layout space, so the outer view
  // reserves it with a transparent border of the same width, and the layers
  // reach back under it (negative insets), so the background runs under the
  // border as CSS paints it (`background-clip: border-box`).
  const edge = spec.borderWidth ?? 0;
  const rightEdge = spec.borderRightColor ? 1 : 0;
  const reserve: ViewStyle | null =
    edge > 0 ? { borderWidth: edge, borderColor: "transparent" }
    : rightEdge > 0 ? { borderRightWidth: rightEdge, borderRightColor: "transparent" }
    : null;
  const under: ViewStyle = { position: "absolute", top: -edge, left: -edge, bottom: -edge, right: -(edge || rightEdge) };

  // The outer view is its own stacking context (zIndex 0) and the layers sit
  // at -1 inside it, so children always paint above them. React Native
  // paints later siblings on top anyway; in the browser preview, static
  // children such as an icon's <svg> would otherwise sit under the
  // absolutely placed layers.
  return (
    <View style={[styles.stack, corners, reserve, outer ? ({ boxShadow: outer } as ViewStyle) : null, style]} {...rest}>
      <View pointerEvents="none" style={[under, corners, styles.clip, styles.behind]}>
        {spec.blur && CAN_BLUR ? (
          <BlurView
            intensity={blurIntensity(spec.blur.radius)}
            tint={blurTint(theme)}
            blurTarget={target ?? undefined}
            blurMethod="dimezisBlurViewSdk31Plus"
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        <View style={[StyleSheet.absoluteFill, corners, fill]} />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { zIndex: 0 },
  behind: { zIndex: -1 },
  clip: { overflow: "hidden" },
});
