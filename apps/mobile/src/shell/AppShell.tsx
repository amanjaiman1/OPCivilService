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
 *
 * It opens the shell's own overlays, as the web's shell does: search (from
 * the bar and the drawer), Appearance (from the drawer) and the
 * notification centre (from the bell). Opening one closes the drawer.
 *
 * Links that open Daily Capture on the web (`/journal?new=1`,
 * `?section=`, `?date=`, read by the web's own lib/capture-routing.ts)
 * open it here over the page they're followed from, until the Daily
 * Journal page is built natively and they can open it over that.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BlurTargetView } from "expo-blur";
import { captureLink } from "@/lib/capture-routing";
import { entryGuideForPath } from "@/lib/entry-guides";
import { isActivePath } from "@/lib/nav-spec";
import { inboxUrgent } from "@/lib/notifications";
import { examCountdown, revisionsDue } from "@/lib/shell-figures";
import { useChronicle } from "@/lib/store";
import { CaptureProvider, useCapture } from "~/capture/CaptureProvider";
import { DEMO_SESSION, type CaptureSession } from "~/capture/CaptureWorkspace";
import { Backdrop } from "~/components/Backdrop";
import { ConfirmProvider } from "~/components/Confirm";
import { PortalHost, PortalProvider } from "~/components/Portal";
import { ToastProvider } from "~/components/Toast";
import { BlurTargetContext } from "~/design/blur";
import { useGateRequest, useGateScroll } from "~/dev/gate";
import { useClock } from "~/lib/clock";
import { NotificationCentre } from "~/notifications/NotificationCentre";
import { NotificationsProvider, useNotifications } from "~/notifications/NotificationsProvider";
import { TeamBanner, useTeamInbox } from "~/notifications/TeamInbox";
import { AppearanceSheet } from "./AppearanceSheet";
import { Drawer } from "./Drawer";
import { useDockSpace } from "./dockSpace";
import { QuickActionsDock } from "./QuickActionsDock";
import { NATIVE_PAGES } from "./routes";
import { SearchPalette } from "./SearchPalette";
import { ShellProvider } from "./ShellContext";
import { TOP_BAR_GAP, TOP_BAR_HEIGHT, TopBar, type SyncTone } from "./TopBar";

/**
 * What the shell's buttons open beyond its own overlays (search,
 * Appearance, notifications). Anything left out does nothing yet.
 */
