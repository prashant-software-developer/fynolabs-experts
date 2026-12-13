import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { StatusPage } from "@/components/site/status-page";

export const metadata: Metadata = { title: "Page not found", robots: { index: false, follow: false } };

/** A job that is closed to the public, a draft, or a wrong link (inside the site's header and footer). */
export default function SiteNotFound() {
  return (
    <StatusPage
      eyebrow="Not found"
      title="This page isn't here"
      actions={
        <>
          <Link href="/jobs" className={buttonClass("primary", "md")}>
            See open roles
          </Link>
          <Link href="/join" className={buttonClass("secondary", "md")}>
            Join as an expert
          </Link>
        </>
      }
    >
      The link may be wrong, or the role is no longer listed. Browse the open roles, or join as an expert and we&apos;ll invite you when one fits.
    </StatusPage>
  );
}
