export function fmtDate(d: Date | string | null | undefined): string {
  if (!d) return "–";
  // A plain day ("2026-12-01") is shown as that day; a moment (a signature, an application) as the
  // day it was in India, like the portal shows it (a 02:30 IST signature was "30 Nov" in UTC).
  const dayOnly = typeof d === "string" && d.length === 10;
  const date = typeof d === "string" ? new Date(dayOnly ? `${d}T00:00:00Z` : d) : d;
  if (Number.isNaN(date.getTime())) return "–";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: dayOnly ? "UTC" : "Asia/Kolkata" });
}

export function fmtDateTime(d: Date | string | null | undefined): string {
  if (!d) return "–";
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }) + " IST";
}

export function ago(d: Date | string | null | undefined): string {
  if (!d) return "–";
  const date = typeof d === "string" ? new Date(d) : d;
  const s = Math.round((Date.now() - date.getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
  return fmtDate(date);
}

export function daysSince(d: Date | string | null | undefined): number | null {
  if (!d) return null;
  const date = typeof d === "string" ? new Date(d) : d;
  return Math.floor((Date.now() - date.getTime()) / 86_400_000);
}

export function bytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function place(e: { city?: string | null; region?: string | null; country?: string | null }): string {
  return [e.city, e.region, e.country].filter(Boolean).join(", ") || "–";
}
