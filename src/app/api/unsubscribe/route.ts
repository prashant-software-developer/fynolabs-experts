// One-click unsubscribe for mail apps (RFC 8058): an email sent with
//   List-Unsubscribe: <https://…/api/unsubscribe?t=TOKEN>, <mailto:hello@fynolabs.si?subject=unsubscribe>
//   List-Unsubscribe-Post: List-Unsubscribe=One-Click
// gets Gmail's and Apple Mail's own "Unsubscribe" button, which POSTs here. Public; the token is the proof.
// A GET (someone opening the link) goes to the page, which asks before doing anything.
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { emailForToken, optOutEmail } from "@/lib/server/unsubscribe";

export async function POST(req: NextRequest) {
  const t = req.nextUrl.searchParams.get("t");
  const db = await getDb();
  const email = await emailForToken(db, t);
  if (!email) return NextResponse.json({ error: "Unknown or expired link" }, { status: 404 });
  await optOutEmail(db, email, { source: "one_click" });
  return NextResponse.json({ ok: true });
}

export function GET(req: NextRequest) {
  const t = req.nextUrl.searchParams.get("t") ?? "";
  return NextResponse.redirect(new URL(`/unsubscribe${t ? `?t=${encodeURIComponent(t)}` : ""}`, req.nextUrl.origin), 303);
}
