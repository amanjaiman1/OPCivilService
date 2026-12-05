# The feature tour (replaced)

The application-wide feature tour and the static Entry Guide have been replaced
by **interactive walkthroughs**: a per-form animated demonstration that shows
the real form filling itself in, a simulated save, and the connected ecosystem
the entry flows into. The generic tour's animation infrastructure
(`src/components/tour/kit.tsx`) is reused by the new player.

The walkthroughs have since been replaced in turn by **Project Lumen**'s
"Show me how" lessons: see **[lumen/README.md](lumen/README.md)** for the
architecture and **[lumen/coverage.md](lumen/coverage.md)** for the coverage
matrix.

What changed:

- The top bar's Tour button is now **HTF** ("How to fill"), and contextual: it
  opens the walkthrough for the page you're on, and hides on a page that has
  none. Its mark is a form that fills itself in on a loop.
- First use opens the relevant walkthrough by itself (a new account) or offers
  it (an existing one), per form, not one generic tour on the dashboard.
- The static **Entry Guide** button and its text dialog are gone; Daily Capture
  has an HTF control in the popup instead of the old in-form guide.
- Completion is stored per account and per walkthrough in `profile.walkthroughs`,
  not a single `tourSeenAt` flag.
