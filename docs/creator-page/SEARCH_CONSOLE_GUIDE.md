# The Creator page: Search Console, after deploying

For the owner, once the pull request is merged and Vercel has deployed
production. Nothing here has happened yet; indexing can't be claimed until
Search Console shows it.

## Check, then ask Google to index

1. Open `https://itsdoordie.site/creator` in a private window: it loads
   without signing in.
2. Open the verified property in [Search Console](https://search.google.com/search-console).
3. **URL Inspection** → paste `https://itsdoordie.site/creator`.
4. **Test live URL**. Then confirm:
   - "URL is available to Google" and **Indexing allowed: Yes**;
   - **User-declared canonical**: `https://itsdoordie.site/creator`;
   - **View tested page → HTML** contains the biography (it is server-rendered);
   - **Detected structured data**: Profile page and Breadcrumbs, no errors.
5. **Sitemaps**: `sitemap.xml` shows Success; the count goes up by one (30
   pages with no changelog entries published).
6. Discovery: the page is linked from every public page's footer, from About
   and from the home page.
7. **Request indexing**.
8. Optional: inspect `/` and `/about` again and request indexing, so the new
   links to the Creator page are seen sooner.
9. Run the [Rich Results Test](https://search.google.com/test/rich-results)
   and the [Schema Markup Validator](https://validator.schema.org/) on the URL.
10. Paste the URL into LinkedIn's [Post Inspector](https://www.linkedin.com/post-inspector/)
    and into a WhatsApp chat to check the card (LinkedIn caches previews; the
    inspector refreshes them).

Indexing takes anything from days to weeks and is Google's decision.

## Monitor

Search Console → **Performance**, filtered to the page
(`Page` → `https://itsdoordie.site/creator`), and by query:

| Query | Why |
| --- | --- |
| aman jaiman | The name itself |
| aman jaiman doordie | Name with product |
| aman jaiman software engineer | Name with profession |
| doordie creator, who made doordie | Authorship |

Track impressions, clicks, average position and click-through rate monthly.
Also check:

- **Indexing → Pages**: the page moves to Indexed.
- **URL Inspection → Google-selected canonical** equals the declared one.
- **Enhancements → Profile page** (once it appears): valid items, no errors.

Don't expect first-page results for the bare name quickly: other people share
it, and Google weighs links and history. The steps in
`OWNER_PROFILE_ALIGNMENT.md` are what help most. No position or date can be
guaranteed.

The production SEO workflow (`.github/workflows/seo-quality.yml`, daily)
audits this page with the rest of the sitemap from now on.
