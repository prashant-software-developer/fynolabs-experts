// Opting out of bulk email (4 Dec 2026): personal links, the typed-in form, the one-click endpoint,
// the portal switch and the team's paste box all go through one rule.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import type { PGlite } from "@electric-sql/pglite";
import { openTestDb } from "./fixtures/db";
import type { DB } from "@/db/client";
import { activity, experts, suppressedEmails, unsubscribeTokens } from "@/db/schema";
import { accessFor } from "@/lib/auth/account";
import { saveCommunications } from "@/lib/server/portal-profile";
import { cleanEmail, emailForToken, isOptedOut, maskEmail, optOutEmail, optOutMany, resubscribeEmail, unsubscribeLink, unsubscribeToken } from "@/lib/server/unsubscribe";
import { blockedAddresses } from "@/lib/server/campaigns";
import { recipientBlock } from "@/lib/talent";

let db: DB;
let client: PGlite;

async function addExpert(email: string, other: string[] = []) {
  const [e] = await db
    .insert(experts)
    .values({ fullName: `Test ${email}`, email, attributes: other.length ? { other_emails: other } : {} })
    .returning({ id: experts.id });
  return e.id;
}
const optOutOf = async (id: string) => (await db.select({ o: experts.emailOptOut }).from(experts).where(eq(experts.id, id)))[0].o;
const suppression = async (email: string) => (await db.select().from(suppressedEmails).where(eq(suppressedEmails.email, email)))[0] ?? null;

beforeAll(async () => {
  ({ db, client } = await openTestDb());
});
afterAll(async () => {
  await client.close();
});

describe("addresses", () => {
  it("cleans and masks", () => {
    expect(cleanEmail("  Name@Example.COM ")).toBe("name@example.com");
    expect(cleanEmail("mailto:a@b.co")).toBe("a@b.co");
    expect(cleanEmail("not an email")).toBeNull();
    expect(cleanEmail("a@b")).toBeNull();
    expect(maskEmail("prashant@gmail.com")).toBe("pr******@gmail.com");
    expect(maskEmail("ab@x.io")).toBe("a**@x.io");
  });
});

describe("personal links", () => {
  it("makes one token per address and finds it again", async () => {
    const t1 = await unsubscribeToken(db, "Link.Person@Example.com");
    const t2 = await unsubscribeToken(db, "link.person@example.com");
    expect(t1).toBeTruthy();
    expect(t2).toBe(t1);
    expect(await emailForToken(db, t1)).toBe("link.person@example.com");
    expect(await emailForToken(db, "nope")).toBeNull();
    expect(await emailForToken(db, "bad token!")).toBeNull();
    expect(await unsubscribeLink(db, "https://experts.fynolabs.si/", "link.person@example.com")).toBe(`https://experts.fynolabs.si/unsubscribe?t=${t1}`);
  });

  it("honours tokens imported from the old site", async () => {
    await db.insert(unsubscribeTokens).values({ token: "oldSiteToken123", email: "old.site@example.com" });
    expect(await emailForToken(db, "oldSiteToken123")).toBe("old.site@example.com");
  });
});

describe("opting out and back in", () => {
  it("opts out every record with the address (main or other email) and suppresses it", async () => {
    const a = await addExpert("riya@example.com");
    const b = await addExpert("riya.work@example.com", ["riya@example.com"]);
    const other = await addExpert("someone@example.com");
    const t = await unsubscribeToken(db, "riya@example.com");
    const r = await optOutEmail(db, "RIYA@example.com", { source: "link" });
    expect(r).toEqual({ ok: true, records: 2 });
    expect(await optOutOf(a)).toBe(true);
    expect(await optOutOf(b)).toBe(true);
    expect(await optOutOf(other)).toBe(false);
    expect((await suppression("riya@example.com"))?.reason).toBe("unsubscribed");
    expect(await isOptedOut(db, "riya@example.com")).toBe(true);
    const [tok] = await db.select().from(unsubscribeTokens).where(eq(unsubscribeTokens.token, t!));
    expect(tok.usedAt).not.toBeNull();
    // Repeating is harmless.
    expect((await optOutEmail(db, "riya@example.com", { source: "form" })).records).toBe(0);
    // Campaigns leave them out.
    const blocked = await blockedAddresses(db);
    expect(recipientBlock({ email: "riya@example.com", status: "new", emailOptOut: true }, blocked)).toBeTruthy();
  });

  it("blocks an address that isn't in the hub yet", async () => {
    await optOutEmail(db, "stranger@example.com", { source: "form" });
    expect((await suppression("stranger@example.com"))?.reason).toBe("unsubscribed");
    // Imported later: still blocked from campaigns through the suppressed list.
    await addExpert("stranger@example.com");
    expect(await isOptedOut(db, "stranger@example.com")).toBe(true);
  });

  it("resubscribing lifts an unsubscribe but never a bounce", async () => {
    const id = await addExpert("back@example.com");
    await optOutEmail(db, "back@example.com", { source: "link" });
    const r = await resubscribeEmail(db, "back@example.com", { source: "link" });
    expect(r).toMatchObject({ ok: true, records: 1, stillSuppressed: null });
    expect(await optOutOf(id)).toBe(false);
    expect(await suppression("back@example.com")).toBeNull();

    await addExpert("bounced@example.com");
    await db.insert(suppressedEmails).values({ email: "bounced@example.com", reason: "bounced" });
    await optOutEmail(db, "bounced@example.com", { source: "form" });
    expect((await suppression("bounced@example.com"))?.reason).toBe("bounced");
    expect((await resubscribeEmail(db, "bounced@example.com", { source: "team" })).stillSuppressed).toBe("bounced");
    expect(await suppression("bounced@example.com")).not.toBeNull();
  });

  it("opts out a pasted list of 'stop' replies and reports what it skipped", async () => {
    const r = await optOutMany(db, "One@Example.com, <two@example.com>\nnot-an-email; one@example.com", "team@fynolabs.si");
    expect(r.done.sort()).toEqual(["one@example.com", "two@example.com"]);
    expect(r.invalid).toEqual(["not-an-email"]);
    expect(await isOptedOut(db, "two@example.com")).toBe(true);
  });

  it("the portal's Email switch opts out and back in", async () => {
    const id = await addExpert("portal.person@example.com");
    const fd = (email: boolean) => {
      const f = new FormData();
      f.set("lookingForWork", "on");
      if (email) f.set("email", "on");
      return f;
    };
    let res = await saveCommunications(db, id, fd(false));
    expect(res.ok).toBe(true);
    expect(await optOutOf(id)).toBe(true);
    expect(await isOptedOut(db, "portal.person@example.com")).toBe(true);
    res = await saveCommunications(db, id, fd(true));
    expect(await optOutOf(id)).toBe(false);
    expect(await isOptedOut(db, "portal.person@example.com")).toBe(false);
    const logged = await db.select({ action: activity.action }).from(activity).where(and(eq(activity.entityId, id), inArray(activity.action, ["email_opt_out", "email_opt_in"])));
    expect(logged.map((l) => l.action).sort()).toEqual(["email_opt_in", "email_opt_out"]);
  });
});

describe("access", () => {
  it("the page and the one-click endpoint are public", () => {
    expect(accessFor("/unsubscribe", "guest").kind).toBe("next");
    expect(accessFor("/api/unsubscribe", "guest").kind).toBe("next");
    expect(accessFor("/api/unsubscribe", "expert").kind).toBe("next");
    expect(accessFor("/api/unsubscribe-other", "guest").kind).toBe("unauthorized");
  });
});
