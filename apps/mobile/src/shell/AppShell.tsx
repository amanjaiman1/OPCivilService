/*
 * The app's frame on a phone (src/components/layout/app-shell.tsx): the
 * theme's backdrop, the top bar, the pages, the quick actions dock, the
 * drawer and the toasts. Pages scroll below the top bar and clear the dock
 * with the web's spacing (`Page`): `px-4`, `pt-3`, and the dock's room plus
 * 1.5rem below.
 *
 * The backdrop and the pages sit in a BlurTargetView, so the glass above
 * them (the top bar, the lens, the drawer and its scrim) blurs them on
 * Android as it does on iOS.
 *
 * The figures it shows are the account's, from the shared store: the days
 * to the exam, the revisions due and the unread notifications, worked out
 * by the same code as the web's sidebar and bell.
 */
import { useCallback, useDeferredValue, useMemo, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BlurTargetView } from "expo-blur";
import type { CaptureTarget } from "@/lib/capture-routing";
import { entryGuideForPath } from "@/lib/entry-guides";
import { isActivePath } from "@/lib/nav-spec";
import { buildInbox, evaluate, inboxUrgent, rulesData, withDefaults } from "@/lib/notifications";
import { examCountdown, revisionsDue } from "@/lib/shell-figures";
import { useChronicle, useHasHydrated } from "@/lib/store";
import { Backdrop } from "~/components/Backdrop";
import { ToastProvider } from "~/components/Toast";
import { BlurTargetContext } from "~/design/blur";
import { useClock } from "~/lib/clock";
import { Drawer } from "./Drawer";
import { useDockSpace } from "./dockSpace";
import { QuickActionsDock } from "./QuickActionsDock";
import { ShellProvider } from "./ShellContext";
import { TOP_BAR_GAP, TOP_BAR_HEIGHT, TopBar, type SyncTone } from "./TopBar";

/** What the shell's buttons open. Anything left out does nothing yet. */
export interface ShellActions {
  onSearch?: () => void;
  onAppearance?: () => void;
  onGuide?: () => void;
  onTour?: () => void;
  onNotifications?: () => void;
  onAccount?: () => void;
  /** Daily Capture. Without it the dock is the compact pill and Capture's buttons are hidden, as on the web. */
  onCapture?: (target?: CaptureTarget) => void;
  /** Help & feedback, for signed-in accounts. */
  onHelp?: () => void;
}

export interface AppShellProps {
  pathname: string;
  onNavigate: (href: string) => void;
  account: { signedIn: boolean; status: string; tone: SyncTone };
  helpUnseen?: number;
  actions?: ShellActions;
  /** The pages: a router stack, or one page. */
  children: ReactNode;
}

/** The bell's count: the rules engine over the account's records, as the web's bell reads it. */
function useBell(): { unread: number; urgent: boolean } {
  const clock = useClock();
  const hydrated = useHasHydrated();
  const profile = useChronicle((s) => s.profile);
  const subjects = useChronicle((s) => s.subjects);
  const journal = useChronicle((s) => s.journal);
  const mocks = useChronicle((s) => s.mocks);
  const revisions = useChronicle((s) => s.revisions);
  const currentAffairs = useChronicle((s) => s.currentAffairs);
  const mistakes = useChronicle((s) => s.mistakes);
  const habits = useChronicle((s) => s.habits);
  const sleep = useChronicle((s) => s.sleep);
  const lifeLog = useChronicle((s) => s.lifeLog);
  const goals = useChronicle((s) => s.goals);
  const books = useChronicle((s) => s.books);
  const reflections = useChronicle((s) => s.reflections);
  const reviews = useChronicle((s) => s.reviews);
  const notify = useChronicle((s) => s.notify);
  const notifyState = useChronicle((s) => s.notifyState);
  const data = useMemo(
    () => (hydrated ? rulesData({ profile, subjects, journal, mocks, revisions, currentAffairs, mistakes, habits, sleep, lifeLog, goals, books, reflections, reviews }) : null),
    [hydrated, profile, subjects, journal, mocks, revisions, currentAffairs, mistakes, habits, sleep, lifeLog, goals, books, reflections, reviews],
  );
  // As on the web, a change to the records paints first and the bell catches up.
  const deferred = useDeferredValue(data);
  const minute = Math.floor(clock.now().getTime() / 60_000);
  return useMemo(() => {
    if (!deferred) return { unread: 0, urgent: false };
    const now = new Date(minute * 60_000);
    const inbox = buildInbox(evaluate(deferred, { now, settings: withDefaults(notify) }), notifyState, clock.today);
    return { unread: inbox.unread, urgent: inboxUrgent(inbox) };
  }, [deferred, minute, notify, notifyState, clock.today]);
}

export function AppShell({ pathname, onNavigate, account, helpUnseen = 0, actions = {}, children }: AppShellProps) {
  const clock = useClock();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const target = useRef<ComponentRef<typeof View>>(null);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const guide = entryGuideForPath(pathname);
  const profile = useChronicle((s) => s.profile);
  const revisions = useChronicle((s) => s.revisions);
  const bell = useBell();
  const shell = useMemo(() => ({ navigate: onNavigate, openCapture: actions.onCapture }), [onNavigate, actions.onCapture]);

  return (
    <BlurTargetContext.Provider value={target}>
      <ShellProvider value={shell}>
        <ToastProvider>
          <View style={styles.root}>
            <BlurTargetView ref={target} style={StyleSheet.absoluteFill}>
              <Backdrop />
              {children}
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
              account={{ ...account, name: profile.name }}
              unread={bell.unread}
              urgent={bell.urgent}
            />

            <QuickActionsDock
              homeActive={isActivePath(pathname, "/dashboard")}
              onHome={() => onNavigate("/dashboard")}
              onCapture={actions.onCapture ? () => actions.onCapture?.() : undefined}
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
              name={profile.name}
              targetExam={profile.targetExam}
              countdown={examCountdown(profile, clock.today)}
              revisionsDue={revisionsDue(revisions, clock.today)}
            />
          </View>
        </ToastProvider>
      </ShellProvider>
    </BlurTargetContext.Provider>
  );
}

/** A page in the shell: it scrolls below the top bar and clears the dock. */
export function Page({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const dockSpace = useDockSpace();
  return (
    <ScrollView
      style={[styles.stage, { marginTop: insets.top + TOP_BAR_GAP + TOP_BAR_HEIGHT + 12 }]}
      contentContainerStyle={[styles.page, { paddingBottom: dockSpace + 24 }]}
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  stage: { flex: 1 },
  page: { paddingHorizontal: 16, paddingTop: 12 },
});
