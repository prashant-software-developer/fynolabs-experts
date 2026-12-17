// Accepting an offer and onboarding (src/lib/server/onboarding.ts, 17 Dec 2026): signing the last
// document of an offer moves it to Signed; a role reaching Signed gets its project (made from the role
// when it has none); the project holds the onboarding set-up and each person's steps; the expert sees
// their own steps, never the partner, pay or notes.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import type { PGlite } from "@electric-sql/pglite";
import { openTestDb } from "./fixtures/db";
import type { DB } from "@/db/client";
import { applications, experts, jobs, partners, projects } from "@/db/schema";
import { setPipelineStage } from "@/lib/server/pipelines";
import { bucketOf } from "@/lib/server/portal";
import { saveDocuments } from "@/lib/server/projects";
import { documentForExpert, saveTemplate, signDocument } from "@/lib/server/portal-documents";
import {
  DEFAULT_MIDDLE_STEPS,
  FIRST_STEP,
  LAST_STEP,
  codeFromTitle,
  markOnboardingStep,
  onboardingPeople,
  onboardingProgress,
  onboardingSetup,
  ownOnboarding,
  saveOnboardingSetup,
  stepsFromText,
  stepsToText,
} from "@/lib/server/onboarding";

let db: DB;
let client: PGlite;
const TEAM = { email: "rhea.recruiter@example.com", role: "admin" };
const NOW = new Date("2026-12-17T06:30:00Z");

beforeAll(async () => {
  ({ db, client } = await openTestDb());
});
afterAll(async () => {
  await client.close();
});

describe("the pieces", () => {
  it("makes a short code from a role's title", () => {
    expect(codeFromTitle("PDF Annotation QA Reviewer")).toBe("PDFAQAR");
    expect(codeFromTitle("AI Data Task Evaluator (AI Training)")).toBe("AIDTE");
    expect(codeFromTitle("Customer Service Agent US English (Voice)")).toBe("CSAUSE");
    expect(codeFromTitle("x")).toMatch(/^[A-Z]{1,6}$/);
  });

  it("reads the steps one per line, with hints, and writes them back", () => {
    const steps = stepsFromText("Welcome call | 15 minutes on Zoom\n\nPlatform invite — check your email\nDocuments signed\nWelcome call");
    expect(steps.map((s) => [s.key, s.label, s.hint])).toEqual([
      ["welcome_call", "Welcome call", "15 minutes on Zoom"],
      ["platform_invite", "Platform invite", "check your email"],
      ["documents_signed", "Documents signed", null],
      ["welcome_call_2", "Welcome call", null],
    ]);
    expect(stepsFromText(stepsToText(steps)).map((s) => s.label)).toEqual(steps.map((s) => s.label));
  });

  it("uses the default steps until the project has its own, always between the two fixed ones", () => {
    const s = onboardingSetup({});
    expect(s.saved).toBe(false);
    expect(s.steps).toEqual([FIRST_STEP, ...DEFAULT_MIDDLE_STEPS, LAST_STEP]);
    const own = onboardingSetup({ onboarding: { steps: [{ key: "x", label: "X" }, { key: "active", label: "sneaky" }], startDate: "2027-01-05", lead: "Riya" } });
    expect(own.steps.map((x) => x.key)).toEqual(["docs_signed", "x", "active"]);
    expect(own).toMatchObject({ saved: true, startDate: "2027-01-05", lead: "Riya" });
  });

  it("counts Documents signed from Signed on, and the last step from Active on", () => {
    const steps = onboardingSetup({}).steps;
    const signed = onboardingProgress(steps, { onboarding: { invited: "2026-12-18" } }, "signed", NOW);
    expect(signed.steps.filter((s) => s.doneOn).map((s) => s.key)).toEqual(["docs_signed", "invited"]);
    expect(signed.next?.key).toBe("welcome");
    expect(onboardingProgress(steps, {}, "documents", NOW).done).toBe(0);
    const active = onboardingProgress(steps, {}, "active", NOW);
    expect(active.steps.at(-1)?.doneOn).toBe("2026-12-17");
  });

  it("puts accepted offers under Projects", () => {
    expect(bucketOf({ stage: "selected", status: "x" })).toBe("offer");
    expect(bucketOf({ stage: "documents", status: "x" })).toBe("offer");
    expect(bucketOf({ stage: "signed", status: "x" })).toBe("project");
    expect(bucketOf({ stage: "active", status: "x" })).toBe("project");
  });
});

