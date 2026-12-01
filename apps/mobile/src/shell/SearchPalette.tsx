/*
 * Search (the web's CommandPalette, components/layout/command-palette.tsx),
 * as a phone shows it: a card 12% down the screen over a dimmed, blurred
 * scrim, with the search box, the pages that match and the feature tour,
 * and the keyboard hints the web shows on every screen. The entries and how
 * a search matches them are shared with the web (lib/palette.ts).
 *
 * The first match is highlighted, as on the web, and the keyboard's Go
 * opens it, as Enter does there. A tap highlights the row it lands on
 * first, as a tap's hover does in a phone's browser.
 *
 * Heights are the web's share of the screen (`pt-[12vh]`, `max-h-[52vh]`),
 * taken of the area between the status bar and the home indicator, which
 * is what a phone's browser gives a page.
 *
 * The search row is drawn as a phone's browser lays it out. The box is at
 * least as wide as a browser draws a text input (20 characters of Poppins
 * at 15.2px: 294px), which on a 390px phone leaves the magnifier before it
 * no width at all and pushes the ESC key against the card's edge, where it
 * is cut. So no magnifier shows, the box starts 12px in (the gap after
 * the squeezed icon), and ESC is cut, as on the web (see the parity
 * register).
 */
import { useEffect, useEffectEvent, useMemo, useState, type ComponentType } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeIn, FadeOut, ReduceMotion } from "react-native-reanimated";
import { ArrowDown, ArrowUp, Compass, CornerDownLeft, type LucideProps } from "lucide-react-native";
import { resolveFeatureAccess } from "@/lib/features";
import { paletteResults, type PaletteEntry } from "@/lib/palette";
import { Material } from "~/components/Material";
import { popIn, popOut } from "~/components/overlayMotion";
import { Portal } from "~/components/Portal";
import { Text } from "~/components/Text";
import { accentFill, overlay, scrim } from "~/design/materials";
import { INHERITED_TRACKING_PX, fontFamily } from "~/design/typography";
import { accentText, line, paper, rgb, v, wash } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { NAV_ICONS } from "./navIcons";

const scrimIn = FadeIn.duration(150).reduceMotion(ReduceMotion.Never);
const scrimOut = FadeOut.duration(150).reduceMotion(ReduceMotion.Never);
const INPUT_MIN_WIDTH = 294;

/** The navigation's icons, and the tour's compass. */
const ICONS: Record<PaletteEntry["icon"], ComponentType<LucideProps>> = { ...NAV_ICONS, Compass };

export function SearchPalette(props: { open: boolean; onClose: () => void; onNavigate: (href: string) => void; onTour?: () => void; accountId: string | null }) {
  if (!props.open) return null;
  return (
    <Portal>
      <Palette {...props} />
    </Portal>
  );
}

function Row({ entry, active, onPressIn, onPress }: { entry: PaletteEntry; active: boolean; onPressIn: () => void; onPress: () => void }) {
  const t = useTheme();
  const Icon = ICONS[entry.icon];
  return (
    <Pressable accessibilityRole={entry.href ? "link" : "button"} accessibilityLabel={entry.label} accessibilityHint={entry.short} onPressIn={onPressIn} onPress={onPress}>
      <View style={[styles.row, active && { backgroundColor: v(t, "--nav-active"), boxShadow: `inset 0 0 0 1px ${v(t, "--nav-active-ring")}` }]}>
        {active ? (
          <Material spec={accentFill(t)} radius={16} style={styles.tile}>
            <Icon size={16} color={rgb(t, "--accent-fg")} strokeWidth={2} />
          </Material>
        ) : (
          <View style={[styles.tile, { backgroundColor: rgb(t, "--accent", 0.1) }]}>
            <Icon size={16} color={accentText(t)} strokeWidth={2} />
          </View>
        )}
        <View style={styles.flex}>
          <Text size={14} weight={500} leading={20 / 14} numberOfLines={1}>
            {entry.label}
          </Text>
          <Text size={12} leading={16 / 12} alpha={0.4} numberOfLines={1}>
            {entry.short}
          </Text>
        </View>
        {active ? <CornerDownLeft size={16} color={paper(t, 0.4)} strokeWidth={2} /> : null}
      </View>
    </Pressable>
  );
}

