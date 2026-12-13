// The landing page's sections (14 Dec 2026, Prashant: first a sharper hero, fields, how it works and FAQ +
// trust; then "rethink this whole page", and he chose a landing page at / with the full board at /jobs).
// Same line style as the rest of the site: hairline squares, line icons, light type. No pay figures and no
// client names anywhere.
import Link from "next/link";
import { ArrowRight } from "@/components/icons";
import type { JobArea } from "@/components/jobs/job-area";
import { JobRow, JobRowList, type JobRowData } from "@/components/jobs/job-card";
import { areaExamples } from "@/components/jobs/job-card-info";
import { LineTile } from "@/components/ui/line-tile";

const sectionTitle = "text-[clamp(1.5rem,1.3rem+0.9vw,2rem)] leading-[1.2] font-light text-foreground";

/** Short facts under the hero, all true for every public role. */
export function ProofLine({ roles, fields }: { roles: number; fields: number }) {
  const items = [`${roles} open ${roles === 1 ? "role" : "roles"}`, `${fields} fields`, "Remote, flexible hours", "Free to apply"];
  return (
    <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground" aria-label="At a glance">
      {items.map((t) => (
        <li key={t} className="inline-flex items-center gap-2">
          <span className="h-1.5 w-1.5 bg-primary/70" aria-hidden />
          {t}
        </li>
      ))}
    </ul>
  );
}

