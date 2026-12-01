# Bing Webmaster Tools setup

Bing's index also feeds Yahoo's results, much of DuckDuckGo's, and Microsoft
Copilot's web answers. Owner-side, about 15 minutes, after Search Console is set
up.

## 1. Add the site

1. [Bing Webmaster Tools](https://www.bing.com/webmasters) → sign in with a
   Microsoft, Google or Facebook account.
2. Choose **Import from Google Search Console**. It copies the verified site and
   its sitemap and needs no code. This is the simplest route.
3. If you'd rather add it by hand: **Add your site manually** →
   `https://itsdoordie.site` → choose a verification method:
   - **DNS (CNAME)**: add the CNAME record it shows, where the domain's DNS is
     managed (as in Search Console step 1).
   - **HTML meta tag**: copy only the `content` value of the `msvalidate.01`
     tag into the Vercel environment variable
     `NEXT_PUBLIC_BING_SITE_VERIFICATION` (Production), **redeploy**, then
     press Verify. The site already renders the tag when that variable is set
     (`src/app/layout.tsx`).

## 2. Sitemap

**Sitemaps** → Submit sitemap → `https://itsdoordie.site/sitemap.xml` (already
there if imported). Expect "Success" and 29 URLs once this branch is live.

## 3. Inspect and submit URLs

- **URL Inspection** → `https://itsdoordie.site/` → see whether it is indexed
  and the live-URL result.
- **URL Submission** → submit the home page and the new pages. Bing's daily
  quota is shown on the page.

## 4. Site Scan and SEO reports

**Site Scan** → start a scan of `https://itsdoordie.site` (up to a few hundred
pages). Compare its findings with `npm run seo:audit:production`; they should
agree. Bing may flag long descriptions; those are display preferences, not
errors.

## IndexNow

IndexNow lets a site tell Bing and other participating engines (Yandex, Seznam,
Naver) about changed URLs straight away. Google doesn't use it.

**Recommendation: not now.** It needs a key file served from the site and a call
on every publish, which here would mean a deploy hook or a script the owner
runs. The site publishes a few pages a month, and Bing reads the sitemap
already. Revisit if publishing becomes frequent. If added later:

1. Generate a key at <https://www.bing.com/indexnow/getstarted> and serve it at
   `https://itsdoordie.site/<key>.txt` (a file in `public/`).
2. After a deploy that adds or changes pages, POST the changed URLs to
   `https://api.indexnow.org/indexnow` with the key, from a trusted machine or
   CI, never from visitors' browsers.

## Monthly

**Search Performance** (clicks, impressions, queries, pages) next to Search
Console's, and **Reports → Backlinks** for sites linking to DoOrDie, which is
the free way to see referring domains.