describe("a role with no project", () => {
  let jobId: string;
  let partnerId: string;
  let apps: string[];

  beforeAll(async () => {
    [{ id: partnerId }] = await db.insert(partners).values({ name: "Acme Data" }).returning({ id: partners.id });
    [{ id: jobId }] = await db.insert(jobs).values({ slug: "ai-data-task-evaluator", title: "AI Data Task Evaluator (AI Training)", status: "open", partnerId }).returning({ id: jobs.id });
    // A project with the same code already exists, so the new one takes the next free code.
    await db.insert(projects).values({ code: "AIDTE", name: "Someone else's", kind: "managed", status: "active" });
    const people = await db
      .insert(experts)
      .values([
        { fullName: "Kiran Das", email: "kiran.das@example.org" },
        { fullName: "Lata Iyer", email: "lata.iyer@example.org" },
      ])
      .returning({ id: experts.id });
    const rows = await db.insert(applications).values(people.map((p) => ({ jobId, expertId: p.id, answers: {}, stage: "documents" }))).returning({ id: applications.id });
    apps = rows.map((r) => r.id);
  });

  it("gets one when the first offer is accepted, named after the role, with its partner, and the role is linked", async () => {
    expect(await setPipelineStage(db, TEAM, apps[0], { stage: "signed" })).toMatchObject({ ok: true, changed: true });
    const [job] = await db.select({ projectId: jobs.projectId }).from(jobs).where(eq(jobs.id, jobId));
    expect(job.projectId).toBeTruthy();
    const [p] = await db.select().from(projects).where(eq(projects.id, job.projectId!));
    expect(p).toMatchObject({ code: "AIDTE2", name: "AI Data Task Evaluator", status: "active", kind: "managed", companyId: partnerId });
    expect(onboardingSetup(p.rules).saved).toBe(false); // the team sees "Not set yet"
    const [a] = await db.select({ screening: applications.screening }).from(applications).where(eq(applications.id, apps[0]));
    expect((a.screening as { onboarding?: Record<string, string> }).onboarding?.docs_signed).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // The second acceptance reuses it.
    await setPipelineStage(db, TEAM, apps[1], { stage: "signed" });
    expect(await db.$count(projects, eq(projects.name, "AI Data Task Evaluator"))).toBe(1);
    expect((await onboardingPeople(db, p.id, onboardingSetup(p.rules).steps)).map((x) => x.name).sort()).toEqual(["Kiran Das", "Lata Iyer"]);
  });

  it("keeps the onboarding set-up free of the partner's name and pay, and shows it to the expert", async () => {
    const [job] = await db.select({ projectId: jobs.projectId }).from(jobs).where(eq(jobs.id, jobId));
    const id = job.projectId!;
    expect(await saveOnboardingSetup(db, TEAM, id, { welcome: "You'll work on Acme Data's queue." })).toMatchObject({ ok: false, reason: expect.stringMatching(/names the partner/) });
    expect(await saveOnboardingSetup(db, TEAM, id, { welcome: "Paid $20 per hour." })).toMatchObject({ ok: false });
    expect(await saveOnboardingSetup(db, TEAM, id, { channelUrl: "javascript:alert(1)" })).toMatchObject({ ok: false });
    expect(await saveOnboardingSetup(db, TEAM, id, { guidelinesUrl: "https://example.org/acme-data-guide" })).toMatchObject({ ok: false });
    expect(
      await saveOnboardingSetup(db, TEAM, id, {
        startDate: "2027-01-05",
        lead: "Riya Sharma",
        channelUrl: "discord.gg/abc",
        guidelinesUrl: "https://example.org/guide",
        welcome: "First week: a short assessment, then live tasks.",
        steps: "Welcome email | with the channel link\nPlatform invite\nAssessment",
      }),
    ).toEqual({ ok: true });
    const [kiran] = await db.select({ id: experts.id }).from(experts).where(eq(experts.email, "kiran.das@example.org"));
    const mine = await ownOnboarding(db, kiran.id, apps[0]);
    expect(mine).toMatchObject({ startDate: "2027-01-05", lead: "Riya Sharma", channelUrl: "https://discord.gg/abc", guidelinesUrl: "https://example.org/guide" });
    expect(mine!.progress.steps.map((s) => s.label)).toEqual(["Documents signed", "Welcome email", "Platform invite", "Assessment", "Working on the project"]);
    expect(mine!.progress.next?.label).toBe("Welcome email");
    expect(JSON.stringify(mine)).not.toContain("Acme");
    // The raw rules on the Details tab bypass the checks; the expert still never reads the partner's name.
    const [row] = await db.select({ rules: projects.rules }).from(projects).where(eq(projects.id, id));
    await db.update(projects).set({ rules: { ...row.rules, onboarding: { ...(row.rules.onboarding as object), welcome: "Acme Data runs the queue." } } }).where(eq(projects.id, id));
    expect((await ownOnboarding(db, kiran.id, apps[0]))?.welcome).toBeNull();
    await db.update(projects).set({ rules: row.rules }).where(eq(projects.id, id));
    // Someone else's application is not theirs to see.
    expect(await ownOnboarding(db, kiran.id, apps[1])).toBeNull();
  });

  it("lets the team tick a step for several people; the last step makes them Active", async () => {
    const [job] = await db.select({ projectId: jobs.projectId }).from(jobs).where(eq(jobs.id, jobId));
    const id = job.projectId!;
    expect(await markOnboardingStep(db, TEAM, id, { applicationIds: apps, step: "nope", done: true })).toMatchObject({ ok: false });
    expect(await markOnboardingStep(db, TEAM, "not-an-id", { applicationIds: apps, step: "welcome_email", done: true })).toMatchObject({ ok: false, reason: expect.stringMatching(/no longer exists/) });
    expect(await markOnboardingStep(db, TEAM, id, { applicationIds: apps, step: "docs_signed", done: false })).toMatchObject({ ok: false, reason: expect.stringMatching(/stage/) });
    expect(await markOnboardingStep(db, TEAM, id, { applicationIds: apps, step: "welcome_email", done: true, date: "2026-12-18" })).toEqual({ ok: true, n: 2 });
    const people = await onboardingPeople(db, id, onboardingSetup((await db.select().from(projects).where(eq(projects.id, id)))[0].rules).steps);
    expect(people.every((x) => x.progress.steps[1].doneOn === "2026-12-18")).toBe(true);
    expect(await markOnboardingStep(db, TEAM, id, { applicationIds: [apps[1]], step: "welcome_email", done: false })).toEqual({ ok: true, n: 1 });
    expect(await markOnboardingStep(db, TEAM, id, { applicationIds: [apps[0]], step: "active", done: true, date: "2026-12-20" })).toEqual({ ok: true, n: 1 });
    const [a] = await db.select({ stage: applications.stage, startedOn: applications.startedOn }).from(applications).where(eq(applications.id, apps[0]));
    expect(a).toEqual({ stage: "active", startedOn: "2026-12-20" });
    const [b] = await db.select({ screening: applications.screening }).from(applications).where(eq(applications.id, apps[1]));
    expect((b.screening as { onboarding: Record<string, string> }).onboarding.welcome_email).toBeUndefined();
  });
});

