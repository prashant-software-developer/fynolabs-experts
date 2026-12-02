// Posts the FynoLabs bot's channel updates (2 Dec 2026, Prashant: "ping respective updates to each
// channel via bot"). Claude writes one JSON file per post into FynoLabs\Company\Discord bot\outbox;
// Prashant runs "Discord - post updates.bat" (the sandbox can't reach discord.com). Sent files move to
// sent\, and every result is written to Company\Discord bot\discord_post.log.
// File format: { "channel": "<id or name, e.g. help>", "content": "...", "pin": true }
//   Or, to edit one of the bot's earlier messages in that channel: { "channel": "...", "edit": [["old text", "new text"], ...] }
//   (finds the bot's latest message there containing the first old text and replaces each pair).
//   In content, {@Core Team} / {@P101} become role mentions and {#help} a channel link (looked up by name).
//   Only the roles written that way are pinged; @everyone and @here never are.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, appendFileSync } from "node:fs";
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

const API = "https://discord.com/api/v10";
const BOX = process.argv[2] || join("..", "Company", "Discord bot");
const OUT = join(BOX, "outbox");
const SENT = join(BOX, "sent");
const LOG = join(BOX, "discord_post.log");
const token = process.env.DISCORD_BOT_TOKEN;
const guild = process.env.DISCORD_GUILD_ID || "1576331332693401620";

const log = (line: string) => {
  const l = `${new Date().toISOString()} ${line}`;
  console.log(l);
  appendFileSync(LOG, l + "\n");
};

async function api(method: string, path: string, body?: unknown) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (res.status === 429) {
    const wait = (JSON.parse(text).retry_after ?? 2) * 1000;
    await new Promise((r) => setTimeout(r, wait));
    return api(method, path, body);
  }
  return { ok: res.ok, status: res.status, data: text ? JSON.parse(text) : null };
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9-]/g, "");

async function main() {
  if (!token) throw new Error("Missing DISCORD_BOT_TOKEN (FynoLabs\\.env or .env.local).");
  mkdirSync(SENT, { recursive: true });
  const files = existsSync(OUT) ? readdirSync(OUT).filter((f) => f.endsWith(".json")).sort() : [];
  if (!files.length) return log("Nothing in the outbox.");
  const roles = (await api("GET", `/guilds/${guild}/roles`)).data as { id: string; name: string }[];
  const channels = (await api("GET", `/guilds/${guild}/channels`)).data as { id: string; name: string; type: number }[];
  const roleId = (name: string) => roles.find((r) => r.name.trim().toLowerCase() === name.trim().toLowerCase())?.id;
  const channelId = (ref: string) => (/^\d{15,}$/.test(ref) ? ref : channels.find((c) => c.type === 0 && norm(c.name).endsWith(norm(ref)))?.id);

  for (const f of files) {
    const post = JSON.parse(readFileSync(join(OUT, f), "utf8")) as { channel: string; content: string; pin?: boolean; edit?: [string, string][] };
    const ch = channelId(post.channel);
    if (!ch) {
      log(`SKIP ${f}: no channel "${post.channel}"`);
      continue;
    }
    if (post.edit?.length) {
      const me = (await api("GET", "/users/@me")).data as { id: string };
      const recent = ((await api("GET", `/channels/${ch}/messages?limit=50`)).data ?? []) as { id: string; content: string; author: { id: string } }[];
      const msg = recent.find((m) => m.author.id === me.id && m.content.includes(post.edit![0][0]));
      if (!msg) {
        log(`SKIP ${f}: no bot message with "${post.edit[0][0]}"`);
        continue;
      }
      const content = post.edit.reduce((t, [a, b]) => t.split(a).join(b), msg.content);
      const res = await api("PATCH", `/channels/${ch}/messages/${msg.id}`, { content, allowed_mentions: { parse: [] } });
      if (!res.ok) {
        log(`FAIL ${f}: Discord answered ${res.status} ${JSON.stringify(res.data)}`);
        continue;
      }
      renameSync(join(OUT, f), join(SENT, f));
      log(`EDITED ${f} → #${channels.find((c) => c.id === ch)?.name ?? ch}`);
      continue;
    }
    const pinged: string[] = [];
    let content = post.content.replace(/\{@([^}]+)\}/g, (_, name: string) => {
      const id = roleId(name);
      if (!id) return `@${name}`;
      pinged.push(id);
      return `<@&${id}>`;
    });
    content = content.replace(/\{#([^}]+)\}/g, (_, name: string) => {
      const id = channelId(name);
      return id ? `<#${id}>` : `#${name}`;
    });
    const res = await api("POST", `/channels/${ch}/messages`, { content, allowed_mentions: { parse: [], roles: pinged } });
    if (!res.ok) {
      log(`FAIL ${f}: Discord answered ${res.status} ${JSON.stringify(res.data)}`);
      continue;
    }
    if (post.pin) {
      const pin = await api("PUT", `/channels/${ch}/pins/${res.data.id}`);
      if (!pin.ok) log(`WARN ${f}: posted but not pinned (${pin.status})`);
    }
    renameSync(join(OUT, f), join(SENT, f));
    log(`SENT ${f} → #${channels.find((c) => c.id === ch)?.name ?? ch}${post.pin ? " (pinned)" : ""}`);
  }
}

main().catch((e) => {
  log(`ERROR ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
