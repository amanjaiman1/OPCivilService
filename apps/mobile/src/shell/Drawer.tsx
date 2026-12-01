/*
 * The phone's navigation drawer (src/components/layout/sidebar.tsx, the
 * `drawer` variant): the brand, search, every section in lib/nav-spec.ts
 * with the current page highlighted and Revision's due count, then the exam
 * countdown and the profile. It slides in on the web's spring over a dimmed,
 * lightly blurred scrim; tapping the scrim or Android's back button closes it.
 */
import { useEffect, useRef, type ComponentRef } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeIn, FadeOut, ReduceMotion, SlideInLeft, SlideOutLeft } from "react-native-reanimated";
import { CalendarClock, Palette, Search } from "lucide-react-native";
import { MOTION } from "@/lib/design/motion";
import { isActivePath, navGroupSpecs, type NavSpecGroup, type NavSpecItem } from "@/lib/nav-spec";
import type { ExamCountdown } from "@/lib/shell-figures";
import { Avatar } from "~/components/Avatar";
import { IconButton } from "~/components/Button";
import { Logo } from "~/components/Logo";
import { Material } from "~/components/Material";
import { Progress } from "~/components/Progress";
import { Text } from "~/components/Text";
import { useGateScroll } from "~/dev/gate";
import { accentFill, drawerSurface, field, innerPanel, navActive, panel, scrim } from "~/design/materials";
import { accentText, line, paper, v } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { NAV_ICONS } from "./navIcons";

export const DRAWER_WIDTH = 280;

const SPRING = MOTION.shell.drawer;
const slideIn = SlideInLeft.springify().stiffness(SPRING.stiffness).damping(SPRING.damping);
const slideOut = SlideOutLeft.springify().stiffness(SPRING.stiffness).damping(SPRING.damping);
// Under reduced motion the web keeps fades and drops movement; so does this.
const fadeIn = FadeIn.duration(MOTION.shell.drawerScrim.duration).reduceMotion(ReduceMotion.Never);
const fadeOut = FadeOut.duration(MOTION.shell.drawerScrim.duration).reduceMotion(ReduceMotion.Never);

function NavRow({ item, active, due, onPress }: { item: NavSpecItem; active: boolean; due?: number; onPress: () => void }) {
  const t = useTheme();
  const Icon = NAV_ICONS[item.icon];
  const count = due ? (due > 99 ? "99+" : String(due)) : null;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={count ? `${item.label}, ${count} due` : item.label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
    >
      {({ pressed }) => (
        <Material spec={active ? navActive(t) : { backgroundColor: pressed ? v(t, "--nav-hover") : "transparent" }} radius={16} style={styles.row}>
          <Icon size={16.8} color={active ? accentText(t) : pressed ? paper(t) : paper(t, 0.55)} strokeWidth={active ? 2.1 : 1.85} />
          <Text
            size={13.44}
            leading={1.5}
            weight={active ? 600 : 500}
            color={active ? v(t, "--nav-active-fg") : pressed ? paper(t) : paper(t, 0.7)}
            numberOfLines={1}
            style={styles.label}
          >
            {item.label}
          </Text>
          {count ? (
            <Material spec={accentFill(t)} radius={10} style={styles.badge}>
              <Text size={9.92} weight={600} leading={1} tone="accentFg" tabular>
                {count}
              </Text>
            </Material>
          ) : null}
        </Material>
      )}
    </Pressable>
  );
}

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  pathname: string;
  onNavigate: (href: string) => void;
  onOpenSearch?: () => void;
  onOpenAppearance?: () => void;
  name: string;
  /** "UPSC CSE 2027"; the drawer writes it without "UPSC ", as the web does. */
  targetExam: string;
  countdown: ExamCountdown | null;
  revisionsDue: number;
  /** The sections the account may open: all of them today. */
  groups?: readonly NavSpecGroup[];
}

