import type { ReactNode } from "react";
import { label } from "@/lib/constants";
import { cn } from "./cn";

/**
 * Status pills: soft tints, never the primary blue (that is kept for the main action and links).
 * "outline" is for skills and tags, so they read differently from statuses. `pill` + `dot` is the
 * admin's status chip (a rounded pill with a coloured dot); plain badges keep the website's shape.
 */
export type Tone = "neutral" | "muted" | "info" | "progress" | "success" | "warning" | "danger" | "outline";

const tones: Record<Tone, string> = {
  neutral: "bg-secondary text-foreground/80",
  muted: "bg-secondary text-muted-foreground",
  info: "bg-info-soft text-info",
  progress: "bg-progress-soft text-progress",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  outline: "border border-border bg-background text-foreground/80",
};

const dots: Record<Tone, string> = {
  neutral: "bg-foreground/45",
  muted: "bg-muted-foreground/45",
  info: "bg-info",
  progress: "bg-progress",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  outline: "bg-foreground/40",
};

export function Badge({ tone = "neutral", children, className, title, pill, dot }: { tone?: Tone; children: ReactNode; className?: string; title?: string; pill?: boolean; dot?: boolean }) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center text-xs leading-none font-medium whitespace-nowrap",
        pill ? "h-[22px] gap-1.5 rounded-full px-2.5" : "h-5 gap-1 rounded-sm px-1.5",
        dot && pill && "pl-2",
        tones[tone],
        className,
      )}
    >
      {dot ? <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dots[tone])} aria-hidden /> : null}
      {children}
    </span>
  );
}

const STATUS_TONE: Record<string, Tone> = {
  // experts
  applicant: "neutral",
  screening: "progress",
  bench: "info",
  submitted: "warning",
  placed: "success",
  inactive: "muted",
  do_not_contact: "danger",
  // availability
  available: "success",
  limited: "warning",
  busy: "muted",
  unavailable: "muted",
  // consent
  yes: "success",
  no: "danger",
  unknown: "muted",
  // requirements
  open: "info",
  filling: "warning",
  filled: "success",
  closed: "muted",
  // submissions
  shortlisted: "neutral",
  consent_requested: "progress",
  partner_review: "warning",
  approved: "success",
  rejected: "danger",
  active: "success",
  ended: "muted",
  withdrawn: "muted",
  // placements
  paused: "warning",
};

/** The tone a status reads in (for pages that colour other things the same way). */
export const statusTone = (value: string | null | undefined): Tone => (value ? (STATUS_TONE[value] ?? "neutral") : "muted");

export function StatusBadge({ value, prefix }: { value: string | null | undefined; prefix?: string }) {
  if (!value) return <span className="text-muted-foreground/70">–</span>;
  return (
    <Badge tone={STATUS_TONE[value] ?? "neutral"} pill dot>
      {prefix ? `${prefix} ` : ""}
      {label(value)}
    </Badge>
  );
}

/** Skills and tags. `oneLine`: never wraps; the rest is "+n" and the full list is in the tooltip. */
export function Chips({ items, max = 6, tone = "outline", oneLine, budget = 18 }: { items: string[]; max?: number; tone?: Tone; oneLine?: boolean; budget?: number }) {
  if (!items.length) return <span className="text-muted-foreground/70">–</span>;
  let shown = items.slice(0, max);
  if (oneLine) {
    // One line: whole chips that fit about `budget` characters, then "+N" (14 Dec 2026 UI review: every
    // chip used to share the cell, so the second and third showed 2-3 letters, "IC…"). The first chip
    // always shows and the last one shown may still end in "…".
    const fit: string[] = [];
    let used = 0;
    for (const s of shown) {
      const need = s.length + 3;
      if (fit.length && used + need > budget) break;
      fit.push(s);
      used += need;
    }
    shown = fit;
  }
  const rest = items.length - shown.length;
  return (
    <span className={cn("gap-1", oneLine ? "flex w-full max-w-full flex-nowrap items-center overflow-hidden" : "inline-flex flex-wrap")} title={rest > 0 || oneLine ? items.join(", ") : undefined}>
      {shown.map((s, i) => (
        <Badge key={s} tone={tone === "neutral" ? "outline" : tone} className={cn("font-normal", oneLine && (i === shown.length - 1 ? "min-w-0 shrink" : "shrink-0"))}>
          {oneLine ? <span className="min-w-0 truncate">{s}</span> : s}
        </Badge>
      ))}
      {rest > 0 ? <span className="shrink-0 self-center text-xs text-muted-foreground">+{rest}</span> : null}
    </span>
  );
}
