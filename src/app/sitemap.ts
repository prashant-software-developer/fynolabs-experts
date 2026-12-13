import type { MetadataRoute } from "next";
import { databaseConfigured, getDb } from "@/db/client";
import { listPublicJobs } from "@/lib/server/jobs";
import { toPublicJob } from "@/lib/jobs-public";
import { areaCounts } from "@/components/jobs/job-card-info";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

/**
 * The landing page, the jobs page and each field on it that has roles (14 Dec 2026: the board moved to
 * /jobs), every listed job (open and public), sign-up and the privacy note. Unlisted, internal, draft and
 * closed jobs stay out.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = await siteUrl();
  const jobs = databaseConfigured() ? await listPublicJobs(await getDb()) : [];
  const fields = areaCounts(jobs.map(toPublicJob)).map((c) => c.area.key);
  return [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/jobs`, changeFrequency: "daily", priority: 0.9 },
    ...fields.map((f) => ({ url: `${base}/jobs?field=${f}`, changeFrequency: "daily" as const, priority: 0.7 })),
    ...jobs.map((j) => ({ url: `${base}/jobs/${j.slug}`, lastModified: j.updatedAt, changeFrequency: "weekly" as const, priority: 0.8 })),
    { url: `${base}/join`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${base}/privacy`, changeFrequency: "yearly", priority: 0.2 },
  ];
}
