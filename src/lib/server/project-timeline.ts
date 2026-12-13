// A project's timeline (14 Dec 2026, Prashant: "timeline on the Expert Hub, generalised for all"):
// the same three views for every project, worked out from what the hub already records, so no
// project needs its own setup.
//   1. Milestones: the project's own dates, its roles and documents, and every bulk action on its
//      people (an email, a stage move or a note logged for many of them on one day), plus dates
//      that many of them have as their next action (deadlines).
//   2. Day by day: people who applied, finished their documents, started and left, per day.
//   3. One person: everything that happened to one expert in the project, in order.
// Days are India time, like the rest of the CRM.
import { sql } from "drizzle-orm";
import { rowsOf, type DB } from "@/db/client";
import { canSeeContact, maskEmail, type Role } from "@/lib/auth/permissions";
import { PIPELINE_STAGE_LABELS, type PipelineStage } from "@/lib/constants";
import { addDays, dayRange, todayIST } from "@/lib/crm/dates";
import { isUuid } from "./experts";

const IST = "Asia/Kolkata";
const dayOf = (col: ReturnType<typeof sql>) => sql`to_char((${col}) at time zone ${IST}, 'YYYY-MM-DD')`;
const asDate = (v: unknown): Date | null => (v == null ? null : v instanceof Date ? v : new Date(String(v)));
const asNum = (v: unknown) => Number(v ?? 0);

/** How many people one action must reach on one day to count as a project milestone. */
export function bulkThreshold(people: number): number {
  return Math.max(3, Math.min(10, Math.ceil(people * 0.02)));
}

// ---------- 1. Milestones ----------

export type MilestoneKind = "project" | "role" | "document" | "email" | "stage" | "note" | "deadline";
export type Milestone = {
  key: string;
  day: string;
  /** First and last time on that day (bulk actions), or null for a date with no time. */
  from: Date | null;
  to: Date | null;
  kind: MilestoneKind;
  title: string;
  /** People it reached (bulk actions and deadlines). */
  count: number | null;
  upcoming: boolean;
};

const KIND_OF: Record<string, MilestoneKind> = { email: "email", stage: "stage", note: "note", document: "document", referral: "note", call: "note", meeting: "note" };

export async function projectMilestones(db: DB, projectId: string, now: Date = new Date()): Promise<Milestone[]> {
  if (!isUuid(projectId)) return [];
  const today = todayIST(now);
  const [projRows, peopleRows] = await Promise.all([
    db.execute(sql`
      select 'project' as kind, 'Project created' as title, ${dayOf(sql`p.created_at`)} as day, p.created_at as at from hub.projects p where p.id = ${projectId}
      union all select 'project', 'Project starts', p.starts_on::text, null from hub.projects p where p.id = ${projectId} and p.starts_on is not null
      union all select 'project', 'Project ends', p.ends_on::text, null from hub.projects p where p.id = ${projectId} and p.ends_on is not null
      union all select 'role', 'Role added: ' || j.title, ${dayOf(sql`j.created_at`)}, j.created_at from hub.jobs j where j.project_id = ${projectId}
      union all select 'deadline', 'Applications close: ' || j.title, j.closes_on::text, null from hub.jobs j where j.project_id = ${projectId} and j.closes_on is not null
      union all select 'document', 'Document added: ' || pd.title, ${dayOf(sql`pd.created_at`)}, pd.created_at from hub.project_documents pd where pd.project_id = ${projectId}`),
    db.execute(sql`select count(distinct a.expert_id) as n from hub.applications a join hub.jobs j on j.id = a.job_id where j.project_id = ${projectId}`),
  ]);
  const people = asNum(rowsOf<{ n: unknown }>(peopleRows)[0]?.n);
  const min = bulkThreshold(people);
  const [bulkRows, dueRows] = await Promise.all([
    // An action logged for many of the project's people on one day: on their application in the
    // project, or on the expert when its text names one of the project's roles or the project.
    db.execute(sql`
      with apps as (
        select a.id, a.expert_id from hub.applications a join hub.jobs j on j.id = a.job_id where j.project_id = ${projectId}
      ), names as (
        select lower(j.title) as t from hub.jobs j where j.project_id = ${projectId}
        union select lower(p.name) from hub.projects p where p.id = ${projectId}
        union select lower(p.code) from hub.projects p where p.id = ${projectId} and length(p.code) >= 4
      )
      select x.kind, x.summary as title, ${dayOf(sql`x.happened_at`)} as day,
             min(x.happened_at) as "from", max(x.happened_at) as "to", count(distinct x.expert_id) as n
      from hub.expert_activities x
      where x.kind not in ('application', 'consent')
        and (x.application_id in (select id from apps)
          or (x.application_id is null and x.expert_id in (select expert_id from apps)
              and exists (select 1 from names where position(names.t in lower(x.summary)) > 0)))
      group by 1, 2, 3
      having count(distinct x.expert_id) >= ${min}`),
    // A next action that many people share on the same date (a deadline everyone was given).
    db.execute(sql`
      select a.next_action as title, a.next_action_due::text as day, count(distinct a.expert_id) as n
      from hub.applications a join hub.jobs j on j.id = a.job_id
      where j.project_id = ${projectId} and a.next_action_due is not null and a.stage not in ('rejected', 'ended')
      group by 1, 2
      having count(distinct a.expert_id) >= ${min}`),
  ]);
  const out: Milestone[] = [];
  for (const r of rowsOf<{ kind: string; title: string; day: string; at: unknown }>(projRows)) {
    const at = asDate(r.at);
    out.push({ key: `${r.kind}:${r.title}:${r.day}`, day: r.day, from: at, to: at, kind: r.kind as MilestoneKind, title: r.title, count: null, upcoming: r.day > today });
  }
  for (const r of rowsOf<{ kind: string; title: string; day: string; from: unknown; to: unknown; n: unknown }>(bulkRows)) {
    out.push({ key: `bulk:${r.title}:${r.day}`, day: r.day, from: asDate(r.from), to: asDate(r.to), kind: KIND_OF[r.kind] ?? "note", title: r.title, count: asNum(r.n), upcoming: r.day > today });
  }
  for (const r of rowsOf<{ title: string | null; day: string; n: unknown }>(dueRows)) {
    out.push({ key: `due:${r.title}:${r.day}`, day: r.day, from: null, to: null, kind: "deadline", title: r.title ? `Due: ${r.title}` : "Next action due", count: asNum(r.n), upcoming: r.day >= today });
  }
  // Newest first; on one day, the latest time first, and dates without a time after the timed ones.
  return out.sort((a, b) => (a.day !== b.day ? (a.day < b.day ? 1 : -1) : (b.to?.getTime() ?? -1) - (a.to?.getTime() ?? -1)));
}

