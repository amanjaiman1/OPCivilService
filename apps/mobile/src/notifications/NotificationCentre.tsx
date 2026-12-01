/*
 * The notification centre (the web's NotificationCentre panel,
 * components/notifications/centre.tsx), as a phone shows it: a panel 8px
 * from the screen's sides and bottom and just under the top bar, on its own
 * glass, over a dimmed, lightly blurred scrim.
 *
 * The inbox is the shared rules' (lib/notifications-source.ts), worked out
 * from the account's records and grouped by priority: each notice with the
 * way to its page, Mark as read, Snooze and Dismiss, then Mark all as read
 * in the header. Behind the gear, the settings (SettingsPane.tsx). Reading,
 * snoozing and dismissing are the account's, in the shared store, so a
 * notice dealt with on the phone is dealt with on the web.
 *
 * "From the team" (TeamInbox.tsx) comes first, as on the web: the
 * announcements the account hasn't read. The answers to its feedback join
 * it with Help & feedback (05E), which they open.
 */
import { useEffect, useEffectEvent, useState } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeIn, FadeOut, ReduceMotion } from "react-native-reanimated";
import { ArrowRight, Check, CheckCheck, Clock, Settings2, Sparkles, X } from "lucide-react-native";
import { PRIORITY_LABEL, type NoticeView, type Priority } from "@/lib/notifications";
import { SNOOZE_DAYS, shiftIso } from "@/lib/notifications-source";
import { useChronicle } from "@/lib/store";
import { IconButton } from "~/components/Button";
import { Material } from "~/components/Material";
import { popIn, popOut } from "~/components/overlayMotion";
import { Portal } from "~/components/Portal";
import { Text } from "~/components/Text";
import { clearGlass, overlay, scrim } from "~/design/materials";
import { accentText, line, paper, rgb, wash, type Tokens } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { useNotifications } from "./NotificationsProvider";
import { SettingsPane } from "./SettingsPane";
import { TeamSection, useTeamInbox } from "./TeamInbox";

const scrimIn = FadeIn.duration(150).reduceMotion(ReduceMotion.Never);
const scrimOut = FadeOut.duration(150).reduceMotion(ReduceMotion.Never);

/**
 * Semantic colours rather than the accent, as on the web: red, amber, blue,
 * grey. The group heading says the same in words, so colour is never the
 * only channel.
 */
function dotColour(t: Tokens, priority: Priority): string {
  if (priority === "critical") return rgb(t, "--danger");
  if (priority === "high") return rgb(t, "--warning");
  if (priority === "normal") return rgb(t, "--info");
  return rgb(t, "--paper", 0.3);
}

function NoticeRow({ notice, today, onOpen }: { notice: NoticeView; today: string; onOpen: (href: string) => void }) {
  const t = useTheme();
  const markRead = useChronicle((s) => s.markNoticeRead);
  const dismiss = useChronicle((s) => s.dismissNotice);
  const snooze = useChronicle((s) => s.snoozeNotice);
  const days = SNOOZE_DAYS[notice.priority];
  const quiet = paper(t, 0.6);

  return (
    <View style={[styles.row, notice.read ? { borderColor: line(t, 0.6) } : { borderColor: line(t), backgroundColor: wash(t, 0.04) }]}>
      <View style={[styles.dot, { backgroundColor: dotColour(t, notice.priority) }, notice.read && styles.dotRead]} />
      <View style={styles.flex}>
        <Text size={14} weight={600} leading={1.375} trackingEm={-0.02} alpha={notice.read ? 0.55 : 1}>
          {notice.title}
        </Text>
        <Text size={12} leading={1.625} alpha={0.5} style={styles.mt2}>
          {notice.body}
        </Text>
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={notice.cta}
            onPress={() => {
              // Acting on it counts as reading it.
              markRead(notice.id);
              onOpen(notice.href);
            }}
          >
            {({ pressed }) => (
              <Material spec={clearGlass(t, { lit: pressed })} radius={999} style={styles.cta}>
                <Text size={11.2} weight={600} leading={1.5}>
                  {notice.cta}
                </Text>
                <ArrowRight size={12} color={paper(t)} strokeWidth={2} />
              </Material>
            )}
          </Pressable>
          <View style={styles.flex} />
          {!notice.read ? (
            <IconButton size="xs" iconSize={14} icon={Check} color={quiet} label={`Mark "${notice.title}" as read`} onPress={() => markRead(notice.id)} />
          ) : null}
          <IconButton
            size="xs"
            iconSize={14}
            icon={Clock}
            color={quiet}
            label={`Snooze "${notice.title}"`}
            accessibilityHint={`Hides it for ${days} day${days === 1 ? "" : "s"}`}
            onPress={() => snooze(notice.id, shiftIso(today, days))}
          />
          <IconButton size="xs" iconSize={14} icon={X} color={quiet} label={`Dismiss "${notice.title}"`} onPress={() => dismiss(notice.id)} />
        </View>
      </View>
    </View>
  );
}

