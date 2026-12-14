// The co-founder view (14 Dec 2026, Prashant: "make ui modern, for admin panel inside … do full research
// on best ux and view for co founder view"). One screen that answers four questions: are we growing, are
// partners getting the people they asked for, where is work stuck, and what needs a founder today. Each
// number links to the page that explains it; partner names and money stay inside the admin (money only
// for the roles that may see it). Numbers: src/lib/server/founder-overview.ts; arithmetic: src/lib/founder.ts.
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "@/components/icons";
import { getDb } from "@/db/client";
import { canSeeMoney } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { todayIST } from "@/lib/crm/dates";
import { crmLabel } from "@/lib/crm/labels";
import { changeLabel, type Change } from "@/lib/founder";
import { daysSince, fmtDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { founderOverview, type FounderOverview } from "@/lib/server/founder-overview";
import { ActivityList } from "@/components/activity-list";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { EmptyState, NoAccess } from "@/components/ui/feedback";
import { PageHeader, Section, Stack, Stat, StatGrid } from "@/components/ui/layout";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/table";

export const metadata = { title: "Co-founder view" };

const n = (v: number) => v.toLocaleString("en-GB");
const delta = (c: Change) => ({ label: changeLabel(c), dir: c.dir });
const money = (rows: { currency: string; amount: number }[]) => (rows.length ? rows.map((r) => formatMoney(r.amount, r.currency)).join(" · ") : "–");

export default async function FounderViewPage() {
  const user = await requireUser();
  if (user.role !== "admin") {
    return (
      <>
        <PageHeader title="Co-founder view" />
        <NoAccess what="The co-founder view" role={user.role} />
      </>
    );
  }
  const db = await getDb();
  const today = todayIST();
  const o = await founderOverview(db, { today, money: canSeeMoney(user.role) });
  const g = o.growth;
  return (
    <>
      <PageHeader
        title="Co-founder view"
        subtitle={`The week to ${fmtDate(today)}: growth, fill and money, and what needs a founder today.`}
        actions={
          <ButtonLink href="/admin" variant="secondary">
            Operations dashboard
          </ButtonLink>
        }
      />
      <Stack>
        {/* Three a row, so each figure has room for its trend line and its words (six a row cut them off). */}
        <StatGrid columns={3}>
          <Stat label="New applicants" value={n(g.applicants.change.now)} trend={g.applicants.weekly} delta={delta(g.applicants.change)} hint="Applications this week" href="/admin/applications" />
          <Stat label="New profiles" value={n(g.profiles.change.now)} trend={g.profiles.weekly} delta={delta(g.profiles.change)} hint="Experts added this week" href="/admin/experts" />
          <Stat label="Agreements signed" value={n(g.signed.change.now)} trend={g.signed.weekly} delta={delta(g.signed.change)} hint="NDAs and SOWs this week" href="/admin/documents" />
          <Stat label="People active" value={n(o.activePeople)} hint="On projects right now" href="/admin/projects" />
          <Stat label="Fill rate" value={o.fill.pct === null ? "–" : `${o.fill.pct}%`} hint={o.fill.slots ? `${n(o.fill.filled)} of ${n(o.fill.slots)} slots on ${o.openRequests} open ${o.openRequests === 1 ? "request" : "requests"}` : "No open requests"} href="/admin/requirements" />
          <Stat label="Accounts in pipeline" value={n(o.inPipeline)} hint={`${n(o.activeClients)} active ${o.activeClients === 1 ? "client" : "clients"}`} href="/admin/accounts" />
        </StatGrid>

        {o.money ? (
          <StatGrid columns={3}>
            <Stat label="Revenue" value={money(o.money.revenue)} hint="On placements still running, to date" href="/admin/placements?status=active" />
            <Stat label="Expert earnings" value={money(o.money.earned)} hint="On the same placements, to date" href="/admin/placements?status=active" />
            <Stat label="Payouts to make" value={money(o.money.toPay)} hint="Upcoming and processing" href="/admin/payouts" />
          </StatGrid>
        ) : null}

        <Attention o={o} />

        <Section title="Expert pipeline" description="Where every application stands now, from applied to active. Each step counts everyone who got that far.">
          <Funnel steps={o.funnel} rejected={o.rejected} />
        </Section>

        <Section title="Partners" description="Accounts by stage, and how well partner requests are being filled.">
          <PartnerStages stages={o.companies} />
          <dl className="mt-6 grid gap-4 border-t border-border pt-5 sm:grid-cols-3">
            <Fact label="Fill rate" value={o.fill.pct === null ? "–" : `${o.fill.pct}%`} hint={o.fill.slots ? `${n(o.fill.filled)} of ${n(o.fill.slots)} slots filled` : "No open requests"} />
            <Fact label="Submissions per placement" value={o.perPlacement === null ? "–" : String(o.perPlacement)} hint={`${n(o.submitted90)} submitted, ${n(o.placed90)} placed in 90 days · common range 3–4`} />
            <Fact
              label="Biggest partner"
              value={o.concentration ? `${o.concentration.pct}%` : "–"}
              hint={o.concentration ? `of active people work through ${o.concentration.name} (${n(o.concentration.n)} of ${n(o.concentration.total)})` : "Nobody active through a partner project yet"}
            />
          </dl>
        </Section>

        <Section title="Projects" description="People working on each live project against its target." flush>
          {o.projects.length ? (
            <Table>
              <THead>
                <Th>Project</Th>
                <Th>People active</Th>
                <Th>Signed</Th>
                <Th>In the pipeline</Th>
                <Th>Ends</Th>
              </THead>
              <TBody>
                {o.projects.map((p) => (
                  <Tr key={p.id}>
                    <Td>
                      <Link href={`/admin/projects/${p.id}`} className="font-medium text-foreground hover:text-primary">
                        {p.name}
                      </Link>
                      <div className="mt-0.5 text-[13px] text-muted-foreground">
                        {p.code}
                        {p.partnerName ? ` · ${p.partnerName}` : ""}
                      </div>
                    </Td>
                    <Td>
                      <Progress value={p.active} target={p.target} />
                    </Td>
                    <Td className="tabular">{n(p.signed)}</Td>
                    <Td className="tabular">{n(p.inPipeline)}</Td>
                    <Td className="whitespace-nowrap">{fmtDate(p.endsOn)}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          ) : (
            <EmptyState size="section" title="No live projects" description="Projects marked active show here with their people against target." action={<ButtonLink href="/admin/projects" size="sm">Open projects</ButtonLink>} />
          )}
        </Section>

        <Section title="Team" description="Accounts each person owns and their next steps." flush>
          {o.team.length ? (
            <Table>
              <THead>
                <Th>Owner</Th>
                <Th>Accounts</Th>
                <Th>Overdue</Th>
                <Th>Due this week</Th>
              </THead>
              <TBody>
                {o.team.map((t) => (
                  <Tr key={t.owner}>
                    <Td className="font-medium text-foreground">{t.owner}</Td>
                    <Td className="tabular">{n(t.accounts)}</Td>
                    <Td>{t.overdue ? <Badge tone="danger" pill dot>{n(t.overdue)} overdue</Badge> : <span className="text-muted-foreground/70">–</span>}</Td>
                    <Td className="tabular">{t.dueWeek ? n(t.dueWeek) : <span className="text-muted-foreground/70">–</span>}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          ) : (
            <EmptyState size="section" title="No accounts in the pipeline" />
          )}
        </Section>

        <Section title="Recent activity">
          <ActivityList items={o.activity} />
        </Section>
      </Stack>
    </>
  );
}

/** What needs a founder today: only lines with something in them, the most pressing first. */
function Attention({ o }: { o: FounderOverview }) {
  const a = o.attention;
  const rows: { key: string; count: number; title: string; detail?: ReactNode; href: string; tone: "danger" | "warning" | "info" }[] = [];
  if (a.deletions) rows.push({ key: "deletions", count: a.deletions, title: a.deletions === 1 ? "Expert asked us to delete their data" : "Experts asked us to delete their data", detail: "Delete within 30 days of the request and confirm by email.", href: "/admin/experts", tone: "danger" });
  if (a.overdueCount)
    rows.push({
      key: "overdue",
      count: a.overdueCount,
      title: a.overdueCount === 1 ? "Account next step overdue" : "Account next steps overdue",
      detail: a.overdue.map((r) => `${r.name} (${r.owner}, ${fmtDate(r.due)})`).join(" · "),
      href: "/admin/accounts?tab=due",
      tone: "danger",
    });
  if (a.waitingCount)
    rows.push({
      key: "waiting",
      count: a.waitingCount,
      title: "Waiting on partners for more than 5 days",
      detail: a.waiting.map((w) => `${w.expertName} → ${w.reqTitle} (${w.partnerName}, ${daysSince(w.submittedAt) ?? "?"} d)`).join(" · "),
      href: "/admin/submissions?status=waiting",
      tone: "warning",
    });
  if (a.deadlines.length)
    rows.push({
      key: "deadlines",
      count: a.deadlines.length,
      title: a.deadlines.length === 1 ? "Partner request due this week with open slots" : "Partner requests due this week with open slots",
      detail: a.deadlines.map((d) => `${d.title} (${d.partnerName}, ${fmtDate(d.deadline)}, ${d.slots - d.filled} open)`).join(" · "),
      href: "/admin/requirements",
      tone: "warning",
    });
  if (a.dueToday) rows.push({ key: "today", count: a.dueToday, title: a.dueToday === 1 ? "Account next step due today" : "Account next steps due today", href: "/admin/accounts?tab=due", tone: "info" });
  if (a.nextActionsLate) rows.push({ key: "actions", count: a.nextActionsLate, title: a.nextActionsLate === 1 ? "Applicant next action late" : "Applicant next actions late", detail: "Next actions on job pipelines past their date.", href: "/admin/my-work", tone: "warning" });
  if (a.openMessages) rows.push({ key: "messages", count: a.openMessages, title: a.openMessages === 1 ? "Message not handled" : "Messages not handled", href: "/admin/messages?tab=open", tone: "info" });
  if (a.closingJobs.length)
    rows.push({ key: "closing", count: a.closingJobs.length, title: a.closingJobs.length === 1 ? "Public role closes this week" : "Public roles close this week", detail: a.closingJobs.map((j) => `${j.title} (${fmtDate(j.closesOn)})`).join(" · "), href: "/admin/jobs", tone: "info" });

  return (
    <Section title="Needs a founder today" description="Overdue, waiting or due this week. Each line opens the list behind it." flush>
      {rows.length ? (
        <ul className="divide-y divide-border">
          {rows.map((r) => (
            <li key={r.key}>
              <Link href={r.href} className="group flex items-start gap-4 px-6 py-3.5 transition-colors hover:bg-foreground/[0.02]">
                <span
                  className={cn(
                    "tabular mt-0.5 inline-flex h-6 min-w-8 shrink-0 items-center justify-center rounded-md px-1.5 text-[13px] font-medium",
                    r.tone === "danger" ? "bg-danger-soft text-danger" : r.tone === "warning" ? "bg-warning-soft text-warning" : "bg-info-soft text-info",
                  )}
                >
                  {n(r.count)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] text-foreground group-hover:text-primary">{r.title}</span>
                  {r.detail ? <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{r.detail}</span> : null}
                </span>
                <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground/70 transition-transform group-hover:translate-x-0.5 group-hover:text-primary motion-reduce:transition-none" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState size="section" title="Nothing needs a founder right now" description="No overdue next steps, no partner waiting more than 5 days and no deadline this week." />
      )}
    </Section>
  );
}

/** Applied → active as bars sized against everyone who applied, with each step's share. */
function Funnel({ steps, rejected }: { steps: FounderOverview["funnel"]; rejected: number }) {
  if (!steps[0]?.n) return <EmptyState size="section" title="No applications yet" />;
  return (
    <div>
      <ol className="space-y-2.5">
        {steps.map((s, i) => (
          // Phones: the name and the numbers on one line, the bar under them (beside them it was ~40px wide).
          <li key={s.stage} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 text-sm sm:grid-cols-[10rem_1fr_7.5rem] sm:gap-y-0">
            <span className={cn("truncate", i === steps.length - 1 ? "font-medium text-foreground" : "text-foreground/80")}>{s.label}</span>
            <span className="order-last col-span-2 h-5 overflow-hidden rounded-sm bg-foreground/[0.05] sm:order-none sm:col-span-1 sm:h-6">
              <span className={cn("block h-full rounded-sm", i === steps.length - 1 ? "bg-primary" : "bg-primary/35")} style={{ width: `${Math.max(s.n ? 1.5 : 0, s.share * 100)}%` }} />
            </span>
            <span className="tabular text-right text-foreground/80">
              {n(s.n)} <span className="text-muted-foreground">· {i === 0 ? "100%" : `${Math.round(s.share * 100)}%`}</span>
            </span>
          </li>
        ))}
      </ol>
      {rejected ? <p className="mt-4 text-[13px] text-muted-foreground">{n(rejected)} applications were turned down along the way and count only as applied.</p> : null}
    </div>
  );
}

/** Accounts by stage, in the CRM's own order; parked stages last and quieter. */
function PartnerStages({ stages }: { stages: FounderOverview["companies"] }) {
  const max = Math.max(1, ...stages.map((s) => s.n));
  return (
    <ol className="space-y-2">
      {stages.map((s) => {
        const parked = s.stage === "on_hold" || s.stage === "dropped";
        return (
          <li key={s.stage}>
            <Link href={`/admin/accounts?stage=${s.stage}${parked ? "&tab=parked" : ""}`} className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm sm:grid-cols-[10rem_1fr_3rem] sm:gap-y-0">
              <span className={cn("truncate group-hover:text-primary", parked ? "text-muted-foreground" : "text-foreground/80")}>{crmLabel(s.stage)}</span>
              <span className="order-last col-span-2 h-2.5 overflow-hidden rounded-full bg-foreground/[0.05] sm:order-none sm:col-span-1">
                <span className={cn("block h-full rounded-full transition-colors", s.stage === "active" ? "bg-primary" : parked ? "bg-foreground/15" : "bg-foreground/45 group-hover:bg-foreground/60")} style={{ width: `${(s.n / max) * 100}%` }} />
              </span>
              <span className="tabular text-right text-foreground/80">{n(s.n)}</span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

function Fact({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] font-medium text-muted-foreground">{label}</dt>
      <dd className="figure mt-1 text-foreground">{value}</dd>
      <dd className="mt-1 text-[13px] text-muted-foreground">{hint}</dd>
    </div>
  );
}

/** People active against a target: a thin bar and "3 of 12" (no target: just the number). */
function Progress({ value, target }: { value: number; target: number | null }) {
  if (!target) return <span className="tabular">{n(value)}</span>;
  const pct = Math.min(100, Math.round((value / target) * 100));
  return (
    <div className="flex min-w-40 items-center gap-3">
      <span className="h-1.5 w-24 overflow-hidden rounded-full bg-foreground/[0.06]">
        <span className={cn("block h-full rounded-full", pct >= 100 ? "bg-success" : "bg-primary")} style={{ width: `${pct}%` }} />
      </span>
      <span className="tabular text-[13px] text-foreground/80">
        {n(value)} of {n(target)}
      </span>
    </div>
  );
}
