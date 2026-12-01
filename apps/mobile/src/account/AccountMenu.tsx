/*
 * Who is signed in, whether it's synced, and the way out (the web's
 * AccountMenu panel, components/account/account-menu.tsx, as a phone shows
 * it): a card 8px from the screen's edges, over a dimmed, lightly blurred
 * scrim. The name and email, the sync status in the shared wording
 * (lib/account/sync-label.ts) with Retry when it's stuck, and the links.
 */
import { useEffect, useEffectEvent, type ComponentType } from "react";
import { BackHandler, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { Easing, FadeIn, FadeOut, ReduceMotion, withTiming, type EntryExitAnimationFunction } from "react-native-reanimated";
import { Check, CloudOff, FlaskConical, HardDrive, LogOut, RefreshCw, Settings, ShieldCheck, TriangleAlert, UserRound, type LucideProps } from "lucide-react-native";
import { describeSync, type SyncIcon } from "@/lib/account/sync-label";
import { useChronicle } from "@/lib/store";
import { Avatar } from "~/components/Avatar";
import { Material } from "~/components/Material";
import { Portal } from "~/components/Portal";
import { Spinner } from "~/components/Spinner";
import { Text } from "~/components/Text";
import { overlay, scrim } from "~/design/materials";
import { accentText, line, paper, rgb, wash } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { useAccount, useSyncStatus } from "./AccountSession";

const ICONS: Record<SyncIcon, ComponentType<LucideProps>> = { Check, CloudOff, FlaskConical, HardDrive, RefreshCw, ShieldCheck, TriangleAlert };
const EASE = Easing.bezier(0.22, 1, 0.36, 1);
const scrimIn = FadeIn.duration(150).reduceMotion(ReduceMotion.Never);
const scrimOut = FadeOut.duration(150).reduceMotion(ReduceMotion.Never);

/** Rises 10px from 98%, and leaves 6px down; with reduced motion it only fades. */
function rise(reduced: boolean): EntryExitAnimationFunction {
  return () => {
    "worklet";
    const timing = { duration: 200, easing: EASE };
    return reduced
      ? { initialValues: { opacity: 0 }, animations: { opacity: withTiming(1, timing) } }
      : {
          initialValues: { opacity: 0, transform: [{ translateY: 10 }, { scale: 0.98 }] },
          animations: { opacity: withTiming(1, timing), transform: [{ translateY: withTiming(0, timing) }, { scale: withTiming(1, timing) }] },
        };
  };
}
function fall(reduced: boolean): EntryExitAnimationFunction {
  return () => {
    "worklet";
    const timing = { duration: 200, easing: EASE };
    return reduced
      ? { initialValues: { opacity: 1 }, animations: { opacity: withTiming(0, timing) } }
      : {
          initialValues: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
          animations: { opacity: withTiming(0, timing), transform: [{ translateY: withTiming(6, timing) }, { scale: withTiming(0.98, timing) }] },
        };
  };
}

/** `flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm text-paper/75`, its icon at /45. */
function MenuItem({ icon: Icon, label, onPress }: { icon: ComponentType<LucideProps>; label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      {({ pressed }) => (
        <View style={[styles.item, pressed && { backgroundColor: wash(t, 0.05) }]}>
          <Icon size={16} color={paper(t, 0.45)} strokeWidth={2} />
          <Text size={14} leading={20 / 14} color={pressed ? rgb(t, "--paper") : paper(t, 0.75)}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export function AccountMenu({ open, onClose, onNavigate }: { open: boolean; onClose: () => void; onNavigate: (href: string) => void }) {
  if (!open) return null;
  return (
    <Portal>
      <AccountPanel onClose={onClose} onNavigate={onNavigate} />
    </Portal>
  );
}

function AccountPanel({ onClose, onNavigate }: { onClose: () => void; onNavigate: (href: string) => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { user, mode, syncNow, signOut } = useAccount();
  const { sync } = useSyncStatus();
  const profileName = useChronicle((s) => s.profile.name);
  const name = profileName || user?.name || "Your account";
  const status = describeSync(sync, mode);
  const StatusIcon = ICONS[status.icon];
  const statusColour = status.tone === "warn" ? rgb(t, "--danger") : accentText(t);
  const back = useEffectEvent(() => onClose());
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, []);
  const go = (href: string) => {
    onClose();
    onNavigate(href);
  };

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View entering={scrimIn} exiting={scrimOut} style={StyleSheet.absoluteFill}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill}>
          {/* `bg-scrim/40 backdrop-blur-sm` */}
          <Material spec={scrim(t, 0.4, 4)} style={StyleSheet.absoluteFill} />
        </Pressable>
      </Animated.View>
      <Animated.View
        entering={rise(t.reducedMotion)}
        exiting={fall(t.reducedMotion)}
        style={[styles.position, { bottom: Math.max(8, insets.bottom) }]}
        accessibilityLabel="Account"
      >
        <Material spec={overlay(t, false)} radius={28} style={styles.panel}>
          <View style={[styles.head, { borderBottomColor: line(t) }]}>
            <Avatar name={name} size="lg" />
            <View style={styles.flex}>
              <Text size={14} weight={600} leading={20 / 14} numberOfLines={1}>
                {name}
              </Text>
              <Text size={12} leading={16 / 12} alpha={0.5} numberOfLines={1}>
                {mode === "cloud" ? user?.email : mode === "demo" ? "Demo: a made-up sample account" : "Saved on this device"}
              </Text>
            </View>
          </View>

          <View style={styles.statusWrap}>
            <View style={[styles.status, { backgroundColor: wash(t, 0.04) }]} accessibilityLiveRegion="polite">
              <View style={styles.statusIcon}>{status.spin ? <Spinner size={16} color={statusColour} /> : <StatusIcon size={16} color={statusColour} strokeWidth={2} />}</View>
              <View style={styles.flex}>
                <Text size={14} weight={500} leading={20 / 14}>
                  {status.label}
                </Text>
                <Text size={12} leading={1.625} alpha={0.55} style={styles.mt2}>
                  {status.detail}
                </Text>
              </View>
              {mode === "cloud" && (status.tone === "warn" || status.tone === "muted") ? (
                <Text size={12} weight={600} leading={16 / 12} color={accentText(t)} accessibilityRole="button" onPress={syncNow}>
                  Retry
                </Text>
              ) : null}
            </View>
          </View>

          <View style={[styles.nav, { borderTopColor: line(t) }]}>
            <MenuItem icon={UserRound} label="Profile & exam" onPress={() => go("/settings#profile")} />
            <MenuItem icon={Settings} label="Settings" onPress={() => go("/settings")} />
            {mode === "cloud" ? (
              <MenuItem
                icon={LogOut}
                label="Sign out"
                onPress={() => {
                  // Close first: signing out may need to ask about unsynced changes.
                  onClose();
                  void signOut();
                }}
              />
            ) : null}
          </View>
        </Material>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  mt2: { marginTop: 2 },
  position: { position: "absolute", left: 8, right: 8 },
  panel: { overflow: "hidden" },
  head: { flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, paddingHorizontal: 16, paddingVertical: 16 },
  statusWrap: { paddingHorizontal: 16, paddingVertical: 14 },
  status: { flexDirection: "row", alignItems: "flex-start", gap: 10, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 12 },
  statusIcon: { marginTop: 2 },
  nav: { borderTopWidth: 1, padding: 8 },
  item: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 10 },
});