describe("accepting in the portal", () => {
  let jobId: string;
  let projectId: string;
  let mira: string;
  let appId: string;
  let ndaId: string;

  beforeAll(async () => {
    const nda = await saveTemplate(db, TEAM, { title: "Onboarding NDA", kind: "nda", body: "# NDA\n☐ I agree.", requiredForAll: true, active: true, position: 0 });
    const sow = await saveTemplate(db, TEAM, { title: "SOW: Voice", kind: "agreement", body: "# SOW\n☐ I accept.", requiredForAll: false, active: true, position: 5 });
    if (!nda.ok || !sow.ok) throw new Error("templates");
    ndaId = nda.id;
    [{ id: projectId }] = await db.insert(projects).values({ code: "VOICE", name: "Voice Support", kind: "managed", status: "active" }).returning({ id: projects.id });
    [{ id: jobId }] = await db.insert(jobs).values({ slug: "voice-support", title: "Voice Support Agent", status: "open", projectId }).returning({ id: jobs.id });
    expect(await saveDocuments(db, projectId, [{ id: null, title: "SOW", kind: "agreement", requiredStage: "documents", expiresAfterDays: null, templateId: sow.id, fields: "" }], TEAM)).toMatchObject({ ok: true });
    [{ id: mira }] = await db.insert(experts).values({ fullName: "Mira Sen", email: "mira.sen@example.org", country: "India" }).returning({ id: experts.id });
    [{ id: appId }] = await db.insert(applications).values({ jobId, expertId: mira, answers: {}, stage: "documents" }).returning({ id: applications.id });
  });

  it("stays an offer after the NDA alone, and moves to Signed once the project's agreement is signed too", async () => {
    expect(await signDocument(db, mira, `t-${ndaId}`, { name: "Mira Sen", ticked: [0], consent: true }, NOW)).toMatchObject({ ok: true });
    let [a] = await db.select({ stage: applications.stage }).from(applications).where(eq(applications.id, appId));
    expect(a.stage).toBe("documents");
    const pdRef = (await documentForExpert(db, mira, `p-${(await db.query.projectDocuments.findFirst({ where: (t, { eq: e }) => e(t.projectId, projectId) }))!.id}`)) as { redirect: string };
    expect(await signDocument(db, mira, pdRef.redirect, { name: "Mira Sen", ticked: [0], consent: true }, NOW)).toMatchObject({ ok: true });
    [a] = await db.select({ stage: applications.stage }).from(applications).where(and(eq(applications.id, appId)));
    expect(a.stage).toBe("signed");
    const mine = await ownOnboarding(db, mira, appId);
    expect(mine?.progress.steps[0]).toMatchObject({ key: "docs_signed", doneOn: expect.stringMatching(/^\d{4}-/) });
    expect(mine?.progress.next?.key).toBe("welcome");
  });
});

