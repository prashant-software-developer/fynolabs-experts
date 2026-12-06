// optout-sync, the logic: keeps email opt-outs the same in the FynoLabs main site (Supabase:
// talent_profiles.email_opt_out, suppressed_emails) and the Expert Hub (Neon: hub.experts.email_opt_out,
// hub.suppressed_emails), both ways. No Deno or npm imports here, so the same file runs in the Supabase
// Edge Runtime (_shared/hub-optouts.ts wires it to the real databases) and in the Expert Hub's tests
// (Node + PGlite): Experts - FynoLabs/tests/edge/optout-sync-logic.ts is a byte-for-byte copy of
// Main Website - FyonLabs/supabase/functions/_shared/optout-sync-logic.ts (in _shared, because a
// function is deployed with only its own folder and _shared).
//
// Rules (4 Dec 2026):
//  - Opted out on either side -> opted out on both. An opt-out is the flag on any record with the
//    address, or the address suppressed as an unsubscribe ("unsubscribe" on the main site,
//    "unsubscribed" in the hub). Addresses are compared lower-case and trimmed; the hub also matches
//    attributes.other_emails.
//  - A resubscribe only happens in the hub (personal link, the portal's switch, or the team) and is
//    kept in hub.experts.attributes.email_opt_in_at. When it is newer than the main site's opt-out,
//    the main site is cleared instead of the hub being opted out again.
//  - Bounces and complaints suppressed on the main site are suppressed in the hub too (never undone).
//  - Answers carry counts only, never an address.
//  - hubBlockedEmails() is what the main site asks before sending any email (_shared/do-not-contact.ts):
//    the given addresses that the hub has opted out, suppressed or marked do not contact.

export type Row = Record<string, unknown>;
/** The one method we need from a database driver (postgres.js, Neon HTTP, PGlite all fit). */
export interface Db {
  query(text: string, params?: unknown[]): Promise<Row[]>;
}

export const SYNC_ACTOR = "sync:fynolabs.si";
const MAIN_UNSUB = "unsubscribe";
const HUB_UNSUB = "unsubscribed";
/** Main-site suppression reasons that block an address in the hub too (not undone by a resubscribe). */
const MAIN_HARD: Record<string, string> = { bounce: "bounced", bounced: "bounced", complaint: "complained", complained: "complained" };

export const key = (v: unknown): string => String(v ?? "").trim().toLowerCase();
const ms = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const t = v instanceof Date ? v.getTime() : Date.parse(String(v));
  return Number.isNaN(t) ? null : t;
};
const iso = (t: number | null) => (t == null ? null : new Date(t).toISOString());
const earliest = (a: number | null, b: number | null) => (a == null ? b : b == null ? a : Math.min(a, b));
const latest = (a: number | null, b: number | null) => (a == null ? b : b == null ? a : Math.max(a, b));
const isEmail = (e: string) => e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export type SideState = {
  /** Opted out: address -> when (null when unknown). */
  out: Map<string, number | null>;
};
export type HubState = SideState & {
  /** Latest explicit resubscribe in the hub: address -> when. */
  optIn: Map<string, number>;
  /** Every address on the hub's suppressed list (any reason). */
  suppressed: Set<string>;
};
export type MainState = SideState & {
  /** Bounced / complained on the main site: address -> hub reason. */
  hard: Map<string, string>;
};

export type Plan = {
  /** Opt these out on the main site (with the hub's time). */
  toMain: { email: string; at: string | null }[];
  /** Opt these out in the hub (with the main site's time). */
  toHub: { email: string; at: string | null }[];
  /** Resubscribed in the hub after the main site's opt-out: clear them on the main site. */
  clearMain: string[];
  /** Bounced or complained on the main site, not yet suppressed in the hub. */
  hardToHub: { email: string; reason: string }[];
};

/** What to change on each side. Pure. */
export function plan(main: MainState, hub: HubState): Plan {
  const p: Plan = { toMain: [], toHub: [], clearMain: [], hardToHub: [] };
  for (const [email, at] of hub.out) if (!main.out.has(email)) p.toMain.push({ email, at: iso(at) });
  for (const [email, at] of main.out) {
    if (hub.out.has(email)) continue;
    const back = hub.optIn.get(email);
    if (back != null && (at == null || back > at)) p.clearMain.push(email);
    else p.toHub.push({ email, at: iso(at) });
  }
  for (const [email, reason] of main.hard) if (!hub.suppressed.has(email)) p.hardToHub.push({ email, reason });
  const by = (a: { email: string }, b: { email: string }) => a.email.localeCompare(b.email);
  p.toMain.sort(by);
  p.toHub.sort(by);
  p.clearMain.sort();
  p.hardToHub.sort(by);
  return p;
}

