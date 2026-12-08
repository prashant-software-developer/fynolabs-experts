// Where experts can follow FynoLabs (9 Dec 2026, Prashant: the "Four ways to stay in the loop" email as a
// section on the homepage). One place for the links, so the homepage, the expert Home and the Discord
// code email always agree. Public links only; the WhatsApp *channel* (broadcast) is used here, not the
// community group, because the page is public (Prashant's choice, 9 Dec).
export const COMMUNITY = {
  /** The FynoLabs server's permanent invite (lands in #welcome). */
  discord: "https://discord.gg/jWGKZ33Ymu",
  /** The openings channel: people follow it; only we post. */
  whatsappChannel: "https://whatsapp.com/channel/0029Vb9GdAr7Noa5fm2we40w",
  linkedin: "https://www.linkedin.com/company/fynolabs",
  /** Our other channels, shown as one quiet line under the four ways. */
  more: [
    { label: "Instagram", href: "https://www.instagram.com/fynolabs.ai" },
    { label: "X", href: "https://x.com/fynolabs" },
    { label: "YouTube", href: "https://www.youtube.com/@FynoLabs" },
    { label: "Threads", href: "https://www.threads.net/@fynolabs.ai" },
  ],
} as const;
