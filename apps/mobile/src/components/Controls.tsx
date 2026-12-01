/*
 * Small controls from the web's forms:
 * - `Stepper`: hours with half-hour steps (journal-editor.tsx, the Study rows)
 * - `TickBox`: the app's own square tick (the revision queue)
 * - `Checkbox`: a browser checkbox in the accent (`accent-[rgb(var(--accent))]`)
 * - `ListEditor`: short items as rows or chips, with a box to add one (ui/form.tsx)
 * - `Disclosure`: a section that opens on a tap (`<details>`, "More details")
 * - `TextLink`: an accent text button ("Add a subject")
 */
import { useState, type ComponentType, type ReactNode } from "react";
import { Pressable, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { Check, ChevronDown, ChevronRight, Minus, Plus, X, type LucideProps } from "lucide-react-native";
import { clearGlass } from "~/design/materials";
import { INHERITED_TRACKING_PX, fontFamily } from "~/design/typography";
import { accentText, line, paper, rgb, wash } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { TextField } from "./Field";
import { Material } from "./Material";
import { Text } from "./Text";

const round2 = (n: number) => Math.round(n * 100) / 100;

/** `h-10 rounded-xl border border-line bg-paper/[0.03]`: minus, the hours, plus. */
export function Stepper({ value, onChange, step = 0.5, min = 0, max = 24, label }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; label: string }) {
  const t = useTheme();
  const [text, setText] = useState<string | null>(null);
  const by = (d: number) => onChange(Math.min(max, Math.max(min, round2((Number(value) || 0) + d))));
  const icon = paper(t, 0.55);
  return (
    <View style={[styles.stepper, { borderColor: line(t), backgroundColor: wash(t, 0.03) }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Half an hour less for ${label}`} onPress={() => by(-step)} hitSlop={6} style={styles.stepButton}>
        <Minus size={14} color={icon} strokeWidth={2} />
      </Pressable>
      <TextInput
        accessibilityLabel={`Hours for ${label}`}
        keyboardType="decimal-pad"
        value={text ?? String(value)}
        onChangeText={(s) => {
          setText(s);
          onChange(parseFloat(s) || 0);
        }}
        onBlur={() => setText(null)}
        selectionColor={rgb(t, "--accent")}
        style={[styles.stepInput, { color: rgb(t, "--paper"), fontFamily: fontFamily("text", 600, false), fontVariant: ["tabular-nums"] }]}
      />
      <Pressable accessibilityRole="button" accessibilityLabel={`Half an hour more for ${label}`} onPress={() => by(step)} hitSlop={6} style={styles.stepButton}>
        <Plus size={14} color={icon} strokeWidth={2} />
      </Pressable>
    </View>
  );
}

/** The revision queue's tick: `h-5 w-5 rounded-md border`, the accent once ticked. */
export function TickBox({ on }: { on: boolean }) {
  const t = useTheme();
  return (
    <View style={[styles.tick, on ? { backgroundColor: rgb(t, "--accent"), borderColor: rgb(t, "--accent") } : { borderColor: paper(t, 0.25) }]}>
      {on ? <Check size={12} color={rgb(t, "--accent-fg")} strokeWidth={2.5} /> : null}
    </View>
  );
}

/** A browser checkbox drawn in the accent, as `accent-[rgb(var(--accent))]` draws one. */
export function Checkbox({ checked, size = 20 }: { checked: boolean; size?: number }) {
  const t = useTheme();
  return (
    <View
      style={[
        styles.box,
        { width: size, height: size, borderRadius: size >= 20 ? 3 : 2.5 },
        checked ? { backgroundColor: rgb(t, "--accent"), borderColor: rgb(t, "--accent") } : { backgroundColor: "#ffffff", borderColor: "#767676" },
      ]}
    >
      {checked ? <Check size={size * 0.7} color="#ffffff" strokeWidth={3} /> : null}
    </View>
  );
}

/** An accent text button: "Add a subject". */
export function TextLink({ label, icon: Icon, onPress, size = 12 }: { label: string; icon?: ComponentType<LucideProps>; onPress: () => void; size?: number }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={styles.textLink}>
      {Icon ? <Icon size={14} color={accentText(t)} strokeWidth={2} /> : null}
      <Text size={size} weight={600} leading={1.333} color={accentText(t)}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Short items as stacked rows or inline chips, with a box to add one. */
export function ListEditor({
  items,
  onChange,
  placeholder,
  variant = "rows",
  emptyHint,
}: {
  items: string[];
  onChange: (items: string[]) => void;
  placeholder?: string;
  variant?: "chips" | "rows";
  emptyHint?: string;
}) {
  const t = useTheme();
  const [val, setVal] = useState("");
  const add = () => {
    const v = val.trim();
    if (!v) return;
    onChange([...items, v]);
    setVal("");
  };
  const remove = (i: number) => onChange(items.filter((_, k) => k !== i));
  return (
    <View style={styles.gap8}>
      {items.length > 0 ? (
        variant === "chips" ? (
          <View style={styles.chips}>
            {items.map((it, i) => (
              <View key={`${it}-${i}`} style={[styles.chip, { borderColor: line(t), backgroundColor: wash(t, 0.04) }]}>
                <Text size={12} weight={500} leading={1.333} alpha={0.75} numberOfLines={1} style={styles.shrink}>
                  {it}
                </Text>
                <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${it}`} onPress={() => remove(i)} hitSlop={6} style={styles.chipX}>
                  <X size={12} color={paper(t, 0.4)} strokeWidth={2} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.gap6}>
            {items.map((it, i) => (
              <View key={`${it}-${i}`} style={[styles.row, { backgroundColor: wash(t, 0.03) }]}>
                <View style={[styles.rowDot, { backgroundColor: rgb(t, "--accent", 0.7) }]} />
                <Text size={14} leading={1.428} alpha={0.8} style={styles.flex}>
                  {it}
                </Text>
                <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${it}`} onPress={() => remove(i)} hitSlop={6} style={styles.rowX}>
                  <X size={14} color={paper(t, 0.3)} strokeWidth={2} />
                </Pressable>
              </View>
            ))}
          </View>
        )
      ) : null}
      {items.length === 0 && emptyHint ? (
        <Text size={11.2} leading={1.5} alpha={0.3}>
          {emptyHint}
        </Text>
      ) : null}
      <View style={styles.addRow}>
        <TextField value={val} onChangeText={setVal} placeholder={placeholder} onSubmitEditing={add} returnKeyType="done" style={styles.flex} />
        {/* `border border-line rounded-xl place-items-center`: clear glass, as the web draws it. */}
        <Pressable accessibilityRole="button" accessibilityLabel={placeholder ? `Add “${placeholder.replace(/[…?.\s]+$/, "")}”` : "Add item"} onPress={add}>
          {({ pressed }) => (
            <Material spec={clearGlass(t, { bordered: true, lit: pressed })} radius={16} style={styles.addButton}>
              <Plus size={16} color={paper(t, 0.55)} strokeWidth={2} />
            </Material>
          )}
        </Pressable>
      </View>
    </View>
  );
}

/** A section that opens on a tap, its chevron turning as it does. */
export function Disclosure({
  title,
  subtitle,
  open,
  onToggle,
  children,
  chevron = "down",
  style,
  headerStyle,
  bodyStyle,
}: {
  title: ReactNode;
  subtitle?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  /** "down" turns 180° (More details); "right" turns 90° (the section guides). */
  chevron?: "down" | "right";
  style?: StyleProp<ViewStyle>;
  headerStyle?: StyleProp<ViewStyle>;
  bodyStyle?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const turn = useSharedValue(open ? 1 : 0);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * (chevron === "down" ? 180 : 90)}deg` }] }));
  const Icon = chevron === "down" ? ChevronDown : ChevronRight;
  return (
    <View style={style}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => {
          turn.set(t.reducedMotion ? (open ? 0 : 1) : withTiming(open ? 0 : 1, { duration: 200 }));
          onToggle();
        }}
        style={headerStyle}
      >
        {chevron === "right" ? (
          <View style={styles.discRow}>
            <Animated.View style={spin}>
              <Icon size={16} color={paper(t, 0.75)} strokeWidth={2} />
            </Animated.View>
            {typeof title === "string" ? (
              <Text size={12.8} weight={600} leading={1.5} alpha={0.75}>
                {title}
              </Text>
            ) : (
              title
            )}
          </View>
        ) : (
          <View style={styles.discRowSpread}>
            <View style={styles.flex}>
              {typeof title === "string" ? (
                <Text size={12.48} weight={600} leading={1.5} alpha={0.8}>
                  {title}
                </Text>
              ) : (
                title
              )}
              {subtitle ? (
                <Text size={11.2} leading={1.5} alpha={0.45}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <Animated.View style={spin}>
              <Icon size={16} color={paper(t, 0.45)} strokeWidth={2} />
            </Animated.View>
          </View>
        )}
      </Pressable>
      {open ? <View style={bodyStyle}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1, minWidth: 0 },
  gap6: { gap: 6 },
  gap8: { gap: 8 },
  stepper: { height: 40, flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 16, flexShrink: 0 },
  stepButton: { width: 28, height: "100%", alignItems: "center", justifyContent: "center" },
  stepInput: { width: 40, height: "100%", textAlign: "center", fontSize: 14, padding: 0, letterSpacing: INHERITED_TRACKING_PX },
  tick: { width: 20, height: 20, borderRadius: 6, borderWidth: 1, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  box: { borderWidth: 1, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  textLink: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, maxWidth: "100%", borderWidth: 1, borderRadius: 999, paddingVertical: 4, paddingLeft: 12, paddingRight: 4 },
  chipX: { width: 24, height: 24, marginVertical: -4, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 10, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  rowDot: { marginTop: 7, width: 6, height: 6, borderRadius: 3 },
  rowX: { margin: -6, width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  addRow: { flexDirection: "row", gap: 8 },
  addButton: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  discRow: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 },
  discRowSpread: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
});