export function Drawer({
  open,
  onClose,
  pathname,
  onNavigate,
  onOpenSearch,
  onOpenAppearance,
  name,
  targetExam,
  countdown,
  revisionsDue,
  groups = navGroupSpecs,
}: DrawerProps) {
  const t = useTheme();
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  useGateScroll("drawer", list);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [open, onClose]);

  if (!open) return null;

  return (
    <>
      <Animated.View entering={fadeIn} exiting={fadeOut} style={StyleSheet.absoluteFill}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={onClose} style={StyleSheet.absoluteFill}>
          <Material spec={scrim(t, 0.5, 2)} style={StyleSheet.absoluteFill} />
        </Pressable>
      </Animated.View>

      <Animated.View entering={slideIn} exiting={slideOut} style={styles.panel} accessibilityViewIsModal>
        <Material spec={drawerSurface(t)} style={[styles.surface, { paddingTop: insets.top }]} accessibilityLabel="Navigation">
          <View style={styles.brand}>
            <Pressable accessibilityRole="link" accessibilityLabel="DoOrDie, Home" onPress={() => onNavigate("/dashboard")} style={styles.brandLink}>
              <Material spec={panel(t, "soft")} radius={20} style={styles.logoTile}>
                <Logo size={24} />
              </Material>
              <View style={styles.shrink}>
                <Text face="brand" weight={700} size={16.8} trackingEm={-0.03} leading={1.25} numberOfLines={1}>
                  DoOrDie
                </Text>
                <Text size={11.2} alpha={0.55} leading={1.25} numberOfLines={1}>
                  Prep, documented
                </Text>
              </View>
            </Pressable>
          </View>

          <View style={styles.searchWrap}>
            <Pressable accessibilityRole="button" accessibilityLabel="Search pages" onPress={onOpenSearch}>
              <Material spec={field(t)} radius={16} style={styles.search}>
                <Search size={16} color={paper(t, 0.6)} strokeWidth={2} />
                <Text size={14} leading={20 / 14} alpha={0.6}>
                  Search pages…
                </Text>
              </Material>
            </Pressable>
          </View>

          <View style={styles.flex}>
            <ScrollView ref={list} contentContainerStyle={styles.nav} showsVerticalScrollIndicator={false}>
              {groups.map((group) => (
                <View key={group.label}>
                  <Text size={11.52} weight={500} alpha={0.55} leading={1.5} style={styles.groupLabel}>
                    {group.label}
                  </Text>
                  <View style={styles.items}>
                    {group.items.map((item) => (
                      <NavRow
                        key={item.href}
                        item={item}
                        active={isActivePath(pathname, item.href)}
                        due={item.href === "/revision" ? revisionsDue : undefined}
                        onPress={() => onNavigate(item.href)}
                      />
                    ))}
                  </View>
                </View>
              ))}
            </ScrollView>
            {/* `mask-fade-b`: the list fades out over its last fifth. */}
            <View pointerEvents="none" style={[styles.fade, { backgroundImage: `linear-gradient(to bottom, transparent, ${v(t, "--drawer-bg")})` } as ViewStyle]} />
          </View>

          <View style={[styles.footer, { borderTopColor: line(t), paddingBottom: 12 + insets.bottom }]}>
            {countdown ? (
              <Material spec={innerPanel(t)} radius={16} style={styles.countdown}>
                <View style={styles.countRow}>
                  <CalendarClock size={14} color={accentText(t)} strokeWidth={2} />
                  <Text size={11.52} alpha={0.65} numberOfLines={1} style={styles.shrink}>
                    <Text size={11.52} weight={600} tabular>
                      {Math.max(0, countdown.daysLeft)}
                    </Text>{" "}
                    days to {targetExam.replace("UPSC ", "")}
                  </Text>
                </View>
                <Progress value={countdown.elapsed} height={4} label="How much of your preparation time has passed" style={styles.progress} />
              </Material>
            ) : null}
            <View style={styles.profile}>
              <Pressable accessibilityRole="link" accessibilityLabel={`${name || "Your profile"}, profile and exam`} onPress={() => onNavigate("/settings#profile")} style={styles.profileLink}>
                <Avatar name={name || "You"} size="md" />
                <View style={styles.shrink}>
                  <Text size={14} weight={600} numberOfLines={1}>
                    {name || "Your profile"}
                  </Text>
                  <Text size={11.2} alpha={0.55} numberOfLines={1}>
                    Profile and exam
                  </Text>
                </View>
              </Pressable>
              <IconButton label="Appearance" icon={Palette} iconSize={16} inShell onPress={onOpenAppearance} />
            </View>
          </View>
        </Material>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  panel: { position: "absolute", top: 0, bottom: 0, left: 0, width: DRAWER_WIDTH },
  surface: { flex: 1 },
  brand: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12 },
  brandLink: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, minWidth: 0 },
  logoTile: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  shrink: { flexShrink: 1, minWidth: 0 },
  searchWrap: { paddingHorizontal: 16, paddingBottom: 8 },
  search: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  flex: { flex: 1 },
  nav: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 24, gap: 20 },
  groupLabel: { paddingHorizontal: 12, paddingBottom: 6 },
  items: { gap: 2 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 8.8 },
  label: { flex: 1, minWidth: 0 },
  badge: { height: 20, minWidth: 20, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
  fade: { position: "absolute", left: 0, right: 0, bottom: 0, height: "20%" },
  footer: { borderTopWidth: 1, padding: 12, gap: 8 },
  countdown: { paddingHorizontal: 14, paddingVertical: 12 },
  countRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  progress: { marginTop: 8 },
  profile: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4, paddingTop: 4 },
  profileLink: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, padding: 4, borderRadius: 20, minWidth: 0 },
});
