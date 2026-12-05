// Google Analytics for the Expert Hub (5 Dec 2026, Prashant: "I want all analytics").
//
// Same GA4 property and web stream as fynolabs.si (measurement ID G-6E0XJS33FD, on
// admin.fynolabs@gmail.com), so a visitor moving between fynolabs.si and experts.fynolabs.si is one
// user and one session: GA's _ga cookie sits on .fynolabs.si. Split the sites in reports with the
// Hostname dimension.
//
// Same rules as the main site (Main Website - FyonLabs/src/lib/analytics.ts and consent.ts):
// - only on the live host, never on localhost, previews or *.vercel.app;
// - never on the team admin (/admin) or the API;
// - nothing loads until the visitor accepts. The choice is the `fyno_consent` cookie on .fynolabs.si,
//   shared with fynolabs.si, so someone who already chose there isn't asked again here.
// Pure helpers live here so they can be tested; the browser part is components/site/analytics.tsx.

/** GA4 measurement ID. Public by design; NEXT_PUBLIC_GA_ID can point a copy of the app at another stream. */
export const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_ID || "G-6E0XJS33FD";

/** Hosts where analytics may run. Everything else (localhost, previews) never loads it. */
export const LIVE_HOSTS = ["experts.fynolabs.si"];

export const CONSENT_COOKIE = "fyno_consent";
export const CONSENT_EVENT = "fyno:consent";
export type ConsentChoice = "granted" | "denied";

export function isLiveHost(host: string): boolean {
  return LIVE_HOSTS.includes(host.toLowerCase());
}

/** Team pages and API routes are never tracked. */
export function isTrackedPath(path: string): boolean {
  return !/^\/(admin|api|_next)(\/|$)/.test(path);
}

/** The visitor's choice from a document.cookie string, or null when they haven't chosen yet. */
export function readConsent(cookieHeader: string): ConsentChoice | null {
  const m = cookieHeader.match(/(?:^|;\s*)fyno_consent=(granted|denied)(?:;|$)/);
  return m ? (m[1] as ConsentChoice) : null;
}

/** The Set-Cookie text for a choice (null clears it). On *.fynolabs.si it goes on the shared parent
 *  domain, like the main site writes it; anywhere else it stays on the host. */
export function consentCookie(choice: ConsentChoice | null, host: string): string {
  const shared = /(^|\.)fynolabs\.si$/i.test(host) ? "; domain=.fynolabs.si" : "";
  return choice
    ? `${CONSENT_COOKIE}=${choice}${shared}; path=/; max-age=${365 * 86400}; SameSite=Lax; Secure`
    : `${CONSENT_COOKIE}=${shared}; path=/; max-age=0; SameSite=Lax; Secure`;
}

/** Cookie strings that remove Google Analytics cookies (_ga, _ga_<id>, _gid, _gat…) after a Decline,
 *  on this host and on .fynolabs.si. */
export function analyticsCookieRemovals(cookieHeader: string, host: string): string[] {
  const domains = ["", host, `.${host}`, ...(/(^|\.)fynolabs\.si$/i.test(host) ? [".fynolabs.si"] : [])];
  const out: string[] = [];
  for (const part of cookieHeader.split(";")) {
    const name = part.split("=")[0]?.trim();
    if (!name || !/^_g(a|id|at)/.test(name)) continue;
    for (const d of domains) out.push(`${name}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT${d ? `; domain=${d}` : ""}`);
  }
  return out;
}
