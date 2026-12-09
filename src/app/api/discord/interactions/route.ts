// Discord's interactions endpoint (set in the Discord developer portal → General Information →
// Interactions Endpoint URL: https://experts.fynolabs.si/api/discord/interactions).
// Discord signs every request; anything unsigned gets a 401. We answer at once with "thinking…" (only
// the member sees it), then do the work after the response and edit that reply (Discord allows 3 s).
import { after } from "next/server";
import { getDb } from "@/db/client";
import { runCommand, verifyDiscordSignature, type Interaction } from "@/lib/server/discord";
import { canAskForHelp, dbHelpHub, helpForm, HELP_MODAL_ID, submitHelp } from "@/lib/server/discord-help";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EPHEMERAL = 64;

export async function POST(req: Request) {
  const raw = await req.text();
  const ok = verifyDiscordSignature(
    process.env.DISCORD_PUBLIC_KEY ?? "",
    req.headers.get("x-signature-ed25519"),
    req.headers.get("x-signature-timestamp"),
    raw,
  );
  if (!ok) return new Response("Bad request signature", { status: 401 });
  // A signed request is only good for 5 minutes, so a captured one can't be replayed later.
  const ts = Number(req.headers.get("x-signature-timestamp"));
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) return new Response("Stale request", { status: 401 });

  let i: Interaction;
  try {
    i = JSON.parse(raw) as Interaction;
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }
  if (i.type === 1) return Response.json({ type: 1 }); // PING
  // /help opens its form at once (a form can't be deferred); only verified members can ask. The form's
  // project dropdown lists only the member's own projects (their P101... roles), read in under 2 s, and
  // the email field starts with the email they verified with when the hub answers within 1.2 s.
  if (i.type === 2 && i.data?.name === "help") {
    if (!canAskForHelp(i)) return Response.json({ type: 4, data: { content: "Please verify first: type `/verify` in #verify with your experts.fynolabs.si email, then try `/help` again.", flags: EPHEMERAL } });
    return Response.json(await helpForm(i, { hub: dbHelpHub(getDb) }));
  }
  const isHelpForm = i.type === 5 && i.data?.custom_id === HELP_MODAL_ID;
  if (i.type !== 2 && !isHelpForm) return Response.json({ type: 4, data: { content: "Not supported.", flags: EPHEMERAL } });

  after(async () => {
    let content: string;
    try {
      content = isHelpForm ? await submitHelp(i, { hub: dbHelpHub(getDb) }) : await runCommand(i, { db: await getDb() });
    } catch (e) {
      // The name only: a database error's text can carry the query's values (an email).
      console.error(`[expert-hub] Discord interaction failed: ${e instanceof Error ? e.name : "error"}`);
      content = "Something went wrong on our side. Please try again in a minute.";
    }
    const appId = i.application_id ?? process.env.DISCORD_APPLICATION_ID;
    if (!appId || !i.token) return;
    await fetch(`https://discord.com/api/v10/webhooks/${appId}/${i.token}/messages/@original`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
    }).catch((e) => console.error("discord reply failed", e));
  });
  // Deferred reply, only visible to the member.
  return Response.json({ type: 5, data: { flags: EPHEMERAL } });
}
