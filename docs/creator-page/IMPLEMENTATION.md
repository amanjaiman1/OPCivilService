# The Creator page: implementation

`https://itsdoordie.site/creator` introduces Aman Jaiman, the software engineer
who created DoOrDie. It is a public marketing page inside the existing site:
same layout, header, footer, consent banner and SEO infrastructure, with its own
art direction scoped to the page.

## Files

| File | What it holds |
| --- | --- |
| `src/content/creator.ts` | Every public fact about the creator (`CREATOR`) and the page's copy (`CREATOR_PAGE`). One source for the page, the metadata, the JSON-LD and the social card. |
| `src/app/(marketing)/creator/page.tsx` | The page: a static server component. No database read, no `revalidate`. |
| `src/components/marketing/creator/creator.module.css` | The page's tokens, materials, layout and motion, scoped to `.root`. |
| `src/components/marketing/creator/portrait.tsx` | The portrait in its glass frame, with the AJ monogram as the fallback when `CREATOR.portrait` is `null`. |
| `src/components/marketing/creator/profile-links.tsx` | The LinkedIn, GitHub and DoOrDie buttons (hero) and cards (Connect). |
| `src/components/marketing/creator/brand-marks.tsx` | Inline LinkedIn and GitHub marks (no third-party request). |
| `src/components/marketing/creator/journey.tsx` | The problem-to-solution diagram. |
| `src/components/marketing/creator/engineering.tsx` | The engineering bento and its six drawings. |
| `src/components/marketing/creator/reveal.tsx` | The only client component: the one-time scroll reveal. |
| `src/components/marketing/creator-credit.tsx` | The home page credit and the About page card, in the visitor's theme. |
| `src/lib/seo/pages.ts` | `PAGES.creator`, plus optional `socialTitle` / `socialDescription` on any page. |
| `src/lib/seo/metadata.ts` | `pageMetadata` now takes `type: "profile"`, the profile's names, `authors`, and the page's social title and description. |
| `src/lib/seo/schema.ts` | `PERSON_ID`, `PROFILE_ID`, `creatorReference()`, `creatorProfileGraph()`; the home page's WebApplication gets `creator`. |
| `src/lib/seo/social-cards.ts`, `scripts/seo-og-image.mjs` | The page's social card and its renderer (`npm run seo:og -- --only og-creator`). |
| `scripts/seo/lib.mjs` | The SEO audit now validates ProfilePage pages. |
| `public/creator/` | The portrait (WebP, 768×1024), its 1:1, 4:3 and 16:9 crops, and `og-creator.png`. |
| `tests/seo-creator.test.ts`, `tests/e2e/creator.e2e.mjs` | Unit and browser tests (see FINAL_REPORT.md). |

## Sections, in order

1. **Hero.** Breadcrumbs, the eyebrow "The human behind the technology", the
   H1 "Aman Jaiman" in an `hgroup` with "Software Engineer & Creator of
   DoOrDie", the statement, the three-paragraph introduction, the profile
   buttons, the portrait, and an "at a glance" strip (profession, product,
   education, profiles). On a phone the order is name, face, then the rest
   (`display: contents` on the text column); on a computer the portrait sits
   to the right. The name stays on one line from 320px up.
2. **The engineer.** The approach in four paragraphs and the seven areas of
   professional focus, each with where the product shows it.
3. **Education.** A compact credential card: Lovely Professional University,
   Bachelor of Technology — Computer Science, 2020–2024.
4. **Why DoOrDie exists.** The story, a pull line, and the journey diagram:
   fragmented preparation, thoughtful engineering, one preparation ecosystem
   (the product's own module names, all available today).
5. **Engineering.** Six cards: full-stack application, connected ecosystem,
   synchronisation, privacy, product design, reliability (with Data Guardian's
   real scope).
6. **Technology.** Four groups taken from the codebase, presented as the
   project's stack, not as certifications.
7. **The product.** Logo, description, five highlights, real screenshots of
   the sample account, links to the home page, the demo and every feature.
8. **Philosophy.** An obsidian band with the statement and four principles.
9. **The letter.** An editorial letter with a typographic signature (no
   handwriting) and a small portrait.
10. **Connect.** Profile cards showing each address in full, the contact page
    as the public way in, and the closing statement.

## Design decisions

- **Scoped art direction.** The brief asked for white, black and crimson
  without changing how themes behave. `.root` sets crimson as the accent in
  every theme and, on the light themes (Lavender, Light, Crimson Liquid
  Glass), a pure white canvas, `#111` text and neutral greys. Dark keeps its
  black and charcoal and takes a lighter crimson for text. The header and
  footer stay in the visitor's theme.
- **Two typefaces only.** The codebase allows exactly Comfortaa and Poppins.
  Sophistication comes from scale, tracking, weight contrast and spacing.
- **Real things only.** The portrait is the owner's photograph; the product
  shots are the existing sample-account screenshots; the drawings are
  abstract (layers, a hub, two devices, locks, theme swatches, copies), never
  fake code or a fake terminal. No skill percentages, counters or testimonials.
- **Header.** Not changed. At 1024px the header already carries four links,
  Install, Sign in and Start free; a fifth would crowd it. The footer, About,
  the home page and the breadcrumb lead here instead.
- **Article authorship.** Not changed. The guides stay "By DoOrDie"; none is
  attributed to him until he confirms he wrote it (then use `creatorReference()`
  as the BlogPosting `author`).

## Motion

CSS only, transform and opacity, once:

- the hero rises in turn on load (no script involved);
- the portrait settles from a slight scale;
- sections, cards and the closing lines rise as they arrive (`reveal.tsx`
  marks what is on screen as `static` first, so nothing visible flickers);
- the journey plays in sequence: pieces drift, joins draw, the engine lights,
  modules click into place; on a phone each stage plays as it scrolls in;
- a little scroll-linked depth on the portrait and its halo, where the browser
  supports scroll-driven animations (Chromium, recent Safari); elsewhere none.

No cursor tilt, no loops. Reduced motion removes every entrance (the module's
last rule, because the global rule only shortens animations and their delays
would still hold the first frame). Without JavaScript everything is visible.

## Accessibility

- One H1; H2 per section; H3 inside; no skipped levels (the SEO audit checks).
- The designation is the H1's `hgroup` subtitle, not a heading of its own.
- Decorative drawings, numbers and the portrait tag are `aria-hidden`; the
  journey is an ordered list; the years read "From 2020 to 2024".
- Visible focus rings (crimson outline) on every link and button; 44px targets.
- Contrast measured for small text (WCAG AA): see the header of
  `creator.module.css`. Lighthouse accessibility: 100 (lab).
- Reduce transparency (the app's setting or the device's) makes panes and
  the portrait tag solid.

## Performance

- Static HTML, served from the edge; 123 KB of JavaScript (gzip), within the
  site's 150 KB budget; one small client component.
- The portrait is the LCP element: preloaded, `fetchpriority="high"`, WebP at
  quality 65 (32 KB at a phone's size), with a 12×16 blur placeholder.
- Below-the-fold images are lazy; the screenshots and signature use `next/image`.
- Lighthouse, mobile lab: Performance 94, Accessibility 100, Best Practices 100,
  SEO 100; LCP 3.0 s, FCP 1.4 s, TBT 30–50 ms, CLS 0. Lab only: real-visitor
  Core Web Vitals come from Search Console once the page has traffic.
