/*
 * Days to the exam on a split-flap board (src/components/dashboard/
 * exam-countdown.tsx and `.flap` in globals.css): a tile per digit, lit
 * from above, with a hinge across the middle and a pin at each end. Each
 * tile holds a reel of 0–9 that rolls down from 9 to its digit when Home
 * opens, the hundreds first, and rolls again, more gently, when the day
 * changes. With reduced motion the digits simply show.
 *
 * Every size, colour and shadow is the web's rule for the theme
 * (DESIGN_TOKENS.recipes.*.flap), so the board is violet on Lavender, blue
 * on Light and charcoal on Dark, as on the web.
 */
import { useEffect, useRef } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { MOTION, type Bezier } from "@/lib/design/motion";
import { formatDate } from "@/lib/utils";
import { splitShadows } from "~/components/Material";
import { Text } from "~/components/Text";
import { px, rule } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";

const REEL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const ROLL = MOTION.home.flapFirstRoll;
const CHANGE = MOTION.home.flapReel;
const curve = (e: Bezier | "linear") => (e === "linear" ? Easing.linear : Easing.bezier(e[0], e[1], e[2], e[3]));
/** The hundreds settle first and the units last (`animationDelay: i * 120ms` in exam-countdown.tsx). */
const STEP_MS = 120;

function parseTextShadow(value: string): { textShadowOffset: { width: number; height: number }; textShadowRadius: number; textShadowColor: string } | null {
  const m = value.match(/^(-?[\d.]+)(?:px)? (-?[\d.]+)px ([\d.]+)px (.+)$/);
  return m ? { textShadowOffset: { width: parseFloat(m[1]), height: parseFloat(m[2]) }, textShadowRadius: parseFloat(m[3]), textShadowColor: m[4] } : null;
}

/** The two pins in `.flap::after`: their colour and radius. */
function parsePins(background: string): { colour: string; radius: number } {
  const m = background.match(/radial-gradient\(circle at 0 50%, (rgba?\([^)]*\)) 0 ([\d.]+)px/);
  if (!m) throw new Error(`Unexpected .flap::after background: "${background}"`);
  return { colour: m[1], radius: parseFloat(m[2]) };
}

function Tile({ digit, lead, index }: { digit: number; lead: boolean; index: number }) {
  const t = useTheme();
  const r = t.recipes.flap;
  const w = px(rule(r, ".flap", "width"));
  const h = px(rule(r, ".flap", "height"));
  const radius = px(rule(r, ".flap", "border-radius"));
  const fontSize = px(rule(r, ".flap", "font-size"));
  const { outer, inset } = splitShadows(rule(r, ".flap", "box-shadow"));
  const hinge = { top: h / 2 + px(rule(r, ".flap::before", "margin-top")), height: px(rule(r, ".flap::before", "height")) };
  const pinBox = { top: h / 2 + px(rule(r, ".flap::after", "margin-top")), height: px(rule(r, ".flap::after", "height")) };
  const pins = parsePins(rule(r, ".flap::after", "background"));
  const shadow = parseTextShadow(rule(r, ".flap-reel > span", "text-shadow"));

  const motion = !t.reducedMotion;
  const offset = useSharedValue(motion ? -9 * h : -digit * h);
  const first = useRef(true);
  useEffect(() => {
    const to = -digit * h;
    if (!motion) offset.set(to);
    else if (first.current) offset.set(withDelay(index * STEP_MS, withTiming(to, { duration: ROLL.duration, easing: curve(ROLL.ease) })));
    else offset.set(withTiming(to, { duration: CHANGE.duration, easing: curve(CHANGE.ease) }));
    first.current = false;
  }, [digit, h, index, motion, offset]);
  const reelStyle = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));

  return (
    <View style={[{ width: w, height: h, borderRadius: radius }, outer ? ({ boxShadow: outer } as ViewStyle) : null]}>
      <View
        style={[
          StyleSheet.absoluteFill,
          styles.clip,
          { borderRadius: radius, backgroundImage: rule(r, ".flap", "background") } as ViewStyle,
          inset ? ({ boxShadow: inset } as ViewStyle) : null,
        ]}
      >
        <Animated.View style={[{ opacity: lead ? parseFloat(rule(r, ".flap-lead .flap-reel", "opacity")) : 1 }, reelStyle]}>
          {REEL.map((n) => (
            <View key={n} style={[styles.digit, { height: h }]}>
              <Text
                size={fontSize}
                weight={600}
                leading={1}
                trackingEm={-0.03}
                tabular
                color={rule(r, ".flap", "color")}
                style={shadow ?? undefined}
              >
                {n}
              </Text>
            </View>
          ))}
        </Animated.View>
        <View
          style={[
            styles.hinge,
            { top: hinge.top, height: hinge.height, backgroundColor: rule(r, ".flap::before", "background"), boxShadow: rule(r, ".flap::before", "box-shadow") } as ViewStyle,
          ]}
        />
        <View style={[styles.pin, { top: pinBox.top + pinBox.height / 2 - pins.radius, left: -pins.radius, width: pins.radius * 2, height: pins.radius * 2, borderRadius: pins.radius, backgroundColor: pins.colour }]} />
        <View style={[styles.pin, { top: pinBox.top + pinBox.height / 2 - pins.radius, right: -pins.radius, width: pins.radius * 2, height: pins.radius * 2, borderRadius: pins.radius, backgroundColor: pins.colour }]} />
      </View>
    </View>
  );
}

export function ExamCountdown({ daysLeft, examDate, exam }: { daysLeft: number; examDate: string; exam: string }) {
  const t = useTheme();
  const days = Math.max(0, daysLeft);
  const figure = String(days);
  // At least three tiles, so the board keeps its shape as the number falls;
  // the leading zeros are dimmed so the number itself reads first.
  const digits = figure.padStart(3, "0").split("").map(Number);
  const lead = digits.length - figure.length;
  const label = daysLeft > 1 ? "days to go" : daysLeft === 1 ? "day to go" : daysLeft === 0 ? "exam day" : "exam passed";
  const spoken =
    daysLeft > 0
      ? `${days} ${days === 1 ? "day" : "days"} to ${exam}, on ${formatDate(examDate)}`
      : daysLeft === 0
        ? `${exam} is today`
        : `${exam} was on ${formatDate(examDate)}`;

  return (
    <View style={styles.root} accessible accessibilityLabel={spoken}>
      <View style={[styles.tiles, { gap: t.layout === "phone" ? 4 : 6 }]}>
        {digits.map((d, i) => (
          <Tile key={i} digit={d} lead={i < lead} index={i} />
        ))}
      </View>
      <Text size={9.92} weight={600} leading={1.5} trackingEm={0.16} alpha={0.6} style={styles.label}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: "flex-end", gap: 6, flexShrink: 0 },
  tiles: { flexDirection: "row" },
  clip: { overflow: "hidden" },
  digit: { alignItems: "center", justifyContent: "center" },
  hinge: { position: "absolute", left: 0, right: 0, zIndex: 1 },
  pin: { position: "absolute", zIndex: 1 },
  label: { textTransform: "uppercase" },
});
