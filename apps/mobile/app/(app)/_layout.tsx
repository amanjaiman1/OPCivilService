/*
 * The signed-in part of the app: every page inside the shell (top bar,
 * drawer, dock), at the web's addresses.
 *
 * Until sign-in and sync exist natively (05C), only development and preview
 * builds open it (PREVIEW_BUILD), with the demo's sample account in memory on the web references'
 * clock (src/dev/preview-data.ts), exactly as the web's demo shows it.
 * Links to pages the native app doesn't have yet do nothing there. Daily
 * Capture opens from the dock and Home, and saves into the same memory.
 */
import { useCallback, useEffect } from "react";
import { StyleSheet } from "react-native";
import { Redirect, Stack, usePathname, useRouter, type Href } from "expo-router";
import { MOTION } from "@/lib/design/motion";
import { loadPreviewAccount, PREVIEW_BUILD, PREVIEW_NOW } from "~/dev/preview-data";
import { FixedClock } from "~/lib/clock";
import { AppShell } from "~/shell/AppShell";
import { NATIVE_PAGES, pathOf } from "~/shell/routes";

export default function AppLayout() {
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (PREVIEW_BUILD) void loadPreviewAccount();
  }, []);
  const navigate = useCallback(
    (href: string) => {
      if (NATIVE_PAGES.has(pathOf(href))) router.navigate(href as Href);
    },
    [router],
  );

  if (!PREVIEW_BUILD) return <Redirect href="/" />;

  return (
    <FixedClock at={PREVIEW_NOW}>
      <AppShell
        pathname={pathname}
        onNavigate={navigate}
        // The demo is signed out: the logo shows beside the menu, and Help & feedback is for signed-in accounts.
        account={{ signedIn: false, status: "Sample account, nothing is saved", tone: "muted" }}
      >
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: styles.transparent,
            animation: "fade",
            animationDuration: MOTION.shell.pageEnter.duration,
          }}
        />
      </AppShell>
    </FixedClock>
  );
}

const styles = StyleSheet.create({
  transparent: { backgroundColor: "transparent" },
});
