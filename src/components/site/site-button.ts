/**
 * The FynoLabs website's button, for the public pages' big calls to action (the job board hero):
 * 48px tall, 15px regular text, an arrow after the label that nudges on hover (`group/btn`).
 * primary = blue; secondary = outlined. Everything else in the app keeps `buttonClass`.
 */
export function siteButton(tone: "primary" | "secondary" = "primary") {
  const base =
    "group/btn inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-md px-6 text-[15px] whitespace-nowrap transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none";
  return tone === "primary" ? `${base} bg-primary text-primary-foreground hover:bg-primary/90` : `${base} border border-border bg-background text-foreground hover:border-foreground`;
}