// ---------------------------------------------------------------- reading each side

export async function readMain(src: Db): Promise<MainState> {
  const out = new Map<string, number | null>();
  const hard = new Map<string, string>();
  const add = (e: string, at: number | null) => {
    if (!isEmail(e)) return;
    out.set(e, out.has(e) ? earliest(out.get(e) ?? null, at) : at);
  };
  for (const r of await src.query(`SELECT email, email_opt_out_at AS at FROM public.talent_profiles WHERE email_opt_out AND email IS NOT NULL`)) add(key(r.email), ms(r.at));
  for (const r of await src.query(`SELECT email, reason, created_at AS at FROM public.suppressed_emails`)) {
    const e = key(r.email);
    const reason = key(r.reason);
    if (reason === MAIN_UNSUB) add(e, ms(r.at));
    else if (MAIN_HARD[reason] && isEmail(e)) hard.set(e, MAIN_HARD[reason]);
  }
  return { out, hard };
}

export async function readHub(hub: Db): Promise<HubState> {
  const out = new Map<string, number | null>();
  const optIn = new Map<string, number>();
  const suppressed = new Set<string>();
  const add = (e: string, at: number | null) => {
    if (!isEmail(e)) return;
    out.set(e, out.has(e) ? earliest(out.get(e) ?? null, at) : at);
  };
  for (const r of await hub.query(`SELECT email, email_opt_out_at AS at FROM hub.experts WHERE email_opt_out AND email IS NOT NULL`)) add(key(r.email), ms(r.at));
  for (const r of await hub.query(`SELECT email, reason, created_at AS at FROM hub.suppressed_emails`)) {
    const e = key(r.email);
    suppressed.add(e);
    if (key(r.reason) === HUB_UNSUB) add(e, ms(r.at));
  }
  for (const r of await hub.query(`SELECT email, attributes->>'email_opt_in_at' AS at FROM hub.experts WHERE email IS NOT NULL AND attributes ? 'email_opt_in_at'`)) {
    const e = key(r.email);
    const at = ms(r.at);
    if (at != null) optIn.set(e, latest(optIn.get(e) ?? null, at)!);
  }
  return { out, optIn, suppressed };
}

// ---------------------------------------------------------------- applying the plan

export type SyncResult = {
  to_main: number;
  to_hub: number;
  cleared_on_main: number;
  hard_to_hub: number;
  main_records: number;
  hub_records: number;
};

async function applyToMain(src: Db, items: Plan["toMain"]): Promise<number> {
  if (!items.length) return 0;
  const emails = items.map((i) => i.email);
  const ats = items.map((i) => i.at);
  const changed = await src.query(
    `UPDATE public.talent_profiles p SET email_opt_out = true, email_opt_out_at = coalesce(p.email_opt_out_at, x.at::timestamptz, now())
       FROM unnest($1::text[], $2::text[]) AS x(email, at)
      WHERE lower(btrim(p.email)) = x.email AND NOT p.email_opt_out
      RETURNING p.id`,
    [emails, ats],
  );
  if (changed.length) {
    await src.query(
      `INSERT INTO public.expert_activities (profile_id, kind, summary, created_by)
       SELECT id, 'system', 'Unsubscribed from bulk email (in the Expert Hub)', NULL FROM unnest($1::uuid[]) AS id`,
      [changed.map((r) => r.id)],
    );
  }
  await src.query(
    `INSERT INTO public.suppressed_emails (email, reason, metadata)
     SELECT x.email, '${MAIN_UNSUB}', jsonb_build_object('source', 'expert-hub') FROM unnest($1::text[]) AS x(email)
     ON CONFLICT (email) DO NOTHING`,
    [emails],
  );
  await src.query(
    `UPDATE public.email_campaign_recipients SET status = 'stopped', reason = 'unsubscribed'
      WHERE lower(btrim(email)) = ANY ($1::text[]) AND status IN ('pending', 'sent')`,
    [emails],
  );
  return changed.length;
}

async function clearOnMain(src: Db, emails: string[]): Promise<number> {
  if (!emails.length) return 0;
  const changed = await src.query(
    `UPDATE public.talent_profiles SET email_opt_out = false, email_opt_out_at = NULL
      WHERE lower(btrim(email)) = ANY ($1::text[]) AND email_opt_out RETURNING id`,
    [emails],
  );
  if (changed.length) {
    await src.query(
      `INSERT INTO public.expert_activities (profile_id, kind, summary, created_by)
       SELECT id, 'system', 'Back on bulk email (resubscribed in the Expert Hub)', NULL FROM unnest($1::uuid[]) AS id`,
      [changed.map((r) => r.id)],
    );
  }
  await src.query(`DELETE FROM public.suppressed_emails WHERE lower(btrim(email)) = ANY ($1::text[]) AND reason = '${MAIN_UNSUB}'`, [emails]);
  return changed.length;
}

