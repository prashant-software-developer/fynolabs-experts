// The one loader of the app (27 Nov 2026, Prashant: loaders weren't consistent, and sat at the top).
// Spinner: a thin ring in the current text colour, inside buttons while they save.
// PageLoader (1 Dec 2026, Prashant: "center gamified loader"): centred in the page area while a page
// loads (every loading.tsx uses it): the FynoLabs mark with a dot orbiting it, a sliding bar and a short
// line that changes every few seconds. Pure CSS (keyframes in globals.css), so it works on the server;
// it stands still for people who ask for less motion.
import { cn } from "./cn";

export function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <span
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent opacity-80", className)}
    />
  );
}

const LINES = ["Warming up", "Lining up the experts", "Checking the paperwork", "Almost there"];

/** Centred in the space a page would fill: the orbiting mark, a bar and a changing line. */
export function PageLoader({ label = "Loading", lines = LINES, className }: { label?: string; lines?: string[]; className?: string }) {
  const steps = lines.slice(0, 4);
  return (
    <div role="status" aria-label={label} className={cn("flex w-full flex-col items-center justify-center gap-5 text-muted-foreground", className?.includes("min-h-") ? null : "min-h-[calc(100dvh-12rem)]", className)}>
      <div className="relative grid h-20 w-20 place-items-center" aria-hidden>
        <span className="absolute inset-0 rounded-full border border-primary/15" />
        <span className="loader-orbit absolute inset-0">
          <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-primary shadow-[0_0_0_4px_rgb(32_95_243/0.12)]" />
        </span>
        <span className="loader-orbit-slow absolute inset-3">
          <span className="absolute -bottom-0.5 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-primary/50" />
        </span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/fynolabs-mark.svg" alt="" width={28} height={28} className="loader-bob h-7 w-7" />
      </div>
      <div className="h-1 w-40 overflow-hidden rounded-full bg-border/70" aria-hidden>
        <span className="loader-bar block h-full w-1/3 rounded-full bg-primary" />
      </div>
      <div className="h-5 overflow-hidden text-center text-[13px]" aria-hidden>
        <div className="loader-lines">
          {steps.map((l) => (
            <p key={l} className="h-5 leading-5">
              {l}…
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}
