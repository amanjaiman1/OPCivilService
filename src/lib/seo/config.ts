/* ════════════════════════════════════════════════════════════════
   SITE-WIDE SEO SETTINGS
   The canonical address, the brand, and whether this deployment may be
   indexed. Read on the server only (metadata, sitemap, robots, JSON-LD):
   `VERCEL_*` variables are not available in the browser, so importing
   SITE_URL into a client component would give a different answer there.
   Nothing in this file is secret.
   ════════════════════════════════════════════════════════════════ */

import { BRAND_IMAGES } from "../brand/assets";
import { resolveSite } from "./site-origin.mjs";

/**
 * Where this deployment says it lives, and whether it may be indexed. The
 * rules are in site-origin.mjs, shared with next.config.mjs, which also
 * stops a production build whose NEXT_PUBLIC_SITE_URL is unusable.
 */
const RESOLVED = resolveSite(process.env);

/**
 * The one address every canonical URL, sitemap entry and social card points
 * at: `NEXT_PUBLIC_SITE_URL` when set, otherwise https://itsdoordie.site on
 * Vercel and http://localhost:3000 everywhere else.
 */
export const SITE_URL = RESOLVED.origin;

/**
 * Only the production deployment is indexed. Preview deployments and local
 * builds answer `noindex` everywhere and disallow crawling in robots.txt, so a
 * preview URL can never compete with the real site.
 */
export const INDEXABLE = RESOLVED.indexable;

/** "production", "preview" or "local", for diagnostics. */
export const DEPLOYMENT = RESOLVED.deployment;

export const SITE = {
  name: "DoOrDie",
  /**
   * Other names people use for the site, for the WebSite structured data that
   * Google reads for the site name in results. "DoOrDie" alone is also a common
   * phrase, so the versions that say what it is come first.
   */
  alternateNames: ["DoOrDie UPSC", "DoOrDie UPSC Tracker"],
  tagline: "Your UPSC preparation, documented",
  description:
    "DoOrDie is a free UPSC study tracker and preparation planner for Civil Services aspirants: a daily study journal, a topic-wise syllabus tracker, spaced revision, mock test analytics, goals and habits, in one private account.",
  /** Who publishes it, as the Organization structured data and the About page say. */
  publisherDescription:
    "DoOrDie is an independent project that makes a free UPSC study tracker and preparation planner. It is not affiliated with UPSC or the Government of India.",
  /**
   * Official profiles of DoOrDie elsewhere (a verified social account, a store
   * listing), for Organization `sameAs`. Only ever add a profile the owner
   * controls and that says it is DoOrDie; an empty list is the honest answer.
   */
  sameAs: [] as string[],
  locale: "en_IN",
  language: "en-IN",
  /**
   * Square brand logo, used by Organization structured data: the emblem on
   * its ink tile, so it reads on the white a search page shows it on
   * (lib/brand/assets.ts).
   */
  logo: BRAND_IMAGES.logo512,
  ogImage: {
    url: "/og/doordie.png",
    width: 1200,
    height: 630,
    alt: "DoOrDie, a free UPSC preparation tracker, beside a sample aspirant's dashboard with the day of preparation, the study streak, total hours and days studied",
  },
  /**
   * The only way the site gives to reach its owner, shown on the contact page
   * (which the privacy policy and terms point to). Since December 2026 the
   * Creator page (/creator) names the person who made DoOrDie and links his
   * LinkedIn and GitHub profiles (content/creator.ts); it still publishes no
   * personal address, so use one here that is fine to publish.
   */
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || null,
  /** Google Search Console ownership token. Public by design; removing it un-verifies the site. */
  googleVerification: "VLuFtKkzlfkVgvIH-R34-EQzd3ntjZ5FjUffHpd-Sng",
  /** Bing Webmaster Tools token (`msvalidate.01`), when the owner adds one. */
  bingVerification: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION?.trim() || null,
} as const;

/** `/path` → `https://site/path`. */
export function absoluteUrl(path = "/"): string {
  return new URL(path, SITE_URL).toString();
}
