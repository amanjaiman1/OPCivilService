/* ════════════════════════════════════════════════════════════════
   WHAT POPUP STUDIO'S FIGURES MEAN
   Every figure is a count of receipt rows (one per account, campaign and
   delivery version) or of answers. Unique figures count accounts once,
   however often they acted or retried. Test sends are never counted.
   These definitions are shown beside the figures, word for word.
   ════════════════════════════════════════════════════════════════ */

import type { PopupFigures } from "./types";

export interface MetricDefinition {
  label: string;
  definition: string;
}

export const METRICS: Record<keyof PopupFigures | "estimate" | "ctr" | "ackRate" | "responseRate", MetricDefinition> = {
  estimate: {
    label: "Eligible audience (estimate)",
    definition: "Accounts that match the audience now, as far as the database can tell. Not everyone opens the app while a campaign runs.",
  },
  reached: { label: "Reached", definition: "Accounts on whose screen the campaign actually appeared at least once. Downloading it isn't counted: only a confirmed showing is." },
  impressions: { label: "Impressions", definition: "Confirmed showings, counting every time it appeared for an account." },
  acknowledged: { label: "Acknowledged", definition: "Accounts that pressed Got it (or a Got it button)." },
  primary: { label: "Primary button", definition: "Accounts that pressed the main button, counted once each." },
  secondary: { label: "Secondary button", definition: "Accounts that pressed the second button, counted once each." },
  postVideo: { label: "After-video button", definition: "Accounts that pressed the button shown after the video." },
  completed: { label: "Opened the destination", definition: "Accounts whose app reached the page or panel a button opened." },
  dismissed: { label: "Don't show again", definition: "Accounts that asked never to see this campaign again." },
  snoozedAccounts: { label: "Snoozed", definition: "Accounts that chose Remind me later, Remind me tomorrow or Watch later at least once." },
  snoozes: { label: "Snoozes", definition: "Every time a snooze was chosen. A student may snooze at most three times." },
  watchLater: { label: "Watch later", definition: "Accounts that chose Watch later." },
  responded: { label: "Answered", definition: "Accounts that answered at least one question in the campaign." },
  videoRequested: { label: "Pressed play", definition: "Accounts that pressed play on the video's poster, which asks YouTube for the player." },
  videoStarted: { label: "Playback started", definition: "Accounts whose YouTube player reported that it started playing." },
  videoEnded: {
    label: "Reached the end",
    definition: "Accounts whose player reported the end of the video. It doesn't prove every second was watched: the end can be reached by skipping.",
  },
  videoFailed: { label: "Couldn't play", definition: "Accounts whose player reported an error, or that YouTube refused. The error codes are below." },
  videoExternal: { label: "Opened on YouTube", definition: "Accounts that followed Watch on YouTube." },
  ctr: { label: "Click-through", definition: "Accounts that pressed the main button, divided by accounts reached." },
  ackRate: { label: "Acknowledgement rate", definition: "Accounts that acknowledged, divided by accounts reached." },
  responseRate: { label: "Response rate", definition: "Accounts that answered, divided by accounts reached." },
};

/** A share, or null when there is nothing to divide by (shown as "No data", never as 0%). */
export function rate(part: number, whole: number): number | null {
  if (!Number.isFinite(part) || !Number.isFinite(whole) || whole <= 0) return null;
  return Math.max(0, Math.min(1, part / whole));
}

export function percent(r: number | null): string {
  if (r === null) return "No data";
  const p = r * 100;
  return `${p >= 10 || p === 0 ? Math.round(p) : p.toFixed(1)}%`;
}

/** The video figures are YouTube's player reporting to this app, never YouTube's own view counts. */
export const VIDEO_CAVEAT =
  "These come from YouTube's player in each student's app, through YouTube's IFrame Player API. They are not YouTube's view counts, and a browser that blocks the API's script still plays the video but reports only the press of play.";

export const NO_DATA = "No data yet";
