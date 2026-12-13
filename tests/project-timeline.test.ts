// A project's Timeline tab (src/lib/server/project-timeline.ts): milestones from bulk actions and
// shared deadlines, the funnel day by day, and one person's history, for any project.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { openTestDb } from "./fixtures/db";
import type { DB } from "@/db/client";
import { activity, applications, documentTemplates, expertActivities, expertDocuments, experts, jobs, projectDocuments, projects } from "@/db/schema";
import { bulkThreshold, findProjectPeople, projectFunnelOverTime, projectMilestones, projectPersonHistory } from "@/lib/server/project-timeline";

let db: DB;
let client: PGlite;
let projectId: string;
let otherProjectId: string;
let people: { id: string; email: string | null }[];
let apps: { id: string; expertId: string }[];
// 14 Dec 2026, 10:00 IST
const NOW = new Date("2026-12-14T04:30:00Z");
const at = (iso: string) => new Date(iso);

beforeAll(async () => {
  ({ db, client } = await openTestDb());
  [{ id: projectId }] = await db.insert(projects).values({ code: "TLINE", name: "Timeline Test Project", kind: "managed", status: "active", startsOn: "2026-12-01", endsOn: "2026-12-20" }).returning({ id: projects.id });
  [{ id: otherProjectId }] = await db.insert(projects).values({ code: "OTHER", name: "Other Project", kind: "managed", status: "active" }).returning({ id: projects.id });
  const [{ id: jobId }] = await db.insert(jobs).values({ slug: "timeline-test-role", title: "Timeline Reviewer", status: "open", projectId, closesOn: "2026-12-18" }).returning({ id: jobs.id });
  const [{ id: otherJob }] = await db.insert(jobs).values({ slug: "other-role", title: "Other Role", status: "open", projectId: otherProjectId }).returning({ id: jobs.id });
  people = await db
    .insert(experts)
    .values(Array.from({ length: 6 }, (_, i) => ({ fullName: `Tara Person ${i + 1}`, email: `tara.${i + 1}@example.org`, country: "India" })))
    .returning({ id: experts.id, email: experts.email });
  apps = await db
    .insert(applications)
    .values(
      people.map((p, i) => ({
        jobId,
        expertId: p.id,
        answers: {},
        stage: i === 5 ? "rejected" : i === 0 ? "active" : "documents",
        createdAt: at(i < 3 ? "2026-12-10T06:00:00Z" : "2026-12-12T06:00:00Z"),
        stageChangedAt: at("2026-12-13T06:00:00Z"),
        nextAction: i < 4 ? "Sign documents" : null,
        nextActionDue: i < 4 ? "2026-12-15" : null,
      })),
    )
    .returning({ id: applications.id, expertId: applications.expertId });
  await db.insert(applications).values({ jobId: otherJob, expertId: people[0].id, answers: {}, createdAt: at("2026-12-05T06:00:00Z") });
  // A bulk email to 4 people on their application (a milestone), one to 2 people (below the bar),
  // and one on the expert only that names the project's role (counts too).
  await db.insert(expertActivities).values([
    ...apps.slice(0, 4).map((a) => ({ expertId: a.expertId, applicationId: a.id, kind: "email", summary: "Final steps email sent", happenedAt: at("2026-12-12T23:00:00Z") })),
    ...apps.slice(0, 2).map((a) => ({ expertId: a.expertId, applicationId: a.id, kind: "email", summary: "Small follow-up", happenedAt: at("2026-12-13T05:00:00Z") })),
    ...apps.slice(0, 3).map((a) => ({ expertId: a.expertId, kind: "note", summary: "Timeline Reviewer: added to Batch 2 pool", happenedAt: at("2026-12-11T05:00:00Z") })),
    { expertId: people[0].id, kind: "note", summary: "Something about another project", happenedAt: at("2026-12-06T05:00:00Z") },
  ]);
  // Required documents: one for everyone (NDA) and the project's own SOW.
  const [{ id: ndaId }] = await db.insert(documentTemplates).values({ title: "Timeline NDA", kind: "nda", body: "NDA", requiredForAll: true, active: true }).returning({ id: documentTemplates.id });
  const [{ id: sowT }] = await db.insert(documentTemplates).values({ title: "Timeline SOW", kind: "agreement", body: "SOW", active: true }).returning({ id: documentTemplates.id });
  const [{ id: pdId }] = await db.insert(projectDocuments).values({ projectId, title: "SOW", templateId: sowT, requiredStage: "documents", createdAt: at("2026-12-01T05:00:00Z") }).returning({ id: projectDocuments.id });
  for (const [i, p] of people.slice(0, 3).entries()) {
    await db.insert(expertDocuments).values({ expertId: p.id, kind: "nda", title: "Timeline NDA", templateId: ndaId, status: "signed", signedAt: at("2026-12-11T05:00:00Z") });
    // Person 3 hasn't signed the SOW: not done.
    if (i < 2) await db.insert(expertDocuments).values({ expertId: p.id, kind: "agreement", title: "SOW", templateId: sowT, projectDocumentId: pdId, status: "signed", signedAt: at("2026-12-13T05:00:00Z"), sentAt: at("2026-12-12T05:00:00Z"), docNumber: `SOW-T-000${i + 1}` });
  }
  await db.insert(activity).values({ entityType: "expert", entityId: people[0].id, actorEmail: "bot", action: "discord.verified", createdAt: at("2026-12-12T08:00:00Z") });
});
afterAll(async () => {
  await client.close();
});

