// Discord help desk (2 Dec 2026, Prashant: "in help, a user submits one query title, the thread holds
// its description, and the Core Team is tagged to help them out").
//   /help  → a short form (project + title + details) opens in Discord
//   submit → the bot opens a public thread in #help named after the project and the title, posts the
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
// Settings: DISCORD_BOT_TOKEN, DISCORD_GUILD_ID, DISCORD_EXPERT_ROLE_ID; optional DISCORD_HELP_CHANNEL_ID
// and DISCORD_CORE_ROLE_ID (otherwise found by name: the channel ending "help", the role "Core Team").
import type { Interaction, SubmittedComponent } from "@/lib/server/discord";

type Env = Record<string, string | undefined>;

export const HELP_MODAL_ID = "fyno_help";
export const TITLE_MAX = 90;
export const DETAILS_MAX = 1500;
const API = "https://discord.com/api/v10";
const DEFAULT_HELP_CHANNEL = "1576982904112812123";

// ---------------------------------------------------------------- projects

/** Project role on Discord → what members see in the picker. A new project role works without a line here (it shows as its code). */
export const PROJECT_LABELS: Record<string, { label: string; description: string }> = {
  P101: { label: "P101 · PDF QA", description: "PDF Annotation QA Reviewer" },
  P102: { label: "P102 · Customer Service (US)", description: "Customer Service Agent, US English voice" },
  P103: { label: "P103 · PhD Evaluators (coding)", description: "PhD Domain Evaluators, coding" },
  P104: { label: "P104 · Multilingual Transcription", description: "Multilingual Transcription Reviewer" },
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

/** The form Discord shows when someone types /help: their projects first, then the question. */
export function helpModal(projects: HelpProject[] = [{ ...GENERAL }]) {
  const choices = projects.length ? projects.slice(0, 25) : [{ ...GENERAL }];
  const single = choices.length === 1;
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

/** /help: the form with the member's projects. Never throws; if Discord is slow, the picker offers General. */
export async function helpForm(i: Interaction, deps: { env?: Env; api?: HelpApi } = {}) {
  const projects = await memberProjects(i, deps).catch(() => null);
  return helpModal(projects ?? [{ ...GENERAL }]);
}

async function coreRoleId(api: HelpApi, env: Env): Promise<string | null> {
  if (env.DISCORD_CORE_ROLE_ID) return env.DISCORD_CORE_ROLE_ID;
  const roles = await guildRoles(api, env);
  return roles?.find(isCoreTeam)?.id ?? null;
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

  const channel = env.DISCORD_HELP_CHANNEL_ID || DEFAULT_HELP_CHANNEL;
  const thread = await api("POST", `/channels/${channel}/threads`, { name: threadName(onProject ? `${onProject} · ${title}` : title), type: 11, auto_archive_duration: 10080, invitable: true });
  if (!thread.ok) return `We couldn't open your help thread (Discord answered ${thread.status}). Please message the Core Team directly.`;
  const { id: threadId } = (await thread.json()) as { id: string };

  const core = await coreRoleId(api, env);
  const tag = core ? `<@&${core}>` : "Core Team";
  const body = [
    `**${title.replace(/[\r\n]+/g, " ").slice(0, TITLE_MAX)}**`,
    `Asked by <@${user.id}>${project ? ` · Project: ${project.label}` : ""}`,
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
  return `Thanks! Your question is in #help${project ? ` under ${project.label}` : ""} and the Core Team has been tagged: https://discord.com/channels/${env.DISCORD_GUILD_ID}/${threadId}`;
}
