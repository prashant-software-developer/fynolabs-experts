// Discord help desk (2 Dec 2026, Prashant: "in help, a user submits one query title, the thread holds
// its description, and the Core Team is tagged to help them out").
//   /help  → a short form (project + email + title + details) opens in Discord
//   submit → the bot opens a thread in the project's own help channel (p101-help …; #help for General)
//            named after the project and the title, posts the
//            details with the member and @Core Team tagged, and replies (only to the member) with the link.
// Members can't post in #help itself, only inside threads, so the channel stays a clean list of
// questions. Works without Discord "Community" (no forum channel needed).
//
// Project picker (9 Dec 2026, Prashant: "people have to select project, like P101 PDF QA, and only the
// projects they can access are shown"). The form's first field is a dropdown of the member's project
// roles: the roles that open each project's private channels (P101 → PDF QA). Someone in no project yet
// gets one choice, "General". The Core Team sees every project. The submitted choice is checked again
// against the member's roles, and leads the thread's name ("P101 · I didn't get my login").
//
// Email (9 Dec 2026, Prashant: "ask email on thread open", "register on expert hub for better help").
// The form asks for the email the member uses for the project (e.g. on SME Careers), filled in with the
// email they verified on Discord when we know it. #help threads are public, so the email never goes in
// the thread: the bot posts it to the team-only #team channel with the member's Expert Hub profile, and
// keeps it in the hub's activity log. When we know of no Expert Hub profile at all, the thread asks the
// member to create one with that email.
//
// Settings: DISCORD_BOT_TOKEN, DISCORD_GUILD_ID, DISCORD_EXPERT_ROLE_ID; optional DISCORD_HELP_CHANNEL_ID,
// DISCORD_TEAM_CHANNEL_ID and DISCORD_CORE_ROLE_ID (otherwise found by name: the channel ending "help",
// the text channel "team", the role "Core Team").
import { eq, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import { activity, discordLinks, experts } from "@/db/schema";
import { maskEmail } from "@/lib/auth/permissions";
import { normalizeEmail } from "@/lib/normalize";
import type { Interaction, SubmittedComponent } from "@/lib/server/discord";

type Env = Record<string, string | undefined>;

export const HELP_MODAL_ID = "fyno_help";
export const TITLE_MAX = 90;
export const DETAILS_MAX = 1500;
export const EMAIL_MAX = 254;
export const JOIN_URL = "https://experts.fynolabs.si/join";
export const ADMIN_EXPERT_URL = "https://experts.fynolabs.si/admin/experts/";
const API = "https://discord.com/api/v10";
const DEFAULT_HELP_CHANNEL = "1576982904112812123";

// ---------------------------------------------------------------- projects

/** Project role on Discord → what members see in the picker. A new project role works without a line here (it shows as its code). */
export const PROJECT_LABELS: Record<string, { label: string; description: string }> = {
  P101: { label: "P101 · PDF QA", description: "PDF Annotation QA Reviewer" },
  P102: { label: "P102 · Customer Service (US)", description: "Customer Service Agent, US English voice" },
  P103: { label: "P103 · PhD Evaluators (coding)", description: "PhD Domain Evaluators, coding" },
  P104: { label: "P104 · Multilingual Transcription", description: "Multilingual Transcription Reviewer" },
  P105: { label: "P105 · STEM Question Writer", description: "STEM Expert Question Writer" },
};
/** Project roles are named like P101. */
const PROJECT_ROLE = /^P\d{3}$/i;
export const GENERAL = { value: "general", label: "General (not about a project)", description: "For members who aren't in a project yet" } as const;

export type HelpProject = { value: string; label: string; description?: string };
export type GuildRole = { id: string; name: string };

const isCoreTeam = (r: GuildRole) => r.name.trim().toLowerCase() === "core team";

/** The projects this member may pick: their project roles (every project for the Core Team). No project role → just General. */
export function helpProjects(memberRoleIds: string[], roles: GuildRole[], coreRoleId?: string | null): HelpProject[] {
  const mine = new Set(memberRoleIds);
  const core = coreRoleId ?? roles.find(isCoreTeam)?.id ?? null;
  const team = core !== null && mine.has(core);
  const codes = [...new Set(roles.filter((r) => PROJECT_ROLE.test(r.name.trim()) && (team || mine.has(r.id))).map((r) => r.name.trim().toUpperCase()))].sort();
  const out: HelpProject[] = codes.map((code) => (PROJECT_LABELS[code] ? { value: code, ...PROJECT_LABELS[code] } : { value: code, label: code }));
  if (team || !out.length) out.push({ ...GENERAL });
  return out.slice(0, 25); // Discord's limit for one dropdown
}

/** The form Discord shows when someone types /help: their projects first, then their email, then the question. */
export function helpModal(projects: HelpProject[] = [{ ...GENERAL }], email?: string | null) {
  const choices = projects.length ? projects.slice(0, 25) : [{ ...GENERAL }];
  const single = choices.length === 1;
  const known = email && email.length <= EMAIL_MAX ? email : null;
  return {
    type: 9,
    data: {
      custom_id: HELP_MODAL_ID,
      title: "Ask the FynoLabs team",
      components: [
        {
          type: 18,
          label: "Project",
          description: single ? "Your question will be filed under this" : "Only the projects you're in are listed",
          component: {
            type: 3,
            custom_id: "project",
            placeholder: "Choose your project",
            min_values: 1,
            max_values: 1,
            required: true,
            options: choices.map((p) => ({ label: p.label, value: p.value, ...(p.description ? { description: p.description } : {}), ...(single ? { default: true } : {}) })),
          },
        },
        {
          type: 18,
          label: "Your email",
          description: "The one you use for this project (e.g. on SME Careers). Only the team sees it.",
          component: { type: 4, custom_id: "email", style: 1, min_length: 6, max_length: EMAIL_MAX, required: true, placeholder: "you@example.com", ...(known ? { value: known } : {}) },
        },
        {
          type: 18,
          label: "Your question in one line",
          component: { type: 4, custom_id: "title", style: 1, min_length: 5, max_length: TITLE_MAX, required: true, placeholder: "e.g. I didn't get my SME Careers login" },
        },
        {
          type: 18,
          label: "Details",
          component: { type: 4, custom_id: "details", style: 2, min_length: 10, max_length: DETAILS_MAX, required: true, placeholder: "What happened and what you tried. No passwords, OTPs or ID numbers." },
        },
      ],
    },
  };
}

/** True when the member may use /help: anyone with a role (verified experts get Expert; the team has Core Team). New, unverified members have none. */
export function canAskForHelp(i: Interaction): boolean {
  return (i.member?.roles ?? []).length > 0;
}

/** Every submitted field, wherever Discord put it (inside a Label, or an older form's action row). */
function* submitted(list: SubmittedComponent[] = []): Generator<SubmittedComponent> {
  for (const c of list) {
    if (c.custom_id) yield c;
    if (c.component) yield* submitted([c.component]);
    if (c.components) yield* submitted(c.components);
  }
}

const field = (i: Interaction, id: string): string => {
  for (const c of submitted(i.data?.components)) {
    if (c.custom_id !== id) continue;
    if (typeof c.value === "string") return c.value.trim();
    if (Array.isArray(c.values) && typeof c.values[0] === "string") return c.values[0].trim();
  }
  return "";
};

/** Cleans a thread name: one line, no mentions or markdown links, within Discord's 100 characters. */
export function threadName(title: string): string {
  const clean = title.replace(/[\r\n]+/g, " ").replace(/@(everyone|here)/gi, "$1").replace(/<[@#&!]+\d+>/g, "").replace(/\s+/g, " ").trim();
  return clean.slice(0, 100);
}

export type HelpApi = (method: string, path: string, body?: unknown) => Promise<{ ok: boolean; status: number; json: () => Promise<any> }>;

export function botApi(env: Env = process.env, timeoutMs?: number): HelpApi {
  return async (method, path, body) => {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, "Content-Type": "application/json", "X-Audit-Log-Reason": "Help request via /help" },
      body: body === undefined ? undefined : JSON.stringify(body),
      ...(timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
    });
    return { ok: res.ok, status: res.status, json: () => res.json() };
  };
}

// ---------------------------------------------------------------- the Expert Hub side

/** What the help desk reads from, and notes in, the Expert Hub. Tests pass a fake. */
export type HelpHub = {
  /** The email this Discord account verified with (/verify), and its Expert Hub profile. */
  verified(discordUserId: string): Promise<{ email: string; expertId: string | null } | null>;
  /** The Expert Hub profile with this email. */
  expertByEmail(email: string): Promise<{ id: string } | null>;
  /** A line in the hub's activity log, so the request and its email are on record even if #team misses it. */
  log(entityId: string | null, summary: string, detail: Record<string, unknown>): Promise<void>;
};

/** The real hub: the database, opened on first use (pass getDb so a slow start counts against the form's wait). */
export function dbHelpHub(db: DB | (() => Promise<DB>)): HelpHub {
  const conn = typeof db === "function" ? db : async () => db;
  return {
    async verified(discordUserId) {
      const d = await conn();
      const [row] = await d
        .select({ email: discordLinks.email, expertId: discordLinks.expertId, verifiedAt: discordLinks.verifiedAt })
        .from(discordLinks)
        .where(eq(discordLinks.discordUserId, discordUserId))
        .limit(1);
      return row?.verifiedAt ? { email: row.email, expertId: row.expertId ?? null } : null;
    },
    async expertByEmail(email) {
      const d = await conn();
      const [row] = await d.select({ id: experts.id }).from(experts).where(sql`lower(${experts.email}) = ${email.toLowerCase()}`).limit(1);
      return row ?? null;
    },
    async log(entityId, summary, detail) {
      const d = await conn();
      await d.insert(activity).values({ entityType: "expert", entityId: entityId ?? "unknown", actorEmail: "discord-help", action: "discord.help_request", detail: { summary, ...detail } });
    },
  };
}

/** The member's verified email, if the hub answers in time (Discord shows the form only if we answer within 3 s). */
async function knownEmail(hub: HelpHub | undefined, userId: string | undefined, waitMs: number): Promise<string | null> {
  if (!hub || !userId) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), waitMs);
  });
  try {
    const found = await Promise.race([hub.verified(userId).catch(() => null), late]);
    return found?.email ?? null;
  } finally {
    clearTimeout(timer);
  }
}

