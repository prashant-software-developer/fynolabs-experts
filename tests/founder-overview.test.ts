// The co-founder view (14 Dec 2026): the arithmetic in src/lib/founder.ts, then the numbers
// src/lib/server/founder-overview.ts reads from a small, known database.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { openTestDb } from "./fixtures/db";
import type { DB } from "@/db/client";
import { applications, expertDocuments, experts, jobs, partners, placements, projects, requirements, submissions } from "@/db/schema";
import { change, changeLabel, concentration, fillRate, lastTwo, perPlacement, reached, weeklyCounts } from "@/lib/founder";
import { founderOverview } from "@/lib/server/founder-overview";

describe("co-founder arithmetic", () => {
  it("says how a number moved: counts below a base of 10, percentages from 10", () => {
    expect(changeLabel(change(4, 1))).toBe("+3 vs last week");
    expect(changeLabel(change(15, 12))).toBe("+25% vs last week");
    expect(changeLabel(change(8, 20))).toBe("−60% vs last week");
    expect(changeLabel(change(3, 3))).toBe("Same as last week");
    expect(changeLabel(change(2, 0))).toBe("+2 vs last week");
    expect(change(2, 5).dir).toBe("down");
  });

  it("buckets dates into weeks ending today, oldest first", () => {
    const w = weeklyCounts(["2026-12-14", "2026-12-08", "2026-12-07", "2026-12-01", "2026-12-15", "2026-09-01"], "2026-12-14", 3);
    // This week = 8–14 Dec (2), last week = 1–7 Dec (2), the week before (0); the future and the far past are left out.
    expect(w).toEqual([0, 2, 2]);
    expect(lastTwo([1, 2, 5])).toMatchObject({ now: 5, before: 2, dir: "up" });
  });

  it("counts how far applications got: each step everyone at it or past it, rejected only as applied", () => {
    const steps = reached({ new: 3, shortlisted: 2, documents: 1, active: 2, ended: 1, rejected: 4 });
    expect(steps.map((s) => [s.label, s.n])).toEqual([
      ["Applied", 13],
      ["Shortlisted", 6],
      ["Referred", 4],
      ["Selected", 4],
      ["Documents sent", 4],
      ["Signed", 3],
      ["Active", 3],
    ]);
    expect(steps.at(-1)?.share).toBeCloseTo(3 / 13);
    expect(reached({}).at(0)).toMatchObject({ n: 0, share: 0 });
  });

  it("works out fill rate, the biggest partner's share and submissions per placement", () => {
    expect(fillRate([{ slots: 4, filled: 1 }, { slots: 2, filled: 5 }])).toEqual({ filled: 3, slots: 6, pct: 50 });
    expect(fillRate([])).toEqual({ filled: 0, slots: 0, pct: null });
    expect(concentration([{ name: "Beta", n: 3 }, { name: "Acme", n: 1 }])).toEqual({ name: "Beta", n: 3, total: 4, pct: 75 });
    expect(concentration([])).toBeNull();
    expect(perPlacement(7, 2)).toBe(3.5);
    expect(perPlacement(4, 0)).toBeNull();
  });
});

