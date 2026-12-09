// A line icon in a hairline square, drawn like the website's line art (9 Dec 2026): the job cards' field
// and the "Four ways to stay in the loop" rows use it, matching the nodes in the board's drawings.
// `d` is a 24×24 line path centred on 0,0 (src/components/jobs/job-area.ts, src/components/site/loop-icons.ts).
import { cn } from "./cn";

export function LineTile({ d, className, size = "md" }: { d: string; className?: string; size?: "sm" | "md" }) {
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center rounded-md border border-border bg-background", size === "sm" ? "h-9 w-9" : "h-11 w-11", className)}>
      <svg viewBox="-16 -16 32 32" className={size === "sm" ? "h-6 w-6" : "h-7 w-7"} fill="none">
        <path
          d={d}
          className="stroke-muted-foreground transition-colors duration-200 group-hover:stroke-primary motion-reduce:transition-none"
          strokeOpacity="0.85"
          strokeWidth="1.25"
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
      </svg>
    </span>
  );
}
