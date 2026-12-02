// Registers the /verify, /code and /help commands in the FynoLabs Discord server (run once, and again only if
// the commands change). Reads DISCORD_BOT_TOKEN, DISCORD_APPLICATION_ID and DISCORD_GUILD_ID from
// .env.local, or from the FynoLabs folder's .env (where the bot token already lives).
import { existsSync } from "node:fs";
import { COMMANDS } from "../src/lib/server/discord";
import { loadEnv } from "./_env";

loadEnv();
if (existsSync("../.env")) {
  try {
    process.loadEnvFile("../.env");
  } catch {
    /* ignore */
  }
}

async function main() {
  const token = process.env.DISCORD_BOT_TOKEN;
  const app = process.env.DISCORD_APPLICATION_ID;
  const guild = process.env.DISCORD_GUILD_ID || "1576331332693401620";
  if (!token || !app) {
    console.error("Missing DISCORD_BOT_TOKEN or DISCORD_APPLICATION_ID (add them to .env.local).");
    process.exit(1);
  }
  const res = await fetch(`https://discord.com/api/v10/applications/${app}/guilds/${guild}/commands`, {
    method: "PUT",
    headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(COMMANDS),
  });
  const body = await res.text();
  if (!res.ok) {
    console.error(`Discord answered ${res.status}: ${body}`);
    process.exit(1);
  }
  const names = (JSON.parse(body) as { name: string }[]).map((c) => `/${c.name}`).join(", ");
  console.log(`Registered ${names} in server ${guild}.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
