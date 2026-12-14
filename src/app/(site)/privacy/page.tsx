import type { Metadata } from "next";
import type { ReactNode } from "react";
import { CookieChoiceButton } from "@/components/site/analytics";
import { contactEmail, siteName, siteUrl } from "@/lib/site";

const UPDATED = "15 December 2026";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "Privacy",
    description: `How ${siteName()} keeps, uses and shares the data experts give us, and how to see, change or delete it.`,
    alternates: { canonical: `${await siteUrl()}/privacy` },
  };
}

// Plain facts about what this app does. Anything legal beyond that (the legal entity, retention
// periods, governing law) is Prashant's call: see the launch audit before adding it here.
export default function PrivacyPage() {
  const name = siteName();
  const email = contactEmail();
  const mail = (
    <a href={`mailto:${email}`} className="text-foreground underline underline-offset-4">
      {email}
    </a>
  );
  const items: [string, ReactNode][] = [
    ["Who we are", `${name} connects engineers, scientists and domain experts with AI training and evaluation work. We run this site and the expert profiles on it.`],
    [
      "What we keep",
      <>
        When you apply: your name, email, phone, country and city, LinkedIn link, skills, experience, education, availability, your CV and your answers to the job&apos;s questions. If you
        create an account, also what you add to your profile (work history, projects, links, a photo, work preferences, and your address for the agreements you sign), the documents you sign,
        your course progress and how you&apos;d like to be paid (a UPI ID, or a PayPal or Wise email). We never ask for ID numbers, dates of birth, or bank account or card numbers on this site.
      </>,
    ],
    ["Why", "To consider you for the roles you apply to, to invite you to similar work later and, once you work with us, to run your projects, agreements and payments."],
    [
      "Who sees it",
      `The ${name} team, with access limited by role. We share your profile and CV with an AI data partner only for roles you apply to, and only if you agreed to that on the form or in your profile. Partners see only the profiles we put forward to them. The services that host this site and send our emails handle it for us.`,
    ],
    [
      "Signing in with Google",
      <>
        If you choose Continue with Google, Google shares your name and email address with us and confirms the email is verified. We use them only to create your account and sign you
        in, keep them on your account, and add your name to your profile if it has none. We never get your Google password, and we don&apos;t use your photo or anything else from your
        Google account. Your name and email are shared only as described above, and never sold or used for ads. Our use of information from Google follows the{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" className="text-foreground underline underline-offset-4">
          Google API Services User Data Policy
        </a>
        . You can remove our access at any time in your{" "}
        <a href="https://myaccount.google.com/connections" className="text-foreground underline underline-offset-4">
          Google Account
        </a>
        . Signing in with LinkedIn works the same way.
      </>,
    ],
    [
      "Cookies",
      <>
        The cookies needed to keep you signed in. Google Analytics cookies only if you allow them, to see how people use this site and fynolabs.si (the choice is shared by both). We see
        counts and pages, never your name or answers, and there are no advertising cookies. <CookieChoiceButton />
      </>,
    ],
    [
      "Your choices",
      <>
        Change your profile at any time, turn sharing on or off, download a copy of your data from your profile, or ask us to delete your account. We confirm deletions by email within 30
        days. Records we must keep by law, such as payments, are kept without your details. Applied without an account? Write to {mail} from the email you applied with.
      </>,
    ],
    ["Contact", <>Write to {mail} with any question or request about your data.</>],
  ];
  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <div className="space-y-3">
        <p className="eyebrow text-primary">{name}</p>
        <h1 className="text-title text-foreground">How we handle your data</h1>
        <p className="text-sm text-muted-foreground">The short version, in plain words. Last updated {UPDATED}.</p>
      </div>
      <dl className="divide-y divide-border rounded-md border border-border bg-card">
        {items.map(([t, d]) => (
          <div key={t} className="space-y-1.5 px-5 py-5 sm:px-6">
            <dt className="text-[15px] font-medium text-foreground">{t}</dt>
            <dd className="text-sm leading-relaxed text-foreground/75">{d}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
