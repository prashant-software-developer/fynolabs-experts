"use server";
// The public unsubscribe page's two buttons. A personal link (?t=) proves the address, so it can
// opt out and back in; an address typed in can only opt out (anyone may stop emails, nobody can
// start them for someone else), with the same answer for every address and a rate limit.
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { clientIp } from "@/lib/server/portal-documents";
import { overLimit, recordAttempt } from "@/lib/server/rate-limit";
import { cleanEmail, emailForToken, optOutEmail, resubscribeEmail } from "@/lib/server/unsubscribe";

const withT = (t: string, state: string) => `/unsubscribe?t=${encodeURIComponent(t)}&state=${state}`;

export async function unsubscribeAction(fd: FormData) {
  const db = await getDb();
  const t = String(fd.get("t") ?? "");
  if (t) {
    const email = await emailForToken(db, t);
    if (email) {
      await optOutEmail(db, email, { source: "link" });
      redirect(withT(t, "out"));
    }
  }
  const email = cleanEmail(fd.get("email"));
  if (!email) redirect("/unsubscribe?state=invalid");
  const ip = clientIp(await headers()) ?? "unknown";
  if (await overLimit(db, "unsub_ip", ip)) redirect("/unsubscribe?state=limited");
  await recordAttempt(db, "unsub_ip", ip);
  await optOutEmail(db, email, { source: "form" });
  redirect("/unsubscribe?state=sent");
}

export async function resubscribeAction(fd: FormData) {
  const db = await getDb();
  const t = String(fd.get("t") ?? "");
  const email = await emailForToken(db, t);
  if (!email) redirect("/unsubscribe");
  await resubscribeEmail(db, email, { source: "link" });
  redirect(withT(t, "in"));
}
