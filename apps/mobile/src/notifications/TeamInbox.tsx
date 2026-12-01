/*
 * What the team has sent the signed-in account (the web's PlatformInbox,
 * components/platform/inbox.tsx): announcements, the app-wide notice and
 * new answers to feedback, from the shared controller
 * (lib/platform/inbox-controller.ts) on the phone's events, coming back to
 * the foreground as a browser tab's focus does.
 *
 * Shown in two places, as on the web: "From the team" at the top of the
 * notification centre (`TeamSection`), and the newest unread announcement
 * with the app-wide notice at the top of every page (`TeamBanner`). Their
 * links go to the Announcements page, which the app doesn't have yet.
 */
import { createContext, useContext, type ComponentType, type ReactNode } from "react";
import { AppState, Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeOut } from "react-native-reanimated";
import { Info, Megaphone, Sparkles, TriangleAlert, Wrench, X, type LucideProps } from "lucide-react-native";
import { ANNOUNCEMENT_CATEGORY, type AnnouncementCategory } from "@/lib/platform/content";
import { plainAnnouncement, usePlatformInboxController, type InboxPlatform, type InboxValue } from "@/lib/platform/inbox-controller";
import { IconButton } from "~/components/Button";
import { Material } from "~/components/Material";
import { popIn } from "~/components/overlayMotion";
import { Text } from "~/components/Text";
import { panel } from "~/design/materials";
import { accentText, line, paper, rgb, wash } from "~/design/tokens";
import { useShell } from "~/shell/ShellContext";
import { useTheme } from "~/theme/ThemeProvider";

const PHONE: InboxPlatform = {
  isOnScreen: () => AppState.currentState === "active",
  onWake(callback) {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") callback();
    });
    return () => sub.remove();
  },
};

export const TeamInboxContext = createContext<InboxValue | null>(null);

/** The team's messages for a cloud account; nothing for this device only or the demo. */
export function TeamInboxProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  const value = usePlatformInboxController({ userId, platform: PHONE });
  return <TeamInboxContext.Provider value={value}>{children}</TeamInboxContext.Provider>;
}

/** Null without an account. */
export const useTeamInbox = () => useContext(TeamInboxContext);

const ICONS: Record<AnnouncementCategory, ComponentType<LucideProps>> = {
  product_update: Sparkles,
  new_feature: Sparkles,
  maintenance: Wrench,
  important: TriangleAlert,
  general: Megaphone,
};

/** "From the team" at the top of the notification centre. Nothing when there's nothing new. */
export function TeamSection({ onNavigate }: { onNavigate: (href: string) => void }) {
  const t = useTheme();
  const inbox = useTeamInbox();
  // The answers to feedback open Help & feedback, which the app doesn't have yet (05E), so they aren't listed.
  if (!inbox || !inbox.unread.length) return null;
  return (
    <View accessibilityLabel="From the team">
      <Text variant="eyebrow" accessibilityRole="header" style={styles.mb8}>
        From the team
      </Text>
      <View style={styles.gap8}>
        {inbox.unread.map((a) => {
          const Icon = ICONS[a.category] ?? Info;
          return (
            <Pressable
              key={a.id}
              accessibilityRole="link"
              accessibilityLabel={`${a.title}, unread`}
              onPress={() => {
                inbox.markRead(a.id);
                onNavigate(`/announcements#${a.id}`);
              }}
            >
              {({ pressed }) => (
                <View style={[styles.row, { borderColor: line(t), backgroundColor: wash(t, pressed ? 0.05 : 0.02) }]}>
                  <Icon size={16} color={accentText(t)} strokeWidth={2} style={styles.mt2} />
                  <View style={styles.flex}>
                    <Text size={14} weight={500} leading={20 / 14}>
                      {a.title}
                    </Text>
                    <Text size={12} leading={16 / 12} alpha={0.55} numberOfLines={1} style={styles.mt2}>
                      {ANNOUNCEMENT_CATEGORY.label[a.category]} · {plainAnnouncement(a.body)}
                    </Text>
                  </View>
                  <View style={[styles.unread, { backgroundColor: rgb(t, "--accent") }]} />
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** The product-wide notice a Super Admin sets (the web's AppNoticeBar). */
function AppNoticeBar({ message, tone }: { message: string; tone: "info" | "warning" }) {
  const t = useTheme();
  const warning = tone === "warning";
  const Icon = warning ? TriangleAlert : Info;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.notice, warning ? { borderColor: rgb(t, "--warning", 0.35), backgroundColor: rgb(t, "--warning", 0.1) } : { borderColor: rgb(t, "--accent", 0.3), backgroundColor: rgb(t, "--accent", 0.08) }]}
    >
      <Icon size={16} color={warning ? rgb(t, "--warning") : accentText(t)} strokeWidth={2} style={styles.mt2} />
      <Text size={14} leading={1.625} style={styles.flex}>
        {message}
      </Text>
    </View>
  );
}

/**
 * The top of every page (the web's TeamBanner): the app-wide notice while
 * it's on, and the newest announcement not read or dismissed, one at a
 * time. On a phone the web shows only its title and the cross.
 */
export function TeamBanner() {
  const t = useTheme();
  const inbox = useTeamInbox();
  const { navigate } = useShell();
  if (!inbox || (!inbox.notice && !inbox.banner)) return null;
  const a = inbox.banner;
  const Icon = a ? (ICONS[a.category] ?? Info) : null;
  const tile = a?.category === "important" ? "--danger" : a?.category === "maintenance" ? "--warning" : null;
  return (
    <View style={styles.banner}>
      {inbox.notice ? <AppNoticeBar message={inbox.notice.message} tone={inbox.notice.tone} /> : null}
      {a && Icon ? (
        <Animated.View key={a.id} entering={popIn(t.reducedMotion, { y: -6, scale: 1 }, 220)} exiting={FadeOut.duration(220)} accessibilityLabel="Announcement from the team">
          <Material spec={panel(t, "soft")} radius={20} style={styles.announcement}>
            <View style={[styles.tile, { backgroundColor: tile ? rgb(t, tile, 0.1) : rgb(t, "--accent", 0.12) }]}>
              <Icon size={16} color={tile ? rgb(t, tile) : accentText(t)} strokeWidth={2} />
            </View>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={a.title}
              onPress={() => {
                inbox.markRead(a.id);
                navigate(`/announcements#${a.id}`);
              }}
              style={styles.flex}
            >
              <Text size={14} weight={600} leading={20 / 14} numberOfLines={1}>
                {a.title}
              </Text>
            </Pressable>
            <IconButton size="sm" iconSize={16} icon={X} color={paper(t, 0.5)} label={`Dismiss "${a.title}"`} onPress={() => inbox.dismiss(a.id)} />
          </Material>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  mt2: { marginTop: 2 },
  mb8: { marginBottom: 8 },
  gap8: { gap: 8 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 12, borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 12 },
  unread: { marginTop: 6, width: 8, height: 8, borderRadius: 4 },
  banner: { gap: 12, marginBottom: 16 },
  notice: { flexDirection: "row", alignItems: "flex-start", gap: 10, borderWidth: 1, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10 },
  announcement: { flexDirection: "row", alignItems: "center", gap: 12, overflow: "hidden", paddingHorizontal: 14, paddingVertical: 10 },
  tile: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", flexShrink: 0 },
});
