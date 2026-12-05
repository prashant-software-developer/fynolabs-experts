import { describe, expect, it } from "vitest";
import {
  GA_MEASUREMENT_ID,
  analyticsCookieRemovals,
  consentCookie,
  isLiveHost,
  isTrackedPath,
  readConsent,
} from "@/lib/analytics";
import nextConfig from "../next.config";

describe("Google Analytics rules", () => {
  it("uses the fynolabs.si property", () => {
    expect(GA_MEASUREMENT_ID).toBe("G-6E0XJS33FD");
  });

  it("runs only on the live host", () => {
    expect(isLiveHost("experts.fynolabs.si")).toBe(true);
    expect(isLiveHost("EXPERTS.fynolabs.si")).toBe(true);
    for (const h of ["localhost", "127.0.0.1", "fynolabs-experts.vercel.app", "fynolabs-experts-git-x.vercel.app", "fynolabs.si", "jobs.fynolabs.si"]) {
      expect(isLiveHost(h)).toBe(false);
    }
  });

  it("never tracks the team admin or the API", () => {
    for (const p of ["/admin", "/admin/experts", "/api/me/documents/x", "/_next/data"]) expect(isTrackedPath(p)).toBe(false);
    for (const p of ["/", "/jobs/software-developer", "/join", "/me", "/me/jobs", "/privacy", "/administrator-roles"]) expect(isTrackedPath(p)).toBe(true);
  });

  it("reads the shared choice from the cookie", () => {
    expect(readConsent("")).toBeNull();
    expect(readConsent("fyno_consent=granted")).toBe("granted");
    expect(readConsent("_ga=GA1.1.1; fyno_consent=denied; other=1")).toBe("denied");
    expect(readConsent("fyno_consent=maybe")).toBeNull();
    expect(readConsent("xfyno_consent=granted")).toBeNull();
  });

  it("writes the choice on .fynolabs.si so fynolabs.si sees it too", () => {
    expect(consentCookie("granted", "experts.fynolabs.si")).toBe(
      "fyno_consent=granted; domain=.fynolabs.si; path=/; max-age=31536000; SameSite=Lax; Secure",
    );
    expect(consentCookie(null, "experts.fynolabs.si")).toContain("max-age=0");
    expect(consentCookie("denied", "localhost")).not.toContain("domain=");
  });

  it("removes only Google Analytics cookies after a Decline", () => {
    const out = analyticsCookieRemovals("_ga=1; _ga_6E0XJS33FD=2; _gid=3; hub_session=keep; fyno_consent=denied", "experts.fynolabs.si");
    const names = new Set(out.map((c) => c.split("=")[0]));
    expect(names).toEqual(new Set(["_ga", "_ga_6E0XJS33FD", "_gid"]));
    expect(out.some((c) => c.includes("domain=.fynolabs.si"))).toBe(true);
    expect(out.every((c) => c.includes("max-age=0"))).toBe(true);
  });

  it("lets gtag.js load and send under the site's CSP", async () => {
    const headers = await nextConfig.headers!();
    const csp = headers.flatMap((h) => h.headers).find((h) => h.key === "Content-Security-Policy" && h.value.includes("script-src"))!.value;
    expect(csp).toContain("script-src 'self' 'unsafe-inline' https://www.googletagmanager.com");
    expect(csp).toMatch(/connect-src 'self' https:\/\/\*\.google-analytics\.com https:\/\/\*\.analytics\.google\.com/);
    expect(csp).toContain("frame-ancestors 'none'");
  });
});
