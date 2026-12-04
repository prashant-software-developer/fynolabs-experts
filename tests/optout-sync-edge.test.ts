// The optout-sync edge function (Main Website - FyonLabs/supabase/functions/optout-sync): its logic
// module (_shared/optout-sync-logic.ts there), copied to tests/edge/optout-sync-logic.ts, run against PGlite on both sides (the FynoLabs main
// site's schema and the hub's). Opt-outs on either side end up on both; a newer resubscribe in the hub
// clears the main site; bounces come across; the main site's send check sees the hub's blocks.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { PGlite } from "@electric-sql/pglite";
import { openTestDb } from "./fixtures/db";
import { asDb, newFynoLabs } from "./fixtures/fynolabs-edge";
import type { DB } from "@/db/client";
import { activity, experts, suppressedEmails } from "@/db/schema";
import { optOutEmail, resubscribeEmail } from "@/lib/server/unsubscribe";
import { hubBlockedEmails, plan, safeError, sameSecret, syncOptOuts, type HubState, type MainState } from "./edge/optout-sync-logic";

let main: PGlite;
let hubClient: PGlite;
let db: DB;
const deps = () => ({ src: asDb(main), hub: asDb(hubClient) });

const mainProfile = async (email: string, extra: { optOut?: boolean; at?: string } = {}) => {
  const r = await main.query<{ id: string }>(`INSERT INTO public.talent_profiles (name, email, email_opt_out, email_opt_out_at) VALUES ($1, $2, $3, $4) RETURNING id`, [`P ${email}`, email, extra.optOut ?? false, extra.at ?? null]);
  return r.rows[0].id;
};
const mainOut = async (email: string) => (await main.query<{ o: boolean }>(`SELECT email_opt_out AS o FROM public.talent_profiles WHERE lower(email) = $1`, [email])).rows[0]?.o;
const mainSuppressed = async (email: string) => (await main.query<{ reason: string }>(`SELECT reason FROM public.suppressed_emails WHERE lower(email) = $1`, [email])).rows[0]?.reason ?? null;
const hubExpert = async (email: string, other: string[] = []) =>
  (await db.insert(experts).values({ fullName: `H ${email}`, email, attributes: other.length ? { other_emails: other } : {} }).returning({ id: experts.id }))[0].id;
const hubOut = async (id: string) => (await db.select({ o: experts.emailOptOut }).from(experts).where(eq(experts.id, id)))[0].o;
const hubSuppressed = async (email: string) => (await db.select({ r: suppressedEmails.reason }).from(suppressedEmails).where(eq(suppressedEmails.email, email)))[0]?.r ?? null;

beforeAll(async () => {
  main = await newFynoLabs({ data: false });
  ({ db, client: hubClient } = await openTestDb());
});
afterAll(async () => {
  await main.close();
  await hubClient.close();
});

describe("optout-sync: the plan", () => {
  it("is the same file as the edge function's logic.ts", () => {
    const main = path.join(process.cwd(), "..", "Main Website - FyonLabs", "supabase", "functions", "_shared", "optout-sync-logic.ts");
    if (!existsSync(main)) return; // only checked where both repos sit side by side
    const norm = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
    expect(norm(path.join(process.cwd(), "tests", "edge", "optout-sync-logic.ts"))).toBe(norm(main));
  });

  const T = (s: string) => Date.parse(s);
  const m = (out: [string, number | null][], hard: [string, string][] = []): MainState => ({ out: new Map(out), hard: new Map(hard) });
  const h = (out: [string, number | null][], optIn: [string, number][] = [], suppressed: string[] = []): HubState => ({ out: new Map(out), optIn: new Map(optIn), suppressed: new Set(suppressed) });

  it("copies opt-outs each way, clears the main site after a newer resubscribe, and brings bounces across", () => {
    const p = plan(
      m([["a@x.io", T("2026-12-01")], ["b@x.io", T("2026-12-01")], ["c@x.io", T("2026-12-03")], ["both@x.io", null]], [["d@x.io", "bounced"], ["e@x.io", "complained"]]),
      h([["z@x.io", T("2026-12-02")], ["both@x.io", null]], [["b@x.io", T("2026-12-02")], ["c@x.io", T("2026-12-02")]], ["e@x.io"]),
    );
    expect(p.toMain).toEqual([{ email: "z@x.io", at: "2026-12-02T00:00:00.000Z" }]);
    // a: opted out on the main site only. c: the main site's opt-out is newer than the resubscribe.
    expect(p.toHub.map((x) => x.email)).toEqual(["a@x.io", "c@x.io"]);
    expect(p.clearMain).toEqual(["b@x.io"]);
    expect(p.hardToHub).toEqual([{ email: "d@x.io", reason: "bounced" }]);
  });

  it("a resubscribe beats an opt-out with no known time", () => {
    expect(plan(m([["a@x.io", null]]), h([], [["a@x.io", 1]])).clearMain).toEqual(["a@x.io"]);
  });
});

