// Form intake (src/lib/server/form-intake.ts, 19 Dec 2026): everyone who answers a client project form
// becomes an expert; interested people get one application on the project's role; nothing is
// overwritten; erased and do-not-contact people are skipped; re-sending the same rows changes nothing.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import type { PGlite } from "@electric-sql/pglite";
import { openTestDb } from "./fixtures/db";
import type { DB } from "@/db/client";
import { applications, experts, jobs, projects } from "@/db/schema";
import { intakeFormRows } from "@/lib/server/form-intake";

let db: DB;
let client: PGlite;
let jobId: string;
const NOW = new Date("2026-12-19T06:00:00Z");

beforeAll(async () => {
  ({ db, client } = await openTestDb());
  const [p] = await db.insert(projects).values({ code: "PDFQA", name: "PDF Annotation QA Reviewer", kind: "managed", status: "active", discord: "P101" }).returning({ id: projects.id });
  [{ id: jobId }] = await db.insert(jobs).values({ slug: "pdf-annotation-qa-reviewer", title: "PDF Annotation QA Reviewer", status: "open", projectId: p.id }).returning({ id: jobs.id });
  await db.insert(experts).values([
    { fullName: "Asha Rao", email: "asha@example.org", country: "India" },
    { fullName: "No Contact", email: "nope@example.org", status: "do_not_contact" },
  ]);
});
afterAll(async () => {
  await client.close();
});

describe("form intake", () => {
  it("adds new people as experts, fills only empty fields, and applies the interested ones to the project's role", async () => {
    const r = await intakeFormRows(
      db,
      {
        form: "PDF QA · Form",
        project: "P101",
        rows: [
          { email: " New.Person@Example.org ", name: "New Person", country: "Kenya", linkedin: "linkedin.com/in/new-person", answers: { "Hours a week": "20 or more" } },
          { email: "asha@example.org", name: "Someone Else", country: "Brazil", linkedin: "https://www.linkedin.com/in/asha" },
          { email: "not.keen@example.org", name: "Not Keen", interested: false },
          { email: "nope@example.org", name: "No Contact" },
          { email: "not-an-email", name: "Bad" },
        ],
      },
      NOW,
    );
    expect(r).toEqual({ created: 2, existing: 1, applied: 2, skipped: 1, invalid: 1, role: "pdf-annotation-qa-reviewer" });
    const [n] = await db.select().from(experts).where(eq(experts.email, "new.person@example.org"));
    expect(n).toMatchObject({ fullName: "New Person", country: "Kenya", status: "applicant", primarySource: "job_form", sourceChannel: "interest_form", sourceDetail: "PDF QA · Form" });
    const [a] = await db.select().from(experts).where(eq(experts.email, "asha@example.org"));
    expect(a).toMatchObject({ fullName: "Asha Rao", country: "India" }); // kept
    expect(a.linkedinUrl).toContain("linkedin.com/in/asha"); // was empty, filled
    const apps = await db.select({ expertId: applications.expertId, stage: applications.stage, answers: applications.answers }).from(applications).where(eq(applications.jobId, jobId));
    expect(apps).toHaveLength(2);
    expect(apps.find((x) => x.expertId === n.id)).toMatchObject({ stage: "new", answers: { "Hours a week": "20 or more" } });
    expect(await db.$count(experts, eq(experts.email, "not.keen@example.org"))).toBe(1); // an expert, without an application
  });

  it("changes nothing when the same rows come again", async () => {
    const before = await db.$count(experts);
    const r = await intakeFormRows(db, { form: "PDF QA · Form", project: "P101", rows: [{ email: "new.person@example.org", name: "New Person" }] }, NOW);
    expect(r).toMatchObject({ created: 0, existing: 1, applied: 0 });
    expect(await db.$count(experts)).toBe(before);
    expect(await db.$count(applications, eq(applications.jobId, jobId))).toBe(2);
  });

  it("still adds the expert when the project has no role in the Hub, or isn't known", async () => {
    const r = await intakeFormRows(db, { form: "TR-EU · Form", project: "TREU", rows: [{ email: "eu@example.org", name: "Eu Person" }] }, NOW);
    expect(r).toMatchObject({ created: 1, applied: 0, role: null });
    expect(await db.$count(experts, sql`lower(${experts.email}) = 'eu@example.org'`)).toBe(1);
  });
});
