/*
 * How the day felt (src/components/journal/feeling-sliders.tsx and its CSS
 * module): four five-step scales, each a groove filled in the accent up to a
 * glass lens holding the step's emoji, the step's word inside the groove on
 * the far side, and the numbers 1–5 under it with the chosen one marked.
 * Tap a step or drag along the groove. Every size, colour and shadow is the
 * web's rule for the theme (DESIGN_TOKENS.modules.*.feeling).
 */
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent, type ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type EntryExitAnimationFunction } from "react-native-reanimated";
import { BlurView } from "expo-blur";
import { parseBackdropFilter } from "@/lib/design/css-values";
import { ENERGY_LABELS, FOCUS_LABELS, MOOD_LABELS, MOTIVATION_LABELS } from "@/lib/journal-draft";
import type { JournalEntry } from "@/lib/types";
import { splitShadows } from "~/components/Material";
import { Text } from "~/components/Text";
import { CAN_BLUR, blurIntensity, blurTint, useBlurTarget } from "~/design/blur";
import { px, rgb, rule } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";

const SCALES = [
  { field: "mood", label: "Mood", labels: MOOD_LABELS, emojis: ["😞", "🙁", "😐", "🙂", "😄"] },
  { field: "energy", label: "Energy", labels: ENERGY_LABELS, emojis: ["🪫", "😴", "😌", "⚡", "🔋"] },
  { field: "motivation", label: "Motivation", labels: MOTIVATION_LABELS, emojis: ["😔", "😕", "🙂", "💪", "🔥"] },
  { field: "focus", label: "Focus", labels: FOCUS_LABELS, emojis: ["😵‍💫", "🌫️", "😌", "🎯", "🧠"] },
] as const;

type FeelingValues = Pick<JournalEntry, (typeof SCALES)[number]["field"]>;
const LEVELS = [1, 2, 3, 4, 5];
/** `transition: left 220ms cubic-bezier(0.22, 1, 0.36, 1)`. */
const GLIDE = { duration: 220, easing: Easing.bezier(0.22, 1, 0.36, 1) };

/** `feeling-arrive`: the emoji grows in from 78% at 45%. */
const arrive: EntryExitAnimationFunction = () => {
  "worklet";
  return {
    initialValues: { opacity: 0.45, transform: [{ scale: 0.78 }] },
    animations: { opacity: withTiming(1, { duration: 220, easing: Easing.out(Easing.ease) }), transform: [{ scale: withTiming(1, { duration: 220, easing: Easing.out(Easing.ease) }) }] },
  };
};

/** "10px 0 auto" as top, right and left. */
function insetOf(value: string): { top: number; right: number; left: number } {
  const [top, right, , left] = value.split(/\s+/).concat(["", "", ""]);
  const n = (v: string) => (v && v !== "auto" ? px(v) : 0);
  return { top: n(top), right: n(right), left: n(left || right) };
}

