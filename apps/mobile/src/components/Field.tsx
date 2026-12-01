/*
 * The web's form controls (src/components/ui/form.tsx) on the field glass:
 * a label, a text box or a writing area, a choice, and the line of guidance
 * or the error under it. A focused box takes the accent edge and its soft
 * ring, as on the web.
 *
 * A choice opens a sheet of its options. The web's <select> opens the
 * phone's own picker, which differs by platform; this keeps the field the
 * same and lists the options on the app's own glass.
 */
import { forwardRef, useState, type ComponentRef, type ReactNode } from "react";
import { Platform, Pressable, StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from "react-native";
import { Check, ChevronDown } from "lucide-react-native";
import { field } from "~/design/materials";
import { INHERITED_TRACKING_PX, fontFamily } from "~/design/typography";
import { accentText, paper, rgb, wash } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { Material } from "./Material";
import { Sheet } from "./Sheet";
import { Text } from "./Text";

/** `mb-2 block text-[0.78rem] font-semibold tracking-snugg text-paper/60`. */
export function FieldLabel({ children, optional, style }: { children: ReactNode; optional?: boolean; style?: StyleProp<TextStyle> }) {
  return (
    <Text variant="fieldLabel" style={[styles.label, style]}>
      {children}
      {optional ? (
        <Text variant="fieldLabel" weight={400} alpha={0.45}>
          {"  "}Optional
        </Text>
      ) : null}
    </Text>
  );
}

/** Label, control and guidance; an error marks the control and is read out first. */
export function Field({
  label,
  hint,
  example,
  error,
  optional,
  children,
  style,
}: {
  label?: string;
  hint?: ReactNode;
  example?: string;
  error?: string | null;
  optional?: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  return (
    <View style={style}>
      {label ? <FieldLabel optional={optional}>{label}</FieldLabel> : null}
      {children}
      {hint || example ? (
        <Text variant="fieldHint" style={styles.below}>
          {hint}
          {hint && example ? " " : null}
          {example ? (
            <Text variant="fieldHint" alpha={0.45}>
              e.g. {example}
            </Text>
          ) : null}
        </Text>
      ) : null}
      {error ? (
        <Text size={11.52} weight={500} leading={1.5} color={rgb(t, "--danger")} accessibilityRole="alert" style={styles.below}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export interface TextFieldProps extends Omit<TextInputProps, "style"> {
  /** Shows the danger edge. */
  invalid?: boolean;
  /** A writing area, at least 88px tall. */
  multiline?: boolean;
  minHeight?: number;
  /** An icon inside the box, before the text (the topic search). */
  leading?: ReactNode;
  textStyle?: StyleProp<TextStyle>;
  style?: StyleProp<ViewStyle>;
}

export const TextField = forwardRef<ComponentRef<typeof TextInput>, TextFieldProps>(function TextField(
  { invalid, multiline, minHeight, leading, textStyle, style, onFocus, onBlur, ...rest },
  ref,
) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  const spec = field(t, focused);
  return (
    <Material
      spec={{ ...spec, ...(invalid ? { borderColor: rgb(t, "--danger", 0.6) } : null) }}
      radius={16}
      style={[styles.box, multiline && { minHeight: minHeight ?? 88, alignItems: "flex-start" }, style]}
    >
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <TextInput
        ref={ref}
        multiline={multiline}
        placeholderTextColor={paper(t, 0.35)}
        selectionColor={rgb(t, "--accent")}
        cursorColor={rgb(t, "--accent")}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          { color: rgb(t, "--paper"), fontFamily: fontFamily("text", 400, false) },
          multiline && styles.multiline,
          leading ? { paddingLeft: 40 } : null,
          // The web's fields draw their own focus (`focus:outline-none`); the browser preview would add its outline.
          Platform.OS === "web" && styles.noOutline,
          textStyle,
        ]}
        {...rest}
      />
    </Material>
  );
});

export interface SelectOption {
  value: string;
  label: string;
}

/** A choice: the field shows the chosen option and opens the list on a tap. */
export function SelectField({
  value,
  options,
  onChange,
  label,
  placeholder,
  accessibilityLabel,
  textStyle,
  style,
  renderTrigger,
}: {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  /** The sheet's title. */
  label?: string;
  /** Shown when no option has this value. */
  placeholder?: string;
  accessibilityLabel?: string;
  textStyle?: StyleProp<TextStyle>;
  style?: StyleProp<ViewStyle>;
  /** What to tap, where the web draws a select other than a `.field` (a pill in the notification settings). */
  renderTrigger?: (shown: string, open: boolean) => ReactNode;
}) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const chosen = options.find((o) => o.value === value);
  const shown = chosen?.label ?? placeholder ?? "";
  return (
    <>
      <Pressable
        accessibilityRole="combobox"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityValue={{ text: shown }}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        style={style}
      >
        {renderTrigger ? (
          renderTrigger(shown, open)
        ) : (
          <Material spec={field(t, open)} radius={16} style={styles.box}>
            {/* A browser's select clips a long choice at its padding, with no ellipsis. */}
            <Text size={14} leading={20 / 14} numberOfLines={1} ellipsizeMode="clip" style={[styles.selectText, textStyle]}>
              {shown}
            </Text>
            {/* The web draws its own chevron in #888 on every theme. */}
            <ChevronDown size={16} color="#888888" strokeWidth={2} style={styles.chevron} />
          </Material>
        )}
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title={label ?? accessibilityLabel}>
        <View accessibilityRole="list">
          {options.map((o, i) => {
            const on = o.value === value;
            return (
              <Pressable
                key={o.value || `empty-${i}`}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
              >
                {({ pressed }) => (
                  <View style={[styles.option, i > 0 && { borderTopWidth: 1, borderTopColor: rgb(t, "--line") }, pressed && { backgroundColor: wash(t, 0.05) }]}>
                    <Text size={15} leading={1.5} weight={on ? 600 : 400} color={on ? accentText(t) : undefined} style={styles.flex}>
                      {o.label}
                    </Text>
                    {on ? <Check size={16} color={accentText(t)} strokeWidth={2.5} /> : null}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  label: { marginBottom: 8 },
  below: { marginTop: 4 },
  box: { minHeight: 44, flexDirection: "row", alignItems: "center" },
  leading: { position: "absolute", left: 14, top: 0, bottom: 0, justifyContent: "center" },
  // Form controls inherit the page's letter spacing (Tailwind's preflight), -0.24px.
  input: { flex: 1, minWidth: 0, fontSize: 14, lineHeight: 20, paddingHorizontal: 14, paddingVertical: 10, letterSpacing: INHERITED_TRACKING_PX },
  multiline: { lineHeight: 14 * 1.625, textAlignVertical: "top", minHeight: 86 },
  selectText: { flex: 1, minWidth: 0, paddingLeft: 14, paddingRight: 36, paddingVertical: 10 },
  chevron: { position: "absolute", right: 12 },
  option: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingHorizontal: 4, paddingVertical: 10, borderRadius: 12 },
  flex: { flex: 1, minWidth: 0 },
  noOutline: { outlineWidth: 0 },
});
