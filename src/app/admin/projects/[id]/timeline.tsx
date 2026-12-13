// The project's Timeline tab: milestones, day by day, and one person's history. Works for every
// project from what the hub records (src/lib/server/project-timeline.ts).
import Link from "next/link";
import { getDb } from "@/db/client";
import type { CurrentUser } from "@/lib/auth/session";
import { PIPELINE_STAGE_LABELS, type PipelineStage } from "@/lib/constants";
import { mediumDay, relativeDay, todayIST } from "@/lib/crm/dates";
import { hrefWith, one, type SearchParams } from "@/lib/filters";
import { fmtDateTime } from "@/lib/format";
import { findProjectPeople, projectFunnelOverTime, projectMilestones, projectPersonHistory, type HistoryEvent, type Milestone, type MilestoneKind } from "@/lib/server/project-timeline";
import { DayBars } from "@/components/crm/charts";
import { Badge, type Tone } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/ui/feedback";
import { Input } from "@/components/ui/field";
import { Section, Stack, Stat, StatGrid } from "@/components/ui/layout";

const MILESTONE_FILTERS: { id: string; label: string; kinds: MilestoneKind[] }[] = [
  { id: "", label: "All", kinds: [] },
  { id: "email", label: "Emails", kinds: ["email"] },
  { id: "stage", label: "Stage moves", kinds: ["stage"] },
  { id: "note", label: "Notes", kinds: ["note", "document"] },
  { id: "deadline", label: "Deadlines", kinds: ["deadline"] },
  { id: "project", label: "Project and roles", kinds: ["project", "role"] },
];

const KIND_LABEL: Record<MilestoneKind, string> = { project: "Project", role: "Role", document: "Document", email: "Email", stage: "Stage", note: "Note", deadline: "Deadline" };
const KIND_TONE: Record<MilestoneKind, Tone> = { project: "info", role: "info", document: "progress", email: "neutral", stage: "progress", note: "muted", deadline: "warning" };
const DOT: Record<string, string> = {
  project: "bg-primary",
  role: "bg-primary",
  document: "bg-violet-500",
  email: "bg-foreground/70",
  stage: "bg-violet-500",
  note: "bg-muted-foreground/60",
  deadline: "bg-amber-500",
  application: "bg-primary",
  discord: "bg-indigo-500",
  account: "bg-muted-foreground/60",
  other: "bg-muted-foreground/60",
};

const time = (d: Date | null) => (d ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }) : null);

