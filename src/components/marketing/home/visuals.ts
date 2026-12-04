/* The parts of the real screenshots the home page's four large cards show
   (ecosystem-bento.tsx), kept apart from the components so the tests can
   hold them to the screenshots: every region inside its picture, every
   phone region above the "Update today" dock, every one with its own alt. */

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
 * sharper. Every phone region stops above the "Update today" dock.
 */
export const VISUALS: Record<Highlight["id"], { wide: Region; narrow: Region }> = {
  goals: {
    wide: { shot: "goals", x: 418, y: 386, w: 600, h: 286, alt: "Part of Short Term Goals: the goal in focus, study 50 hours this week, on track at 37 of 50 hours (74% of the target), updated from the Daily Journal" },
    narrow: { shot: "goalsMobile", x: 16, y: 360, w: 358, h: 334, alt: "Part of Short Term Goals on a phone: study 50 hours this week, on track at 37 of 50 hours with 13 hours remaining, and Log study hours" },
  },
  habits: {
    wide: { shot: "habits", x: 418, y: 398, w: 600, h: 288, alt: "Part of My Habits: today, 2 of 4 habits done, and answer writing ready for its check-in" },
    narrow: { shot: "habitsMobile", x: 16, y: 316, w: 358, h: 262, alt: "Part of My Habits on a phone: today, 2 of 4 done, and answer writing ready for its check-in" },
  },
  diary: {
    wide: { shot: "diary", x: 430, y: 152, w: 760, h: 330, alt: "Part of the Personal Diary: a little space for yourself, Write a new entry, and the note that reviews, the coach, habits and reminders don't read it" },
    narrow: { shot: "diaryMobile", x: 16, y: 246, w: 358, h: 318, alt: "Part of the Personal Diary on a phone: a little space for yourself, Write a new entry, and the note that the writing is private" },
  },
  health: {
    wide: { shot: "wellbeing", x: 418, y: 262, w: 600, h: 290, alt: "Part of My Health: today's exercise (43 minutes), walking (3.5 km), running, meditation, screen time (143 minutes) and weight (67.5 kg)" },
    narrow: { shot: "wellbeingMobile", x: 16, y: 322, w: 358, h: 300, alt: "Part of My Health on a phone: today's exercise (43 minutes), walking (3.5 km), running and water (2.4 litres)" },
  },
};

/**
 * How wide each card's picture box is drawn on a computer (two cards to a
 * row, measured at 1280–1920px), for the browser's choice of file.
 */
export const VISUAL_WIDTH: Record<Highlight["id"], number> = { goals: 478, habits: 478, diary: 478, health: 478 };

/** The top of the "Update today" dock in a phone screenshot, in its CSS pixels. */
export const PHONE_DOCK_TOP = 756;
