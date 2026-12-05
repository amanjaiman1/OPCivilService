import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { hostMatcher, resolveSite } from "./src/lib/seo/site-origin.mjs";
import { buildEchoRuntime, resolveEchoMode, resolveEchoVoice } from "./scripts/echo-runtime.mjs";
import { resolveDiscoverMode } from "./scripts/discover-mode.mjs";

/* ── The canonical address ─────────────────────────────────────────
   Resolved once per build from the environment (src/lib/seo/
   site-origin.mjs). A production build whose NEXT_PUBLIC_SITE_URL would
   publish a wrong address (malformed, http, localhost) stops here with
   the reason, instead of shipping canonical links to the wrong place.
   Everything else that is odd is printed and the build carries on. */
const site = resolveSite(process.env);
for (const warning of site.warnings) console.warn(`[seo] ${warning}`);
if (site.errors.length) {
  throw new Error(
    `[seo] This production build would publish the wrong canonical address:\n  - ${site.errors.join("\n  - ")}\n` +
      "Fix NEXT_PUBLIC_SITE_URL in Vercel → Settings → Environment Variables (Production), then redeploy. " +
      "See docs/seo-transformation/OWNER_ACTION_CHECKLIST.md.",
  );
}

/* ── Content Security Policy ───────────────────────────────────────
   Where a page may load scripts, styles, images and frames from, and
   where it may send data. Every page here is static (prerendered, cached
   at the edge, and kept by the service worker for offline use), so the
   policy has no per-request nonce: Next.js can only add nonces to pages
   rendered on every request, which would end static generation, ISR and
   edge caching for the whole site
   (https://nextjs.org/docs/app/guides/content-security-policy). Inline
   scripts are therefore allowed ('unsafe-inline': the pre-paint theme
   script and Next's own), and everything else is a list.

   Third parties: Google Tag Manager and the GA4 tag it loads, on public
   pages and sign-in screens after consent (components/marketing/
   analytics.tsx), with the hosts Google documents for GA4, Google
   signals and Tag Manager's Preview mode
   (https://developers.google.com/tag-platform/security/guides/csp).
   A tag added in the GTM console that loads from another host must be
   added here too, or the browser blocks it.

   Images may come from any https host: changelog entries can show an
   image from an address the team chooses (lib/platform/validate.ts).

   YouTube, for Popup Studio's videos, and only once a student presses
   play (components/popups/youtube-video.tsx): the privacy-enhanced
   player from www.youtube-nocookie.com in a frame, and YouTube's IFrame
   Player API, whose loader (/iframe_api) and the script it injects
   (/s/player/…/www-widgetapi.js) are both served from www.youtube.com.
   Nothing else: the player's own requests are governed by its frame. */
function contentSecurityPolicy() {
  let supabase = [];
  try {
    const origin = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").origin;
    // REST, Auth and Storage on the origin; Realtime on its WebSocket twin.
    supabase = [origin, origin.replace(/^http/, "ws")];
  } catch {
    // Local-only mode: no cloud at all.
  }
  const dev = process.env.NODE_ENV === "development";
  // Vercel's toolbar on preview deployments (never on production).
  const vercel = process.env.VERCEL_ENV === "preview";
  const tagManager = ["https://www.googletagmanager.com", "https://tagmanager.google.com"];
  const analytics = [
    "https://*.google-analytics.com",
    "https://*.analytics.google.com",
    "https://*.g.doubleclick.net",
    "https://www.google.com",
    "https://www.google.co.in",
    "https://pagead2.googlesyndication.com",
  ];
  // Popup Studio's YouTube videos (docs/popup-studio/YOUTUBE_INTEGRATION.md).
  const youtubePlayer = "https://www.youtube-nocookie.com";
  const youtubeApi = "https://www.youtube.com";
  const directives = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(dev ? ["'unsafe-eval'"] : []), ...tagManager, youtubeApi, ...(vercel ? ["https://vercel.live"] : [])],
    "style-src": ["'self'", "'unsafe-inline'", ...tagManager, "https://fonts.googleapis.com", ...(vercel ? ["https://vercel.live"] : [])],
    // The Supabase origin by name too, for attachment previews from a local http one.
    "img-src": ["'self'", "data:", "blob:", "https:", ...supabase.slice(0, 1)],
    "font-src": ["'self'", "data:", "https://fonts.gstatic.com", ...(vercel ? ["https://vercel.live", "https://assets.vercel.com"] : [])],
    "connect-src": [
      "'self'",
      ...supabase,
      "https://www.googletagmanager.com",
      ...analytics,
      ...(vercel ? ["https://vercel.live", "wss://ws-us3.pusher.com"] : []),
      ...(dev ? ["ws:"] : []),
    ],
    "media-src": ["'self'", "blob:"],
    "frame-src": ["'self'", ...supabase.slice(0, 1), "https://www.googletagmanager.com", "https://td.doubleclick.net", youtubePlayer, ...(vercel ? ["https://vercel.live"] : [])],
    "worker-src": ["'self'"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'self'"],
  };
  return Object.entries(directives)
    .map(([name, sources]) => `${name} ${[...new Set(sources)].join(" ")}`)
    .join("; ");
}

