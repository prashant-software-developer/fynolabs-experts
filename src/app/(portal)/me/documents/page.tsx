import Link from "next/link";
import { FileSignature } from "@/components/icons";
import { getDb } from "@/db/client";
import { portalContext } from "@/lib/auth/expert";
import { todayIST } from "@/lib/crm/dates";
import { one, type SearchParams } from "@/lib/filters";
import { dueText, istDay, ownDocuments } from "@/lib/server/portal-documents";
import { PortalCard, PortalEmpty, PortalHeader, PortalSectionTitle } from "@/components/portal/page";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { FlashFromParams } from "@/components/ui/feedback";

export const metadata = { title: "Documents" };

// One row: the count, then one segment per document (filled = signed).
function Progress({ done, total }: { done: number; total: number }) {
  const complete = done === total;
  return (
    <div className="flex items-center gap-3" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total} aria-label="Documents signed">
      <p className="whitespace-nowrap text-[13px] tabular text-muted-foreground">
        <span className={cn("text-foreground", complete && "text-success")}>{done}</span> of {total} signed
      </p>
      <div className="flex gap-1">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={cn("h-1.5 w-6 rounded-full", i < done ? (complete ? "bg-success" : "bg-primary") : "bg-border")} />
        ))}
      </div>
    </div>
  );
}

/**
 * One document: the whole row opens it (the button on the right says what to do there). A signed
 * document that has changed since also gets "Sign new version", to the left of View (Prashant, 30 Nov 2026).
 */
function Row({ href, title, line, warn, done, newVersion }: { href: string; title: string; line: string; warn?: boolean; done?: boolean; newVersion?: string | null }) {
  return (
    <li className="group relative flex items-center gap-4 px-5 py-4 transition-colors focus-within:bg-canvas hover:bg-canvas sm:px-6">
      <span className={cn("hidden h-9 w-9 shrink-0 place-items-center rounded-lg sm:grid", done && !newVersion ? "bg-success-soft text-success" : "bg-secondary text-foreground/70")} aria-hidden>
        <FileSignature className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        {/* The link covers the whole row (after:inset-0); the new-version button sits above it. */}
        <Link href={href} className="block text-[15px] text-foreground underline-offset-4 after:absolute after:inset-0 after:content-[''] focus-visible:outline-none group-hover:underline sm:truncate">
          {title}
        </Link>
        <span className={cn("block text-[13px]", warn ? "text-warning" : "text-muted-foreground")}>{line}</span>
      </span>
      {newVersion ? (
        <Link href={`/me/documents/${newVersion}`} className={cn(buttonClass("primary", "sm"), "relative z-10 shrink-0")}>
          Sign new version
        </Link>
      ) : null}
      <span className={cn(buttonClass(done ? "secondary" : "primary", "sm"), "shrink-0")} aria-hidden>
        {done ? "View" : "Review and sign"}
      </span>
    </li>
  );
}

/** The line under a signed document's title. */
function signedLine(d: { signedAt: Date | null; newVersion: string | null; earlier: boolean; project?: string }): string {
  const on = `${d.project ? `${d.project} · ` : ""}${d.signedAt ? `Signed ${istDay(d.signedAt)}` : "Signed"}`;
  if (d.newVersion) return `${on} · New version to sign`;
  if (d.earlier) return `${on} · Earlier version`;
  return on;
}

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const ctx = await portalContext("/me/documents");
  if (ctx.kind !== "expert") return null;
  const { toSign, signed, declined, done, total } = await ownDocuments(await getDb(), ctx.expertId);
  const today = todayIST();
  return (
    <>
      <PortalHeader
        title="Documents"
        subtitle="The NDA, agreements and consents for your work with us. Read each one and sign it here."
        aside={total ? <Progress done={done} total={total} /> : undefined}
      />
      <FlashFromParams ok={one(sp.ok)} error={one(sp.error)} />
      {total === 0 ? (
        <PortalEmpty title="Nothing to sign" description="When we need your signature on an NDA, an agreement or a consent, it shows up here." />
      ) : (
        // Two separate sections, each a heading with its own list (27 Nov 2026: one box with label rows read as one list).
        <div className="space-y-10">
          <section aria-labelledby="to-sign">
            <PortalSectionTitle count={toSign.length}>
              <span id="to-sign">To sign</span>
            </PortalSectionTitle>
            {toSign.length ? (
              <PortalCard className="overflow-hidden">
                <ul className="divide-y divide-border">
                  {toSign.map((d) => {
                    // A project's agreement (SOW) names its project, and waits for the NDA.
                    const project = d.project ? `${d.project} · ` : "";
                    if (d.waitsFor) return <Row key={d.ref} href={`/me/documents/${d.ref}`} title={d.title} line={`${project}Sign the ${d.waitsFor} first`} />;
                    if (d.replaces)
                      return <Row key={d.ref} href={`/me/documents/${d.ref}`} title={d.title} line={`${project}New version · you signed the earlier one${d.replaces.signedAt ? ` on ${istDay(d.replaces.signedAt)}` : ""}`} />;
                    const line = dueText(d.dueOn, today);
                    return <Row key={d.ref} href={`/me/documents/${d.ref}`} title={d.title} line={`${project}${line}`} warn={line.startsWith("Overdue")} />;
                  })}
                </ul>
              </PortalCard>
            ) : (
              <p className="text-sm text-muted-foreground">All signed. Nothing left to do here.</p>
            )}
          </section>
          <section aria-labelledby="signed">
            <PortalSectionTitle count={signed.length}>
              <span id="signed">Signed</span>
            </PortalSectionTitle>
            {signed.length ? (
              <PortalCard className="overflow-hidden">
                <ul className="divide-y divide-border">
                  {signed.map((d) => (
                    <Row key={d.ref} href={`/me/documents/${d.ref}`} title={d.title} line={signedLine(d)} warn={Boolean(d.newVersion)} newVersion={d.newVersion} done />
                  ))}
                </ul>
              </PortalCard>
            ) : (
              <p className="text-sm text-muted-foreground">Nothing signed yet. Documents you sign show here, with the date.</p>
            )}
          </section>
          {declined.length ? (
            <section aria-labelledby="declined">
              <PortalSectionTitle count={declined.length}>
                <span id="declined">Declined</span>
              </PortalSectionTitle>
              <PortalCard className="overflow-hidden">
                <ul className="divide-y divide-border">
                  {declined.map((d) => (
                    <Row key={d.ref} href={`/me/documents/${d.ref}`} title={d.title} line={`${d.project ? `${d.project} · ` : ""}Declined${d.declinedAt ? ` ${istDay(d.declinedAt)}` : ""}`} done />
                  ))}
                </ul>
              </PortalCard>
            </section>
          ) : null}
        </div>
      )}
    </>
  );
}
