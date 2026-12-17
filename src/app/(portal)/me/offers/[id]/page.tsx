import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Check, ChevronRight, ExternalLink, FileSignature, FileText, Info } from "@/components/icons";
import { getDb } from "@/db/client";
import { portalContext } from "@/lib/auth/expert";
import { fmtDate } from "@/lib/format";
import { isUuid } from "@/lib/server/experts";
import { ownOnboarding } from "@/lib/server/onboarding";
import { ownOffer } from "@/lib/server/portal";
import { istDay, ownDocuments } from "@/lib/server/portal-documents";
import { PortalCard, PortalEmpty } from "@/components/portal/page";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";

export const metadata = { title: "Offer" };

const DAY = 86_400_000;
const ago = (d: Date) => {
  const n = Math.max(0, Math.floor((Date.now() - d.getTime()) / DAY));
  return n === 0 ? "today" : n === 1 ? "yesterday" : n < 60 ? `${n} days ago` : `on ${fmtDate(d)}`;
};

/** One line of the checklist: green with a tick when done, plain with its button when it's still to do. */
function Check1({ done, title, line, href, cta }: { done: boolean; title: string; line?: string; href?: string; cta?: string }) {
  return (
    <li className={cn("flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border px-5 py-4", done ? "border-success/30 bg-success-soft" : "border-border bg-card")}>
      <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full border-2", done ? "border-success text-success" : "border-dashed border-border")} aria-hidden>
        {done ? <Check className="h-3.5 w-3.5" weight="bold" /> : null}
      </span>
      {/* grow + basis-48: on a phone the button drops under the text instead of squeezing it to a few words a line. */}
      <span className="min-w-0 grow basis-48">
        <span className="block text-[15px] text-foreground">{title}</span>
        {line ? <span className="block text-sm text-muted-foreground">{line}</span> : null}
      </span>
      {!done && href ? (
        <Link href={href} className={buttonClass("primary", "sm", "max-sm:ml-10")}>
          {cta ?? "Open"}
        </Link>
      ) : null}
    </li>
  );
}

function ProjectFact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="break-words text-[15px] text-foreground">{value}</dd>
    </div>
  );
}

function ExtLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
      {children} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
    </a>
  );
}

/**
 * One offer, or a project once it's accepted (1 Dec 2026, Prashant: offers first; accepting moves it to
 * Projects; the role's own documents are signed here). The checklist: the NDA, then the project's
 * documents (SOW), each green once signed; what happens next; the role; the signed documents; who to ask.
 * Only the expert's own application, and nothing internal (no partner, pay or notes).
 */
