// Where the expert's application to a role stands, as the first badge on its job card (9 Dec 2026):
// green while it's live ("Applied · In review"), grey once it's over (not selected, withdrawn, ended);
// no "Applied ·" once the work has started ("Active"). Same words as the application page.
import { fmtDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";

export function AppliedBadge({ app }: { app: { status: string; stage: string | null; statusLabel: string; createdAt: Date | string } }) {
  const over = app.status === "rejected" || app.status === "withdrawn" || app.stage === "ended";
  const started = app.stage === "active" || app.stage === "ended";
  return (
    <Badge tone={over ? "muted" : "success"} pill title={`Applied ${fmtDate(app.createdAt)}`}>
      {started ? app.statusLabel : `Applied · ${app.statusLabel}`}
    </Badge>
  );
}
