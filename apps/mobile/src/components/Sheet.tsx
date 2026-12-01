/*
 * The web's Modal (src/components/ui/modal.tsx) as it appears on a phone: a
 * sheet from the bottom with 28px top corners on the overlay glass, over a
 * dimmed, blurred scrim. An optional header (title, line, close button),
 * a scrolling body and a footer for the actions. It fades and rises in over
 * 200ms; tapping the scrim, the close button or Android's back closes it.
 */
import { useEffect, useEffectEvent, type ComponentRef, type ReactNode, type RefObject } from "react";
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { Easing, FadeIn, FadeOut, ReduceMotion, withTiming, type EntryExitAnimationFunction } from "react-native-reanimated";
import { X } from "lucide-react-native";
import { MOTION, type Bezier } from "@/lib/design/motion";
import { clearGlass, overlay, scrim } from "~/design/materials";
import { line, paper } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { Material } from "./Material";
import { Portal } from "./Portal";
import { Text } from "./Text";

const O = MOTION.overlay;
const curve = (e: Bezier | "linear") => (e === "linear" ? Easing.linear : Easing.bezier(e[0], e[1], e[2], e[3]));
const scrimIn = FadeIn.duration(O.scrim.duration).reduceMotion(ReduceMotion.Never);
const scrimOut = FadeOut.duration(O.scrim.duration).reduceMotion(ReduceMotion.Never);

/** Rises 16px from 98%; leaves 8px down. With reduced motion it only fades. */
function rise(reduced: boolean): EntryExitAnimationFunction {
  return () => {
    "worklet";
    const timing = { duration: O.modal.duration, easing: curve(O.modal.ease) };
    return reduced
      ? { initialValues: { opacity: 0 }, animations: { opacity: withTiming(1, timing) } }
      : {
          initialValues: { opacity: 0, transform: [{ translateY: O.modalFrom.y }, { scale: O.modalFrom.scale }] },
          animations: { opacity: withTiming(1, timing), transform: [{ translateY: withTiming(0, timing) }, { scale: withTiming(1, timing) }] },
        };
  };
}
function fall(reduced: boolean): EntryExitAnimationFunction {
  return () => {
    "worklet";
    const timing = { duration: O.modal.duration, easing: curve(O.modal.ease) };
    return reduced
      ? { initialValues: { opacity: 1 }, animations: { opacity: withTiming(0, timing) } }
      : {
          initialValues: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
          animations: { opacity: withTiming(0, timing), transform: [{ translateY: withTiming(8, timing) }, { scale: withTiming(O.modalFrom.scale, timing) }] },
        };
  };
}

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  /** Its name for screen readers when it draws its own heading. */
  accessibilityLabel?: string;
  footer?: ReactNode;
  children: ReactNode;
  /** Share of the screen it may take: 92%, or Daily Capture's 97%. */
  maxHeight?: number;
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
  /** Children of the body that stay at its top while it scrolls, by index. */
  stickyHeaderIndices?: number[];
}

export function Sheet({ open, ...rest }: SheetProps) {
  if (!open) return null;
  return (
    <Portal>
      <SheetView {...rest} />
    </Portal>
  );
}

function SheetView({ onClose, title, description, accessibilityLabel, footer, children, maxHeight = 0.92, scrollRef, stickyHeaderIndices }: Omit<SheetProps, "open">) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const edge = line(t);

  // Subscribed once, when it opens: Android's back goes to the newest sheet first,
  // so a sheet opened over another one closes before it.
  const back = useEffectEvent(() => onClose());
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, []);

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View entering={scrimIn} exiting={scrimOut} style={StyleSheet.absoluteFill}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill}>
          <Material spec={scrim(t, 0.45, 12)} style={StyleSheet.absoluteFill} />
        </Pressable>
      </Animated.View>
      <View style={styles.column} pointerEvents="box-none">
        <Animated.View
          entering={rise(t.reducedMotion)}
          exiting={fall(t.reducedMotion)}
          style={[styles.shrink, { maxHeight: Math.min(height * maxHeight, height - insets.top) }]}
          accessibilityLabel={accessibilityLabel ?? title}
        >
          <Material spec={overlay(t, true)} radius={{ topLeft: 28, topRight: 28 }} style={styles.panel}>
            {title || description ? (
              <View style={[styles.header, { borderBottomColor: edge }]}>
                <View style={styles.headText}>
                  {title ? (
                    <Text variant="dialogTitle" accessibilityRole="header">
                      {title}
                    </Text>
                  ) : null}
                  {description ? (
                    <Text variant="dialogDescription" style={styles.description}>
                      {description}
                    </Text>
                  ) : null}
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose}>
                  {({ pressed }) => (
                    <Material spec={clearGlass(t, { inShell: true, bordered: true, lit: pressed })} radius={22} style={styles.close}>
                      <X size={16} color={pressed ? paper(t) : paper(t, 0.6)} strokeWidth={2} />
                    </Material>
                  )}
                </Pressable>
              </View>
            ) : null}
            {/* The keyboard: iOS insets the body and scrolls the field being typed in into view;
                Android shrinks the window, and the sheet with it, and scrolls to the field itself. */}
            <ScrollView
              ref={scrollRef}
              style={styles.body}
              contentContainerStyle={styles.bodyContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
              automaticallyAdjustKeyboardInsets
              stickyHeaderIndices={stickyHeaderIndices}
              showsVerticalScrollIndicator={false}
            >
              {children}
            </ScrollView>
            {footer ? <View style={[styles.footer, { borderTopColor: edge, paddingBottom: Math.max(14, insets.bottom) }]}>{footer}</View> : null}
          </Material>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1, justifyContent: "flex-end" },
  shrink: { flexShrink: 1 },
  panel: { flexShrink: 1 },
  header: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 16, borderBottomWidth: 1, paddingHorizontal: 20, paddingVertical: 16 },
  headText: { flexShrink: 1, minWidth: 0 },
  description: { marginTop: 2 },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  body: { flexGrow: 0, flexShrink: 1 },
  bodyContent: { paddingHorizontal: 16, paddingVertical: 16 },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 8, borderTopWidth: 1, paddingHorizontal: 16, paddingTop: 14 },
});
