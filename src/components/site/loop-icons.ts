// Line icons for the four ways to stay in the loop (9 Dec 2026), drawn like the field icons in
// src/components/jobs/job-area.ts: 24×24 line paths centred on 0,0, square caps, no brand logos.
export const LOOP_ICONS = {
  /** An expert profile card: photo and two lines. */
  profile: "M-11 -8h22v16h-22zM-7 -3h5v6h-5zM2 -2h6M2 2h4",
  /** Two speech bubbles: the community (Discord). */
  community: "M-11 -8h14v10h-9l-4 3v-3h-1zM6 -3h5v10h-2v3l-3-3h-7v-4",
  /** A megaphone: openings broadcast to the channel (WhatsApp). */
  channel: "M-11 -3h4l9-6v18l-9-6h-4zM-7 3l2 7h3l-1-6M6 -4c2 2 2 6 0 8M9 -7c4 4 4 10 0 14",
  /** A news page: company news (LinkedIn). */
  news: "M-11 -9h18v18h-18zM7 -5h4v14h-4M-7 -5h6v5h-6zM2 -5h2M2 -1h2M-7 4h11",
} as const;

export type LoopIconKey = keyof typeof LOOP_ICONS;
