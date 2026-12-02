// Discord help desk (src/lib/server/discord-help.ts): /help opens a form for verified members, and the
// submitted form becomes a thread in #help with the details, the member and @Core Team tagged.
import { describe, expect, it } from "vitest";
import { canAskForHelp, helpModal, HELP_MODAL_ID, submitHelp, threadName, type HelpApi } from "@/lib/server/discord-help";
import { COMMANDS, type Interaction } from "@/lib/server/discord";

const ENV = { DISCORD_BOT_TOKEN: "t", DISCORD_GUILD_ID: "g1", DISCORD_HELP_CHANNEL_ID: "help1" };
const form = (title: string, details: string): Interaction => ({
  type: 5,
  member: { user: { id: "u1", username: "asha" }, roles: ["expert"] },
  data: { custom_id: HELP_MODAL_ID, components: [{ components: [{ custom_id: "title", value: title }] }, { components: [{ custom_id: "details", value: details }] }] },
});

function fakeApi(fail?: string) {
  const calls: { method: string; path: string; body?: any }[] = [];
  const api: HelpApi = async (method, path, body) => {
    calls.push({ method, path, body });
    const ok = !(fail && path.includes(fail));
    const json = async () => (path.endsWith("/roles") ? [{ id: "r9", name: "Core Team" }, { id: "r1", name: "Expert" }] : { id: "th1" });
    return { ok, status: ok ? 200 : 403, json };
  };
  return { api, calls };
}

describe("/help", () => {
  it("is registered and opens a two-field form", () => {
    expect(COMMANDS.map((c) => c.name)).toContain("help");
    const m = helpModal();
    expect(m.type).toBe(9);
    expect(m.data.custom_id).toBe(HELP_MODAL_ID);
    expect(m.data.components.map((r) => r.components[0].custom_id)).toEqual(["title", "details"]);
  });

  it("only members with a role (verified or team) can ask", () => {
    expect(canAskForHelp({ type: 2, member: { roles: [] } })).toBe(false);
    expect(canAskForHelp({ type: 2, member: { roles: ["expert"] } })).toBe(true);
  });

  it("opens a thread named after the title and tags the member and the Core Team", async () => {
    const { api, calls } = fakeApi();
    const reply = await submitHelp(form("No SME Careers login yet", "I signed all three documents yesterday but no email arrived."), { env: ENV, api });
    expect(reply).toContain("https://discord.com/channels/g1/th1");
    const thread = calls.find((c) => c.path === "/channels/help1/threads")!;
    expect(thread.body).toMatchObject({ name: "❓ No SME Careers login yet", type: 11 });
    const msg = calls.find((c) => c.path === "/channels/th1/messages")!;
    expect(msg.body.content).toContain("<@&r9>");
    expect(msg.body.content).toContain("<@u1>");
    expect(msg.body.content).toContain("no email arrived");
    expect(msg.body.allowed_mentions).toEqual({ users: ["u1"], roles: ["r9"] });
  });

  it("keeps mentions out of the thread name and stops on short input or Discord errors", async () => {
    expect(threadName("Help @everyone <@123>\nnow")).toBe("❓ Help everyone now");
    expect(threadName("x".repeat(200)).length).toBe(100);
    const { api } = fakeApi();
    expect(await submitHelp(form("hi", "short"), { env: ENV, api })).toContain("try `/help` again");
    const failing = fakeApi("/threads");
    expect(await submitHelp(form("A real question", "With enough detail here."), { env: ENV, api: failing.api })).toContain("Discord answered 403");
    expect(await submitHelp(form("A real question", "With enough detail here."), { env: {}, api })).toContain("isn't fully set up");
  });
});
