import type { Metadata } from "next";
import localFont from "next/font/local";
import { siteName, siteUrl } from "@/lib/site";
import "./globals.css";
import { NavProgress } from "@/components/ui/nav-progress";

const inter = localFont({ src: "./inter.woff2", variable: "--font-inter", weight: "100 900", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const site = siteName();
  return {
    title: { default: `${site} · Expert jobs`, template: `%s · ${site}` },
    description: "Remote work for engineers, scientists and domain experts in AI training and evaluation.",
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
      </body>
    </html>
  );
}
