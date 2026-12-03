/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — where the workspace exists at all
   Set at build time: next.config.mjs resolves NEXT_PUBLIC_DISCOVER_MODE
   with scripts/discover-mode.mjs.

     preview  the Discover workspace at /discover, for the owner to
              experience the draft release: a Vercel Preview, local
              builds, development and the tests
     off      nowhere: /discover is a 404. Always the case in production
              until Phase 03's publication record decides instead

   Anything other than "preview" means off, so a mistyped value fails
   closed. Production is off whatever is set: no unfinished Discover
   reaches students before the owner publishes a release.
   ════════════════════════════════════════════════════════════════ */

export type DiscoverMode = "preview" | "off";

export function discoverMode(raw: string | undefined = process.env.NEXT_PUBLIC_DISCOVER_MODE): DiscoverMode {
  return raw === "preview" ? "preview" : "off";
}
