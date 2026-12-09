// One open role as a card, the same everywhere a list of jobs appears (9 Dec 2026, Prashant: "check for
// industry standard and fix", then "a consistent card layout for jobs at all places"): the public board,
// the portal's Jobs, Similar roles, and Home's Saved and Invited lists. Built like the job boards experts
// know (Mercor, micro1, LinkedIn): the field's line icon, the title, its badges, one line of facts
// (field · where · type · experience · posted), two lines of summary, a few skills, and View role. The
// whole card is one link (the title's, stretched); an `action` (Remove) sits above it. No pay, no client.
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Briefcase, Clock, GraduationCap, MapPin, Tag, type AppIcon } from "@/components/icons";
import { todayIso, type PublicJob } from "@/lib/jobs-public";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/components/ui/cn";
import { LineTile } from "@/components/ui/line-tile";
import { jobArea } from "./job-area";
import { cardField, cardSkills, closingLabel, isNewJob, postedLabel, yearsLabel } from "./job-card-info";
import { skillLabel } from "./skill-label";

export type JobCardData = Pick<PublicJob, "slug" | "title" | "summary" | "location" | "employmentLabel" | "domains" | "skills" | "minYears" | "featured" | "closesOn" | "postedAt">;

export function JobCard({
  job,
  href,
  status,
  action,
  cta = "View role",
  as: Heading = "h3",
  now = Date.now(),
  today = todayIso(),
  className,
}: {
  job: JobCardData;
  href: string;
  /** Where the expert stands with this role (Applied · In review, Invited), shown first among the badges. */
  status?: ReactNode;
  /** A control of its own (Remove from saved): sits above the card's link. */
  action?: ReactNode;
  cta?: string;
  as?: "h2" | "h3";
  now?: number;
  today?: string;
  className?: string;
}) {
  const area = jobArea(job);
  const field = cardField(job.domains);
  const years = yearsLabel(job.minYears);
  const closing = closingLabel(job.closesOn, today);
  const fresh = isNewJob(job.postedAt, now);
  const skills = cardSkills(job.skills);
  const posted = postedLabel(job.postedAt, now);
  const facts = [
    field ? { icon: Tag, text: field } : null,
    { icon: MapPin, text: job.location || "Remote" },
    job.employmentLabel ? { icon: Briefcase, text: job.employmentLabel } : null,
    years ? { icon: GraduationCap, text: years } : null,
    posted ? { icon: Clock, text: posted } : null,
  ].filter((f): f is { icon: AppIcon; text: string } => Boolean(f));
  const badges = status || fresh || closing || job.featured;

  return (
    <article
      className={cn(
        "group relative flex gap-4 rounded-lg border border-border bg-card p-5 transition-colors duration-200 hover:border-foreground/25 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring has-[a:focus-visible]:ring-offset-2 has-[a:focus-visible]:ring-offset-background motion-reduce:transition-none sm:gap-5 sm:p-6",
        className,
      )}
    >
      <LineTile d={area.icon} className="max-sm:hidden" />
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-4">
          <Heading className="min-w-0 flex-1 text-[17px] leading-snug font-medium text-foreground">
            <Link href={href} className="transition-colors duration-200 after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none group-hover:text-primary motion-reduce:transition-none">
              {job.title}
            </Link>
          </Heading>
          <span className="inline-flex shrink-0 items-center gap-1 pt-0.5 text-sm text-primary max-sm:hidden" aria-hidden>
            {cta}
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" />
          </span>
        </div>

        {badges ? (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {status}
            {fresh ? (
              <Badge tone="info" pill>
                New
              </Badge>
            ) : null}
            {closing ? (
              <Badge tone="warning" pill>
                {closing}
              </Badge>
            ) : null}
            {job.featured ? (
              <Badge tone="neutral" pill>
                Featured
              </Badge>
            ) : null}
          </div>
        ) : null}

        <ul className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground" aria-label="About the role">
          {facts.map((f) => (
            <li key={f.text} className="inline-flex items-center gap-1.5">
              <f.icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground/80" aria-hidden />
              {f.text}
            </li>
          ))}
        </ul>

        {job.summary ? <p className="mt-3 line-clamp-2 text-[15px] leading-relaxed text-foreground/75">{job.summary}</p> : null}

        {skills.shown.length ? (
          <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Skills">
            {skills.shown.map((s) => (
              <li key={s}>
                <Badge tone="outline" className="font-normal">
                  {skillLabel(s)}
                </Badge>
              </li>
            ))}
            {skills.more ? (
              <li>
                <Badge tone="muted" className="font-normal">
                  +{skills.more}
                </Badge>
              </li>
            ) : null}
          </ul>
        ) : null}

        {action ? <div className="relative z-10 mt-4 flex justify-end">{action}</div> : null}
      </div>
    </article>
  );
}

/** A list of cards with the same spacing everywhere. */
export function JobCardList({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <ul className={cn("space-y-3", className)} aria-label={label}>
      {children}
    </ul>
  );
}
