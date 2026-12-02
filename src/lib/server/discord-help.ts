// Discord help desk (2 Dec 2026, Prashant: "in help, a user submits one query title, the thread holds
// its description, and the Core Team is tagged to help them out").
//   /help  → a short form (title + details) opens in Discord
//   submit → the bot opens a public thread in #help named after the title, posts the details with the
//            member and @Core Team tagged, and replies (only to the member) with the thread link.
// Members can't post in #help itself, only inside threads, so the channel stays a clean list of
// questions. Works without Discord "Community" (no forum channel needed).
// Settings: DISCORD_BOT_TOKEN, DISCORD_GUILD_ID, DISCORD_EXPERT_ROLE_ID; optional DISCORD_HELP_CHANNEL_ID
// and DISCORD_CORE_ROLE_ID (otherwise found by name: the channel ending "help", the role "Core Team").
import type { Interaction } from "@/lib/server/discord";

type Env = Record<string, string | undefined>;

export const HELP_MODAL_ID = "fyno_help";
export const TITLE_MAX = 90;
export const DETAILS_MAX = 1500;
const API = "https://discord.com/api/v10";
const DEFAULT_HELP_CHANNEL = "1576982904112812123";

/** The form Discord shows when someone types /help. */
export function helpModal() {
  return {
    type: 9,
    data: {
      custom_id: HELP_MODAL_ID,
      title: "Ask the FynoLabs team",
      components: [
        { type: 1, components: [{ type: 4, custom_id: "title", label: "Your question in one line", style: 1, min_length: 5, max_length: TITLE_MAX, required: true, placeholder: "e.g. I didn't get my SME Careers login" }] },
        { type: 1, components: [{ type: 4, custom_id: "details", label: "Details", style: 2, min_length: 10, max_length: DETAILS_MAX, required: true, placeholder: "What happened, what you tried, which project (P101, P102...). No passwords, OTPs or ID numbers." }] },
      ],
    },
  };
}

/** True when the member may use /help: anyone with a role (verified experts get Expert; the team has Core Team). New, unverified members have none. */
export function canAskForHelp(i: Interaction): boolean {
  return (i.member?.roles ?? []).length > 0;
}

const field = (i: Interaction, id: string): string => {
  for (const row of i.data?.components ?? []) for (const c of row.components ?? []) if (c.custom_id === id && typeof c.value === "string") return c.value.trim();
  return "";
};

/** Cleans a thread name: one line, no mentions or markdown links, within Discord's 100 characters. */
export function threadName(title: string): string {
  const clean = title.replace(/[\r\n]+/g, " ").replace(/@(everyone|here)/gi, "$1").replace(/<[@#&!]+\d+>/g, "").replace(/\s+/g, " ").trim();
  return `❓ ${clean}`.slice(0, 100);
}

export type HelpApi = (method: string, path: string, body?: unknown) => Promise<{ ok: boolean; status: number; json: () => Promise<any> }>;

export function botApi(env: Env = process.env): HelpApi {
  return async (method, path, body) => {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, "Content-Type": "application/json", "X-Audit-Log-Reason": "Help request via /help" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { ok: res.ok, status: res.status, json: () => res.json() };
  };
}

async function coreRoleId(api: HelpApi, env: Env): Promise<string | null> {
  if (env.DISCORD_CORE_ROLE_ID) return env.DISCORD_CORE_ROLE_ID;
  const res = await api("GET", `/guilds/${env.DISCORD_GUILD_ID}/roles`);
  if (!res.ok) return null;
  const roles = (await res.json()) as { id: string; name: string }[];
  return roles.find((r) => r.name.trim().toLowerCase() === "core team")?.id ?? null;
}

/** The form was sent: open the thread, post the details, tag the member and the Core Team. Returns the reply text. */
export async function submitHelp(i: Interaction, deps: { env?: Env; api?: HelpApi } = {}): Promise<string> {
  const env = deps.env ?? process.env;
  const user = i.member?.user ?? i.user;
  if (!user) return "We couldn't tell who sent this. Please try again.";
  if (!env.DISCORD_BOT_TOKEN || !env.DISCORD_GUILD_ID) return "The help desk isn't fully set up yet. Please message the Core Team directly.";
  const title = field(i, "title");
  const details = field(i, "details");
  if (title.length < 5 || details.length < 10) return "Please add a short title and a few words of detail, then try `/help` again.";

  const api = deps.api ?? botApi(env);
  const channel = env.DISCORD_HELP_CHANNEL_ID || DEFAULT_HELP_CHANNEL;
  const thread = await api("POST", `/channels/${channel}/threads`, { name: threadName(title), type: 11, auto_archive_duration: 10080, invitable: true });
  if (!thread.ok) return `We couldn't open your help thread (Discord answered ${thread.status}). Please message the Core Team directly.`;
  const { id: threadId } = (await thread.json()) as { id: string };

  const core = await coreRoleId(api, env);
  const tag = core ? `<@&${core}>` : "Core Team";
  const body = [
    `**${title.replace(/[\r\n]+/g, " ").slice(0, TITLE_MAX)}**`,
    `Asked by <@${user.id}>`,
    "",
    details.slice(0, DETAILS_MAX),
    "",
    `${tag}, please help out here. <@${user.id}>, reply in this thread with anything else (never passwords, OTPs or ID numbers).`,
  ].join("\n");
  const msg = await api("POST", `/channels/${threadId}/messages`, {
    content: body,
    allowed_mentions: { users: [user.id], roles: core ? [core] : [] },
  });
  if (!msg.ok) return `Your thread is open but the details didn't post (Discord answered ${msg.status}). Please add them here: https://discord.com/channels/${env.DISCORD_GUILD_ID}/${threadId}`;
  return `Thanks! Your question is in #help and the Core Team has been tagged: https://discord.com/channels/${env.DISCORD_GUILD_ID}/${threadId}`;
}
