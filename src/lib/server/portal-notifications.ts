// Expert portal notifications (3 Dec 2026, Vansh: "need to add notification panel"). Nothing new is
// stored for them: each one is worked out from what already happened to the expert's own records
// (an application moved on, an invitation, a document sent to sign, a payment made, a new role in
// their field). The only thing saved is when they last opened the panel, in experts.attributes
// (notifications_seen_at), so the unread count follows them across devices. Every function takes
// the expert id from the signed-in session.
import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import { expertDocuments, experts, jobInvites, jobs, payouts } from "@/db/schema";
import { fmtDate } from "@/lib/format";
import { toPublicJob } from "@/lib/jobs-public";
import { listPublicJobs } from "./jobs";
import { moneyText } from "./payouts";
import { bucketOf, ownApplications } from "./portal";

export type NotificationKind = "offer" | "application" | "invite" | "document" | "payment" | "job";

export type PortalNotification = {
  key: string;
  kind: NotificationKind;
  /** When it happened (ISO). */
  at: string;
  title: string;
  body?: string;
  href: string;
  unread: boolean;
};

export type PortalNotifications = { items: PortalNotification[]; unread: number };

/** How far back the panel looks, and how many it lists. */
const WINDOW_DAYS = 60;
const NEW_ROLE_DAYS = 14;
const MAX_ITEMS = 25;
const MAX_NEW_ROLES = 3;

const dayStart = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** One application's latest step, in the expert's words (null for a step they made themselves). */
export function applicationEvent(a: { id: string; title: string; stage: string; status: string; statusLabel: string; createdAt: Date; stageChangedAt: Date }): Omit<PortalNotification, "unread"> | null {
  // The stage moved after they applied (a minute's grace: a new row sets both at once).
  if (a.stageChangedAt.getTime() - a.createdAt.getTime() < 60_000) return null;
  if (a.status === "withdrawn") return null;
  const base = { key: `app-${a.id}-${a.stage}`, at: a.stageChangedAt.toISOString() };
  const bucket = bucketOf(a);
  if (bucket === "offer") {
    if (a.stage === "selected") return { ...base, kind: "offer", title: `You've been selected: ${a.title}`, body: "Open the offer to accept it.", href: `/me/offers/${a.id}` };
    if (a.stage === "documents") return { ...base, kind: "offer", title: `Documents ready: ${a.title}`, body: "Sign them to accept the offer.", href: `/me/offers/${a.id}` };
  }
  if (bucket === "project") {
    if (a.stage === "signed") return { ...base, kind: "offer", title: `Offer accepted: ${a.title}`, body: "Your project and its onboarding steps are under Projects.", href: `/me/offers/${a.id}` };
    return { ...base, kind: "offer", title: `Work has started: ${a.title}`, href: `/me/offers/${a.id}` };
  }
  return { ...base, kind: "application", title: `Application update: ${a.title}`, body: a.statusLabel, href: `/me/applications/${a.id}` };
}

/** When the expert last opened the panel. */
export async function notificationsSeenAt(db: DB, expertId: string): Promise<Date | null> {
  const [r] = await db.select({ a: experts.attributes }).from(experts).where(eq(experts.id, expertId)).limit(1);
  const v = (r?.a as { notifications_seen_at?: unknown } | null)?.notifications_seen_at;
  const d = typeof v === "string" ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
}

/** The panel was opened: everything up to now is read. */
export async function markNotificationsSeen(db: DB, expertId: string, now = new Date()) {
  await db
    .update(experts)
    .set({ attributes: sql`jsonb_set(coalesce(${experts.attributes}, '{}'::jsonb), '{notifications_seen_at}', ${JSON.stringify(now.toISOString())}::jsonb)` })
    .where(eq(experts.id, expertId));
}

