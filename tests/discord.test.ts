// Discord email verification (src/lib/server/discord.ts): Discord's request signature, /verify sending a
// code to an expert's email, /code linking the account and giving the role, and the limits on both.
import { generateKeyPairSync, sign } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { PGlite } from "@electric-sql/pglite";
import { openTestDb } from "./fixtures/db";
import type { DB } from "@/db/client";
import { discordLinks, experts } from "@/db/schema";
import { testOutbox } from "@/lib/server/email";
import { finishVerification, MAX_ATTEMPTS, runCommand, startVerification, verifyDiscordSignature, type Interaction } from "@/lib/server/discord";
import { accessFor } from "@/lib/auth/account";

let db: DB;
let client: PGlite;
const ENV = { AUTH_SECRET: "test-secret" };
const NOW = new Date("2026-12-01T10:00:00Z");
const verifyCmd = (userId: string, email: string): Interaction => ({ type: 2, member: { user: { id: userId, username: `u${userId}` } }, data: { name: "verify", options: [{ name: "email", value: email }] } });
const codeCmd = (userId: string, code: string): Interaction => ({ type: 2, member: { user: { id: userId, username: `u${userId}` } }, data: { name: "code", options: [{ name: "code", value: code }] } });

beforeAll(async () => {
  process.env.HUB_TEST_MAIL = "memory";
  ({ db, client } = await openTestDb());
  await db.insert(experts).values([
    { fullName: "Asha Verma", email: "asha@example.com" },
    { fullName: "Ben Roy", email: "ben@example.com" },
  ]);
});
afterAll(async () => {
  await client.close();
});

describe("Discord request signature", () => {
  it("accepts Discord's Ed25519 signature and rejects anything else", () => {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const raw = (publicKey.export({ format: "der", type: "spki" }) as Buffer).subarray(-32).toString("hex");
    const ts = "1733040000";
    const body = JSON.stringify({ type: 1 });
    const sig = sign(null, Buffer.from(ts + body), privateKey).toString("hex");
    expect(verifyDiscordSignature(raw, sig, ts, body)).toBe(true);
    expect(verifyDiscordSignature(raw, sig, ts, body + " ")).toBe(false);
    expect(verifyDiscordSignature(raw, sig, "1733040001", body)).toBe(false);
    expect(verifyDiscordSignature(raw, null, ts, body)).toBe(false);
    expect(verifyDiscordSignature("", sig, ts, body)).toBe(false);
  });

  it("the endpoint is open to Discord (the route checks the signature)", () => {
    expect(accessFor("/api/discord/interactions", "guest")).toEqual({ kind: "next" });
    expect(accessFor("/api/discord/other", "guest")).toEqual({ kind: "unauthorized" });
  });
});

describe("/verify and /code", () => {
  it("sends a code to an expert's email and links the account on the right code", async () => {
    const roles: string[] = [];
    const deps = { db, env: ENV, now: NOW, makeCode: () => "123456", addRole: async (id: string) => (roles.push(id), null) };
    const reply = await startVerification(verifyCmd("111", " Asha@Example.com "), deps);
    expect(reply).toContain("We sent a 6-digit code to a•••@example.com");
    const mail = testOutbox().at(-1)!;
    expect(mail.to).toBe("asha@example.com");
    expect(mail.text).toContain("123456");
    // The code is stored hashed, never in clear.
    const [row] = await db.select().from(discordLinks).where(eq(discordLinks.discordUserId, "111"));
    expect(row.codeHash).not.toContain("123456");

    expect(await finishVerification(codeCmd("111", "000000"), deps)).toContain("isn't right");
    expect(await finishVerification(codeCmd("111", "123456"), deps)).toContain("You're verified");
    expect(roles).toEqual(["111"]);
    const [linked] = await db.select().from(discordLinks).where(eq(discordLinks.discordUserId, "111"));
    expect(linked.verifiedAt).toEqual(NOW);
    expect(linked.codeHash).toBeNull();
    const [asha] = await db.select().from(experts).where(eq(experts.email, "asha@example.com"));
    expect(linked.expertId).toBe(asha.id);
    // Already verified; and the same email can't be claimed by another Discord account.
    expect(await startVerification(verifyCmd("111", "asha@example.com"), deps)).toContain("already verified");
    expect(await startVerification(verifyCmd("222", "asha@example.com"), deps)).toContain("already linked to another Discord account");
  });

  it("asks people who aren't on the hub to create a profile first, and checks the email's shape", async () => {
    const deps = { db, env: ENV, now: NOW, makeCode: () => "111111" };
    expect(await startVerification(verifyCmd("333", "nobody@example.com"), deps)).toContain("Create your profile with that email first");
    expect(await startVerification(verifyCmd("333", "not-an-email"), deps)).toContain("doesn't look like an email");
    expect(await finishVerification(codeCmd("333", "111111"), deps)).toContain("Run `/verify");
  });

  it("limits wrong codes, expired codes and how many codes are sent", async () => {
    const deps = { db, env: ENV, now: NOW, makeCode: () => "654321", addRole: async () => null };
    await startVerification(verifyCmd("444", "ben@example.com"), deps);
    for (let k = 0; k < MAX_ATTEMPTS; k++) await finishVerification(codeCmd("444", "000000"), deps);
    expect(await finishVerification(codeCmd("444", "654321"), deps)).toContain("Too many wrong tries");
    // A new code (2nd this hour) works again, but not after 15 minutes.
    await startVerification(verifyCmd("444", "ben@example.com"), deps);
    expect(await finishVerification(codeCmd("444", "654321"), { ...deps, now: new Date(NOW.getTime() + 16 * 60_000) })).toContain("expired");
    // 3rd code this hour is fine, the 4th is refused, and an hour later it's allowed again.
    await startVerification(verifyCmd("444", "ben@example.com"), deps);
    expect(await startVerification(verifyCmd("444", "ben@example.com"), deps)).toContain("Please wait an hour");
    expect(await startVerification(verifyCmd("444", "ben@example.com"), { ...deps, now: new Date(NOW.getTime() + 61 * 60_000) })).toContain("We sent");
  });

  it("verifies even if Discord refuses the role, and says the team will add it", async () => {
    await db.insert(experts).values({ fullName: "Cara Das", email: "cara@example.com" });
    const deps = { db, env: ENV, now: NOW, makeCode: () => "222222", addRole: async () => "Discord answered 403" };
    await runCommand(verifyCmd("555", "cara@example.com"), deps);
    expect(await runCommand(codeCmd("555", "222222"), deps)).toContain("the team has been told");
    expect(await runCommand({ type: 2, data: { name: "other" } }, deps)).toBe("Unknown command.");
  });
});
