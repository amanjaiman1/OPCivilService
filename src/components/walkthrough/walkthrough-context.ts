"use client";

import { createContext, useContext } from "react";
import type { WalkthroughId } from "@/lib/walkthroughs/types";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — the handle
   What a page, a form or a button needs to open a walkthrough, kept
   apart from the provider so importing it pulls in no animation code.
   The provider (walkthrough-provider.tsx) fills it in and loads the
   player only when one opens.
   ════════════════════════════════════════════════════════════════ */

export interface WalkthroughContextValue {
  /** Open a walkthrough by id, from the start (or its resume point). */
  open: (id: WalkthroughId) => void;
  /** Start downloading the player, so opening is instant. */
  prepare: () => void;
  /**
   * Tell the provider a form is on screen, so it can offer or launch the
   * form's walkthrough on first use. Returns a cleanup to call when the form
   * closes. `ready` is false while the form is loading or in error.
   */
  registerForm: (form: string, ready: boolean) => () => void;
  /** The walkthrough for the current page, if any, and whether it's unwatched. */
  contextual: { id: WalkthroughId; unwatched: boolean } | null;
  /** A walkthrough is open right now. */
  isOpen: boolean;
}

export const WalkthroughContext = createContext<WalkthroughContextValue | null>(null);

export function useWalkthrough(): WalkthroughContextValue {
  const ctx = useContext(WalkthroughContext);
  if (!ctx) throw new Error("useWalkthrough must be used within a WalkthroughProvider");
  return ctx;
}

/**
 * The same handle, or null outside the student app (the Admin Center and
 * the public site have no walkthroughs). For shared parts such as the page
 * header, which render in both.
 */
export function useOptionalWalkthrough(): WalkthroughContextValue | null {
  return useContext(WalkthroughContext);
}