function Palette({ onClose, onNavigate, onTour, accountId }: { onClose: () => void; onNavigate: (href: string) => void; onTour?: () => void; accountId: string | null }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const access = useMemo(() => resolveFeatureAccess({ accountId }), [accountId]);
  const results = useMemo(() => paletteResults(query, access), [query, access]);
  const page = height - insets.top - insets.bottom;
  const hint = paper(t, 0.35);

  const back = useEffectEvent(() => onClose());
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, []);

  const go = (entry: PaletteEntry) => {
    onClose();
    if (entry.href) onNavigate(entry.href);
    else onTour?.();
  };

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View entering={scrimIn} exiting={scrimOut} style={StyleSheet.absoluteFill}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill}>
          <Material spec={scrim(t, 0.45, 12)} style={StyleSheet.absoluteFill} />
        </Pressable>
      </Animated.View>
      <View pointerEvents="box-none" style={[styles.column, { paddingTop: insets.top + page * 0.12 }]}>
        <Animated.View
          entering={popIn(t.reducedMotion, { y: -8, scale: 0.97 }, 180)}
          exiting={popOut(t.reducedMotion, { y: -4, scale: 0.98 }, 180)}
          style={styles.width}
          accessibilityLabel="Search"
        >
          <Material spec={overlay(t, true)} radius={28} style={styles.card}>
            <View style={[styles.head, { borderBottomColor: line(t) }]}>
              <TextInput
                value={query}
                onChangeText={(q) => {
                  setQuery(q);
                  setActive(0);
                }}
                autoFocus
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="go"
                onSubmitEditing={() => {
                  const entry = results[active];
                  if (entry) go(entry);
                }}
                placeholder="Search pages: journal, mocks, sleep…"
                placeholderTextColor={paper(t, 0.35)}
                accessibilityLabel="Search pages"
                selectionColor={rgb(t, "--accent")}
                maxFontSizeMultiplier={1.8}
                style={[styles.input, { color: rgb(t, "--paper"), fontFamily: fontFamily("text", 400, false) }]}
              />
              <View style={[styles.kbd, { borderColor: line(t), backgroundColor: wash(t, 0.04) }]}>
                <Text size={9.6} weight={600} leading={1.5} alpha={0.45}>
                  ESC
                </Text>
              </View>
            </View>

            <ScrollView
              style={{ maxHeight: page * 0.52 }}
              contentContainerStyle={styles.list}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              showsVerticalScrollIndicator={false}
            >
              {results.length === 0 ? (
                <Text size={14} leading={20 / 14} alpha={0.4} style={styles.none}>
                  No modules match “{query}”.
                </Text>
              ) : (
                results.map((entry, i) => <Row key={entry.key} entry={entry} active={i === active} onPressIn={() => setActive(i)} onPress={() => go(entry)} />)
              )}
            </ScrollView>

            <View style={[styles.foot, { borderTopColor: line(t) }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              <View style={styles.hint}>
                <ArrowUp size={12} color={hint} strokeWidth={2} />
                <ArrowDown size={12} color={hint} strokeWidth={2} />
                <Text size={10.4} leading={1.5} color={hint}>
                  navigate
                </Text>
              </View>
              <View style={styles.hint}>
                <CornerDownLeft size={12} color={hint} strokeWidth={2} />
                <Text size={10.4} leading={1.5} color={hint}>
                  open
                </Text>
              </View>
              <Text size={10.4} leading={1.5} weight={600} face="brand" color={hint} style={styles.brand}>
                DoOrDie
              </Text>
            </View>
          </Material>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  column: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", paddingHorizontal: 16 },
  width: { width: "100%", maxWidth: 576 },
  card: { overflow: "hidden" },
  head: { flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, paddingHorizontal: 16 },
  input: { flex: 1, minWidth: INPUT_MIN_WIDTH, height: 56, marginLeft: 12, fontSize: 15.2, padding: 0, letterSpacing: INHERITED_TRACKING_PX, outlineWidth: 0 },
  kbd: { flexShrink: 0, borderWidth: 1, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  list: { padding: 8 },
  none: { paddingHorizontal: 12, paddingVertical: 32, textAlign: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 10 },
  tile: { width: 36, height: 36, borderRadius: 16, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  foot: { flexDirection: "row", alignItems: "center", gap: 16, borderTopWidth: 1, paddingHorizontal: 16, paddingVertical: 10 },
  hint: { flexDirection: "row", alignItems: "center", gap: 4 },
  brand: { marginLeft: "auto" },
});
