"use client";

import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import { useAccount, useSyncStatus } from "@/components/account/account-session";
import {
  useNotificationsSource,
  type NotificationsPlatform,
  type NotificationsValue,
} from "@/lib/notifications-source";

export type { NotificationsValue } from "@/lib/notifications-source";

const NotificationsContext = createContext<NotificationsValue | null>(null);

/**
 * The browser's clock, and its ways of coming back into view: a window's
 * focus, and a tab becoming visible again.
 */
const BROWSER: NotificationsPlatform = {
  now: () => Date.now(),
  onWake(callback) {
    const onVisible = () => {
      if (document.visibilityState === "visible") callback();
    };
    window.addEventListener("focus", callback);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", callback);
      document.removeEventListener("visibilitychange", onVisible);
    };
  },
};

/** The shared inbox (lib/notifications-source.ts), for this tab's account. */
function useBrowserNotifications(): NotificationsValue {
  const { mode } = useAccount();
  const { sync } = useSyncStatus();
  return useNotificationsSource({ mode, sync, platform: BROWSER });
}

/**
 * A click on a notification while the app is already open is routed inside the
 * app, as a normal page change. The service worker asks first and only falls
 * back to reloading the window when nothing answers — a page outside the app,
 * say — so a click no longer costs a full reload and the boot screen.
 */
function useNotificationClickRouting() {
  const router = useRouter();
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: unknown; href?: unknown } | null;
      if (!data || data.type !== "chronicle:navigate") return;
      const href = typeof data.href === "string" ? data.href : "";
      // A path inside this site only. `//host` would be another origin.
      if (!href.startsWith("/") || href.startsWith("//")) return;
      router.push(href);
      event.ports[0]?.postMessage("routed");
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    // Messages from the worker are queued until a page says it is listening.
    navigator.serviceWorker.startMessages?.();
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [router]);
}

/**
 * Mounted once, in the app shell. The panel renders through a portal, which
 * keeps React context, so it reads from here as well.
 */
export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const value = useBrowserNotifications();
  useNotificationClickRouting();
  return createElement(NotificationsContext.Provider, { value }, children);
}

/** The shared inbox, settings and clock. Inside `NotificationsProvider` only. */
export function useNotifications(): NotificationsValue {
  const value = useContext(NotificationsContext);
  if (!value) throw new Error("useNotifications must be used within a NotificationsProvider");
  return value;
}

/* ── permission ──────────────────────────────────────────────── */

/**
 * Notification permission, as a value React can render.
 *
 * `denied` is terminal — the spec forbids re-prompting from script — so the UI
 * has to say so rather than offer a button that silently does nothing.
 */
export type PermissionState =
  | "unsupported"
  | "default"
  | "granted"
  | "denied";

function readPermission(): PermissionState {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission as PermissionState;
}

/**
 * One value for the whole page. Each caller used to hold its own copy, so
 * allowing notifications in the settings pane left the notifier still believing
 * the answer was "not yet", and nothing was delivered until a reload. Changes
 * made in the browser's own site settings are picked up as well: live through
 * the Permissions API where it reports them, and on returning to the tab
 * everywhere else.
 */
let permission: PermissionState | null = null;
const permissionListeners = new Set<() => void>();
/**
 * Held on to: a status object nobody references can be garbage collected, and
 * its change events with it.
 */
const permissionStatuses: PermissionStatus[] = [];
let watchingPermission = false;

function publishPermission(next: PermissionState) {
  if (next === permission) return;
  permission = next;
  permissionListeners.forEach((listener) => listener());
}

function watchPermission() {
  if (watchingPermission || typeof window === "undefined") return;
  watchingPermission = true;
  const reread = () => publishPermission(readPermission());
  window.addEventListener("focus", reread);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") reread();
  });
  try {
    void navigator.permissions
      ?.query({ name: "notifications" as PermissionName })
      .then((status) => {
        permissionStatuses.push(status);
        status.addEventListener("change", reread);
      })
      .catch(() => {});
  } catch {
    // No Permissions API; focus and visibility cover it.
  }
}

function subscribePermission(listener: () => void) {
  watchPermission();
  permissionListeners.add(listener);
  return () => {
    permissionListeners.delete(listener);
  };
}

function permissionSnapshot(): PermissionState {
  if (permission === null) permission = readPermission();
  return permission;
}

/** The server never knows; the first client render corrects it. */
const serverPermission = (): PermissionState => "default";

export function useNotificationPermission() {
  const current = useSyncExternalStore(subscribePermission, permissionSnapshot, serverPermission);

  /** Must be called from a real user gesture, or browsers reject it outright. */
  const request = useCallback(async (): Promise<PermissionState> => {
    if (readPermission() === "unsupported") {
      publishPermission("unsupported");
      return "unsupported";
    }
    try {
      const result = (await Notification.requestPermission()) as PermissionState;
      publishPermission(result);
      return result;
    } catch {
      /* Older Safari only supports the callback form; treat a throw as no change. */
      const now = readPermission();
      publishPermission(now);
      return now;
    }
  }, []);

  return { permission: current, request };
}
