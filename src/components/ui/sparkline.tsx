// A number's direction (14 Dec 2026, the co-founder view): a small trend line beside a figure and a
// line under it saying how it moved against the period before. Founders read direction, not totals
// (Atlassian's CEO dashboard guide pairs each headline number with an up-or-down indicator). Plain svg,
// no chart library: one blue line, a faint area under it, a dot on the latest value.
import { TrendDown, TrendUp } from "@/components/icons";
import type { Direction } from "@/lib/founder";
import { cn } from "./cn";

export function Sparkline({ values, className, label }: { values: readonly number[]; className?: string; label?: string }) {
  if (values.length < 2) return null;
  const w = 84;
  const h = 28;
  const pad = 2.5;
  const max = Math.max(1, ...values);
  const step = (w - pad * 2) / (values.length - 1);
  const pts = values.map((v, i) => [pad + i * step, h - pad - (v / max) * (h - pad * 2)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  const [lx, ly] = pts[pts.length - 1];
  const area = `${line}L${lx.toFixed(1)} ${h - pad}L${pad} ${h - pad}Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("h-7 w-[84px] shrink-0 overflow-visible", className)} role="img" aria-label={label ?? `Trend over the last ${values.length} weeks`}>
      <path d={area} className="fill-primary/[0.08]" />
      <path d={line} fill="none" className="stroke-primary" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={lx} cy={ly} r={2.25} className="fill-primary" />
    </svg>
  );
}

/**
 * "+25% vs last week" in green when the move is good, red when it is bad, grey when nothing moved.
 * `good` says which way is good (more applicants: up; more overdue next steps: down).
 */
export function DeltaText({ label, dir, good = "up", className }: { label: string; dir: Direction; good?: "up" | "down"; className?: string }) {
  const tone = dir === "flat" ? "text-muted-foreground" : dir === good ? "text-success" : "text-danger";
  const Icon = dir === "up" ? TrendUp : TrendDown;
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1 text-[13px]", tone, className)}>
      {dir === "flat" ? null : <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />}
      <span className="truncate">{label}</span>
    </span>
  );
}
