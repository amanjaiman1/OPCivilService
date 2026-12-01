/*
 * The quick actions dock (src/components/layout/bottom-nav.tsx and its CSS
 * module): Home, Log entry and Help & feedback in a pill at the bottom of
 * every page, with a glass lens behind Log entry that slides to the side
 * tapped.
 *
 * Every colour, gradient, shadow and size is the web's own rule for the
 * theme, resolved by the token generator (DESIGN_TOKENS.dockRules), so a
 * change to bottom-nav.module.css reaches this dock with the next token run.
 * The timings are the web's too (lib/design/motion.ts).
 *
 * Sheets and panels are drawn over it, and hide it from screen readers, as
 * the web's do. While the keyboard is up it hides: on the web it stays at
 * the bottom of the page, behind the keyboard, where Android's shrinking
 * window would otherwise lift it above the keyboard.
 */
import { useEffect, useRef, useState } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, View, useWindowDimensions, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type AnimatedStyle } from "react-native-reanimated";
import { BlurView } from "expo-blur";
import Svg, { Defs, FeDropShadow, Filter, Path } from "react-native-svg";
import { MessageCircleQuestion } from "lucide-react-native";
import { parseBackdropFilter, splitTopLevel } from "@/lib/design/css-values";
import type { NativeTheme } from "@/lib/design/native-theme";
import { MOTION, type Bezier } from "@/lib/design/motion";
import { helpBadgeText, helpButtonLabel, lensOffset, type LensSide } from "@/lib/dock";
import { splitShadows } from "~/components/Material";
import { Text } from "~/components/Text";
import { CAN_BLUR, blurIntensity, blurTint, useBlurTarget } from "~/design/blur";
import { rule, type RuleSet } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { DockHouse } from "./DockHouse";
import { firstPx } from "./dockSpace";
import { DockOutline } from "./DockOutline";

const easing = (e: Bezier | "linear") => (e === "linear" ? Easing.linear : Easing.bezier(e[0], e[1], e[2], e[3]));

const px = firstPx;

/** `min(252px, calc(100% - 32px))` on a screen of this width, or a plain length. */
function widthOn(value: string, screen: number): number {
  const m = value.match(/^min\((-?\d*\.?\d+)px,\s*calc\(100% - (\d*\.?\d+)px\)\)$/);
  return m ? Math.min(parseFloat(m[1]), screen - parseFloat(m[2])) : px(value);
}

