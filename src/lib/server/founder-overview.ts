// The co-founder view's numbers (14 Dec 2026, Prashant: "do full research on best ux and view for co
// founder view"): growth week against week with a twelve-week trend, fill rate and submissions per
// placement, where applications stand, accounts by stage, project staffing, the team's next steps,
// money for the roles that may see it, and the list of what needs a founder today. The arithmetic is in
// src/lib/founder.ts; this file only asks the database.
import { and, count, countDistinct, eq, gte, inArray, isNotNull, isNull, lt, lte, notInArray, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import { applications, dataRequests, expertDocuments, experts, jobs, partners, payouts, placements, projects, requirements, submissions, teamMembers } from "@/db/schema";
import { COMPANY_STAGES } from "@/lib/constants";
import { addDays, dateIST } from "@/lib/crm/dates";
import { PARKED } from "@/lib/crm/labels";
import { concentration, fillRate, lastTwo, perPlacement, reached, weeklyCounts } from "@/lib/founder";
import { recentActivity } from "./activity";
import { openMessageCount } from "./messages";

const WEEKS = 12;
const WAITING_DAYS = 5;

/** Money per currency, as numbers (no mixing currencies). */
type ByCurrency = { currency: string; amount: number }[];

export async function founderOverview(db: DB, opts: { today: string; money: boolean; now?: Date }) {
  const { today, money } = opts;
  const now = opts.now ?? new Date();
  // Twelve weeks back from the start of today in India.
  const since = new Date(`${addDays(today, -(WEEKS * 7 - 1))}T00:00:00+05:30`);
  const since90 = new Date(`${addDays(today, -89)}T00:00:00+05:30`);
  const waitingSince = new Date(now.getTime() - WAITING_DAYS * 86_400_000);
  const inAWeek = addDays(today, 7);
  const weekEnd = addDays(today, 6);
  const live = notInArray(partners.stage, [...PARKED]);
  const ownerName = sql<string>`coalesce((select coalesce(m.name, m.email) from ${teamMembers} m where m.id = ${partners.ownerTeamMemberId}), nullif(trim(${partners.ownerName}), ''), 'Unassigned')`;

  const [
    apps,
    newExperts,
    signedDocs,
    appsByStage,
    [activePeople],
    openReqs,
    [subs90],
    [placed90],
    partnersByStage,
    activeByPartner,
    overdue,
    [dueToday],
    waiting,
    [waitingCount],
    deadlines,
    [nextActionsLate],
    openMessages,
    closingJobs,
    [deletions],
    team,
    projectRows,
    activity,
  ] = await Promise.all([
    db.select({ at: applications.createdAt }).from(applications).where(gte(applications.createdAt, since)),
    db.select({ at: experts.createdAt }).from(experts).where(gte(experts.createdAt, since)),
    db.select({ at: expertDocuments.signedAt }).from(expertDocuments).where(and(eq(expertDocuments.status, "signed"), gte(expertDocuments.signedAt, since))),
    db.select({ stage: applications.stage, n: count() }).from(applications).groupBy(applications.stage),
    db.select({ n: countDistinct(applications.expertId) }).from(applications).where(eq(applications.stage, "active")),
    db
      .select({
        id: requirements.id,
        title: requirements.title,
        slots: requirements.slots,
        deadline: requirements.deadline,
        partnerName: partners.name,
        filled: sql<number>`(select count(*) from ${submissions} s where s.requirement_id = ${requirements.id} and s.status in ('approved','active'))`.mapWith(Number),
      })
      .from(requirements)
      .innerJoin(partners, eq(partners.id, requirements.partnerId))
      .where(inArray(requirements.status, ["open", "filling"])),
    db.select({ n: count() }).from(submissions).where(gte(submissions.submittedAt, since90)),
    db.select({ n: count() }).from(placements).where(gte(placements.createdAt, since90)),
    db.select({ stage: partners.stage, n: count() }).from(partners).groupBy(partners.stage),
    // Active people per partner, through the project their role belongs to.
    db
      .select({ name: partners.name, n: countDistinct(applications.expertId) })
      .from(applications)
      .innerJoin(jobs, eq(jobs.id, applications.jobId))
      .innerJoin(projects, eq(projects.id, jobs.projectId))
      .innerJoin(partners, eq(partners.id, projects.companyId))
      .where(eq(applications.stage, "active"))
      .groupBy(partners.name),
    db
      .select({ id: partners.id, name: partners.name, nextStep: partners.nextStep, due: partners.nextStepDue, owner: ownerName })
      .from(partners)
      .where(and(live, isNotNull(partners.nextStepDue), lt(partners.nextStepDue, today)))
      .orderBy(partners.nextStepDue, partners.name),
    db.select({ n: count() }).from(partners).where(and(live, eq(partners.nextStepDue, today))),
    db
      .select({ id: submissions.id, expertId: experts.id, expertName: experts.fullName, reqId: requirements.id, reqTitle: requirements.title, partnerName: partners.name, submittedAt: submissions.submittedAt })
      .from(submissions)
      .innerJoin(experts, eq(experts.id, submissions.expertId))
      .innerJoin(requirements, eq(requirements.id, submissions.requirementId))
      .innerJoin(partners, eq(partners.id, requirements.partnerId))
      .where(and(inArray(submissions.status, ["submitted", "partner_review"]), lt(submissions.submittedAt, waitingSince)))
      .orderBy(submissions.submittedAt)
      .limit(3),
    db
      .select({ n: count() })
      .from(submissions)
      .where(and(inArray(submissions.status, ["submitted", "partner_review"]), lt(submissions.submittedAt, waitingSince))),
    db
      .select({
        id: requirements.id,
        title: requirements.title,
        deadline: requirements.deadline,
        slots: requirements.slots,
        partnerName: partners.name,
        filled: sql<number>`(select count(*) from ${submissions} s where s.requirement_id = ${requirements.id} and s.status in ('approved','active'))`.mapWith(Number),
      })
      .from(requirements)
      .innerJoin(partners, eq(partners.id, requirements.partnerId))
      .where(and(inArray(requirements.status, ["open", "filling"]), isNotNull(requirements.deadline), gte(requirements.deadline, today), lte(requirements.deadline, inAWeek)))
      .orderBy(requirements.deadline),
    db
      .select({ n: count() })
      .from(applications)
      .where(and(isNotNull(applications.nextActionDue), lt(applications.nextActionDue, today), notInArray(applications.stage, ["rejected", "ended"]))),
    openMessageCount(db),
    db
      .select({ id: jobs.id, title: jobs.title, closesOn: jobs.closesOn })
      .from(jobs)
      .where(and(eq(jobs.status, "open"), eq(jobs.visibility, "public"), isNotNull(jobs.closesOn), gte(jobs.closesOn, today), lte(jobs.closesOn, inAWeek)))
      .orderBy(jobs.closesOn),
    db.select({ n: count() }).from(dataRequests).where(eq(dataRequests.status, "open")),
    db
      .select({
        owner: ownerName,
        accounts: count(),
        overdue: sql<number>`count(*) filter (where ${partners.nextStepDue} < ${today})`.mapWith(Number),
        dueWeek: sql<number>`count(*) filter (where ${partners.nextStepDue} >= ${today} and ${partners.nextStepDue} <= ${weekEnd})`.mapWith(Number),
      })
      .from(partners)
      .where(live)
      .groupBy(ownerName),
    db
      .select({
        id: projects.id,
        code: projects.code,
        name: projects.name,
        partnerName: partners.name,
        target: projects.targetCount,
        endsOn: projects.endsOn,
        active: sql<number>`(select count(distinct a.expert_id) from ${applications} a join ${jobs} j on j.id = a.job_id where j.project_id = ${projects.id} and a.stage = 'active')`.mapWith(Number),
        signed: sql<number>`(select count(distinct a.expert_id) from ${applications} a join ${jobs} j on j.id = a.job_id where j.project_id = ${projects.id} and a.stage = 'signed')`.mapWith(Number),
        inPipeline: sql<number>`(select count(distinct a.expert_id) from ${applications} a join ${jobs} j on j.id = a.job_id where j.project_id = ${projects.id} and a.stage not in ('rejected','ended','active','signed'))`.mapWith(Number),
      })
      .from(projects)
      .leftJoin(partners, eq(partners.id, projects.companyId))
      .where(eq(projects.status, "active"))
      .orderBy(projects.code),
    recentActivity(db, 8),
  ]);

  const weekly = {
    applicants: weeklyCounts(apps.map((a) => dateIST(a.at)), today, WEEKS),
    profiles: weeklyCounts(newExperts.map((e) => dateIST(e.at)), today, WEEKS),
    signed: weeklyCounts(signedDocs.filter((d) => d.at).map((d) => dateIST(d.at as Date)), today, WEEKS),
  };
  const stageCounts = Object.fromEntries(appsByStage.map((r) => [r.stage, Number(r.n)])) as Record<string, number>;
  const companyStages = COMPANY_STAGES.map((s) => ({ stage: s, n: Number(partnersByStage.find((r) => r.stage === s)?.n ?? 0) }));
  const parked = new Set<string>(PARKED);

  let moneyBlock: { revenue: ByCurrency; earned: ByCurrency; toPay: ByCurrency } | null = null;
  if (money) {
    const [rev, pay] = await Promise.all([
      db
        .select({ currency: placements.currency, revenue: sql<number>`coalesce(sum(${placements.revenue}), 0)`.mapWith(Number), earned: sql<number>`coalesce(sum(${placements.earnedByExpert}), 0)`.mapWith(Number) })
        .from(placements)
        .where(eq(placements.status, "active"))
        .groupBy(placements.currency),
      db
        .select({ currency: payouts.currency, amount: sql<number>`coalesce(sum(${payouts.amount}), 0)`.mapWith(Number) })
        .from(payouts)
        .where(and(inArray(payouts.status, ["upcoming", "processing"]), isNull(payouts.paidOn)))
        .groupBy(payouts.currency),
    ]);
    const nonZero = (rows: ByCurrency) => rows.filter((r) => r.amount > 0).sort((a, b) => b.amount - a.amount);
    moneyBlock = {
      revenue: nonZero(rev.map((r) => ({ currency: r.currency, amount: r.revenue }))),
      earned: nonZero(rev.map((r) => ({ currency: r.currency, amount: r.earned }))),
      toPay: nonZero(pay.map((r) => ({ currency: r.currency, amount: r.amount }))),
    };
  }

  return {
    today,
    growth: {
      applicants: { weekly: weekly.applicants, change: lastTwo(weekly.applicants) },
      profiles: { weekly: weekly.profiles, change: lastTwo(weekly.profiles) },
      signed: { weekly: weekly.signed, change: lastTwo(weekly.signed) },
    },
    activePeople: Number(activePeople?.n ?? 0),
    fill: fillRate(openReqs),
    openRequests: openReqs.length,
    perPlacement: perPlacement(Number(subs90?.n ?? 0), Number(placed90?.n ?? 0)),
    submitted90: Number(subs90?.n ?? 0),
    placed90: Number(placed90?.n ?? 0),
    funnel: reached(stageCounts),
    rejected: stageCounts.rejected ?? 0,
    companies: companyStages,
    inPipeline: companyStages.filter((s) => !parked.has(s.stage)).reduce((n, s) => n + s.n, 0),
    activeClients: companyStages.find((s) => s.stage === "active")?.n ?? 0,
    concentration: concentration(activeByPartner.map((r) => ({ name: r.name, n: Number(r.n) }))),
    attention: {
      overdue: overdue.slice(0, 5),
      overdueCount: overdue.length,
      dueToday: Number(dueToday?.n ?? 0),
      waiting,
      waitingCount: Number(waitingCount?.n ?? 0),
      deadlines: deadlines.filter((d) => d.filled < d.slots),
      nextActionsLate: Number(nextActionsLate?.n ?? 0),
      openMessages,
      closingJobs,
      deletions: Number(deletions?.n ?? 0),
    },
    team: team.map((t) => ({ owner: t.owner, accounts: Number(t.accounts), overdue: t.overdue, dueWeek: t.dueWeek })).sort((a, b) => b.overdue - a.overdue || b.accounts - a.accounts || a.owner.localeCompare(b.owner)),
    projects: projectRows,
    money: moneyBlock,
    activity,
  };
}

export type FounderOverview = Awaited<ReturnType<typeof founderOverview>>;
