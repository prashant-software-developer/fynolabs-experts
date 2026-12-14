import Link from "next/link";
import { getDb } from "@/db/client";
import { SUBMISSION_STATUSES, label } from "@/lib/constants";
import { hrefWith, one, type SearchParams } from "@/lib/filters";
import { daysSince, fmtDate } from "@/lib/format";
import { can, partnerScope } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { listPartners, listRequirements } from "@/lib/server/requirements";
import { listSubmissions } from "@/lib/server/submissions";
import { SubmissionStatusForm } from "@/components/submission-status-form";
import { StatusBadge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState, FlashFromParams } from "@/components/ui/feedback";
import { FilterSelect, ResultCount, Toolbar } from "@/components/ui/toolbar";
import { PageHeader, Section } from "@/components/ui/layout";
import { cn } from "@/components/ui/cn";
import { showFrom, Table, TBody, Td, Th, THead, Tr } from "@/components/ui/table";

export const metadata = { title: "Submissions" };

export default async function SubmissionsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const status = one(sp.status);
  const partnerId = one(sp.partner);
  const requirementId = one(sp.requirement);
  const user = await requireUser();
  const scope = partnerScope(user);
  const db = await getDb();
  const [rows, allPartners, allReqs] = await Promise.all([
    listSubmissions(db, { status, partnerId, requirementId, partnerScope: scope }),
    listPartners(db),
    listRequirements(db, {}),
  ]);
  // Pod leads only pick from their own partners.
  const partners = scope ? allPartners.filter((p) => scope.includes(p.id)) : allPartners;
  const reqs = scope ? allReqs.filter((r) => scope.includes(r.req.partnerId)) : allReqs;
  const returnTo = hrefWith("/admin/submissions", sp, { ok: null, error: null });
  const filtered = Boolean(status || partnerId || requirementId);
  return (
    <>
      <PageHeader title="Submissions" subtitle={scope ? "Everyone put forward to your partners." : "Everyone put forward to a partner, across all requirements."} />
      <FlashFromParams ok={one(sp.ok)} error={one(sp.error)} />
      <Section flush>
        <Toolbar clearHref={filtered ? "/admin/submissions" : null} end={<ResultCount n={rows.length} noun="submission" />}>
          <FilterSelect name="partner" defaultValue={partnerId} options={partners.map((p) => ({ value: p.id, label: p.name }))} placeholder="All partners" label="Partner" />
          <FilterSelect name="requirement" defaultValue={requirementId} options={reqs.map((r) => ({ value: r.req.id, label: `${r.req.title} · ${r.partnerName}` }))} placeholder="All requirements" label="Requirement" className="max-w-xs" />
          <FilterSelect name="status" defaultValue={status} options={[{ value: "waiting", label: "Waiting on partner" }, ...SUBMISSION_STATUSES.map((s) => ({ value: s, label: label(s) }))]} placeholder="Any status" label="Status" />
        </Toolbar>
        {rows.length ? (
          <Table>
            <THead>
              <Th>Expert</Th>
              <Th>Requirement</Th>
              <Th className={showFrom["2xl"]}>Partner</Th>
              <Th className={showFrom["2xl"]}>Score</Th>
              <Th>Status</Th>
              <Th>Submitted</Th>
            </THead>
            <TBody>
              {rows.map((s) => {
                const waiting = ["submitted", "partner_review"].includes(s.sub.status) ? daysSince(s.sub.submittedAt) : null;
                return (
                  <Tr key={s.sub.id}>
                    <Td className="min-w-40">
                      <div className="flex items-center gap-3">
                        <Avatar name={s.expertName} />
                        <div className="min-w-0 space-y-1">
                          <Link href={`/admin/experts/${s.sub.expertId}`} className="block max-w-48 truncate font-medium text-foreground hover:text-primary" title={s.expertName}>
                            {s.expertName}
                          </Link>
                          <StatusBadge value={s.cvConsent} prefix="CV:" />
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <Link href={`/admin/requirements/${s.sub.requirementId}?tab=submissions`} className="line-clamp-2 max-w-64 min-w-44 text-foreground hover:text-primary" title={s.reqTitle}>
                        {s.reqTitle}
                      </Link>
                    </Td>
                    <Td className={showFrom["2xl"]}>
                      <span className="block max-w-44 min-w-28 truncate" title={s.partnerName ?? undefined}>
                        {s.partnerName}
                      </span>
                    </Td>
                    <Td className={cn("tabular", showFrom["2xl"])}>{s.sub.score ?? "–"}</Td>
                    <Td className={can(user.role, "submissions.update", { partnerId: s.partnerId, partnerIds: user.partnerIds }) ? "min-w-[26rem]" : undefined}>
                      {can(user.role, "submissions.update", { partnerId: s.partnerId, partnerIds: user.partnerIds }) ? (
                        <SubmissionStatusForm id={s.sub.id} status={s.sub.status} cvConsent={s.cvConsent} expertStatus={s.expertStatus} expertName={s.expertName} partnerNote={s.sub.partnerNote} returnTo={returnTo} />
                      ) : (
                        <div className="space-y-0.5">
                          <StatusBadge value={s.sub.status} />
                          {s.sub.partnerNote ? <div className="text-[13px] text-muted-foreground">{s.sub.partnerNote}</div> : null}
                        </div>
                      )}
                    </Td>
                    <Td className="whitespace-nowrap">
                      {fmtDate(s.sub.submittedAt)}
                      {waiting != null && waiting >= 3 ? <div className="mt-0.5 text-[13px] text-warning">{waiting} days waiting</div> : null}
                    </Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        ) : (
          <EmptyState
            size="page"
            title={filtered ? "No submissions match" : scope && !scope.length ? "No partners assigned to you yet" : "No submissions yet"}
            description={scope && !scope.length ? "Ask an admin to add your partners in Team & access." : "Shortlist experts from a requirement's Matches tab."}
          />
        )}
      </Section>
    </>
  );
}
