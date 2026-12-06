"use server";
// Expert portal actions. The expert id always comes from the signed-in session (ownExpertId), never
// from the form, so nobody can change someone else's record.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { ownExpertId } from "@/lib/auth/expert";
import { checkCvUpload } from "@/lib/server/cv";
import { completeness, isStep, ONBOARDING_STEPS, ownCv, ownProfile, requestDeletion, saveStep, setOwnConsent, toggleSaved, uploadOwnCv, type StepValues } from "@/lib/server/portal";
import { confirmAvailability } from "@/lib/server/portal-home";
import { markNotificationsSeen } from "@/lib/server/portal-notifications";

export type StepFormState = { errors?: Record<string, string>; values?: StepValues; message?: string };

const msg = (path: string, kind: "ok" | "error", text: string) => `${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(text)}`;

async function me(): Promise<string> {
  const id = await ownExpertId();
  if (!id) redirect("/join?callbackUrl=/me");
  return id;
}

export async function saveOnboarding(_prev: StepFormState, fd: FormData): Promise<StepFormState> {
  const step = String(fd.get("step") ?? "");
  if (!isStep(step)) return { message: "Unknown step." };
  const id = await me();
  const db = await getDb();
  const res = await saveStep(db, id, step, fd);
  if (!res.ok) return { errors: res.errors, values: res.values, message: res.message };
  revalidatePath("/me");
  const i = ONBOARDING_STEPS.findIndex((s) => s.id === step);
  const next = ONBOARDING_STEPS[i + 1];
  if (fd.get("then") === "profile" || !next) {
    if (next) redirect(msg("/me/profile", "ok", "Saved."));
    const [p, cv] = await Promise.all([ownProfile(db, id), ownCv(db, id)]);
    const score = p ? completeness(p, Boolean(cv)) : null;
    redirect(msg("/me/profile", "ok", !score || score.percent === 100 ? "All steps saved. Your profile is ready for matching." : `All steps saved. Your profile is ${score.percent}% complete: add the rest below.`));
  }
  redirect(`/me/onboarding?step=${next.id}&saved=${step}`);
}

/** Home: the weekly check-in ("my availability is still right"). */
export async function confirmMyAvailability() {
  const id = await me();
  await confirmAvailability(await getDb(), id);
  revalidatePath("/me", "layout");
  redirect(msg("/me", "ok", "Thanks. Your availability is confirmed for this week."));
}

export async function uploadMyCv(fd: FormData) {
  const id = await me();
  const file = fd.get("file");
  if (!(file instanceof File) || !file.size) redirect(msg("/me", "error", "Choose a file first."));
  const problem = checkCvUpload(file);
  if (problem) redirect(msg("/me", "error", problem));
  const db = await getDb();
  await uploadOwnCv(db, id, { filename: file.name, mime: file.type, bytes: new Uint8Array(await file.arrayBuffer()) });
  revalidatePath("/me");
  redirect(msg("/me", "ok", "CV uploaded. It's now the one we use."));
}

/** Back to a section of Profile → Account, with the answer shown in that section. */
const toAccount = (section: "consent" | "data", text: string) => `/me/profile?tab=account&s=${section}&ok=${encodeURIComponent(text)}#${section}`;

export async function setMyConsent(fd: FormData) {
  const id = await me();
  const value = String(fd.get("consent") ?? "");
  if (value !== "yes" && value !== "no") redirect("/me/profile?tab=account#consent");
  await setOwnConsent(await getDb(), id, value);
  revalidatePath("/me", "layout");
  redirect(toAccount("consent", value === "yes" ? "Thanks. We may now share your profile and CV with partners for roles you apply to." : "Recorded. We won't share your profile or CV with partners."));
}

export async function requestMyDeletion(fd: FormData) {
  const id = await me();
  const res = await requestDeletion(await getDb(), id, String(fd.get("note") ?? ""));
  revalidatePath("/me", "layout");
  redirect(toAccount("data", res.created ? "Request received. We will delete your data and confirm by email within 30 days." : "We already have your request and are working on it."));
}

/** Save a role for later, or take it off Saved (Home → Saved). Goes back to where it was pressed. */
export async function toggleSavedRole(fd: FormData) {
  const id = await me();
  const slug = String(fd.get("slug") ?? "");
  const back = String(fd.get("back") ?? "");
  const saved = await toggleSaved(await getDb(), id, slug);
  revalidatePath("/me");
  const to = back.startsWith("/me") && !back.startsWith("//") ? back.split("?")[0] + (back.includes("tab=saved") ? "?tab=saved" : "") : "/me?tab=saved";
  redirect(msg(to, "ok", saved ? "Saved. Find it under Home → Saved." : "Removed from Saved."));
}

/** The notification panel was opened: everything in it is now read (the unread count resets on every device). */
export async function markMyNotificationsSeen(): Promise<void> {
  const id = await ownExpertId();
  if (!id) return;
  await markNotificationsSeen(await getDb(), id);
}
