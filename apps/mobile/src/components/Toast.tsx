/*
 * Toasts (src/components/ui/toast.tsx): a short note that something worked,
 * didn't, or can be taken back ("Read the newspaper: done for today ·
 * Undo"). Above the dock, at most three, each on the overlay glass with a
 * tone mark, a title, an optional line, an optional action and a close
 * button. They spring in, fade out, and go by themselves after 4.5 seconds
 * (errors 7). Screen readers hear each once, errors at once.
 *
 *   const toast = useToast();
 *   toast({ title: "Saved", tone: "success" });
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type EntryExitAnimationFunction,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { Info, TriangleAlert, X } from "lucide-react-native";
import { MOTION, type Bezier } from "@/lib/design/motion";
import { overlay, selectedChip } from "~/design/materials";
import { accentText, paper, rgb } from "~/design/tokens";
import { useDockSpace } from "~/shell/dockSpace";
import { useTheme } from "~/theme/ThemeProvider";
import { Material } from "./Material";
import { Text } from "./Text";

export type ToastTone = "success" | "info" | "error";

export interface ToastOptions {
  title: string;
  description?: string;
  tone?: ToastTone;
  /** A way to take it back or follow up: "Undo", "Open". */
  action?: { label: string; onPress: () => void };
  /** Milliseconds on screen. Errors stay longer. */
  duration?: number;
}

interface ToastItem extends ToastOptions {
  id: number;
}

type ToastFn = (options: ToastOptions) => void;

const ToastContext = createContext<ToastFn | null>(null);
const MAX_VISIBLE = 3;

const O = MOTION.overlay;
const curve = (e: Bezier | "linear") => (e === "linear" ? Easing.linear : Easing.bezier(e[0], e[1], e[2], e[3]));
const springIn = { stiffness: O.toastEnter.stiffness, damping: O.toastEnter.damping };

/** Springs up from 16px below at 97%; with reduced motion it only fades, as Framer's `reducedMotion="user"` does. */
function enteringFor(reduced: boolean): EntryExitAnimationFunction {
  return () => {
    "worklet";
    return reduced
      ? { initialValues: { opacity: 0 }, animations: { opacity: withTiming(1, { duration: O.toastExit.duration }) } }
      : {
          initialValues: { opacity: 0, transform: [{ translateY: O.toastFrom.y }, { scale: O.toastFrom.scale }] },
          animations: {
            opacity: withSpring(1, springIn),
            transform: [{ translateY: withSpring(0, springIn) }, { scale: withSpring(1, springIn) }],
          },
        };
  };
}

function exitingFor(reduced: boolean): EntryExitAnimationFunction {
  return () => {
    "worklet";
    const timing = { duration: O.toastExit.duration, easing: curve(O.toastExit.ease) };
    return reduced
      ? { initialValues: { opacity: 1 }, animations: { opacity: withTiming(0, timing) } }
      : {
          initialValues: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
          animations: {
            opacity: withTiming(0, timing),
            transform: [{ translateY: withTiming(O.toastTo.y, timing) }, { scale: withTiming(O.toastTo.scale, timing) }],
          },
        };
  };
}

const AnimatedPath = Animated.createAnimatedComponent(Path);
/** The tick's length on Lucide's 24-unit grid: two strokes of 6.4 and 13.4. */
const TICK_LENGTH = 20;

