import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { one, type SearchParams } from "@/lib/filters";
import { emailForToken, isOptedOut, maskEmail } from "@/lib/server/unsubscribe";
import { contactEmail } from "@/lib/site";
import { AuthCard, AuthFootnote, AuthHeading } from "@/components/auth/auth-card";
import { SubmitButton } from "@/components/ui/client";
import { Notice } from "@/components/ui/feedback";
import { resubscribeAction, unsubscribeAction } from "./actions";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false, follow: false } };

const STILL_SENT = "You'll still get emails about applications, offers, documents or payments you're part of.";

/**
 * Stop FynoLabs bulk emails (4 Dec 2026). With a personal link (?t=) it names the (masked) address
 * and offers a button, never acting on the page load itself, since mail scanners open links. Without
 * one (emails sent to many people in BCC) the person types their address.
 */
export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const t = one(sp.t).slice(0, 200);
  const state = one(sp.state);
  const db = await getDb();
  const email = t ? await emailForToken(db, t) : null;

  if (email) {
    const out = await isOptedOut(db, email);
    return (
      <>
        <AuthHeading title={out ? "You're unsubscribed" : "Unsubscribe from FynoLabs emails?"}>
          {out ? `${maskEmail(email)} won't get our updates, new roles or newsletters any more.` : `We'll stop sending updates, new roles and newsletters to ${maskEmail(email)}.`}
        </AuthHeading>
        <AuthCard>
          {state === "in" && !out ? <Notice tone="success">You're back on the list. Thanks for staying in touch.</Notice> : null}
          {out ? (
            <>
              <p className="text-sm leading-relaxed text-muted-foreground">{STILL_SENT}</p>
              <form action={resubscribeAction}>
                <input type="hidden" name="t" value={t} />
                <SubmitButton variant="secondary" pendingText="Saving…" className="h-11 w-full">
                  Changed your mind? Resubscribe
                </SubmitButton>
              </form>
            </>
          ) : (
            <>
              <form action={unsubscribeAction}>
                <input type="hidden" name="t" value={t} />
                <SubmitButton pendingText="Unsubscribing…" className="h-11 w-full">
                  Unsubscribe
                </SubmitButton>
              </form>
              <p className="text-[13px] leading-relaxed text-muted-foreground">{STILL_SENT}</p>
            </>
          )}
        </AuthCard>
        <Footnote />
      </>
    );
  }

  if (state === "sent") {
    return (
      <>
        <AuthHeading title="You're unsubscribed">That address won&apos;t get FynoLabs updates, new roles or newsletters any more.</AuthHeading>
        <AuthCard>
          <p className="text-sm leading-relaxed text-muted-foreground">If an email was already on its way, it may still arrive. {STILL_SENT}</p>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Have an Expert Hub account? You can turn email updates back on under{" "}
            <Link href="/me/profile?tab=communications" className="text-foreground underline underline-offset-4">
              Profile → Communications
            </Link>
            .
          </p>
        </AuthCard>
        <Footnote />
      </>
    );
  }

  return (
    <>
      <AuthHeading title="Unsubscribe from FynoLabs emails">Enter the address our emails come to and we&apos;ll stop sending updates, new roles and newsletters.</AuthHeading>
      <AuthCard>
        {t ? <Notice tone="warning">That unsubscribe link has expired or isn&apos;t complete. Enter your email instead.</Notice> : null}
        {state === "invalid" ? <Notice tone="error">Enter a full email address, like name@example.com.</Notice> : null}
        {state === "limited" ? <Notice tone="error">Too many tries from this connection. Wait an hour, or write to {contactEmail()}.</Notice> : null}
        <form action={unsubscribeAction} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="email" className="text-sm text-foreground">
              Email
            </label>
            <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} placeholder="name@example.com" className="control h-11" />
          </div>
          <SubmitButton pendingText="Unsubscribing…" className="h-11 w-full">
            Unsubscribe
          </SubmitButton>
        </form>
        <p className="text-[13px] leading-relaxed text-muted-foreground">{STILL_SENT}</p>
      </AuthCard>
      <Footnote />
    </>
  );
}

function Footnote() {
  const email = contactEmail();
  return (
    <AuthFootnote>
      Questions? Write to{" "}
      <a href={`mailto:${email}`} className="text-foreground underline-offset-4 hover:underline">
        {email}
      </a>
      .
    </AuthFootnote>
  );
}
