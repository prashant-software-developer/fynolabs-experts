// npm run discord:roles: gives every due project role on Discord now (3 Dec 2026). The hub does this by
// itself after /code and after signing; this catches up anyone who did both before that existed, and is
// safe to run any time (each person and role is done once, see src/lib/server/discord-project-roles.ts).
// Needs DATABASE_URL (.env.local) and DISCORD_BOT_TOKEN (FynoLabs\.env). Writes to the console and to
// FynoLabs\Company\Discord bot\discord_post.log.
import { appendFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { loadEnv } from "./_env";

loadEnv();
if (existsSync("../.env")) {
  try {
    process.loadEnvFile("../.env");
  } catch {
    /* ignore */
  }
}
const LOG = join("..", "Company", "Discord bot", "discord_post.log");
const log = (line: string) => {
  const l = `${new Date().toISOString()} [roles] ${line}`;
  console.log(l);
  try {
    appendFileSync(LOG, l + "\n");
  } catch {
    /* the log folder is optional */
  }
};

async function main() {
  if (!process.env.DISCORD_GUILD_ID) process.env.DISCORD_GUILD_ID = "1576331332693401620";
  const { getDb } = await import("../src/db/client");
  const { discordRoleApi, grantProjectRoles, projectRolesDue } = await import("../src/lib/server/discord-project-roles");
  const api = discordRoleApi(process.env);
  if (!api) {
    log("DISCORD_BOT_TOKEN is missing (FynoLabs\\.env). Nothing done.");
    process.exit(1);
  }
  const db = await getDb();
  const due = await projectRolesDue(db);
  log(`${due.length} project role(s) due: ${due.map((d) => d.role).join(", ") || "none"}`);
  const r = await grantProjectRoles(db, api);
  log(`given ${r.given}; not given ${r.failed.length}${r.failed.length ? `: ${r.failed.join("; ")}` : ""}`);
  process.exit(0);
}

main().catch((e) => {
  log(`failed: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
