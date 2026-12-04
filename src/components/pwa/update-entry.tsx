"use client";

import { lazy, Suspense, useEffect, useSyncExternalStore } from "react";

/* ════════════════════════════════════════════════════════════════
   REVEL — where the update is shown, and when its code loads
   Every page of the app mounts these, so they stay small: once the
   page is idle they load the watcher of the existing service worker
   (lib/app-update.ts), and the capsule itself (update-capsule.tsx)
   only once a newer version is waiting, which is rare. The top bar holds the update (UpdateSlot, and
   UpdateBanner under the bar on a phone); the layer under every page
   shows it only where no top bar is mounted (UpdateFallback, the
   sign-in screens).
   ════════════════════════════════════════════════════════════════ */

const Capsule = lazy(() => import("./update-capsule").then((m) => ({ default: m.CapsuleSlot })));
const Banner = lazy(() => import("./update-capsule").then((m) => ({ default: m.CapsuleBanner })));
const Fallback = lazy(() => import("./update-capsule").then((m) => ({ default: m.CapsuleFallback })));

/* The top bars mounted now: the fallback shows only while there's none. */
let hosts = 0;
const hostListeners = new Set<() => void>();
const hostCount = () => hosts;
function subscribeHosts(l: () => void) {
  hostListeners.add(l);
  return () => {
    hostListeners.delete(l);
  };
}

/* The watcher, loaded once the page is idle: an update never competes with the page's own loading. */
type Watcher = typeof import("@/lib/app-update");
let watcher: Watcher | null = null;
let loading = false;
const relay = new Set<() => void>();
const notify = () => relay.forEach((l) => l());
function watch() {
  if (loading) return;
  loading = true;
  void import("@/lib/app-update").then(
    (m) => {
      watcher = m;
      m.subscribeUpdates(notify);
      m.startUpdates();
      notify();
    },
    () => {
      loading = false;
    },
  );
}
function subscribePhase(l: () => void) {
  relay.add(l);
  return () => {
    relay.delete(l);
  };
}
const phaseNow = () => watcher?.currentUpdate().phase ?? "none";

/** Whether a newer version is waiting, or the update has something to say: only then is the capsule loaded. */
function useUpdateShown(): boolean {
  useEffect(() => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(watch, { timeout: 3000 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(watch, 1200);
    return () => window.clearTimeout(t);
  }, []);
  return useSyncExternalStore(subscribePhase, phaseNow, () => "none") !== "none";
}

/** The update's place in the top bar. */
export function UpdateSlot({ desktop }: { desktop: boolean }) {
  useEffect(() => {
    hosts += 1;
    hostListeners.forEach((l) => l());
    return () => {
      hosts -= 1;
      hostListeners.forEach((l) => l());
    };
  }, []);
  if (!useUpdateShown()) return null;
  return (
    <Suspense fallback={null}>
      <Capsule desktop={desktop} />
    </Suspense>
  );
}

/** On a phone, the banner under the top bar. */
export function UpdateBanner() {
  if (!useUpdateShown()) return null;
  return (
    <Suspense fallback={null}>
      <Banner />
    </Suspense>
  );
}

/** Where there's no top bar (sign-in, the account's own screens). */
export function UpdateFallback() {
  const hostsNow = useSyncExternalStore(subscribeHosts, hostCount, () => 0);
  const shown = useUpdateShown();
  if (hostsNow > 0 || !shown) return null;
  return (
    <Suspense fallback={null}>
      <Fallback />
    </Suspense>
  );
}
