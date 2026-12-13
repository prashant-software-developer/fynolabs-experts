// One open role as a row, the same everywhere roles are listed (9 Dec 2026: one layout for every job list;
// 14 Dec 2026, Prashant chose a landing page plus a jobs page, and the tall cards became rows): the jobs
// page, the landing's Open now, the portal's Jobs, Similar roles, and Home's Saved and Invited. The title,
// only the badges that matter (where you stand, New, Closes soon, Featured, where it is open when that is
// not everywhere) and one line of summary. Every role is remote contract work, so rows don't repeat it.
// Lists that mix fields show the field; the jobs page groups rows under their field instead. The whole row
// is one link (the title's, stretched); an `action` (Remove) sits above it. No pay, no client names.
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, MapPin } from "@/components/icons";
import { todayIso, type PublicJob } from "@/lib/jobs-public";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/components/ui/cn";
import { LineTile } from "@/components/ui/line-tile";
import { jobArea, type JobArea } from "./job-area";
import { closingLabel, displayTitle, isNewJob, whereLabel } from "./job-card-info";

export type JobRowData = Pick<PublicJob, "slug" | "title" | "summary" | "location" | "domains" | "featured" | "closesOn" | "postedAt">;

export function JobRow({
  job,
  href,
  status,
  action,
  cta = "View role",
  showField = false,
  as: Heading = "h3",
  now = Date.now(),
  today = todayIso(),
  className,
}: {
  job: JobRowData;
  href: string;
  /** Where the expert stands with this role (Applied · In review, Invited), shown first among the badges. */
  status?: ReactNode;
  /** A control of its own (Remove from saved): takes the place of the row's "View role". */
  action?: ReactNode;
  cta?: string;
  /** Name the field (lists that mix fields); the jobs page groups by field instead. */
  showField?: boolean;
  as?: "h2" | "h3";
  now?: number;
  today?: string;
  className?: string;
}) {
  const area = jobArea(job);
  const where = whereLabel(job.location);
  const closing = closingLabel(job.closesOn, today);
  const fresh = isNewJob(job.postedAt, now);
  return (
    <article
      className={cn(
        "group relative flex items-start gap-4 px-4 py-4 transition-colors duration-200 hover:bg-accent/40 has-[a:focus-visible]:bg-accent/40 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring has-[a:focus-visible]:ring-inset motion-reduce:transition-none sm:items-center sm:gap-5 sm:px-5",
        className,
      )}
    >
      {showField ? <LineTile d={area.icon} size="sm" /> : null}
      <div className="min-w-0 flex-1">
        {showField ? <p className="mb-0.5 text-[12px] text-muted-foreground">{area.label}</p> : null}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <Heading className="text-[16px] leading-snug text-foreground">
            <Link href={href} className="transition-colors duration-200 after:absolute after:inset-0 focus-visible:outline-none group-hover:text-primary motion-reduce:transition-none">
              {displayTitle(job.title)}
            </Link>
          </Heading>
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
          {where ? (
            <Badge tone="outline" pill title={job.location ?? undefined}>
              <MapPin className="h-3 w-3 shrink-0" aria-hidden />
              {where}
            </Badge>
          ) : null}
        </div>
        {job.summary ? <p className="mt-1 line-clamp-2 text-[14px] leading-relaxed text-muted-foreground sm:line-clamp-1">{job.summary}</p> : null}
      </div>
      {action ? (
        <div className="relative z-10 shrink-0">{action}</div>
      ) : (
        <span className="inline-flex shrink-0 items-center gap-1 text-sm whitespace-nowrap text-primary max-sm:hidden" aria-hidden>
          {cta}
          <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" />
        </span>
      )}
    </article>
  );
}

/** Rows in one hairline panel, divided, with the same spacing everywhere. */
export function JobRowList({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <ul className={cn("divide-y divide-border overflow-hidden rounded-lg border border-border bg-card", className)} aria-label={label}>
      {children}
    </ul>
  );
}

/**
 * Rows grouped under their field (the jobs page and the portal's Jobs): the field's line icon, its name
 * and how many roles it has, then its rows. Each group has an anchor (#f-software) for the field links.
 */
export function JobGroups<T extends JobRowData>({
  groups,
  href,
  status,
  cta,
  now = Date.now(),
  today = todayIso(),
  className,
}: {
  groups: { area: JobArea; jobs: T[] }[];
  href: (job: T) => string;
  status?: (job: T) => ReactNode;
  cta?: (job: T) => string | undefined;
  now?: number;
  today?: string;
  className?: string;
}) {
  return (
    <div className={cn("space-y-10", className)}>
      {groups.map((g) => (
        <section key={g.area.key} id={`f-${g.area.key}`} aria-labelledby={`f-${g.area.key}-title`} className="scroll-mt-24">
          <div className="mb-3 flex items-center gap-3">
            <LineTile d={g.area.icon} size="sm" />
            <h2 id={`f-${g.area.key}-title`} className="text-[19px] leading-tight font-light text-foreground">
              {g.area.label}
            </h2>
            <span className="tabular text-sm text-muted-foreground">{g.jobs.length}</span>
          </div>
          <JobRowList label={g.area.label}>
            {g.jobs.map((j) => (
              <li key={j.slug}>
                <JobRow job={j} href={href(j)} status={status?.(j)} cta={cta?.(j)} now={now} today={today} />
              </li>
            ))}
          </JobRowList>
        </section>
      ))}
    </div>
  );
}
