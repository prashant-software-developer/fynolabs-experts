// Opting out of FynoLabs bulk email (4 Dec 2026). One rule for every way in: the public
// /unsubscribe page (a personal link, or an email typed in for emails sent to many people in BCC),
// the one-click endpoint mail apps use (List-Unsubscribe-Post), the "Email updates" switch in the
// portal, and the team marking someone who replied "stop".
//
// Opting out sets experts.email_opt_out on every record with that address (main or other email)
// AND puts the address on hub.suppressed_emails, so it stays blocked even for people not in the hub
// yet (an import later can't make them emailable again). Campaigns already leave out both.
// The main site (fynolabs.si) keeps its own opt-outs: the optout-sync function there keeps both
// the same, every 10 minutes and right after its own unsubscribe link, and checks the hub before
// every email it sends (tests/edge/optout-sync-logic.ts, a copy of its logic).
// Emails about the person's own applications, offers, documents and payments still go: those are
// not bulk email.
import { randomBytes } from "node:crypto";
import { and, eq, or, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import { experts, suppressedEmails, unsubscribeTokens } from "@/db/schema";
import { logActivity, type Actor } from "./activity";

export type OptOutSource = "link" | "one_click" | "form" | "portal" | "team" | "reply";

const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;

/** A clean, lower-case address, or null. */
export function cleanEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const e = raw.trim().toLowerCase().replace(/^mailto:/, "");
  return e.length <= 254 && EMAIL_RE.test(e) ? e : null;
}

/** "pr****@gmail.com": enough for someone to recognise their own address, not to read someone else's. */
export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  if (!domain) return email;
  const keep = user.length <= 2 ? 1 : 2;
  return `${user.slice(0, keep)}${"*".repeat(Math.max(2, Math.min(6, user.length - keep)))}@${domain}`;
}

/** Records with this address as their main email (always stored lower-case) or in attributes.other_emails. */
const sameAddress = (email: string) =>
  or(eq(experts.email, email), sql`coalesce(${experts.attributes}->'other_emails', '[]'::jsonb) @> ${JSON.stringify([email])}::jsonb`);

// ---------------------------------------------------------------- personal links

/** The person's unsubscribe token (one per address, kept; made on first use). */
export async function unsubscribeToken(db: DB, rawEmail: string): Promise<string | null> {
  const email = cleanEmail(rawEmail);
  if (!email) return null;
  const [have] = await db.select({ token: unsubscribeTokens.token }).from(unsubscribeTokens).where(eq(unsubscribeTokens.email, email)).limit(1);
  if (have) return have.token;
  const token = randomBytes(24).toString("base64url");
  await db.insert(unsubscribeTokens).values({ token, email }).onConflictDoNothing();
  const [row] = await db.select({ token: unsubscribeTokens.token }).from(unsubscribeTokens).where(eq(unsubscribeTokens.email, email)).limit(1);
  return row?.token ?? null;
}

/** The personal unsubscribe link for an email (put it in the footer of each individually sent email). */
export async function unsubscribeLink(db: DB, base: string, email: string): Promise<string | null> {
  const t = await unsubscribeToken(db, email);
  return t ? `${base.replace(/\/+$/, "")}/unsubscribe?t=${encodeURIComponent(t)}` : null;
}

/** The address a token belongs to, or null. Tokens imported from the old site work too. */
export async function emailForToken(db: DB, token: string | null | undefined): Promise<string | null> {
  const t = (token ?? "").trim();
  if (!t || t.length > 200 || !/^[A-Za-z0-9_-]+$/.test(t)) return null;
  const [row] = await db.select({ email: unsubscribeTokens.email }).from(unsubscribeTokens).where(eq(unsubscribeTokens.token, t)).limit(1);
  return row ? cleanEmail(row.email) : null;
}

// ---------------------------------------------------------------- opting out and back in

/** Is this address opted out (on any record, or suppressed as unsubscribed)? */
export async function isOptedOut(db: DB, rawEmail: string): Promise<boolean> {
  const email = cleanEmail(rawEmail);
  if (!email) return false;
  const [[sup], [rec]] = await Promise.all([
    db.select({ id: suppressedEmails.id }).from(suppressedEmails).where(eq(suppressedEmails.email, email)).limit(1),
    db.select({ id: experts.id }).from(experts).where(and(sameAddress(email), eq(experts.emailOptOut, true))).limit(1),
  ]);
  return Boolean(sup || rec);
}

