import type { Metadata } from "next";
import localFont from "next/font/local";
import { siteName, siteUrl } from "@/lib/site";
import "./globals.css";
import Script from "next/script";
import { NavProgress } from "@/components/ui/nav-progress";
import { GoogleAnalytics } from "@/components/site/analytics";

const inter = localFont({ src: "./inter.woff2", variable: "--font-inter", weight: "100 900", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const site = siteName().replace(/\s+Experts$/i, "");
  return {
    title: { default: `${site} Experts · Remote AI training jobs`, template: `%s · ${site}` },
    description: `${site} Experts: remote AI training and evaluation work for engineers, scientists and domain experts, from ${site} (fynolabs.si).`,
    applicationName: `${site} Experts`,
    icons: { icon: "/icon.svg" },
    // PUBLIC_SITE_URL, else the address this request came in on: share images (opengraph-image) must
    // point at the public site, never at the *.vercel.app address behind Vercel sign-in.
    metadataBase: new URL(await siteUrl()),
  };
}

export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen font-sans">
        <NavProgress />
        {children}
        {/* Google Analytics (5 Dec 2026): same property as fynolabs.si, only on experts.fynolabs.si,
            never on /admin, and only after the visitor allows it (src/lib/analytics.ts). */}
        <GoogleAnalytics />
        {/* Vercel Web Analytics (1 Dec 2026): visitors and page views in the Vercel dashboard. The
            script tag the @vercel/analytics package adds, written out directly (the package's optional
            Svelte/Vue peers break npm's install here). Same-site, so the CSP allows it; only on Vercel. */}
        {process.env.VERCEL ? (
          <>
            <Script id="vercel-analytics-queue" strategy="afterInteractive">{`window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)};`}</Script>
            <Script src="/_vercel/insights/script.js" strategy="afterInteractive" data-sdkn="@vercel/analytics/next" />
          </>
        ) : null}
      </body>
    </html>
  );
}
