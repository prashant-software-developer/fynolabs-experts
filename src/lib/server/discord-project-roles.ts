// Project roles on Discord (3 Dec 2026, Prashant: "make sure this issue is not happening with others").
// Each project has a private Discord category opened by one role (PDF QA → P101). Until now that role
// was added by hand, so someone who verified on Discord *before* signing (Subhodeep, 3 Dec) never got it.
// Now the hub gives it itself, whenever both are true:
//   1. the person's Discord is verified (hub.discord_links), and
//   2. they are in the project: an application on a job linked to the project, not rejected or ended,
//      at stage signed/active, or with the project's own document (the SOW) signed.
// It runs right after /code (so verifying late works) and right after someone signs a document in the
// portal (so signing late works). Adding a role someone already has is harmless on Discord's side.
// Each grant is logged in hub.activity (action discord.project_role), so it is only done once per person
// and role; removing someone's role by hand on Discord therefore sticks.
import { sql } from "drizzle-orm";
import { rowsOf, type DB } from "@/db/client";
import { activity } from "@/db/schema";

type Env = Record<string, string | undefined>;

/** Project code in the hub → the Discord role that opens its channels. New project: add a line. */
export const PROJECT_ROLES: Record<string, string> = {
  PDFQA: "P101",
  // Multilingual Transcription Reviewer (9 Dec 2026): set up like P101, nobody has it yet; it comes
  // with signing the MT documents (or an MT application at signed/active).
  MTREV: "P104",
};

export type RoleApi = {
  /** Role name → role id on the server. */
  roleIds(): Promise<Map<string, string>>;
  /** Gives the role. Returns an error message, or null when it worked. */
  add(discordUserId: string, roleId: string, reason: string): Promise<string | null>;
};

/** The real Discord API, with the bot token. Null when the bot isn't set up (local runs, tests). */
export function discordRoleApi(env: Env = process.env, f: typeof fetch = fetch): RoleApi | null {
  const { DISCORD_BOT_TOKEN: token, DISCORD_GUILD_ID: guild } = env;
  if (!token || !guild) return null;
  const base = `https://discord.com/api/v10/guilds/${guild}`;
  return {
    async roleIds() {
      const res = await f(`${base}/roles`, { headers: { Authorization: `Bot ${token}` } });
      if (!res.ok) return new Map();
      const roles = (await res.json()) as { id: string; name: string }[];
      return new Map(roles.map((r) => [r.name, r.id]));
    },
    async add(userId, roleId, reason) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const res = await f(`${base}/members/${userId}/roles/${roleId}`, {
          method: "PUT",
          headers: { Authorization: `Bot ${token}`, "X-Audit-Log-Reason": reason },
        });
        if (res.ok) return null;
        if (res.status === 404) return "not a member of the Discord server";
        if (res.status !== 429) return `Discord answered ${res.status}`;
        const wait = Number(((await res.json().catch(() => ({}))) as { retry_after?: number }).retry_after ?? 1);
        await new Promise((r) => setTimeout(r, Math.min(5, Math.max(0.2, wait)) * 1000));
      }
      return "Discord kept asking us to slow down";
    },
  };
}

export type RoleDue = { expertId: string; discordUserId: string; projectCode: string; role: string };

/** Who should have a project role and hasn't been given it yet (optionally for one expert). */
export async function projectRolesDue(db: DB, expertId?: string): Promise<RoleDue[]> {
  const codes = Object.keys(PROJECT_ROLES);
  if (!codes.length) return [];
  const rows = await db.execute(sql`
    select distinct a.expert_id as "expertId", l.discord_user_id as "discordUserId", p.code as "projectCode"
    from hub.applications a
    join hub.jobs j on j.id = a.job_id
    join hub.projects p on p.id = j.project_id
    join hub.discord_links l on l.expert_id = a.expert_id and l.verified_at is not null
    where p.code in (${sql.join(codes.map((c) => sql`${c}`), sql`, `)})
      and a.stage not in ('rejected', 'ended')
      and (a.stage in ('signed', 'active') or exists (
        select 1 from hub.expert_documents d
        join hub.project_documents pd on pd.id = d.project_document_id
        where d.expert_id = a.expert_id and d.status = 'signed' and pd.project_id = p.id))
      ${expertId ? sql`and a.expert_id = ${expertId}` : sql``}
      and not exists (
        select 1 from hub.activity x
        where x.entity_type = 'expert' and x.entity_id = a.expert_id::text and x.action = 'discord.project_role'
          and x.detail->>'project' = p.code)`);
  return rowsOf<Omit<RoleDue, "role">>(rows).map((r) => ({ ...r, role: PROJECT_ROLES[r.projectCode] }));
}

/** Gives every due project role (or just this expert's). Never throws: Discord being down mustn't break signing or /code. */
export async function grantProjectRoles(db: DB, api: RoleApi | null, expertId?: string): Promise<{ given: number; failed: string[] }> {
  const out = { given: 0, failed: [] as string[] };
  if (!api) return out;
  try {
    const due = await projectRolesDue(db, expertId);
    if (!due.length) return out;
    const ids = await api.roleIds();
    for (const d of due) {
      const roleId = ids.get(d.role);
      if (!roleId) {
        out.failed.push(`${d.role}: no such role on Discord`);
        continue;
      }
      const err = await api.add(d.discordUserId, roleId, `In project ${d.projectCode} on experts.fynolabs.si`);
      if (err) {
        out.failed.push(`${d.discordUserId} ${d.role}: ${err}`);
        continue;
      }
      out.given++;
      await db.insert(activity).values({
        entityType: "expert",
        entityId: d.expertId,
        actorEmail: "discord-roles",
        action: "discord.project_role",
        detail: { project: d.projectCode, role: d.role, summary: `Discord role ${d.role} given (project ${d.projectCode})` },
      });
    }
  } catch (e) {
    out.failed.push(e instanceof Error ? e.message : String(e));
  }
  return out;
}
