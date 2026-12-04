"use client";

import { useMemo } from "react";
import { useCapture } from "@/components/capture/capture-provider";
import { useEcho } from "@/components/echo/echo-provider";
import { focusButtonLabel, useFocus } from "@/components/focus/focus-provider";
import { useFeatureAccess } from "@/components/features/feature-access";
import { helpButtonLabel, useHelpFeedback } from "@/components/help/help-feedback";
import { canAccessFeature } from "@/lib/features";
import { ECHO_ACTION, placeActions, type PlacedRadialAction } from "@/lib/radial-actions";

export type { EchoOffer } from "@/components/echo/echo-provider";

/**
 * What this build offers of Echo (the workspace for this kind of account, for
 * signed-in accounts at all, voice), for a page that explains Echo without
 * opening it. The provider answers from Echo's own switches, so nothing here
 * or in the page works it out again.
 */
export function useEchoOffer() {
  return useEcho().offer;
}

/**
 * The command wheel's actions, bound to the app (lib/radial-actions.ts holds
 * what they are). Each reuses what already does the job: Daily Capture
 * through `useCapture()`, Focus Mode through `useFocus()` (it reopens the
 * session that's going, never starts one), Project Echo through `useEcho()`
 * (it opens the workspace and nothing more: no microphone, no download),
 * Help & feedback through `useHelpFeedback()`, whose unread answers are the
 * one count the wheel shows.
 */
export function useRadialActions(): PlacedRadialAction[] {
  const capture = useCapture();
  const help = useHelpFeedback();
  const access = useFeatureAccess();
  const { available: captureAvailable, open: openCapture, prepare: prepareCapture } = capture;
  const unseen = help?.unseen ?? 0;
  const openHelp = help?.open;
  const { available: focusAvailable, open: openFocus, prepare: prepareFocus, status: focusStatus } = useFocus();
  const { available: echoAvailable, open: openEcho, prepare: prepareEcho } = useEcho();

  return useMemo(
    () =>
      placeActions(
        {
          capture: { available: captureAvailable, run: () => openCapture(), prepare: prepareCapture, testId: "wheel-log-entry" },
          focus: {
            available: focusAvailable,
            run: () => openFocus(),
            prepare: prepareFocus,
            ariaLabel: focusButtonLabel(focusStatus),
            indicator: focusStatus === null ? null : focusStatus === "running" || focusStatus === "break" ? "on" : "paused",
            testId: "wheel-focus",
          },
          // Echo records nothing in the background (closing it stops the microphone), so it has no "going" dot.
          echo: { available: echoAvailable, run: () => openEcho(), prepare: prepareEcho, ariaLabel: ECHO_ACTION.ariaLabel, testId: "wheel-echo" },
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
    [captureAvailable, openCapture, prepareCapture, focusAvailable, openFocus, prepareFocus, focusStatus, echoAvailable, openEcho, prepareEcho, openHelp, unseen, access],
  );
}