// ---------- 2. Day by day ----------

export type FunnelDay = { day: string; applied: number; documents: number; started: number; left: number };
export type FunnelOverTime = {
  days: FunnelDay[];
  totals: { applied: number; documents: number; started: number; left: number };
  /** Documents every person in the project must sign (required for all, plus the project's own). */
  requiredDocuments: number;
};

/**
 * Per day: applications (the first one per person), people who signed the last of the required
 * documents, people who started (started on, or moved to Active), and people who left (rejected,
 * withdrew or ended). Shows the last `maxDays` days up to today.
 */
export async function projectFunnelOverTime(db: DB, projectId: string, now: Date = new Date(), maxDays = 60): Promise<FunnelOverTime> {
  const empty: FunnelOverTime = { days: [], totals: { applied: 0, documents: 0, started: 0, left: 0 }, requiredDocuments: 0 };
  if (!isUuid(projectId)) return empty;
  const rows = rowsOf<{ what: string; day: string; n: unknown }>(
    await db.execute(sql`
      with apps as (
        select a.* from hub.applications a join hub.jobs j on j.id = a.job_id where j.project_id = ${projectId}
      ), firsts as (
        select expert_id, min(created_at) as at from apps group by 1
      ), req as (
        select 't:' || t.id::text as key from hub.document_templates t where t.required_for_all and t.active
        union all select 'p:' || pd.id::text from hub.project_documents pd where pd.project_id = ${projectId}
      ), signed as (
        select d.expert_id,
               case when d.project_document_id is not null then 'p:' || d.project_document_id::text else 't:' || d.template_id::text end as key,
               min(d.signed_at) as at
        from hub.expert_documents d
        where d.status = 'signed' and d.signed_at is not null and d.expert_id in (select expert_id from firsts)
        group by 1, 2
      ), done as (
        select s.expert_id, max(s.at) as at from signed s
        where s.key in (select key from req)
        group by 1
        having count(distinct s.key) = (select count(*) from req) and (select count(*) from req) > 0
      )
      select 'applied' as what, ${dayOf(sql`at`)} as day, count(*) as n from firsts group by 2
      union all select 'documents', ${dayOf(sql`at`)}, count(*) from done group by 2
      union all select 'started', coalesce(started_on::text, ${dayOf(sql`stage_changed_at`)}), count(distinct expert_id) from apps
        where started_on is not null or stage = 'active' group by 2
      union all select 'left', ${dayOf(sql`stage_changed_at`)}, count(distinct expert_id) from apps
        where stage in ('rejected', 'ended') or status = 'withdrawn' group by 2
      union all select 'required', '', count(*) from req`),
  );
  const out: FunnelOverTime = { ...empty, totals: { ...empty.totals } };
  const byDay = new Map<string, FunnelDay>();
  let first: string | null = null;
  for (const r of rows) {
    if (r.what === "required") {
      out.requiredDocuments = asNum(r.n);
      continue;
    }
    const k = r.what as keyof FunnelOverTime["totals"];
    if (!(k in out.totals) || !r.day) continue;
    out.totals[k] += asNum(r.n);
    const d = byDay.get(r.day) ?? { day: r.day, applied: 0, documents: 0, started: 0, left: 0 };
    d[k] += asNum(r.n);
    byDay.set(r.day, d);
    if (!first || r.day < first) first = r.day;
  }
  if (!first) return out;
  const today = todayIST(now);
  const start = first > addDays(today, -(maxDays - 1)) ? first : addDays(today, -(maxDays - 1));
  out.days = dayRange(start, today).map((day) => byDay.get(day) ?? { day, applied: 0, documents: 0, started: 0, left: 0 });
  return out;
}