/**
 * Opts an address out of bulk email. Safe to repeat. Says nothing about whether the address was
 * known, so the public page gives the same answer for any address.
 */
export async function optOutEmail(db: DB, rawEmail: string, opts: { source: OptOutSource; actor?: Actor; now?: Date }): Promise<{ ok: boolean; records: number }> {
  const email = cleanEmail(rawEmail);
  if (!email) return { ok: false, records: 0 };
  const now = opts.now ?? new Date();
  const actor = opts.actor ?? `unsubscribe:${opts.source}`;
  const changed = await db
    .update(experts)
    .set({ emailOptOut: true, emailOptOutAt: now })
    .where(and(sameAddress(email), eq(experts.emailOptOut, false)))
    .returning({ id: experts.id });
  // An address already suppressed for a bounce or complaint keeps that reason.
  await db
    .insert(suppressedEmails)
    .values({ email, reason: "unsubscribed", metadata: { source: opts.source, at: now.toISOString() }, updatedBy: typeof actor === "string" ? actor : actor.email })
    .onConflictDoNothing();
  await db.update(unsubscribeTokens).set({ usedAt: now }).where(and(eq(unsubscribeTokens.email, email), sql`${unsubscribeTokens.usedAt} is null`));
  for (const r of changed) await logActivity(db, { entityType: "expert", entityId: r.id, actor, action: "email_opt_out", detail: { source: opts.source } });
  return { ok: true, records: changed.length };
}

/**
 * Back on the list: clears the opt-out on every record with the address and lifts an "unsubscribed"
 * suppression. A bounce or complaint stays suppressed. Only for someone who proved the address is
 * theirs (their personal link, or signed in) or the team.
 */
export async function resubscribeEmail(db: DB, rawEmail: string, opts: { source: OptOutSource; actor?: Actor }): Promise<{ ok: boolean; records: number; stillSuppressed: string | null }> {
  const email = cleanEmail(rawEmail);
  if (!email) return { ok: false, records: 0, stillSuppressed: null };
  const actor = opts.actor ?? `unsubscribe:${opts.source}`;
  const now = new Date();
  const changed = await db
    .update(experts)
    .set({ emailOptOut: false, emailOptOutAt: null })
    .where(and(sameAddress(email), eq(experts.emailOptOut, true)))
    .returning({ id: experts.id });
  // When they came back, on every record with the address: the sync with the main site (optout-sync)
  // clears the main site's opt-out when this is newer than it, instead of opting them out here again.
  await db
    .update(experts)
    .set({ attributes: sql`jsonb_set(coalesce(${experts.attributes}, '{}'::jsonb), '{email_opt_in_at}', ${JSON.stringify(now.toISOString())}::jsonb)` })
    .where(sameAddress(email));
  await db.delete(suppressedEmails).where(and(eq(suppressedEmails.email, email), eq(suppressedEmails.reason, "unsubscribed")));
  const [left] = await db.select({ reason: suppressedEmails.reason }).from(suppressedEmails).where(eq(suppressedEmails.email, email)).limit(1);
  for (const r of changed) await logActivity(db, { entityType: "expert", entityId: r.id, actor, action: "email_opt_in", detail: { source: opts.source } });
  return { ok: true, records: changed.length, stillSuppressed: left?.reason ?? null };
}

/** Many addresses at once (the team pasting "stop" replies). Returns what was done with each. */
export async function optOutMany(db: DB, raw: string, actor: Actor): Promise<{ done: string[]; invalid: string[] }> {
  const parts = raw
    .split(/[\s,;]+/)
    .map((s) => s.replace(/^<|>$/g, ""))
    .filter(Boolean)
    .slice(0, 1000);
  const done: string[] = [];
  const invalid: string[] = [];
  for (const p of [...new Set(parts.map((x) => x.toLowerCase()))]) {
    const e = cleanEmail(p);
    if (!e) {
      invalid.push(p);
      continue;
    }
    await optOutEmail(db, e, { source: "reply", actor });
    done.push(e);
  }
  return { done, invalid };
}
