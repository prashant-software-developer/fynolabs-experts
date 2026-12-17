// Onboarding once an offer is accepted (17 Dec 2026, Prashant: "when offer is accepted respective project
// to be created and in that project all onboarding details").
//
// - Accepting: when an expert signs the last document of an offer (the NDA, then every project document
//   due to them, at least one), the application moves to Signed by itself. The team can still move it.
// - The project: when an application reaches Signed or Active on a role with no project, a project is
//   made from the role (name, partner) and the role is linked to it, so every accepted person sits in one.
// - Onboarding details live on the project (projects.rules.onboarding: start date, lead, channel,
//   guidelines, what to expect, the steps between "Documents signed" and "Working on the project"), and
//   each person's progress on their application (applications.screening.onboarding: step → date). No
//   migration: both are jsonb columns that already exist.
// - Experts see the steps, dates, lead, links and the welcome text on their project page; never the
//   partner, pay or notes. Saving checks the texts for pay and the partner's name, like public job copy.
import { and, eq, inArray, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import { applications, experts, jobs, partners, projects } from "@/db/schema";
import { isIsoDate, todayIST } from "@/lib/crm/dates";
import { webUrl } from "@/lib/crm/labels";
import { cleanLongText, cleanText } from "@/lib/normalize";
import { mentionsPartner, payProblem, publicCopyProblems } from "@/lib/public-copy";
import { actorEmail, logActivity, type Actor } from "./activity";
import { addTimeline } from "./applications";
import { isUuid } from "./experts";

export type OnboardingStep = { key: string; label: string; hint: string | null };
export type OnboardingSetup = {
  steps: OnboardingStep[];
  startDate: string | null;
  lead: string | null;
  channelUrl: string | null;
  guidelinesUrl: string | null;
  welcome: string | null;
};

/** The first and last steps are fixed: the first is ticked by accepting, the last by the stage Active. */
export const FIRST_STEP: OnboardingStep = { key: "docs_signed", label: "Documents signed", hint: "The NDA and the project's agreement." };
export const LAST_STEP: OnboardingStep = { key: "active", label: "Working on the project", hint: "Your first tasks are done." };

/** The steps in between, from the New project playbook (welcome, platform invite, account, assessment). */
export const DEFAULT_MIDDLE_STEPS: OnboardingStep[] = [
  { key: "welcome", label: "Welcome email and community", hint: "Our final email with the project's channel and guidelines." },
  { key: "invited", label: "Invited to the work platform", hint: "Look for the invite in your email." },
  { key: "account", label: "Account created", hint: "Sign up with the invite, using the email you applied with." },
  { key: "assessment", label: "Assessment or bootcamp", hint: "Where the project has one." },
];

const ACCEPTED_STAGES = ["signed", "active", "ended"];
const MAX_STEPS = 12;

export const stepKey = (label: string): string =>
  label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40) || "step";

/** "Label | hint" (or "Label — hint"), one per line, into steps; the fixed first and last are left out. */
export function stepsFromText(text: string | null | undefined): OnboardingStep[] {
  const out: OnboardingStep[] = [];
  const seen = new Set([FIRST_STEP.key, LAST_STEP.key]);
  for (const line of (text ?? "").split(/\r?\n/)) {
    const [rawLabel, ...rest] = line.split(/\s+[|—–]\s+|\s*\|\s*/);
    const label = cleanText(rawLabel, 80);
    if (!label) continue;
    let key = stepKey(label);
    for (let i = 2; seen.has(key); i++) key = `${stepKey(label)}_${i}`;
    seen.add(key);
    out.push({ key, label, hint: cleanText(rest.join(" | "), 200) });
    if (out.length >= MAX_STEPS) break;
  }
  return out;
}

export const stepsToText = (steps: OnboardingStep[]): string => steps.map((s) => (s.hint ? `${s.label} | ${s.hint}` : s.label)).join("\n");

const str = (v: unknown, max = 500) => (typeof v === "string" ? cleanText(v, max) : null);

