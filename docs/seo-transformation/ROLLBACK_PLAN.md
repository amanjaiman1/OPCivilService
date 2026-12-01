# Rollback plan

How to undo this branch, all of it or one part, and what to watch in the first
days after it deploys. Nothing in it changes the database, Supabase settings,
accounts or stored data, so every rollback is a code rollback.

## Fastest: Vercel instant rollback

Vercel → the project → **Deployments** → the last production deployment before
the merge → ⋯ → **Instant Rollback** (or **Promote to Production**). The
previous build is live again in seconds, with no rebuild. Use this first if the
site misbehaves, then fix forward or revert in Git.

## Reverting in Git

Open a pull request that reverts the merge commit (`git revert -m 1 <merge sha>`)
or individual commits. Each commit stands alone:

| Commit | What it changes | Revert alone? | Notes |
| --- | --- | --- | --- |
| `1c8a7b7` Publish one canonical address and redirect www to it | `site-origin.mjs`, `config.ts`, `next.config.mjs` | Yes | Brings back the `www` duplicate and the unpinned fallback |
| `0dcceaa` Keep the sitemap and public pages whole… | `public-content.ts`, `sitemap.ts`, changelog noindex | Yes | Brings back empty-on-failure pages |
| `89ab5ac` Lead the home page with the brand… | Home title/H1/copy, titles, schema, `lang`, fonts, manifest | Yes | |
| `5ddcdbc` Add a mock test tracker page and a negative marking calculator | Two new pages and the links to them | Only together with `89af6ab`, `0731c56`, `1fd2d93`, `725328b`, `1a104f1` (they reference the new pages) | If the pages are removed after Google has indexed them, return a 404 (the default) rather than redirecting them to the home page |
| `89af6ab` Social cards | `social-cards.ts`, `public/og/*.jpg`, metadata | Yes (after the pages above, or with them) | Pages fall back to the brand card |
| `5174acc` Tag Manager events | `analytics.tsx`, two links → full page loads | Yes | |
| `f76acbe`, `21024cd` Audit and CI | `scripts/seo*`, workflow, `package.json` | Yes | Or disable the workflow: Actions → SEO quality → ⋯ → Disable |
| `0731c56` Mistake-notebook guide | One guide and links | Yes | |
| Documentation commits | `docs/` | – | No effect on the site |

## Specific failure modes and their fixes

| Symptom | Likely cause | Fix without a rollback |
| --- | --- | --- |
| Production build fails with `[seo] This production build would publish the wrong canonical address` | `NEXT_PUBLIC_SITE_URL` in Vercel is malformed, `http://` or local | Correct it (or delete it: the default is `https://itsdoordie.site`) and redeploy |
| Redirect loop between `itsdoordie.site` and `www.itsdoordie.site` | Vercel was set to redirect the apex to `www`, while the code redirects `www` to the apex | Set Vercel's redirect the other way (www → apex), or, if `www` must be primary, set `NEXT_PUBLIC_SITE_URL=https://www.itsdoordie.site` and redeploy; the code then redirects the apex to `www` |
| Canonicals point somewhere unexpected | `NEXT_PUBLIC_SITE_URL` set to another domain | Correct it and redeploy |
| A review or changelog page answers 500 | Supabase unreachable and no cached copy yet; by design (a 404 would be worse) | Check Supabase status; it recovers on its own when the database answers |
| `/changelog` is `noindex` | No published entries; by design | Publish the first entry; it becomes indexable within five minutes |
| GA4 shows double page views | The container has both a History Change trigger and the `virtual_page_view` trigger | Keep one ([`SEO_MONITORING_GUIDE.md`](SEO_MONITORING_GUIDE.md#tag-manager-setup)) |
| The `SEO quality` workflow fails on a PR for a reason that isn't an SEO problem | A check is too strict | Adjust the budget or check in `scripts/seo-audit.mjs`, in the same PR, with the reason in the commit message |

## Watch after deploying

- Day 0: `npm run seo:audit:production` (or the workflow) → 0 failures;
  `https://www.itsdoordie.site/features` → `308` to the apex; Search Console
  URL Inspection → Test live URL on `/`.
- Days 1–7: the daily `production` job; Vercel logs for `[sitemap]` or
  `[public-content]` errors; sign-in and the app work (the e2e suite passed
  24/24 on this branch).
- Weeks 1–4: Search Console Pages report for unexpected exclusions.

URLs were only added, never renamed or removed, so no redirects are needed if
this branch stays.
