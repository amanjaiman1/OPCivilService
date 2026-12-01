/*
 * The app's frame on a phone (src/components/layout/app-shell.tsx): the
 * theme's backdrop, the top bar, the page, the quick actions dock and the
 * drawer. The page scrolls below the top bar and clears the dock, with the
 * web's spacing: `px-4`, `pt-3`, and the dock's room plus 1.5rem below.
 *
 * The backdrop and the page sit in a BlurTargetView, so the glass above
 * them (the top bar, the lens, the drawer and its scrim) blurs them on
 * Android as it does on iOS.
 */
import { useCallback, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BlurTargetView } from "expo-blur";
import { entryGuideForPath } from "@/lib/entry-guides";
import { isActivePath } from "@/lib/nav-spec";
import { examCountdown } from "@/lib/shell-figures";
import type { ISODate } from "@/lib/types";
import { Backdrop } from "~/components/Backdrop";
import { BlurTargetContext } from "~/design/blur";
import { Drawer } from "./Drawer";
import { QuickActionsDock, useDockSpace } from "./QuickActionsDock";
import { TOP_BAR_GAP, TOP_BAR_HEIGHT, TopBar, type SyncTone } from "./TopBar";

/** What the shell's buttons open. Anything left out does nothing yet. */
export interface ShellActions {
  onSearch?: () => void;
  onAppearance?: () => void;
  onGuide?: () => void;
  onTour?: () => void;
  onNotifications?: () => void;
  onAccount?: () => void;
  /** Daily Capture. Without it the dock is the compact pill, as on the web. */
  onCapture?: () => void;
  /** Help & feedback, for signed-in accounts. */
  onHelp?: () => void;
}

export interface AppShellProps {
  pathname: string;
  onNavigate: (href: string) => void;
  account: { name: string; signedIn: boolean; status: string; tone: SyncTone };
  profile: { targetExam: string; examDate: ISODate; startDate: ISODate };
  today: ISODate;
  revisionsDue: number;
  unread?: number;
  urgent?: boolean;
  helpUnseen?: number;
  actions?: ShellActions;
  children: ReactNode;
}

export function AppShell({
  pathname,
  onNavigate,
  account,
  profile,
  today,
  revisionsDue,
  unread = 0,
  urgent = false,
  helpUnseen = 0,
  actions = {},
  children,
}: AppShellProps) {
  const insets = useSafeAreaInsets();
  const dockSpace = useDockSpace();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const target = useRef<ComponentRef<typeof View>>(null);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const guide = entryGuideForPath(pathname);

  return (
    <BlurTargetContext.Provider value={target}>
      <View style={styles.root}>
        <BlurTargetView ref={target} style={StyleSheet.absoluteFill}>
          <Backdrop />
          <ScrollView
            style={[styles.stage, { marginTop: insets.top + TOP_BAR_GAP + TOP_BAR_HEIGHT + 12 }]}
            contentContainerStyle={[styles.page, { paddingBottom: dockSpace + 24 }]}
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        </BlurTargetView>

        <TopBar
          onOpenMenu={() => setDrawerOpen(true)}
          onHome={() => onNavigate("/dashboard")}
          onOpenSearch={actions.onSearch}
          onOpenGuide={actions.onGuide}
          onOpenTour={actions.onTour}
          onOpenNotifications={actions.onNotifications}
          onOpenAccount={actions.onAccount}
          guideTitle={guide?.title}
          signedIn={account.signedIn}
          account={account}
          unread={unread}
          urgent={urgent}
        />

        <QuickActionsDock
          homeActive={isActivePath(pathname, "/dashboard")}
          onHome={() => onNavigate("/dashboard")}
          onCapture={actions.onCapture}
          onHelp={actions.onHelp}
          helpUnseen={helpUnseen}
        />

        <Drawer
          open={drawerOpen}
          onClose={closeDrawer}
          pathname={pathname}
          onNavigate={(href) => {
            setDrawerOpen(false);
            onNavigate(href);
          }}
          onOpenSearch={actions.onSearch}
          onOpenAppearance={actions.onAppearance}
          name={account.name}
          targetExam={profile.targetExam}
          countdown={examCountdown(profile, today)}
          revisionsDue={revisionsDue}
        />
      </View>
    </BlurTargetContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  stage: { flex: 1 },
  page: { paddingHorizontal: 16, paddingTop: 12 },
});
