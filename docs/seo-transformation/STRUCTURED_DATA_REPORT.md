# Structured data report

What JSON-LD each public page carries, how it is checked, what changed in this
branch, and what is deliberately left out. Builders are in
`src/lib/seo/schema.ts`; every block is server-rendered by
`src/components/seo/json-ld.tsx`, which escapes `<` as `\u003c` so a string can
never close the script tag.

Valid structured data makes a page eligible to be understood, not entitled to a
rich result. Google decides what to show.

## By page

| Page type | Nodes | Notes |
| --- | --- | --- |
| Every public page | `Organization` (`/#organization`), `WebSite` (`/#website`) | From the marketing layout, so `@id` references always resolve on the page |
| Home `/` | + `WebApplication` (`/#app`), `VideoObject` | The product, free (`price: "0"`, `INR`), with its feature list and a screenshot; the 58-second film |
| Inner pages | + `BreadcrumbList` | Built from the same list as the visible breadcrumb trail, so the two can't disagree |
| Guides `/blog/*` | + `BlogPosting` | Headline = the H1; published and modified dates = the dates shown; image = the guide's own social card |
| `/reviews` | + `WebApplication` with `review` (and `aggregateRating` once 5 are published) | Only reviews published on that page, by their authors, with consent |
| `/reviews/<story>` | + `Review` of the `WebApplication` | Only when the review has a named author |
| `/changelog/<entry>` | BreadcrumbList | – |

## What changed

| Node | Before | After | Why |
| --- | --- | --- | --- |
| `Organization` | name, url, logo | + `alternateName` "DoOrDie UPSC", `description` (independent, not affiliated with UPSC), `contactPoint` → `/contact` | "DoOrDie" alone is ambiguous; the description says what the publisher is. The contact point links the page rather than publishing an email address in markup |
| `WebSite` | `alternateName: "DoOrDie UPSC Tracker"` | `alternateName: ["DoOrDie UPSC", "DoOrDie UPSC Tracker"]`, new description | Google reads the home page's WebSite node for the site name in results |
| `WebApplication` | `alternateName: "DoOrDie: Free UPSC Tracker"` | `"DoOrDie UPSC Tracker"` | One spelling of the product's long name everywhere |
| `BlogPosting.image` | the brand card for every guide | the guide's own 1200×630 card | Each article is represented by its own image |
| `sameAs` | absent | still absent; `SITE.sameAs` is ready | There are no official DoOrDie profiles elsewhere yet. Adding unofficial ones would be a false entity association |

Example, home page (local build, placeholder domain):

```json
{
  "@type": "WebSite",
  "@id": "https://itsdoordie.site/#website",
  "url": "https://itsdoordie.site/",
  "name": "DoOrDie",
  "alternateName": ["DoOrDie UPSC", "DoOrDie UPSC Tracker"],
  "inLanguage": "en-IN",
  "publisher": { "@id": "https://itsdoordie.site/#organization" }
}
```

## How it is checked

`npm run seo:audit:local` and `:production` check every sitemap page
(`checkStructuredData` in `scripts/seo/lib.mjs`):

- every block parses, has `@type`, and contains no raw `<`;
- every URL-valued property (`@id`, `url`, `item`, `image`, `logo`,
  `contentUrl`, `thumbnailUrl`, `mainEntityOfPage`, `screenshot`) is absolute,
  `https` and on the canonical origin;
- Organization and WebSite exist with the expected `@id`s and URLs;
- inner pages have a BreadcrumbList whose positions run 1, 2, 3…, which starts
  at the home page and ends at the page's canonical URL;
- the home page has a free `WebApplication` with no ratings, and the VideoObject
  has name, description, thumbnail, ISO upload date and content URL;
- guides have a `BlogPosting` with all of headline, dates, image, author,
  publisher and `mainEntityOfPage`; the headline equals the H1; dates are ISO,
  not in the future, modified ≥ published; the publication year is visible;
- review markup appears only on `/reviews` pages, with ratings 1–5 and an
  author name; an aggregate is in range;
- `FAQPage` markup is reported if anyone adds it.

Result: no structured data failure on any of the 29 local pages or the 27
production pages.

## Expected results in Google's tools

Run after the deploy, on the live URLs:

| Tool | Page | Expect |
| --- | --- | --- |
| [Rich Results Test](https://search.google.com/test/rich-results) | `/upsc-mock-test-tracker` | Breadcrumbs: valid |
| Rich Results Test | `/blog/upsc-mistake-notebook` | Article and Breadcrumbs: valid |
| Rich Results Test | `/` | Video may be detected; Software App is **not expected**, because Google requires ratings for it and the home page has none it could honestly show |
| Rich Results Test | `/reviews` | Review snippets only once reviews exist; currently 1 published review, no aggregate (5 needed) |
| [Schema Markup Validator](https://validator.schema.org/) | `/` | Organization, WebSite, WebApplication, VideoObject with no errors |

In Search Console, the Video report may list the home page film as "Video isn't
the main content of the page". That is accurate (the page is about the product)
and harmless.

## Deliberately absent

| Markup | Why |
| --- | --- |
| `FAQPage` | Google no longer shows FAQ rich results for sites like this; the FAQs stay as visible, crawlable content |
| Ratings on the home page or Organization | Google treats a business's ratings of itself as self-serving |
| `aggregateRating` with fewer than 5 reviews | The reviews page itself shows no average below 5; markup must match the page |
| Author `Person` for guides | No named author or reviewer has been approved by the owner; the publisher (DoOrDie) is the author, as the byline says |
| `SearchAction` (sitelinks search box) | The site has no search page, and Google retired the sitelinks search box in 2024 |
| `HowTo` | Google retired HowTo rich results |
| Course, Event, Product with price | They would describe things the site doesn't offer |

## Rules for future markup

- Mark up only what the page visibly shows.
- Never add ratings, user counts, prices, authors or credentials that aren't
  real and on the page.
- Add a profile to `SITE.sameAs` (`src/lib/seo/config.ts`) only when the owner
  controls it and it says it is DoOrDie.
- Keep `@id`s stable: `/#organization`, `/#website`, `/#app`,
  `<guide URL>#article`.
