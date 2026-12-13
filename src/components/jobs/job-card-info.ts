// What a job row says besides the title, and how lists of roles are sorted into fields (9 Dec 2026, one
// layout for every job list; 14 Dec 2026, the landing page and the jobs page). Pure functions, so the
// landing, the board and the portal agree.
import type { PublicJob } from "@/lib/jobs-public";
import { JOB_AREAS, jobArea, type JobArea, type JobAreaKey } from "./job-area";

const DAY = 86_400_000;
/** "New" for three days after posting: on every row it would stop meaning anything. */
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

/**
 * The title as a list shows it: every role on the site is AI training work, so "(AI Training)" and
 * "(AI Evaluation)" add nothing in a list ("Economist (AI Training)" → "Economist"). The job page keeps
 * the full title. "(AI Training, many languages)" keeps "(many languages)".
 */
export function displayTitle(title: string): string {
  const t = title
    .replace(/\s*\((?:AI\s+(?:training|evaluation))\)\s*$/i, "")
    .replace(/\((?:AI\s+(?:training|evaluation)),\s*/i, "(")
    .trim();
  return t || title.trim();
}

/** Where a role is open, only when it is not open everywhere: "Remote (India)" → "India"; long lists → "US, UK, Canada +3". */
export function whereLabel(location: string | null | undefined): string | null {
  const l = (location ?? "").trim();
  if (!l || /^(remote|anywhere|worldwide|remote,?\s*(anywhere|worldwide))$/i.test(l)) return null;
  const inner = /^remote\s*\((.+)\)$/i.exec(l)?.[1] ?? l;
  const parts = inner.split(/\s*,\s*/).filter(Boolean);
  return parts.length > 3 ? `${parts.slice(0, 3).join(", ")} +${parts.length - 3}` : parts.join(", ");
}

/** Each field with its number of roles, in the fields' own order, empty fields left out. */
export function areaCounts(jobs: readonly Pick<PublicJob, "title" | "domains">[]): { area: JobArea; n: number }[] {
  const n = new Map<JobAreaKey, number>();
  for (const j of jobs) {
    const k = jobArea(j).key;
    n.set(k, (n.get(k) ?? 0) + 1);
  }
  return JOB_AREAS.filter((a) => n.has(a.key)).map((a) => ({ area: a, n: n.get(a.key) ?? 0 }));
}

/** The roles in one field ("" = all). */
export function inArea<T extends Pick<PublicJob, "title" | "domains">>(jobs: readonly T[], key: string): T[] {
  return key ? jobs.filter((j) => jobArea(j).key === key) : [...jobs];
}

/** The roles sorted into their fields, in the fields' order; each field keeps the list's own order. */
export function groupByArea<T extends Pick<PublicJob, "title" | "domains">>(jobs: readonly T[]): { area: JobArea; jobs: T[] }[] {
  const by = new Map<JobAreaKey, T[]>();
  for (const j of jobs) {
    const k = jobArea(j).key;
    by.set(k, [...(by.get(k) ?? []), j]);
  }
  return JOB_AREAS.filter((a) => by.has(a.key)).map((a) => ({ area: a, jobs: by.get(a.key) ?? [] }));
}

/**
 * A few roles for the landing page. Featured roles first (the team picks them in the admin), then one
 * role from each field in the fields' order, so the landing shows the range rather than six roles from one
 * batch. Within a field the broadest role wins: open everywhere, not a lead role, the shortest title
 * ("Software Developer" before "Software Engineering Team Lead"), then the list's own order.
 */
export function openNow<T extends Pick<PublicJob, "slug" | "title" | "domains" | "featured" | "location">>(jobs: readonly T[], max = 6): T[] {
  const picked: T[] = jobs.filter((j) => j.featured).slice(0, max);
  const has = (j: T) => picked.some((p) => p.slug === j.slug);
  const broadest = (list: T[]) =>
    list
      .map((j, i) => ({ j, i, key: [whereLabel(j.location) ? 1 : 0, /\b(lead|head|director|manager)\b/i.test(j.title) ? 1 : 0, displayTitle(j.title).length] }))
      .sort((a, b) => a.key[0] - b.key[0] || a.key[1] - b.key[1] || a.key[2] - b.key[2] || a.i - b.i)
      .map((x) => x.j);
  for (const g of groupByArea(jobs)) {
    if (picked.length >= max) break;
    if (picked.some((p) => jobArea(p).key === g.area.key)) continue;
    const first = broadest(g.jobs.filter((j) => !has(j)))[0];
    if (first) picked.push(first);
  }
  for (const j of jobs) {
    if (picked.length >= max) break;
    if (!has(j)) picked.push(j);
  }
  return picked;
}

/** A few role names to show under a field's name, shortest first so more fit on one line. */
export function areaExamples(jobs: readonly Pick<PublicJob, "title">[], max = 3): { names: string[]; more: number } {
  const names = [...new Set(jobs.map((j) => displayTitle(j.title)))].sort((a, b) => a.length - b.length);
  return { names: names.slice(0, max), more: Math.max(0, names.length - max) };
}
