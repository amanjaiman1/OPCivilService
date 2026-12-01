/*
 * The design gate's screens, one link each, in development and preview
 * builds (src/dev/gate.ts): `gate?theme=lavender|light|dark&reduced=1&open=…`.
 *
 * - `open=welcome` and `open=login` draw the signed-out screens here, as a
 *   signed-out phone shows them.
 * - Anything else loads the demo's sample account, sets the theme, and
 *   opens a fresh Home with the request for the shell: the drawer, an
 *   overlay, or Daily Capture at a section, scrolled as the web reference was.
 *
 * Store builds have no such route: it sends them home.
 */
import { useEffect } from "react";
import { LogBox } from "react-native";
import { Redirect, useLocalSearchParams, useRouter, type Href } from "expo-router";
import { parseSection } from "@/lib/daily-capture";
import { useChronicle } from "@/lib/store";
import type { ThemeMode } from "@/lib/types";
import { LoginScreen, WelcomeScreen } from "~/account/AuthScreens";
import { BootScreen } from "~/account/screens";
import { requestGate, type GateOpen } from "~/dev/gate";
import { loadPreviewAccount, PREVIEW_BUILD } from "~/dev/preview-data";

const OPENS: readonly GateOpen[] = ["home", "drawer", "drawer-end", "appearance", "search", "notifications", "account-menu", "capture"];
const THEMES: readonly ThemeMode[] = ["lavender", "light", "dark"];

export default function Gate() {
  const params = useLocalSearchParams<{ theme?: string; reduced?: string; open?: string; section?: string; scroll?: string }>();
  const router = useRouter();
  const theme = THEMES.find((t) => t === params.theme) ?? "lavender";
  const reduced = params.reduced === "1";
  const signedOut = params.open === "welcome" || params.open === "login";

  useEffect(() => {
    if (!PREVIEW_BUILD) return;
    // Development builds' warning toasts would sit over the evidence.
    LogBox.ignoreAllLogs(true);
    let live = true;
    void (async () => {
      // The sample brings its own theme: set the asked one after it.
      if (!signedOut) await loadPreviewAccount();
      if (!live) return;
      const store = useChronicle.getState();
      store.setThemeMode(theme);
      store.setReduceTransparency(reduced);
      if (signedOut) return;
      const open = OPENS.find((o) => o === params.open) ?? "home";
      const scroll = Number(params.scroll);
      requestGate({ open, section: params.section ? parseSection(params.section) : undefined, scroll: Number.isFinite(scroll) && scroll > 0 ? scroll : undefined });
      router.replace("/dashboard" as Href);
    })();
    return () => {
      live = false;
    };
  }, [theme, reduced, signedOut, params.open, params.section, params.scroll, router]);

  if (!PREVIEW_BUILD) return <Redirect href="/" />;
  if (params.open === "welcome") return <WelcomeScreen onSignIn={() => {}} notice={null} />;
  if (params.open === "login") return <LoginScreen info={null} />;
  return <BootScreen />;
}
