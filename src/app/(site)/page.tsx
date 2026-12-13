import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Search } from "@/components/icons";
import { getDb } from "@/db/client";
import { toPublicJob, todayIso } from "@/lib/jobs-public";
import { listPublicJobs } from "@/lib/server/jobs";
import { siteName, siteUrl } from "@/lib/site";
import { brandJsonLd, jsonLdHtml } from "@/lib/seo/brand";
import { groupByArea, openNow } from "@/components/jobs/job-card-info";
import { ConvergeArt } from "@/components/site/converge-art";
import { FieldTiles, HowItWorks, LandingFaq, OpenNow, ProofLine, faqJsonLd } from "@/components/site/landing-sections";
import { siteButton } from "@/components/site/site-button";
import { StayInTheLoop, stayInTheLoopWays } from "@/components/site/stay-in-the-loop";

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

/**
 * The landing page (14 Dec 2026, Prashant: "rethink this whole page"; he chose a landing page here and the
 * full board at /jobs). The hero with a search that opens the jobs page, the fields we hire for, a few
 * roles open now, how it works, questions with the trust points, and "Four ways to stay in the loop".
 * Guests and the team see it; signed-in experts go to /me/jobs (src/lib/auth/account.ts). The board's old
 * addresses here (/?q=, /?domain=, /?area=) are sent to /jobs by the middleware (src/lib/board-urls.ts).
 */
export default async function HomePage() {
  const db = await getDb();
  const jobs = (await listPublicJobs(db)).map(toPublicJob);
  const groups = groupByArea(jobs);
  const picks = openNow(jobs, 6);
  const now = Date.now();
  const today = todayIso();
  const base = await siteUrl();
  return (
    <div className="space-y-20 sm:space-y-24">
      {/* One brand with fynolabs.si: the same Organization (@id) and profiles, and this site named "FynoLabs Experts". */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(brandJsonLd(base)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(faqJsonLd()) }} />
      <section className="grid items-center gap-10 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-7">
          <p className="eyebrow text-muted-foreground">FynoLabs Experts</p>
          <h1 className="mt-6 max-w-3xl text-[clamp(2.125rem,1.6rem+2.4vw,3.25rem)] leading-[1.02] font-light text-foreground sm:mt-8">Remote AI training jobs for experts.</h1>
          <p className="mt-6 max-w-2xl text-body-lg text-muted-foreground sm:mt-8">
            Use your expertise to train and test frontier AI models. Project work in software, science, medicine, law, finance, languages and design.
          </p>
          <form method="get" action="/jobs" role="search" className="mt-8 flex max-w-xl flex-col gap-2 sm:mt-10 sm:flex-row">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Search roles</span>
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input name="q" placeholder="Search roles or skills, e.g. Python, law, Gujarati" className="control h-12 pl-10" />
            </label>
            <button className={siteButton("secondary")}>Search</button>
          </form>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link href="/join?mode=signup" className={siteButton("primary")}>
              Create your profile {btnArrow}
            </Link>
            <Link href="/jobs" className="group/link inline-flex items-center gap-1 text-sm text-primary hover:underline">
              Browse all roles
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover/link:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
            </Link>
          </div>
          <ProofLine roles={jobs.length} fields={groups.length} />
        </div>
        {/* Many experts, one better model (14 Dec 2026: an abstract drawing). */}
        <ConvergeArt className="mx-auto h-auto w-full max-w-md lg:col-span-5 lg:max-w-none" />
      </section>

      <FieldTiles groups={groups} total={jobs.length} />
      <OpenNow jobs={picks} total={jobs.length} now={now} today={today} />
      <HowItWorks />
      <LandingFaq />

      {/* The "Four ways to stay in the loop" email as a section (9 Dec 2026, Prashant). */}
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
