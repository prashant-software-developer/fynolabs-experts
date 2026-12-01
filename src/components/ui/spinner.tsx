// The one loader of the app (27 Nov 2026, Prashant: loaders weren't consistent, and sat at the top).
// Spinner: a thin ring in the current text colour, inside buttons while they save.
// PageLoader (1 Dec 2026, Prashant: "check fynolabs/admin loader"): the same loader as the FynoLabs
// admin (Main Website's AdminLoader): the FynoLabs mark pulsing in the centre of the page area, with a
// short line underneath that steps through "Okay, fetching data… / checking access… / preparing data…
// / data active." every 0.9s. Pure CSS (keyframes in globals.css), so it works on the server; it
// stands still for people who ask for less motion.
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

/** Centred in the space a page would fill: the pulsing mark and the status line, like the FynoLabs admin. */
export function PageLoader({ label = "Loading", subject = "data", className }: { label?: string; subject?: string; className?: string }) {
  const steps = [`Okay, fetching ${subject}…`, "Okay, checking access…", `Okay, preparing ${subject}…`, `Okay, ${subject} active.`];
  return (
    <div role="status" aria-label={label} className={cn("flex w-full flex-col items-center justify-center gap-5 py-16 text-center", className?.includes("min-h-") ? null : "min-h-[calc(100dvh-12rem)]", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/fynolabs-mark.svg" alt="" width={40} height={40} className="loader-pulse h-10 w-10" aria-hidden />
      <p className="relative h-5 w-64 text-sm text-muted-foreground" aria-hidden>
        {steps.map((s, i) => (
          <span key={s} className="loader-step absolute inset-0" style={{ animationDelay: `${i * 0.9}s` }}>
            {s}
          </span>
        ))}
      </p>
    </div>
  );
}
