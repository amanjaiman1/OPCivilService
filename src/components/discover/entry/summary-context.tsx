"use client";

import { createContext, useContext, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { DiscoverSummary } from "@/lib/discover/summary";
import { usePlatformUpdates } from "@/lib/platform/live-updates";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the releases, for every page of the app
   The app's layout reads the published releases on the server
   (lib/release-studio/published.ts) and hands them to every page
   here: Home's card, Help & feedback, Settings and the popup host all
   read the same small list, with no request of their own, so nothing
   appears late or moves a page. Null where Discover is off (production
   unless set to live): then no entry point draws anything.

   When Release Studio publishes, rolls back, archives or links an
   announcement, every open app hears it (the `discover` live area) and
   reloads the layout's answer, which the publication has just renewed.
   ════════════════════════════════════════════════════════════════ */

const SummaryContext = createContext<DiscoverSummary | null>(null);

export function useDiscoverSummary(): DiscoverSummary | null {
  return useContext(SummaryContext);
}

/** After the database's word, Release Studio clears the pages' cache; the reload waits for that, and asks once more. */
const RELOAD_AFTER_MS = [1_500, 8_000] as const;

function LiveReleases() {
  const router = useRouter();
  const timers = useRef<number[]>([]);
  usePlatformUpdates(
    ["discover"],
    () => {
      timers.current.forEach((t) => window.clearTimeout(t));
      timers.current = RELOAD_AFTER_MS.map((ms) => window.setTimeout(() => router.refresh(), ms));
    },
    true,
  );
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  return null;
}

export function DiscoverSummaryProvider({ summary, children }: { summary: DiscoverSummary | null; children: React.ReactNode }) {
  return (
    <SummaryContext.Provider value={summary}>
      {summary?.source === "published" && <LiveReleases />}
      {children}
    </SummaryContext.Provider>
  );
}
