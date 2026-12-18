// Who someone is on the platform, and where they may go. Pure functions (tested in
// tests/accounts.test.ts); the middleware, the session helpers and the sign-in flow use them.
//
//   team   = the email is in ADMIN_EMAILS, ends with @ALLOWED_DOMAIN, is listed in ALLOWED_EMAILS,
//            or has a row in hub.team_members (an inactive row still means team, but blocked).
//            Team accounts are created by an admin (Team & access, npm run admin:create) or by
//            Google / LinkedIn sign-in with such an email; nobody can sign up as team.
//   expert = anyone else who signed in.
//   guest  = not signed in.
import { isAllowedEmail } from "./allow";
import { adminEmails } from "./roles";

export type Who = "guest" | "expert" | "team";

/** Team by settings alone (no database): ADMIN_EMAILS, @ALLOWED_DOMAIN or ALLOWED_EMAILS. */
export function isTeamByEnv(email: string | null | undefined, env: Record<string, string | undefined> = process.env): boolean {
  const e = (email ?? "").trim().toLowerCase();
  if (!e) return false;
  if (adminEmails(env).includes(e)) return true;
  return isAllowedEmail(e, {
    domain: (env.ALLOWED_DOMAIN || "xocket.sh").trim().toLowerCase().replace(/^@/, ""),
    emails: (env.ALLOWED_EMAILS || "")
      .split(",")
      .map((x) => x.trim().toLowerCase())
      .filter((x) => x.includes("@")),
  });
}

/** The account type decided at sign-in (and re-checked on every request on the server). */
export function accountKind(input: { email: string; hasTeamRow: boolean; env?: Record<string, string | undefined> }): "team" | "expert" {
  if (input.hasTeamRow) return "team";
  return isTeamByEnv(input.email, input.env) ? "team" : "expert";
}

export type Access =
  | { kind: "next" }
  | { kind: "signin"; to: "/signin" }
  | { kind: "redirect"; to: string; keepQuery?: boolean }
  | { kind: "forbidden" }
  | { kind: "unauthorized" };

/** Pages anyone may open, signed in or not. */
export const PUBLIC_EXACT = new Set([
  "/",
  "/join",
  "/privacy",
  "/unsubscribe",
  "/signin",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/team-only",
  "/no-access",
  "/db-not-set-up",
  "/robots.txt",
  "/sitemap.xml",
  "/llms.txt",
  "/icon.svg",
  "/favicon.ico",
]);
const PUBLIC_PREFIX = ["/jobs/", "/api/auth/", "/auth/", "/brand/", "/_next/"];

/**
 * The portal page for a public job page, or null: signed-in experts use the jobs inside the portal,
 * never the public board. / and /jobs → /me/jobs; /jobs/<slug> → /me/jobs/<slug>; the thank-you page
 * /jobs/<slug>/applied → /me/jobs/<slug>?applied=1. Anything deeper (e.g. the share image) stays public.
 */
export function inAppJobPath(pathname: string): string | null {
  const p = pathname.replace(/\/+$/, "") || "/";
  if (p === "/" || p === "/jobs") return "/me/jobs";
  const m = /^\/jobs\/([^/]+)(\/applied)?$/.exec(p);
  if (!m) return null;
  return m[2] ? `/me/jobs/${m[1]}?applied=1` : `/me/jobs/${m[1]}`;
}

/** The public application endpoint: POST /api/apply/<job slug>. */
export const isApplyEndpoint = (p: string) => /^\/api\/apply\/[a-z0-9-]+\/?$/.test(p);

const SIGN_IN_PAGES = new Set(["/signin", "/join", "/forgot-password", "/reset-password", "/verify-email", "/db-not-set-up"]);

/** What the session cookie says beyond team / expert (the server re-checks both on every request). */
export type Flags = { mustChangePassword?: boolean; verified?: boolean };

/**
 * What the middleware does with a request:
 *  - someone signed in with a temporary password: only /account/password (and signing out) until it's changed;
 *  - a signed-in, verified expert on the public job board or a job page: the same page inside the portal
 *    (/me/jobs, /me/jobs/<slug>), keeping the search and tracking; the team still sees the public pages;
 *  - public pages (job board, job pages, sign-up, sign-in, password reset, brand files) and the apply endpoint: anyone;
 *  - /account/password: any signed-in person (else to /signin);
 *  - /me and /api/me: any signed-in person whose email is verified (else to /signin, or to /verify-email);
 *  - /admin: team only (guests to /signin, experts get a 403 page);
 *  - every other /api route: team only (401 signed out, 403 for experts).
 * The server checks again on every page, action and route; this is the first gate.
 */
