import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "@/components/icons";
import { getDb } from "@/db/client";
import { portalContext } from "@/lib/auth/expert";
import { getAccount } from "@/lib/auth/session";
import { one, type SearchParams } from "@/lib/filters";
import { fmtDate } from "@/lib/format";
import { prefillFromProfile, type FormValues } from "@/lib/forms/job-fields";
import { toPublicJob, type PublicState } from "@/lib/jobs-public";
import { applicantFields } from "@/lib/server/jobs";
import { ownApplications, ownCv, ownProfile } from "@/lib/server/portal";
import { jobForPage } from "@/lib/server/public-jobs";
import { ApplyForm } from "@/components/jobs/apply-form";
import { JobPublicView } from "@/components/jobs/public-job";
import { PortalEmpty } from "@/components/portal/page";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Notice } from "@/components/ui/feedback";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const found = await jobForPage(await getDb(), slug, await getAccount());
  return { title: found ? found.job.title : "Role not found" };
}

// From a shared job link: sent with the application so we know where it came from.
const TRACK_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "ref", "e"];

function BackToJobs() {
  return (
    <Link href="/me/jobs" className="mb-6 inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground">
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Jobs
    </Link>
  );
}

/** Why the form isn't there: the role closed, or applications are paused. */
function NotTaking({ state }: { state: PublicState }) {
  if (state === "paused") {
    return (
      <Notice tone="info" title="Applications are paused for now">
        We have enough applicants to review at the moment. Check back soon.
      </Notice>
    );
  }
  return (
    <Notice tone="info" title="This role is no longer accepting applications">
      Have a look at the roles open now. We&apos;ll invite you when a similar one opens.
      <div className="mt-3">
        <Link href="/me/jobs" className={buttonClass("secondary", "sm")}>
          See open roles
        </Link>
      </div>
    </Notice>
  );
}

/**
 * One job inside the portal: the description as on the public page, where the expert's application
 * stands, and the form filled from their profile. Signed-in experts land here from every job link
 * (the middleware sends /jobs/<slug> and its thank-you page here), so they never leave the portal.
 */
export default async function PortalJobPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const ctx = await portalContext(`/me/jobs/${slug}`);
  if (ctx.kind !== "expert") return null;
  const db = await getDb();
  const found = await jobForPage(db, slug, ctx.account);
  if (!found) {
    return (
      <>
        <BackToJobs />
        <PortalEmpty
          title="This role isn't open"
          description="It may have closed, or the link isn't quite right. Have a look at the roles open now."
          action={
            <Link href="/me/jobs" className={buttonClass("secondary", "sm")}>
              See open roles
            </Link>
          }
        />
      </>
    );
  }
  const { job, state } = found;
  const pub = toPublicJob(job);
  const [fields, profile, cv, apps] = await Promise.all([applicantFields(db, job.id), ownProfile(db, ctx.expertId), ownCv(db, ctx.expertId), ownApplications(db, ctx.expertId)]);

  // The form starts from the profile; the email is the account's and can't be changed here.
  let values: FormValues = profile ? prefillFromProfile(fields, profile) : {};
  const emailField = fields.find((f) => f.mapsTo === "email");
  if (emailField) values = { ...values, [emailField.id]: ctx.account.email };
  const cvNote = cv && cv.storage === "upload" ? `We'll use the CV you already gave us (${cv.filename}) unless you choose a new one.` : null;
  const hidden: Record<string, string> = {};
  for (const k of TRACK_KEYS) {
    const v = one(sp[k]).slice(0, 100);
    if (v) hidden[k] = v;
  }

  // Their newest application to this role (the list is newest first).
  const app = apps.find((a) => a.slug === job.slug) ?? null;
  const ended = app?.status === "rejected" || app?.status === "withdrawn";
  const open = state === "open";
  const form = (
    <ApplyForm slug={job.slug} fields={fields} values={values} hidden={hidden} lockedEmailFieldId={emailField?.id ?? null} cvNote={cvNote} preview={false} initialError={one(sp.error) || null} />
  );

  return (
    <div className="max-w-3xl">
      <BackToJobs />
      <div className="space-y-10">
        {one(sp.applied) === "1" ? (
          <Notice tone="success" title="Application received">
            Thank you. We read every application, and if your profile fits we&apos;ll email you about the next steps.
          </Notice>
        ) : null}
        <JobPublicView job={pub} />

        <section id="apply" className="space-y-6 rounded-xl border border-border bg-card px-5 py-6 sm:px-8 sm:py-8" aria-labelledby="apply-title">
          {app ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <h2 id="apply-title" className="text-xl font-light text-foreground">
                    Your application
                  </h2>
                  <p className="text-sm text-muted-foreground">Applied {fmtDate(app.createdAt)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Badge tone={app.status === "hired" ? "success" : ended ? "muted" : "neutral"}>{app.statusLabel}</Badge>
                  <Link href={`/me/applications/${app.id}`} className={buttonClass("secondary", "sm")}>
                    View application
                  </Link>
                </div>
              </div>
              {open ? (
                <details className="border-t border-border pt-5">
                  <summary className={cn(buttonClass("ghost", "sm"), "w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>Update your answers</summary>
                  <div className="mt-6 space-y-5">
                    <p className="text-sm text-muted-foreground">Sending the form again replaces your earlier answers.</p>
                    {form}
                  </div>
                </details>
              ) : (
                <NotTaking state={state} />
              )}
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <h2 id="apply-title" className="text-xl font-light text-foreground">
                  Apply for this role
                </h2>
                {open ? <p className="text-sm text-muted-foreground">Your profile filled in what we already know. Check it and add the rest.</p> : null}
              </div>
              {open ? form : <NotTaking state={state} />}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