// ---------- 3. One person ----------

export type ProjectPersonHit = { expertId: string; name: string; email: string | null; stage: string; jobTitle: string };

/** People in the project whose name or email matches (at most 20). */
export async function findProjectPeople(db: DB, projectId: string, q: string, role: Role): Promise<ProjectPersonHit[]> {
  const text = q.trim().toLowerCase();
  if (!isUuid(projectId) || text.length < 2) return [];
  const like = `%${text.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  const rows = rowsOf<ProjectPersonHit>(
    await db.execute(sql`
      select * from (
        select distinct on (e.id) e.id as "expertId", coalesce(e.full_name, e.email) as name, e.email, a.stage, j.title as "jobTitle"
        from hub.applications a
        join hub.jobs j on j.id = a.job_id
        join hub.experts e on e.id = a.expert_id
        where j.project_id = ${projectId}
          and (lower(coalesce(e.full_name, '')) like ${like} or lower(e.email) like ${like})
        order by e.id, a.stage_changed_at desc
      ) hits
      order by lower(name)
      limit 20`),
  );
  const contact = canSeeContact(role);
  return rows.map((r) => ({ ...r, email: contact ? r.email : maskEmail(r.email) }));
}

export type HistoryEvent = {
  key: string;
  at: Date;
  kind: "application" | "stage" | "email" | "document" | "note" | "discord" | "account" | "other";
  title: string;
  detail: string | null;
  /** About this project (its application, documents or a summary naming it), not another one. */
  inProject: boolean;
};

export type PersonHistory = { expertId: string; name: string; email: string | null; country: string | null; events: HistoryEvent[] } | null;

const ACTIVITY_TITLES: Record<string, { kind: HistoryEvent["kind"]; title: string }> = {
  signed_up: { kind: "account", title: "Signed up on the Expert Hub" },
  email_verified: { kind: "account", title: "Confirmed their email" },
  "discord.code_sent": { kind: "discord", title: "Discord: verification code sent" },
  "discord.verified": { kind: "discord", title: "Discord: verified" },
  "discord.project_role": { kind: "discord", title: "Discord: project role given" },
  "discord.help_request": { kind: "discord", title: "Discord: asked for help" },
  payout_method_saved: { kind: "account", title: "Saved payment details" },
  availability_confirmed: { kind: "account", title: "Confirmed availability" },
  course_completed: { kind: "account", title: "Completed a course" },
};

const KIND_MAP: Record<string, HistoryEvent["kind"]> = { application: "application", stage: "stage", email: "email", document: "document", consent: "document", note: "note" };

/** Everything that happened to one expert, oldest first, with this project's events marked. */
export async function projectPersonHistory(db: DB, projectId: string, expertId: string, role: Role): Promise<PersonHistory> {
  if (!isUuid(projectId) || !isUuid(expertId)) return null;
  const [who] = rowsOf<{ name: string; email: string | null; country: string | null; inProject: boolean }>(
    await db.execute(sql`
      select coalesce(e.full_name, e.email) as name, e.email, e.country,
             exists (select 1 from hub.applications a join hub.jobs j on j.id = a.job_id where a.expert_id = e.id and j.project_id = ${projectId}) as "inProject"
      from hub.experts e where e.id = ${expertId}`),
  );
  if (!who || !who.inProject) return null;
  const actions = Object.keys(ACTIVITY_TITLES);
  const [apps, notes, docs, acts] = await Promise.all([
    db.execute(sql`
      select a.id, j.title, a.created_at, a.stage, a.stage_changed_at, a.started_on::text as started_on, a.next_action, a.next_action_due::text as due,
             j.project_id = ${projectId} as "inProject"
      from hub.applications a join hub.jobs j on j.id = a.job_id where a.expert_id = ${expertId}`),
    db.execute(sql`
      with names as (
        select lower(j.title) as t from hub.jobs j where j.project_id = ${projectId}
        union select lower(p.name) from hub.projects p where p.id = ${projectId}
        union select lower(p.code) from hub.projects p where p.id = ${projectId} and length(p.code) >= 4
      )
      select x.id, x.kind, x.summary, x.detail, x.happened_at,
             (x.application_id in (select a.id from hub.applications a join hub.jobs j on j.id = a.job_id where j.project_id = ${projectId})
              or (x.application_id is null and exists (select 1 from names where position(names.t in lower(x.summary)) > 0))) as "inProject"
      from hub.expert_activities x where x.expert_id = ${expertId}
      order by x.happened_at desc limit 300`),
    db.execute(sql`
      select d.id, d.title, d.doc_number, d.sent_at, d.viewed_at, d.signed_at, d.declined_at,
             coalesce(pd.project_id = ${projectId}, false) or d.project_document_id is null as "inProject"
      from hub.expert_documents d left join hub.project_documents pd on pd.id = d.project_document_id
      where d.expert_id = ${expertId}`),
    db.execute(sql`
      select x.id, x.action, x.detail, x.created_at from hub.activity x
      where x.entity_type = 'expert' and x.entity_id = ${expertId}
        and x.action in (${sql.join(actions.map((a) => sql`${a}`), sql`, `)})
      order by x.created_at desc limit 200`),
  ]);
  const events: HistoryEvent[] = [];
  const push = (e: Omit<HistoryEvent, "at"> & { at: unknown }) => {
    const at = asDate(e.at);
    if (at && !Number.isNaN(at.getTime())) events.push({ ...e, at });
  };
  type AppRow = { id: string; title: string; created_at: unknown; stage: string; stage_changed_at: unknown; started_on: string | null; next_action: string | null; due: string | null; inProject: boolean };
  for (const a of rowsOf<AppRow>(apps)) {
    push({ key: `app:${a.id}`, at: a.created_at, kind: "application", title: `Applied: ${a.title}`, detail: null, inProject: a.inProject });
    if (a.stage !== "new") push({ key: `stage:${a.id}`, at: a.stage_changed_at, kind: "stage", title: `Now at ${PIPELINE_STAGE_LABELS[a.stage as PipelineStage] ?? a.stage}: ${a.title}`, detail: a.next_action ? `Next: ${a.next_action}${a.due ? ` (due ${a.due})` : ""}` : null, inProject: a.inProject });
    if (a.started_on) push({ key: `start:${a.id}`, at: `${a.started_on}T00:00:00+05:30`, kind: "stage", title: `Started: ${a.title}`, detail: null, inProject: a.inProject });
  }
  for (const n of rowsOf<{ id: string; kind: string; summary: string; detail: string | null; happened_at: unknown; inProject: boolean }>(notes)) {
    // Applications and stage moves come from the application itself (above), with the stage now.
    if (n.kind === "application") continue;
    push({ key: `x:${n.id}`, at: n.happened_at, kind: KIND_MAP[n.kind] ?? "note", title: n.summary, detail: n.detail, inProject: Boolean(n.inProject) });
  }
  type DocRow = { id: string; title: string; doc_number: string | null; sent_at: unknown; viewed_at: unknown; signed_at: unknown; declined_at: unknown; inProject: boolean };
  for (const d of rowsOf<DocRow>(docs)) {
    const name = d.doc_number ? `${d.title} (${d.doc_number})` : d.title;
    if (d.sent_at) push({ key: `ds:${d.id}`, at: d.sent_at, kind: "document", title: `Document issued: ${name}`, detail: null, inProject: Boolean(d.inProject) });
    if (d.viewed_at) push({ key: `dv:${d.id}`, at: d.viewed_at, kind: "document", title: `Document opened: ${name}`, detail: null, inProject: Boolean(d.inProject) });
    if (d.signed_at) push({ key: `dg:${d.id}`, at: d.signed_at, kind: "document", title: `Document signed: ${name}`, detail: null, inProject: Boolean(d.inProject) });
    if (d.declined_at) push({ key: `dd:${d.id}`, at: d.declined_at, kind: "document", title: `Document declined: ${name}`, detail: null, inProject: Boolean(d.inProject) });
  }
  for (const a of rowsOf<{ id: string; action: string; detail: Record<string, unknown> | null; created_at: unknown }>(acts)) {
    const t = ACTIVITY_TITLES[a.action];
    const proj = typeof a.detail?.project === "string" ? a.detail.project : null;
    push({ key: `a:${a.id}`, at: a.created_at, kind: t.kind, title: proj ? `${t.title} (${proj})` : t.title, detail: null, inProject: true });
  }
  events.sort((a, b) => a.at.getTime() - b.at.getTime());
  return { expertId, name: who.name, email: canSeeContact(role) ? who.email : maskEmail(who.email), country: who.country, events };
}