export interface ShellActions {
  onGuide?: () => void;
  /** The feature tour: the bar's compass and search's last entry. */
  onTour?: () => void;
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

/**
 * The shell's layers, outermost first: the blur target, the notification
 * inbox, the toasts, the overlay host's state, prompts, Daily Capture, then
 * the frame itself. The frame draws the overlays over the app (PortalHost),
 * so a sheet reads every one of these: it can ask, open Capture, navigate
 * and show a toast.
 */
export function AppShell(props: AppShellProps) {
  const target = useRef<ComponentRef<typeof View>>(null);
  const session = props.capture ?? DEMO_SESSION;
  return (
    <BlurTargetContext.Provider value={target}>
      <NotificationsProvider mode={session.mode} sync={session.sync}>
        <ToastProvider>
          <PortalProvider>
            <ConfirmProvider>
              <CaptureProvider pathname={props.pathname} navigate={props.onNavigate} session={props.capture}>
                <ShellFrame {...props} blurTarget={target} />
              </CaptureProvider>
            </ConfirmProvider>
          </PortalProvider>
        </ToastProvider>
      </NotificationsProvider>
    </BlurTargetContext.Provider>
  );
}

type ShellOverlay = "search" | "appearance" | "notifications";

function ShellFrame({ pathname, onNavigate: navigateTo, account, helpUnseen = 0, actions = {}, capture: session, children, blurTarget }: AppShellProps & { blurTarget: RefObject<ComponentRef<typeof View> | null> }) {
  const clock = useClock();
  const capture = useCapture();
  // A link that opens Daily Capture on the web opens it here, as a link does there: over whatever is open.
  const { available: captureAvailable, open: openCaptureAt } = capture;
  const onNavigate = useCallback(
    (href: string) => {
      const [path, query = ""] = href.split("#")[0].split("?");
      const target = NATIVE_PAGES.has("/journal") ? null : captureLink(path, new URLSearchParams(query), clock.today);
      if (target && captureAvailable) openCaptureAt(target, true);
      else navigateTo(href);
    },
    [navigateTo, captureAvailable, openCaptureAt, clock.today],
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const [overlay, setOverlay] = useState<ShellOverlay | null>(null);
  const openOverlay = useCallback((next: ShellOverlay) => {
    setDrawerOpen(false);
    setOverlay(next);
  }, []);
  const closeOverlay = useCallback(() => setOverlay(null), []);
  // A design-gate link (development and preview builds): open what it names on a fresh Home.
  const gate = useGateRequest();
  const gateDone = useRef(0);
  const { onAccount } = actions;
  useEffect(() => {
    if (!gate || gateDone.current === gate.id || pathname !== "/dashboard") return;
    gateDone.current = gate.id;
    setDrawerOpen(gate.open === "drawer" || gate.open === "drawer-end");
    setOverlay(gate.open === "appearance" || gate.open === "search" || gate.open === "notifications" ? gate.open : null);
    if (gate.open === "account-menu") onAccount?.();
    if (gate.open === "capture") openCaptureAt({ section: gate.section }, true);
  }, [gate, pathname, onAccount, openCaptureAt]);
  const guide = entryGuideForPath(pathname);
  const profile = useChronicle((s) => s.profile);
  const revisions = useChronicle((s) => s.revisions);
  // The bell: the shared inbox's unread count and the team's unread announcements,
  // urgent when something critical or high is unread.
  const { inbox } = useNotifications();
  const teamUnread = useTeamInbox()?.unread.length ?? 0;
  // Without Capture the dock is the compact pill and Capture's buttons are hidden, as on the web.
  const openCapture = capture.available && actions.capture !== false ? capture.open : undefined;
  const mode = (session ?? DEMO_SESSION).mode;
  const shell = useMemo(() => ({ mode, navigate: onNavigate, openCapture }), [mode, onNavigate, openCapture]);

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
            onOpenSearch={() => openOverlay("search")}
            onOpenGuide={actions.onGuide}
            onOpenTour={actions.onTour}
            onOpenNotifications={() => openOverlay("notifications")}
            onOpenAccount={actions.onAccount}
            guideTitle={guide?.title}
            signedIn={account.signedIn}
            account={{ ...account, name: account.name || profile.name || "Your account" }}
            unread={inbox.unread + teamUnread}
            urgent={inboxUrgent(inbox)}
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
            onOpenSearch={() => openOverlay("search")}
            onOpenAppearance={() => openOverlay("appearance")}
            name={profile.name}
            targetExam={profile.targetExam}
            countdown={examCountdown(profile, clock.today)}
            revisionsDue={revisionsDue(revisions, clock.today)}
          />
        </View>
        <SearchPalette open={overlay === "search"} onClose={closeOverlay} onNavigate={onNavigate} onTour={actions.onTour} accountId={(session ?? DEMO_SESSION).accountId} />
        <AppearanceSheet open={overlay === "appearance"} onClose={closeOverlay} onNavigate={onNavigate} />
        <NotificationCentre open={overlay === "notifications"} onClose={closeOverlay} onNavigate={onNavigate} />
      </PortalHost>
    </ShellProvider>
  );
}

/** A page in the shell: it scrolls below the top bar and clears the dock, with the team's banner at its top, as on the web. */
export function Page({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const dockSpace = useDockSpace();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  useGateScroll("page", scroller);
  return (
    <ScrollView
      ref={scroller}
      style={[styles.stage, { marginTop: insets.top + TOP_BAR_GAP + TOP_BAR_HEIGHT + 12 }]}
      contentContainerStyle={[styles.page, { paddingBottom: dockSpace + 24 }]}
      showsVerticalScrollIndicator={false}
    >
      <TeamBanner />
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  stage: { flex: 1 },
  page: { paddingHorizontal: 16, paddingTop: 12 },
});
