import Link from "next/link";
import { AlertTriangle, Bookmark, BriefcaseBusiness, CheckCircle2, ChevronDown, ChevronRight, FileSignature, Send } from "@/components/icons";
import { getDb } from "@/db/client";
import { portalContext } from "@/lib/auth/expert";
import { one, type SearchParams } from "@/lib/filters";
import { fmtDate } from "@/lib/format";
import { toPublicJob } from "@/lib/jobs-public";
import { listPublicJobs } from "@/lib/server/jobs";
import { bucketOf, ownApplications, savedSlugs } from "@/lib/server/portal";
import { dueInfo, homeData, type HomeTask } from "@/lib/server/portal-home";
import { ownDocuments } from "@/lib/server/portal-documents";
import { rateText } from "@/lib/server/payouts";
import { AppliedBadge } from "@/components/jobs/applied-badge";
import { JobRow, JobRowList, type JobRowData } from "@/components/jobs/job-card";
import { PortalCard, PortalEmpty, PortalHeader, PortalTabs } from "@/components/portal/page";
import { StayInTheLoop, stayInTheLoopWays } from "@/components/site/stay-in-the-loop";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/client";
import { FlashFromParams } from "@/components/ui/feedback";
import { confirmMyAvailability, toggleSavedRole } from "./actions";

export const metadata = { title: "Home" };

const TABS = ["offers", "projects", "applications", "saved"] as const;
type Tab = (typeof TABS)[number];

const DUE_TONE = { overdue: "danger", today: "danger", soon: "warning", later: "neutral" } as const;