function DayHeading({ day, today, upcoming }: { day: string; today: string; upcoming?: boolean }) {
  const rel = relativeDay(day, today);
  return (
    <div className="flex items-baseline gap-2 pb-1">
      <h3 className="text-[13px] font-medium text-foreground">{mediumDay(day)}</h3>
      {rel ? <span className={cn("text-xs", upcoming ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>{rel}</span> : null}
    </div>
  );
}

/** Items grouped by day on a rail: a dot per item, the day above its items. */
function Rail<T extends { key: string }>({ groups, today, render, dot }: { groups: { day: string; items: T[]; upcoming?: boolean }[]; today: string; render: (item: T) => React.ReactNode; dot: (item: T) => string }) {
  return (
    <ol className="space-y-5">
      {groups.map((g) => (
        <li key={g.day}>
          <DayHeading day={g.day} today={today} upcoming={g.upcoming} />
          <ol className="relative ml-1.5 space-y-2.5 border-l border-border pl-5">
            {g.items.map((it) => (
              <li key={it.key} className="relative">
                <span className={cn("absolute top-1.5 -left-[25px] h-2.5 w-2.5 rounded-full ring-4 ring-card", dot(it))} aria-hidden />
                {render(it)}
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ol>
  );
}

function groupByDay<T extends { day: string }>(items: T[]): { day: string; items: T[] }[] {
  const out: { day: string; items: T[] }[] = [];
  for (const it of items) {
    const last = out[out.length - 1];
    if (last && last.day === it.day) last.items.push(it);
    else out.push({ day: it.day, items: [it] });
  }
  return out;
}

function MilestoneLine({ m }: { m: Milestone }) {
  const from = time(m.from);
  const to = time(m.to);
  return (
    <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
      <p className="min-w-0 flex-1 text-sm text-foreground">{m.title}</p>
      <div className="flex shrink-0 items-center gap-2">
        {m.count != null ? <span className="tabular text-[13px] text-foreground/80">{m.count.toLocaleString("en-GB")} people</span> : null}
        {from ? <span className="tabular text-xs text-muted-foreground">{from === to || !to ? from : `${from}–${to}`}</span> : null}
        <Badge tone={KIND_TONE[m.kind]} pill dot>{KIND_LABEL[m.kind]}</Badge>
      </div>
    </div>
  );
}

export async function TimelineTab({ projectId, user, sp, self }: { projectId: string; user: CurrentUser; sp: SearchParams; self: string }) {
  const db = await getDb();
  const now = new Date();
  const today = todayIST(now);
  const who = (one(sp.who) ?? "").slice(0, 80);
  const personId = one(sp.person);
  const filter = MILESTONE_FILTERS.find((f) => f.id === (one(sp.mk) ?? "")) ?? MILESTONE_FILTERS[0];
  const [milestones, funnel, hits, history] = await Promise.all([
    projectMilestones(db, projectId, now),
    projectFunnelOverTime(db, projectId, now),
    who ? findProjectPeople(db, projectId, who, user.role) : Promise.resolve([]),
    personId ? projectPersonHistory(db, projectId, personId, user.role) : Promise.resolve(null),
  ]);
  const shown = filter.kinds.length ? milestones.filter((m) => filter.kinds.includes(m.kind)) : milestones;
  const upcoming = shown.filter((m) => m.upcoming).reverse();
  const past = shown.filter((m) => !m.upcoming);
  const base = (extra: Record<string, string | null>) => hrefWith(self, sp, { tab: "timeline", ok: null, error: null, ...extra });
  const t = funnel.totals;
  const busiest = funnel.days.reduce((best, d) => (d.applied > (best?.applied ?? 0) ? d : best), null as (typeof funnel.days)[number] | null);

  return (
    <Stack>
      <StatGrid>
        <Stat label="Applied" value={t.applied.toLocaleString("en-GB")} hint={busiest?.applied ? `Most on ${mediumDay(busiest.day)} (${busiest.applied})` : undefined} />
        <Stat label="Documents done" value={t.documents.toLocaleString("en-GB")} hint={funnel.requiredDocuments ? `All ${funnel.requiredDocuments} required signed` : "No required documents"} />
        <Stat label="Started" value={t.started.toLocaleString("en-GB")} hint="Started on, or at Active" />
        <Stat label="Left" value={t.left.toLocaleString("en-GB")} hint="Rejected, withdrew or ended" />
      </StatGrid>

      <Section title="Day by day" description="New each day (India time), last 60 days. A person counts once: their first application, the day they signed their last required document.">
        {funnel.days.length ? (
          <DayBars
            days={funnel.days}
            stacked={false}
            label="Project day by day"
            capSpikes
            series={[
              { key: "applied", label: "Applied", color: "hsl(var(--primary))" },
              { key: "documents", label: "Documents done", color: "#7c5cff" },
              { key: "started", label: "Started", color: "#16a34a" },
              { key: "left", label: "Left", color: "hsl(var(--muted-foreground))" },
            ]}
          />
        ) : (
          <EmptyState title="Nothing yet" description="Applications on the project's roles show up here." />
        )}
      </Section>

      <Section
        title="Milestones"
        description="The project's dates, its roles and documents, and every email, stage move or note logged for many of its people on one day (with how many it reached)."
        actions={
          <nav className="flex flex-wrap gap-1.5" aria-label="Show">
            {MILESTONE_FILTERS.map((f) => (
              <Link
                key={f.id || "all"}
                href={base({ mk: f.id || null })}
                scroll={false}
                aria-current={filter.id === f.id ? "page" : undefined}
                className={cn("inline-flex h-7 items-center rounded-full border px-3 text-[13px] transition-colors", filter.id === f.id ? "border-foreground bg-foreground text-background" : "border-border text-foreground/75 hover:bg-secondary")}
              >
                {f.label}
              </Link>
            ))}
          </nav>
        }
      >
        {shown.length ? (
          <div className="space-y-8">
            {upcoming.length ? (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4">
                <p className="eyebrow mb-3 text-amber-700 dark:text-amber-400">Coming up</p>
                <Rail groups={groupByDay(upcoming).map((g) => ({ ...g, upcoming: true }))} today={today} dot={(m) => DOT[m.kind]} render={(m) => <MilestoneLine m={m} />} />
              </div>
            ) : null}
            <Rail groups={groupByDay(past)} today={today} dot={(m) => DOT[m.kind]} render={(m) => <MilestoneLine m={m} />} />
          </div>
        ) : (
          <EmptyState title={filter.kinds.length ? `No ${filter.label.toLowerCase()} yet` : "No milestones yet"} description="Bulk emails, stage moves and deadlines logged for the project's people appear here." />
        )}
      </Section>

      <Section title="One person" description="Everything that happened to one person, oldest first. Events about this project are marked; the rest are from other projects or their profile.">
        <div className="space-y-5">
          <form action={self} method="get" className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="tab" value="timeline" />
            {filter.id ? <input type="hidden" name="mk" value={filter.id} /> : null}
            <Input name="who" defaultValue={who} placeholder="Name or email" aria-label="Find a person in this project" className="w-auto min-w-64 flex-1" minLength={2} />
            <button type="submit" className="inline-flex h-9 items-center rounded-md border border-input bg-card px-4 text-sm font-medium text-foreground hover:bg-secondary">
              Find
            </button>
          </form>
          {who && !hits.length ? <p className="text-[13px] text-muted-foreground">No one in this project matches &ldquo;{who}&rdquo;.</p> : null}
          {hits.length && !history ? (
            <ul className="divide-y divide-border rounded-md border border-border">
              {hits.map((h) => (
                <li key={h.expertId}>
                  <Link href={base({ person: h.expertId })} scroll={false} className={cn("flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2.5 text-sm hover:bg-secondary/60", personId === h.expertId && "bg-secondary/60")}>
                    <span className="font-medium text-foreground">{h.name}</span>
                    <span className="text-[13px] text-muted-foreground">{h.email}</span>
                    <span className="ml-auto text-[13px] text-muted-foreground">
                      {PIPELINE_STAGE_LABELS[h.stage as PipelineStage] ?? h.stage} · {h.jobTitle}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          {personId && !history ? <p className="text-[13px] text-muted-foreground">That person isn&rsquo;t in this project.</p> : null}
          {history && hits.length > 1 ? (
            <p className="text-[13px] text-muted-foreground">
              {hits.length} people match &ldquo;{who}&rdquo;.{" "}
              <Link href={base({ person: null })} scroll={false} className="text-primary hover:underline">
                Show them
              </Link>
            </p>
          ) : null}
          {history ? <PersonHistoryView h={history} today={today} /> : null}
        </div>
      </Section>
    </Stack>
  );
}

function PersonHistoryView({ h, today }: { h: NonNullable<Awaited<ReturnType<typeof projectPersonHistory>>>; today: string }) {
  const events = h.events.map((e) => ({ ...e, day: todayIST(e.at) }));
  const inProject = events.filter((e) => e.inProject).length;
  return (
    <div className="space-y-4 border-t border-border pt-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="text-base font-medium text-foreground">{h.name}</h3>
        <span className="text-[13px] text-muted-foreground">{[h.email, h.country].filter(Boolean).join(" · ")}</span>
        <span className="text-[13px] text-muted-foreground">
          {events.length} events, {inProject} about this project
        </span>
        <ButtonLink href={`/admin/experts/${h.expertId}`} size="sm" variant="secondary" className="ml-auto">
          Open profile
        </ButtonLink>
      </div>
      {events.length ? (
        <Rail
          groups={groupByDay(events)}
          today={today}
          dot={(e: HistoryEvent) => (e.inProject ? DOT[e.kind] : "bg-border")}
          render={(e: HistoryEvent & { day: string }) => (
            <div className={cn("flex flex-wrap items-start gap-x-3 gap-y-0.5", !e.inProject && "opacity-60")}>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-foreground">{e.title}</p>
                {e.detail ? <p className="line-clamp-2 text-[13px] text-muted-foreground">{e.detail}</p> : null}
              </div>
              <span className="tabular shrink-0 text-xs text-muted-foreground" title={fmtDateTime(e.at)}>
                {time(e.at)}
              </span>
              {!e.inProject ? <Badge tone="muted" pill>Other</Badge> : null}
            </div>
          )}
        />
      ) : (
        <EmptyState title="Nothing recorded yet" />
      )}
    </div>
  );
}