function FeelingSlider({ scale, value, onChange }: { scale: (typeof SCALES)[number]; value: number; onChange: (v: number) => void }) {
  const t = useTheme();
  const target = useBlurTarget();
  const m = t.modules.feeling;
  const level = Number.isFinite(value) ? Math.min(5, Math.max(1, Math.round(value))) : 3;
  const description = scale.labels[level];
  const [width, setWidth] = useState(0);
  const thumb = 48; // `--feeling-thumb: 3rem`, whose half is each travel's inset
  const travel = Math.max(0, width - thumb);
  const pos = useSharedValue(((level - 1) / 4) * travel);
  const motion = !t.reducedMotion;
  useEffect(() => {
    const to = ((level - 1) / 4) * travel;
    pos.set(motion && travel > 0 ? withTiming(to, GLIDE) : to);
  }, [level, travel, motion, pos]);

  const lensStyle = useAnimatedStyle(() => ({ transform: [{ translateX: pos.get() }] }));
  // `.fill`: from under the groove's left edge (`-thumb/2` inside a travel inset by `thumb/2 - 1`) to the lens's centre.
  const fillStyle = useAnimatedStyle(() => ({ width: pos.get() + thumb / 2 }));

  const fromX = (x: number) => {
    if (travel <= 0) return;
    const next = Math.min(5, Math.max(1, Math.round(((x - thumb / 2) / travel) * 4) + 1));
    if (next !== level) onChange(next);
  };
  const dragging = useRef(false);
  const startX = useRef(0);

  const rail = m[".rail"];
  const railInset = insetOf(rule(m, ".rail", "inset"));
  const lens = m[".lens"];
  const lensSize = px(rule(m, ".lens", "width"));
  const lensShadow = splitShadows(rule(m, ".lens", "box-shadow"));
  const blur = parseBackdropFilter(lens["backdrop-filter"] ?? "none");
  const lensFill = lens["background-color"];
  const lensLayers = rule(m, ".lens", "background");
  const statusSide = level <= 3 ? "end" : "start";
  const statusColour = m[`.status[data-side="${statusSide}"]`]?.color ?? rule(m, ".status", "color");

  return (
    <View style={styles.rating}>
      <Text size={px(rule(m, ".heading", "font-size"))} weight={700} leading={1.5} color={rule(m, ".heading", "color")}>
        {scale.label}
      </Text>
      <View
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        style={{ height: px(rule(m, ".control", "height")) }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={scale.label}
        accessibilityValue={{ min: 1, max: 5, now: level, text: `${level} of 5, ${description}` }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === "increment" && level < 5) onChange(level + 1);
          if (e.nativeEvent.actionName === "decrement" && level > 1) onChange(level - 1);
        }}
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e: GestureResponderEvent) => {
          dragging.current = false;
          startX.current = e.nativeEvent.locationX;
        }}
        onResponderMove={(e: GestureResponderEvent) => {
          if (Math.abs(e.nativeEvent.locationX - startX.current) > 4) dragging.current = true;
          if (dragging.current) fromX(e.nativeEvent.locationX);
        }}
        // Once dragging along the groove, a scroll can't take the touch away.
        onResponderTerminationRequest={() => !dragging.current}
        onResponderRelease={(e: GestureResponderEvent) => fromX(e.nativeEvent.locationX)}
      >
        {/* The groove, its fill and the word. */}
        <View
          pointerEvents="none"
          style={[
            styles.rail,
            {
              top: railInset.top,
              left: railInset.left,
              right: railInset.right,
              height: px(rule(m, ".rail", "height")),
              borderRadius: px(rule(m, ".rail", "border-radius")),
              borderWidth: 1,
              borderColor: rail.border.replace(/^1px solid /, ""),
              backgroundColor: rule(m, ".rail", "background"),
              boxShadow: rule(m, ".rail", "box-shadow"),
            } as ViewStyle,
          ]}
        >
          <Animated.View
            style={[
              styles.fill,
              { backgroundImage: rule(m, ".fill", "background"), boxShadow: rule(m, ".fill", "box-shadow"), borderRadius: px(rule(m, ".rail", "border-radius")) } as ViewStyle,
              fillStyle,
            ]}
          />
          <Text
            size={px(rule(m, ".status", "font-size"))}
            weight={700}
            leading={1.5}
            numberOfLines={1}
            color={statusColour}
            style={[
              styles.status,
              // `max-width: calc(50% - 1.25rem)` of the groove.
              { maxWidth: Math.max(0, (width - 2) / 2 - 20) },
              statusSide === "start" ? { left: px(rule(m, '.status[data-side="start"]', "left")) } : { right: px(rule(m, '.status[data-side="end"]', "right")) },
            ]}
          >
            {description}
          </Text>
        </View>

        {/* The lens and the numbers, on the thumb's travel. */}
        <View pointerEvents="none" style={[styles.travel, { left: thumb / 2, right: thumb / 2 }]}>
          <Animated.View
            style={[
              styles.lens,
              { width: lensSize, height: lensSize, borderRadius: lensSize / 2, top: px(rule(m, ".lens", "top")) - lensSize / 2, left: -lensSize / 2 },
              lensShadow.outer ? ({ boxShadow: lensShadow.outer } as ViewStyle) : null,
              lensStyle,
            ]}
          >
            <View style={[StyleSheet.absoluteFill, styles.clip, { borderRadius: lensSize / 2 }]}>
              {blur && CAN_BLUR ? (
                <BlurView intensity={blurIntensity(blur.blur)} tint={blurTint(t.theme)} blurTarget={target ?? undefined} blurMethod="dimezisBlurViewSdk31Plus" style={StyleSheet.absoluteFill} />
              ) : null}
              <View
                style={[
                  StyleSheet.absoluteFill,
                  { backgroundColor: lensFill, backgroundImage: lensLayers } as ViewStyle,
                  lensShadow.inset ? ({ boxShadow: lensShadow.inset } as ViewStyle) : null,
                ]}
              />
            </View>
            <View style={[StyleSheet.absoluteFill, { borderRadius: lensSize / 2, borderWidth: 1, borderColor: rule(m, ".lens", "border").replace(/^1px solid /, "") }]} />
            <Animated.View key={level} entering={motion ? arrive : undefined} style={styles.emojiWrap}>
              <Text size={px(rule(m, ".emoji", "font-size"))} leading={1} accessible={false}>
                {scale.emojis[level - 1]}
              </Text>
            </Animated.View>
          </Animated.View>
          <View style={[styles.stops, { left: -9, right: -9 }]}>
            {LEVELS.map((stop) => {
              const on = stop === level;
              return (
                <View key={stop} style={[styles.stop, on && { backgroundColor: rgb(t, "--accent", 0.17) }]}>
                  <Text size={11} leading={16 / 11} weight={on ? 700 : 400} tabular color={on ? rgb(t, "--paper") : rgb(t, "--paper", 0.68)} style={styles.centre}>
                    {stop}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      </View>
    </View>
  );
}

export function FeelingSliders({ values, onChange }: { values: FeelingValues; onChange: (patch: Partial<FeelingValues>) => void }) {
  return (
    <View style={styles.grid}>
      {SCALES.map((scale) => (
        <FeelingSlider key={scale.field} scale={scale} value={values[scale.field]} onChange={(v) => onChange({ [scale.field]: v })} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: 16 },
  rating: { minWidth: 0 },
  rail: { position: "absolute", overflow: "hidden" },
  fill: { position: "absolute", top: 0, bottom: 0, left: -1 },
  status: { position: "absolute", top: 0, bottom: 0, textAlignVertical: "center", lineHeight: 30 },
  travel: { position: "absolute", top: 0, bottom: 0 },
  lens: { position: "absolute", alignItems: "center", justifyContent: "center" },
  clip: { overflow: "hidden" },
  emojiWrap: { alignItems: "center", justifyContent: "center" },
  stops: { position: "absolute", bottom: 0, flexDirection: "row", justifyContent: "space-between" },
  stop: { width: 18, borderRadius: 99 },
  centre: { textAlign: "center" },
});
