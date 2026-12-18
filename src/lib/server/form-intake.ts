// Form intake (19 Dec 2026, Prashant: "make sure all people applied via form or anything are first
// added as expert"). The client project forms (Google Forms behind the client sheets) post their replies
// here from the Drive tools script (client_sheets.gs, hubIntake), every 15 minutes:
// - everyone who answered becomes an expert (found by email, else made: status Applicant, source
//   "interest_form" with the form's name), so the Hub is the one list of people;
// - when the project has an open role in the Hub and they said they're interested, they get an
//   application on it (stage Applied), with their form answers, unless they already have one;
// - nothing already in a record is overwritten (empty fields are filled), people who asked to be
//   deleted or not contacted are skipped, and a row seen before changes nothing. Logged in hub.activity.
import { and, eq, inArray, or, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import { applications, experts, jobs, projects } from "@/db/schema";
import { cleanText, normalizeLinkedin } from "@/lib/normalize";
import { logActivity, type Actor } from "./activity";
import { addTimeline } from "./applications";
import { isErasedEmail } from "./erasure";

export const INTAKE_ACTOR: Actor = { email: "form-intake", role: "system" };
export const MAX_INTAKE_ROWS = 300;

export type IntakeRow = {
  email: string;
  name?: string | null;
  country?: string | null;
  linkedin?: string | null;
  /** False when they answered "not interested": they become an expert, but get no application. */
  interested?: boolean | null;
  submittedAt?: string | null;
  answers?: Record<string, string>;
};
export type IntakeInput = { form: string; project?: string | null; rows: IntakeRow[] };
export type IntakeResult = { created: number; existing: number; applied: number; skipped: number; invalid: number; role: string | null };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The project's open role, by its Discord code (P101) or Hub code (PDFQA). Null when it has none. */
async function roleFor(db: DB, project: string | null | undefined) {
  const key = cleanText(project, 40);
  if (!key) return null;
  const [r] = await db
    .select({ id: jobs.id, title: jobs.title, slug: jobs.slug })
    .from(jobs)
    .innerJoin(projects, eq(projects.id, jobs.projectId))
    .where(and(or(eq(projects.discord, key), eq(projects.code, key.toUpperCase())), sql`${jobs.status} <> 'closed'`))
    .orderBy(sql`case ${jobs.status} when 'open' then 0 else 1 end`, jobs.createdAt)
    .limit(1);
  return r ?? null;
}

/** Answers kept on the application: short strings only, at most 40 questions. */
function cleanAnswers(a: Record<string, string> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(a ?? {}).slice(0, 40)) {
    const key = cleanText(k, 200);
    const val = cleanText(typeof v === "string" ? v : String(v ?? ""), 2000);
    if (key && val) out[key] = val;
  }
  return out;
}

export async function intakeFormRows(db: DB, input: IntakeInput, now: Date = new Date()): Promise<IntakeResult> {
  const form = cleanText(input.form, 120) ?? "Interest form";
  const role = await roleFor(db, input.project);
  const result: IntakeResult = { created: 0, existing: 0, applied: 0, skipped: 0, invalid: 0, role: role?.slug ?? null };
  // One row per email (the latest answer wins), at most MAX_INTAKE_ROWS.
  const byEmail = new Map<string, IntakeRow>();
  for (const r of input.rows.slice(0, MAX_INTAKE_ROWS)) {
    const email = String(r.email ?? "").trim().toLowerCase();
    if (!EMAIL.test(email) || email.length > 254) {
      result.invalid++;
      continue;
    }
    byEmail.set(email, { ...r, email });
  }
  if (!byEmail.size) return result;
  const emails = [...byEmail.keys()];
  const found = await db
    .select({ id: experts.id, email: experts.email, status: experts.status, fullName: experts.fullName, country: experts.country, linkedinUrl: experts.linkedinUrl })
    .from(experts)
    .where(inArray(sql`lower(${experts.email})`, emails));
  const known = new Map(found.map((e) => [String(e.email).toLowerCase(), e]));
  const applied = role
    ? new Set(
        (await db.select({ expertId: applications.expertId }).from(applications).where(and(eq(applications.jobId, role.id), inArray(applications.expertId, found.map((f) => f.id).concat(["00000000-0000-0000-0000-000000000000"]))))).map(
          (a) => a.expertId,
        ),
      )
    : new Set<string>();

  for (const [email, r] of byEmail) {
    const name = cleanText(r.name, 200);
    const country = cleanText(r.country, 80);
    const linkedin = r.linkedin ? normalizeLinkedin(r.linkedin) : null;
    let person = known.get(email);
    if (person?.status === "do_not_contact" || (!person && (await isErasedEmail(db, email)))) {
      result.skipped++;
      continue;
    }
    let expertId: string;
    if (person) {
      expertId = person.id;
      result.existing++;
      // Fill only what's empty.
      const patch: Partial<typeof experts.$inferInsert> = {};
      if (!person.country && country) patch.country = country;
      if (!person.linkedinUrl && linkedin) patch.linkedinUrl = linkedin;
      if (Object.keys(patch).length) {
        await db.update(experts).set({ ...patch, updatedAt: now }).where(eq(experts.id, expertId));
        await logActivity(db, { entityType: "expert", entityId: expertId, actor: INTAKE_ACTOR, action: "updated_by_form", detail: { form, fields: Object.keys(patch) } });
      }
    } else {
      const [row] = await db
        .insert(experts)
        .values({
          fullName: name ?? email.split("@")[0],
          email,
          country,
          linkedinUrl: linkedin,
          status: "applicant",
          primarySource: "job_form",
          sourceChannel: "interest_form",
          sourceDetail: form,
          tags: ["interest-form"],
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing()
        .returning({ id: experts.id });
      if (!row) {
        const [again] = await db.select({ id: experts.id }).from(experts).where(sql`lower(${experts.email}) = ${email}`).limit(1);
        if (!again) {
          result.invalid++;
          continue;
        }
        expertId = again.id;
        result.existing++;
      } else {
        expertId = row.id;
        result.created++;
        await logActivity(db, { entityType: "expert", entityId: expertId, actor: INTAKE_ACTOR, action: "created", detail: { source: "interest_form", form } });
        await addTimeline(db, { expertId, kind: "application", summary: `Answered the form: ${form}`, by: "form-intake" });
      }
      person = { id: expertId, email, status: "applicant", fullName: name ?? email, country, linkedinUrl: linkedin };
    }
    // An application on the project's role, once, if they're interested.
    if (role && r.interested !== false && !applied.has(expertId)) {
      const [app] = await db
        .insert(applications)
        .values({ jobId: role.id, expertId, status: "new", stage: "new", channel: "applied", answers: cleanAnswers(r.answers), source: { ref: `form:${form}`.slice(0, 120) }, createdAt: now, updatedAt: now })
        .onConflictDoNothing()
        .returning({ id: applications.id });
      applied.add(expertId);
      if (app) {
        result.applied++;
        await logActivity(db, { entityType: "application", entityId: app.id, actor: INTAKE_ACTOR, action: "created", detail: { jobId: role.id, expertId, form } });
        await addTimeline(db, { expertId, applicationId: app.id, kind: "application", summary: `Applied to ${role.title} (form: ${form})`, by: "form-intake" });
      }
    }
  }
  return result;
}
