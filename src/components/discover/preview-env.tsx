"use client";

import { useMemo, useState } from "react";
import type { AvailabilityContext } from "@/lib/discover/availability";
import { createProgressStore } from "@/lib/discover/progress";
import { DiscoverEnvProvider, type DiscoverEnv, type PlacedOpener } from "./env";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the workspace in Release Studio's preview
   The real workspace (workspace.tsx) around a made-up viewer: a
   student who has everything (or a demo visitor), progress in memory
   for this preview only, openers that say what they'd open instead of
   opening it, and links that move between the preview's own pages.
   Nothing here reaches an account, the store, sync or the network.
   ════════════════════════════════════════════════════════════════ */

const PREVIEW_ACCOUNT = "release-studio-preview";

export type PreviewViewer = "student" | "demo";

export function PreviewDiscoverEnv({
  viewer,
  pathname,
  onNavigate,
  onSay,
  reducedMotion,
  children,
}: {
  viewer: PreviewViewer;
  pathname: string;
  onNavigate: (href: string) => void;
  /** What a button would do in the app, for the Studio to say. */
  onSay: (what: string) => void;
  reducedMotion: boolean;
  children: React.ReactNode;
}) {
  // One memory per viewer, for as long as the preview is open: finishing a chapter here marks it done here only.
  const [stores] = useState(() => ({
    student: createProgressStore({ mode: null, accountId: null, activeAccount: () => null }),
    demo: createProgressStore({ mode: "demo", accountId: null, activeAccount: () => null }),
  }));
  const env = useMemo<DiscoverEnv>(() => {
    const availability: AvailabilityContext = {
      viewer,
      mode: viewer === "demo" ? "demo" : "cloud",
      accountId: PREVIEW_ACCOUNT,
      access: { has: () => true, source: "release-studio-preview" },
      runtime: { features: { focus: true, echo: { workspace: true, typed: true, voice: true, execution: true }, recovery: 0 }, known: true, server: true },
      build: { echoWorkspace: true, echoForAccounts: true, echoVoice: true, focus: true, focusForAccounts: true },
      device: { echoVoice: "unknown" },
      permissions: null,
    };
    const opener = (id: string, what: string): PlacedOpener => ({ id, run: () => onSay(`In the app, this opens ${what}.`) });
    return {
      mode: viewer === "demo" ? "demo" : "cloud",
      accountId: PREVIEW_ACCOUNT,
      preview: true,
      availability,
      progress: { store: stores[viewer], hydrated: true, version: viewer },
      openers: [opener("capture", "Daily Capture"), opener("focus", "Focus Mode"), opener("echo", "Echo"), opener("help", "Help & feedback")],
      openWalkthrough: (id) => onSay(`In the app, this plays the "${id}" walkthrough.`),
      echoDemoHost: false,
      navigate: onNavigate,
      pathname,
      forceReducedMotion: reducedMotion,
    };
  }, [viewer, stores, onNavigate, onSay, pathname, reducedMotion]);
  return <DiscoverEnvProvider value={env}>{children}</DiscoverEnvProvider>;
}
