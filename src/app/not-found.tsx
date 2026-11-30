import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { StatusPage } from "@/components/site/status-page";
import { contactEmail, siteName } from "@/lib/site";

export const metadata: Metadata = { title: "Page not found", robots: { index: false, follow: false } };

/** Any address that doesn't exist (the job pages have their own, inside the site's header and footer). */
export default function NotFound() {
  const email = contactEmail();
  return (
    <main className="flex min-h-screen flex-col items-center bg-background px-4 pt-12 pb-16 sm:pt-20">
      <Link href="/" className="flex w-fit flex-col items-center gap-3 text-foreground" aria-label={`${siteName()}, open roles`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/fynolabs-mark.svg" alt="" width={40} height={40} className="h-10 w-10" />
        <span className="text-[15px] leading-none">{siteName()}</span>
      </Link>
      <StatusPage
        eyebrow="Not found"
        title="This page isn't here"
        actions={
          <Link href="/" className={buttonClass("primary", "md")}>
            See open roles
          </Link>
        }
      >
        The link may be wrong, or the page has moved. Questions? Write to{" "}
        <a href={`mailto:${email}`} className="text-foreground underline-offset-4 hover:underline">
          {email}
        </a>
        .
      </StatusPage>
    </main>
  );
}