describe("two roles with the same initials", () => {
  it("each get their own project with its own code, never each other's", async () => {
    const made = await db
      .insert(jobs)
      .values([
        { slug: "data-scientist-a", title: "Data Scientist", status: "open" },
        { slug: "design-systems-b", title: "Design Systems", status: "open" },
      ])
      .returning({ id: jobs.id });
    const [ex] = await db.insert(experts).values({ fullName: "Noor Ali", email: "noor.ali@example.org" }).returning({ id: experts.id });
    const apps = await db.insert(applications).values(made.map((j) => ({ jobId: j.id, expertId: ex.id, answers: {}, stage: "selected" }))).returning({ id: applications.id });
    await Promise.all(apps.map((a) => setPipelineStage(db, TEAM, a.id, { stage: "signed" })));
    const [a] = await db.select({ projectId: jobs.projectId }).from(jobs).where(eq(jobs.slug, "data-scientist-a"));
    const [b] = await db.select({ projectId: jobs.projectId }).from(jobs).where(eq(jobs.slug, "design-systems-b"));
    expect(a.projectId).toBeTruthy();
    expect(b.projectId).toBeTruthy();
    expect(a.projectId).not.toBe(b.projectId);
    expect(await db.$count(projects, eq(projects.name, "Data Scientist"))).toBe(1);
  });
});