export default async function OfferPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await portalContext(`/me/offers/${id}`);
  if (ctx.kind !== "expert") return null;
  const db = await getDb();
  const offer = isUuid(id) ? await ownOffer(db, ctx.expertId, id) : null;
  if (!offer || (offer.bucket !== "offer" && offer.bucket !== "project")) {
    return (
      <div className="space-y-6">
        <Link href="/me?tab=offers" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Offers
        </Link>
        <PortalEmpty title="This offer isn't here" description="It may have moved on. Your offers and projects are on Home." />
      </div>
    );
  }
  const docs = await ownDocuments(db, ctx.expertId);
  const mine = (p: { project?: string | null }) => Boolean(offer.projectName) && p.project === offer.projectName;
  const ndaToSign = docs.toSign.find((d) => !d.project && d.kind === "nda") ?? null;
  const ndaSigned = docs.signed.find((d) => !d.project && d.kind === "nda") ?? null;
  const projectToSign = docs.toSign.filter(mine);
  const projectSigned = docs.signed.filter(mine);
  const projectDeclined = docs.declined.filter(mine);
  const allSigned = !ndaToSign && projectToSign.length === 0 && projectSigned.length > 0;
  // A project once accepted (Signed: onboarding) or started (Active); until then an offer. Signing the last
  // document moves it to Signed by itself, so "accepted" here only covers the moment in between.
  const isProject = offer.bucket === "project";
  const started = offer.stage === "active";
  const accepted = !isProject && allSigned;
  const onboarding = isProject ? await ownOnboarding(db, ctx.expertId, offer.id) : null;
  const back = isProject ? { href: "/me?tab=projects", label: "Projects" } : { href: "/me?tab=offers", label: "Offers" };

  const next = started
    ? "You're working on this project. Your project lead shares tasks, guidelines and deadlines by email and in the project's channel."
    : isProject
      ? "You've accepted. We confirm each onboarding step by email as it's done; the next one is marked above."
    : accepted
      ? "You've accepted. Our team confirms your start date and the next steps (assessment and bootcamp, where the project has them) by email."
    : projectDeclined.length
      ? "You declined this project's agreement. If that was a mistake, open it under Documents and you can still sign it."
      : projectToSign.length || ndaToSign
          ? "Accept the offer by signing the documents above, in order."
          : "Your project documents are on the way. We'll email you as soon as they're ready to sign here.";

  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <Link href={back.href} className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> {back.label}
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <h1 className="text-3xl font-light tracking-tight text-foreground">{offer.title}</h1>
        {/* Under the title on phones, so it reads from the left like the rest (it sat half-right on its own line). */}
        <div className="sm:text-right">
          <p className="text-[15px] text-foreground">{started ? "Active project" : isProject ? "Onboarding" : accepted ? "Offer accepted" : "Offer"}</p>
          <p className="text-sm text-muted-foreground">
            {started ? "Started" : isProject ? "Accepted" : "Received"} {ago(offer.stageChangedAt)}
          </p>
        </div>
      </header>

      <section className="space-y-3" aria-label="Checklist">
        {isProject && onboarding ? (
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-light text-foreground">Onboarding</h2>
            <p className="text-sm text-muted-foreground">
              {onboarding.progress.done} of {onboarding.progress.total} done
            </p>
          </div>
        ) : null}
        <ol className="space-y-3">
          {isProject && onboarding
            ? onboarding.progress.steps.map((st) => (
                <Check1
                  key={st.key}
                  done={Boolean(st.doneOn)}
                  title={st.label}
                  line={st.doneOn ? `Done ${fmtDate(st.doneOn)}` : onboarding.progress.next?.key === st.key ? `Next${st.hint ? `: ${st.hint}` : ""}` : (st.hint ?? undefined)}
                />
              ))
            : null}
          {/* Only when there is an NDA to sign or one signed: with none at all it used to say "NDA signed". */}
          {!(isProject && onboarding) && (ndaToSign || ndaSigned) ? (
            <Check1
              done={!ndaToSign}
              title={ndaToSign ? `Sign the ${ndaToSign.title}` : "NDA signed"}
              line={ndaToSign ? "The one NDA for all our work. Everything else is made under it." : ndaSigned?.signedAt ? `Signed ${istDay(ndaSigned.signedAt)}` : undefined}
              href={ndaToSign ? `/me/documents/${ndaToSign.ref}` : undefined}
              cta={ndaToSign?.replaces ? "Sign new version" : "Review and sign"}
            />
          ) : null}
          {(isProject && onboarding ? [] : projectSigned).map((d) => (
            <Check1 key={d.ref} done title={`${d.title} signed`} line={d.signedAt ? `Signed ${istDay(d.signedAt)}` : undefined} />
          ))}
          {projectToSign.map((d) => (
            <Check1
              key={d.ref}
              done={false}
              title={`Sign the ${d.title}`}
              line={d.waitsFor ? `Opens once the ${d.waitsFor} is signed` : "This project's agreement: scope, hours, quality rules and how it ends."}
              href={d.waitsFor ? undefined : `/me/documents/${d.ref}`}
              cta={d.replaces ? "Sign new version" : "Review and sign"}
            />
          ))}
          {!projectSigned.length && !projectToSign.length && !isProject && !accepted ? <Check1 done={false} title="Project documents" line="On the way: we'll email you when they're ready." /> : null}
          {accepted ? <Check1 done title="Offer accepted" line="Your project and its onboarding steps open in a moment." /> : null}
          {isProject && !onboarding ? <Check1 done title={started ? "Working on the project" : "Offer accepted"} line={`Since ${istDay(offer.stageChangedAt)}`} /> : null}
        </ol>
        <p className="flex items-start gap-2 pt-1 text-sm text-muted-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {next}
        </p>
      </section>

      {onboarding && (onboarding.startDate || onboarding.lead || onboarding.channelUrl || onboarding.guidelinesUrl || onboarding.welcome) ? (
        <section className="space-y-4 border-t border-border pt-8" aria-labelledby="project">
          <h2 id="project" className="text-xl font-light text-foreground">
            Your project
          </h2>
          {onboarding.welcome ? <p className="whitespace-pre-line text-[15px] leading-relaxed text-foreground/80">{onboarding.welcome}</p> : null}
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {onboarding.startDate ? <ProjectFact label="Start date" value={fmtDate(onboarding.startDate)} /> : null}
            {onboarding.lead ? <ProjectFact label="Project lead" value={onboarding.lead} /> : null}
            {onboarding.channelUrl ? <ProjectFact label="Project channel" value={<ExtLink href={onboarding.channelUrl}>Join the channel</ExtLink>} /> : null}
            {onboarding.guidelinesUrl ? <ProjectFact label="Guidelines" value={<ExtLink href={onboarding.guidelinesUrl}>Read the guidelines</ExtLink>} /> : null}
          </dl>
        </section>
      ) : null}

      {offer.summary || offer.roleHref ? (
        <section className="space-y-3 border-t border-border pt-8" aria-labelledby="role">
          <h2 id="role" className="text-xl font-light text-foreground">
            The role
          </h2>
          {offer.summary ? <p className="text-[15px] leading-relaxed text-foreground/80">{offer.summary}</p> : null}
          {offer.roleHref ? (
            <Link href={offer.roleHref} className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
              Read the full role <ChevronRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          ) : null}
        </section>
      ) : null}

      <section className="space-y-3 border-t border-border pt-8" aria-labelledby="docs">
        <div>
          <h2 id="docs" className="text-xl font-light text-foreground">
            Documents
          </h2>
          <p className="text-sm text-muted-foreground">You can always read what you signed here.</p>
        </div>
        {ndaSigned || projectSigned.length ? (
          <PortalCard className="overflow-hidden">
            <ul className="divide-y divide-border">
              {[...(ndaSigned ? [ndaSigned] : []), ...projectSigned].map((d) => (
                <li key={d.ref}>
                  <Link href={`/me/documents/${d.ref}`} className="group flex items-center gap-4 px-5 py-4 hover:bg-canvas">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-border bg-secondary text-foreground/70" aria-hidden>
                      <FileText className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] text-foreground underline-offset-4 group-hover:underline">{d.title}</span>
                      <span className="block text-sm text-muted-foreground">{d.signedAt ? `Signed on ${istDay(d.signedAt)}` : "Signed"}</span>
                    </span>
                    <span className={buttonClass("ghost", "sm")}>View</span>
                  </Link>
                </li>
              ))}
            </ul>
          </PortalCard>
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <FileSignature className="h-4 w-4" aria-hidden /> Nothing signed for this role yet.
          </p>
        )}
      </section>

      <section className="space-y-1 border-t border-border pt-8" aria-labelledby="contact">
        <h2 id="contact" className="text-xl font-light text-foreground">
          Contact
        </h2>
        <p className="text-sm text-muted-foreground">
          For any questions, email{" "}
          <a href="mailto:hello@fynolabs.si" className="text-primary hover:underline">
            hello@fynolabs.si
          </a>
          .
        </p>
      </section>
      {isProject || accepted ? null : (
        <p className="text-xs text-muted-foreground">
          Not for you? Open the project&apos;s agreement and choose <Badge tone="muted">Decline this project</Badge> at the bottom.
        </p>
      )}
    </div>
  );
}
