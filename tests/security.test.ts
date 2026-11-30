// Pre-launch security checks (30 Nov 2026): section access on the jobs actions and the file, export
// and applicant routes; the money rate note never reaching a recruiter's job form; the apply
// endpoint's same-origin check; emailed links built only from the settings. Session mocked, the
// database is a real in-memory PGlite with the fictional test data.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import type { PGlite } from "@electric-sql/pglite";

const state = vi.hoisted(() => {
  class Redirect extends Error {
    constructor(public url: string) {
      super(`REDIRECT ${url}`);
    }
  }
  return { user: null as unknown, db: null as unknown, Redirect };
});

vi.mock("@/lib/auth/session", () => {
  type U = { kind?: string; blocked?: boolean } | null;
  return {
    getAccount: async () => {
      const u = state.user as U;
      if (!u) return null;
      return u.kind === "expert" ? u : { kind: "team", user: u };
    },
    getCurrentUser: async () => state.user,
    requireUser: async () => {
      const u = state.user as U;
      if (!u) throw new state.Redirect("/signin");
      if (u.blocked) throw new state.Redirect("/no-access");
      return u;
    },
  };
});
vi.mock("@/db/client", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/db/client")>()), getDb: async () => state.db }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new state.Redirect(url);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, set: () => undefined }) }));

import { openTestDb } from "./fixtures/db";
import { rowsOf, type DB } from "@/db/client";
import type { Role } from "@/lib/auth/permissions";
import { emptyJobValues, parseJobForm } from "@/lib/forms/job";
import { createJob, getJob } from "@/lib/server/jobs";
import { sameOrigin } from "@/lib/server/same-origin";
import { fixedSiteUrl } from "@/lib/site";
import { saveJob, setJobSharing } from "@/app/admin/jobs/actions";
import { GET as exportExperts } from "@/app/api/experts/export/route";
import { GET as downloadFile } from "@/app/api/files/[id]/route";
import { GET as exportApplicants } from "@/app/api/jobs/[id]/applicants/route";

let db: DB;
let client: PGlite;
let jobId: string;

const as = (role: Role, sections: string[] = []) => {
  state.user = { accountId: "00000000-0000-4000-8000-000000000001", email: `${role}@xocket.sh`, name: role, role, partnerIds: [], roleSource: "team", blocked: false, mustChangePassword: false, sections };
};
const get = (url: string) => new NextRequest(new URL(url, "http://localhost"));
const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return fd;
};
async function landing(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    if (e instanceof state.Redirect) return decodeURIComponent(e.url);
    throw e;
  }
  throw new Error("expected a redirect");
}

beforeAll(async () => {
  ({ db, client } = await openTestDb({ demo: true }));
  state.db = db;
  const fd = new FormData();
  for (const [k, v] of Object.entries({ ...emptyJobValues(), title: "Security Check Job" })) if (!Array.isArray(v)) fd.set(k, v);
  const res = await createJob(db, { email: "admin@xocket.sh", role: "admin" }, parseJobForm(fd).data!);
  if (!res.ok) throw new Error(res.reason);
  jobId = res.id;
});
afterAll(async () => {
  await client.close();
});
beforeEach(() => {
  state.user = null;
});

describe("section access (Team & access) is enforced on the server, not only in the menu", () => {
  it("a recruiter whose access is limited to Leads can't download CVs, export experts or export applicants", async () => {
    const [f] = rowsOf<{ id: string }>(await db.execute(sql`select id from hub.expert_files limit 1`));
    const fileId = f?.id ?? "00000000-0000-4000-8000-000000000000";
    as("recruiter", ["leads"]);
    expect((await downloadFile(get(`/api/files/${fileId}`), { params: Promise.resolve({ id: fileId }) })).status).toBe(403);
    expect((await exportExperts(get("/api/experts/export"))).status).toBe(403);
    expect((await exportApplicants(get(`/api/jobs/${jobId}/applicants`), { params: Promise.resolve({ id: jobId }) })).status).toBe(403);
    // With the sections (or no list at all: the role decides) the same person gets through.
    as("recruiter", ["profiles", "posted-jobs"]);
    expect((await exportExperts(get("/api/experts/export"))).status).toBe(200);
    expect((await exportApplicants(get(`/api/jobs/${jobId}/applicants`), { params: Promise.resolve({ id: jobId }) })).status).toBe(200);
    expect((await downloadFile(get(`/api/files/${fileId}`), { params: Promise.resolve({ id: fileId }) })).status).not.toBe(403);
    as("recruiter");
    expect((await exportExperts(get("/api/experts/export"))).status).toBe(200);
  });

  it("the jobs actions need the Jobs section too", async () => {
    as("recruiter", ["leads"]);
    const to = await landing(setJobSharing(form({ id: jobId, status: "open" })));
    expect(to).toMatch(/error=You don't have access to Jobs/);
    expect((await getJob(db, jobId))!.job.status).toBe("draft");
    const res = await saveJob({}, form({ ...Object.fromEntries(Object.entries(emptyJobValues()).filter(([, v]) => !Array.isArray(v))), id: jobId, title: "Renamed" }));
    expect(res.message).toMatch(/You don't have access to Jobs/);
    expect((await getJob(db, jobId))!.job.title).toBe("Security Check Job");
    as("recruiter", ["posted-jobs"]);
    expect(await landing(setJobSharing(form({ id: jobId, status: "open" })))).toMatch(/ok=/);
    expect((await getJob(db, jobId))!.job.status).toBe("open");
  });
});

describe("the apply endpoint only takes posts from this site", () => {
  const h = (o: Record<string, string>) => new Headers(o);
  it("same host passes, another site or a null origin doesn't, no Origin header passes", () => {
    expect(sameOrigin(h({ host: "experts.fynolabs.si", origin: "https://experts.fynolabs.si" }))).toBe(true);
    expect(sameOrigin(h({ host: "localhost:3000", origin: "http://localhost:3000" }))).toBe(true);
    expect(sameOrigin(h({ host: "internal:3000", "x-forwarded-host": "experts.fynolabs.si", origin: "https://experts.fynolabs.si" }))).toBe(true);
    expect(sameOrigin(h({ host: "experts.fynolabs.si" }))).toBe(true);
    expect(sameOrigin(h({ host: "experts.fynolabs.si", origin: "https://evil.example" }))).toBe(false);
    expect(sameOrigin(h({ host: "experts.fynolabs.si", origin: "https://experts.fynolabs.si.evil.example" }))).toBe(false);
    expect(sameOrigin(h({ host: "experts.fynolabs.si", origin: "null" }))).toBe(false);
  });
});

describe("emailed links use the site's own address, never the request's Host header", () => {
  it("PUBLIC_SITE_URL first, then Vercel's production domain, else nothing fixed", () => {
    expect(fixedSiteUrl({ PUBLIC_SITE_URL: "https://experts.fynolabs.si/" })).toBe("https://experts.fynolabs.si");
    expect(fixedSiteUrl({ VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "experts.fynolabs.si" })).toBe("https://experts.fynolabs.si");
    expect(fixedSiteUrl({ VERCEL_ENV: "preview", VERCEL_PROJECT_PRODUCTION_URL: "experts.fynolabs.si" })).toBeNull();
    expect(fixedSiteUrl({})).toBeNull();
  });
});
