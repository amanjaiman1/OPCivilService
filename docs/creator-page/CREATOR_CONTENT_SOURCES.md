# Creator content: sources and approvals

Everything public about Aman Jaiman is in `src/content/creator.ts`. This file
records where each fact came from and what still needs the owner's word.

## Facts and their sources

| Fact | Value | Source |
| --- | --- | --- |
| Name | Aman Jaiman | Owner's brief (2 December 2026) |
| Designation | Software Engineer & Creator of DoOrDie | Owner's brief |
| LinkedIn | `https://in.linkedin.com/in/aman-jaiman` | Owner's brief, stated as verified |
| GitHub | `https://github.com/amanjaiman1` (`amanjaiman1`) | Owner's brief; the repository owner |
| Education | Lovely Professional University, Bachelor of Technology — Computer Science, 2020–2024 | Owner's brief, matching his public LinkedIn profile |
| Portrait | `public/creator/aman-jaiman.webp` | Supplied by the owner with the brief. Re-encoded as WebP; no EXIF existed, the ICC profile was removed, nothing else altered. The 1:1, 4:3 and 16:9 files are crops of it. |
| Product facts | Modules, sync, privacy, design, Data Guardian | The codebase and its docs: `content/product-status.ts`, `docs/connected-ecosystem.md`, `docs/accounts.md`, `docs/interactive-walkthroughs.md`, `docs/BACKUP_COVERAGE_MATRIX.md`, the Trust Center |
| Technology | Next.js, React, TypeScript, Tailwind CSS, Zustand, PostgreSQL, Supabase, service worker, Vercel, GitHub, GitHub Actions, Playwright, automated tests | `package.json`, `vercel.json`, `.github/workflows/`, `tests/`, `public/sw.js` |

Identity disambiguation: another professional shares the name and has a
different LinkedIn and GitHub identity. Nothing of theirs is used, linked or
mentioned.

## Needs the owner's confirmation before merging

1. **Degree wording and status.** "Bachelor of Technology — Computer Science",
   2020–2024, and that `alumniOf` (Lovely Professional University) may be
   published. To withdraw it, set `CREATOR.education` to `null`: the section,
   the "Studied" fact and `alumniOf` disappear together.
2. **The portrait** may be published on the page, in the social card and in
   the structured data. To withdraw it, set `CREATOR.portrait` to `null`: the AJ
   monogram takes its place everywhere and `image` leaves the markup; then
   re-run `npm run seo:og -- --only og-creator`.
3. **The proposed copy below**, written in his voice from the brief.

## Copy status

| Copy | Status |
| --- | --- |
| Hero eyebrow, statement and introduction | Proposed (from the brief), awaiting approval |
| "An engineer. A builder. A problem solver." and its four paragraphs | Proposed (from the brief), awaiting approval |
| Professional focus list and "where DoOrDie shows it" lines | Written for this page from the product's facts; awaiting approval |
| "Ambition deserves better tools." and the story | Proposed (from the brief), awaiting approval |
| Journey stages | From the brief; stage 3 uses the product's own names |
| Engineering cards and technology roles | Written for this page from the codebase; factual, awaiting a read |
| Product showcase copy | Headline and description from the brief; highlights from the product |
| Philosophy statement | Proposed. Shown as the section's statement, **not** as a quotation attributed to him, until he approves it as his |
| Four principles | From the brief |
| Letter "A message to everyone using DoOrDie" | Proposed creator message, awaiting approval as a personal statement |
| Connect and closing lines | Written for this page |

## Deliberately absent

Personal examination preparation of any kind, career aspirations outside
software engineering, family, residence, marks or CGPA, health, private
contact details, employers, job titles, experience durations, awards,
certifications, user numbers, revenue, investment, recognition, testimonials,
and any private repository's code or architecture. `tests/seo-creator.test.ts`
and the browser test scan the content and the rendered HTML for these.

The public way to reach him about DoOrDie is the existing contact page.
