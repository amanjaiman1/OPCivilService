"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { WifiOff } from "lucide-react";
import { useOffline } from "@/lib/pwa";
import { retryPushRelease } from "@/lib/push";
import { InstallPrompt } from "./install-prompt";
import { ThemeColorSync } from "./theme-color-sync";
import { ThemeModeSync } from "./theme-mode-sync";
import { UpdateFallback } from "./update-entry";

/**
 * Everything the installed app needs on top of the normal page tree:
 *   • the service worker registration and a newer version waiting (REVEL:
 *     the top bar shows it, components/pwa/update-entry.tsx; this layer
 *     shows it only where there's no top bar, the sign-in screens), and
 *   • an offline indicator (the app keeps working — data lives locally).
 *
 * Rendered once, from `(product)/layout.tsx`, outside the auth gate so it is
 * present on the sign-in screen too. The public marketing pages don't load it.
 */
export function PwaLayer() {
  const offline = useOffline();

  // A sign-out on this device that couldn't end its push subscription (the
  // browser was offline, or closed straight after) finishes the job now, once
  // the page has settled.
  useEffect(() => {
    const id = window.setTimeout(() => void retryPushRelease(), 4_000);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <>
      <ThemeModeSync />
      <ThemeColorSync />
      <InstallPrompt />
      <UpdateFallback />

      <AnimatePresence>
        {offline && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.22 }}
            className="pointer-events-none fixed left-1/2 top-3 z-[70] -translate-x-1/2"
          >
            <span className="flex items-center gap-2 rounded-full border border-line bg-card/95 px-3.5 py-1.5 text-xs text-paper/70 shadow-soft backdrop-blur-xl">
              <WifiOff className="h-3.5 w-3.5 text-paper/45" />
              Offline — saved on this device
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
