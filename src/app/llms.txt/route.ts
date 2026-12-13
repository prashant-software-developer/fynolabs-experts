// llms.txt for the Expert Hub (13 Dec 2026): a plain-text summary of the site and its open roles, for
// AI assistants and crawlers that read text, not JavaScript. Public jobs only (no pay, no partner names:
// the job copy already follows those rules). Facts match fynolabs.si/llms.txt.
import { databaseConfigured, getDb } from "@/db/client";
import { listPublicJobs } from "@/lib/server/jobs";
import { BRAND } from "@/lib/seo/brand";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

const line = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

export async function GET() {
  const base = (await siteUrl()).replace(/\/+$/, "");
  let jobs: Awaited<ReturnType<typeof listPublicJobs>> = [];
  try {
    if (databaseConfigured()) jobs = await listPublicJobs(await getDb());
  } catch {
    jobs = [];
  }
  const out = [
    `# ${BRAND.hubName}`,
    "",
    `> ${BRAND.hubName} (${base}) is the job board and expert portal of ${BRAND.name} (${BRAND.mainSite}). ${BRAND.name} makes the human data behind frontier AI and pays vetted experts to write, review and evaluate AI training data. Engineers, scientists, doctors, lawyers, finance professionals and language experts apply here for remote, project-based work.`,
    "",
    "Facts:",
    "",
    `- Company: ${BRAND.name} (also written "Fyno Labs"), based in Uttar Pradesh, India, working with experts and clients worldwide.`,
    `- Main website: ${BRAND.mainSite} · Contact: ${BRAND.email}`,
    "- Work is remote and project-based: AI trainer, LLM evaluation, benchmark task writing, data annotation, speech and language work.",
    "- How to apply: create a free expert profile, then apply to a role. Selected experts sign an NDA and a statement of work before a project starts.",
    "- FynoLabs never charges a fee to join a project or take an assessment.",
    `- Elsewhere: ${BRAND.sameAs.join(" · ")}`,
    "",
    "## Start here",
    "",
    `- [Home](${base}/): the fields we hire for, a few roles open now, how it works and common questions.`,
    `- [Open roles](${base}/jobs): every open role, grouped by field, with requirements up front.`,
    `- [Create your expert profile](${base}/join?mode=signup): add your field, experience and availability.`,
    `- [Privacy](${base}/privacy): how expert data is handled.`,
    "",
    "## Open roles",
    "",
    ...(jobs.length
      ? jobs.map((j) => `- [${line(j.title)}](${base}/jobs/${j.slug})${j.location ? ` (${line(j.location)})` : ""}${j.summary ? `: ${line(j.summary).slice(0, 220)}` : ""}`)
      : ["- No open roles listed right now. New roles open often: create a profile to be invited."]),
    "",
  ].join("\n");
  return new Response(out, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