describe("co-founder view numbers", () => {
  let db: DB;
  let client: PGlite;
  const TODAY = "2026-12-14";
  // 14 Dec 2026, 10:00 IST
  const NOW = new Date("2026-12-14T04:30:00Z");
  const at = (iso: string) => new Date(`${iso}T06:00:00Z`);

  beforeAll(async () => {
    ({ db, client } = await openTestDb());
    const [acme, beta, gamma, delta] = await db
      .insert(partners)
      .values([
        { name: "Acme Labs", stage: "talking", nextStep: "Send the pilot terms", nextStepDue: "2026-12-10", ownerName: "Rhea" },
        { name: "Beta Data", stage: "active", nextStep: "Weekly check-in", nextStepDue: TODAY, ownerName: "Rhea" },
        { name: "Gamma Co", stage: "dropped", nextStep: "Old", nextStepDue: "2026-12-01", ownerName: "Rhea" },
        { name: "Delta AI", stage: "pilot", nextStep: "Pilot review", nextStepDue: "2026-12-18" },
      ])
      .returning({ id: partners.id });
    void gamma;
    const people = await db
      .insert(experts)
      .values([
        { fullName: "Asha One", createdAt: at("2026-12-13") },
        { fullName: "Bina Two", createdAt: at("2026-12-11") },
        { fullName: "Chen Three", createdAt: at("2026-12-09") },
        { fullName: "Dev Four", createdAt: at("2026-12-05") },
        { fullName: "Esi Five", createdAt: at("2026-12-02") },
        { fullName: "Femi Six", createdAt: at("2026-10-01") },
      ])
      .returning({ id: experts.id });
    const [r1, r2] = await db
      .insert(requirements)
      .values([
        { partnerId: acme.id, title: "Maths reviewers", slots: 4, status: "open", deadline: "2026-12-17" },
        { partnerId: beta.id, title: "Coding evaluators", slots: 2, status: "filling" },
      ])
      .returning({ id: requirements.id });
    await db.insert(submissions).values([
      { requirementId: r1.id, expertId: people[0].id, status: "approved", submittedAt: at("2026-11-14") },
      { requirementId: r1.id, expertId: people[1].id, status: "submitted", submittedAt: at("2026-12-04") },
      { requirementId: r1.id, expertId: people[2].id, status: "partner_review", submittedAt: at("2026-12-12") },
      { requirementId: r2.id, expertId: people[3].id, status: "active", submittedAt: at("2026-11-14") },
      { requirementId: r2.id, expertId: people[4].id, status: "active", submittedAt: at("2026-11-14") },
    ]);
    await db.insert(placements).values({ partnerId: beta.id, projectName: "Coding evaluators", status: "active", revenue: 1000, earnedByExpert: 600, currency: "USD", createdAt: at("2026-11-24") });
    const [p1] = await db.insert(projects).values({ code: "P900", name: "Coding pilot", kind: "managed", status: "active", companyId: beta.id, targetCount: 10, endsOn: "2027-01-31" }).returning({ id: projects.id });
    const [j1] = await db.insert(jobs).values({ slug: "coding-pilot-role", title: "Coding Evaluator", status: "open", visibility: "public", projectId: p1.id, closesOn: "2026-12-19" }).returning({ id: jobs.id });
    const stages = ["active", "active", "signed", "documents", "rejected", "new"];
    const created = ["2026-12-01", "2026-12-05", "2026-12-06", "2026-12-12", "2026-12-07", "2026-12-13"];
    await db.insert(applications).values(people.map((p, i) => ({ jobId: j1.id, expertId: p.id, answers: {}, stage: stages[i], createdAt: at(created[i]) })));
    await db.insert(expertDocuments).values([
      { expertId: people[0].id, title: "NDA", kind: "nda", status: "signed", signedAt: at("2026-12-13") },
      { expertId: people[1].id, title: "NDA", kind: "nda", status: "signed", signedAt: at("2026-12-10") },
      { expertId: people[2].id, title: "NDA", kind: "nda", status: "signed", signedAt: at("2026-12-03") },
      { expertId: people[3].id, title: "NDA", kind: "nda", status: "sent" },
    ]);
    void delta;
  });

  afterAll(async () => {
    await client.close();
  });

  it("counts this week against last week, and who is active", async () => {
    const o = await founderOverview(db, { today: TODAY, money: false, now: NOW });
    // Applications: this week 12 and 13 Dec; last week 1, 5, 6 and 7 Dec.
    expect(o.growth.applicants.change).toMatchObject({ now: 2, before: 4 });
    expect(o.growth.applicants.weekly).toHaveLength(12);
    expect(o.growth.profiles.change).toMatchObject({ now: 3, before: 2 });
    expect(o.growth.signed.change).toMatchObject({ now: 2, before: 1 });
    expect(o.activePeople).toBe(2);
    expect(o.money).toBeNull();
  });

  it("works out fill, submissions per placement, the pipeline and the biggest partner", async () => {
    const o = await founderOverview(db, { today: TODAY, money: true, now: NOW });
    expect(o.fill).toEqual({ filled: 3, slots: 6, pct: 50 });
    expect(o.openRequests).toBe(2);
    expect(o.perPlacement).toBe(5);
    expect(o.funnel.map((s) => s.n)).toEqual([6, 4, 4, 4, 4, 3, 2]);
    expect(o.rejected).toBe(1);
    expect(o.inPipeline).toBe(3);
    expect(o.activeClients).toBe(1);
    expect(o.concentration).toMatchObject({ name: "Beta Data", pct: 100 });
    expect(o.money?.revenue).toEqual([{ currency: "USD", amount: 1000 }]);
    expect(o.money?.earned).toEqual([{ currency: "USD", amount: 600 }]);
    expect(o.money?.toPay).toEqual([]);
  });

  it("lists what needs a founder: overdue, due today, waiting, deadlines and closing roles", async () => {
    const o = await founderOverview(db, { today: TODAY, money: false, now: NOW });
    const a = o.attention;
    // Gamma is dropped, so its old next step is not counted.
    expect(a.overdueCount).toBe(1);
    expect(a.overdue[0]).toMatchObject({ name: "Acme Labs", owner: "Rhea", due: "2026-12-10" });
    expect(a.dueToday).toBe(1);
    expect(a.waitingCount).toBe(1);
    expect(a.waiting[0]).toMatchObject({ expertName: "Bina Two", partnerName: "Acme Labs" });
    expect(a.deadlines.map((d) => d.title)).toEqual(["Maths reviewers"]);
    expect(a.closingJobs.map((j) => j.title)).toEqual(["Coding Evaluator"]);
    expect(a.openMessages).toBe(0);
  });

  it("gives each owner their accounts and next steps, and each live project its people", async () => {
    const o = await founderOverview(db, { today: TODAY, money: false, now: NOW });
    expect(o.team).toEqual([
      { owner: "Rhea", accounts: 2, overdue: 1, dueWeek: 1 },
      { owner: "Unassigned", accounts: 1, overdue: 0, dueWeek: 1 },
    ]);
    expect(o.projects).toHaveLength(1);
    expect(o.projects[0]).toMatchObject({ code: "P900", partnerName: "Beta Data", target: 10, active: 2, signed: 1, inPipeline: 2 });
  });
});