/** The success tick, drawn in after 80ms over 320ms. */
function Tick({ colour, reduced }: { colour: string; reduced: boolean }) {
  const drawn = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!reduced) drawn.set(withDelay(80, withTiming(1, { duration: 320, easing: curve([0.22, 1, 0.36, 1]) })));
  }, [drawn, reduced]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: TICK_LENGTH * (1 - drawn.get()) }));
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <AnimatedPath
        d="M5 12.5l4.5 4.5L19 7.5"
        stroke={colour}
        strokeWidth={2.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={TICK_LENGTH}
        animatedProps={props}
      />
    </Svg>
  );
}

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: () => void }) {
  const t = useTheme();
  const tone = item.tone ?? "success";
  const duration = item.duration ?? (tone === "error" ? 7000 : 4500);
  const colour = tone === "success" ? rgb(t, "--positive") : tone === "error" ? rgb(t, "--danger") : accentText(t);
  const wash = tone === "success" ? rgb(t, "--positive", 0.15) : tone === "error" ? rgb(t, "--danger", 0.15) : rgb(t, "--accent", 0.15);

  useEffect(() => {
    const id = setTimeout(onDismiss, duration);
    return () => clearTimeout(id);
  }, [duration, onDismiss]);

  useEffect(() => {
    const words = item.description ? `${item.title}. ${item.description}` : item.title;
    // React Native Web, the browser preview, has only the plain announcement.
    if (typeof AccessibilityInfo.announceForAccessibilityWithOptions === "function") {
      AccessibilityInfo.announceForAccessibilityWithOptions(words, { queue: tone !== "error" });
    } else AccessibilityInfo.announceForAccessibility?.(words);
  }, [item.title, item.description, tone]);

  return (
    <Animated.View entering={enteringFor(t.reducedMotion)} exiting={exitingFor(t.reducedMotion)} style={styles.cardWrap}>
      <Material spec={overlay(t, false)} radius={20} style={styles.card} accessibilityRole={tone === "error" ? "alert" : "summary"}>
        <View style={[styles.mark, { backgroundColor: wash }]}>
          {tone === "success" ? (
            <Tick colour={colour} reduced={t.reducedMotion} />
          ) : tone === "error" ? (
            <TriangleAlert size={16} color={colour} strokeWidth={2} />
          ) : (
            <Info size={16} color={colour} strokeWidth={2} />
          )}
        </View>
        <View style={styles.body}>
          <Text variant="toastTitle">{item.title}</Text>
          {item.description ? (
            <Text variant="toastBody" style={styles.description}>
              {item.description}
            </Text>
          ) : null}
        </View>
        {item.action ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={item.action.label}
            onPress={() => {
              item.action?.onPress();
              onDismiss();
            }}
            style={styles.actionWrap}
          >
            <Material spec={selectedChip(t)} radius={999} style={styles.action}>
              <Text size={12.16} weight={600} leading={1.5} color={accentText(t)}>
                {item.action.label}
              </Text>
            </Material>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss this message" onPress={onDismiss} hitSlop={8} style={styles.close}>
          <X size={14} color={paper(t, 0.5)} strokeWidth={2} />
        </Pressable>
      </Material>
    </Animated.View>
  );
}

function ToastHost({ items, dismiss }: { items: ToastItem[]; dismiss: (id: number) => void }) {
  const dockSpace = useDockSpace();
  return (
    <View pointerEvents="box-none" style={[styles.host, { bottom: dockSpace + 12 }]}>
      {items.map((item) => (
        <ToastCard key={item.id} item={item} onDismiss={() => dismiss(item.id)} />
      ))}
    </View>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(1);
  const dismiss = useCallback((id: number) => setItems((list) => list.filter((x) => x.id !== id)), []);
  const toast = useCallback<ToastFn>((options) => {
    const id = next.current++;
    setItems((list) => [...list.filter((x) => x.title !== options.title), { ...options, id }].slice(-MAX_VISIBLE));
  }, []);
  const value = useMemo(() => toast, [toast]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastHost items={items} dismiss={dismiss} />
    </ToastContext.Provider>
  );
}

/** Shows a toast. Must be used inside a ToastProvider. */
export function useToast(): ToastFn {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside a <ToastProvider>");
  return ctx;
}

const styles = StyleSheet.create({
  host: { position: "absolute", left: 0, right: 0, alignItems: "center", gap: 8, paddingHorizontal: 12, zIndex: 75 },
  cardWrap: { width: "100%", maxWidth: 384 },
  card: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  mark: { marginTop: 2, width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  body: { flex: 1, minWidth: 0, paddingTop: 2 },
  description: { marginTop: 2 },
  actionWrap: { marginTop: 2, flexShrink: 0 },
  action: { paddingHorizontal: 12, paddingVertical: 4 },
  close: { marginRight: -4, width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
});