// The server's roles change rarely; keep them for 10 minutes so the form opens fast (Discord allows 3 s).
const ROLES_TTL_MS = 10 * 60_000;
let rolesCache: { guild: string; at: number; roles: GuildRole[] } | null = null;

/** Forget the cached roles (tests). */
export function clearHelpRolesCache() {
  rolesCache = null;
}

/** The server's roles (id and name), cached. Null when Discord can't be reached and nothing is cached. */
export async function guildRoles(api: HelpApi, env: Env, now: number = Date.now()): Promise<GuildRole[] | null> {
  const guild = env.DISCORD_GUILD_ID ?? "";
  if (rolesCache && rolesCache.guild === guild && now - rolesCache.at < ROLES_TTL_MS) return rolesCache.roles;
  try {
    const res = await api("GET", `/guilds/${guild}/roles`);
    if (!res.ok) return rolesCache?.guild === guild ? rolesCache.roles : null;
    const roles = ((await res.json()) as GuildRole[]).map((r) => ({ id: r.id, name: r.name }));
    rolesCache = { guild, at: now, roles };
    return roles;
  } catch {
    return rolesCache?.guild === guild ? rolesCache.roles : null;
  }
}

/** This member's choices in the picker. Null when the server's roles can't be read right now. */
export async function memberProjects(i: Interaction, deps: { env?: Env; api?: HelpApi } = {}): Promise<HelpProject[] | null> {
  const env = deps.env ?? process.env;
  if (!env.DISCORD_BOT_TOKEN || !env.DISCORD_GUILD_ID) return null;
  const roles = await guildRoles(deps.api ?? botApi(env, 2000), env);
  if (!roles) return null;
  return helpProjects(i.member?.roles ?? [], roles, env.DISCORD_CORE_ROLE_ID || null);
}

