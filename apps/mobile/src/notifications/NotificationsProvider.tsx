/*
 * The account's notification inbox for the shell (the web's
 * NotificationsProvider, components/notifications/use-notifications.ts):
 * the shared source (lib/notifications-source.ts) on the app's clock, which
 * is read again each minute and whenever the app comes back to the
 * foreground, as a browser tab's focus does. The bell's count and the
 * notification centre read it from here.
 *
 * The web's provider also routes taps on system notifications and asks for
 * permission to show them; the app shows none yet (push is not built).
 */
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { AppState } from "react-native";
import type { AccountMode } from "@/lib/account/session";
import { useNotificationsSource, type NotificationsPlatform, type NotificationsValue } from "@/lib/notifications-source";
import { useClock } from "~/lib/clock";

const NotificationsContext = createContext<NotificationsValue | null>(null);

export function NotificationsProvider({
  mode,
  sync,
  children,
}: {
  mode: AccountMode;
  /** The session's sync status: the daily tidy of read state waits for the first sync. */
  sync: { status: string; lastSyncedAt?: string | null };
  children: ReactNode;
}) {
  const clock = useClock();
  const platform = useMemo<NotificationsPlatform>(
    () => ({
      now: () => clock.now().getTime(),
      onWake(callback) {
        const sub = AppState.addEventListener("change", (state) => {
          if (state === "active") callback();
        });
        return () => sub.remove();
      },
    }),
    [clock],
  );
  const status = useMemo(() => ({ status: sync.status, lastSyncedAt: sync.lastSyncedAt ?? null }), [sync.status, sync.lastSyncedAt]);
  const value = useNotificationsSource({ mode, sync: status, platform });
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

/** The shared inbox, settings and clock. Inside `NotificationsProvider` only. */
export function useNotifications(): NotificationsValue {
  const value = useContext(NotificationsContext);
  if (!value) throw new Error("useNotifications must be used inside a <NotificationsProvider>.");
  return value;
}
