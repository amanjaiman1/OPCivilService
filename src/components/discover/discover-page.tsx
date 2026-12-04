"use client";

import type { DiscoverView } from "@/lib/discover/view";
import { AppDiscoverEnv } from "./app-env";
import { Workspace } from "./workspace";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — /discover in the app
   The workspace (workspace.tsx) in the app's own environment
   (app-env.tsx): the account or the demo, its real openers and its
   progress. Release Studio's preview draws the same workspace in its
   own environment instead, and loads none of this file.
   ════════════════════════════════════════════════════════════════ */

export function DiscoverWorkspace({ view }: { view: DiscoverView }) {
  return (
    <AppDiscoverEnv>
      <Workspace view={view} />
    </AppDiscoverEnv>
  );
}