/** /help: the form with the member's projects and, when we know it, their verified email filled in. Never throws; if Discord is slow, the picker offers General; if the hub is slow, the email starts empty. */
export async function helpForm(i: Interaction, deps: { env?: Env; api?: HelpApi; hub?: HelpHub; emailWaitMs?: number } = {}) {
  const userId = (i.member?.user ?? i.user)?.id;
  const [projects, email] = await Promise.all([memberProjects(i, deps).catch(() => null), knownEmail(deps.hub, userId, deps.emailWaitMs ?? 1200)]);
  return helpModal(projects ?? [{ ...GENERAL }], email);
}

async function coreRoleId(api: HelpApi, env: Env): Promise<string | null> {
  if (env.DISCORD_CORE_ROLE_ID) return env.DISCORD_CORE_ROLE_ID;
  const roles = await guildRoles(api, env);
  return roles?.find(isCoreTeam)?.id ?? null;
}

/** The team-only channel for what can't go in a public thread: DISCORD_TEAM_CHANNEL_ID, or the text channel named "team". */
async function teamChannelId(api: HelpApi, env: Env): Promise<string | null> {
  if (env.DISCORD_TEAM_CHANNEL_ID) return env.DISCORD_TEAM_CHANNEL_ID;
  try {
    const res = await api("GET", `/guilds/${env.DISCORD_GUILD_ID}/channels`);
    if (!res.ok) return null;
    const channels = (await res.json()) as { id: string; name?: string; type?: number }[];
    return channels.find((c) => c.type === 0 && (c.name ?? "").trim().toLowerCase() === "team")?.id ?? null;
  } catch {
    return null;
  }
}

