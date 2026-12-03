# SEO setup guide

The manual steps that make the public site findable once this code is deployed:
the domain, environment variables, Supabase, Google Search Console, Bing, and
(optionally) Google Analytics. Then the checks to run after each deploy and a
routine for keeping an eye on it.

Nothing here costs money. Search engines decide when and how they rank pages;
these steps make sure they can find, read and trust the site, but nobody can
guarantee positions or traffic.

> **December 2026:** the SEO transformation in
> [`seo-transformation/`](seo-transformation/EXECUTIVE_SUMMARY.md) updated this
> guide (the www redirect, the pinned canonical address, Tag Manager events, the
> three audit modes). Its [owner checklist](seo-transformation/OWNER_ACTION_CHECKLIST.md)
> is the short version of everything below, and
> [`seo-transformation/SEARCH_CONSOLE_SETUP.md`](seo-transformation/SEARCH_CONSOLE_SETUP.md)
> is the detailed Search Console walkthrough.

## What changed for people who already use the app

- **The dashboard is now at `/dashboard`.** The home page `/` is the public
  site. Someone signed in who opens `/` (a bookmark, typing the address, or the
  installed app) is sent straight to `/dashboard`, so nobody has to change
  anything.
- **The installed app** now starts at `/dashboard`. Copies installed earlier may
  keep opening the old address for a while; the redirect above takes them to the
  dashboard either way.
- **The service worker cache** was renewed (version 8), so every device fetches
  the new pages the first time it opens the site.

## 1. Choose the main domain

Search engines should see one address for the site.

1. In Vercel, open the project → **Settings → Domains**.
2. If you have your own domain (for example from GoDaddy), make sure it is listed
   and shows **Valid Configuration**. For DoOrDie the main domain is
   `itsdoordie.site`. Edit `www.itsdoordie.site` and set it to **Redirect to**
   `itsdoordie.site` (permanent, 308). Until December 2026 both answered `200`
   with the same pages. The code now also redirects the `www` spelling of the
   canonical host to it (`src/lib/seo/site-origin.mjs`), so the two point the
   same way; never set Vercel to redirect the other way.
3. If you don't have your own domain, the `….vercel.app` production address is
   the main domain. You can add your own domain later; repeat these steps then.

## 2. Set the environment variables

Vercel → project → **Settings → Environment Variables**. Add these for the
**Production** environment. Variables starting with `NEXT_PUBLIC_` are built into
the pages, so **redeploy after changing any of them** (Deployments → the latest
production deployment → ⋯ → Redeploy).

| Variable | Needed? | Example | What it does |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Recommended | `https://itsdoordie.site` | The address used in canonical links, the sitemap, robots.txt, social previews and the www redirect. Use the main domain from step 1, with `https://` and no trailing slash. Without it, Vercel deployments use `https://itsdoordie.site` (a fork must set its own). A production build stops with the reason if the value is malformed, `http://` or a local address. |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Recommended | `hello@example.com` | Shown on `/contact`, which the privacy policy and terms point to. It is the only way the site offers to reach you, so without it visitors have no contact route. The Creator page names the person behind DoOrDie but publishes no personal address, so use one made for DoOrDie rather than a private inbox. |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | Optional | `G-XXXXXXXXXX` | Adds direct GA4 after consent on public pages and sign-in screens. See step 6. |
| `NEXT_PUBLIC_BING_SITE_VERIFICATION` | Optional | `1A2B3C…` | Bing Webmaster Tools' verification code. See step 5. |

Preview deployments are never indexed, whatever these are set to: they answer
`noindex` and their robots.txt blocks crawling.

## 3. Update Supabase

Supabase → **Authentication → URL Configuration**:

| Setting | Value |
| --- | --- |
| Site URL | The main domain, e.g. `https://example.com` |
| Redirect URLs | `https://example.com/auth/callback` and `https://example.com/reset-password` (keep the `http://localhost:3000` pair for local work) |

