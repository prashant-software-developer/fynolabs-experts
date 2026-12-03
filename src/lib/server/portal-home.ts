// Expert portal Home (/me) and the frame around every portal page: the expert's name and avatar,
// what needs their attention, their projects (placements), invitations and applications. Every
// function takes the expert id from the signed-in session (src/lib/auth/expert.ts).
import { and, desc, eq, isNull, or, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import { expertDetails, experts, jobInvites, jobs, partners, placements } from "@/db/schema";
import { partnerNameTerms } from "@/lib/public-copy";
import { logActivity, type Actor } from "./activity";
import { coursesInProgress } from "./learn";
import { completeness, missingSummary, ownCv, ownProfile } from "./portal";
import { documentsToSign } from "./portal-documents";
import { portalNotifications, type PortalNotifications } from "./portal-notifications";

const PORTAL_ACTOR: Actor = { email: "expert-portal", role: "expert" };
const WEEK = 7 * 24 * 3600 * 1000;

export type PortalFrame = {
  name: string;
  avatarUrl: string | null;
  /** The to-do counts the rail shows: Home = its important tasks, Documents = left to sign. */
  attention: { home?: number; documents?: number; profile?: number };
  /** Something on Home is overdue or due within three days: its badge turns red. */
  homeUrgent: boolean;
  notifications: PortalNotifications;
};

/** Name, avatar, the to-do counts the rail shows and the notification panel. */
export async function portalFrame(db: DB, expertId: string): Promise<PortalFrame> {
  const [[e], docs, notifications] = await Promise.all([
    db
      .select({ name: experts.fullName, avatar: expertDetails.avatarFileId })
      .from(experts)
      .leftJoin(expertDetails, eq(expertDetails.expertId, experts.id))
      .where(eq(experts.id, expertId))
      .limit(1),
    documentsToSign(db, expertId),
    portalNotifications(db, expertId),
  ]);
  const tasks = await homeTasks(db, expertId, { docs });
  return {
    name: e?.name ?? "",
    avatarUrl: e?.avatar ? `/api/me/avatar?v=${e.avatar.slice(0, 8)}` : null,
    attention: { home: tasks.length || undefined, documents: docs.length || undefined },
    homeUrgent: tasks.some((t) => dueInfo(t.due)?.urgent),
    notifications,
  };
}

/** A project name as the expert sees it: never the partner's (client's) name. */
export function projectTitleForExpert(projectName: string, partnerName: string | null): string {
  let out = projectName;
  for (const term of partnerNameTerms(partnerName)) out = out.replace(new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"), "");
  out = out.replace(/^[\s\-–—:·|/]+|[\s\-–—:·|/]+$/g, "").replace(/\s{2,}/g, " ").trim();
  return out || "Project";
}

export type HomeTask = { key: string; due: string | null; title: string; body: string; href: string; cta: string; form?: "confirm-availability" };

export type DueLevel = "overdue" | "today" | "soon" | "later";

/** A task's due date in words, and whether it is urgent (overdue, today, or within three days). India's day. */
export function dueInfo(due: string | null, today = todayIndiaIso()): { text: string; level: DueLevel; urgent: boolean } | null {
  if (!due) return null;
  const days = Math.round((Date.parse(`${due}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (days < 0) return { text: `Overdue by ${-days} day${days === -1 ? "" : "s"}`, level: "overdue", urgent: true };
  if (days === 0) return { text: "Due today", level: "today", urgent: true };
  if (days <= 3) return { text: `Due in ${days} day${days === 1 ? "" : "s"}`, level: "soon", urgent: true };
  return { text: `Due in ${days} days`, level: "later", urgent: false };
}

function todayIndiaIso(now = new Date()): string {
  return new Date(now.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}

/** Overdue first, then by due date; tasks without a date keep their order after the dated ones. */
export function sortTasks(tasks: HomeTask[], today = todayIndiaIso()): HomeTask[] {
  const rank = (t: HomeTask) => {
    const d = dueInfo(t.due, today);
    return d ? (d.urgent ? 0 : 1) : 2;
  };
  return tasks
    .map((t, i) => ({ t, i }))
    .sort((a, b) => rank(a.t) - rank(b.t) || (a.t.due && b.t.due ? a.t.due.localeCompare(b.t.due) : 0) || a.i - b.i)
    .map((x) => x.t);
}

/** What needs the expert (Home's "Important tasks", and the count on Home in the rail), most urgent first. */
export async function homeTasks(db: DB, expertId: string, pre: { docs?: Awaited<ReturnType<typeof documentsToSign>> } = {}): Promise<HomeTask[]> {
  const now = Date.now();
  const [profile, cv, docs, learning, details] = await Promise.all([
    ownProfile(db, expertId),
    ownCv(db, expertId),
    pre.docs ?? documentsToSign(db, expertId),
    coursesInProgress(db, expertId),
    db.select({ confirmed: expertDetails.availabilityConfirmedAt, looking: expertDetails.lookingForWork }).from(expertDetails).where(eq(expertDetails.expertId, expertId)).limit(1),
  ]);
  const score = profile ? completeness(profile, Boolean(cv)) : null;
  const tasks: HomeTask[] = [];
  for (const d of docs)
    tasks.push({ key: `doc-${d.ref}`, due: d.dueOn, title: `Sign${d.replaces ? " the new version" : ""}: ${d.title}`, body: d.replaces ? "We've updated it since you signed. Read the new version and sign it in the portal." : "Read it and sign in the portal. It takes a minute.", href: `/me/documents/${d.ref}`, cta: d.replaces ? "Sign new version" : "Review and sign" });
  if (score && score.percent < 100)
    tasks.push({ key: "profile", due: null, title: "Complete your profile", body: `${score.percent}% done. Still missing: ${missingSummary(score.missing)}.`, href: "/me/profile", cta: "Complete profile" });
  const det = details[0];
  const looking = det?.looking ?? true;
  // Only once they have given their hours (a new profile asks for them under "Complete your profile").
  if (looking && profile?.hoursPerWeek != null && (!det?.confirmed || now - det.confirmed.getTime() > WEEK))
    tasks.push({ key: "checkin", due: null, title: "Weekly availability check-in", body: "Confirm your hours are still right, so we match you to projects you can take.", href: "/me/profile?tab=availability", cta: "Confirm", form: "confirm-availability" });
  for (const c of learning.slice(0, 2)) tasks.push({ key: `learn-${c.slug}`, due: null, title: `Continue: ${c.title}`, body: `${c.done} of ${c.total} done.`, href: `/me/learn/${c.slug}`, cta: "Continue" });
  return sortTasks(tasks);
}

/** Everything Home shows. */
export async function homeData(db: DB, expertId: string) {
  const [profile, tasks, projectRows, inviteRows] = await Promise.all([
    ownProfile(db, expertId),
    homeTasks(db, expertId),
    db
      .select({
        id: placements.id,
        projectName: placements.projectName,
        partnerName: partners.name,
        basis: placements.basis,
        rate: placements.rateToExpert,
        currency: placements.currency,
        status: placements.status,
        startDate: placements.startDate,
        endDate: placements.endDate,
        updatedAt: placements.updatedAt,
      })
      .from(placements)
      .leftJoin(partners, eq(partners.id, placements.partnerId))
      .where(eq(placements.expertId, expertId))
      .orderBy(desc(placements.updatedAt)),
    db
      .select({ id: jobInvites.id, createdAt: jobInvites.createdAt, expiresAt: jobInvites.expiresAt, title: jobs.title, slug: jobs.slug, closesOn: jobs.closesOn })
      .from(jobInvites)
      .innerJoin(jobs, eq(jobs.id, jobInvites.jobId))
      .where(and(eq(jobInvites.expertId, expertId), isNull(jobInvites.applicationId), eq(jobs.status, "open"), or(isNull(jobInvites.expiresAt), sql`${jobInvites.expiresAt} > now()`)))
      .orderBy(desc(jobInvites.createdAt)),
  ]);
  // Only what the expert may see: the partner's name and the raw project name (which may contain it)
  // stay on the server, so no page can pass them on to the browser by mistake.
  const projects = projectRows.map(({ partnerName, projectName, ...p }) => ({ ...p, title: projectTitleForExpert(projectName, partnerName) }));
  return {
    firstName: (profile?.fullName ?? "").split(/\s+/)[0] || "there",
    tasks,
    current: projects.filter((p) => p.status !== "ended"),
    past: projects.filter((p) => p.status === "ended"),
    invites: inviteRows,
  };
}

/** Weekly check-in: the expert confirms their availability is still right. */
export async function confirmAvailability(db: DB, expertId: string) {
  const now = new Date();
  await db.insert(expertDetails).values({ expertId, availabilityConfirmedAt: now, updatedBy: "expert-portal", updatedAt: now }).onConflictDoUpdate({ target: expertDetails.expertId, set: { availabilityConfirmedAt: now, updatedBy: "expert-portal", updatedAt: now } });
  await logActivity(db, { entityType: "expert", entityId: expertId, actor: PORTAL_ACTOR, action: "availability_confirmed" });
}
