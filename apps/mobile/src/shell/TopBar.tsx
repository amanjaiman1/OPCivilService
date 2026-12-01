/*
 * The bar above every page on a phone (src/components/layout/topbar.tsx):
 * the menu; the logo while signed out; then the page's entry guide, search,
 * the tour, notifications and the account, on the shell's frosted glass.
 * The days-left chip shows from 768px, so it belongs to the tablet layout.
 */
import { Pressable, StyleSheet, View, useWindowDimensions, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Bell, CircleHelp, Compass, Menu, Search } from "lucide-react-native";
import { Avatar } from "~/components/Avatar";
import { IconButton } from "~/components/Button";
import { Logo } from "~/components/Logo";
import { Material } from "~/components/Material";
import { Text } from "~/components/Text";
import { accentFill, clearGlass, shellGlass } from "~/design/materials";
import { rgb, wash } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";

/** The bar's height and the space above it (`h-14`, `pt-3`). */
export const TOP_BAR_HEIGHT = 56;
export const TOP_BAR_GAP = 12;

export type SyncTone = "ok" | "busy" | "muted" | "warn";

export interface TopBarProps {
  onOpenMenu: () => void;
  onHome?: () => void;
  onOpenSearch?: () => void;
  onOpenGuide?: () => void;
  onOpenTour?: () => void;
  onOpenNotifications?: () => void;
  onOpenAccount?: () => void;
  /** The page's entry guide, where it has one ("Record a day" on Home). */
  guideTitle?: string;
  /** Without an account (the local or demo app), the logo shows beside the menu. */
  signedIn: boolean;
  account: { name: string; status: string; tone: SyncTone };
  unread?: number;
  /** Something critical or high is unread: the count turns from the accent to danger. */
  urgent?: boolean;
  /** The tour hasn't been opened yet: its button carries a dot. */
  tourFresh?: boolean;
}

export function TopBar({
  onOpenMenu,
  onHome,
  onOpenSearch,
  onOpenGuide,
  onOpenTour,
  onOpenNotifications,
  onOpenAccount,
  guideTitle,
  signedIn,
  account,
  unread = 0,
  urgent = false,
  tourFresh = false,
}: TopBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // `ring-2 ring-[rgb(var(--card))]`: a 2px ring of the card colour.
  const ring = `0 0 0 2px ${rgb(t, "--card")}`;
  const dot = { ok: rgb(t, "--positive"), busy: rgb(t, "--warning"), muted: rgb(t, "--paper", 0.4), warn: rgb(t, "--danger") }[account.tone];
  const count = unread > 9 ? "9+" : String(unread);
  const accent = accentFill(t);
  const countText = (colour: string) => (
    <Text size={9.6} weight={700} leading={1} tabular color={colour}>
      {count}
    </Text>
  );

  return (
    <View pointerEvents="box-none" style={[styles.header, { paddingTop: insets.top + TOP_BAR_GAP }]}>
      <Material spec={shellGlass(t)} radius={20} style={styles.bar}>
        <IconButton label="Open menu" icon={Menu} inShell onPress={onOpenMenu} />
        {!signedIn ? (
          <Pressable accessibilityRole="link" accessibilityLabel="DoOrDie — Home" onPress={onHome} style={styles.brand}>
            <Logo size={24} />
            {width >= 400 ? (
              <Text face="brand" weight={700} size={15.2} trackingEm={-0.03} leading={1.25}>
                DoOrDie
              </Text>
            ) : null}
          </Pressable>
        ) : null}
        <View style={styles.flex} />
        {guideTitle ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Entry guide · ${guideTitle}`}
            onPress={onOpenGuide}
            style={({ pressed }) => [styles.guide, pressed ? { backgroundColor: wash(t, 0.05) } : null]}
          >
            <CircleHelp size={20} color={rgb(t, "--paper", 0.75)} strokeWidth={2} />
          </Pressable>
        ) : null}
        <IconButton label="Search" icon={Search} inShell onPress={onOpenSearch} />
        <IconButton
          label={tourFresh ? "Take the feature tour (new)" : "Take the feature tour"}
          icon={Compass}
          inShell
          color={rgb(t, "--paper", 0.7)}
          onPress={onOpenTour}
          badge={tourFresh ? <View style={[styles.tourDot, { backgroundColor: rgb(t, "--accent"), boxShadow: ring } as ViewStyle]} /> : undefined}
        />
        <IconButton
          label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
          icon={Bell}
          iconSize={18.4}
          inShell
          onPress={onOpenNotifications}
          badge={
            unread <= 0 ? undefined : urgent ? (
              <View style={[styles.count, { backgroundColor: rgb(t, "--danger"), boxShadow: ring } as ViewStyle]}>{countText(rgb(t, "--ink"))}</View>
            ) : (
              <Material spec={{ ...accent, boxShadow: `${accent.boxShadow}, ${ring}` }} radius={8} style={styles.count}>
                {countText(rgb(t, "--accent-fg"))}
              </Material>
            )
          }
        />
        {/* A round button with no fill of its own, so the web draws it in clear glass (globals.css, "Quiet icon buttons"). */}
        <Pressable accessibilityRole="button" accessibilityLabel={`Account: ${account.name}. ${account.status}.`} onPress={onOpenAccount}>
          {({ pressed }) => (
            <Material spec={clearGlass(t, { inShell: true, lit: pressed })} radius={20} style={styles.account}>
              <Avatar name={account.name} size="sm" />
              <View style={[styles.statusDot, { backgroundColor: dot, boxShadow: ring } as ViewStyle]} />
            </Material>
          )}
        </Pressable>
      </Material>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { position: "absolute", top: 0, left: 0, right: 0, paddingHorizontal: 12 },
  bar: { height: TOP_BAR_HEIGHT, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8 },
  brand: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4 },
  flex: { flex: 1 },
  guide: { width: 40, height: 40, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  tourDot: { position: "absolute", top: 5, right: 5, width: 8, height: 8, borderRadius: 4 },
  // `h-4 min-w-4 rounded-full px-1`.
  count: { position: "absolute", top: 4, right: 4, height: 16, minWidth: 16, borderRadius: 8, paddingHorizontal: 4, alignItems: "center", justifyContent: "center" },
  account: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  statusDot: { position: "absolute", bottom: 4, right: 4, width: 10, height: 10, borderRadius: 5 },
});
