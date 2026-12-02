# The Creator page: structured data

Built by `creatorProfileGraph()` in `src/lib/seo/schema.ts` from
`src/content/creator.ts`, so it can only say what the page shows. Following
[Google's profile page documentation](https://developers.google.com/search/docs/appearance/structured-data/profile-page):
the page's main focus is one person affiliated with the site.

## The graph on /creator

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "ProfilePage",
      "@id": "https://itsdoordie.site/creator#profile",
      "url": "https://itsdoordie.site/creator",
      "name": "Aman Jaiman — Software Engineer & Creator of DoOrDie",
      "description": "Meet Aman Jaiman, the software engineer and creator of DoOrDie, …",
      "inLanguage": "en-IN",
      "isPartOf": { "@id": "https://itsdoordie.site/#website" },
      "mainEntity": { "@id": "https://itsdoordie.site/creator#person" },
      "dateCreated": "2026-12-02",
      "dateModified": "2026-12-02"
    },
    {
      "@type": "Person",
      "@id": "https://itsdoordie.site/creator#person",
      "name": "Aman Jaiman",
      "givenName": "Aman",
      "familyName": "Jaiman",
      "alternateName": "amanjaiman1",
      "url": "https://itsdoordie.site/creator",
      "jobTitle": "Software Engineer",
      "description": "Software engineer and creator of DoOrDie.",
      "sameAs": ["https://in.linkedin.com/in/aman-jaiman", "https://github.com/amanjaiman1"],
      "knowsAbout": ["Software engineering", "Full-stack application development", "…"],
      "mainEntityOfPage": { "@id": "https://itsdoordie.site/creator#profile" },
      "image": ["…/creator/aman-jaiman-1x1.webp", "…-4x3.webp", "…-16x9.webp"],
      "alumniOf": { "@type": "CollegeOrUniversity", "name": "Lovely Professional University" }
    }
  ]
}
```

Plus, as on every public page, the BreadcrumbList (Home › Aman Jaiman) and the
site's Organization and WebSite nodes, unchanged.

| Property | Shown on the page as |
| --- | --- |
| `name` | The H1 |
| `jobTitle`, `description` | The subtitle and the first line of the introduction |
| `alternateName` | "GitHub @amanjaiman1" in the at-a-glance strip |
| `sameAs` | The LinkedIn and GitHub buttons and cards |
| `alumniOf` | The education section |
| `knowsAbout` | The professional focus list |
| `image` | The portrait (crops of it at the ratios Google recommends) |

Never present: email, telephone, address, nationality, birth date, employer,
awards, credentials. A test fails if any appears.

## The creator and the product

The home page's `WebApplication` (`https://itsdoordie.site/#app`) now has

```json
"creator": { "@type": "Person", "@id": "https://itsdoordie.site/creator#person", "name": "Aman Jaiman", "url": "https://itsdoordie.site/creator" }
```

`creator`, not `founder`: the confirmed designation is creator, and DoOrDie
is not described as a company. The reference repeats only the `@id`, name and
address, so the one full Person lives on /creator and the two can't conflict.
The Organization keeps its own (empty) `sameAs`; his personal profiles are
never attached to the brand.

The Creator page doesn't carry the WebApplication itself: Google reads a
software application without ratings as an incomplete Software App rich
result, and the page is about the person.

## Validation

- `scripts/seo/lib.mjs` now checks every ProfilePage: `mainEntity` resolves
  to a Person on the page, named in the H1, with https `sameAs` and no private
  contact fields. The local audit passes with 0 failures and 0 warnings.
- `tests/seo-creator.test.ts` runs the same checks on the graph, and proves
  they catch a wrong H1 or an email address.
- After deployment (needs the public URL): run the
  [Rich Results Test](https://search.google.com/test/rich-results) and the
  [Schema Markup Validator](https://validator.schema.org/) on
  `https://itsdoordie.site/creator`. Expect "Profile page" and "Breadcrumbs"
  with no errors. Valid markup makes the page eligible; it guarantees no rich
  result and no Knowledge Panel.
