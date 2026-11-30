// One role on the public job board, laid out like the FynoLabs website's /jobs page: the field's line
// icon, "Field · kind", the title (and a Featured label), where / how / for whom, and View role.
import Link from "next/link";
import { ArrowRight } from "@/components/icons";
import type { PublicJob } from "@/lib/jobs-public";
import { AreaIcon } from "./area-icon";
import { jobArea, jobKind } from "./job-area";

/** A small blue label with a softly pulsing dot, as the website's "Actively hiring". */
export function JobFlag({ label }: { label: string }) {
  return (
    <span className="eyebrow inline-flex shrink-0 items-center gap-2 border border-primary/40 px-2.5 py-1 text-primary">
      <span className="relative flex h-1.5 w-1.5" aria-hidden>
        <span className="absolute inset-0 animate-ping bg-primary opacity-60 motion-reduce:hidden" />
        <span className="relative h-1.5 w-1.5 bg-primary" />
      </span>
      {label}
    </span>
  );
}

export function JobRow({ job }: { job: PublicJob }) {
  const area = jobArea(job);
  const kind = jobKind(job.title);
  const meta = [job.location || "Remote", job.employmentLabel, job.companyLabel].filter(Boolean).join(" · ");
  return (
    <li>
      <Link href={`/jobs/${job.slug}`} className="group flex flex-col gap-4 border-b border-border py-7 sm:flex-row sm:items-start sm:gap-6 sm:py-8">
        <AreaIcon area={area} className="sm:mt-1" />
        <div className="min-w-0 flex-1">
          <p className="eyebrow text-muted-foreground">{[area.label, kind].filter(Boolean).join(" · ")}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
            <h3 className="text-[clamp(1.25rem,1.15rem+0.45vw,1.5rem)] leading-[1.3] font-light text-foreground underline-offset-4 group-hover:underline">{job.title}</h3>
            {job.featured ? <JobFlag label="Featured" /> : null}
          </div>
          <p className="mt-2 text-small text-muted-foreground">{meta}</p>
        </div>
        <span className="eyebrow inline-flex shrink-0 items-center gap-1 self-start text-primary sm:self-center">
          View role <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
        </span>
      </Link>
    </li>
  );
}
