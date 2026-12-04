# Release blockers

What stands between this PR and each next step, as of 3 December 2026.
Defects are in [FINAL_REQUIREMENTS_MATRIX.md](FINAL_REQUIREMENTS_MATRIX.md):
none is P0, every P1 is resolved, and no open item blocks merging.

## Merging with Discover unpublished: no blocker

Conditions, all checkable before pressing Merge
([OWNER_DEPLOYMENT_GUIDE.md](OWNER_DEPLOYMENT_GUIDE.md) steps 1, 2 and 8):

| Condition | State |
| --- | --- |
| CI (SEO quality: type check, lint, unit tests, database tests, SEO audit) green on the final SHA | See the PR description |
| Vercel preview built from the final SHA | See the PR description |
| `NEXT_PUBLIC_DISCOVER_MODE` not set in Vercel's Production environment, or `off` | The owner confirms; this PR changed no Vercel setting |
| A database dump taken | Owner, step 1 |

With these, merging changes nothing students can see. Every Discover
address is a 404 in production, the entry points are left out of the build,
and app pages carry 2 to 3 KB more JavaScript.

## Production activation: blocked until these are done

| # | Blocker | Why it blocks | Clears when |
| --- | --- | --- | --- |
| B-1 | Release Studio's migration isn't applied to the hosted project | Release Studio and the student surfaces read its tables | The preflight passes, the migration runs, the postflight passes (steps 5 to 7) |
| B-2 | Firefox and WebKit (Safari) weren't run | Their system libraries can't be installed in this sandbox; Chromium alone was checked | The owner opens the Vercel preview in Firefox and Safari: the overview, a chapter, a sample, Home's card, Release Studio's stages |
| B-3 | No physical phone or tablet was used | Touch, safe areas and real performance differ from emulation | An iPhone and an Android phone, through step 16 |
| B-4 | No screen reader was used | axe checks names and roles, not the spoken experience | VoiceOver and NVDA through the overview and one chapter |
| B-5 | The figures scan was measured on PGlite with generated rows only | Real snapshots are larger | An administrator opens the figures once after publication and it answers in a few seconds |

B-1 is a hard blocker. B-2 to B-4 are verification the owner can do on the
Vercel preview before setting `live`. B-5 can wait until after
publication, because the figures are counted only on request.

## Publishing The Next Chapter

Needs production activation first (B-1), then steps 11 to 16. Publishing is
a deliberate act: a Super Admin previews the exact version and types the
title.

## Not blockers

These open items have workarounds and are recorded in the register:
- O-01: text at 200% on a chapter;
- O-02: soft 404s inside `/discover` when it is on;
- O-03: "joined after" compares dates only;
- O-04: the loaders check, which fails on `main` too;
- O-05: Release Studio's tables aren't in Data Guardian;
- O-06: no scheduling;
- O-07: turn the announcement off before turning Discover off.