/** The project's onboarding set-up, with the default steps when none are saved. */
export function onboardingSetup(rules: Record<string, unknown> | null | undefined): OnboardingSetup & { middle: OnboardingStep[]; saved: boolean } {
  const raw = (rules?.onboarding ?? null) as Record<string, unknown> | null;
  const savedSteps = Array.isArray(raw?.steps)
    ? (raw!.steps as unknown[])
        .map((s) => (s && typeof s === "object" ? (s as Record<string, unknown>) : null))
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s.key === "string" && typeof s.label === "string"))
        .filter((s) => s.key !== FIRST_STEP.key && s.key !== LAST_STEP.key)
        .slice(0, MAX_STEPS)
        .map((s) => ({ key: String(s.key), label: String(s.label), hint: str(s.hint, 200) }))
    : null;
  const middle = savedSteps ?? DEFAULT_MIDDLE_STEPS;
  const startDate = str(raw?.startDate, 10);
  return {
    saved: Boolean(raw && Object.keys(raw).length),
    middle,
    steps: [FIRST_STEP, ...middle, LAST_STEP],
    startDate: startDate && isIsoDate(startDate) ? startDate : null,
    lead: str(raw?.lead, 120),
    channelUrl: str(raw?.channelUrl, 600),
    guidelinesUrl: str(raw?.guidelinesUrl, 600),
    welcome: typeof raw?.welcome === "string" ? cleanLongText(raw.welcome, 4000) : null,
  };
}

export type StepState = OnboardingStep & { doneOn: string | null };
export type Progress = { steps: StepState[]; done: number; total: number; next: StepState | null };

/** Dates done, by step key, from an application's screening. */
export function doneDates(screening: Record<string, unknown> | null | undefined): Record<string, string> {
  const raw = (screening?.onboarding ?? null) as Record<string, unknown> | null;
  const out: Record<string, string> = {};
  if (raw && typeof raw === "object") for (const [k, v] of Object.entries(raw)) if (typeof v === "string" && isIsoDate(v)) out[k] = v;
  return out;
}

/**
 * Where one person stands. "Documents signed" counts as done from Signed on, "Working on the project"
 * from Active on (dated by the stage change when no date was saved).
 */
export function onboardingProgress(steps: OnboardingStep[], screening: Record<string, unknown> | null | undefined, stage: string, stageChangedAt: Date | string | null): Progress {
  const dates = doneDates(screening);
  const changed = stageChangedAt ? todayIST(new Date(stageChangedAt)) : null;
  const states = steps.map((s) => {
    let doneOn: string | null = dates[s.key] ?? null;
    if (!doneOn && s.key === FIRST_STEP.key && ACCEPTED_STAGES.includes(stage)) doneOn = changed;
    if (!doneOn && s.key === LAST_STEP.key && (stage === "active" || stage === "ended")) doneOn = changed;
    return { ...s, doneOn };
  });
  const done = states.filter((s) => s.doneOn).length;
  return { steps: states, done, total: states.length, next: states.find((s) => !s.doneOn) ?? null };
}

// ---------------------------------------------------------------- the project

/** A short code from a role's title: initials of its main words (PDF Annotation QA Reviewer → PAQR). */
export function codeFromTitle(title: string): string {
  const words = title
    .replace(/\([^)]*\)/g, " ")
    .split(/[^A-Za-z0-9]+/)
    .filter((w) => w && !/^(and|of|the|for|in|a|an|to|with|&)$/i.test(w));
  const code = words
    .map((w) => (/^[A-Z0-9]{2,5}$/.test(w) ? w : w[0]))
    .join("")
    .toUpperCase()
    .slice(0, 8);
  return code.length >= 2 ? code : (words[0] ?? "PRJ").toUpperCase().slice(0, 6) || "PRJ";
}

const projectName = (title: string) => title.replace(/\s*\((AI Training|Remote|Part-time|Contract)\)\s*/gi, " ").replace(/\s+/g, " ").trim() || title;

/**
 * The role's project; when it has none, one is made from the role (code from its title, its partner,
 * active) and the role is linked to it. Returns the project id, or null when the role is gone.
 */
