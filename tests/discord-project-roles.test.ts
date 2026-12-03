// Project roles on Discord (src/lib/server/discord-project-roles.ts): who gets P101, only once, and
// /code giving it to someone who signed before verifying.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import type { PGlite } from "@electric-sql/pglite";
import { openTestDb } from "./fixtures/db";
import { rowsOf, type DB } from "@/db/client";
import { grantProjectRoles, projectRolesDue, type RoleApi } from "@/lib/server/discord-project-roles";

let db: DB;
let client: PGlite;
const ids: Record<string, string> = {};

function fakeApi(given: string[]): RoleApi {
  return {
    async roleIds() {
      return new Map([["P101", "role-p101"]]);
    },
    async add(userId, roleId) {
      given.push(`${userId}:${roleId}`);
      return null;
    },
  };
}

async function one<T>(q: ReturnType<typeof sql>): Promise<T> {
  return rowsOf<T>(await db.execute(q))[0];
}

beforeAll(async () => {
  ({ db, client } = await openTestDb());
  const project = await one<{ id: string }>(sql`insert into hub.projects (code, name) values ('PDFQA', 'PDF QA') returning id`);
  const job = await one<{ id: string }>(sql`insert into hub.jobs (title, slug, project_id) values ('PDF QA Reviewer', 'pdf-qa', ${project.id}) returning id`);
  for (const [key, stage, linked] of [
    ["signed", "signed", true],
    ["applied", "new", true],
    ["nodiscord", "signed", false],
    ["rejected", "rejected", true],
  ] as const) {
    const e = await one<{ id: string }>(sql`insert into hub.experts (full_name, email) values (${key}, ${`${key}@example.com`}) returning id`);
    ids[key] = e.id;
    await db.execute(sql`insert into hub.applications (expert_id, job_id, stage, answers) values (${e.id}, ${job.id}, ${stage}, '{}'::jsonb)`);
    if (linked) await db.execute(sql`insert into hub.discord_links (discord_user_id, email, expert_id, verified_at) values (${`d-${key}`}, ${`${key}@example.com`}, ${e.id}, now())`);
  }
});
afterAll(async () => {
  await client.close();
});

describe("Discord project roles", () => {
  it("is due only for people in the project with a verified Discord", async () => {
    const due = await projectRolesDue(db);
    expect(due.map((d) => d.discordUserId)).toEqual(["d-signed"]);
    expect(due[0].role).toBe("P101");
  });

  it("gives the role once and logs it", async () => {
    const given: string[] = [];
    expect(await grantProjectRoles(db, fakeApi(given))).toEqual({ given: 1, failed: [] });
    expect(given).toEqual(["d-signed:role-p101"]);
    expect(await grantProjectRoles(db, fakeApi(given))).toEqual({ given: 0, failed: [] });
    expect(given).toHaveLength(1);
  });

  it("does nothing without the bot, and never throws", async () => {
    expect(await grantProjectRoles(db, null)).toEqual({ given: 0, failed: [] });
    const broken: RoleApi = { roleIds: async () => { throw new Error("down"); }, add: async () => null };
    await db.execute(sql`update hub.applications set stage = 'signed' where expert_id = ${ids.applied}`);
    const r = await grantProjectRoles(db, broken);
    expect(r.given).toBe(0);
    expect(r.failed).toEqual(["down"]);
  });
});
