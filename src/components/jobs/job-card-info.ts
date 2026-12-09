// What a job card says besides the title (9 Dec 2026, Prashant: "check for industry standard and fix",
// then "a consistent card layout for jobs at all places"): when it was posted, whether it is new or closing
// soon, its field, a few skills, and the field filters above a list. Pure functions, so every list agrees.
import type { PublicJob } from "@/lib/jobs-public";

const DAY = 86_400_000;
/** "New" for three days after posting: on every card it would stop meaning anything. */
export const NEW_DAYS = 3;
/** "Closes in 5 days" from two weeks before the closing day. */
export const CLOSING_DAYS = 14;

/** "Posted today", "Posted yesterday", "Posted 5 days ago", then the date. */
export function postedLabel(postedAt: string, now: number = Date.now()): string {
  const t = Date.parse(postedAt);
  if (Number.isNaN(t)) return "";
  const days = Math.max(0, Math.floor((now - t) / DAY));
  if (days === 0) return "Posted today";
  if (days === 1) return "Posted yesterday";
  if (days < 30) return `Posted ${days} days ago`;
  return `Posted ${new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}`;
}

export function isNewJob(postedAt: string, now: number = Date.now()): boolean {
  const t = Date.parse(postedAt);
  return !Number.isNaN(t) && now - t >= 0 && now - t < NEW_DAYS * DAY;
}

/** "Closes today" … "Closes in 9 days" in the last two weeks; nothing before that or once it has passed. Plain days (YYYY-MM-DD). */
export function closingLabel(closesOn: string | null, today: string): string | null {
  if (!closesOn) return null;
  const days = Math.round((Date.parse(`${closesOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY);
  if (Number.isNaN(days) || days < 0 || days > CLOSING_DAYS) return null;
  if (days === 0) return "Closes today";
  if (days === 1) return "Closes tomorrow";
  return `Closes in ${days} days`;
}

const isOther = (d: string) => /^other$/i.test(d.trim());

/** The field to name on the card: the job's first real field ("Other" says nothing). */
export function cardField(domains: readonly string[]): string | null {
  return domains.find((d) => d.trim() && !isOther(d))?.trim() ?? null;
}

/** "3+ years" when the role asks for experience. */
export function yearsLabel(minYears: number | null): string | null {
  return minYears && minYears > 0 ? `${minYears}+ ${minYears === 1 ? "year" : "years"}` : null;
}

/** Up to `max` skills (no repeats), and how many more there are. */
export function cardSkills(skills: readonly string[], max = 4): { shown: string[]; more: number } {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const s of skills) {
    const t = s.trim();
    if (t && !seen.has(t.toLowerCase())) {
      seen.add(t.toLowerCase());
      clean.push(t);
    }
  }
  return { shown: clean.slice(0, max), more: Math.max(0, clean.length - max) };
}

/** The field filters above a list: each field with its number of roles, most first, "Other" last. */
export function fieldCounts(jobs: readonly Pick<PublicJob, "domains">[]): { field: string; n: number }[] {
  const m = new Map<string, number>();
  for (const j of jobs) for (const d of new Set(j.domains.map((x) => x.trim()).filter(Boolean))) m.set(d, (m.get(d) ?? 0) + 1);
  return [...m]
    .map(([field, n]) => ({ field, n }))
    .sort((a, b) => Number(isOther(a.field)) - Number(isOther(b.field)) || b.n - a.n || a.field.localeCompare(b.field));
}

/** The roles in one field (the filter is applied after the search, so the counts above stay honest). */
export function inField<T extends Pick<PublicJob, "domains">>(jobs: readonly T[], field: string): T[] {
  if (!field) return [...jobs];
  const f = field.trim().toLowerCase();
  return jobs.filter((j) => j.domains.some((d) => d.trim().toLowerCase() === f));
}