export async function ensureProjectForJob(db: DB, actor: Actor, jobId: string): Promise<{ id: string; created: boolean } | null> {
  const [job] = await db.select({ id: jobs.id, title: jobs.title, projectId: jobs.projectId, partnerId: jobs.partnerId }).from(jobs).where(eq(jobs.id, jobId)).limit(1);
  if (!job) return null;
  if (job.projectId) return { id: job.projectId, created: false };
  const base = codeFromTitle(job.title);
  const taken = new Set((await db.select({ code: projects.code }).from(projects).where(sql`${projects.code} like ${base + "%"}`)).map((r) => r.code));
  const by = actorEmail(actor);
  // A code taken in the meantime (another role, same initials) is skipped: never another role's project.
  let id: string | null = null;
  for (let i = 1, tries = 0; !id && tries < 20; i++) {
    const code = i === 1 ? base : `${base}${i}`;
    if (taken.has(code)) continue;
    tries++;
    const [row] = await db
      .insert(projects)
      .values({ code, name: projectName(job.title), kind: "managed", status: "active", companyId: job.partnerId ?? null, description: "Made when the first offer on this role was accepted.", createdBy: by, updatedBy: by })
      .onConflictDoNothing()
      .returning({ id: projects.id });
    if (row) id = row.id;
  }
  if (!id) return null;
  await db.update(jobs).set({ projectId: id, updatedAt: new Date() }).where(and(eq(jobs.id, job.id), sql`${jobs.projectId} is null`));
  const [linked] = await db.select({ projectId: jobs.projectId }).from(jobs).where(eq(jobs.id, job.id)).limit(1);
  if (linked?.projectId !== id) {
    // The role got a project at the same moment (another acceptance): ours is empty, so it goes.
    await db.delete(projects).where(eq(projects.id, id));
    return linked?.projectId ? { id: linked.projectId, created: false } : null;
  }
  await logActivity(db, { entityType: "project", entityId: id, actor, action: "created", detail: { because: "offer_accepted", jobId: job.id } });
  await logActivity(db, { entityType: "job", entityId: job.id, actor, action: "updated", detail: { fields: ["projectId"], because: "offer_accepted" } });
  return { id, created: true };
}

/** Saves one step's date on an application (null clears it). */
async function setStepDate(db: DB, applicationId: string, key: string, date: string | null): Promise<void> {
  const path = `{onboarding,${key}}`;
  await db
    .update(applications)
    .set({
      screening: date
        ? sql`jsonb_set(case when jsonb_typeof(${applications.screening}->'onboarding') = 'object' then ${applications.screening} else jsonb_set(coalesce(${applications.screening}, '{}'::jsonb), '{onboarding}', '{}'::jsonb) end, ${path}::text[], to_jsonb(${date}::text))`
        : sql`coalesce(${applications.screening}, '{}'::jsonb) #- ${path}::text[]`,
      updatedAt: new Date(),
    })
    .where(eq(applications.id, applicationId));
}

/**
 * After an application reaches Signed or Active (by the team, in bulk or by accepting in the portal):
 * the role gets its project if it has none, and the fixed step for that stage is dated today.
 */
export async function afterAccepted(db: DB, actor: Actor, applicationId: string): Promise<{ projectId: string; created: boolean } | null> {
  const [a] = await db.select({ id: applications.id, jobId: applications.jobId, stage: applications.stage, screening: applications.screening }).from(applications).where(eq(applications.id, applicationId)).limit(1);
  if (!a || !ACCEPTED_STAGES.includes(a.stage)) return null;
  const project = await ensureProjectForJob(db, actor, a.jobId);
  const dates = doneDates(a.screening);
  const today = todayIST();
  if (!dates[FIRST_STEP.key]) await setStepDate(db, a.id, FIRST_STEP.key, today);
  if (a.stage === "active" && !dates[LAST_STEP.key]) await setStepDate(db, a.id, LAST_STEP.key, today);
  return project ? { projectId: project.id, created: project.created } : null;
}

// ---------------------------------------------------------------- accepting in the portal

const PORTAL_ACTOR: Actor = { email: "expert-portal", role: "expert" };

/**
 * Accepts every offer whose documents are now all signed: the NDA, then each project document due for
 * that project (at least one). Each such application moves from Selected or Documents sent to Signed,
 * which also dates "Documents signed" (setPipelineStage → afterAccepted). Returns the ones it moved.
 */
export async function acceptReadyOffers(db: DB, expertId: string): Promise<string[]> {
  if (!isUuid(expertId)) return [];
  const offers = await db
    .select({ id: applications.id, projectId: projects.id, projectName: projects.name })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .innerJoin(projects, eq(projects.id, jobs.projectId))
    .where(and(eq(applications.expertId, expertId), inArray(applications.stage, ["selected", "documents"]), sql`${applications.status} <> 'withdrawn'`));
  if (!offers.length) return [];
  const { ownDocuments } = await import("./portal-documents");
  const docs = await ownDocuments(db, expertId);
  if (docs.toSign.some((d) => !d.project && d.kind === "nda")) return [];
  const { setPipelineStage } = await import("./pipelines");
  const moved: string[] = [];
  // Documents name their project by its name; two of their projects with one name can't be told apart, so neither moves.
  const ids = new Map<string, Set<string>>();
  for (const o of offers) ids.set(o.projectName, (ids.get(o.projectName) ?? new Set()).add(o.projectId));
  for (const o of offers) {
    if ((ids.get(o.projectName)?.size ?? 0) > 1) continue;
    const toSign = docs.toSign.some((d) => d.project === o.projectName);
    const signed = docs.signed.some((d) => d.project === o.projectName);
    if (toSign || !signed) continue;
    const r = await setPipelineStage(db, PORTAL_ACTOR, o.id, { stage: "signed", detail: "Offer accepted in the portal: every document signed." });
    if (r.ok && r.changed) moved.push(o.id);
  }
  return moved;
}

