"use client";

import { createContext, useContext } from "react";
import type { LearningMode, WalkthroughId } from "@/lib/walkthroughs/types";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — the handle
   What a page, a form or a button needs to open a lesson, kept apart
   from the provider so importing it pulls in no animation code. The
   provider (walkthrough-provider.tsx) fills it in and loads the lesson
   player only when one opens.
   ════════════════════════════════════════════════════════════════ */

/** How a lesson opens: its introduction (the default), or straight into a way to learn. */
export type OpenView = "intro" | LearningMode;

/** What the app tells the lessons about itself (lumen-bridge.tsx), so a lesson matches what this account can use. */
export interface LearningAvailability {
  /** Echo is offered to this account. */
  echo: boolean;
  /** Echo's voice is offered too. */
  voice: boolean;
  /** Focus Mode is offered. */
  focus: boolean;
  /** Help & feedback can be reached. */
  help: boolean;
  /** A signed-in account, which can review DoOrDie. */
  account: boolean;
}

/** Real workspaces a lesson's last step can open. Registered by the bridge; nothing starts in them by itself. */
export type Opener = "echo" | "focus";

export interface WalkthroughContextValue {
  /** Open a lesson by id: its introduction unless a way to learn is named. */
  open: (id: WalkthroughId, view?: OpenView) => void;
  /** Start downloading the lesson player, so opening is instant. */
  prepare: () => void;
  /**
   * Tell the provider a form is on screen, so it can offer the form's lesson
   * on first use. Returns a cleanup to call when the form closes. `ready` is
   * false while the form is loading or in error.
   */
  registerForm: (form: string, ready: boolean) => () => void;
  /** The lesson a registered form should offer inside itself right now, if any. */
  formOffer: { form: string; id: WalkthroughId; take: () => void; dismiss: () => void } | null;
  /** The lesson for the current page, if any, and whether it's unfinished. */
  contextual: { id: WalkthroughId; unwatched: boolean } | null;
  /** A lesson covers the app right now (its introduction, Show me or Let me try). */
  isOpen: boolean;
  /** Anything of Lumen is showing, the light coach and offer cards included: campaigns wait. */
  busy: boolean;
  availability: LearningAvailability;
  /** For the bridge only: what this account can use, and how to open Echo and Focus Mode. */
  connect: (availability: LearningAvailability, openers: Partial<Record<Opener, () => void>>) => void;
}

export const WalkthroughContext = createContext<WalkthroughContextValue | null>(null);

export function useWalkthrough(): WalkthroughContextValue {
  const ctx = useContext(WalkthroughContext);
  if (!ctx) throw new Error("useWalkthrough must be used within a WalkthroughProvider");
  return ctx;
}

/**
 * The same handle, or null outside the student app (the Admin Center and
 * the public site have no lessons). For shared parts such as the page
 * header, which render in both.
 */
export function useOptionalWalkthrough(): WalkthroughContextValue | null {
  return useContext(WalkthroughContext);
}
