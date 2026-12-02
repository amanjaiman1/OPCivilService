/* The parts of the real screenshots the home page's four large cards show
   (ecosystem-bento.tsx), kept apart from the components so the tests can
   hold them to the screenshots: every region inside its picture, every
   phone region above the "Log today" dock, every one with its own alt. */

import type { Highlight } from "@/content/home";
import type { ShotKey } from "@/components/marketing/shots";

/** Screenshots are taken at 1.5× (scripts/seo-screenshots.ts). */
export const TAKEN_AT = 1.5;

/** A region of a screenshot, in the CSS pixels it was taken at (1280×800 on a computer, 390×844 on a phone). */
export interface Region {
  shot: ShotKey;
  x: number;
  y: number;
  w: number;
  h: number;
  /** What this part of the screen shows (the shot's own alt describes the whole screen). */
  alt: string;
}

/**
 * The part of each screen a card shows, with what that part shows. On a
 * phone the part comes from the phone's own screenshot: a few times
 * smaller to download than a small corner of the computer's, zoomed, and
 * sharper. Every phone region stops above the "Log today" dock, whose top
 * edge is at 786px in the phone screenshots.
 */
export const VISUALS: Record<Highlight["id"], { wide: Region; narrow: Region }> = {
  roadmap: {
    wide: { shot: "roadmap", x: 600, y: 330, w: 638, h: 290, alt: "Part of the Roadmap: the plans for December 2026 and for the week of 30 November, each with its aim and the share of its activities done, above tiles for overdue activities, milestones ahead and months planned" },
    narrow: { shot: "roadmapMobile", x: 12, y: 492, w: 366, h: 284, alt: "Part of the Roadmap on a phone: the plan for December 2026 with its aim and the share of its activities done, and the week's plan below it" },
  },
  journal: {
    wide: { shot: "journalEntry", x: 150, y: 256, w: 511, h: 360, alt: "Part of Daily Capture: the day's study, with hours by subject against the daily target" },
    narrow: { shot: "journalEntryMobile", x: 10, y: 292, w: 370, h: 330, alt: "Part of Daily Capture on a phone: the day's study, with hours by subject against the daily target" },
  },
  revision: {
    wide: { shot: "revision", x: 400, y: 408, w: 553, h: 290, alt: "Part of the Revision tracker: a chart of the items falling due over the fortnight ahead, with overdue ones folded into today" },
    narrow: { shot: "revisionMobile", x: 12, y: 306, w: 366, h: 242, alt: "Part of the Revision tracker on a phone: tiles for overdue items, items due today, items due in the next seven days and average confidence" },
  },
  mocks: {
    wide: { shot: "mocks", x: 400, y: 266, w: 836, h: 420, alt: "Part of Mock Analytics for Prelims GS: latest score, average, best, accuracy, marks lost per mock to negative marking and projected score, above the chart of scores" },
    narrow: { shot: "mocksMobile", x: 12, y: 348, w: 366, h: 338, alt: "Part of Mock Analytics on a phone: the paper tabs, then the latest score, average, best, accuracy, marks lost per mock to negative marking and projected score" },
  },
};

/**
 * How wide each card's picture box is drawn on a computer (measured at
 * 1280–1920px), for the browser's choice of file. Kept close: the Roadmap
 * crop drawn at 1204px instead of 1147px would fetch the 1920px file
 * instead of the 1200px one.
 */
export const VISUAL_WIDTH: Record<Highlight["id"], number> = { roadmap: 572, journal: 385, revision: 385, mocks: 572 };

/** The top of the "Log today" dock in a phone screenshot, in its CSS pixels (row 1179 of 1266 at 1.5×). */
export const PHONE_DOCK_TOP = 786;