// ---------------------------------------------------------------- the team's side

export type SetupInput = { startDate?: string | null; lead?: string | null; channelUrl?: string | null; guidelinesUrl?: string | null; welcome?: string | null; steps?: string | null };

/** Saves the project's onboarding set-up. Experts read it, so it is checked for pay and the partner's name. */
export async function saveOnboardingSetup(db: DB, actor: Actor, projectId: string, input: SetupInput): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!isUuid(projectId)) return { ok: false, reason: "That project no longer exists." };
  const [p] = await db.select({ id: projects.id, rules: projects.rules, partner: partners.name }).from(projects).leftJoin(partners, eq(partners.id, projects.companyId)).where(eq(projects.id, projectId)).limit(1);
  if (!p) return { ok: false, reason: "That project no longer exists." };
  const startDate = cleanText(input.startDate, 10);
  if (startDate && !isIsoDate(startDate)) return { ok: false, reason: "The start date is a date." };
  const steps = stepsFromText(input.steps);
  const urls: Record<"channelUrl" | "guidelinesUrl", string | null> = { channelUrl: null, guidelinesUrl: null };
  for (const k of ["channelUrl", "guidelinesUrl"] as const) {
    const raw = cleanText(input[k], 600);
    if (raw && !webUrl(raw)) return { ok: false, reason: `The ${k === "channelUrl" ? "channel" : "guidelines"} link isn't a web address.` };
    urls[k] = raw ? webUrl(raw) : null;
  }
  const value = {
    startDate: startDate || null,
    lead: cleanText(input.lead, 120),
    ...urls,
    welcome: cleanLongText(input.welcome, 4000),
    steps: steps.length ? steps : DEFAULT_MIDDLE_STEPS,
  };
  const problems = publicCopyProblems(
    [
      { field: "lead", label: "Project lead", text: value.lead },
      { field: "welcome", label: "What to expect", text: value.welcome },
      { field: "steps", label: "The steps", text: stepsToText(value.steps) },
      { field: "channelUrl", label: "The channel link", text: value.channelUrl },
      { field: "guidelinesUrl", label: "The guidelines link", text: value.guidelinesUrl },
    ],
    p.partner,
  );
  if (problems.length) return { ok: false, reason: `${problems[0].message.replace(/Public job material/, "Experts see this, and it")}` };
  await db
    .update(projects)
    .set({ rules: { ...(p.rules ?? {}), onboarding: value }, updatedAt: new Date(), updatedBy: actorEmail(actor) })
    .where(eq(projects.id, projectId));
  await logActivity(db, { entityType: "project", entityId: projectId, actor, action: "updated", detail: { fields: ["onboarding"] } });
  return { ok: true };
}

export type OnboardingPerson = { applicationId: string; expertId: string; name: string; jobTitle: string; stage: string; stageChangedAt: Date; progress: Progress };

/** Everyone who accepted an offer on the project's roles (Signed or Active), with where they stand. */
export async function onboardingPeople(db: DB, projectId: string, steps: OnboardingStep[]): Promise<OnboardingPerson[]> {
  if (!isUuid(projectId)) return [];
  const rows = await db
    .select({ applicationId: applications.id, expertId: experts.id, name: experts.fullName, jobTitle: jobs.title, stage: applications.stage, stageChangedAt: applications.stageChangedAt, screening: applications.screening })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .innerJoin(experts, eq(experts.id, applications.expertId))
    .where(and(eq(jobs.projectId, projectId), inArray(applications.stage, ["signed", "active"])))
    .orderBy(sql`${applications.stageChangedAt} desc`)
    .limit(2000);
  return rows.map((r) => ({ ...r, name: r.name || "Unnamed", progress: onboardingProgress(steps, r.screening, r.stage, r.stageChangedAt) }));
}

