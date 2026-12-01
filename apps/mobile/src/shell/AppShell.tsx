/*
 * The app's frame on a phone (src/components/layout/app-shell.tsx): the
 * theme's backdrop, the top bar, the pages, the quick actions dock, the
 * drawer, the toasts, and the overlays over all of it: sheets, prompts and
 * Daily Capture, which the dock's Log entry and the pages open. Pages scroll below the top bar and clear the dock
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
import { useCallback, useDeferredValue, useMemo, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BlurTargetView } from "expo-blur";
import { entryGuideForPath } from "@/lib/entry-guides";
import { isActivePath } from "@/lib/nav-spec";
import { buildInbox, evaluate, inboxUrgent, rulesData, withDefaults } from "@/lib/notifications";
import { examCountdown, revisionsDue } from "@/lib/shell-figures";
import { useChronicle, useHasHydrated } from "@/lib/store";
import { CaptureProvider, useCapture } from "~/capture/CaptureProvider";
import type { CaptureSession } from "~/capture/CaptureWorkspace";
import { Backdrop } from "~/components/Backdrop";
import { ConfirmProvider } from "~/components/Confirm";
import { PortalHost, PortalProvider } from "~/components/Portal";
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
  /** Daily Capture is on wherever the account's access includes it; `false` turns it off (screens that never offer it). */
  capture?: false;
  /** Help & feedback, for signed-in accounts. */
  onHelp?: () => void;
}

export interface AppShellProps {
  pathname: string;
  onNavigate: (href: string) => void;
  /** The account button: the name (the profile's, else the account's), its sync status and tone. */
  account: { signedIn: boolean; status: string; tone: SyncTone; name?: string };
  helpUnseen?: number;
  actions?: ShellActions;
  /** Who Daily Capture saves for. The demo until sign-in exists natively (05C). */
  capture?: CaptureSession;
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

/**
 * The shell's layers, outermost first: the blur target, the toasts, the
 * overlay host's state, prompts, Daily Capture, then the frame itself. The
 * frame draws the overlays over the app (PortalHost), so a sheet reads every
 * one of these: it can ask, open Capture, navigate and show a toast.
 */
export function AppShell(props: AppShellProps) {
  const target = useRef<ComponentRef<typeof View>>(null);
  return (
    <BlurTargetContext.Provider value={target}>
      <ToastProvider>
        <PortalProvider>
          <ConfirmProvider>
            <CaptureProvider pathname={props.pathname} navigate={props.onNavigate} session={props.capture}>
              <ShellFrame {...props} blurTarget={target} />
            </CaptureProvider>
          </ConfirmProvider>
        </PortalProvider>
      </ToastProvider>
    </BlurTargetContext.Provider>
  );
}

function ShellFrame({ pathname, onNavigate, account, helpUnseen = 0, actions = {}, children, blurTarget }: AppShellProps & { blurTarget: RefObject<ComponentRef<typeof View> | null> }) {
  const clock = useClock();
  const capture = useCapture();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const guide = entryGuideForPath(pathname);
  const profile = useChronicle((s) => s.profile);
  const revisions = useChronicle((s) => s.revisions);
  const bell = useBell();
  // Without Capture the dock is the compact pill and Capture's buttons are hidden, as on the web.
  const openCapture = capture.available && actions.capture !== false ? capture.open : undefined;
  const shell = useMemo(() => ({ navigate: onNavigate, openCapture }), [onNavigate, openCapture]);

  return (
    <ShellProvider value={shell}>
      <PortalHost>
        <View style={styles.root}>
          <BlurTargetView ref={blurTarget} style={StyleSheet.absoluteFill}>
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
            account={{ ...account, name: account.name || profile.name || "Your account" }}
            unread={bell.unread}
            urgent={bell.urgent}
          />

          <QuickActionsDock
            homeActive={isActivePath(pathname, "/dashboard")}
            onHome={() => onNavigate("/dashboard")}
            onCapture={openCapture ? () => openCapture() : undefined}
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
      </PortalHost>
    </ShellProvider>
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