async function applyToHub(hub: Db, items: Plan["toHub"]): Promise<number> {
  if (!items.length) return 0;
  const emails = items.map((i) => i.email);
  const ats = items.map((i) => i.at);
  // The main email (stored lower-case) or one of attributes.other_emails.
  const changed = await hub.query(
    `UPDATE hub.experts e SET email_opt_out = true, email_opt_out_at = coalesce(e.email_opt_out_at, x.at::timestamptz, now())
       FROM unnest($1::text[], $2::text[]) AS x(email, at)
      WHERE (e.email = x.email OR coalesce(e.attributes->'other_emails', '[]'::jsonb) @> jsonb_build_array(x.email))
        AND NOT e.email_opt_out
      RETURNING e.id`,
    [emails, ats],
  );
  if (changed.length) {
    await hub.query(
      `INSERT INTO hub.activity (entity_type, entity_id, actor_email, action, detail)
       SELECT 'expert', id::text, '${SYNC_ACTOR}', 'email_opt_out', '{"source":"fynolabs.si"}'::jsonb FROM unnest($1::uuid[]) AS id`,
      [changed.map((r) => r.id)],
    );
  }
  await hub.query(
    `INSERT INTO hub.suppressed_emails (email, reason, metadata, updated_by)
     SELECT x.email, '${HUB_UNSUB}', '{"source":"fynolabs.si"}'::jsonb, '${SYNC_ACTOR}' FROM unnest($1::text[]) AS x(email)
     ON CONFLICT (email) DO NOTHING`,
    [emails],
  );
  return changed.length;
}

async function hardToHub(hub: Db, items: Plan["hardToHub"]): Promise<void> {
  if (!items.length) return;
  await hub.query(
    `INSERT INTO hub.suppressed_emails (email, reason, metadata, updated_by)
     SELECT x.email, x.reason, '{"source":"fynolabs.si"}'::jsonb, '${SYNC_ACTOR}' FROM unnest($1::text[], $2::text[]) AS x(email, reason)
     ON CONFLICT (email) DO NOTHING`,
    [items.map((i) => i.email), items.map((i) => i.reason)],
  );
}

/** Reads both sides, works out the plan and applies it. Safe to run any time, as often as you like. */
export async function syncOptOuts(deps: { src: Db; hub: Db }): Promise<SyncResult> {
  const [main, hub] = await Promise.all([readMain(deps.src), readHub(deps.hub)]);
  const p = plan(main, hub);
  const main1 = await applyToMain(deps.src, p.toMain);
  const main2 = await clearOnMain(deps.src, p.clearMain);
  const hub1 = await applyToHub(deps.hub, p.toHub);
  await hardToHub(deps.hub, p.hardToHub);
  return { to_main: p.toMain.length, to_hub: p.toHub.length, cleared_on_main: p.clearMain.length, hard_to_hub: p.hardToHub.length, main_records: main1 + main2, hub_records: hub1 };
}

/**
 * The given addresses (lower case) the hub says must not get bulk email: opted out, on the
 * suppressed list, or on a record marked do not contact (main email or other_emails).
 */
export async function hubBlockedEmails(hub: Db, emails: string[]): Promise<Set<string>> {
  const keys = [...new Set(emails.map(key).filter(isEmail))];
  if (!keys.length) return new Set();
  const rows = await hub.query(
    `SELECT x.email FROM unnest($1::text[]) AS x(email)
      WHERE EXISTS (SELECT 1 FROM hub.suppressed_emails s WHERE s.email = x.email)
         OR EXISTS (SELECT 1 FROM hub.experts e
                     WHERE (e.email = x.email OR coalesce(e.attributes->'other_emails', '[]'::jsonb) @> jsonb_build_array(x.email))
                       AND (e.email_opt_out OR e.status = 'do_not_contact'))`,
    [keys],
  );
  return new Set(rows.map((r) => key(r.email)));
}

// ---------------------------------------------------------------- the request

/** Constant-time comparison of two secrets (empty never matches). */
export function sameSecret(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** An error's code and a message without values, for logs and answers. */
export function safeError(e: unknown): { code?: string; message: string } {
  const code = typeof (e as { code?: unknown })?.code === "string" ? (e as { code: string }).code : undefined;
  const raw = e instanceof Error ? e.message : String(e);
  return { ...(code ? { code } : {}), message: raw.replace(/'[^']*'/g, "'…'").replace(/[^\s@]+@[^\s@]+/g, "…").slice(0, 200) };
}