/**
 * Marks one step done (dated) or not done for some of the project's accepted people. The last step is
 * the stage Active: marking it moves them to Active (and undoing it is a stage change the team makes).
 */
export async function markOnboardingStep(
  db: DB,
  actor: Actor,
  projectId: string,
  input: { applicationIds: string[]; step: string; done: boolean; date?: string | null },
): Promise<{ ok: true; n: number } | { ok: false; reason: string }> {
  if (!isUuid(projectId)) return { ok: false, reason: "That project no longer exists." };
  const [p] = await db.select({ rules: projects.rules }).from(projects).where(eq(projects.id, projectId)).limit(1);
  if (!p) return { ok: false, reason: "That project no longer exists." };
  const step = onboardingSetup(p.rules).steps.find((s) => s.key === input.step);
  if (!step) return { ok: false, reason: "Pick a step." };
  const ids = input.applicationIds.filter(isUuid);
  if (!ids.length) return { ok: false, reason: "Tick the people first." };
  const date = cleanText(input.date, 10) || todayIST();
  if (!isIsoDate(date)) return { ok: false, reason: "The date is a date." };
  const rows = await db
    .select({ id: applications.id, expertId: applications.expertId, stage: applications.stage, jobTitle: jobs.title })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .where(and(inArray(applications.id, ids), eq(jobs.projectId, projectId), inArray(applications.stage, ["signed", "active"])));
  if (!rows.length) return { ok: false, reason: "None of them have accepted an offer on this project." };
  if (step.key === LAST_STEP.key && !input.done) return { ok: false, reason: "To undo Working on the project, move the person back a stage in their pipeline." };
  if (step.key === FIRST_STEP.key && !input.done) return { ok: false, reason: "Documents signed follows the stage: to undo it, move the person back a stage in their pipeline." };
  const { setPipelineStage } = await import("./pipelines");
  const by = actorEmail(actor);
  let n = 0;
  let refused: string | null = null;
  for (const r of rows) {
    if (step.key === LAST_STEP.key && r.stage !== "active") {
      // The stage first: if Active is refused, the step stays not done.
      const moved = await setPipelineStage(db, actor, r.id, { stage: "active", startedOn: date, detail: "Onboarding finished." });
      if (!moved.ok) {
        refused = moved.reason;
        continue;
      }
      await setStepDate(db, r.id, step.key, date);
      n++;
      continue;
    }
    await setStepDate(db, r.id, step.key, input.done ? date : null);
    n++;
    await addTimeline(db, { expertId: r.expertId, applicationId: r.id, kind: "note", summary: `${r.jobTitle}: onboarding · ${step.label} ${input.done ? "done" : "not done"}`, by });
  }
  if (!n) return { ok: false, reason: refused ?? "Nothing changed." };
  await logActivity(db, { entityType: "project", entityId: projectId, actor, action: "onboarding_step", detail: { step: step.key, done: input.done, n } });
  return { ok: true, n };
}

// ---------------------------------------------------------------- the expert's side

/** The expert's own onboarding on one application: the set-up (no partner, pay or notes) and their progress. */
export async function ownOnboarding(db: DB, expertId: string, applicationId: string) {
  if (!isUuid(expertId) || !isUuid(applicationId)) return null;
  const [r] = await db
    .select({ stage: applications.stage, stageChangedAt: applications.stageChangedAt, screening: applications.screening, rules: projects.rules, discord: projects.discord, partner: partners.name })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .innerJoin(projects, eq(projects.id, jobs.projectId))
    .leftJoin(partners, eq(partners.id, projects.companyId))
    .where(and(eq(applications.id, applicationId), eq(applications.expertId, expertId)))
    .limit(1);
  if (!r || !ACCEPTED_STAGES.includes(r.stage)) return null;
  const setup = onboardingSetup(r.rules);
  // What experts read is checked again here: the raw rules on the Details tab can change it unchecked.
  const safe = (t: string | null) => (t && !payProblem(t) && !mentionsPartner(t, r.partner) ? t : null);
  const channel = setup.channelUrl ?? (r.discord && /^https?:\/\//i.test(r.discord) ? r.discord : null);
  return {
    startDate: setup.startDate,
    lead: safe(setup.lead),
    channelUrl: safe(channel),
    guidelinesUrl: safe(setup.guidelinesUrl),
    welcome: safe(setup.welcome),
    progress: onboardingProgress(setup.steps, r.screening, r.stage, r.stageChangedAt),
  };
}