/** A project's own help channel (11 Dec 2026, Kamlesh: "help channel under each project", no cross-project mix-ups):
 *  the text channel named like "p101-help". Anything else, or no such channel, uses #help. */
export async function helpChannelFor(project: string | null, api: HelpApi, env: Env): Promise<string> {
  const fallback = env.DISCORD_HELP_CHANNEL_ID || DEFAULT_HELP_CHANNEL;
  if (!project || !PROJECT_ROLE.test(project)) return fallback;
  try {
    const res = await api("GET", `/guilds/${env.DISCORD_GUILD_ID}/channels`);
    if (!res.ok) return fallback;
    const channels = (await res.json()) as { id: string; name?: string; type?: number }[];
    const want = `${project.toLowerCase()}-help`;
    return channels.find((c) => c.type === 0 && (c.name ?? "").trim().toLowerCase() === want)?.id ?? fallback;
  } catch {
    return fallback;
  }
}

/** The form was sent: open the thread, post the details, tag the member and the Core Team, and give the team the email privately. Returns the reply text. */
export async function submitHelp(i: Interaction, deps: { env?: Env; api?: HelpApi; hub?: HelpHub } = {}): Promise<string> {
  const env = deps.env ?? process.env;
  const user = i.member?.user ?? i.user;
  if (!user) return "We couldn't tell who sent this. Please try again.";
  if (!env.DISCORD_BOT_TOKEN || !env.DISCORD_GUILD_ID) return "The help desk isn't fully set up yet. Please message the Core Team directly.";
  const title = field(i, "title");
  const details = field(i, "details");
  if (title.length < 5 || details.length < 10) return "Please add a short title and a few words of detail, then try `/help` again.";
  const oneLineTitle = title.replace(/[\r\n]+/g, " ").slice(0, TITLE_MAX);

  // A form opened before the email field existed has none; a typo stops here, with their words to paste back.
  const rawEmail = field(i, "email");
  const email = rawEmail ? normalizeEmail(rawEmail) : null;
  if (rawEmail && !email) return `That email doesn't look right. Type \`/help\` again. Here's what you wrote, so you can paste it back:\n\n**${oneLineTitle}**\n${details.slice(0, DETAILS_MAX)}`;

  const api = deps.api ?? botApi(env);
  // The project they picked must still be one of theirs. A form opened before the picker existed has none.
  const value = field(i, "project");
  let project: HelpProject | null = null;
  if (value) {
    const allowed = await memberProjects(i, { env, api });
    if (allowed) {
      project = allowed.find((p) => p.value.toLowerCase() === value.toLowerCase()) ?? null;
      if (!project) return "That project isn't one of yours. Type `/help` again and pick from your list.";
    } else if (value.toLowerCase() === GENERAL.value || PROJECT_ROLE.test(value)) {
      // Discord's roles couldn't be read just now: keep the question rather than lose it.
      const code = value.toUpperCase();
      project = value.toLowerCase() === GENERAL.value ? { ...GENERAL } : PROJECT_LABELS[code] ? { value: code, ...PROJECT_LABELS[code] } : { value: code, label: code };
    }
  }
  const onProject = project && project.value !== GENERAL.value ? project.value : null;

  // Who they are on the Expert Hub: the email they verified on Discord, and the profile with the email they gave.
  const hub = deps.hub;
  const [verified, match] = await Promise.all([
    hub ? hub.verified(user.id).catch(() => null) : Promise.resolve(null),
    hub && email ? hub.expertByEmail(email).catch(() => null) : Promise.resolve(null),
  ]);
  // Ask them to sign up only when we know of no profile at all (a verified member already has one).
  const askToJoin = Boolean(hub && email && !match && !verified);

  const channel = await helpChannelFor(onProject, api, env);
  const thread = await api("POST", `/channels/${channel}/threads`, { name: threadName(onProject ? `${onProject} · ${title}` : title), type: 11, auto_archive_duration: 10080, invitable: true });
  if (!thread.ok) return `We couldn't open your help thread (Discord answered ${thread.status}). Please message the Core Team directly.`;
  const { id: threadId } = (await thread.json()) as { id: string };
  const threadUrl = `https://discord.com/channels/${env.DISCORD_GUILD_ID}/${threadId}`;
  const name = user.global_name || user.username || null;

  // The email and the Expert Hub profile go to the team-only channel, never to the public thread.
  let noted = false;
  if (email) {
    const profileId = match?.id ?? verified?.expertId ?? null;
    const verifiedAs = verified && verified.email.toLowerCase() !== email ? ` (verified on Discord as ${maskEmail(verified.email)})` : "";
    const hubLine = !hub
      ? "Expert Hub: couldn't check just now"
      : match
        ? `Expert Hub: ${ADMIN_EXPERT_URL}${match.id}${verifiedAs}`
        : verified
          ? `Expert Hub: no profile with this email. Verified on Discord as ${maskEmail(verified.email)}${profileId ? `: ${ADMIN_EXPERT_URL}${profileId}` : ""}`
          : "Expert Hub: no profile yet (asked to create one with this email)";
    const teamChannel = await teamChannelId(api, env);
    if (teamChannel) {
      const note = await api("POST", `/channels/${teamChannel}/messages`, {
        content: [`**Help request** in <#${threadId}>${project ? ` · ${project.label}` : ""}`, `From <@${user.id}>${name ? ` (${name})` : ""}`, `Email for this request: ${email}`, hubLine].join("\n"),
        allowed_mentions: { parse: [] },
      }).catch(() => null);
      noted = Boolean(note?.ok);
    }
  }

  const core = await coreRoleId(api, env);
  const tag = core ? `<@&${core}>` : "Core Team";
  const lines = [
    `**${oneLineTitle}**`,
    `Asked by <@${user.id}>${project ? ` · Project: ${project.label}` : ""}`,
    "",
    details.slice(0, DETAILS_MAX),
    "",
    `${tag}, please help out here${noted ? " (their email and Expert Hub profile are in #team)" : ""}. <@${user.id}>, reply in this thread with anything else (never emails, passwords, OTPs or ID numbers).`,
  ];
  if (askToJoin) lines.push("", `<@${user.id}>, we couldn't find your email on the Expert Hub. Please create your profile with it at ${JOIN_URL}, then reply "done" here so we can help faster.`);
  const msg = await api("POST", `/channels/${threadId}/messages`, {
    content: lines.join("\n"),
    allowed_mentions: { users: [user.id], roles: core ? [core] : [] },
  });

  // On record in the hub (with the email), whatever happened in Discord.
  if (hub) {
    await hub
      .log(match?.id ?? verified?.expertId ?? null, `Discord help request "${oneLineTitle}"${project ? ` (${project.label})` : ""} from ${name ?? user.id}${email ? `, email ${maskEmail(email)}` : ""}`, {
        email,
        threadUrl,
        project: project?.value ?? null,
        discordUserId: user.id,
      })
      .catch(() => {});
  }

  if (!msg.ok) return `Your thread is open but the details didn't post (Discord answered ${msg.status}). Please add them here: ${threadUrl}`;
  let reply = `Thanks! Your question is in #help${project ? ` under ${project.label}` : ""} and the Core Team has been tagged: ${threadUrl}`;
  if (email) reply += " Only the team sees your email.";
  if (askToJoin) reply += ` We couldn't find that email on the Expert Hub: create your profile with it at ${JOIN_URL} so we can help faster.`;
  return reply;
}
