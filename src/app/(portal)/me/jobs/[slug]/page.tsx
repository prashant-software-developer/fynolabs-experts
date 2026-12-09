import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Bookmark, Briefcase, Check, Info, MapPin, Pencil, Sparkle } from "@/components/icons";
import { getDb } from "@/db/client";
import { portalContext } from "@/lib/auth/expert";
import { getAccount } from "@/lib/auth/session";
import { one, type SearchParams } from "@/lib/filters";
import { fmtDate } from "@/lib/format";
import { prefillFromProfile, type FormValues } from "@/lib/forms/job-fields";
import { toPublicJob, type PublicJob, type PublicState } from "@/lib/jobs-public";
import { applicantFields, listPublicJobs } from "@/lib/server/jobs";
import { ownApplications, ownCv, ownProfile, savedSlugs } from "@/lib/server/portal";
import { jobForPage } from "@/lib/server/public-jobs";
import { ApplyForm } from "@/components/jobs/apply-form";
import { JobPublicView } from "@/components/jobs/public-job";
import { PortalEmpty } from "@/components/portal/page";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { SubmitButton } from "@/components/ui/client";
import { FlashFromParams, Notice } from "@/components/ui/feedback";
import { toggleSavedRole } from "../../actions";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const found = await jobForPage(await getDb(), slug, await getAccount());
  return { title: found ? found.job.title : "Role not found" };
}

// From a shared job link: sent with the application so we know where it came from.
const TRACK_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "ref", "e"];
const DAY = 86_400_000;
const NEW_DAYS = 14;

function BackToJobs() {
  return (
    <Link href="/me/jobs" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> View all roles
    </Link>
  );
}

const postedAgo = (iso: string) => {
  const d = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / DAY));
  return d === 0 ? "Posted today" : d === 1 ? "Posted yesterday" : `Posted ${d} days ago`;
};
/** "AI data partner" → "For an AI data partner" (older labels end in "(via FynoLabs)", dropped here). */
function forWhom(label: string): string {
  const who = label.replace(/\s*\(via FynoLabs\)\s*$/i, "").trim();
  if (!who || /^fynolabs$/i.test(who)) return "FynoLabs";
  if (/^(a|an|the)\s/i.test(who)) return `For ${who}`;
  return `For ${/^[aeiou]/i.test(who) ? "an" : "a"} ${who}`;
}
const isNew = (iso: string) => Date.now() - new Date(iso).getTime() < NEW_DAYS * DAY;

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
    </Notice>
  );
}

/** Title, then what kind of role and where, with "New role" for the first two weeks. */
function JobHead({ job }: { job: PublicJob }) {
  return (
    <header className="space-y-4">
      <h1 className="text-3xl font-light tracking-tight text-foreground sm:text-[2rem]">{job.title}</h1>
      <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-foreground/80">
        <li className="inline-flex items-center gap-1.5">
          <Briefcase className="h-4 w-4 text-muted-foreground" aria-hidden />
          {job.employmentLabel}
        </li>
        <li className="inline-flex items-center gap-1.5">
          <MapPin className="h-4 w-4 text-muted-foreground" aria-hidden />
          {job.location || "Remote"}
        </li>
        {isNew(job.postedAt) ? (
          <li className="inline-flex items-center gap-1.5 text-muted-foreground">
            <span className="grid h-5 w-5 place-items-center rounded-full bg-primary/10 text-primary">
              <Sparkle className="h-3 w-3" weight="fill" aria-hidden />
            </span>
            New role
          </li>
        ) : null}
      </ul>
      {job.closesOn ? (
        <Badge tone="info" pill>
          Apply by {fmtDate(job.closesOn)}
        </Badge>
      ) : null}
    </header>
  );
}

type Step = { title: string; done: boolean; line: string; href?: string; action?: string };

