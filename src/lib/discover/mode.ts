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
     live     what students get: only releases published in Release
              Studio, read from the database. Nothing appears until the
              owner publishes one. In production only when
              NEXT_PUBLIC_DISCOVER_MODE=live is set there, the owner's
              step once the migration is applied
              (docs/discover/OWNER_DEPLOYMENT_GUIDE.md).
     off      nowhere: /discover and /whats-new are 404s, no entry point
              shows, Release Studio has no page. Production when nothing
              (or anything but "live") is set: the preview never reaches it.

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
