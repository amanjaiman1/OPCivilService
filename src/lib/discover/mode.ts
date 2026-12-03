/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — where Discover exists, and what it shows
   Set at build time: next.config.mjs resolves NEXT_PUBLIC_DISCOVER_MODE
   with scripts/discover-mode.mjs.

     preview  the owner's preview: /discover, its entry points and
              /whats-new show the newest release in the code catalog
              (a draft), each marked as a preview and kept out of
              search. A Vercel Preview, local builds, development and
              the tests. Release Studio is there too, and works once
              its migration has been applied to that project.
     live     what students would get: only releases published in
              Release Studio, read from the database. Nothing appears
              until the owner publishes one. Never set in production in
              Phase 03 (scripts/discover-mode.mjs refuses it there);
              Phase 04 activates it (docs/discover/PHASE_04_INTEGRATION_GUIDE.md).
     off      nowhere: /discover and /whats-new are 404s, no entry point
              shows, Release Studio has no page. Production, whatever
              is set, until Phase 04.

   Anything else means off, so a mistyped value fails closed.
   ════════════════════════════════════════════════════════════════ */

export type DiscoverMode = "preview" | "live" | "off";

export function discoverMode(raw: string | undefined = process.env.NEXT_PUBLIC_DISCOVER_MODE): DiscoverMode {
  return raw === "preview" || raw === "live" ? raw : "off";
}

/** Whether Discover exists in this build at all: its routes, entry points and Release Studio. */
export function discoverEnabled(mode: DiscoverMode = discoverMode()): boolean {
  return mode !== "off";
}