The paths haven't changed, so if your domain hasn't changed either there is
nothing new to add. If an email link ever lands on the home page instead (this
happens when its address isn't in the Redirect URLs list), the home page now
passes it on to the right screen.

## 4. Google Search Console

The site already carries your Google verification tag (added in PR #40), so the
property you verified with it stays verified.

1. Open [Search Console](https://search.google.com/search-console). If the
   verified property is not the main domain from step 1, add the main domain as
   a new property:
   - **Domain property** (recommended for your own domain): Search Console gives
     a TXT record. Add it wherever the domain's DNS is managed: GoDaddy's DNS
     page (record type TXT, name `@`), or Vercel's Domains page if the domain
     uses Vercel's nameservers. It covers `www`, the bare domain and
     `http`/`https` together.
   - **URL-prefix property**: choose "HTML tag" and send the code to whoever
     maintains the site, to add it next to the existing one in
     `src/lib/seo/config.ts`. Keep the old code; removing it un-verifies the old
     property.
2. **Sitemaps** → enter `sitemap.xml` → Submit. Expect "Success" and 30
   discovered pages (December 2026).
3. **URL Inspection** → paste the home page address → **Request indexing**. Do
   the same for the five feature pages (`/upsc-syllabus-tracker`,
   `/daily-study-tracker`, `/upsc-revision-tracker`, `/upsc-progress-tracker`,
   `/upsc-study-planner`). There is a small daily limit; spread the rest over a
   few days or let the sitemap do it.
4. After a week or two, open **Indexing → Pages**. Expect:
   - The public pages moving to **Indexed** over the following weeks.
   - Sign-in and app pages under **Excluded by 'noindex' tag**. That is
     intended: they are private.
   - **Discovered – currently not indexed** for some pages at first. This is
     normal for a new site and clears with time and links.
5. **Settings → Associations**: link the property to Google Analytics if you use
   step 6.

## 5. Bing Webmaster Tools

Bing also supplies Yahoo's results.

1. Open [Bing Webmaster Tools](https://www.bing.com/webmasters) and sign in.
2. Choose **Import from Google Search Console**. It copies the verified site and
   its sitemap, and needs no code.
3. Or add the site by hand: choose the **HTML Meta Tag** option and copy only
   the `content` value of the `msvalidate.01` tag. Set it as
   `NEXT_PUBLIC_BING_SITE_VERIFICATION` (step 2), redeploy, then press Verify.
   Then submit `https://example.com/sitemap.xml` under **Sitemaps**.

## 6. Google Analytics 4 (optional)

Analytics only loads for visitors who press **Accept all** in the cookie banner
(or switch Analytics on in **Cookie settings**, at the foot of every page),
only on the public pages and sign-in screens, and never inside anyone's
account. The public site loads Tag Manager container `GTM-WMRWPLMS` after
consent, including when the direct GA4 integration below is disabled.

1. At [analytics.google.com](https://analytics.google.com): **Admin → Create →
   Property**. Time zone India, currency Indian rupee.
2. Add a **Web** data stream with the main domain. Copy its **Measurement ID**
   (`G-…`) into `NEXT_PUBLIC_GA_MEASUREMENT_ID` (Production only, so previews
   don't count) and redeploy.
3. In the data stream, open **Enhanced measurement → ⚙ → Page views → Show
   advanced settings** and **untick "Page changes based on browser history
   events"**. The site sends its own page views; leaving this on counts pages
   twice.
4. **Admin → Data collection and modification → Data retention**: set event data
   retention to 14 months (the default is 2), so you can compare months.
5. **Admin → Data display → Key events → New key event**: name it `sign_up`.
6. **Admin → Data display → Custom definitions → Create custom dimension**
   (scope: Event) for the parameters `cta`, `tool` and `action`, so the reports
   can break the events down.

**Adding a tag in Tag Manager.** The site's Content Security Policy
(`next.config.mjs`) allows Tag Manager, GA4, Google signals and Tag Manager's
Preview mode, using the hosts Google lists in its
[CSP guide](https://developers.google.com/tag-platform/security/guides/csp).
A tag that loads from or sends to any other host (an ads pixel, a heatmap
tool) is blocked by the browser until its hosts are added to
`contentSecurityPolicy()` there. Check with
[Tag Assistant](https://tagassistant.google.com), which lists anything the
policy blocked, before publishing the container. Custom JavaScript variables
need `'unsafe-eval'`, which the policy doesn't allow; use a custom template.

What the site sends:

| Event | When | Parameters |
| --- | --- | --- |
| `page_view` (direct GA4) / `virtual_page_view` (Tag Manager dataLayer, client-side page changes only) | Each public page viewed | page path, title and location (without the #fragment) |
| `cta_click` | A tracked button or link is pressed (sign-up buttons, `demo_start`, `install_header`) | `cta` (e.g. `cta_hero`, `cta_header`, `cta_mocks`, `cta_article_<guide>`), `link_url`, `page_path` |
| `tool_use` | A free tool is used: the countdown planner, the revision dates copied or downloaded, the negative marking calculator, a template printed | `tool`, `action` |
| `sign_up` | The sign-up form succeeds (direct GA4 only: Tag Manager never loads on sign-in screens) | `method: email` |

Since December 2026 the first three also reach Tag Manager as dataLayer events
(after consent, public pages only); before that they reached GA4 only, so with
Tag Manager alone nothing was recorded. The container setup is in
[`seo-transformation/SEO_MONITORING_GUIDE.md`](seo-transformation/SEO_MONITORING_GUIDE.md#tag-manager-setup).

`sign_up` is reliable while "Confirm email" is on in Supabase (the "check your
inbox" screen stays open). If you turn confirmation off, the app opens at once
and the event may sometimes be lost before it is sent; count sign-ups in
Supabase → Authentication → Users instead.

## 7. Check the live site after deploying

Replace `example.com` with the main domain.

| Check | Where | Expect |
| --- | --- | --- |
| robots.txt | `https://example.com/robots.txt` | `Allow: /`, `Disallow: /api/` and a `Sitemap:` line on your domain |
| Sitemap | `https://example.com/sitemap.xml` | 30 addresses (December 2026, with the Creator page), all on your domain |
| Everything at once | `npm run seo:audit:production` (or GitHub → Actions → SEO quality → Run workflow) | 0 failures |
| A page as Google sees it | Search Console → URL Inspection → **Test live URL** → View tested page | The page's text is in the HTML, and the canonical is the page's own address |
| Structured data | [Rich Results Test](https://search.google.com/test/rich-results) on `/upsc-syllabus-tracker` and a guide | Breadcrumbs found on both; Article found on the guide; no errors |
| Structured data, everything | [Schema Markup Validator](https://validator.schema.org/) on `/` | Organization, WebSite and WebApplication with no errors |
| Speed | [PageSpeed Insights](https://pagespeed.web.dev/) on `/` and a guide, mobile | Performance, Accessibility, Best Practices and SEO scores. "Field data" appears only once enough Chrome users have visited. |
| Social card | Paste a page link into WhatsApp or Telegram | The DoOrDie image, title and description |
| Private pages | URL Inspection on `/dashboard` | "Excluded by 'noindex' tag" |

The home page's WebApplication data will not show as a rich result in the Rich
Results Test. Google only shows software-app rich results with ratings or
reviews, and DoOrDie has none it could honestly publish. The data still tells
search engines what the product is. FAQ rich results are no longer shown by
Google, so the pages have none.

Run the same checks on a local build before a big change with
`npm run seo:audit:local`, against a preview with
`npm run seo:audit:preview -- --url <preview URL>`, and against the live site
with `npm run seo:audit:production` (see the README). The `SEO quality`
workflow runs them on pull requests, previews and daily.

## 8. Keep an eye on it

**First two weeks:** the sitemap shows "Success" and the home page is indexed
(URL Inspection).

**Monthly, about 30 minutes:**

- Search Console → **Performance**: which searches and pages get impressions
  and clicks. Compare with [`SEO_KEYWORD_MAP.md`](SEO_KEYWORD_MAP.md) and follow
  the "Search Console signals" rules in
  [`SEO_CONTENT_ROADMAP.md`](SEO_CONTENT_ROADMAP.md).
- **Indexing → Pages**: any public page not indexed, and why.
- **Experience → Core Web Vitals**: once there is enough data, any page marked
  "Poor" or "Needs improvement".
- Supabase → **Usage** and Resend → **Usage**: more visitors means more
  sign-ups, and both free plans have limits (see below).

**Every three or four months:** `npm run seo:suggest` for fresh search
suggestions, and `npm run seo:audit` after content changes.

**When UPSC publishes anything** (the CSE 2027 notification is due on 13 January
2027): update the countdown page the same day.

## Free-plan limits to watch

The site was sized for a small group of accounts on free plans. If the public
site brings many sign-ups, these are the limits that will be reached first:

| Service | Free limit | What happens at the limit |
| --- | --- | --- |
| Supabase database | 500 MB | Supabase can switch the database to read-only, so new saves fail |
| Supabase egress | 5 GB a month | Supabase warns you, and can restrict the project if usage stays over |
| Resend email | 100 a day, 3,000 a month | Confirmation and password-reset emails stop until the limit resets |
| Supabase auth emails over custom SMTP | 30 an hour by default (adjustable under Authentication → Rate Limits) | Further sign-ups in that hour get a rate-limit error |

Supabase → Organization → **Usage** and Resend → **Usage** show where you stand.
If sign-ups grow beyond these, turn off "Allow new users to sign up" in
Supabase until you decide whether to upgrade.
