// The field filters above a list of roles (9 Dec 2026; 14 Dec 2026: the eight fields of job-area.ts):
// All, then each field with how many roles it has, in the fields' order. Links, so they work without
// JavaScript and keep the search; one row that scrolls sideways when it doesn't fit, fading where there
// is more. Same on the jobs page and the portal's Jobs.
import Link from "next/link";
import { cn } from "@/components/ui/cn";
import { ScrollFade } from "@/components/ui/scroll-fade";

export function FieldChips({
  items,
  total,
  active,
  hrefFor,
  className,
}: {
  items: { key: string; label: string; n: number }[];
  total: number;
  active: string;
  hrefFor: (key: string) => string;
  className?: string;
}) {
  if (items.length < 2 && !active) return null;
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
    <nav aria-label="Fields" className={cn("relative -mx-1 flex gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible [&::-webkit-scrollbar]:hidden", className)}>
      {chip("all", "All", total, !active, hrefFor(""))}
      {items.map((c) => chip(c.key, c.label, c.n, active === c.key, hrefFor(c.key)))}
      <ScrollFade center />
    </nav>
  );
}
