import Link from "next/link";
import { Search } from "@/components/icons";
import { getDb } from "@/db/client";
import { portalContext } from "@/lib/auth/expert";
import { one, type SearchParams } from "@/lib/filters";
import { toPublicJob, todayIso } from "@/lib/jobs-public";
import { listPublicJobs } from "@/lib/server/jobs";
import { ownApplications } from "@/lib/server/portal";
import { boardField, jobsHref } from "@/lib/board-urls";
import { FieldChips } from "@/components/jobs/field-chips";
import { AppliedBadge } from "@/components/jobs/applied-badge";
import { JobGroups } from "@/components/jobs/job-card";
import { areaCounts, groupByArea, inArea } from "@/components/jobs/job-card-info";
import { PortalEmpty, PortalHeader } from "@/components/portal/page";
import { buttonClass } from "@/components/ui/button";

export const metadata = { title: "Jobs" };

type App = Awaited<ReturnType<typeof ownApplications>>[number];

/**
 * Open roles inside the portal, the same list as the public jobs page (14 Dec 2026: rows grouped under the
 * eight fields, with the same field chips); roles already applied to say so.
 */
export default async function PortalJobsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const ctx = await portalContext("/me/jobs");
  if (ctx.kind !== "expert") return null;
  const q = one(sp.q).slice(0, 100);
  const field = boardField(sp);
  const db = await getDb();
  const [rows, apps] = await Promise.all([listPublicJobs(db, { q }), ownApplications(db, ctx.expertId)]);
  // The newest application per role (the list is newest first).
  const applied = new Map<string, App>();
  for (const a of apps) if (!applied.has(a.slug)) applied.set(a.slug, a);
  const searched = rows.map(toPublicJob);
  const counts = areaCounts(searched);
  const jobs = inArea(searched, field);
  const filtered = Boolean(q || field);
  const now = Date.now();
  const today = todayIso();
  return (
    <>
      <PortalHeader title="Jobs" subtitle="Remote AI-training roles. Your profile fills most of the form." />
      <form method="get" role="search" className="flex gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Search jobs</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input name="q" defaultValue={q} placeholder="Search role or skill" className="control h-10 pl-9" />
        </label>
        {field ? <input type="hidden" name="field" value={field} /> : null}
        <button className={buttonClass("primary", "md", "h-10 px-5")}>Search</button>
      </form>
      <FieldChips className="mt-3" items={counts.map((c) => ({ key: c.area.key, label: c.area.short, n: c.n }))} total={searched.length} active={field} hrefFor={(k) => jobsHref("/me/jobs", q, k)} />
      {/* No "3 open roles" line (1 Dec 2026, Prashant): the count shows only for a search, with Clear filters. */}
      {filtered ? (
        <div className="mt-3 flex items-baseline justify-between gap-4 text-[13px]">
          <span className="text-muted-foreground">
            {jobs.length} {jobs.length === 1 ? "role matches" : "roles match"}
          </span>
          <Link href="/me/jobs" className="text-muted-foreground hover:text-foreground">
            Clear filters
          </Link>
        </div>
      ) : null}
      {jobs.length ? (
        <JobGroups
          className="mt-6"
          groups={groupByArea(jobs)}
          href={(j) => `/me/jobs/${j.slug}`}
          status={(j) => {
            const app = applied.get(j.slug);
            return app ? <AppliedBadge app={app} /> : undefined;
          }}
          cta={(j) => (applied.has(j.slug) ? "View" : undefined)}
          now={now}
          today={today}
        />
      ) : (
        <PortalEmpty title={filtered ? "No roles match that search" : "No open roles right now"} description={filtered ? "Try another skill or field, or clear the search." : "New roles open often. Keep your profile current and we'll invite you when one fits."} />
      )}
    </>
  );
}
