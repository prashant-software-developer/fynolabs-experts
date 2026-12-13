import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Search } from "@/components/icons";
import { getDb } from "@/db/client";
import { one, type SearchParams } from "@/lib/filters";
import { toPublicJob } from "@/lib/jobs-public";
import { listPublicJobs } from "@/lib/server/jobs";
import { siteName, siteUrl } from "@/lib/site";
import { brandJsonLd, jsonLdHtml } from "@/lib/seo/brand";
import { FieldChips } from "@/components/jobs/field-chips";
import { JobCard, JobCardList } from "@/components/jobs/job-card";
import { fieldCounts, inField } from "@/components/jobs/job-card-info";
import { JOB_AREAS, jobArea, type JobAreaKey } from "@/components/jobs/job-area";
import { ConvergeArt } from "@/components/site/converge-art";
import { FieldTiles, HowItWorks, LandingFaq, ProofLine, faqJsonLd } from "@/components/site/landing-sections";
import { siteButton } from "@/components/site/site-button";
import { StayInTheLoop, stayInTheLoopWays } from "@/components/site/stay-in-the-loop";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";

const btnArrow = <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover/btn:translate-x-1 motion-reduce:transition-none" aria-hidden />;

export async function generateMetadata(): Promise<Metadata> {
  const name = siteName();
  // Brand first, then the search terms experts use (13 Dec 2026: Google corrected "FynoLabs" to another name).
  const brand = name.replace(/\s+Experts$/i, "");
  const title = `${brand} Experts · Remote AI training and evaluation jobs`;
  const description = `${brand} Experts is the ${brand} job board: remote AI trainer, LLM evaluation and data annotation work for engineers, scientists and domain experts. Apply in a few minutes.`;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `${await siteUrl()}/` },
    // The image is src/app/opengraph-image.tsx; a page's own openGraph replaces the inherited one, so it is named here.
    openGraph: { title, description, type: "website", siteName: name, url: `${await siteUrl()}/`, images: [{ url: `${await siteUrl()}/opengraph-image`, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description },
  };
}

/** The board's own address for a search, an area (Browse by field) and a field chip, so the filters keep each other. */
function boardHref(q: string, area: string, field: string): string {
  const p = new URLSearchParams();
  if (q) p.set("q", q);
  if (area) p.set("area", area);
  if (field) p.set("domain", field);
  const s = p.toString();
  return `${s ? `/?${s}` : "/"}#roles`;
}

const AREA_KEYS = new Set<string>(JOB_AREAS.map((a) => a.key));

/**
 * The public job board, laid out like the FynoLabs website's /jobs page: a hero with the field-to-board
 * drawing, then the search, the field filters and one card per open role (the same card as everywhere
 * else jobs are listed), then "Four ways to stay in the loop". Guests and the team see it; signed-in
 * experts get the same roles inside the portal (/me/jobs, see src/lib/auth/account.ts).
 */
