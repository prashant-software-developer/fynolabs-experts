// Discord help desk (src/lib/server/discord-help.ts): /help opens a form for verified members, with a
// project dropdown that lists only the member's own projects (their P101... roles) and an email field,
// and the submitted form becomes a thread in #help named after the project and title, with the member
// and @Core Team tagged. The email goes to the team-only #team channel, never to the public thread.
import { beforeEach, describe, expect, it } from "vitest";
import {
  ADMIN_EXPERT_URL,
  canAskForHelp,
  clearHelpRolesCache,
  GENERAL,
  helpForm,
  helpModal,
  helpProjects,
  HELP_MODAL_ID,
  JOIN_URL,
  submitHelp,
  threadName,
  type GuildRole,
  type HelpApi,
  type HelpHub,
} from "@/lib/server/discord-help";
import { COMMANDS, type Interaction } from "@/lib/server/discord";

const ENV = { DISCORD_BOT_TOKEN: "t", DISCORD_GUILD_ID: "g1", DISCORD_HELP_CHANNEL_ID: "help1" };
const ROLES: GuildRole[] = [
  { id: "r9", name: "Core Team" },
  { id: "r1", name: "Expert" },
  { id: "p1", name: "P101" },
  { id: "p2", name: "P102" },
  { id: "p4", name: "P104" },
  { id: "p9", name: "P199" },
];
const CHANNELS = [
  { id: "c1", name: "general", type: 0 },
  { id: "cat", name: "Team", type: 4 },
  { id: "team1", name: "team", type: 0 },
  { id: "ops", name: "ops-log", type: 0 },
];

/** An older form (before the picker): fields in action rows, no project, no email. */
const form = (title: string, details: string): Interaction => ({
  type: 5,
  member: { user: { id: "u1", username: "asha" }, roles: ["r1", "p1"] },
  data: { custom_id: HELP_MODAL_ID, components: [{ components: [{ custom_id: "title", value: title }] }, { components: [{ custom_id: "details", value: details }] }] },
});

/** Today's form: every field inside a Label, the project as a dropdown, the email as a text field (left out to mimic a form opened before it existed). */
const labelled = (project: string, title: string, details: string, roles = ["r1", "p1"], email?: string): Interaction => ({
  type: 5,
  member: { user: { id: "u1", username: "asha" }, roles },
  data: {
    custom_id: HELP_MODAL_ID,
    components: [
      { type: 18, id: 1, component: { type: 3, id: 2, custom_id: "project", values: [project] } },
      ...(email === undefined ? [] : [{ type: 18, id: 7, component: { type: 4, id: 8, custom_id: "email", value: email } }]),
      { type: 18, id: 3, component: { type: 4, id: 4, custom_id: "title", value: title } },
      { type: 18, id: 5, component: { type: 4, id: 6, custom_id: "details", value: details } },
    ],
  },
});

function fakeApi(fail?: string) {
  const calls: { method: string; path: string; body?: any }[] = [];
  const api: HelpApi = async (method, path, body) => {
    calls.push({ method, path, body });
    const ok = !(fail && path.includes(fail));
    const json = async () => (path.endsWith("/roles") ? ROLES : path.endsWith("/channels") ? CHANNELS : { id: "th1" });
    return { ok, status: ok ? 200 : 403, json };
  };
  return { api, calls };
}

/** The Expert Hub side: who verified on Discord with which email, and which emails have a profile. */
function fakeHub(opts: { verified?: { email: string; expertId: string | null } | null; experts?: Record<string, string> } = {}) {
  const logs: { entityId: string | null; summary: string; detail: Record<string, unknown> }[] = [];
  const hub: HelpHub = {
    verified: async () => opts.verified ?? null,
    expertByEmail: async (email) => (opts.experts?.[email] ? { id: opts.experts[email] } : null),
    log: async (entityId, summary, detail) => {
      logs.push({ entityId, summary, detail });
    },
  };
  return { hub, logs };
}

const ask = (email: string) => labelled("P101", "No projects on SME Careers", "I logged in but it only says No projects yet.", ["r1", "p1"], email);
const emailField = (m: ReturnType<typeof helpModal>) => m.data.components[1].component as { custom_id: string; required: boolean; max_length: number; value?: string };

beforeEach(() => clearHelpRolesCache());

