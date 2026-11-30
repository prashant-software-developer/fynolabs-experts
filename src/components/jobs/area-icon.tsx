import type { JobArea } from "./job-area";
import { cn } from "@/components/ui/cn";

/** A field's line icon, drawn like the website's line art (grey, blue on the row's hover). */
export function AreaIcon({ area, className }: { area: JobArea; className?: string }) {
  return (
    <span aria-hidden className={cn("flex h-10 w-10 shrink-0 items-center justify-center", className)}>
      <svg viewBox="-16 -16 32 32" className="h-9 w-9" fill="none">
        <path
          d={area.icon}
          className="stroke-muted-foreground transition-colors duration-200 group-hover:stroke-primary"
          strokeOpacity="0.8"
          strokeWidth="1.25"
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
      </svg>
    </span>
  );
}
