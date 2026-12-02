/* ════════════════════════════════════════════════════════════════
   SOCIAL CARDS
   The image a link shows when it is shared (WhatsApp, Telegram, X,
   LinkedIn): one per feature page, free tool and guide, so a shared
   link says which page it is. Every other page uses the brand card.

   scripts/seo-og-image.mjs renders these files from this list:
       npm run seo:og
   Re-run it after changing a card or re-taking the screenshots. A test
   (tests/seo-social-cards.test.ts) fails if a listed file is missing.

   Product cards use the screenshots from scripts/seo-screenshots.ts (the
   made-up sample account). Tool cards use type only. Nothing on a card
   claims a number the page doesn't show.
   ════════════════════════════════════════════════════════════════ */

import { PAGES, type PageId } from "./pages";
import { POSTS, postPath } from "@/content/blog";
import { CREATOR } from "@/content/creator";
import { CSE_2027, longDate } from "@/content/upsc-calendar";
import type { SocialImage } from "./metadata";

export interface SocialCard {
  /** The page the card belongs to. */
  path: string;
  /** Under public/, e.g. "/og/upsc-syllabus-tracker.jpg". */
  file: string;
  /** The small line above the heading. */
  kicker: string;
  /** The large text. Short: it is set at 52px in a 520px column. */
  heading: string;
  /**
   * A product screenshot under public/, a large figure for a tool card, or
   * the approved portrait for the Creator page's card.
   */
  visual: { shot: string } | { figure: string; caption: string } | { portrait: string };
  /** What the image shows, for og:image:alt. */
  alt: string;
}

const WIDTH = 1200;
const HEIGHT = 630;

const feature = (id: PageId, file: string, kicker: string, heading: string, shot: string, shows: string): SocialCard => ({
  path: PAGES[id].path,
  file: `/og/${file}.jpg`,
  kicker,
  heading,
  visual: { shot },
  alt: `${heading}: DoOrDie's ${kicker.replace(/^Free /, "free ")}, beside a screenshot of ${shows} for a sample account`,
});

const tool = (id: PageId, file: string, heading: string, figure: string, caption: string): SocialCard => ({
  path: PAGES[id].path,
  file: `/og/${file}.jpg`,
  kicker: "Free UPSC tool",
  heading,
  visual: { figure, caption },
  alt: `DoOrDie free UPSC tool: ${heading}`,
});

/** The screenshot that goes with each guide: its feature page's. */
const GUIDE_SHOT: Partial<Record<PageId, { shot: string; shows: string }>> = {
  progress: { shot: "/product/reviews.webp", shows: "a weekly review" },
  daily: { shot: "/product/journal.webp", shows: "the daily study journal" },
  revision: { shot: "/product/revision.webp", shows: "the revision tracker" },
  mocks: { shot: "/product/mocks.webp", shows: "mock test analytics" },
  planner: { shot: "/product/goals.webp", shows: "goals that measure themselves" },
};

export const SOCIAL_CARDS: SocialCard[] = [
  feature("syllabus", "upsc-syllabus-tracker", "Free UPSC syllabus tracker", "Track the UPSC syllabus topic by topic", "/product/subjects.webp", "the syllabus tracker"),
  feature("daily", "daily-study-tracker", "Free UPSC daily study tracker", "Log every study day in a few minutes", "/product/journal-entry.webp", "a journal entry"),
  feature("revision", "upsc-revision-tracker", "Free UPSC revision tracker", "Revision that comes back on time", "/product/revision.webp", "the revision tracker"),
  feature("mocks", "upsc-mock-test-tracker", "Free UPSC mock test tracker", "See where your mock marks go", "/product/mocks.webp", "mock test analytics"),
  feature("progress", "upsc-progress-tracker", "Free UPSC progress tracker", "Know which way your preparation is moving", "/product/dashboard.webp", "the dashboard"),
  feature("planner", "upsc-study-planner", "Free UPSC study planner", "Goals that measure themselves", "/product/goals.webp", "goals"),
  tool("countdown", "upsc-prelims-2027-countdown", "UPSC Prelims 2027 countdown and study-hours planner", longDate(CSE_2027.prelims), "Prelims, per UPSC's calendar"),
  tool("revisionCalculator", "spaced-revision-calculator", "Spaced repetition revision calculator", "1 · 3 · 7 · 14 · 30 · 60", "days between revisions"),
  tool("negativeMarking", "upsc-negative-marking-calculator", "UPSC negative marking calculator for GS and CSAT", "+2 −⅔", "per right and wrong answer in GS"),
  tool("weeklyReview", "weekly-review-template", "UPSC weekly review template, printable", "1 page", "every week, printable"),
  // The Creator page: his name, designation and the approved portrait (or,
  // without one, the AJ monogram). A PNG, as the page's brief asked; kept
  // under WhatsApp's ~300 KB limit by the renderer's palette compression.
  {
    path: PAGES.creator.path,
    file: "/creator/og-creator.png",
    kicker: "The mind behind DoOrDie",
    heading: CREATOR.name,
    visual: { portrait: CREATOR.portrait?.src ?? "" },
    alt: CREATOR.portrait
      ? `${CREATOR.name}, ${CREATOR.designation}: his portrait beside his name and the DoOrDie mark`
      : `${CREATOR.name}, ${CREATOR.designation}, with the DoOrDie mark`,
  },
  ...POSTS.flatMap((post): SocialCard[] => {
    const shot = GUIDE_SHOT[post.feature];
    if (!shot) return [];
    return [
      {
        path: postPath(post.slug),
        file: `/og/guide-${post.slug}.jpg`,
        kicker: `Guide · ${post.topic}`,
        heading: post.title,
        visual: { shot: shot.shot },
        alt: `DoOrDie guide: "${post.title}", beside a screenshot of ${shot.shows} for a sample account`,
      },
    ];
  }),
];

const BY_PATH = new Map(SOCIAL_CARDS.map((c) => [c.path, c]));

/** The card for a page, or undefined to use the brand card. */
export function socialImageFor(path: string): SocialImage | undefined {
  const card = BY_PATH.get(path);
  return card ? { url: card.file, width: WIDTH, height: HEIGHT, alt: card.alt } : undefined;
}

export const SOCIAL_CARD_SIZE = { width: WIDTH, height: HEIGHT } as const;
