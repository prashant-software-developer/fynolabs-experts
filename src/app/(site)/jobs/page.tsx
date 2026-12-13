import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Search } from "@/components/icons";
import { getDb } from "@/db/client";
import { one, type SearchParams } from "@/lib/filters";
import { toPublicJob, todayIso } from "@/lib/jobs-public";
import { listPublicJobs } from "@/lib/server/jobs";
import { siteName, siteUrl } from "@/lib/site";
import { boardField, jobsHref } from "@/lib/board-urls";
import { FieldChips } from "@/components/jobs/field-chips";
import { JobGroups } from "@/components/jobs/job-card";
import { areaCounts, groupByArea, inArea } from "@/components/jobs/job-card-info";
import { areaByKey } from "@/components/jobs/job-area";
import { siteButton } from "@/components/site/site-button";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";

export async function generateMetadata({ searchParams }: { searchParams: Promise<SearchParams> }): Promise<Metadata> {
  const sp = await searchParams;
  const field = boardField(sp);
  const brand = siteName().replace(/\s+Experts$/i, "");
  const label = field ? areaByKey(field).label : "";
  const title = field ? `${label} · Remote AI training jobs · ${brand} Experts` : `Open roles · Remote AI training jobs · ${brand} Experts`;
  const description = field
    ? `Open ${label.toLowerCase()} roles on ${brand} Experts: remote AI training and evaluation work for domain experts. Free to apply.`
    : `Every open role on ${brand} Experts: remote AI training and evaluation work in software, science, medicine, law, finance, languages and design. Free to apply.`;
  const base = await siteUrl();
  const url = field ? `${base}/jobs?field=${field}` : `${base}/jobs`;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    // A search is a view of this page, not a page of its own.
    robots: one(sp.q) ? { index: false, follow: true } : undefined,
    openGraph: { title, description, type: "website", siteName: siteName(), url, images: [{ url: `${base}/opengraph-image`, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description },
  };
}

/**
 * The jobs page (14 Dec 2026, Prashant chose a landing page at / and the full board here): the search,
 * one row of field chips (the eight fields of job-area.ts) and every open role as a row, grouped under
 * its field. Guests and the team see it; signed-in experts get the same list at /me/jobs.
 */
export default async function JobsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 100);
  const field = boardField(sp);
  const db = await getDb();
  // The search first, then the field, so each chip shows how many roles the search leaves in it.
  const searched = (await listPublicJobs(db, { q })).map(toPublicJob);
  const all = q ? (await listPublicJobs(db)).map(toPublicJob) : searched;
  const fieldsTotal = areaCounts(all).length;
  const counts = areaCounts(searched);
  const jobs = inArea(searched, field);
  const filtered = Boolean(q || field);
  const now = Date.now();
  const today = todayIso();
  return (
    <div className="space-y-10">
      <header>
        <p className="eyebrow text-muted-foreground">FynoLabs Experts · Jobs</p>
        <h1 className="mt-5 text-[clamp(2rem,1.6rem+1.8vw,2.75rem)] leading-[1.05] font-light text-foreground">Open roles</h1>
        <p className="mt-4 max-w-2xl text-body-lg text-muted-foreground">
          {all.length} remote AI training {all.length === 1 ? "role" : "roles"} in {fieldsTotal} {fieldsTotal === 1 ? "field" : "fields"}. Free to apply.
        </p>
      </header>

      <section aria-label="Find a role">
        <form method="get" action="/jobs" role="search" className="flex flex-col gap-2 sm:flex-row">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search roles</span>
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input name="q" defaultValue={q} placeholder="Search roles or skills, e.g. Python, law, Gujarati" className="control h-12 pl-10" />
          </label>
          {field ? <input type="hidden" name="field" value={field} /> : null}
          <button className={siteButton("secondary")}>Search</button>
        </form>
        <FieldChips className="mt-4" items={counts.map((c) => ({ key: c.area.key, label: c.area.short, n: c.n }))} total={searched.length} active={field} hrefFor={(k) => jobsHref("/jobs", q, k)} />
        {filtered ? (
          <div className="mt-4 flex items-baseline justify-between gap-4 text-[13px]">
            <span className="text-muted-foreground">
              {jobs.length} {jobs.length === 1 ? "role matches" : "roles match"}
            </span>
            <Link href="/jobs" scroll={false} className="text-muted-foreground hover:text-foreground">
              Clear filters
            </Link>
          </div>
        ) : null}
      </section>

      {jobs.length ? (
        <JobGroups groups={groupByArea(jobs)} href={(j) => `/jobs/${j.slug}`} now={now} today={today} />
      ) : (
        <div className="rounded-lg border border-border">
          <EmptyState
            size="page"
            title={filtered ? "No roles match that search" : "No open roles right now"}
            description={filtered ? "Try another skill or field, or clear the filters." : "New roles open often. Create a profile and we will invite you when one fits."}
            action={
              <Link href={filtered ? "/jobs" : "/join?mode=signup"} className={buttonClass("secondary", "sm")}>
                {filtered ? "Clear filters" : "Create your profile"}
              </Link>
            }
          />
        </div>
      )}

      {/* Not seeing your field? The profile is how we invite people when a role in their field opens. */}
      <section aria-labelledby="no-field" className="flex flex-col gap-5 rounded-lg border border-border bg-card p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div>
          <h2 id="no-field" className="text-[19px] font-light text-foreground">
            Not seeing your field?
          </h2>
          <p className="mt-1.5 max-w-xl text-small text-muted-foreground">Create your profile once. When a role in your field opens, we invite you first.</p>
        </div>
        <Link href="/join?mode=signup" className={siteButton("primary")}>
          Create your profile <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover/btn:translate-x-1 motion-reduce:transition-none" aria-hidden />
        </Link>
      </section>
    </div>
  );
}