/** One important task. Overdue / due soon ones get a coloured edge and a due chip (3 Dec 2026, Vansh: an indicator for important tasks). */
function TaskCard({ t }: { t: HomeTask }) {
  const due = dueInfo(t.due);
  const edge = due?.level === "overdue" || due?.level === "today" ? "border-l-danger" : due?.level === "soon" ? "border-l-warning" : "border-l-primary";
  return (
    <PortalCard className={`flex flex-col border-l-[3px] p-4 ${edge}`}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-[15px] leading-snug font-medium text-foreground">{t.title}</h3>
        {due ? (
          <Badge tone={DUE_TONE[due.level]} pill className="shrink-0">
            {due.text}
          </Badge>
        ) : null}
      </div>
      <p className="mt-1 flex-1 text-[13px] leading-relaxed text-muted-foreground">{t.body}</p>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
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
  // Offers stay under Offers until accepted (17 Dec 2026): signing the NDA and the project's documents
  // moves the role to Signed and so to Projects, with its onboarding steps. "accepted" covers the moment in between.
  const ndaToSign = docs.toSign.filter((d) => !d.project && d.kind === "nda").length;
  const toSignFor = (projectName: string | null) => (projectName ? docs.toSign.filter((d) => d.project === projectName).length : 0);
  const accepted = (a: (typeof allApps)[number]) => (!ndaToSign && Boolean(a.projectName) && toSignFor(a.projectName) === 0 && docs.signed.some((d) => d.project === a.projectName));
  const offers = allApps.filter((a) => bucketOf(a) === "offer");
  const started = allApps.filter((a) => bucketOf(a) === "project");
  const applied = allApps.filter((a) => bucketOf(a) === "applied");
  const pastApps = allApps.filter((a) => bucketOf(a) === "past");
  const openBySlug = new Map(open.map((j) => [j.slug, j]));
  const savedJobs = saved.map((sl) => openBySlug.get(sl)).filter((j): j is NonNullable<typeof j> => Boolean(j)).map(toPublicJob);
  const appliedTo = new Map(allApps.map((a) => [a.slug, a] as const));
  // Invitations as job rows too: the role's own details when it is on the board, else what the invite knows.
  const inviteCards = h.invites.map((i) => {
    const pub = openBySlug.get(i.slug);
    const job: JobRowData = pub
      ? toPublicJob(pub)
      : { slug: i.slug, title: i.title, summary: null, location: null, domains: [], featured: false, closesOn: i.closesOn, postedAt: new Date(i.createdAt).toISOString() };
    return { id: i.id, job, invitedAt: i.createdAt };
  });
  const now = Date.now();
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
  const urgentCount = h.tasks.filter((t) => dueInfo(t.due)?.urgent).length;
  return (
    <>
      <PortalHeader title={`Welcome back, ${h.firstName}!`} />
      <FlashFromParams ok={one(sp.ok)} error={one(sp.error)} />

      <section className="mb-10" aria-labelledby="tasks-title">
        <div className="mb-3 flex flex-wrap items-center gap-2.5">
          <h2 id="tasks-title" className="text-[17px] text-foreground">
            Important tasks
          </h2>
          {h.tasks.length ? (
            <span className={`grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] text-white tabular ${urgentCount ? "bg-danger" : "bg-primary"}`}>{h.tasks.length}</span>
          ) : null}
          {urgentCount ? (
            <span className="inline-flex items-center gap-1.5 text-[13px] text-danger">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
              {urgentCount} need{urgentCount === 1 ? "s" : ""} you soon
            </span>
          ) : null}
        </div>
        {h.tasks.length ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {h.tasks.map((t) => (
              <TaskCard key={t.key} t={t} />
            ))}
          </div>
        ) : (
          <PortalCard className="flex items-center gap-2.5 px-4 py-4 text-sm text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden />
            You&apos;re all caught up. We&apos;ll put anything that needs you here.
          </PortalCard>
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
                const done = accepted(o);
                const n = done ? 0 : toSignFor(o.projectName) + ndaToSign;
                return (
                  <li key={o.id}>
                    <Link href={`/me/offers/${o.id}`} className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none">
                      <span className={`${TILE} bg-primary text-primary-foreground`} aria-hidden>
                        <FileSignature className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-[16px] text-foreground underline-offset-4 group-hover:underline sm:block sm:truncate">{o.title}</span>
                        <span className="mt-0.5 block text-sm text-muted-foreground">{done ? "Accepted · we confirm your start date by email" : `Offer received ${fmtDate(o.stageChangedAt)}`}</span>
                      </span>
                      <Badge tone={done ? "success" : n ? "warning" : "info"} pill>
                        {done ? "Accepted" : n ? `${n} to sign` : "Waiting for documents"}
                      </Badge>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </PortalCard>
        ) : (
          <PortalEmpty title="No offers right now" description="When you're selected for a role, the offer shows here. Accept it by signing its documents; it then moves to Projects with its onboarding steps." />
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
                {/* Accepted offers (Signed: onboarding) and started roles (Active) that have no placement record. */}
                {started.map((a) => (
                  <li key={a.id}>
                    <Link href={`/me/offers/${a.id}`} className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-canvas">
                      <span className={`${TILE} bg-primary text-primary-foreground`} aria-hidden>
                        <BriefcaseBusiness className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-[16px] text-foreground underline-offset-4 group-hover:underline sm:block sm:truncate">{a.title}</span>
                        <span className="mt-0.5 block text-sm text-muted-foreground">{a.stage === "signed" ? `Accepted ${fmtDate(a.stageChangedAt)} · onboarding steps inside` : `Started ${fmtDate(a.stageChangedAt)}`}</span>
                      </span>
                      <Badge tone={a.stage === "signed" ? "info" : "success"}>{a.stage === "signed" ? "Onboarding" : "Active"}</Badge>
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
              <JobRowList label="Invited to apply">
                {inviteCards.map((c) => (
                  <li key={c.id}>
                    <JobRow showField
                      job={c.job}
                      href={`/me/jobs/${c.job.slug}`}
                      now={now}
                      cta="View and apply"
                      status={
                        <Badge tone="info" pill>
                          Invited {fmtDate(c.invitedAt)}
                        </Badge>
                      }
                    />
                  </li>
                ))}
              </JobRowList>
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
          <JobRowList label="Saved roles">
            {savedJobs.map((j) => {
              const a = appliedTo.get(j.slug);
              return (
                <li key={j.slug}>
                  <JobRow showField
                    job={j}
                    href={`/me/jobs/${j.slug}`}
                    now={now}
                    status={a ? <AppliedBadge app={a} /> : undefined}
                    cta={a ? "View" : "View role"}
                    action={
                      <form action={toggleSavedRole}>
                        <input type="hidden" name="slug" value={j.slug} />
                        <input type="hidden" name="back" value="/me?tab=saved" />
                        <SubmitButton size="sm" variant="ghost" pendingText="Removing…">
                          <Bookmark className="h-4 w-4" weight="fill" aria-hidden />
                          Remove from saved
                        </SubmitButton>
                      </form>
                    }
                  />
                </li>
              );
            })}
          </JobRowList>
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

      {/* The "Four ways to stay in the loop" email, for signed-in experts too (they never see the public board). */}
      <StayInTheLoop
        variant="portal"
        ways={stayInTheLoopWays({
          href: "/me/profile",
          title: "Keep your profile up to date",
          body: "Your field, experience and availability are how we match you to the right roles.",
          cta: "Open profile",
        })}
      />
    </>
  );
}
