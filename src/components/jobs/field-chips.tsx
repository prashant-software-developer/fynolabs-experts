// The field filters above a list of roles (9 Dec 2026): All, then each field with how many roles it has,
// most first. Links, so they work without JavaScript and keep the search; one row that scrolls sideways
// on a phone, fading where there is more. Same on the public board and the portal's Jobs.
import Link from "next/link";
import { cn } from "@/components/ui/cn";
import { ScrollFade } from "@/components/ui/scroll-fade";

export function FieldChips({ counts, total, active, hrefFor, className }: { counts: { field: string; n: number }[]; total: number; active: string; hrefFor: (field: string) => string; className?: string }) {
  if (counts.length < 2 && !active) return null;
  const on = (f: string) => active.trim().toLowerCase() === f.trim().toLowerCase();
  const chip = (key: string, label: string, n: number, current: boolean, href: string) => (
    <Link
      key={key}
      href={href}
      scroll={false}
      aria-current={current ? "page" : undefined}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
        current ? "border-foreground bg-foreground text-background" : "border-border bg-background text-foreground/80 hover:border-foreground/40 hover:text-foreground",
      )}
    >
      {label}
      <span className={cn("tabular text-xs", current ? "text-background/70" : "text-muted-foreground")}>{n}</span>
    </Link>
  );
  return (
    <nav aria-label="Fields" className={cn("relative -mx-1 flex gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", className)}>
      {chip("all", "All", total, !active, hrefFor(""))}
      {counts.map((c) => chip(c.field, c.field, c.n, on(c.field), hrefFor(c.field)))}
      <ScrollFade center />
    </nav>
  );
}
