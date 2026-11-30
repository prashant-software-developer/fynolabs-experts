// "Page not found" and "Something went wrong" on the public site: same layout as the team-only page.
import type { ReactNode } from "react";

export function StatusPage({ eyebrow, title, children, actions }: { eyebrow: string; title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md space-y-6 py-10 text-center">
      <div className="space-y-2">
        <p className="eyebrow text-primary">{eyebrow}</p>
        <h1 className="text-title text-foreground">{title}</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">{children}</p>
      </div>
      {actions ? <div className="flex flex-wrap justify-center gap-2">{actions}</div> : null}
    </div>
  );
}