export default async function JobBoardPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 100);
  const domain = one(sp.domain).slice(0, 60);
  const rawArea = one(sp.area);
  const area = AREA_KEYS.has(rawArea) ? rawArea : "";
  const db = await getDb();
  // The search first, then the area tile, then the field chip, so each filter shows how many roles it leaves.
  const searched = (await listPublicJobs(db, { q })).map(toPublicJob);
  const areaCounts: Partial<Record<JobAreaKey, number>> = {};
  for (const j of searched) {
    const k = jobArea(j).key;
    areaCounts[k] = (areaCounts[k] ?? 0) + 1;
  }
  const inArea = area ? searched.filter((j) => jobArea(j).key === area) : searched;
  const counts = fieldCounts(inArea);
  const jobs = inField(inArea, domain);
  const filtered = Boolean(q || domain || area);
  const fieldsTotal = fieldCounts(searched).filter((c) => !/^other$/i.test(c.field)).length;
  const now = Date.now();
  const base = await siteUrl();
  return (
    <div className="space-y-16 sm:space-y-20">
      {/* One brand with fynolabs.si: the same Organization (@id) and profiles, and this site named "FynoLabs Experts". */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(brandJsonLd(base)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(faqJsonLd()) }} />
      <section className="grid items-center gap-10 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-7">
          <p className="eyebrow text-muted-foreground">FynoLabs Experts · Jobs</p>
          <h1 className="mt-6 max-w-3xl text-[clamp(2.125rem,1.6rem+2.4vw,3.25rem)] leading-[1.02] font-light text-foreground sm:mt-8">Remote AI training jobs we are hiring for.</h1>
          <p className="mt-6 max-w-2xl text-body-lg text-muted-foreground sm:mt-8">
            Use your expertise to train and test frontier AI models. Remote project work for engineers, scientists and professionals in software, medicine, law, finance, STEM and languages.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3 sm:mt-10">
            <Link href="/join?mode=signup" className={siteButton("primary")}>
              Create your profile {btnArrow}
            </Link>
            <a href="#roles" className={siteButton("secondary")}>
              Browse open roles {btnArrow}
            </a>
          </div>
          <ProofLine roles={searched.length} fields={fieldsTotal} />
        </div>
        {/* Many experts, one better model (14 Dec 2026: an abstract drawing). */}
        <ConvergeArt className="mx-auto h-auto w-full max-w-md lg:col-span-5 lg:max-w-none" />
      </section>

      <FieldTiles counts={areaCounts} active={area} hrefFor={(a) => boardHref(q, a, "")} />

      <section id="roles" className="scroll-mt-24" aria-label="Open roles">
        <form method="get" action="/#roles" role="search" className="flex flex-col gap-2 sm:flex-row">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search jobs</span>
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input name="q" defaultValue={q} placeholder="Search by role or skill, e.g. Rust, mathematics" className="control h-12 pl-10" />
          </label>
          {area ? <input type="hidden" name="area" value={area} /> : null}
          {domain ? <input type="hidden" name="domain" value={domain} /> : null}
          <button className={siteButton("secondary")}>Search</button>
        </form>

        <FieldChips className="mt-4" counts={counts} total={inArea.length} active={domain} hrefFor={(f) => boardHref(q, area, f)} />

        <div className="mt-8 mb-4 flex items-baseline justify-between gap-4">
          <h2 className="eyebrow text-muted-foreground">
            {jobs.length} open {jobs.length === 1 ? "role" : "roles"}
            {filtered ? " matching" : ""}
          </h2>
          {filtered ? (
            <Link href="/#roles" className="text-[13px] text-muted-foreground hover:text-foreground">
              Clear filters
            </Link>
          ) : (
            <span className="text-[13px] text-muted-foreground">Newest first</span>
          )}
        </div>
        {jobs.length ? (
          <JobCardList label="Open roles">
            {jobs.map((j) => (
              <li key={j.slug}>
                <JobCard job={j} href={`/jobs/${j.slug}`} now={now} />
              </li>
            ))}
          </JobCardList>
        ) : (
          <div className="rounded-lg border border-border">
            <EmptyState
              size="page"
              title={filtered ? "No roles match that search" : "No open roles right now"}
              description={filtered ? "Try another skill or field, or clear the filters." : "New roles open often. Create a profile and we will invite you when one fits."}
              action={
                <Link href={filtered ? "/#roles" : "/join?mode=signup"} className={buttonClass("secondary", "sm")}>
                  {filtered ? "Clear filters" : "Create your profile"}
                </Link>
              }
            />
          </div>
        )}
      </section>

      <HowItWorks />
      <LandingFaq />

      {/* The "Four ways to stay in the loop" email as a section (9 Dec 2026, Prashant); it took the place of
          "Not seeing your field?", whose line now sits in the first way. */}
      <StayInTheLoop
        ways={stayInTheLoopWays({
          href: "/join?mode=signup",
          title: "Create your expert profile",
          body: "Add your field, experience and availability. Not seeing your field? When a role fits, we invite you first.",
          cta: "Create profile",
        })}
      />
    </div>
  );
}
