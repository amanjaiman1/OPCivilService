"use client";

import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Sidebar } from "./sidebar";
import { NavRail } from "./nav-rail";
import { RouteTransition } from "./route-transition";
import { PageTransition } from "./page-transition";
import { Topbar } from "./topbar";
import { QuickActionsDock } from "./bottom-nav";
import { CaptureProvider } from "@/components/capture/capture-provider";
import { EchoBusy, EchoProvider } from "@/components/echo/echo-provider";
import { FocusBusy, FocusProvider } from "@/components/focus/focus-provider";
import { hasOpenOverlay, useOverlayLayer } from "@/components/ui/modal";
import { FileJanitor } from "@/components/attachments/file-janitor";
import { NotificationsProvider } from "@/components/notifications/use-notifications";
import { SignalProvider } from "@/components/signal/signal-provider";
import { SignalLive } from "@/components/signal/signal-live";
import { ConnectCard } from "@/components/signal/connect-card";
import { WalkthroughProvider } from "@/components/walkthrough/walkthrough-provider";
import { LumenBridge } from "@/components/walkthrough/lumen-bridge";
import { useAccount } from "@/components/account/account-session";
import { FeatureAccessScope, FeatureGate } from "@/components/features/feature-access";
import { RuntimeFeaturesProvider } from "@/components/features/runtime-features";
import { ReviewInvitation } from "@/components/platform/review-invitation";
import { PlatformInbox } from "@/components/platform/inbox";
import { TeamBanner } from "@/components/platform/team-notices";
import { DemoBar, DemoChrome, DemoGuide, DemoGuideSpace } from "@/components/demo/demo-chrome";
import { HelpFeedback } from "@/components/help/help-feedback";
import { useDocumentTitle, useMatchMedia, usePageTitleOverride } from "@/lib/hooks";
import { allNavItems, appPageTitle, essentialNavItems } from "@/lib/nav";
import { mostVisited, rememberVisit, useIdlePrefetch } from "./app-link";
import { loadAppearance, loadPalette } from "./overlays";

const CommandPalette = lazy(() => loadPalette().then((m) => ({ default: m.CommandPalette })));
// Popup Studio's campaigns: downloaded after the shell, since nothing shows before the app settles.
const PopupHost = lazy(() => import("@/components/popups/popup-host").then((m) => ({ default: m.PopupHost })));
const AppearanceModal = lazy(() => loadAppearance().then((m) => ({ default: m.AppearanceModal })));

/** Warmed in idle time: Home and the four everyday pages (the phone's dock). */
const WARM_PAGES = ["/dashboard", ...essentialNavItems.map((i) => i.href)];
/** Every page in the navigation: what's counted, to learn which ones this device opens most. */
const NAV_PAGES = allNavItems.map((i) => i.href);
/** And this many more: the ones this device opens most (`mostVisited`). */
const LEARNED_PAGES = 4;