export function accessFor(pathname: string, who: Who, flags: Flags = {}): Access {
  const p = pathname.replace(/\/+$/, "") || "/";
  const signedIn = who !== "guest";
  // The sign-in pages stay open, so an ended session (still carrying the flag) can always sign in again.
  if (signedIn && flags.mustChangePassword && p !== "/account/password" && !SIGN_IN_PAGES.has(p) && !p.startsWith("/api/auth/") && !p.startsWith("/brand/") && !p.startsWith("/_next/")) {
    return p.startsWith("/api/") ? { kind: "forbidden" } : { kind: "redirect", to: "/account/password" };
  }
  // Signed-in experts stay inside the portal: the board and job pages open there instead.
  // (An unverified account still sees the public pages; /me would only send it to /verify-email.)
  if (who === "expert" && flags.verified !== false) {
    const inApp = inAppJobPath(p);
    if (inApp) return { kind: "redirect", to: inApp, keepQuery: true };
  }
  // Discord's interactions endpoint: Discord signs every request, and the route checks the signature.
  // The one-click unsubscribe endpoint: mail apps POST to it; the token in the link is the proof.
  if (PUBLIC_EXACT.has(p) || p === "/jobs" || PUBLIC_PREFIX.some((x) => p.startsWith(x)) || isApplyEndpoint(p) || p === "/api/discord/interactions" || p === "/api/unsubscribe" || p === "/api/intake/forms") return { kind: "next" };
  if (p === "/account/password") return signedIn ? { kind: "next" } : { kind: "signin", to: "/signin" };
  if (p === "/me" || p.startsWith("/me/") || p === "/api/me" || p.startsWith("/api/me/")) {
    if (who === "guest") return p.startsWith("/api/") ? { kind: "unauthorized" } : { kind: "signin", to: "/signin" };
    if (who === "expert" && flags.verified === false) return p.startsWith("/api/") ? { kind: "forbidden" } : { kind: "redirect", to: "/verify-email" };
    return { kind: "next" };
  }
  if (p.startsWith("/api/")) {
    if (who === "guest") return { kind: "unauthorized" };
    if (who === "expert") return { kind: "forbidden" };
    return { kind: "next" };
  }
  if (p === "/admin" || p.startsWith("/admin/")) {
    if (who === "guest") return { kind: "signin", to: "/signin" };
    if (who === "expert") return { kind: "forbidden" };
    return { kind: "next" };
  }
  // Anything else (old links are redirected in next.config.ts; the rest is a 404 page).
  return { kind: "next" };
}

/** A same-site path (for callbackUrl and every "go back to" link), or null. */
export function safePath(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const s = raw.trim();
  if (s.length > 2000 || !s.startsWith("/") || s.startsWith("//") || s.startsWith("/\\")) return null;
  // No control characters, backslashes or encoded slashes that a browser could turn into another site.
  if (/[\u0000-\u001f\u007f\\]/.test(s) || /^\/(%2f|%5c)/i.test(s)) return null;
  try {
    const u = new URL(s, "http://same.site");
    if (u.origin !== "http://same.site") return null;
    return `${u.pathname}${u.search}${u.hash}`;
  } catch {
    return null;
  }
}

const AUTH_PAGES = ["/join", "/signin", "/verify-email", "/forgot-password", "/reset-password", "/account/password", "/db-not-set-up"];
const isAuthPage = (p: string) => AUTH_PAGES.some((a) => p === a || p.startsWith(`${a}?`) || p.startsWith(`${a}/`));

/** Where to go after signing in: team to /admin (or the admin page they asked for), experts to /me (or back to the job). */
export function nextAfterSignIn(who: Who, raw: string | null | undefined): string {
  const safe = safePath(raw);
  const next = safe && !isAuthPage(safe) ? safe : null;
  if (who === "team") {
    if (next && next !== "/" && !next.startsWith("/me")) return next;
    return "/admin";
  }
  if (who === "expert") {
    if (next && !next.startsWith("/admin") && !next.startsWith("/api") && next !== "/") return next;
    return "/me";
  }
  return "/";
}
