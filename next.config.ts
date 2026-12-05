import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

/**
 * Content-Security-Policy for every page (a second line of defence: the app already escapes what it
 * shows). Scripts and styles only from this site (Next.js needs inline ones) and Google Analytics; pictures from anywhere
 * on https (company logos); YouTube for Learn videos; forms only to this site and the Google /
 * LinkedIn sign-in pages; no plugins, no <base>, and no other site may frame a page.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  // Google Analytics (5 Dec 2026): gtag.js from googletagmanager.com, hits to google-analytics.com.
  // It only loads on experts.fynolabs.si after the visitor allows it (src/lib/analytics.ts).
  `script-src 'self' 'unsafe-inline' https://www.googletagmanager.com${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com${dev ? " ws: wss:" : ""}`,
  "media-src 'self' blob: https:",
  "frame-src 'self' https://www.youtube-nocookie.com https://www.youtube.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com https://www.linkedin.com",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // A second copy (e.g. a local check while Start Expert Hub.bat runs) can build into its own folder.
  distDir: process.env.HUB_DIST_DIR || ".next",
  // PGlite (tests and local smoke tests only) ships WebAssembly; load it from node_modules, don't bundle it.
  devIndicators: false,
  serverExternalPackages: ["@electric-sql/pglite", "undici"],
  poweredByHeader: false,
  eslint: { ignoreDuringBuilds: true },
  experimental: {
    // CV uploads and CSV imports go through server actions.
    serverActions: { bodySizeLimit: "12mb" },
  },
  // The team app moved under /admin (Phase 2); old links keep working.
  async redirects() {
    return ["experts", "requirements", "submissions", "placements", "partners", "import", "settings"].flatMap((p) => [
      { source: `/${p}`, destination: `/admin/${p}`, permanent: false },
      { source: `/${p}/:path*`, destination: `/admin/${p}/:path*`, permanent: false },
    ]);
  },
  async headers() {
    const noindex = { key: "X-Robots-Tag", value: "noindex, nofollow" };
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Share links keep their full address (utm tags) inside the site; other sites get the origin only.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // HTTPS only from the first visit on (browsers ignore it on http://localhost).
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
        ],
      },
      // The CSP, except on the two things the portal shows in a frame of its own (a document's PDF and
      // the Learn booklets), which send their own frame-ancestors 'self'.
      { source: "/((?!api/me/documents/|learn/).*)", headers: [{ key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY }] },
      // Learn booklets (public/learn) open inside the portal's lesson page; the later rule wins.
      { source: "/learn/:path*", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }, { key: "Content-Security-Policy", value: "frame-ancestors 'self'" }] },
      // Only the job board and job pages are for search engines.
      ...["/admin/:path*", "/admin", "/me/:path*", "/me", "/api/:path*", "/signin", "/verify-email", "/forgot-password", "/reset-password", "/account/:path*", "/db-not-set-up", "/no-access", "/team-only", "/auth/:path*"].map((source) => ({ source, headers: [noindex] })),
    ];
  },
};

export default nextConfig;