/** Nothing to show: the rules found nothing that needs the student. */
function Empty() {
  const t = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: wash(t, 0.06) }]}>
        <Sparkles size={20} color={accentText(t)} strokeWidth={2} />
      </View>
      <Text size={14} weight={500} leading={20 / 14} style={styles.centre}>
        Nothing needs you
      </Text>
      <Text size={12} leading={1.625} alpha={0.45} style={[styles.centre, styles.emptyText]}>
        Revisions are on schedule, today is logged and no goal is slipping. This list is worked out from your data, so it fills itself back in.
      </Text>
    </View>
  );
}

export function NotificationCentre({ open, onClose, onNavigate }: { open: boolean; onClose: () => void; onNavigate: (href: string) => void }) {
  if (!open) return null;
  return (
    <Portal>
      <Panel onClose={onClose} onNavigate={onNavigate} />
    </Portal>
  );
}

function Panel({ onClose, onNavigate }: { onClose: () => void; onNavigate: (href: string) => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { inbox, settings, today } = useNotifications();
  const markMany = useChronicle((s) => s.markNoticesRead);
  const team = useTeamInbox();
  const teamUnread = team?.unread.length ?? 0;
  const [tab, setTab] = useState<"inbox" | "settings">("inbox");
  const quiet = paper(t, 0.6);

  const back = useEffectEvent(() => onClose());
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, []);

  const open = (href: string) => {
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
        entering={popIn(t.reducedMotion, { y: 10, scale: 0.98 })}
        exiting={popOut(t.reducedMotion, { y: 6, scale: 0.98 })}
        style={[styles.position, { top: insets.top + 64, bottom: Math.max(8, insets.bottom) }]}
        accessibilityLabel="Notifications"
      >
        <Material spec={overlay(t, false)} radius={28} style={styles.panel}>
          <View style={[styles.head, { borderBottomColor: line(t) }]}>
            <Text size={16} weight={600} leading={1.5} trackingEm={-0.02} accessibilityRole="header" numberOfLines={1} style={styles.flex}>
              {tab === "inbox" ? "Notifications" : "Notification settings"}
            </Text>
            {tab === "inbox" && (inbox.unread > 0 || teamUnread > 0) ? (
              <IconButton
                size="sm"
                iconSize={16}
                icon={CheckCheck}
                color={quiet}
                label="Mark all as read"
                onPress={() => {
                  markMany(inbox.items.map((i) => i.id));
                  team?.markAllRead();
                }}
              />
            ) : null}
            <IconButton
              size="sm"
              iconSize={16}
              icon={Settings2}
              active={tab === "settings"}
              color={tab === "settings" ? accentText(t) : quiet}
              label={tab === "inbox" ? "Notification settings" : "Back to notifications"}
              onPress={() => setTab(tab === "inbox" ? "settings" : "inbox")}
            />
            <IconButton size="sm" iconSize={16} icon={X} color={quiet} label="Close notifications" onPress={onClose} />
          </View>

          <ScrollView style={styles.flex} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {tab === "settings" ? (
              <SettingsPane settings={settings} />
            ) : inbox.items.length === 0 && teamUnread === 0 ? (
              <Empty />
            ) : (
              <View style={styles.groups}>
                <TeamSection onNavigate={open} />
                {inbox.groups.map((group) => (
                  <View key={group.priority} accessibilityLabel={PRIORITY_LABEL[group.priority]}>
                    <Text variant="eyebrow" accessibilityRole="header" style={styles.mb8}>
                      {PRIORITY_LABEL[group.priority]}
                    </Text>
                    <View style={styles.gap8}>
                      {group.items.map((n) => (
                        <NoticeRow key={n.id} notice={n} today={today} onOpen={open} />
                      ))}
                    </View>
                  </View>
                ))}
                {inbox.items.length > 0 ? (
                  <Text size={11.2} leading={1.625} alpha={0.35} style={[styles.centre, styles.footnote]}>
                    Worked out from your own data — nothing is stored, so anything you resolve disappears on its own.
                  </Text>
                ) : null}
              </View>
            )}
          </ScrollView>
        </Material>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  mt2: { marginTop: 2 },
  mb8: { marginBottom: 8 },
  gap8: { gap: 8 },
  centre: { textAlign: "center" },
  position: { position: "absolute", left: 8, right: 8 },
  panel: { flex: 1, overflow: "hidden" },
  head: { flexDirection: "row", alignItems: "center", gap: 8, borderBottomWidth: 1, paddingHorizontal: 16, paddingVertical: 12 },
  body: { paddingHorizontal: 16, paddingVertical: 16 },
  groups: { gap: 20 },
  footnote: { paddingTop: 4 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 12, borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 12 },
  dot: { marginTop: 6, width: 6, height: 6, borderRadius: 3 },
  dotRead: { opacity: 0.35 },
  actions: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 10 },
  cta: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 4 },
  empty: { alignItems: "center", justifyContent: "center", paddingHorizontal: 16, paddingVertical: 48 },
  emptyIcon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  emptyText: { marginTop: 4, maxWidth: 256 },
});