describe("milestones", () => {
  it("lists the project's dates, its role and document, bulk actions with how many they reached, and shared deadlines", async () => {
    const ms = await projectMilestones(db, projectId, NOW);
    const titles = ms.map((m) => m.title);
    expect(titles).toEqual(expect.arrayContaining(["Project starts", "Project ends", "Role added: Timeline Reviewer", "Applications close: Timeline Reviewer", "Document added: SOW", "Final steps email sent", "Timeline Reviewer: added to Batch 2 pool", "Due: Sign documents"]));
    // Below the bar (2 people) and other projects' notes are left out.
    expect(titles).not.toContain("Small follow-up");
    expect(titles).not.toContain("Something about another project");
    const email = ms.find((m) => m.title === "Final steps email sent")!;
    // 23:00 UTC on the 12th is the 13th in India.
    expect(email).toMatchObject({ kind: "email", count: 4, day: "2026-12-13", upcoming: false });
    expect(ms.find((m) => m.title === "Due: Sign documents")).toMatchObject({ kind: "deadline", count: 4, day: "2026-12-15", upcoming: true });
    expect(ms.find((m) => m.title === "Project ends")!.upcoming).toBe(true);
    // Newest first.
    expect(ms.map((m) => m.day)).toEqual([...ms.map((m) => m.day)].sort().reverse());
  });

  it("needs more people on one day as the project grows", () => {
    expect(bulkThreshold(6)).toBe(3);
    expect(bulkThreshold(250)).toBe(5);
    expect(bulkThreshold(5000)).toBe(10);
  });
});

describe("day by day", () => {
  it("counts first applications, people who signed every required document, starts and exits per India day", async () => {
    const f = await projectFunnelOverTime(db, projectId, NOW);
    expect(f.requiredDocuments).toBe(2);
    expect(f.totals).toEqual({ applied: 6, documents: 2, started: 1, left: 1 });
    const day = (d: string) => f.days.find((x) => x.day === d)!;
    expect(day("2026-12-10").applied).toBe(3);
    expect(day("2026-12-12").applied).toBe(3);
    expect(day("2026-12-13")).toMatchObject({ documents: 2, started: 1, left: 1 });
    // Every day from the first application to today, with empty days filled in.
    expect(f.days[0].day).toBe("2026-12-10");
    expect(f.days.at(-1)!.day).toBe("2026-12-14");
    expect(f.days).toHaveLength(5);
  });

  it("is empty for a project with nobody yet", async () => {
    const [{ id }] = await db.insert(projects).values({ code: "EMPTY", name: "Empty", kind: "managed", status: "planned" }).returning({ id: projects.id });
    const f = await projectFunnelOverTime(db, id, NOW);
    expect(f.days).toEqual([]);
    expect(f.totals.applied).toBe(0);
  });
});

describe("one person", () => {
  it("finds people in the project only, and hides the email from roles that can't see contacts", async () => {
    expect((await findProjectPeople(db, projectId, "tara.2", "admin")).map((h) => h.email)).toEqual(["tara.2@example.org"]);
    expect((await findProjectPeople(db, otherProjectId, "tara.2", "admin")).length).toBe(0);
    const masked = await findProjectPeople(db, projectId, "Tara Person 2", "viewer");
    expect(masked[0].email).not.toBe("tara.2@example.org");
    expect(await findProjectPeople(db, projectId, "t", "admin")).toEqual([]);
  });

  it("puts their applications, notes, documents and Discord in order, marking what is about this project", async () => {
    const h = (await projectPersonHistory(db, projectId, people[0].id, "admin"))!;
    const titles = h.events.map((e) => e.title);
    expect(titles).toEqual(expect.arrayContaining(["Applied: Timeline Reviewer", "Applied: Other Role", "Final steps email sent", "Document signed: SOW (SOW-T-0001)", "Document issued: SOW (SOW-T-0001)", "Discord: verified", "Now at Active: Timeline Reviewer"]));
    expect(h.events.find((e) => e.title === "Applied: Other Role")!.inProject).toBe(false);
    expect(h.events.find((e) => e.title === "Something about another project")!.inProject).toBe(false);
    expect(h.events.find((e) => e.title === "Final steps email sent")!.inProject).toBe(true);
    expect(h.events.map((e) => e.at.getTime())).toEqual([...h.events.map((e) => e.at.getTime())].sort((a, b) => a - b));
  });

  it("is null for someone not in the project", async () => {
    const [{ id }] = await db.insert(experts).values({ fullName: "Not Here", email: "not.here@example.org" }).returning({ id: experts.id });
    expect(await projectPersonHistory(db, projectId, id, "admin")).toBeNull();
    expect(await projectPersonHistory(db, projectId, "nope", "admin")).toBeNull();
  });
});
