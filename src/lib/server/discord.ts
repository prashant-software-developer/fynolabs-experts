// Discord email verification (1 Dec 2026, Prashant: "ask an email whenever a new person joins, and
// verify accordingly"). New members only see #verify. There they run:
//   /verify email:<the email they use on experts.fynolabs.si>  → we email a 6-digit code (15 minutes)
//   /code code:<123456>                                        → their Discord account is linked to that
//                                                               expert, and they get the Expert role.
// Discord never shows server owners members' emails, so this is how we match people by email.
// It runs as a Discord "interactions endpoint" (POST /api/discord/interactions), signed by Discord with
// Ed25519; nothing runs all the time. Replies are only visible to the person (ephemeral).
// Settings (Vercel and .env.local): DISCORD_PUBLIC_KEY, DISCORD_APPLICATION_ID, DISCORD_BOT_TOKEN,
// DISCORD_GUILD_ID, DISCORD_EXPERT_ROLE_ID. Codes are hashed with AUTH_SECRET.
import { createHash, createPublicKey, randomInt, timingSafeEqual, verify } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import { activity, discordLinks, experts } from "@/db/schema";
import { COMMUNITY } from "@/lib/community";
import { normalizeEmail } from "@/lib/normalize";
import { maskEmail } from "@/lib/auth/permissions";
import { brandedEmail, sendEmail } from "@/lib/server/email";
import { overLimit, recordAttempt } from "@/lib/server/rate-limit";
import { discordRoleApi, grantProjectRoles, type RoleApi } from "@/lib/server/discord-project-roles";

export const CODE_MINUTES = 15;
export const MAX_ATTEMPTS = 5;
export const MAX_SENDS_PER_HOUR = 3;
const JOIN_URL = "https://experts.fynolabs.si/join";
const DISCORD_INVITE = COMMUNITY.discord;

type Env = Record<string, string | undefined>;

// ---------------------------------------------------------------- request signatures

const ED25519_DER_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