/** Everything the panel lists, newest first, and how many are unread. */
export async function portalNotifications(db: DB, expertId: string, opts: { now?: Date } = {}): Promise<PortalNotifications> {
  const now = opts.now ?? new Date();
  const since = new Date(now.getTime() - WINDOW_DAYS * 86_400_000);
  const sinceDay = since.toISOString().slice(0, 10);
  const [me, apps, invites, docs, paid, open] = await Promise.all([
    db.select({ a: experts.attributes, domain: experts.domain, joined: experts.portalJoinedAt }).from(experts).where(eq(experts.id, expertId)).limit(1),
    ownApplications(db, expertId),
    db
      .select({ id: jobInvites.id, createdAt: jobInvites.createdAt, title: jobs.title, slug: jobs.slug })
      .from(jobInvites)
      .innerJoin(jobs, eq(jobs.id, jobInvites.jobId))
      .where(and(eq(jobInvites.expertId, expertId), isNull(jobInvites.applicationId), eq(jobs.status, "open"), gte(jobInvites.createdAt, since)))
      .orderBy(desc(jobInvites.createdAt)),
    db
      .select({ id: expertDocuments.id, title: expertDocuments.title, sentAt: expertDocuments.sentAt, createdAt: expertDocuments.createdAt, dueOn: expertDocuments.dueOn })
      .from(expertDocuments)
      .where(and(eq(expertDocuments.expertId, expertId), eq(expertDocuments.status, "sent"), gte(expertDocuments.createdAt, since)))
      .orderBy(desc(expertDocuments.createdAt)),
    db
      .select({ id: payouts.id, amount: payouts.amount, currency: payouts.currency, paidOn: payouts.paidOn, label: payouts.label })
      .from(payouts)
      .where(and(eq(payouts.expertId, expertId), eq(payouts.status, "paid"), gte(payouts.paidOn, sinceDay)))
      .orderBy(desc(payouts.paidOn)),
    listPublicJobs(db),
  ]);
  const raw = (me[0]?.a as { notifications_seen_at?: unknown } | null)?.notifications_seen_at;
  const seenParsed = typeof raw === "string" ? new Date(raw) : null;
  // Never opened: count only what happened since they joined the portal (not their whole history).
  const seen = seenParsed && !Number.isNaN(seenParsed.getTime()) ? seenParsed : (me[0]?.joined ?? null);
  const domain = me[0]?.domain ?? null;

  const out: Omit<PortalNotification, "unread">[] = [];
  for (const a of apps) {
    if (a.stageChangedAt < since) continue;
    const e = applicationEvent(a);
    if (e) out.push(e);
  }
  for (const i of invites) out.push({ key: `invite-${i.id}`, kind: "invite", at: i.createdAt.toISOString(), title: `You're invited to apply: ${i.title}`, body: "We think this role fits your profile.", href: `/me/jobs/${i.slug}` });
  for (const d of docs)
    out.push({ key: `doc-${d.id}`, kind: "document", at: (d.sentAt ?? d.createdAt).toISOString(), title: `New document to sign: ${d.title}`, body: d.dueOn ? `Due by ${fmtDate(d.dueOn)}` : "Read it and sign in the portal.", href: `/me/documents/d-${d.id}` });
  for (const p of paid)
    if (p.paidOn) out.push({ key: `paid-${p.id}`, kind: "payment", at: dayStart(p.paidOn).toISOString(), title: `Payment sent: ${moneyText(p.amount, p.currency, { whole: true })}`, body: p.label ?? undefined, href: "/me/payments" });
  // New roles in their field (any field when the profile has none), not already applied or invited to.
  const skip = new Set([...apps.map((a) => a.slug), ...invites.map((i) => i.slug)]);
  const roleSince = now.getTime() - NEW_ROLE_DAYS * 86_400_000;
  const roles = open
    .map(toPublicJob)
    .filter((j) => !skip.has(j.slug) && Date.parse(j.postedAt) >= roleSince && (!domain || j.domains.includes(domain)))
    .slice(0, MAX_NEW_ROLES);
  for (const j of roles) out.push({ key: `job-${j.slug}`, kind: "job", at: j.postedAt, title: `New role: ${j.title}`, body: [j.domains[0], j.employmentLabel].filter(Boolean).join(" · ") || undefined, href: `/me/jobs/${j.slug}` });

  out.sort((a, b) => b.at.localeCompare(a.at));
  const items = out.slice(0, MAX_ITEMS).map((n) => ({ ...n, unread: !seen || Date.parse(n.at) > seen.getTime() }));
  return { items, unread: items.filter((n) => n.unread).length };
}
