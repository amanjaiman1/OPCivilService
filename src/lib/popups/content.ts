/* Popup Studio's fixed lists, in the words the Admin Center and the app show. */

import type {
  AudienceType,
  CampaignState,
  DeliveryMode,
  DismissOption,
  PopupCategory,
  PopupLayout,
  PopupPlatform,
  PopupPriority,
  PopupTone,
} from "./types";

export const STATE_LABEL: Record<CampaignState, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  live: "Live",
  paused: "Paused",
  ended: "Ended",
  expired: "Expired",
  archived: "Archived",
};

export const PRIORITY: Record<PopupPriority, { label: string; description: string }> = {
  low: { label: "Low", description: "Waits behind everything else. After three days waiting it counts as normal." },
  normal: { label: "Normal", description: "At most one normal or low popup per student per day." },
  high: { label: "High", description: "Its own daily allowance, so it doesn't use up a normal one." },
  critical: { label: "Critical", description: "Operational news only. May appear while the app is open, at a safe moment. Super Admins publish it." },
};

export const MODE: Record<DeliveryMode, { label: string; description: string }> = {
  once: { label: "Once after publication", description: "At each student's first opening after it goes live. Not again unless they snooze it." },
  daily: { label: "Once a day", description: "At the first opening of each day in the student's time zone, while it runs." },
  until_ack: { label: "Until acknowledged", description: "At later openings until the student presses Got it, with a pause between and a limit on how often." },
  welcome: { label: "Welcome", description: "Once, to accounts within an age you choose: new students in their first days." },
  window: { label: "Scheduled reminder", description: "Once a day, at an opening inside a daily time window in the student's time zone." },
  contextual: { label: "When a section opens", description: "When the student opens a part of the app you choose, never over a form." },
  test: { label: "Test campaign", description: "Only for accounts on the test list. Never in the figures." },
};

export const CATEGORY_LABEL: Record<PopupCategory, string> = {
  feature: "New feature",
  announcement: "Announcement",
  maintenance: "Maintenance",
  welcome: "Welcome",
  discovery: "Feature discovery",
  survey: "Survey",
  poll: "Poll",
  celebration: "Celebration",
  exam: "Exam reminder",
  video: "Video",
  notice: "Notice",
};

export const LAYOUT: Record<PopupLayout, { label: string; description: string }> = {
  compact: { label: "Compact", description: "A small card for a sentence or two." },
  standard: { label: "Standard", description: "The usual size, for most messages." },
  large: { label: "Large", description: "Room for media beside or above longer text." },
  media: { label: "Media first", description: "The image or illustration runs edge to edge at the top." },
  video: { label: "Video first", description: "Sized around the video, with the text below." },
  minimal: { label: "Minimal", description: "Text and buttons only: the icon and media are left out." },
  celebration: { label: "Celebration", description: "Centred, with a soft glow in the accent." },
  urgent: { label: "Urgent", description: "A stronger edge for something that needs action. Keep it rare." },
};

export const TONE_LABEL: Record<PopupTone, string> = {
  accent: "Theme accent",
  positive: "Positive",
  warning: "Warning",
  danger: "Danger",
  info: "Information",
};

export const AUDIENCE: Record<AudienceType, { label: string; description: string }> = {
  all: { label: "Every student", description: "Every account that isn't suspended." },
  new: { label: "New students", description: "Accounts created in the last few days." },
  active: { label: "Regular students", description: "Seen in the app within the days you choose before this visit." },
  inactive: { label: "Returning after a break", description: "Back after at least the days you choose away." },
  accounts: { label: "Chosen accounts", description: "Only the accounts you add, by email." },
  test_accounts: { label: "Test accounts", description: "Only accounts on the test list." },
};

export const PLATFORM_LABEL: Record<PopupPlatform | "unknown", string> = {
  web: "Browser",
  pwa: "Installed web app",
  android: "Android app",
  ios: "iPhone app",
  unknown: "Not recorded",
};

export const DISMISS_LABEL: Record<DismissOption, string> = {
  got_it: "Got it",
  remind_later: "Remind me later",
  remind_tomorrow: "Remind me tomorrow",
  watch_later: "Watch later",
  dismiss_forever: "Don't show again",
};

export const DISMISS_MEANING: Record<DismissOption | "close", string> = {
  close: "Close (×, Escape): ends this showing. It comes back only if its delivery mode brings it back.",
  got_it: "Got it: records that the student read it. Ends an until-acknowledged campaign; a daily one carries on tomorrow.",
  remind_later: "Remind me later: shows it again after the snooze time, at most three times.",
  remind_tomorrow: "Remind me tomorrow: shows it again on the student's next day.",
  watch_later: "Watch later: for a video, shows it again on the student's next day.",
  dismiss_forever: "Don't show again: never again, including later versions of the campaign.",
};

/** Audit log actions, merged into AUDIT_ACTION_LABEL (lib/platform/content.ts). */
export const POPUP_AUDIT_LABEL: Record<string, string> = {
  "popup.created": "Popup campaign created",
  "popup.updated": "Popup campaign edited",
  "popup.published": "Popup campaign published",
  "popup.scheduled": "Popup campaign scheduled",
  "popup.paused": "Popup campaign paused",
  "popup.resumed": "Popup campaign resumed",
  "popup.ended": "Popup campaign ended",
  "popup.archived": "Popup campaign archived",
  "popup.restored": "Popup campaign restored as a draft",
  "popup.redistributed": "Popup campaign shown again as a new version",
  "popup.deleted": "Popup draft deleted",
  "popup.test_sent": "Popup test sent",
  "popup.test_account_added": "Popup test account added",
  "popup.test_account_removed": "Popup test account removed",
  "popup.paused_all": "Every popup paused",
  "popup.resumed_all": "Popups resumed",
  "popup.limits_changed": "Popup delivery limits changed",
  "popup_template.created": "Popup template saved",
  "popup_template.updated": "Popup template edited",
  "popup_template.archived": "Popup template removed",
};

/** Why a claim was refused, for the test panel and the logs. */
export const CLAIM_REASON: Record<string, string> = {
  paused: "Every popup is paused.",
  not_live: "It isn't running now.",
  audience: "This account isn't in its audience.",
  dismissed: "This account chose Don't show again.",
  busy: "Another tab or device of this account is showing one.",
  shown: "Already shown to this account.",
  shown_today: "Already shown today.",
  snoozed: "Snoozed.",
  acknowledged: "Already acknowledged.",
  max_shows: "Shown as often as it may be.",
  too_soon: "Shown recently; it waits before coming back.",
  not_new: "The account is outside the welcome age.",
  outside_window: "Outside its daily time window.",
  gap: "Another popup appeared a moment ago.",
  capped: "This account has had its popup for today.",
  suspended: "The account is suspended.",
};
