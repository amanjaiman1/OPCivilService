import type { Metadata } from "next";
import { SITE } from "./config";
import type { PublicPage } from "./pages";
import { socialImageFor } from "./social-cards";

/** A social card for one page. `url` is site-relative; Next makes it absolute. */
export interface SocialImage {
  url: string;
  width: number;
  height: number;
  alt: string;
}

/**
 * The page's full <title>: as written for the home page and for any title
 * that already names DoOrDie ("About DoOrDie", "DoOrDie Reviews: …"), so the
 * brand is never said twice; "Title | DoOrDie" for everything else.
 */
export function fullTitle(page: Pick<PublicPage, "title"> & { kind?: PublicPage["kind"] }): string {
  return page.kind === "home" || page.title.includes(SITE.name) ? page.title : `${page.title} | ${SITE.name}`;
}

/**
 * Next.js metadata for one public page: title, description, canonical URL and
 * the matching Open Graph / X cards. Relative URLs resolve against
 * `metadataBase` (set in the root layout), so everything points at the one
 * canonical domain whichever host served the request.
 *
 * Open Graph is set in full on every page: Next merges metadata shallowly, so
 * a page that set `openGraph` without images would silently drop the card.
 */
export function pageMetadata(
  page: Pick<PublicPage, "path" | "title" | "description" | "socialTitle" | "socialDescription"> & {
    kind?: PublicPage["kind"];
    image?: SocialImage;
  },
  options: {
    type?: "website" | "article" | "profile";
    publishedTime?: string;
    modifiedTime?: string;
    /** For `type: "profile"`: the person the page is about (og:profile). */
    profile?: { firstName: string; lastName: string; username?: string };
    /** Who wrote the page: `<meta name="author">` and `<link rel="author">`. */
    authors?: { name: string; url: string }[];
  } = {},
): Metadata {
  const title = fullTitle(page);
  // A shared link may read differently from the search result (pages.ts).
  const socialTitle = page.socialTitle ?? title;
  const socialDescription = page.socialDescription ?? page.description;
  // The page's own card when it has one (lib/seo/social-cards.ts), else the brand card.
  const image = page.image ?? socialImageFor(page.path) ?? { ...SITE.ogImage };

  const shared = {
    url: page.path,
    siteName: SITE.name,
    locale: SITE.locale,
    title: socialTitle,
    description: socialDescription,
    images: [image],
  };
  const openGraph: Metadata["openGraph"] =
    options.type === "article"
      ? { ...shared, type: "article", publishedTime: options.publishedTime, modifiedTime: options.modifiedTime, authors: [SITE.name] }
      : options.type === "profile"
        ? { ...shared, type: "profile", ...options.profile }
        : { ...shared, type: "website" };

  return {
    title: { absolute: title },
    description: page.description,
    alternates: { canonical: page.path },
    ...(options.authors?.length ? { authors: options.authors } : {}),
    openGraph,
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description: socialDescription,
      images: [{ url: image.url, alt: image.alt }],
    },
  };
}
