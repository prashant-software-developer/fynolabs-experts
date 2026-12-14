// The co-founder view's arithmetic (14 Dec 2026, Prashant: "do full research on best ux and view for co
// founder view"). Week against week, twelve weekly buckets, how far applications have got, fill rate and
// the biggest partner's share. Pure functions, so the page, the tests and any later report agree.

export type Direction = "up" | "down" | "flat";
export type Change = { now: number; before: number; diff: number; pct: number | null; dir: Direction };

/** This period against the one before: the difference, and the percentage when there is a base. */
export function change(now: number, before: number): Change {
  const diff = now - before;
  const pct = before > 0 ? Math.round((diff / before) * 100) : null;
  return { now, before, diff, pct, dir: diff > 0 ? "up" : diff < 0 ? "down" : "flat" };
}

/**
 * "+25% vs last week" from a base of 10 or more; below that a percentage swings wildly ("+300%" from 1
 * to 4), so small numbers read as counts: "+3 vs last week". "Same as last week" when nothing moved.
 */
export function changeLabel(c: Change, period = "last week"): string {
  if (c.dir === "flat") return `Same as ${period}`;
  const sign = c.diff > 0 ? "+" : "−";
  if (c.pct !== null && c.before >= 10) return `${sign}${Math.abs(c.pct)}% vs ${period}`;
  return `${sign}${Math.abs(c.diff)} vs ${period}`;
}

const DAY = 86_400_000;

/**
 * Counts per week, oldest first: `weeks` buckets of seven days, the last one ending today (India
 * dates, YYYY-MM-DD). The last bucket is "this week" (today and the six days before), the one before
 * it "last week". Dates after today or before the first bucket are left out.
 */
export function weeklyCounts(dates: readonly string[], today: string, weeks = 12): number[] {
  const end = Date.parse(`${today}T00:00:00Z`);
  const out = new Array<number>(weeks).fill(0);
  for (const d of dates) {
    const t = Date.parse(`${d.slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(t)) continue;
    const ago = Math.floor((end - t) / DAY);
    if (ago < 0) continue;
    const w = Math.floor(ago / 7);
    if (w < weeks) out[weeks - 1 - w] += 1;
  }
  return out;
}

/** This week and last week out of `weeklyCounts`. */
export function lastTwo(weekly: readonly number[]): Change {
  return change(weekly.at(-1) ?? 0, weekly.at(-2) ?? 0);
}

/**
 * How far applications have got, from applied to active: each stage counts everyone at it or past it
 * (an ended application got as far as active). Rejected ones count only as applied, since the stage
 * they were turned down at isn't kept. `share` is each stage against everyone who applied.
 */
export function reached(byStage: Readonly<Record<string, number>>): { stage: string; label: string; n: number; share: number }[] {
  const steps: [string, string][] = [
    ["new", "Applied"],
    ["shortlisted", "Shortlisted"],
    ["referred", "Referred"],
    ["selected", "Selected"],
    ["documents", "Documents sent"],
    ["signed", "Signed"],
    ["active", "Active"],
  ];
  const order = [...steps.map(([s]) => s), "ended"];
  const at = (s: string) => byStage[s] ?? 0;
  const applied = order.reduce((n, s) => n + at(s), 0) + at("rejected");
  return steps.map(([stage, label], i) => {
    const n = i === 0 ? applied : order.slice(i).reduce((sum, s) => sum + at(s), 0);
    return { stage, label, n, share: applied ? n / applied : 0 };
  });
}

/** Fill rate on open requests: slots filled out of slots asked for (a request never counts more filled than asked). */
export function fillRate(rows: readonly { slots: number; filled: number }[]): { filled: number; slots: number; pct: number | null } {
  const slots = rows.reduce((n, r) => n + Math.max(0, r.slots), 0);
  const filled = rows.reduce((n, r) => n + Math.min(Math.max(0, r.filled), Math.max(0, r.slots)), 0);
  return { filled, slots, pct: slots ? Math.round((filled / slots) * 100) : null };
}

/** The biggest partner's share of active people (a16z: concentrated demand is a risk if one buyer leaves). */
export function concentration(rows: readonly { name: string; n: number }[]): { name: string; n: number; total: number; pct: number } | null {
  const total = rows.reduce((s, r) => s + r.n, 0);
  if (!total) return null;
  const top = [...rows].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))[0];
  return { name: top.name, n: top.n, total, pct: Math.round((top.n / total) * 100) };
}

/** Submissions per placement over a period ("–" when nobody was placed): Bullhorn's survey puts the common range at 3–4. */
export function perPlacement(submitted: number, placed: number): number | null {
  return placed > 0 ? Math.round((submitted / placed) * 10) / 10 : null;
}
