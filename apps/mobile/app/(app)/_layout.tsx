/*
 * The signed-in part of the app (the web's RequireAccount,
 * components/account/require-account.tsx): every page inside the shell (top
 * bar, drawer, dock), at the web's addresses, for the account signed in.
 *
 * - Signed in on this phone before: the account opens at once from the copy
 *   kept here, while the session is confirmed in the background. Offline,
 *   an expired token doesn't lock anyone out of their own data.
 * - Signed out: off to the welcome screen, or to sign-in when the session
 *   ended by itself ("Your session ended").
 * - A Super Admin: that account runs the platform and has no chronicle;
 *   the Admin Center is on the web.
 * - A build without accounts (no Supabase configured): development and
 *   preview builds open the demo's sample account in memory, on the web
 *   references' clock (src/dev/preview-data.ts), as the web's demo shows it.
 *
 * Links to pages the native app doesn't have yet do nothing.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { StyleSheet } from "react-native";
import { Redirect, Stack, usePathname, useRouter, type Href } from "expo-router";
import { ExternalLink, LogOut, ShieldCheck } from "lucide-react-native";
import { readStoredSessionUser } from "@/lib/auth/controller";
import { describeSync } from "@/lib/account/sync-label";
import { useAccountKind } from "@/lib/platform/account-kind";
import { MOTION } from "@/lib/design/motion";
import { useChronicle } from "@/lib/store";
import { AccountMenu } from "~/account/AccountMenu";
import { AccountSession, StaticAccountProvider, useAccount, useDemoSession, useSyncStatus } from "~/account/AccountSession";
import { openOnWeb } from "~/account/AuthScreens";
import { WEB_ORIGIN, useAuth, type AccountUser } from "~/account/AuthProvider";
import { BootScreen, StatusScreen } from "~/account/screens";
import { SyncGuard } from "~/account/SyncGuard";
import { TeamInboxProvider } from "~/notifications/TeamInbox";
import { Button } from "~/components/Button";
import { Text } from "~/components/Text";
import { loadPreviewAccount, PREVIEW_BUILD, PREVIEW_NOW } from "~/dev/preview-data";
import { ClockProvider, FixedClock } from "~/lib/clock";
import { AppShell } from "~/shell/AppShell";
import { NATIVE_PAGES, pathOf } from "~/shell/routes";

/** Where the gate sends someone signed out: as the web's gate does. */
function signedOutLanding(auth: ReturnType<typeof useAuth>): Href {
  if (auth.endedReason === "signedOut") return (auth.landing ?? "/welcome") as Href;
  if (auth.endedReason === "ended") return "/login?ended=1" as Href;
  return "/welcome";
}

export default function AppLayout() {
  const auth = useAuth();
  // The session saved on this phone, read once: the account opens from it while the server confirms it.
  const [saved] = useState<AccountUser | null>(() => (auth.cloudEnabled ? readStoredSessionUser() : null));

  if (!auth.cloudEnabled) return PREVIEW_BUILD ? <DemoApp /> : <Redirect href="/" />;
  if (auth.status === "signedOut") return <Redirect href={signedOutLanding(auth)} />;
  const user = auth.status === "signedIn" ? auth.user : saved;
  if (!user) return <BootScreen />;
  return <AccountGate key={user.id} user={user} />;
}

function AccountGate({ user }: { user: AccountUser }) {
  const kind = useAccountKind(user.id);
  if (kind === "checking") return <BootScreen />;
  if (kind === "admin") return <SuperAdminScreen />;
  return (
    <AccountSession accountId={user.id} mode="cloud" user={user}>
      <ClockProvider>
        <SessionShell />
      </ClockProvider>
    </AccountSession>
  );
}

/** A Super Admin account runs the platform: it has no chronicle, and the Admin Center is on the web only. */
function SuperAdminScreen() {
  const auth = useAuth();
  return (
    <StatusScreen
      icon={ShieldCheck}
      title="This account runs the platform"
      body={
        <Text size={14} leading={1.625} alpha={0.6} style={styles.centre}>
          It has no chronicle of its own. The Admin Center is in the web app.
        </Text>
      }
    >
      {WEB_ORIGIN ? <Button label="Open the Admin Center" iconAfter={ExternalLink} onPress={() => openOnWeb("/admin")} style={styles.stretch} /> : null}
      <Button variant="ghost" label="Sign out" icon={LogOut} onPress={() => void auth.signOut()} style={styles.stretch} />
    </StatusScreen>
  );
}

/** The demo's sample account, in development and preview builds without accounts. */
function DemoApp() {
  const demo = useDemoSession();
  useEffect(() => {
    void loadPreviewAccount();
  }, []);
  return (
    <StaticAccountProvider value={demo.value} status={demo.status}>
      <FixedClock at={PREVIEW_NOW}>
        <SessionShell />
      </FixedClock>
    </StaticAccountProvider>
  );
}

/** The shell around the pages, for the account in the session above it. */
function SessionShell() {
  const pathname = usePathname();
  const router = useRouter();
  const { accountId, mode, user, flush, syncNow } = useAccount();
  const { sync } = useSyncStatus();
  const profileName = useChronicle((s) => s.profile.name);
  const [menuOpen, setMenuOpen] = useState(false);
  const status = describeSync(sync, mode);
  const navigate = useCallback(
    (href: string) => {
      if (NATIVE_PAGES.has(pathOf(href))) router.navigate(href as Href);
    },
    [router],
  );
  const capture = useMemo(() => ({ accountId, mode, flush, syncNow, sync }), [accountId, mode, flush, syncNow, sync]);
  const actions = useMemo(() => ({ onAccount: () => setMenuOpen(true) }), []);

  return (
    // What the team has sent this account: announcements, the notice (cloud accounts only).
    <TeamInboxProvider userId={mode === "cloud" ? (user?.id ?? null) : null}>
      <AppShell
        pathname={pathname}
        onNavigate={navigate}
        // Without an account (the demo), the logo shows beside the menu, and Help & feedback is for signed-in accounts.
        account={{ signedIn: mode === "cloud", status: status.label, tone: status.tone, name: profileName || user?.name || "Your account" }}
        capture={capture}
        actions={actions}
      >
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: styles.transparent,
            animation: "fade",
            animationDuration: MOTION.shell.pageEnter.duration,
          }}
        />
        <SyncGuard />
        <AccountMenu open={menuOpen} onClose={() => setMenuOpen(false)} onNavigate={navigate} />
      </AppShell>
    </TeamInboxProvider>
  );
}

const styles = StyleSheet.create({
  transparent: { backgroundColor: "transparent" },
  centre: { textAlign: "center" },
  stretch: { alignSelf: "stretch" },
});