function updatePagePolicy() {
  const html = readFileSync(new URL("./public/updating.html", import.meta.url), "utf8").replace(/\r\n?/g, "\n");
  const hash = (content) => `sha256-${createHash("sha256").update(content).digest("base64")}`;
  const moduleHash = hash(readFileSync(new URL("./public/revel-handover.mjs", import.meta.url)));
  if (!html.includes(`src="/revel-handover.mjs" integrity="${moduleHash}"`)) {
    throw new Error("Refresh the integrity hash for revel-handover.mjs in updating.html.");
  }
  const inline = (tag) => [...html.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "g"))].map(([, body]) => `'${hash(body)}'`);
  return [
    "default-src 'none'",
    `script-src '${moduleHash}' ${inline("script").join(" ")}`,
    `style-src ${inline("style").join(" ")}`,
    "img-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/**
 * Project Focus's rollout (src/lib/focus/availability.ts): what the owner set,
 * or by deployment: off in production, the demo only on a Vercel Preview
 * (which may share the production database), on everywhere else (development,
 * tests, local builds).
 */
const focusSet = process.env.NEXT_PUBLIC_FOCUS_MODE;
/** Anything set that isn't "on", "demo" or "off" means off, with a warning: it fails closed, like Echo's. */
const focusMode = !focusSet
  ? process.env.VERCEL_ENV === "production" ? "off" : process.env.VERCEL_ENV === "preview" ? "demo" : "on"
  : ["on", "demo", "off"].includes(focusSet) ? focusSet : "off";
if (focusSet && focusMode !== focusSet) console.warn(`[focus] NEXT_PUBLIC_FOCUS_MODE=${focusSet} isn't "on", "demo" or "off": Focus is off.`);

/**
 * Project Echo's rollout (src/components/echo/availability.ts), separate from
 * Focus's: "on" (the demo, and signed-in accounts the Admin Center's runtime
 * controls allow), "demo" (the interactive demo only, on its in-memory
 * sample) or "off". Set by the owner, or by deployment: off in production,
 * the demo elsewhere (a Vercel Preview, local builds, the tests); "on" only
 * when the owner sets it. Anything else the owner sets, a typo included,
 * means off: it fails closed.
 */
const { mode: echoMode, warning: echoWarning } = resolveEchoMode(process.env.NEXT_PUBLIC_ECHO_MODE, site.deployment);
if (echoWarning) console.warn(echoWarning);
/** Echo's voice on its own switch (NEXT_PUBLIC_ECHO_VOICE): "en" or "off"; typed Echo works either way. */
const { voice: echoVoice, warning: voiceWarning } = resolveEchoVoice(process.env.NEXT_PUBLIC_ECHO_VOICE, echoMode);
if (voiceWarning) console.warn(voiceWarning);

/**
 * The speech runtime (scripts/echo-runtime.mjs): the app's Echo workers and
 * onnxruntime-web's .wasm, in a content-hashed folder under public/. Built only
 * when this build offers Echo, so a production build with Echo off ships none of it.
 */
const echoRuntime = echoVoice === "en" && process.env.ECHO_RUNTIME !== "skip" ? await buildEchoRuntime() : "";

/**
 * The Echo workers' own policies. A dedicated worker is governed by the policy
 * its script arrives with, not the page's (CSP Level 3), so each gets only what
 * it needs and the pages' policy above stays as it is:
 *   transcription  compile WebAssembly ('wasm-unsafe-eval') and read its .wasm from this origin; no network
 *   download       reach the model host, and nothing else
 */
const ECHO_WORKER_CSP = {
  transcribe: "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self'; base-uri 'none'",
  install: "default-src 'none'; connect-src https://huggingface.co https://*.hf.co; base-uri 'none'",
};
const IMMUTABLE = { key: "Cache-Control", value: "public, max-age=31536000, immutable" };

/**
 * Project DISCOVER (src/lib/discover/mode.ts): "preview" (the code catalog's
 * draft, for the owner) on a Vercel Preview, local builds and the tests;
 * "live" (only what Release Studio published) where it is set; production is
 * off unless NEXT_PUBLIC_DISCOVER_MODE=live is set there, and never "preview".
 */
const { mode: discoverMode, warning: discoverWarning } = resolveDiscoverMode(process.env.NEXT_PUBLIC_DISCOVER_MODE, process.env.VERCEL_ENV);
if (discoverWarning) console.warn(discoverWarning);

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: { NEXT_PUBLIC_FOCUS_MODE: focusMode, NEXT_PUBLIC_ECHO_MODE: echoMode, NEXT_PUBLIC_ECHO_VOICE: echoVoice, NEXT_PUBLIC_ECHO_RUNTIME: echoRuntime, NEXT_PUBLIC_DISCOVER_MODE: discoverMode },
  images: {
    // Use the patched image stack and keep WebP as the only generated format.
    formats: ["image/webp"],
  },
  experimental: {
    // How long a tab reuses a page it already has from the server before
    // asking again. Next's defaults are five minutes for a page the app
    // warmed ahead of time and 30 seconds otherwise, so after a few minutes of
    // use every page change waited on the network again, which on a phone is
    // the slow part. Nothing the server sends is personal (each app page is
    // the same shell for everyone, filled in from the device; the Admin
    // Center loads its data from its API) and it only changes with a new
    // build, so pages stay reusable for half an hour, or five minutes for one
    // that was only opened.
    staleTimes: { dynamic: 300, static: 1800 },
  },
  async redirects() {
    return [
      // One address for the whole site. www.itsdoordie.site served a full
      // second copy of every page (200, not a redirect); it now answers 308
      // to the same path on the canonical host, in one hop. Vercel's own
      // domain redirect (Settings → Domains), when the owner sets it, runs
      // first and makes this a no-op; the two point the same way, so they
      // can't loop. Production only: a preview has no www twin.
      ...(site.alias
        ? [
            {
              source: "/:path*",
              has: [{ type: "host", value: hostMatcher(site.alias) }],
              destination: `${site.origin}/:path*`,
              permanent: true,
            },
          ]
        : []),
      // The Selection Archive is retired. Its stages stay in the account,
      // untouched; an old bookmark lands on the Command Center.
      { source: "/archive", destination: "/dashboard", permanent: false },
      // The Milestone Timeline is retired too. Stored milestones stay as they were.
      { source: "/timeline", destination: "/dashboard", permanent: false },
      // Reflections became the Personal Diary: same entries, new home.
      { source: "/reflections", destination: "/diary", permanent: true },
      // The Performance Review moved to /performance-review when /reviews became
      // the public reviews page. Reminders and pushes already sent link to
      // /reviews?open=…; they still open the right review (the query is kept).
      { source: "/reviews", has: [{ type: "query", key: "open" }], destination: "/performance-review", permanent: false },
      // Public reviews lived at /testimonials for a short while.
      { source: "/testimonials", destination: "/reviews", permanent: true },
    ];
  },
  // Where Discover is off (production until the owner sets NEXT_PUBLIC_DISCOVER_MODE=live), its
  // addresses are real 404s before any page runs: its pages sit inside the app's and the Admin
  // Center's loading boundaries, where a page's own notFound() answers 200 with the not-found page.
  // "/_discover-off" is no route at all (an underscore folder is private in the app directory).
  async rewrites() {
    if (discoverMode !== "off") return [];
    return {
      beforeFiles: ["/discover", "/discover/:path*", "/admin/releases", "/admin/releases/:path*", "/release-preview", "/whats-new", "/whats-new/:path*"].map((source) => ({ source, destination: "/_discover-off" })),
    };
  },
  // Says nothing useful to a visitor, and tells a scanner which framework to probe.
  poweredByHeader: false,
  async headers() {
    return [
      {
        // Every response. No other site may put these pages in a frame (a
        // sign-in, a setting or Delete account could otherwise be clicked
        // through an invisible overlay), resources and connections are
        // limited to the lists above, responses are never content-sniffed,
        // other sites see only the origin in Referer, and the page can't be
        // given a <base> or a plugin.
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy() },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            // The microphone for this site's own pages only where Echo is offered (its
            // workspace asks for it on a press of Record, and the browser asks the person);
            // never for a frame from anywhere else.
            value: `camera=(), microphone=(${echoVoice === "en" ? "self" : ""}), geolocation=(), payment=(), usb=(), browsing-topics=()`,
          },
        ],
      },
      {
        // JSON from the API is never a search result.
        source: "/api/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
      // A deployment that may not be indexed (a preview, a local build) says
      // so on every response, images and files included, on top of the
      // page-level noindex and the robots.txt that blocks crawling.
      ...(site.indexable ? [] : [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }]),
      {
        // The production deployment's own *.vercel.app addresses are behind
        // Vercel Authentication today. Should that protection ever be turned
        // off, they still never compete with the real domain.
        source: "/:path*",
        has: [{ type: "host", value: ".+\\.vercel\\.app" }],
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        // The worker must never be served stale, or updates can't roll out.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "Content-Type", value: "application/manifest+json" },
        ],
      },
      {
        source: "/icons/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        // The emblem's files (scripts/brand-assets.mjs): every reference in the site carries
        // its version (?v=), so those are kept for good. The same files at their stable
        // addresses, without one (linked from elsewhere), keep the default and are checked again.
        source: "/brand/:path*",
        has: [{ type: "query", key: "v" }],
        headers: [IMMUTABLE],
      },
      {
        source: "/updating.html",
        headers: [
          { key: "Content-Security-Policy", value: updatePagePolicy() },
          { key: "Cache-Control", value: "no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
        ],
      },
      // Project Echo's speech runtime. After the site-wide rule, so each worker's
      // policy replaces the page policy on its own script, and only there.
      ...(echoRuntime
        ? [
            { source: "/echo-runtime/:id/:file*", headers: [IMMUTABLE, { key: "Cross-Origin-Resource-Policy", value: "same-origin" }] },
            { source: "/echo-runtime/:id/transcribe-wasm.js", headers: [{ key: "Content-Security-Policy", value: ECHO_WORKER_CSP.transcribe }] },
            { source: "/echo-runtime/:id/transcribe-webgpu.js", headers: [{ key: "Content-Security-Policy", value: ECHO_WORKER_CSP.transcribe }] },
            { source: "/echo-runtime/:id/install.js", headers: [{ key: "Content-Security-Policy", value: ECHO_WORKER_CSP.install }] },
          ]
        : []),
    ];
  },
};

/**
 * Bundle analysis, for `npm run perf:bundle` (docs/performance-bundle-analysis.md).
 * Off unless asked for: ANALYZE=1 writes a treemap to .next/analyze/client.html,
 * ANALYZE=json the same as data. Production builds never load the analyzer.
 */
const analyze = process.env.ANALYZE;
const withAnalyzer = analyze
  ? (await import("@next/bundle-analyzer")).default({
      enabled: true,
      openAnalyzer: false,
      analyzerMode: analyze === "json" ? "json" : "static",
    })
  : (config) => config;

export default withAnalyzer(nextConfig);
