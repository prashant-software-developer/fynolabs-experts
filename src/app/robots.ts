import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

// Search engines and AI assistants are welcome on the public pages (the board, job pages, sign-up,
// privacy, llms.txt). Named crawlers get the same rules, so a blanket rule can never shut them out.
// Private routes (admin, the expert portal, APIs, sign-in) stay out for everyone.
const ALLOW = ["/", "/jobs/", "/llms.txt"];
const DISALLOW = ["/admin", "/me", "/api/", "/signin", "/auth/", "/team-only", "/no-access"];
const NAMED = [
  "Googlebot", "Bingbot", "Google-Extended", "GPTBot", "OAI-SearchBot", "ChatGPT-User",
  "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Applebot-Extended", "CCBot",
];

export default async function robots(): Promise<MetadataRoute.Robots> {
  const base = await siteUrl();
  return {
    rules: [
      { userAgent: "*", allow: ALLOW, disallow: DISALLOW },
      { userAgent: NAMED, allow: ALLOW, disallow: DISALLOW },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
