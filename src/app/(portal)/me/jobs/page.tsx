import Link from "next/link";
import { ChevronRight, Search } from "@/components/icons";
import { getDb } from "@/db/client";
import { portalContext } from "@/lib/auth/expert";
import { one, type SearchParams } from "@/lib/filters";
import { fmtDate } from "@/lib/format";
import { toPublicJob, type PublicJob } from "@/lib/jobs-public";
import { listPublicJobs, publicDomains } from "@/lib/server/jobs";
import { ownApplications } from "@/lib/server/portal";
import { PortalCard, PortalEmpty, PortalHeader } from "@/components/portal/page";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";

export const metadata = { title: "Jobs" };

type App = Awaited<ReturnType<typeof ownApplications>>[number];

/**
 * One role as a single compact row (3 Dec 2026, Vansh: the cards had too much text and space).
 * Title, then one quiet line (field · type · openings · closing date); where an application stands on the right.
 */
function JobListRow({ job, app }: { job: PublicJob; app?: App }) {
  const meta = [job.domains[0], job.location && !/remote/i.test(job.location) ? job.location : "Remote", job.employmentLabel, `${job.openings} ${job.openings === 1 ? "opening" : "openings"}`, job.closesOn ? `Apply by ${fmtDate(job.closesOn)}` : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <li>
      <Link href={`/me/jobs/${job.slug}`} className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none sm:px-5">
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="line-clamp-2 text-[15px] leading-snug font-medium text-foreground underline-offset-4 group-hover:underline sm:truncate">{job.title}</span>
            {job.featured ? (
              <span className="hidden shrink-0 sm:inline">
                <Badge tone="info">Featured</Badge>
              </span>
            ) : null}
          </span>
          <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{meta}</span>
        </span>
        {app ? (
          // Grey once it's over (not selected, withdrawn, ended); no "Applied ·" once the work has started.
          <Badge tone={app.status === "rejected" || app.status === "withdrawn" || app.stage === "ended" ? "muted" : "success"} pill className="shrink-0" title={`Applied ${fmtDate(app.createdAt)}`}>
            {app.stage === "active" || app.stage === "ended" ? null : <span className="hidden sm:inline">Applied · </span>}
            {app.statusLabel}
          </Badge>
        ) : (
          <span className="hidden shrink-0 text-[13px] text-primary sm:inline">View</span>
        )}
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}

/** Open roles, as on the public job board, inside the portal; roles already applied to say so. */
export default async function PortalJobsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const ctx = await portalContext("/me/jobs");
  if (ctx.kind !== "expert") return null;
  const q = one(sp.q).slice(0, 100);
  const domain = one(sp.domain).slice(0, 60);
  const db = await getDb();
  const [rows, domains, apps] = await Promise.all([listPublicJobs(db, { q, domain }), publicDomains(db), ownApplications(db, ctx.expertId)]);
  // The newest application per role (the list is newest first).
  const applied = new Map<string, App>();
  for (const a of apps) if (!applied.has(a.slug)) applied.set(a.slug, a);
  const jobs = rows.map(toPublicJob);
  const filtered = Boolean(q || domain);
  return (
    <>
      <PortalHeader title="Jobs" subtitle="Remote AI-training roles. Your profile fills most of the form." />
      <form method="get" role="search" className="mb-4 flex flex-col gap-2 sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Search jobs</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input name="q" defaultValue={q} placeholder="Search role or skill" className="control h-10 pl-9" />
        </label>
        <div className="flex gap-2">
          <select name="domain" defaultValue={domain} aria-label="Field" className="control h-10 min-w-0 flex-1 sm:w-44 sm:flex-none">
            <option value="">All fields</option>
            {domains.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <button className={buttonClass("primary", "md", "h-10 px-5")}>Search</button>
        </div>
      </form>
      {/* No "3 open roles" line (1 Dec 2026, Prashant): the count shows only for a search, with Clear search. */}
      {filtered ? (
        <div className="mb-3 flex items-baseline justify-between gap-4 text-[13px]">
          <span className="text-muted-foreground">
            {jobs.length} {jobs.length === 1 ? "role matches" : "roles match"}
          </span>
          <Link href="/me/jobs" className="text-muted-foreground hover:text-foreground">
            Clear search
          </Link>
        </div>
      ) : null}
      {jobs.length ? (
        <PortalCard>
          <ul className="divide-y divide-border">
            {jobs.map((j) => (
              <JobListRow key={j.slug} job={j} app={applied.get(j.slug)} />
            ))}
          </ul>
        </PortalCard>
      ) : (
        <PortalEmpty title={filtered ? "No roles match that search" : "No open roles right now"} description={filtered ? "Try another skill or field, or clear the search." : "New roles open often. Keep your profile current and we'll invite you when one fits."} />
      )}
    </>
  );
}
