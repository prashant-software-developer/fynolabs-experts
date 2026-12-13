"use client";
// What the public sees when a page fails to load (the site's and the sign-in pages' error.tsx).
// A client component, so the contact address is written out (src/lib/site reads server headers).
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { StatusPage } from "./status-page";

const CONTACT = "hello@fynolabs.si";

export function ErrorView({ digest, reset }: { digest?: string; reset: () => void }) {
  return (
    <StatusPage
      eyebrow="Something went wrong"
      title="This page didn't load"
      actions={
        <>
          <button type="button" onClick={reset} className={buttonClass("primary", "md")}>
            Try again
          </button>
          <Link href="/jobs" className={buttonClass("secondary", "md")}>
            See open roles
          </Link>
        </>
      }
    >
      Try again in a moment. If it keeps happening, write to{" "}
      <a href={`mailto:${CONTACT}`} className="text-foreground underline-offset-4 hover:underline">
        {CONTACT}
      </a>
      {digest ? ` and mention code ${digest}` : ""}.
    </StatusPage>
  );
}
