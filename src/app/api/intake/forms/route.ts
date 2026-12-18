// POST /api/intake/forms: the client project forms' replies, from the Drive tools script
// (client_sheets.gs → hubIntake). Every person becomes an expert; interested ones get an application on
// the project's role (src/lib/server/form-intake.ts). Public route, guarded by the shared key in the
// "x-intake-key" header (INTAKE_KEY in Vercel and in the script's properties; never in code or chat).
import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { intakeFormRows, MAX_INTAKE_ROWS, type IntakeRow } from "@/lib/server/form-intake";

export const maxDuration = 60;

const digest = (s: string) => createHash("sha256").update(s).digest();

function keyOk(given: string | null): boolean {
  const want = (process.env.INTAKE_KEY ?? "").trim();
  if (want.length < 24 || !given) return false;
  return timingSafeEqual(digest(given.trim()), digest(want));
}

export async function POST(req: NextRequest) {
  if (!keyOk(req.headers.get("x-intake-key"))) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Send JSON" }, { status: 400 });
  }
  const b = body as { form?: unknown; project?: unknown; rows?: unknown };
  if (typeof b.form !== "string" || !Array.isArray(b.rows)) return NextResponse.json({ error: "Send { form, project?, rows: [...] }" }, { status: 400 });
  if (b.rows.length > MAX_INTAKE_ROWS) return NextResponse.json({ error: `At most ${MAX_INTAKE_ROWS} rows a call` }, { status: 413 });
  const rows = (b.rows as unknown[]).filter((r): r is IntakeRow => Boolean(r) && typeof r === "object" && typeof (r as IntakeRow).email === "string");
  const db = await getDb();
  const result = await intakeFormRows(db, { form: b.form, project: typeof b.project === "string" ? b.project : null, rows });
  return NextResponse.json({ ok: true, ...result });
}