/** The colour at the end of a `border` shorthand: "1px solid rgba(…)". */
function borderColour(value: string): string {
  const m = value.match(/(rgba?\([^)]*\)|#[0-9a-fA-F]{3,8})\s*$/);
  if (!m) throw new Error(`No colour in border "${value}"`);
  return m[1];
}

/** A two-position stop (`colour 23% 77%`) as two stops, which every renderer reads. */
function expandStops(gradients: string): string {
  return gradients.replace(/(rgba?\([^)]*\)|#[0-9a-fA-F]{3,8}|transparent)\s+(-?\d*\.?\d+%)\s+(-?\d*\.?\d+%)/g, "$1 $2, $1 $3");
}

/** A CSS `background`: its gradient layers and its colour layer. */
function background(value: string): ViewStyle {
  const layers = splitTopLevel(value);
  const gradients = layers.filter((l) => /gradient\(/.test(l));
  const colour = layers.find((l) => !/gradient\(/.test(l));
  return {
    ...(colour ? { backgroundColor: colour } : null),
    ...(gradients.length ? { backgroundImage: expandStops(gradients.join(", ")) } : null),
  } as ViewStyle;
}

/** `drop-shadow(0 0 5px colour)` as a blur radius and a colour. */
function dropShadow(value: string): { blur: number; colour: string } {
  const m = value.match(/drop-shadow\(\s*0\s+0\s+(\d*\.?\d+)px\s+(.+)\)$/);
  if (!m) throw new Error(`Not a centred drop shadow: "${value}"`);
  return { blur: parseFloat(m[1]), colour: m[2].trim() };
}

/**
 * Lucide's plus with the trigger's glow (`.plus { filter: drop-shadow(…) }`).
 * CSS's drop-shadow radius is twice the Gaussian's standard deviation; the
 * icon is on Lucide's 24-unit grid, so the deviation is scaled to it, and
 * the canvas is padded so the glow isn't cut off at the icon's edge.
 */
function GlowingPlus({ size, colour, glow }: { size: number; colour: string; glow: { blur: number; colour: string } }) {
  const unit = 24 / size;
  const pad = Math.ceil(glow.blur * 1.5);
  const box = size + pad * 2;
  const p = pad * unit;
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={box} height={box} viewBox={`${-p} ${-p} ${24 + 2 * p} ${24 + 2 * p}`} fill="none" style={{ position: "absolute", left: -pad, top: -pad }}>
        <Defs>
          <Filter id="dock-plus-glow" x="-50%" y="-50%" width="200%" height="200%">
            <FeDropShadow dx={0} dy={0} stdDeviation={(glow.blur / 2) * unit} floodColor={glow.colour} />
          </Filter>
        </Defs>
        <Path d="M5 12h14M12 5v14" stroke={colour} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" filter="url(#dock-plus-glow)" />
      </Svg>
    </View>
  );
}

/**
 * The lens (`.lens` and `.lens::before`): a circle of glass the height of the
 * dock, with a lit rim, an inner glow, a glint at the top and the bottom,
 * and a soft core. Reduced transparency makes it solid, without blur.
 */
function Lens({ size, left, rules, theme, scale }: { size: number; left: number; rules: RuleSet; theme: NativeTheme; scale: AnimatedStyle<ViewStyle> }) {
  const target = useBlurTarget();
  const { outer, inset } = splitShadows(rule(rules, ".lens", "box-shadow"));
  const blur = parseBackdropFilter(rule(rules, ".lens", "backdrop-filter"));
  const round = { width: size, height: size, borderRadius: size / 2 };
  return (
    <Animated.View style={[styles.lens, round, { left }, outer ? ({ boxShadow: outer } as ViewStyle) : null, scale]}>
      <View style={[StyleSheet.absoluteFill, styles.clip, { borderRadius: size / 2 }]}>
        {blur && CAN_BLUR ? (
          <BlurView
            intensity={blurIntensity(blur.blur)}
            tint={blurTint(theme)}
            blurTarget={target ?? undefined}
            blurMethod="dimezisBlurViewSdk31Plus"
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        <View style={[StyleSheet.absoluteFill, background(rule(rules, ".lens", "background")), inset ? ({ boxShadow: inset } as ViewStyle) : null]} />
        <View style={[StyleSheet.absoluteFill, background(rule(rules, ".lens::before", "background"))]} />
      </View>
      <View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, borderWidth: 1, borderColor: borderColour(rule(rules, ".lens", "border")) }]} />
    </Animated.View>
  );
}

/** The room the dock takes at the bottom of the screen; see dockSpace.ts. */
export { useDockSpace } from "./dockSpace";

export interface QuickActionsDockProps {
  /** Home is the page on screen: the house takes the active colour. */
  homeActive: boolean;
  /**
   * Each action shows only when it is available, as on the web, where each
   * follows its own feature. Without Log entry the dock is the compact pill,
   * with no lens.
   */
  onHome?: () => void;
  onCapture?: () => void;
  onHelp?: () => void;
  /** Answers from the team the person hasn't seen yet. */
  helpUnseen?: number;
}

/** Whether the keyboard is up (on iOS from the moment it starts to rise). */
function useKeyboardShown(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", () => setShown(true));
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => setShown(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return shown;
}

export function QuickActionsDock({ homeActive, onHome, onCapture, onHelp, helpUnseen = 0 }: QuickActionsDockProps) {
  const t = useTheme();
  const keyboard = useKeyboardShown();
  const insets = useSafeAreaInsets();
  const { width: screen } = useWindowDimensions();
  const { dock: r, trigger: tr } = t.dockRules;
  const wide = t.layout === "wide";
  const capture = Boolean(onCapture);
  const motion = !t.reducedMotion;

  const height = px(rule(r, ".wrap", "height"));
  const bottom = Math.max(px(rule(r, ".wrap", "bottom")), insets.bottom);
  const rowH = px(rule(r, ".dock", "grid-template-rows"));
  const pillW = widthOn(rule(r, capture ? ".dock" : ".compact", "width"), screen);
  const centre = Math.min(px(rule(tr, ".trigger", "width")), screen * 0.45);
  const icon = px(rule(r, ".action svg", "width"));
  const stroke = parseFloat(rule(r, ".action svg", "stroke-width"));

  const [side, setSide] = useState<LensSide | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // On a phone, tapping Home or Help shows the lens on that side for a
  // moment before it returns; Help opens when it does (bottom-nav.tsx).
  const preview = (which: LensSide, after?: () => void) => {
    if (!capture || wide || !motion) {
      after?.();
      return;
    }
    clearTimeout(timer.current);
    setSide(which);
    timer.current = setTimeout(() => {
      setSide(null);
      after?.();
    }, MOTION.dock.tapPreviewMs);
  };

  const offset = useSharedValue(0);
  useEffect(() => {
    const to = lensOffset(side, pillW, centre);
    const glide = wide ? MOTION.dock.lensGlideWide : MOTION.dock.lensGlideNarrow;
    if (motion) offset.set(withTiming(to, { duration: glide.duration, easing: easing(glide.ease) }));
    else offset.set(to);
  }, [side, pillW, centre, wide, motion, offset]);
  const trackStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() }] }));

  // Pressing Log entry shrinks it and the lens to 0.94, on phones.
  const press = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: press.get() }] }));
  const pressTo = (to: number) => {
    if (wide || !motion) return;
    press.set(withTiming(to, { duration: MOTION.dock.press.duration, easing: easing(MOTION.dock.press.ease) }));
  };

  if (keyboard || (!onHome && !onCapture && !onHelp)) return null;

  const rest = rule(r, ".action", "color");
  const active = rule(r, '.action[aria-current="page"]', "color");
  const homeColour = side === "home" ? rule(r, '.dock[data-lens-side="home"] .home', "color") : homeActive ? active : rest;
  const helpColour = side === "help" ? rule(r, '.dock[data-lens-side="help"] .help', "color") : rest;
  const badge = helpBadgeText(helpUnseen);
  const pill = splitShadows(rule(r, ".dock", "box-shadow"));
  const triggerColour = rule(tr, ".trigger", "color");

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom, height }]}>
      <View style={{ width: pillW, height }}>
        <View
          pointerEvents="none"
          style={[styles.pill, { top: (height - rowH) / 2, height: rowH, borderRadius: rowH / 2 }, pill.outer ? ({ boxShadow: pill.outer } as ViewStyle) : null]}
        >
          <View
            style={[
              StyleSheet.absoluteFill,
              { borderRadius: rowH / 2 },
              background(rule(r, ".dock", "background")),
              pill.inset ? ({ boxShadow: pill.inset } as ViewStyle) : null,
            ]}
          />
          <DockOutline
            width={pillW}
            height={rowH}
            track={t.dock["--dock-outline-track"]}
            glow={t.dock["--dock-outline-glow"]}
            peak={t.dock["--dock-outline-peak"]}
            still={!motion}
          />
        </View>

        {capture ? (
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, trackStyle]}>
            <Lens size={height} left={(pillW - height) / 2} rules={r} theme={t.theme} scale={pressStyle} />
          </Animated.View>
        ) : null}

        <View style={[styles.row, { height }]}>
          <View style={styles.side}>
            {onHome ? (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="Home"
                accessibilityState={{ selected: homeActive }}
                onPress={() => {
                  preview("home");
                  onHome();
                }}
                style={[styles.action, { height: rowH }]}
              >
                {({ pressed }) => <DockHouse size={icon} color={pressed ? active : homeColour} edge={rule(r, ".house path:first-child", "stroke")} />}
              </Pressable>
            ) : null}
          </View>

          {capture ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Log entry"
              accessibilityHint="Log today's progress"
              onPress={onCapture}
              onPressIn={() => pressTo(MOTION.dock.pressScale)}
              onPressOut={() => pressTo(1)}
              style={{ width: centre, height }}
            >
              <Animated.View style={[styles.trigger, { borderRadius: px(rule(tr, ".trigger", "border-radius")), gap: px(rule(tr, ".trigger", "gap")) }, pressStyle]}>
                <GlowingPlus size={px(rule(tr, ".plus", "width"))} colour={triggerColour} glow={dropShadow(rule(tr, ".plus", "filter"))} />
                <Text size={px(rule(tr, ".label", "font-size"))} weight={600} leading={parseFloat(rule(tr, ".label", "line-height"))} color={triggerColour}>
                  Log entry
                </Text>
              </Animated.View>
            </Pressable>
          ) : null}

          <View style={styles.side}>
            {onHelp ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={helpButtonLabel(helpUnseen)}
                onPress={() => preview("help", onHelp)}
                style={[styles.action, { height: rowH }]}
              >
                {({ pressed }) => (
                  <View style={{ width: icon, height: icon }}>
                    <MessageCircleQuestion size={icon} color={pressed ? active : helpColour} strokeWidth={stroke} />
                    {badge ? (
                      <View
                        style={[
                          styles.badge,
                          {
                            top: px(rule(r, ".badge", "top")),
                            left: px(rule(r, ".badge", "left")),
                            minWidth: px(rule(r, ".badge", "min-width")),
                            height: px(rule(r, ".badge", "height")),
                            paddingHorizontal: px(rule(r, ".badge", "padding-inline")),
                            borderRadius: px(rule(r, ".badge", "border-radius")),
                            backgroundColor: rule(r, ".badge", "background"),
                          },
                        ]}
                      >
                        <Text size={px(rule(r, ".badge", "font-size"))} weight={700} leading={1} color={rule(r, ".badge", "color")}>
                          {badge}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                )}
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, alignItems: "center", justifyContent: "center" },
  pill: { position: "absolute", left: 0, right: 0 },
  lens: { position: "absolute", top: 0 },
  clip: { overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center" },
  side: { flex: 1, justifyContent: "center" },
  action: { alignItems: "center", justifyContent: "center", minHeight: 44 },
  trigger: { flex: 1, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", alignItems: "center", justifyContent: "center" },
});
