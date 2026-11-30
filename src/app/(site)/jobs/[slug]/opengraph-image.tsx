import { ImageResponse } from "next/og";
import { getDb } from "@/db/client";
import { toPublicJob } from "@/lib/jobs-public";
import { jobForPage } from "@/lib/server/public-jobs";
import { siteName, siteUrl } from "@/lib/site";
import { OG_SIZE, OgCard } from "@/components/site/og-card";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "An expert job at FynoLabs";

/**
 * A job's share image: its public title, summary and basics. Asked as a guest, so a draft or
 * internal job never shows here (it gets the general card instead).
 */
export default async function Image({ params }: { params: { slug: string } }) {
  const { slug } = await params;
  const host = new URL(await siteUrl()).host;
  const found = await jobForPage(await getDb(), String(slug ?? "").slice(0, 200), null);
  const j = found ? toPublicJob(found.job) : null;
  return new ImageResponse(
    j ? (
      <OgCard siteName={siteName()} host={host} eyebrow={j.domains[0] ? `${j.domains[0]} · Remote expert work` : "Remote expert work"} title={j.title} line={j.summary} meta={[j.location || "Remote", j.employmentLabel, `${j.openings} ${j.openings === 1 ? "opening" : "openings"}`]} />
    ) : (
      <OgCard siteName={siteName()} host={host} eyebrow="Remote expert work" title="Expert work for frontier AI." line="Roles for engineers, scientists and domain experts." meta={["Remote"]} />
    ),
    size,
  );
}