/** True when Discord signed this request (Ed25519 over timestamp + raw body with the app's public key). */
export function verifyDiscordSignature(publicKeyHex: string, signatureHex: string | null, timestamp: string | null, rawBody: string): boolean {
  if (!publicKeyHex || !signatureHex || !timestamp) return false;
  if (!/^[0-9a-f]{64}$/i.test(publicKeyHex) || !/^[0-9a-f]{128}$/i.test(signatureHex)) return false;
  try {
    const key = createPublicKey({ key: Buffer.concat([ED25519_DER_PREFIX, Buffer.from(publicKeyHex, "hex")]), format: "der", type: "spki" });
    return verify(null, Buffer.from(timestamp + rawBody), key, Buffer.from(signatureHex, "hex"));
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- the interaction itself

/** A submitted form field: a text input (value) or a dropdown (values), inside a Label (component) or an action row (components). */
export type SubmittedComponent = {
  type?: number;
  id?: number;
  custom_id?: string;
  value?: unknown;
  values?: unknown[];
  component?: SubmittedComponent;
  components?: SubmittedComponent[];
};

export type Interaction = {
  type: number;
  id?: string;
  token?: string;
  application_id?: string;
  guild_id?: string;
  channel_id?: string;
  member?: { user?: { id: string; username?: string; global_name?: string | null }; roles?: string[] };
  user?: { id: string; username?: string; global_name?: string | null };
  data?: {
    name?: string;
    options?: { name: string; value?: unknown }[];
    /** Form (modal) submissions: which form, and its fields. */
    custom_id?: string;
    components?: SubmittedComponent[];
  };
};

export type Deps = {
  db: DB;
  env?: Env;
  now?: Date;
  /** Gives the Expert role (tests pass a fake). Returns an error message, or null when it worked. */
  addRole?: (userId: string) => Promise<string | null>;
  /** Gives project roles (P101...) after /code; tests pass a fake. Defaults to the real API when the bot is set up. */
  roleApi?: RoleApi | null;
  /** The code (tests pass a fixed one). */
  makeCode?: () => string;
};

const option = (i: Interaction, name: string) => {
  const v = i.data?.options?.find((o) => o.name === name)?.value;
  return typeof v === "string" ? v.trim() : "";
};

function hashCode(code: string, discordUserId: string, env: Env): string {
  const secret = env.AUTH_SECRET || env.NEXTAUTH_SECRET || "fynolabs-discord";
  return createHash("sha256").update(`${secret}:${discordUserId}:${code}`).digest("hex");
}

const sameHash = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Adds the Expert role through Discord's API with the bot token. */
export function discordRoleAdder(env: Env = process.env) {
  return async (userId: string): Promise<string | null> => {
    const { DISCORD_BOT_TOKEN: token, DISCORD_GUILD_ID: guild, DISCORD_EXPERT_ROLE_ID: role } = env;
    if (!token || !guild || !role) return "Discord isn't fully set up on our side (bot token, server or role).";
    const res = await fetch(`https://discord.com/api/v10/guilds/${guild}/members/${userId}/roles/${role}`, {
      method: "PUT",
      headers: { Authorization: `Bot ${token}`, "X-Audit-Log-Reason": "Email verified on experts.fynolabs.si" },
    });
    return res.ok ? null : `Discord answered ${res.status} when giving the role.`;
  };
}

async function log(db: DB, kind: string, expertId: string | null, summary: string) {
  try {
    await db.insert(activity).values({ entityType: "expert", entityId: expertId ?? "unknown", actorEmail: "discord-verify", action: kind, detail: { summary } });
  } catch {
    // The activity log is a nice-to-have here; verification still works without it.
  }
}

/** /verify email:<email>: find the expert, send a code. Returns the reply text. */
export async function startVerification(i: Interaction, deps: Deps): Promise<string> {
  const { db } = deps;
  const env = deps.env ?? process.env;
  const now = deps.now ?? new Date();
  const user = i.member?.user ?? i.user;
  if (!user?.id) return "Please run this command inside the FynoLabs server.";
  const email = normalizeEmail(option(i, "email"));
  if (!email) return "That doesn't look like an email address. Try again: `/verify email:you@example.com`.";

  const [link] = await db.select().from(discordLinks).where(eq(discordLinks.discordUserId, user.id)).limit(1);
  if (link?.verifiedAt) return `You're already verified as ${maskEmail(link.email)}. If that's wrong, write to hello@fynolabs.si.`;

  const [expert] = await db
    .select({ id: experts.id, fullName: experts.fullName })
    .from(experts)
    .where(sql`lower(${experts.email}) = ${email}`)
    .limit(1);
  if (!expert) {
    return `We couldn't find ${maskEmail(email)} on experts.fynolabs.si. Create your profile with that email first (${JOIN_URL}), then run \`/verify\` again.`;
  }
  const [taken] = await db
    .select({ id: discordLinks.id })
    .from(discordLinks)
    .where(and(eq(discordLinks.expertId, expert.id), sql`${discordLinks.verifiedAt} is not null`))
    .limit(1);
  if (taken) return "That email is already linked to another Discord account. If that's not you, write to hello@fynolabs.si.";

  // At most 3 codes an hour per Discord account.
  const windowStart = link?.codesWindowStart && now.getTime() - link.codesWindowStart.getTime() < 3_600_000 ? link.codesWindowStart : now;
  const sentInWindow = windowStart === now ? 0 : (link?.codesSent ?? 0);
  if (sentInWindow >= MAX_SENDS_PER_HOUR) return "You've asked for several codes already. Please wait an hour, or use the last code we sent.";

  // And at most a few emails an hour to any one address, whichever Discord account asks (the same
  // limit as the site's own code emails), so nobody can flood someone's inbox from several accounts.
  if (await overLimit(db, "mail_email", email, now)) return "We've sent several codes to that email already. Please wait an hour, or use the last code we sent.";

  const code = (deps.makeCode ?? (() => String(randomInt(0, 1_000_000)).padStart(6, "0")))();
  const values = {
    discordUsername: user.global_name || user.username || null,
    email,
    expertId: expert.id,
    codeHash: hashCode(code, user.id, env),
    codeExpiresAt: new Date(now.getTime() + CODE_MINUTES * 60_000),
    codeAttempts: 0,
    codesSent: sentInWindow + 1,
    codesWindowStart: windowStart,
    updatedAt: now,
  };
  if (link) await db.update(discordLinks).set(values).where(eq(discordLinks.id, link.id));
  else await db.insert(discordLinks).values({ discordUserId: user.id, ...values });

  const first = expert.fullName.split(/\s+/)[0] || "there";
  await recordAttempt(db, "mail_email", email, now);
  // The same branded layout as the site's sign-up code email (1 Dec 2026, Prashant): FynoLabs at the
  // top, a short heading, the code large, what to type, and the "ignore it" line at the bottom.
  const body = brandedEmail({
    siteName: "FynoLabs",
    heading: "Verify your FynoLabs Discord",
    paragraphs: [`Hi ${first},`, `Here's your code to join the FynoLabs Discord as an expert. It works for ${CODE_MINUTES} minutes.`, `In Discord, type /code code:${code}`],
    code,
    button: { label: "Open the FynoLabs Discord", url: DISCORD_INVITE },
    footer: "If you didn't ask for this, you can ignore this email. Team FynoLabs",
  });
  const sent = await sendEmail({ to: email, subject: `${code} is your FynoLabs Discord code`, ...body });
  if (!sent.sent) return "We couldn't send the email just now. Please try again in a few minutes.";
  await log(db, "discord.code_sent", expert.id, `Discord code sent to ${maskEmail(email)} for ${values.discordUsername ?? user.id}`);
  return `We sent a 6-digit code to ${maskEmail(email)}. Type \`/code\` and paste it within ${CODE_MINUTES} minutes. Check Spam if you don't see it.`;
}

/** /code code:<123456>: check the code, link the account, give the Expert role. Returns the reply text. */
export async function finishVerification(i: Interaction, deps: Deps): Promise<string> {
  const { db } = deps;
  const env = deps.env ?? process.env;
  const now = deps.now ?? new Date();
  const user = i.member?.user ?? i.user;
  if (!user?.id) return "Please run this command inside the FynoLabs server.";
  const code = option(i, "code").replace(/\s+/g, "");
  const [link] = await db.select().from(discordLinks).where(eq(discordLinks.discordUserId, user.id)).limit(1);
  if (link?.verifiedAt) return `You're already verified as ${maskEmail(link.email)}.`;
  if (!link?.codeHash || !link.codeExpiresAt) return "Run `/verify email:you@example.com` first, then use the code we email you.";
  if (link.codeExpiresAt.getTime() < now.getTime()) return "That code has expired. Run `/verify` again for a new one.";
  if (link.codeAttempts >= MAX_ATTEMPTS) return "Too many wrong tries. Run `/verify` again for a new code.";
  if (!/^\d{6}$/.test(code) || !sameHash(hashCode(code, user.id, env), link.codeHash)) {
    await db.update(discordLinks).set({ codeAttempts: link.codeAttempts + 1, updatedAt: now }).where(eq(discordLinks.id, link.id));
    const left = MAX_ATTEMPTS - link.codeAttempts - 1;
    return left > 0 ? `That code isn't right. ${left} ${left === 1 ? "try" : "tries"} left.` : "That code isn't right. Run `/verify` again for a new code.";
  }
  await db
    .update(discordLinks)
    .set({ verifiedAt: now, codeHash: null, codeExpiresAt: null, codeAttempts: 0, discordUsername: user.global_name || user.username || link.discordUsername, updatedAt: now })
    .where(eq(discordLinks.id, link.id));
  const roleError = await (deps.addRole ?? discordRoleAdder(env))(user.id);
  await log(db, "discord.verified", link.expertId, `Discord ${user.global_name || user.username || user.id} verified as ${maskEmail(link.email)}${roleError ? ` (role not given: ${roleError})` : ""}`);
  // Already in a project (signed before verifying on Discord)? Open its channels too (3 Dec 2026).
  const projects = link.expertId ? await grantProjectRoles(db, deps.roleApi === undefined ? discordRoleApi(env) : deps.roleApi, link.expertId) : { given: 0, failed: [] };
  if (roleError) return "Your email is verified. We couldn't give you access automatically, so the team has been told and will add you shortly.";
  if (projects.given) return "You're verified. Welcome to FynoLabs! The community channels and your project's channels are open to you now.";
  return "You're verified. Welcome to FynoLabs! The community channels are open to you now.";
}

/** Which command this is, and the reply for anything we don't handle. */
export async function runCommand(i: Interaction, deps: Deps): Promise<string> {
  const name = i.data?.name;
  if (name === "verify") return startVerification(i, deps);
  if (name === "code") return finishVerification(i, deps);
  return "Unknown command.";
}

/** The slash commands to register with Discord (scripts/discord-commands.ts). */
export const COMMANDS = [
  {
    name: "verify",
    description: "Verify with the email you use on experts.fynolabs.si",
    type: 1,
    options: [{ type: 3, name: "email", description: "Your email on experts.fynolabs.si", required: true }],
  },
  {
    name: "code",
    description: "Enter the 6-digit code we emailed you",
    type: 1,
    options: [{ type: 3, name: "code", description: "The 6-digit code", required: true, min_length: 6, max_length: 6 }],
  },
  {
    name: "help",
    description: "Ask the FynoLabs team a question (opens a thread in #help)",
    type: 1,
  },
];
