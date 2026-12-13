// Addresses of the jobs page (14 Dec 2026: the board moved from / to /jobs, and / became the landing page).
// Pure, so every link agrees and old links keep working: until 14 Dec the board lived at / with ?q=, ?domain=
// (a raw field such as "Finance") and ?area= (a field tile; "stem" is now "science"). Those open the same
// view on /jobs, keeping any tracking (utm_*, ref).
import { areaOfDomain, isAreaKey, type JobAreaKey } from "@/components/jobs/job-area";

type Params = URLSearchParams | Record<string, string | string[] | undefined>;

const get = (p: Params, k: string): string => {
  const v = p instanceof URLSearchParams ? p.get(k) : p[k];
  return (Array.isArray(v) ? v[0] ?? "" : v ?? "").trim();
};

/** The field a request asks for: ?field= (the eight keys), else the old ?area= or ?domain=. "" = all. */
export function boardField(p: Params): JobAreaKey | "" {
  const field = get(p, "field").toLowerCase();
  if (isAreaKey(field)) return field;
  const area = get(p, "area").toLowerCase();
  if (area === "stem") return "science";
  if (isAreaKey(area)) return area;
  const domain = get(p, "domain");
  if (domain) return areaOfDomain(domain) ?? (/^other$/i.test(domain) ? "general" : "");
  return "";
}

/** The jobs page (or the portal's) for a search and a field. */
export function jobsHref(base: "/jobs" | "/me/jobs", q = "", field = ""): string {
  const p = new URLSearchParams();
  if (q) p.set("q", q);
  if (field) p.set("field", field);
  const s = p.toString();
  return s ? `${base}?${s}` : base;
}

/** Where an old board address (/ with ?q=, ?domain= or ?area=) now lives, or null when it isn't one. */
export function oldBoardRedirect(p: URLSearchParams): string | null {
  if (!p.has("q") && !p.has("domain") && !p.has("area")) return null;
  const out = new URLSearchParams();
  for (const [k, v] of p) if (k !== "domain" && k !== "area" && k !== "field" && !(k === "q" && !v.trim())) out.append(k, v);
  const field = boardField(p);
  if (field) out.set("field", field);
  const s = out.toString();
  return s ? `/jobs?${s}` : "/jobs";
}
