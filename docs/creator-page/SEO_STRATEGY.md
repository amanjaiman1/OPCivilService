# The Creator page: search strategy

## What the page is for

A distinct, accurate destination for searches about the person and the
product's authorship. Proposed search intents (not measured volumes):

- Aman Jaiman; Aman Jaiman software engineer; Aman Jaiman developer
- Aman Jaiman DoOrDie; DoOrDie creator; creator of DoOrDie
- Who created DoOrDie? Who built DoOrDie?
- Aman Jaiman Lovely Professional University

Primary keyword in the registry: **Aman Jaiman**. The page never targets the
UPSC tracker searches the home page and feature pages own
(`docs/seo-transformation/KEYWORD_MAPPING.md`), and there is exactly one page
for the name: no variants, no doorway pages.

## On the page

| Element | Value |
| --- | --- |
| URL / canonical | `https://itsdoordie.site/creator` (self-referencing) |
| Title | Aman Jaiman — Software Engineer & Creator of DoOrDie (52 characters, no extra suffix) |
| Meta description | Meet Aman Jaiman, the software engineer and creator of DoOrDie, a civil services preparation platform built around thoughtful engineering, planning and progress. (161) |
| H1 | Aman Jaiman |
| Subtitle | Software Engineer & Creator of DoOrDie (`hgroup`) |
| Open Graph | type `profile`, `profile:first_name` / `profile:last_name`, title "Meet Aman Jaiman — The Mind Behind DoOrDie", its own description, `og-creator.png` 1200×630 with alt text, `en_IN` |
| X | `summary_large_image`, same title, description and image |
| Author | `<meta name="author">` and `<link rel="author">` to the page |
| Robots | Inherited from the root layout: `index, follow` in production, `noindex` on previews and local builds (the page sets none of its own; a test checks) |
| Language | `<html lang="en-IN">` |
| No meta keywords | Obsolete, not used |

## Identity, consistently

The same combination appears in the visible text, the metadata and the
structured data: the name, "Software Engineer", "Creator of DoOrDie", Lovely
Professional University, the `amanjaiman1` GitHub handle (visible as
"GitHub @amanjaiman1"), and the verified LinkedIn address. Profile links carry
`rel="me"`. No other person is mentioned.

## Internal links

| From | Link |
| --- | --- |
| Every public page's footer, DoOrDie column | "Meet the Creator", beside About |
| About | "The person behind DoOrDie" card → "Meet Aman Jaiman" |
| Home, under "Your data" | "Built with purpose by Aman Jaiman, Software Engineer and Creator of DoOrDie." |
| The page itself | Breadcrumb (Home › Aman Jaiman), DoOrDie, the demo, every feature, contact |

The local SEO audit counts 29 pages linking here (2 from page content) and a
click depth of 1.

## Sitemap

Listed by the existing sitemap from the page registry, at its canonical
address, with `lastmod` 2026-12-02: the page's recorded `updated` date. Bump
it only when the page's content changes.

## What is not done, on purpose

- No change to the header (no room at 1024px).
- No `founder` relationship and no Organization for him: DoOrDie is an
  independent project and his confirmed designation is creator.
- No guides attributed to him until he confirms authorship.
- No backlinks bought, no link networks, no fake profiles, no press, no
  Wikipedia page. Nothing here can promise a ranking, a rich result or a
  Knowledge Panel.

## Off-page

See `OWNER_PROFILE_ALIGNMENT.md` for the LinkedIn and GitHub changes that link
his profiles back to this page, and `SEARCH_CONSOLE_GUIDE.md` for indexing.