/** The application as steps, like a checklist: what's done (ticked), what's left (with where to do it). */
function Steps({ steps }: { steps: Step[] }) {
  const done = steps.filter((s) => s.done).length;
  const pct = Math.round((done / steps.length) * 100);
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            {done} of {steps.length} steps completed
          </span>
          <span className="tabular">{pct}%</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Application progress">
          <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <ol className="space-y-4">
        {steps.map((s) => (
          <li key={s.title} className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[15px] text-foreground">{s.title}</p>
              <p className="text-sm text-muted-foreground">{s.line}</p>
            </div>
            {s.done ? (
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground" aria-label="Done">
                <Check className="h-4 w-4" weight="bold" aria-hidden />
              </span>
            ) : s.href ? (
              <Link href={s.href} className={cn(buttonClass("secondary", "sm"), "shrink-0")}>
                {s.action ?? "Add"}
              </Link>
            ) : (
              <span className="h-7 w-7 shrink-0 rounded-full border-2 border-dashed border-border" aria-label="Still to do" />
            )}
          </li>
        ))}
      </ol>
      <p className="flex items-start gap-2 text-[13px] text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        Your resume and profile are reused for every role, so you never have to upload your resume twice.
      </p>
    </div>
  );
}

/** A line drawing for the "application sent" card: a paper plane leaving a trail of dots. */
function SentDrawing() {
  return (
    <svg viewBox="0 0 160 110" className="mx-auto h-24 w-36 text-primary" fill="none" aria-hidden>
      <g fill="currentColor" opacity="0.55">
        <rect x="18" y="62" width="5" height="5" rx="1" transform="rotate(20 20 64)" />
        <rect x="34" y="48" width="4" height="4" rx="1" />
        <rect x="30" y="80" width="4" height="4" rx="1" transform="rotate(35 32 82)" />
        <rect x="48" y="30" width="5" height="5" rx="1" transform="rotate(-15 50 32)" />
        <rect x="52" y="90" width="4" height="4" rx="1" />
        <rect x="118" y="20" width="4" height="4" rx="1" transform="rotate(25 120 22)" />
        <rect x="132" y="44" width="5" height="5" rx="1" />
        <rect x="126" y="78" width="4" height="4" rx="1" transform="rotate(-30 128 80)" />
        <rect x="100" y="94" width="5" height="5" rx="1" />
        <rect x="70" y="14" width="4" height="4" rx="1" />
      </g>
      <path d="M44 66 C 60 60, 72 58, 84 56" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 4" strokeLinecap="round" opacity="0.6" />
      <path d="M86 56 L124 34 L110 76 L100 62 Z" fill="currentColor" />
      <path d="M100 62 L124 34" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/**
 * One job inside the portal (1 Dec 2026, Prashant: "like Mercor's"): the role's head, who posted it,
 * the application as steps with a progress bar, the description, and similar roles; beside it (from
 * 1024px, staying in view) a card with what to do next: apply, or the application already sent.
 * Signed-in experts land here from every job link, so they never leave the portal. No pay is shown.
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
      <div className="space-y-6">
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
      </div>
    );
  }
  const { job, state } = found;
  const pub = toPublicJob(job);
  const [fields, profile, cv, apps, others, saved] = await Promise.all([applicantFields(db, job.id), ownProfile(db, ctx.expertId), ownCv(db, ctx.expertId), ownApplications(db, ctx.expertId), listPublicJobs(db), savedSlugs(db, ctx.expertId)]);
  const isSaved = saved.includes(job.slug);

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

  const cvAt = (cv as { createdAt?: Date | null } | null)?.createdAt ?? null;
  const profileDone = Boolean(profile?.fullName && profile?.country && (profile?.headline || profile?.domain));
  const steps: Step[] = [
    // Straight to the right part of the profile (they opened the top of Profile and had to scroll for it).
    { title: "Resume", done: Boolean(cv), line: cv ? (cvAt ? `Uploaded on ${fmtDate(cvAt)}` : `On file: ${cv.filename}`) : "A PDF or Word file", href: "/me/profile#cv", action: "Upload" },
    { title: "Profile: location and field", done: profileDone, line: profileDone ? "Complete" : "Your country, headline and field", href: "/me/profile#personal", action: "Complete" },
    { title: "Role questions", done: Boolean(app), line: app ? `Answered on ${fmtDate(app.createdAt)}` : open ? "Below, filled in from your profile" : "Not taking applications" },
  ];
  const chip = app ? (
    ended ? (
      <Badge tone="muted" pill>
        {app.statusLabel}
      </Badge>
    ) : (
      <Badge tone="success" pill>
        Submitted on {fmtDate(app.createdAt)}
      </Badge>
    )
  ) : open ? (
    <Badge tone="info" pill>
      {steps.slice(0, 2).every((s) => s.done) ? "Ready to apply" : "In progress"}
    </Badge>
  ) : null;

  // Similar roles: other open roles, the same field first.
  const appliedSlugs = new Set(apps.map((a) => a.slug));
  const similar = others
    .filter((o) => o.id !== job.id)
    .sort((a, b) => Number(b.domains.some((d) => job.domains.includes(d))) - Number(a.domains.some((d) => job.domains.includes(d))))
    .slice(0, 4)
    .map(toPublicJob);

  const name = profile?.fullName || ctx.account.email;

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <BackToJobs />
      <FlashFromParams ok={one(sp.ok)} />
      {one(sp.applied) === "1" ? (
        <Notice tone="success" title="Application received">
          Thank you. We read every application, and if your profile fits we&apos;ll email you about the next steps.
        </Notice>
      ) : null}

      <div className="gap-12 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-10">
          <JobHead job={pub} />

          <div className="flex items-center gap-4 border-y border-border py-5">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-border bg-background">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/fynolabs-mark.svg" alt="" width={24} height={24} className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <p className="text-[15px] text-foreground">Posted by FynoLabs</p>
              <p className="truncate text-sm text-muted-foreground">{forWhom(pub.companyLabel)}</p>
            </div>
          </div>

          {/* Not collapsible (1 Dec 2026): a closed section hid the form that "Apply now" points at. */}
          <section className="space-y-6 border-b border-border pb-10" aria-labelledby="application">
            <div className="flex flex-wrap items-center gap-3">
              <h2 id="application" className="text-2xl font-light text-foreground">
                Application
              </h2>
              {chip}
            </div>
            <div className="space-y-8">
              <Steps steps={steps} />
              {open ? (
                app ? (
                  <details className="border-t border-border pt-5">
                    <summary className={cn(buttonClass("ghost", "sm"), "w-fit list-none [&::-webkit-details-marker]:hidden")}>Update your answers</summary>
                    <div className="mt-6 space-y-5">
                      <p className="text-sm text-muted-foreground">Sending the form again replaces your earlier answers.</p>
                      {form}
                    </div>
                  </details>
                ) : (
                  <section id="apply" className="scroll-mt-24 space-y-5 rounded-lg border border-border bg-card px-5 py-6 sm:px-8" aria-labelledby="apply-title">
                    <div className="space-y-1">
                      <h3 id="apply-title" className="text-lg text-foreground">
                        Role questions
                      </h3>
                      <p className="text-sm text-muted-foreground">Your profile filled in what we already know. Check it and add the rest.</p>
                    </div>
                    {form}
                  </section>
                )
              ) : (
                <NotTaking state={state} />
              )}
            </div>
          </section>

          <section className="space-y-4" aria-labelledby="about-role">
            <h2 id="about-role" className="text-2xl font-light text-foreground">
              About the role
            </h2>
            {pub.summary ? <p className="text-[15px] leading-relaxed text-foreground/80">{pub.summary}</p> : null}
            <JobPublicView job={pub} bare />
          </section>

          {similar.length ? (
            <section className="space-y-4 border-t border-border pt-8" aria-labelledby="similar">
              <h2 id="similar" className="text-xl font-light text-foreground">
                Similar roles
              </h2>
              <ul className="grid gap-4 sm:grid-cols-2">
                {similar.map((o) => (
                  <li key={o.slug}>
                    <Link href={`/me/jobs/${o.slug}`} className="group flex h-full flex-col gap-3 rounded-lg border border-border bg-card p-5 transition-colors hover:border-primary">
                      <div className="flex items-start justify-between gap-3">
                        <p className="line-clamp-2 text-[15px] text-foreground">{o.title}</p>
                        <span className="inline-flex shrink-0 items-center gap-1 text-sm text-primary">
                          {appliedSlugs.has(o.slug) ? "Applied" : "Apply"} <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground">{[o.domains[0], o.employmentLabel].filter(Boolean).join(" · ")}</p>
                      <p className="mt-auto inline-flex items-center gap-1.5 text-[13px] text-muted-foreground">
                        {isNew(o.postedAt) ? (
                          <Sparkle className="h-3.5 w-3.5 text-primary" weight="fill" aria-hidden />
                        ) : null}
                        {postedAgo(o.postedAt)}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        {/* What to do next: on phones after the page (the form is in it); from 1024px beside it, staying in view. */}
        <aside className="max-lg:mt-10 lg:sticky lg:top-24 lg:self-start" aria-label="Next step">
          <div className="space-y-5 rounded-xl border border-border bg-card p-6 text-center">
            {app ? (
              <>
                <SentDrawing />
                <div className="space-y-2">
                  <p className="text-lg leading-snug text-foreground">
                    {ended ? `Your application for ${pub.title}` : `Your application for ${pub.title} was submitted on ${fmtDate(app.createdAt)}`}
                  </p>
                  {ended ? (
                    <Badge tone="muted" pill>
                      {app.statusLabel}
                    </Badge>
                  ) : (
                    <p className="text-sm text-muted-foreground">We read every application. If your profile fits, we&apos;ll email you about the next steps.</p>
                  )}
                </div>
                <div className="space-y-2.5">
                  <Link href={`/me/applications/${app.id}`} className={cn(buttonClass("primary", "md"), "w-full")}>
                    View application
                  </Link>
                  <Link href="/me/jobs" className={cn(buttonClass("secondary", "md"), "w-full")}>
                    Explore more roles
                  </Link>
                </div>
              </>
            ) : open ? (
              <>
                <div className="flex items-center gap-3 rounded-lg border border-border px-3 py-2.5 text-left">
                  <Avatar name={name} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-[15px] text-foreground">{name}</span>
                  <Link href="/me/profile" className="text-muted-foreground hover:text-foreground" aria-label="Edit your profile">
                    <Pencil className="h-4 w-4" aria-hidden />
                  </Link>
                </div>
                <div className="space-y-2.5">
                  <a href="#apply" className={cn(buttonClass("primary", "md"), "w-full")}>
                    Apply now
                  </a>
                  <form action={toggleSavedRole}>
                    <input type="hidden" name="slug" value={job.slug} />
                    <input type="hidden" name="back" value={`/me/jobs/${job.slug}`} />
                    <SubmitButton variant="secondary" className="w-full" pendingText={isSaved ? "Removing…" : "Saving…"}>
                      <Bookmark className="h-4 w-4" weight={isSaved ? "fill" : "regular"} aria-hidden />
                      {isSaved ? "Saved" : "Save for later"}
                    </SubmitButton>
                  </form>
                </div>
                <p className="text-[13px] text-muted-foreground">Takes a few minutes: most answers come from your profile.</p>
              </>
            ) : (
              <>
                <p className="text-lg text-foreground">{state === "paused" ? "Applications are paused" : "This role has closed"}</p>
                <Link href="/me/jobs" className={cn(buttonClass("secondary", "md"), "w-full")}>
                  Explore more roles
                </Link>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
