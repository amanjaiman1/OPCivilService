"use client";

import { createContext, useContext } from "react";
import type { AccountMode } from "@/lib/account/session";
import type { AvailabilityContext } from "@/lib/discover/availability";
import type { ProgressStore } from "@/lib/discover/progress";
import type { WalkthroughId } from "@/lib/walkthroughs/types";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — what the workspace needs from around it
   The workspace's pages (workspace.tsx and everything under it) draw a
   view model and nothing else; what they need from the world around
   them comes through this one context:

     the app (app-env.tsx)          the signed-in account or the demo, its
                                    real openers, its progress kept with
                                    the account, and the app's router
     Release Studio's preview       a made-up viewer who has everything,
     (app/release-preview)          progress in memory, openers that only
                                    say what they would do, and links that
                                    move between the preview's own pages

   So the preview shows exactly the components students get, and the app
   never loads any of the preview's code (or the other way round).
   ════════════════════════════════════════════════════════════════ */

/** An opener the dock's wheel has for this account (components/layout/use-radial-actions.ts). */
export interface PlacedOpener {
  id: string;
  run: () => void;
}

export interface DiscoverEnv {
  /** Who is looking: an account, the demo, or the Studio's preview. */
  mode: AccountMode | null;
  accountId: string | null;
  preview: boolean;
  availability: AvailabilityContext;
  /** Where this viewer's progress is kept, and whether it may be written yet. */
  progress: { store: ProgressStore; hydrated: boolean; version: unknown };
  /** The surfaces this account can open (Daily Capture, Focus, Echo, Help). */
  openers: readonly PlacedOpener[];
  openWalkthrough: (id: WalkthroughId) => void;
  /** Whether the app can run Echo's sample here. */
  echoDemoHost: boolean;
  /** Goes to an address of the workspace (or of the app). */
  navigate: (href: string) => void;
  /** The address on screen. */
  pathname: string;
  /** Stills every animation, whatever the device prefers (the preview's switch). */
  forceReducedMotion?: boolean;
}

const DiscoverEnvContext = createContext<DiscoverEnv | null>(null);

export const DiscoverEnvProvider = DiscoverEnvContext.Provider;

export function useDiscoverEnv(): DiscoverEnv {
  const env = useContext(DiscoverEnvContext);
  if (!env) throw new Error("The Discover workspace needs a DiscoverEnvProvider (app-env.tsx, or Release Studio's preview).");
  return env;
}
