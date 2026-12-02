import type { PeriodChoice } from "./types";

/** The time period choices in words. A leaf, so cards can name a period without loading the parsers. */
export const PERIOD_LABEL: Record<PeriodChoice, string> = {
  today: "Today",
  thisWeek: "This week",
  thisMonth: "This month",
  thisQuarter: "This quarter",
  everyDay: "Every day",
  everyWeek: "Every week",
  everyMonth: "Every month",
  everyQuarter: "Every quarter",
  byDate: "By a date",
  none: "No end date",
};