describe("optout-sync: both databases", () => {
  it("opts out in the hub what the main site opted out (main email or other email), with a log line", async () => {
    await mainProfile("main.only@example.com", { optOut: true, at: "2026-12-01T10:00:00Z" });
    const id = await hubExpert("main.only@example.com");
    const alt = await hubExpert("alt.person@example.com", ["main.only@example.com"]);
    const r = await syncOptOuts(deps());
    expect(r.to_hub).toBe(1);
    expect(await hubOut(id)).toBe(true);
    expect(await hubOut(alt)).toBe(true);
    expect(await hubSuppressed("main.only@example.com")).toBe("unsubscribed");
    const logged = await db.select({ actor: activity.actorEmail }).from(activity).where(eq(activity.entityId, id));
    expect(logged.map((l) => l.actor)).toContain("sync:fynolabs.si");
  });

  it("opts out on the main site what the hub opted out, and stops its campaign emails", async () => {
    const pid = await mainProfile("hub.only@example.com");
    await hubExpert("hub.only@example.com");
    await optOutEmail(db, "hub.only@example.com", { source: "form" });
    const c = await main.query<{ id: string }>(`INSERT INTO public.email_campaigns (name, subject, body) VALUES ('C', 'S', 'B') RETURNING id`);
    await main.query(`INSERT INTO public.email_campaign_recipients (campaign_id, profile_id, email) VALUES ($1, $2, 'hub.only@example.com')`, [c.rows[0].id, pid]);

    const r = await syncOptOuts(deps());
    // hub.only, plus alt.person: the same person as main.only (that address is on the record), so opted out too.
    expect(r.to_main).toBe(2);
    expect(await mainOut("hub.only@example.com")).toBe(true);
    expect(await mainSuppressed("hub.only@example.com")).toBe("unsubscribe");
    const rec = await main.query<{ status: string; reason: string }>(`SELECT status, reason FROM public.email_campaign_recipients WHERE profile_id = $1`, [pid]);
    expect(rec.rows[0]).toEqual({ status: "stopped", reason: "unsubscribed" });
    const act = await main.query<{ summary: string }>(`SELECT summary FROM public.expert_activities WHERE profile_id = $1`, [pid]);
    expect(act.rows.map((a) => a.summary)).toContain("Unsubscribed from bulk email (in the Expert Hub)");

    // Nothing left to do: a second run changes nothing.
    expect(await syncOptOuts(deps())).toEqual({ to_main: 0, to_hub: 0, cleared_on_main: 0, hard_to_hub: 0, main_records: 0, hub_records: 0 });
  });

  it("a resubscribe in the hub clears the main site instead of being undone", async () => {
    await resubscribeEmail(db, "hub.only@example.com", { source: "portal" });
    const r = await syncOptOuts(deps());
    expect(r.cleared_on_main).toBe(1);
    expect(await mainOut("hub.only@example.com")).toBe(false);
    expect(await mainSuppressed("hub.only@example.com")).toBeNull();
    expect((await syncOptOuts(deps())).to_hub).toBe(0);
  });

  it("the main site's own unsubscribe after a resubscribe opts them out in the hub again", async () => {
    await main.query(`UPDATE public.talent_profiles SET email_opt_out = true, email_opt_out_at = now() + interval '1 minute' WHERE lower(email) = 'hub.only@example.com'`);
    const r = await syncOptOuts(deps());
    expect(r.to_hub).toBe(1);
    expect(await hubSuppressed("hub.only@example.com")).toBe("unsubscribed");
  });

  it("bounces and complaints on the main site are suppressed in the hub", async () => {
    await main.query(`INSERT INTO public.suppressed_emails (email, reason) VALUES ('Bounced@Example.com', 'bounce'), ('spam@example.com', 'complaint')`);
    const r = await syncOptOuts(deps());
    expect(r.hard_to_hub).toBe(2);
    expect(await hubSuppressed("bounced@example.com")).toBe("bounced");
    expect(await hubSuppressed("spam@example.com")).toBe("complained");
  });

  it("the main site's send check sees what the hub blocks", async () => {
    await hubExpert("dnc@example.com");
    await db.update(experts).set({ status: "do_not_contact" }).where(eq(experts.email, "dnc@example.com"));
    await hubExpert("fine@example.com");
    const blocked = await hubBlockedEmails(asDb(hubClient), ["DNC@example.com", "fine@example.com", "spam@example.com", "main.only@example.com", "not-an-email", "alt.person@example.com"]);
    // alt.person's record is opted out (main.only@ is one of its addresses), so its main address is blocked too.
    expect([...blocked].sort()).toEqual(["alt.person@example.com", "dnc@example.com", "main.only@example.com", "spam@example.com"]);
    expect((await hubBlockedEmails(asDb(hubClient), [])).size).toBe(0);
  });

  it("secrets and errors", () => {
    expect(sameSecret("abc", "abc")).toBe(true);
    expect(sameSecret("abc", "abd")).toBe(false);
    expect(sameSecret("", "")).toBe(false);
    expect(sameSecret(null, "x")).toBe(false);
    expect(safeError(new Error("duplicate 'a@b.co' for a@b.co")).message).not.toContain("a@b.co");
  });
});
