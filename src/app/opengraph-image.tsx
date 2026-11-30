import { ImageResponse } from "next/og";
import { OG_SIZE, OgCard } from "@/components/site/og-card";
import { siteName, siteUrl } from "@/lib/site";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "FynoLabs expert jobs: remote work in AI training and evaluation";

/** The share image for the job board (and any page without its own). */
export default async function Image() {
  const host = new URL(await siteUrl()).host;
  return new ImageResponse(
    <OgCard
      siteName={siteName()}
      host={host}
      eyebrow="Remote expert work"
      title="Expert work for frontier AI."
      line="Roles for engineers, scientists and domain experts: write and review the problems that train and test AI models."
      meta={["Remote", "Your own schedule"]}
    />,
    size,
  );
}