/** "1" when the person hid the sidebar on a wide screen. Same key as before. */
const SIDEBAR_KEY = "upsc-chronicle-sidebar";
const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * The app's frame, in three zones on a desktop:
 *
 *   rail     the brand, the account, everyday shortcuts and utilities
 *   sidebar  the full navigation; docked beside the rail from 1280px, opened
 *            from the rail over the page below that, so two columns of
 *            navigation never crowd a smaller screen
 *   page     a floating search bar above the stage the page sits in
 *
 * A floating dock holds quick actions on every screen size. On a phone, the
 * page runs edge to edge and the sidebar opens from the top bar.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const desktop = useMatchMedia("(min-width: 1024px)");
  const wide = useMatchMedia("(min-width: 1280px)");
  const [collapsed, setCollapsed] = useState(
    () => typeof window !== "undefined" && window.localStorage.getItem(SIDEBAR_KEY) === "1",
  );
  const [flyoutOpen, setFlyoutOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isTopDrawer = useOverlayLayer(!desktop && drawerOpen);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  // Mounted from their first opening on, so they can animate closed afterwards.
  const [paletteUsed, setPaletteUsed] = useState(false);
  const [appearanceUsed, setAppearanceUsed] = useState(false);
  useEffect(() => {
    if (paletteOpen) setPaletteUsed(true);
  }, [paletteOpen]);
  useEffect(() => {
    if (appearanceOpen) setAppearanceUsed(true);
  }, [appearanceOpen]);
  const pathname = usePathname();
  const { accountId, mode, user } = useAccount();
  const demo = mode === "demo";
  // Help & feedback is for signed-in accounts. The demo has help of its own, which reaches nobody.
  const help = mode === "cloud";

  const docked = desktop && wide && !collapsed;
  const sidebarShowing = docked || (desktop && !wide && flyoutOpen);
  useEffect(() => {
    if (NAV_PAGES.includes(pathname)) rememberVisit(pathname);
  }, [pathname]);
  // Each page names its tab (WCAG 2.4.2): the server sends one title for all of them.
  // A page whose title depends on what it shows hands it over (usePageTitle).
  const pageTitle = usePageTitleOverride();
  useDocumentTitle(pageTitle ?? appPageTitle(pathname));
  // Read once, as the app opens: the list is the same for the whole visit.
  const [warmPages] = useState(() => [...WARM_PAGES, ...mostVisited(LEARNED_PAGES, NAV_PAGES, WARM_PAGES)]);
  useIdlePrefetch(warmPages);
  // Once the page has settled, search and Appearance load quietly too, so even
  // a first ⌘K opens at once.
  useEffect(() => {
    const id = window.setTimeout(() => {
      const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
      const warm = () => {
        void loadPalette().catch(() => undefined);
        void loadAppearance().catch(() => undefined);
      };
      if (idle) idle(warm);
      else warm();
    }, 6_000);
    return () => window.clearTimeout(id);
  }, []);

  const setCollapsedPref = useCallback((next: boolean) => {
    setCollapsed(next);
    try {
      window.localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0");
    } catch {
      // Storage is blocked; the choice lasts for this visit.
    }
  }, []);

  function toggleSidebar() {
    if (wide) setCollapsedPref(!collapsed);
    else setFlyoutOpen((o) => !o);
  }

  // ⌘K / Ctrl+K opens the palette.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && !hasOpenOverlay()) {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // Mobile keyboards can shrink just the visual viewport. Track it for
  // fixed dialogs (including portals) without resizing the page underneath.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    let frame = 0;

    const sync = () => {
      const editor = document.activeElement?.matches(
        'textarea, input:not([type]), input:is([type="text"], [type="search"], [type="email"], [type="password"], [type="number"], [type="tel"], [type="url"]), [contenteditable="true"]',
      );
      // Ignore pinch zoom and the small height changes from browser chrome.
      if (editor && Math.abs(viewport.scale - 1) < 0.01 && root.clientHeight - viewport.height > 80) {
        root.style.setProperty("--app-visible-top", `${viewport.offsetTop}px`);
        root.style.setProperty("--app-visible-height", `${viewport.height}px`);
      } else {
        root.style.removeProperty("--app-visible-top");
        root.style.removeProperty("--app-visible-height");
      }
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(sync);
    };
    viewport.addEventListener("resize", schedule);
    viewport.addEventListener("scroll", schedule);
    document.addEventListener("focusin", schedule);
    document.addEventListener("focusout", schedule);
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", schedule);
      viewport.removeEventListener("scroll", schedule);
      document.removeEventListener("focusin", schedule);
      document.removeEventListener("focusout", schedule);
      root.style.removeProperty("--app-visible-top");
      root.style.removeProperty("--app-visible-height");
    };
  }, []);

  // Moving to another page closes anything opened over it.
  useEffect(() => {
    setDrawerOpen(false);
    setFlyoutOpen(false);
  }, [pathname]);

  // A flyout or drawer closes with Escape, and goes when the layout changes.
  useEffect(() => {
    if (!flyoutOpen && !drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (flyoutOpen) setFlyoutOpen(false);
      if (isTopDrawer()) setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flyoutOpen, drawerOpen, isTopDrawer]);
  useEffect(() => {
    if (wide) setFlyoutOpen(false);
    if (desktop) setDrawerOpen(false);
  }, [wide, desktop]);

  const openPalette = () => {
    setDrawerOpen(false);
    setFlyoutOpen(false);
    setPaletteOpen(true);
  };
  const openAppearance = () => {
    setDrawerOpen(false);
    setFlyoutOpen(false);
    setAppearanceOpen(true);
  };

  return (
    // One notification inbox for the whole shell: the bell, its panel and the
    // notifier all read the same evaluation. The feature tour sits over all
    // of it, and its button lives in the top bar. Around them: what the
    // account may open (lib/features.ts) and what the team has sent it.
    <FeatureAccessScope accountId={accountId}>
    {/* Echo's and Focus's runtime controls for this account (Admin Center), asked of the server. */}
    <RuntimeFeaturesProvider key={`features-${accountId ?? mode}`} accountId={accountId} mode={mode} userId={mode === "cloud" ? (user?.id ?? null) : null}>
    <PlatformInbox userId={mode === "cloud" ? (user?.id ?? null) : null}>
    <DemoChrome>
    <NotificationsProvider>
    {/* Project SIGNAL: the account's notifications from the server, shared by the banners, the bell and Settings. */}
    <SignalProvider>
      <MotionConfig reducedMotion="user">
        <WalkthroughProvider>
          {/* Inside the lessons' provider, so the demo's help can open them. */}
          <HelpFeedback enabled={help} demo={demo}>
          {/* Focus Mode: one per account, above every page, so a session survives any navigation. */}
          <FocusProvider key={`focus-${accountId ?? mode}`}>
          {/* Project Echo: one per account too. Independent of Focus: the shell only tells it
              whether a session is going, so its workspace can say so. */}
          <FocusBusy>
          {(focusActive) => (
          <EchoProvider key={`echo-${accountId ?? mode}`} focusActive={focusActive}>
          {/* Daily Capture (Your day), inside Echo's provider: Project ONE shows Echo within it. */}
          <CaptureProvider key={accountId ?? mode}>
          {/* Project LUMEN: tells the lessons what this account can use. */}
          <LumenBridge />
          <div className="app-root relative flex h-[100dvh] overflow-hidden">
            {/* The page-to-page wait. Driven from the tap rather than from the
                router; see `route-transition.tsx`. In Suspense because it reads
                the search params. */}
            <Suspense fallback={null}>
              <RouteTransition />
            </Suspense>

            {/* The environment: each theme's layered backdrop, painted once. */}
            <div aria-hidden className="app-backdrop pointer-events-none fixed inset-0 -z-10" />

            {/* Desktop: the rail, and the sidebar docked beside it. */}
            {desktop && (
              <div className="flex shrink-0 py-3 pl-3">
                <NavRail
                  sidebarOpen={sidebarShowing}
                  onToggleSidebar={toggleSidebar}
                  onOpenPalette={openPalette}
                  onOpenAppearance={openAppearance}
                />
                <AnimatePresence initial={false}>
                  {docked && (
                    <motion.div
                      key="docked-sidebar"
                      className="h-full shrink-0 [overflow-clip-margin:2.5rem] [overflow:clip]"
                      initial={{ width: 0, marginLeft: 0, opacity: 0 }}
                      animate={{ width: "16rem", marginLeft: "0.75rem", opacity: 1 }}
                      exit={{ width: 0, marginLeft: 0, opacity: 0 }}
                      transition={{ duration: 0.3, ease: EASE }}
                    >
                      <Sidebar
                        variant="docked"
                        onCollapse={() => setCollapsedPref(true)}
                        onOpenPalette={openPalette}
                        onOpenAppearance={openAppearance}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* A narrower desktop: the sidebar opens from the rail, over the page. */}
            <AnimatePresence>
              {desktop && !wide && flyoutOpen && (
                <>
                  <motion.div
                    key="flyout-scrim"
                    className="fixed inset-0 z-40 bg-scrim/15"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    onClick={() => setFlyoutOpen(false)}
                  />
                  <motion.div
                    key="flyout"
                    className="fixed bottom-3 left-[6.25rem] top-3 z-50"
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -8 }}
                    transition={{ duration: 0.22, ease: EASE }}
                  >
                    <Sidebar
                      variant="flyout"
                      onNavigate={() => setFlyoutOpen(false)}
                      onOpenPalette={openPalette}
                      onOpenAppearance={openAppearance}
                    />
                  </motion.div>
                </>
              )}
            </AnimatePresence>

            {/* A phone: the sidebar as a drawer. */}
            <AnimatePresence>
              {!desktop && drawerOpen && (
                <>
                  <motion.div
                    key="drawer-scrim"
                    className="fixed inset-0 z-[46] bg-scrim/50 backdrop-blur-[2px]"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setDrawerOpen(false)}
                  />
                  <motion.div
                    key="drawer"
                    className="fixed inset-y-0 left-0 z-[47] max-w-full"
                    initial={{ x: "-100%" }}
                    animate={{ x: 0 }}
                    exit={{ x: "-100%" }}
                    transition={{ type: "spring", damping: 32, stiffness: 320 }}
                  >
                    <Sidebar
                      variant="drawer"
                      onCollapse={() => setDrawerOpen(false)}
                      onNavigate={() => setDrawerOpen(false)}
                      onOpenPalette={openPalette}
                      onOpenAppearance={openAppearance}
                    />
                  </motion.div>
                </>
              )}
            </AnimatePresence>

            {/* The page: the search bar, then the stage. */}
            <div className="flex min-w-0 flex-1 flex-col gap-3 lg:py-3 lg:pl-3 lg:pr-3">
              <Topbar desktop={desktop} drawerOpen={drawerOpen} onOpenDrawer={() => setDrawerOpen(true)} onOpenPalette={openPalette} />
              <main className="app-stage no-scrollbar relative min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
                {/* Bottom padding clears the phone's dock. */}
                <div className="mx-auto w-full max-w-[1480px] px-4 pb-[calc(var(--bottom-nav-h,0px)+1.5rem)] pt-3 sm:px-6 lg:px-8 lg:pb-[max(2.5rem,calc(var(--bottom-nav-h,0px)+1.5rem))] lg:pt-8 2xl:px-10">
                  {demo && <DemoBar />}
                  <TeamBanner />
                  {/* SIGNAL: on the dashboard, for a device not connected yet. */}
                  {mode === "cloud" && user && <ConnectCard key={user.id} />}
                  <PageTransition>
                    <FeatureGate>{children}</FeatureGate>
                  </PageTransition>
                  {demo && <DemoGuideSpace />}
                </div>
              </main>
            </div>

            <QuickActionsDock />
            {/* In-app campaigns and the review invitation wait while a Focus session is
                going or its workspace is open (docs/focus/ARCHITECTURE.md), and while Echo's
                workspace is open (a recording or a confirmation in progress). Account and
                security notices (the team banner, sync and sign-in screens) never wait. */}
            <FocusBusy>
              {(focusBusy) => (
                <EchoBusy>
                  {(echoBusy) => (
                    <>
                      {mode === "cloud" && user && <ReviewInvitation key={user.id} userId={user.id}
                        blocked={drawerOpen || paletteOpen || appearanceOpen || flyoutOpen || focusBusy || echoBusy} />}
                      {mode === "cloud" && user && (
                        <Suspense fallback={null}>
                          <PopupHost key={user.id} userId={user.id} blocked={drawerOpen || paletteOpen || appearanceOpen || flyoutOpen || focusBusy || echoBusy} onOpenAppearance={openAppearance} />
                        </Suspense>
                      )}
                      {/* SIGNAL's banners, under the same holds; Focus's own news still shows during a session. */}
                      {mode === "cloud" && user && <SignalLive key={user.id} blocked={drawerOpen || paletteOpen || appearanceOpen || flyoutOpen || echoBusy} />}
                    </>
                  )}
                </EchoBusy>
              )}
            </FocusBusy>
            {demo ? <DemoGuide /> : <FileJanitor />}

            {(paletteOpen || paletteUsed) && (
              <Suspense fallback={null}>
                <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
              </Suspense>
            )}
            {(appearanceOpen || appearanceUsed) && (
              <Suspense fallback={null}>
                <AppearanceModal open={appearanceOpen} onClose={() => setAppearanceOpen(false)} />
              </Suspense>
            )}
          </div>
          </CaptureProvider>
          </EchoProvider>
          )}
          </FocusBusy>
          </FocusProvider>
          </HelpFeedback>
        </WalkthroughProvider>
      </MotionConfig>
    </SignalProvider>
    </NotificationsProvider>
    </DemoChrome>
    </PlatformInbox>
    </RuntimeFeaturesProvider>
    </FeatureAccessScope>
  );
}
