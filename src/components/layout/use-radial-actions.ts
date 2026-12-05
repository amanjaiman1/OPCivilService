"use client";

import { useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useCapture } from "@/components/capture/capture-provider";
import { useEcho } from "@/components/echo/echo-provider";
import { focusButtonLabel, useFocus } from "@/components/focus/focus-provider";
import { useFeatureAccess } from "@/components/features/feature-access";
import { helpButtonLabel, useHelpFeedback } from "@/components/help/help-feedback";
import { canAccessFeature } from "@/lib/features";
import { ECHO_ACTION, placeActions, type PlacedRadialAction } from "@/lib/radial-actions";
import { beginRouteTransition } from "./route-transition";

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
 * Project LUMEN: whether this account can use Echo now, with voice or typing
 * only, and how to open it, so Echo's lesson matches what the account has and
 * its last step can open the real workspace. Opening never starts the
 * microphone or a download.
 */
export function useEchoForLessons(): { available: boolean; voice: boolean; open: () => void } {
  const { available, inputs, open } = useEcho();
  return { available, voice: available && inputs.voice, open };
}

/** My day: the Daily Journal's browsing pages (entries, topics, analysis). */
export const MY_DAY_HREF = "/journal";

/**
 * The command wheel's actions, bound to the app (lib/radial-actions.ts holds
 * what they are). Each reuses what already does the job: Daily Capture
 * through `useCapture()`, My day through the router (the Daily Journal's own
 * page, no new one), Focus Mode through `useFocus()` (it reopens the session
 * that's going, never starts one), Project Echo through Daily Capture when
 * the account has it (Your day opens with Echo in front, so what Echo saves
 * and what the student types meet in one place) and through `useEcho()`
 * otherwise (its own workspace: no microphone, no download), and Help &
 * feedback through `useHelpFeedback()`, whose unread answers are the one
 * count the wheel shows.
 */
export function useRadialActions(): PlacedRadialAction[] {
  const capture = useCapture();
  const help = useHelpFeedback();
  const access = useFeatureAccess();
  const router = useRouter();
  const pathname = usePathname();
  const { available: captureAvailable, open: openCapture, prepare: prepareCapture } = capture;
  const unseen = help?.unseen ?? 0;
  const openHelp = help?.open;
  const { available: focusAvailable, open: openFocus, prepare: prepareFocus, status: focusStatus } = useFocus();
  const { available: echoAvailable, open: openEcho, prepare: prepareEcho, embeddable } = useEcho();

  return useMemo(
    () =>
      placeActions(
        {
          capture: { available: captureAvailable, run: () => openCapture(), prepare: prepareCapture, testId: "wheel-log-entry" },
          day: {
            available: captureAvailable,
            run: () => {
              if (pathname === MY_DAY_HREF) return;
              beginRouteTransition(MY_DAY_HREF);
              router.push(MY_DAY_HREF);
            },
            prepare: () => router.prefetch(MY_DAY_HREF),
            testId: "wheel-my-day",
          },
          focus: {
            available: focusAvailable,
            run: () => openFocus(),
            prepare: prepareFocus,
            ariaLabel: focusButtonLabel(focusStatus),
            indicator: focusStatus === null ? null : focusStatus === "running" || focusStatus === "break" ? "on" : "paused",
            testId: "wheel-focus",
          },
          // Echo records nothing in the background (closing it stops the microphone), so it has no "going" dot.
          echo: {
            available: echoAvailable,
            run: () => (captureAvailable && embeddable ? openCapture({ view: "echo" }) : openEcho()),
            prepare: () => {
              prepareEcho();
              if (captureAvailable && embeddable) prepareCapture();
            },
            ariaLabel: ECHO_ACTION.ariaLabel,
            testId: "wheel-echo",
          },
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
    [captureAvailable, openCapture, prepareCapture, pathname, router, focusAvailable, openFocus, prepareFocus, focusStatus, echoAvailable, openEcho, prepareEcho, embeddable, openHelp, unseen, access],
  );
}
