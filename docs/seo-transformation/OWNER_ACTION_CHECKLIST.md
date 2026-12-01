# Owner action checklist

The steps only the site's owner can take, in order. The code in this branch
works without them, but the site stays hard to find until steps 3–6 are done.
Tick them off here (edit the file) so the state is recorded.

## Before merging

- [ ] **1. Review the pull request**, especially the words people will read:
      the home page hero (`src/app/(marketing)/page.tsx`), the mock test tracker
      page, the negative marking calculator page and the new guide
      `src/content/blog/posts/upsc-mistake-notebook.tsx`. Open them on the PR's
      Vercel preview. The guide was drafted with AI assistance from checked
      sources; publish it only if you agree with every sentence.
- [ ] **2. Check the `SEO quality` workflow passed** on the pull request
      (Checks tab → `local-build`).

## Deploying

- [ ] **3. Vercel → Settings → Domains.** Keep `itsdoordie.site` as the primary
      domain. Edit `www.itsdoordie.site` → **Redirect to** `itsdoordie.site`,
      status **308 Permanent**. No redeploy needed. (The code now does the same
      redirect; Vercel's runs first. Don't set the opposite direction, apex →
      www, or the two would conflict.)
- [ ] **4. Vercel → Settings → Environment Variables → Production:**
      `NEXT_PUBLIC_SITE_URL` = `https://itsdoordie.site` (no trailing slash).
      It is optional now (the code defaults to this address on Vercel), but
      setting it removes the build warning and documents the choice. Variables
      starting `NEXT_PUBLIC_` are built into the pages, so **redeploy** after
      adding or changing it (Deployments → latest → ⋯ → Redeploy). If it is ever
      set to a malformed, `http://` or local address, the production build stops
      and says why.
- [ ] **5. Merge, let Vercel deploy, then run the production audit:** GitHub →
      Actions → **SEO quality** → **Run workflow** (or locally
      `npm run seo:audit:production`). Expect **0 failures**. Before this branch
      it had 3, all the `www` duplicate.

## Search engines (the most important part)

- [ ] **6. Google Search Console**, following
      [`SEARCH_CONSOLE_SETUP.md`](SEARCH_CONSOLE_SETUP.md): Domain property via a
      DNS TXT record, submit `sitemap.xml`, inspect the home page, request
      indexing for the home page and the main pages over two or three days.
- [ ] **7. Bing Webmaster Tools** → Import from Google Search Console
      ([`BING_WEBMASTER_SETUP.md`](BING_WEBMASTER_SETUP.md)).
- [ ] **8. Record the baseline** in
      [`SEO_MONITORING_GUIDE.md`](SEO_MONITORING_GUIDE.md#baseline).

## Measurement

- [ ] **9. Tag Manager container**: a GA4 Google tag on All Pages, and GA4 event
      tags on Custom Event triggers `virtual_page_view`, `cta_click` and
      `tool_use` ([`SEO_MONITORING_GUIDE.md`](SEO_MONITORING_GUIDE.md#tag-manager-setup)).
      Until then no click or tool use is recorded in GA4.
- [ ] **10. (Optional) Direct GA4** for sign-ups: set
      `NEXT_PUBLIC_GA_MEASUREMENT_ID` (Production only) and redeploy. Sign-ups
      happen on sign-in screens, where Tag Manager is deliberately not loaded.
- [ ] **11. Filter your own visits** in GA4 (Admin → Data filters → Internal
      traffic).

## Protecting what's been fixed

- [ ] **12. GitHub → Settings → Branches → main → Require status checks:**
      add `local-build` from the `SEO quality` workflow, so a pull request that
      breaks canonicals, the sitemap or noindex can't be merged.
- [ ] **13. Keep the scheduled workflow enabled.** GitHub disables scheduled
      workflows in repositories with no activity for 60 days; re-enable it from
      the Actions tab if that happens.

## Brand and links

- [ ] **14. Create official profiles** (at least one of X, Instagram, LinkedIn,
      YouTube) named "DoOrDie UPSC", with the same one-line description and a
      link to the site. Then add their URLs to `SITE.sameAs` in
      `src/lib/seo/config.ts` (a one-line PR).
- [ ] **15. Start the off-page plan** in
      [`OFF_PAGE_STRATEGY.md`](OFF_PAGE_STRATEGY.md): Product Hunt, two or three
      genuinely useful forum answers a week, five study circles. Always
      disclose that you make DoOrDie.

## Decisions for later

- [ ] **16. Negative marking in the app** (finding F-27): the mock logger
      deducts 0.66 and 0.83; UPSC deducts exactly a third (0.667 and 0.833).
      Changing `src/components/mocks/composer.tsx` would make new mocks exact;
      saved mocks keep their scores. Decide, then update the sentences on
      `/upsc-progress-tracker`, `/upsc-mock-test-tracker` and the calculator's
      FAQ that describe it.
- [ ] **17. Re-take the product screenshots** (`npm run seo:screenshots`, then
      `npm run seo:og`) once the navigation changes in the open pull requests
      are merged; the current ones show a retired sidebar item (F-28).
- [ ] **18. A Play Store listing** (a Trusted Web Activity) costs a one-time
      developer fee and upkeep; it would add a store page and a `sameAs`
      profile.
- [ ] **19. Approve, or not, a named author** for guides. Today they are
      published by "DoOrDie". A real name and background would add credibility,
      but only with your consent.
- [ ] **20. Update the countdown page** the day UPSC publishes the CSE 2027
      notification (due 13 January 2027).

None of this guarantees a ranking. Expect weeks before pages are indexed and
months before positions settle; track it with the reports in
[`SEO_MONITORING_GUIDE.md`](SEO_MONITORING_GUIDE.md).
