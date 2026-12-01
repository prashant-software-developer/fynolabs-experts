import Link from "next/link";
import { Bookmark, BriefcaseBusiness, ChevronDown, ChevronRight, FileSignature, Mail, Send } from "@/components/icons";
import { getDb } from "@/db/client";
import { portalContext } from "@/lib/auth/expert";
import { one, type SearchParams } from "@/lib/filters";
import { fmtDate } from "@/lib/format";
import { toPublicJob } from "@/lib/jobs-public";
import { listPublicJobs } from "@/lib/server/jobs";
import { bucketOf, ownApplications, savedSlugs } from "@/lib/server/portal";
import { homeData, type HomeTask } from "@/lib/server/portal-home";
import { ownDocuments } from "@/lib/server/portal-documents";
import { rateText } from "@/lib/server/payouts";
import { PortalCard, PortalEmpty, PortalHeader, PortalTabs } from "@/components/portal/page";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/client";
import { FlashFromParams } from "@/components/ui/feedback";
import { confirmMyAvailability, toggleSavedRole } from "./actions";

export const metadata = { title: "Home" };

const TABS = ["offers", "projects", "applications", "saved"] as const;
type Tab = (typeof TABS)[number];

function dueText(due: string | null): { text: string; urgent: boolean } | null {
  if (!due) return null;
  const days = Math.round((Date.parse(`${due}T00:00:00Z`) - Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`)) / 86_400_000);
  if (days < 0) return { text: `Overdue by ${-days} day${days === -1 ? "" : "s"}`, urgent: true };
  if (days === 0) return { text: "Due today", urgent: true };
  return { text: `Due in ${days} day${days === 1 ? "" : "s"}`, urgent: days <= 3 };
}

function TaskCard({ t }: { t: HomeTask }) {
  const due = dueText(t.due);
  return (
    <PortalCard className="flex flex-col p-5">
      {due ? <p className={due.urgent ? "mb-2 text-xs text-danger" : "mb-2 text-xs text-muted-foreground"}>{due.text}</p> : null}
      <h3 className="text-[17px] leading-snug text-foreground">{t.title}</h3>
      <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted-foreground">{t.body}</p>
      <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
        {t.form === "confirm-availability" ? (
          <>
            <Link href={t.href} className={buttonClass("ghost", "sm")}>
              Change hours
            </Link>
            <form action={confirmMyAvailability}>
              <SubmitButton size="sm" pendingText="Saving…">
                Still right
              </SubmitButton>
            </form>
          </>
        ) : (
          <Link href={t.href} className={buttonClass("primary", "sm")}>
            {t.cta}
          </Link>
        )}
      </div>
    </PortalCard>
  );
}

const STATUS: Record<string, { label: string; tone: "success" | "warning" | "muted" }> = {
  active: { label: "Active", tone: "success" },
  paused: { label: "Paused", tone: "warning" },
  ended: { label: "Ended", tone: "muted" },
};

type Project = Awaited<ReturnType<typeof homeData>>["current"][number];

/** The icon square at the start of a row (hidden on phones, where the title needs the room). */
const TILE = "hidden h-11 w-11 shrink-0 place-items-center rounded-lg sm:grid";

function ProjectRow({ p }: { p: Project }) {
  const s = STATUS[p.status] ?? STATUS.active;
  const when = p.status === "ended" ? (p.startDate || p.endDate ? `${fmtDate(p.startDate)} – ${fmtDate(p.endDate)}` : null) : p.startDate ? `Since ${fmtDate(p.startDate)}` : null;
  return (
    <li className="flex flex-wrap items-center gap-4 px-5 py-4">
      <span className={p.status === "active" ? `${TILE} bg-primary text-primary-foreground` : `${TILE} border border-border bg-secondary text-foreground/60`} aria-hidden>
        <BriefcaseBusiness className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-[16px] text-foreground sm:truncate">{p.title}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">{rateText(p.basis, p.rate, p.currency)}</p>
      </div>
      {when ? <p className="hidden text-sm text-muted-foreground sm:block">{when}</p> : null}
      <Badge tone={s.tone}>{s.label}</Badge>
    </li>
  );
}

type App = Awaited<ReturnType<typeof ownApplications>>[number];

/** Applications as rows: the whole row opens the application. */
function AppList({ apps }: { apps: App[] }) {
  return (
    <PortalCard>
      <ul className="divide-y divide-border">
        {apps.map((a) => (
          <li key={a.id}>
            <Link href={`/me/applications/${a.id}`} className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none">
              <span className={`${TILE} border border-border bg-secondary text-foreground/60`} aria-hidden>
                <Send className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[16px] text-foreground underline-offset-4 group-hover:underline sm:block sm:truncate">{a.title}</span>
                <span className="mt-0.5 block text-sm text-muted-foreground">Applied {fmtDate(a.createdAt)}</span>
              </span>
              <Badge tone={a.status === "rejected" || a.status === "withdrawn" ? "muted" : "neutral"}>{a.statusLabel}</Badge>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </PortalCard>
  );
}

export default async function HomePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const ctx = await portalContext("/me");
  if (ctx.kind !== "expert") return null;
  const db = await getDb();
  const [h, allApps, saved, open, docs] = await Promise.all([homeData(db, ctx.expertId), ownApplications(db, ctx.expertId), savedSlugs(db, ctx.expertId), listPublicJobs(db), ownDocuments(db, ctx.expertId)]);
  // Home's tabs (1 Dec 2026, Prashant): Offers first (accept one by signing its documents, then it moves
  // to Projects), Projects, Applications (with invitations and past ones), Saved roles.
  // An offer is accepted once its documents are signed: the NDA and at least one of its project's
  // documents, none left to sign. It shows under Projects ("Starting soon") until the team moves the stage on.
  const ndaToSign = docs.toSign.filter((d) => !d.project && d.kind === "nda").length;
  const toSignFor = (projectName: string | null) => (projectName ? docs.toSign.filter((d) => d.project === projectName).length : 0);
  const accepted = (a: (typeof allApps)[number]) => !ndaToSign && Boolean(a.projectName) && toSignFor(a.projectName) === 0 && docs.signed.some((d) => d.project === a.projectName);
  const offers = allApps.filter((a) => bucketOf(a) === "offer" && !accepted(a));
  const started = allApps.filter((a) => bucketOf(a) === "project" || (bucketOf(a) === "offer" && accepted(a)));
  const applied = allApps.filter((a) => bucketOf(a) === "applied");
  const pastApps = allApps.filter((a) => bucketOf(a) === "past");
  const openBySlug = new Map(open.map((j) => [j.slug, j]));
  const savedJobs = saved.map((sl) => openBySlug.get(sl)).filter((j): j is NonNullable<typeof j> => Boolean(j)).map(toPublicJob);
  const appliedSlugs = new Set(allApps.map((a) => a.slug));
  const projectCount = h.current.length + started.length;
  const raw = one(sp.tab) === "invitations" ? "applications" : one(sp.tab);
  const tab: Tab = (TABS as readonly string[]).includes(raw ?? "")
    ? (raw as Tab)
    : offers.length
      ? "offers"
      : projectCount || h.past.length
        ? "projects"
        : applied.length || h.invites.length || pastApps.length
          ? "applications"
          : savedJobs.length
            ? "saved"
            : "offers";
  // Every tab names itself in the address: plain /me opens the default tab, so a link to /me alone could bounce.
  const tabHref = (t: Tab) => `/me?tab=${t}`;
  return (
    <>
      <PortalHeader title={`Welcome back, ${h.firstName}!`} />
      <FlashFromParams ok={one(sp.ok)} error={one(sp.error)} />

      <section className="mb-12" aria-labelledby="tasks-title">
        <h2 id="tasks-title" className="mb-4 text-[17px] text-muted-foreground">
          Important tasks <span className="tabular">({h.tasks.length})</span>
        </h2>
        {h.tasks.length ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {h.tasks.map((t) => (
              <TaskCard key={t.key} t={t} />
            ))}
          </div>
        ) : (
          <PortalCard className="px-5 py-5 text-sm text-muted-foreground">You&apos;re all caught up. We&apos;ll put anything that needs you here.</PortalCard>
        )}
      </section>

      <PortalTabs
        label="Your work"
        tabs={[
          { href: tabHref("offers"), label: "Offers", active: tab === "offers", count: offers.length },
          { href: tabHref("projects"), label: "Projects", active: tab === "projects", count: projectCount },
          { href: tabHref("applications"), label: "Applications", active: tab === "applications", count: applied.length + h.invites.length },
          { href: tabHref("saved"), label: "Saved", active: tab === "saved", count: savedJobs.length },
        ]}
      />

      {tab === "offers" ? (
        offers.length ? (
          <PortalCard>
            <ul className="divide-y divide-border">
              {offers.map((o) => {
                const n = toSignFor(o.projectName) + ndaToSign;
                return (
                  <li key={o.id}>
                    <Link href={`/me/offers/${o.id}`} className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none">
                      <span className={`${TILE} bg-primary text-primary-foreground`} aria-hidden>
                        <FileSignature className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-[16px] text-foreground underline-offset-4 group-hover:underline sm:block sm:truncate">{o.title}</span>
                        <span className="mt-0.5 block text-sm text-muted-foreground">Offer received {fmtDate(o.stageChangedAt)}</span>
                      </span>
                      <Badge tone={n ? "warning" : "info"} pill>
                        {n ? `${n} to sign` : "Waiting for documents"}
                      </Badge>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </PortalCard>
        ) : (
          <PortalEmpty title="No offers right now" description="When you're selected for a role, the offer shows here. Accept it by signing its documents, and it moves to Projects." />
        )
      ) : null}

      {tab === "projects" ? (
        <div className="space-y-5">
          {projectCount ? (
            <PortalCard>
              <ul className="divide-y divide-border">
                {h.current.map((p) => (
                  <ProjectRow key={p.id} p={p} />
                ))}
                {/* Accepted offers (documents signed) that have no placement yet: starting soon. */}
                {started.map((a) => (
                  <li key={a.id}>
                    <Link href={`/me/offers/${a.id}`} className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-canvas">
                      <span className={`${TILE} bg-primary text-primary-foreground`} aria-hidden>
                        <BriefcaseBusiness className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-[16px] text-foreground underline-offset-4 group-hover:underline sm:block sm:truncate">{a.title}</span>
                        <span className="mt-0.5 block text-sm text-muted-foreground">{a.stage === "active" ? `Active since ${fmtDate(a.stageChangedAt)}` : "Accepted · we confirm your start date by email"}</span>
                      </span>
                      <Badge tone={a.stage === "active" ? "success" : "info"}>{a.stage === "active" ? "Active" : "Starting soon"}</Badge>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </PortalCard>
          ) : (
            <PortalEmpty
              title="No projects yet"
              description="When you're selected for a project, it shows here with your rate and status."
              action={
                <Link href="/me/jobs" className={buttonClass("secondary", "sm")}>
                  Browse open roles
                </Link>
              }
            />
          )}
          {h.past.length ? (
            <details className="group">
              <summary className="inline-flex cursor-pointer list-none items-center gap-2 text-[15px] text-foreground/80 hover:text-foreground [&::-webkit-details-marker]:hidden">
                <ChevronDown className="h-4 w-4 -rotate-90 transition-transform group-open:rotate-0" aria-hidden />
                Past projects <span className="tabular text-muted-foreground">({h.past.length})</span>
              </summary>
              <PortalCard className="mt-3">
                <ul className="divide-y divide-border">
                  {h.past.map((p) => (
                    <ProjectRow key={p.id} p={p} />
                  ))}
                </ul>
              </PortalCard>
            </details>
          ) : null}
        </div>
      ) : null}

      {tab === "applications" ? (
        <div className="space-y-6">
          {h.invites.length ? (
            <section className="space-y-3" aria-labelledby="invited">
              <h3 id="invited" className="text-[15px] text-muted-foreground">
                Invited to apply <span className="tabular">({h.invites.length})</span>
              </h3>
              <PortalCard>
                <ul className="divide-y divide-border">
                  {h.invites.map((i) => (
                    <li key={i.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                      <span className={`${TILE} border border-border bg-secondary text-foreground/60`} aria-hidden>
                        <Mail className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-[16px] text-foreground sm:truncate">{i.title}</p>
                        <p className="mt-0.5 text-sm text-muted-foreground">
                          Invited {fmtDate(i.createdAt)}
                          {i.closesOn ? ` · Closes ${fmtDate(i.closesOn)}` : ""}
                        </p>
                      </div>
                      <Link href={`/me/jobs/${i.slug}`} className={buttonClass("primary", "sm")}>
                        View and apply
                      </Link>
                    </li>
                  ))}
                </ul>
              </PortalCard>
            </section>
          ) : null}
          {applied.length ? (
            <AppList apps={applied} />
          ) : h.invites.length ? null : (
            <PortalEmpty
              title="No applications in review"
              description="Apply to an open role and you can follow it here."
              action={
                <Link href="/me/jobs" className={buttonClass("secondary", "sm")}>
                  Browse open roles
                </Link>
              }
            />
          )}
          {pastApps.length ? (
            <details className="group">
              <summary className="inline-flex cursor-pointer list-none items-center gap-2 text-[15px] text-foreground/80 hover:text-foreground [&::-webkit-details-marker]:hidden">
                <ChevronDown className="h-4 w-4 -rotate-90 transition-transform group-open:rotate-0" aria-hidden />
                Past applications <span className="tabular text-muted-foreground">({pastApps.length})</span>
              </summary>
              <div className="mt-3">
                <AppList apps={pastApps} />
              </div>
            </details>
          ) : null}
        </div>
      ) : null}

      {tab === "saved" ? (
        savedJobs.length ? (
          <PortalCard>
            <ul className="divide-y divide-border">
              {savedJobs.map((j) => (
                <li key={j.slug} className="flex flex-wrap items-center gap-4 px-5 py-4">
                  <span className={`${TILE} border border-border bg-secondary text-foreground/60`} aria-hidden>
                    <Bookmark className="h-5 w-5" />
                  </span>
                  <Link href={`/me/jobs/${j.slug}`} className="group min-w-0 flex-1">
                    <span className="line-clamp-2 text-[16px] text-foreground underline-offset-4 group-hover:underline sm:block sm:truncate">{j.title}</span>
                    <span className="mt-0.5 block text-sm text-muted-foreground">
                      {[j.domains[0], j.employmentLabel, j.closesOn ? `Apply by ${fmtDate(j.closesOn)}` : null].filter(Boolean).join(" · ")}
                    </span>
                  </Link>
                  {appliedSlugs.has(j.slug) ? <Badge tone="success">Applied</Badge> : null}
                  <form action={toggleSavedRole}>
                    <input type="hidden" name="slug" value={j.slug} />
                    <input type="hidden" name="back" value="/me?tab=saved" />
                    <SubmitButton size="sm" variant="ghost" pendingText="Removing…">
                      Remove
                    </SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          </PortalCard>
        ) : (
          <PortalEmpty
            title="Nothing saved yet"
            description="Press Save on a role you'd like to come back to. Roles that close drop off this list."
            action={
              <Link href="/me/jobs" className={buttonClass("secondary", "sm")}>
                Browse open roles
              </Link>
            }
          />
        )
      ) : null}
    </>
  );
}
