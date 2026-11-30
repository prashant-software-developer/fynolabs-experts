// Is a POST from this site's own pages? The browser's Origin header against the host the request
// came in on (as Next.js checks server actions). No Origin header (older browsers, scripts) passes;
// one from another site, or "null", doesn't. Pure, tested in tests/security.test.ts.

export function sameOrigin(headers: { get(name: string): string | null }): boolean {
  const origin = headers.get("origin");
  if (!origin) return true;
  const host = (headers.get("x-forwarded-host") ?? headers.get("host") ?? "").split(",")[0].trim().toLowerCase();
  try {
    return Boolean(host) && new URL(origin).host.toLowerCase() === host;
  } catch {
    return false;
  }
}