/** A section's title with a link on the right ("All 38 roles"). */
function SectionHead({ id, title, intro, link }: { id: string; title: string; intro?: string; link?: { href: string; label: string } }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div>
        <h2 id={id} className={sectionTitle}>
          {title}
        </h2>
        {intro ? <p className="mt-3 max-w-xl text-small text-muted-foreground">{intro}</p> : null}
      </div>
      {link ? (
        <Link href={link.href} className="group/link inline-flex items-center gap-1 text-sm text-primary hover:underline">
          {link.label}
          <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover/link:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}

/**
 * Fields we hire for: one tile per field with how many roles it has and a few of them by name; each opens
 * that field on the jobs page.
 */
export function FieldTiles({ groups, total }: { groups: { area: JobArea; jobs: { title: string }[] }[]; total: number }) {
  if (!groups.length) return null;
  return (
    <section aria-labelledby="fields" className="scroll-mt-24">
      <SectionHead id="fields" title="Fields we hire for" intro="Pick your field to see its open roles." link={{ href: "/jobs", label: `All ${total} roles` }} />
      <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {groups.map((g) => {
          const ex = areaExamples(g.jobs, 2);
          const n = g.jobs.length;
          return (
            <li key={g.area.key}>
              <Link
                href={`/jobs?field=${g.area.key}`}
                className="group flex h-full flex-col gap-4 rounded-lg border border-border bg-card p-5 transition-colors duration-200 hover:border-foreground/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
              >
                <span className="flex items-start justify-between gap-3">
                  <LineTile d={g.area.icon} size="sm" />
                  <span className="tabular pt-1 text-[13px] text-muted-foreground">
                    {n} {n === 1 ? "role" : "roles"}
                  </span>
                </span>
                <span className="min-w-0">
                  <span className="block text-[16px] leading-snug text-foreground group-hover:text-primary">{g.area.label}</span>
                  <span className="mt-1.5 block line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">
                    {ex.names.join(" · ")}
                    {ex.more ? ` · +${ex.more} more` : ""}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Open now: a few roles across the fields (featured first; see openNow), then the way to all of them. */
export function OpenNow({ jobs, total, now, today }: { jobs: JobRowData[]; total: number; now: number; today: string }) {
  if (!jobs.length) return null;
  return (
    <section id="roles" aria-labelledby="open-now" className="scroll-mt-24">
      <SectionHead id="open-now" title="Open now" link={{ href: "/jobs", label: `See all ${total} roles` }} />
      <JobRowList className="mt-8" label="Open now">
        {jobs.map((j) => (
          <li key={j.slug}>
            <JobRow job={j} href={`/jobs/${j.slug}`} showField now={now} today={today} />
          </li>
        ))}
      </JobRowList>
    </section>
  );
}

// Line icons (24×24, centred) for the steps, in the site's line style.
const STEP_ICONS = {
  profile: "M-11 -8h22v16h-22zM-7 -3h5v6h-5zM2 -2h6M2 2h4",
  apply: "M-9 -11h13l5 5v17h-18zM4 -11v5h5M-5 -2h10M-5 2h10M-5 6h6",
  trial: "M-10 -10h20v20h-20zM-5 0l3 3 7-7",
  start: "M-11 -6h22v15h-22zM-4 -6v-4h8v4M-11 1h22",
};

const STEPS: { icon: keyof typeof STEP_ICONS; title: string; body: string }[] = [
  { icon: "profile", title: "Create your profile", body: "Your field, experience and availability, and one CV for every role. It takes a few minutes." },
  { icon: "apply", title: "Apply to a role", body: "Your profile fills in most of the form. Not seeing your field? We invite you when one opens." },
  { icon: "trial", title: "Short screening", body: "If your profile fits, we start with a short screening or trial task on real guidelines." },
  { icon: "start", title: "Start the project", body: "Sign the NDA and project terms in your portal, join the project's channel and start remotely." },
];

/** How it works: four steps on one line from 1024px, stacked below. */
export function HowItWorks() {
  return (
    <section aria-labelledby="how-it-works" className="border-t border-border pt-10">
      <h2 id="how-it-works" className="text-[clamp(1.5rem,1.3rem+0.9vw,2rem)] leading-[1.2] font-light text-foreground">
        How it works
      </h2>
      <p className="mt-3 max-w-xl text-small text-muted-foreground">From profile to project in four steps. You only fill in your details once.</p>
      <ol className="relative mt-8 grid gap-8 lg:grid-cols-4 lg:gap-6">
        {/* The line the steps sit on (wide screens). */}
        <span className="absolute top-[22px] right-[12%] left-[12%] hidden h-px bg-border lg:block" aria-hidden />
        {STEPS.map((s, i) => (
          <li key={s.title} className="relative flex gap-4 lg:flex-col lg:gap-5">
            <LineTile d={STEP_ICONS[s.icon]} className="relative" />
            <div className="min-w-0">
              <p className="eyebrow text-primary">{String(i + 1).padStart(2, "0")}</p>
              <h3 className="mt-1 text-[17px] text-foreground">{s.title}</h3>
              <p className="mt-1 text-small text-muted-foreground">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export const FAQ: { q: string; a: string }[] = [
  { q: "Who can apply?", a: "Engineers, scientists, doctors, lawyers, finance professionals, designers, language experts and generalists. Each role says what it needs, such as a degree or years of experience in the field." },
  { q: "Do I need experience in AI?", a: "Usually not. Your expertise in your field is what counts. Each project comes with clear guidelines, and many start with a short trial task." },
  { q: "How much time does it take?", a: "The work is remote and flexible. Each project's expected hours are shared with you before you agree to join." },
  { q: "How does pay work?", a: "Pay depends on the project and is shared with you after screening, before you sign anything. Applying is free." },
  { q: "Who sees my profile and CV?", a: "The FynoLabs team. We share your profile with an AI data partner only for roles you apply to, and only with your consent. The privacy page has the details." },
  { q: "Where are the roles open?", a: "Most roles are open to applicants in many countries. Each role shows where it is open." },
];

const TRUST = ["Free to apply", "Remote, flexible hours", "NDA and project terms signed in your portal", "Your CV shared only with your consent"];

/** FAQ with a trust line. Native details/summary, so it works without JavaScript. */
export function LandingFaq() {
  return (
    <section aria-labelledby="faq" className="border-t border-border pt-10">
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 id="faq" className="text-[clamp(1.5rem,1.3rem+0.9vw,2rem)] leading-[1.2] font-light text-foreground">
            Questions, answered
          </h2>
          <ul className="mt-6 space-y-2 text-small text-muted-foreground">
            {TRUST.map((t) => (
              <li key={t} className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 shrink-0 bg-primary/70" aria-hidden />
                {t}
              </li>
            ))}
          </ul>
          <Link href="/privacy" className="mt-6 inline-flex items-center gap-1 text-sm text-primary hover:underline">
            Privacy <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
        <div className="divide-y divide-border border-y border-border lg:col-span-8">
          {FAQ.map((f) => (
            <details key={f.q} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-[17px] text-foreground hover:text-primary [&::-webkit-details-marker]:hidden">
                {f.q}
                <span className="relative h-3.5 w-3.5 shrink-0" aria-hidden>
                  <span className="absolute top-1/2 left-0 h-px w-3.5 bg-current" />
                  <span className="absolute top-0 left-1/2 h-3.5 w-px bg-current transition-transform duration-200 group-open:scale-y-0 motion-reduce:transition-none" />
                </span>
              </summary>
              <p className="pb-5 text-small text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/** schema.org FAQPage for search results. */
export function faqJsonLd() {
  return { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) };
}
