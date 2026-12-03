"use client";

import { createContext, useContext } from "react";

/* The handle the dock's bottom sector opens help through: Help & feedback
   for a signed-in account (help-feedback.tsx), the demo's own help
   (demo-help.tsx). Kept apart from both so neither imports the other. */

export type HelpView = "send" | "messages";

export interface HelpValue {
  /** Opens the panel, on "Your messages" when the team has answered something unread, else on a new message. */
  open: (view?: HelpView) => void;
  isOpen: boolean;
  unseen: number;
}

export const HelpContext = createContext<HelpValue | null>(null);

/** Null where help isn't offered: signed out, or a build without accounts. */
export const useHelpFeedback = () => useContext(HelpContext);
