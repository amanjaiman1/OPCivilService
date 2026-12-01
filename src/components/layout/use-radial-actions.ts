"use client";

import { useMemo } from "react";
import { useCapture } from "@/components/capture/capture-provider";
import { useFeatureAccess } from "@/components/features/feature-access";
import { helpButtonLabel, useHelpFeedback } from "@/components/help/help-feedback";
import { canAccessFeature } from "@/lib/features";
import { placeActions, type PlacedRadialAction } from "@/lib/radial-actions";

/**
 * The command wheel's actions, bound to the app (lib/radial-actions.ts holds
 * what they are). Each reuses what already does the job: Daily Capture
 * through `useCapture()`, Help & feedback through `useHelpFeedback()`, whose
 * unread answers are the one count the wheel shows.
 */
export function useRadialActions(): PlacedRadialAction[] {
  const capture = useCapture();
  const help = useHelpFeedback();
  const access = useFeatureAccess();
  const { available: captureAvailable, open: openCapture, prepare: prepareCapture } = capture;
  const unseen = help?.unseen ?? 0;
  const openHelp = help?.open;

  return useMemo(
    () =>
      placeActions(
        {
          capture: { available: captureAvailable, run: () => openCapture(), prepare: prepareCapture, testId: "wheel-log-entry" },
          help: {
            // Null where Help & feedback isn't offered: signed out, the demo, a build without accounts.
            available: Boolean(openHelp),
            run: () => openHelp?.(),
            ariaLabel: helpButtonLabel(unseen),
            unread: unseen,
            testId: "help-feedback-button",
          },
        },
        (feature) => canAccessFeature(access, feature),
      ),
    [captureAvailable, openCapture, prepareCapture, openHelp, unseen, access],
  );
}