describe("/help", () => {
  it("is registered and opens a form: project dropdown, email, title, details", () => {
    expect(COMMANDS.map((c) => c.name)).toContain("help");
    const m = helpModal([{ value: "P101", label: "P101 · PDF QA", description: "PDF Annotation QA Reviewer" }, { ...GENERAL }]);
    expect(m.type).toBe(9);
    expect(m.data.custom_id).toBe(HELP_MODAL_ID);
    expect(m.data.components.map((c) => c.type)).toEqual([18, 18, 18, 18]);
    expect(m.data.components.map((c) => c.component.custom_id)).toEqual(["project", "email", "title", "details"]);
    const select = m.data.components[0].component as { type: number; required: boolean; options: { label: string; value: string; default?: boolean }[] };
    expect(select.type).toBe(3);
    expect(select.required).toBe(true);
    expect(select.options.map((o) => o.label)).toEqual(["P101 · PDF QA", "General (not about a project)"]);
    expect(select.options.some((o) => o.default)).toBe(false);
    // Labels hold the visible text; Discord limits a Label to 45 characters and its description to 100.
    for (const c of m.data.components) {
      expect(c.label.length).toBeLessThanOrEqual(45);
      expect((c.description ?? "").length).toBeLessThanOrEqual(100);
      expect("label" in c.component).toBe(false);
    }
  });

  it("a single choice comes ready selected", () => {
    const m = helpModal([{ value: "P101", label: "P101 · PDF QA" }]);
    expect((m.data.components[0].component as { options: { default?: boolean }[] }).options[0].default).toBe(true);
  });

  it("asks for the email, filled in with the one they verified on Discord", async () => {
    const blank = emailField(helpModal([{ ...GENERAL }]));
    expect(blank).toMatchObject({ custom_id: "email", required: true, max_length: 254 });
    expect(blank.value).toBeUndefined();
    const member: Interaction = { type: 2, member: { user: { id: "u1" }, roles: ["r1", "p1"] } };
    const { api } = fakeApi();
    expect(emailField(await helpForm(member, { env: ENV, api, hub: fakeHub({ verified: { email: "asha@example.com", expertId: "e1" } }).hub })).value).toBe("asha@example.com");
    // A hub that fails or is slow leaves it empty, and the form still opens with the projects.
    const broken: HelpHub = { verified: async () => Promise.reject(new Error("db down")), expertByEmail: async () => null, log: async () => {} };
    const m2 = await helpForm(member, { env: ENV, api, hub: broken });
    expect(emailField(m2).value).toBeUndefined();
    expect((m2.data.components[0].component as { options: { value: string }[] }).options.map((o) => o.value)).toEqual(["P101"]);
    const slow: HelpHub = { verified: () => new Promise(() => {}), expertByEmail: async () => null, log: async () => {} };
    expect(emailField(await helpForm(member, { env: ENV, api, hub: slow, emailWaitMs: 20 })).value).toBeUndefined();
  });

  it("lists only the member's own projects; none → General; the Core Team sees them all", () => {
    expect(helpProjects(["r1", "p1"], ROLES)).toEqual([{ value: "P101", label: "P101 · PDF QA", description: "PDF Annotation QA Reviewer" }]);
    expect(helpProjects(["r1"], ROLES).map((p) => p.value)).toEqual(["general"]);
    expect(helpProjects(["r9"], ROLES).map((p) => p.value)).toEqual(["P101", "P102", "P104", "P199", "general"]);
    expect(helpProjects(["p4"], ROLES)).toEqual([{ value: "P104", label: "P104 · Multilingual Transcription", description: "Multilingual Transcription Reviewer" }]);
    // A project role with no label yet still works, shown as its code.
    expect(helpProjects(["p9"], ROLES)).toEqual([{ value: "P199", label: "P199" }]);
  });

  it("opens the form with the member's projects, and with General when Discord can't be read", async () => {
    const { api } = fakeApi();
    const m = await helpForm({ type: 2, member: { user: { id: "u1" }, roles: ["r1", "p1"] } }, { env: ENV, api });
    expect((m.data.components[0].component as { options: { value: string }[] }).options.map((o) => o.value)).toEqual(["P101"]);
    clearHelpRolesCache();
    const failing = fakeApi("/roles");
    const fallback = await helpForm({ type: 2, member: { user: { id: "u1" }, roles: ["r1", "p1"] } }, { env: ENV, api: failing.api });
    expect((fallback.data.components[0].component as { options: { value: string }[] }).options.map((o) => o.value)).toEqual(["general"]);
  });

  it("only members with a role (verified or team) can ask", () => {
    expect(canAskForHelp({ type: 2, member: { roles: [] } })).toBe(false);
    expect(canAskForHelp({ type: 2, member: { roles: ["expert"] } })).toBe(true);
  });

  it("files the question under the project: thread name, body and reply", async () => {
    const { api, calls } = fakeApi();
    const reply = await submitHelp(labelled("P101", "No SME Careers login yet", "I signed all three documents yesterday but no email arrived."), { env: ENV, api });
    expect(reply).toContain("under P101 · PDF QA");
    expect(reply).toContain("https://discord.com/channels/g1/th1");
    const thread = calls.find((c) => c.path === "/channels/help1/threads")!;
    expect(thread.body).toMatchObject({ name: "P101 · No SME Careers login yet", type: 11 });
    const msg = calls.find((c) => c.path === "/channels/th1/messages")!;
    expect(msg.body.content).toContain("Project: P101 · PDF QA");
    expect(msg.body.content).toContain("<@&r9>");
    expect(msg.body.content).toContain("<@u1>");
    expect(msg.body.allowed_mentions).toEqual({ users: ["u1"], roles: ["r9"] });
  });

  it("opens a project question in that project's own help channel, and General in #help", async () => {
    const calls: { method: string; path: string; body?: any }[] = [];
    const api: HelpApi = async (method, path, body) => {
      calls.push({ method, path, body });
      const json = async () => (path.endsWith("/roles") ? ROLES : path.endsWith("/channels") ? [...CHANNELS, { id: "p101h", name: "p101-help", type: 0 }] : { id: "th1" });
      return { ok: true, status: 200, json };
    };
    await submitHelp(labelled("P101", "No SME Careers login yet", "I signed all three documents yesterday but no email arrived."), { env: ENV, api });
    expect(calls.some((c) => c.path === "/channels/p101h/threads")).toBe(true);
    expect(calls.some((c) => c.path === "/channels/help1/threads")).toBe(false);
    calls.length = 0;
    await submitHelp(labelled("general", "Where do I verify?", "I joined today and only see the verify channel.", ["r1"]), { env: ENV, api });
    expect(calls.some((c) => c.path === "/channels/help1/threads")).toBe(true);
  });

  it("gives the email to the team in #team, never in the public thread", async () => {
    const { api, calls } = fakeApi();
    const { hub, logs } = fakeHub({ verified: { email: "asha@example.com", expertId: "e1" }, experts: { "asha@example.com": "e1" } });
    const reply = await submitHelp(ask("Asha@Example.com"), { env: ENV, api, hub });
    expect(reply).toContain("Only the team sees your email");
    expect(reply).not.toContain(JOIN_URL);
    const note = calls.find((c) => c.path === "/channels/team1/messages")!;
    expect(note.body.content).toContain("Email for this request: asha@example.com");
    expect(note.body.content).toContain(`Expert Hub: ${ADMIN_EXPERT_URL}e1`);
    expect(note.body.content).toContain("<#th1> · P101 · PDF QA");
    expect(note.body.allowed_mentions).toEqual({ parse: [] });
    const msg = calls.find((c) => c.path === "/channels/th1/messages")!;
    expect(msg.body.content).not.toMatch(/asha@example\.com/i);
    expect(msg.body.content).toContain("are in #team");
    expect(msg.body.content).toContain("never emails, passwords, OTPs or ID numbers");
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ entityId: "e1", detail: { email: "asha@example.com", threadUrl: "https://discord.com/channels/g1/th1", project: "P101", discordUserId: "u1" } });
    expect(logs[0].summary).not.toContain("asha@example.com");
  });

  it("asks them to create an Expert Hub profile when we know of none", async () => {
    const { api, calls } = fakeApi();
    const reply = await submitHelp(ask("new@example.com"), { env: ENV, api, hub: fakeHub().hub });
    expect(reply).toContain(JOIN_URL);
    const msg = calls.find((c) => c.path === "/channels/th1/messages")!;
    expect(msg.body.content).toContain(`create your profile with it at ${JOIN_URL}`);
    expect(msg.body.content).not.toContain("new@example.com");
    expect(calls.find((c) => c.path === "/channels/team1/messages")!.body.content).toContain("no profile yet");
  });

  it("a verified member who gives another email isn't asked to sign up again", async () => {
    const { api, calls } = fakeApi();
    const reply = await submitHelp(ask("asha.work@company.com"), { env: ENV, api, hub: fakeHub({ verified: { email: "asha@example.com", expertId: "e1" } }).hub });
    expect(reply).not.toContain(JOIN_URL);
    expect(calls.find((c) => c.path === "/channels/th1/messages")!.body.content).not.toContain(JOIN_URL);
    const note = calls.find((c) => c.path === "/channels/team1/messages")!.body.content as string;
    expect(note).toContain("Email for this request: asha.work@company.com");
    expect(note).toContain("Verified on Discord as a•••@example.com");
    expect(note).toContain(`${ADMIN_EXPERT_URL}e1`);
  });

  it("stops on an email typo and gives their words back", async () => {
    const { api, calls } = fakeApi();
    const reply = await submitHelp(ask("asha.gmail.com"), { env: ENV, api, hub: fakeHub().hub });
    expect(reply).toContain("doesn't look right");
    expect(reply).toContain("No projects on SME Careers");
    expect(reply).toContain("I logged in but it only says No projects yet.");
    expect(calls.some((c) => c.path.endsWith("/threads"))).toBe(false);
  });

  it("uses DISCORD_TEAM_CHANNEL_ID when set, and still opens the thread if #team can't be reached", async () => {
    const set = fakeApi();
    await submitHelp(ask("asha@example.com"), { env: { ...ENV, DISCORD_TEAM_CHANNEL_ID: "t9" }, api: set.api, hub: fakeHub().hub });
    expect(set.calls.some((c) => c.path === "/channels/t9/messages")).toBe(true);
    // The only guild channel list read is the project help-channel lookup, not a #team lookup.
    expect(set.calls.filter((c) => c.path.endsWith("/channels")).length).toBe(1);
    const { api, calls } = fakeApi("/channels/team1");
    const { hub, logs } = fakeHub({ experts: { "asha@example.com": "e1" } });
    const reply = await submitHelp(ask("asha@example.com"), { env: ENV, api, hub });
    expect(reply).toContain("Thanks!");
    expect(calls.find((c) => c.path === "/channels/th1/messages")!.body.content).not.toContain("#team");
    expect(logs[0].detail.email).toBe("asha@example.com");
  });

  it("General keeps the plain title", async () => {
    const { api, calls } = fakeApi();
    await submitHelp(labelled("general", "Which email should I verify with?", "I have two emails registered on the portal.", ["r1"]), { env: ENV, api });
    expect(calls.find((c) => c.path === "/channels/help1/threads")!.body.name).toBe("Which email should I verify with?");
    expect(calls.find((c) => c.path === "/channels/th1/messages")!.body.content).toContain("Project: General (not about a project)");
  });

  it("refuses a project that isn't the member's", async () => {
    const { api, calls } = fakeApi();
    const reply = await submitHelp(labelled("P102", "A question about P102", "Some detail about the question here."), { env: ENV, api });
    expect(reply).toContain("isn't one of yours");
    expect(calls.some((c) => c.path.endsWith("/threads"))).toBe(false);
  });

  it("keeps the question when Discord's roles can't be read at submit", async () => {
    const { api, calls } = fakeApi("/roles");
    const reply = await submitHelp(labelled("P101", "No SME Careers login yet", "I signed all three documents yesterday."), { env: ENV, api });
    expect(reply).toContain("Thanks!");
    expect(calls.find((c) => c.path === "/channels/help1/threads")!.body.name).toBe("P101 · No SME Careers login yet");
  });

  it("still takes a form opened before the picker (no project, no email)", async () => {
    const { api, calls } = fakeApi();
    const reply = await submitHelp(form("No SME Careers login yet", "I signed all three documents yesterday but no email arrived."), { env: ENV, api, hub: fakeHub().hub });
    expect(reply).toContain("https://discord.com/channels/g1/th1");
    expect(reply).not.toContain("Only the team sees your email");
    expect(calls.find((c) => c.path === "/channels/help1/threads")!.body.name).toBe("No SME Careers login yet");
    expect(calls.find((c) => c.path === "/channels/th1/messages")!.body.content).not.toContain("Project:");
    expect(calls.some((c) => c.path === "/channels/team1/messages")).toBe(false);
  });

  it("keeps mentions out of the thread name and stops on short input or Discord errors", async () => {
    expect(threadName("Help @everyone <@123>\nnow")).toBe("Help everyone now");
    expect(threadName("x".repeat(200)).length).toBe(100);
    const { api } = fakeApi();
    expect(await submitHelp(form("hi", "short"), { env: ENV, api })).toContain("try `/help` again");
    const failing = fakeApi("/threads");
    expect(await submitHelp(form("A real question", "With enough detail here."), { env: ENV, api: failing.api })).toContain("Discord answered 403");
    expect(await submitHelp(form("A real question", "With enough detail here."), { env: {}, api })).toContain("isn't fully set up");
  });
});
