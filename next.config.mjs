/** @type {import('next').NextConfig} */
const nextConfig = {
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
  // Says nothing useful to a visitor, and tells a scanner which framework to probe.
  poweredByHeader: false,
  async headers() {
    return [
      {
        // Every response. No other site may put these pages in a frame (a
        // sign-in, a setting or Delete account could otherwise be clicked
        // through an invisible overlay), responses are never content-sniffed,
        // other sites see only the origin in Referer, and the page can't be
        // given a <base> or a plugin. Script sources aren't restricted here:
        // the pages rely on inline scripts (the pre-paint theme script, Next's
        // own), which a nonce-based policy would need middleware for.
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'",
          },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
          },
        ],
      },
      {
        // JSON from the API is never a search result.
        source: "/api/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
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
