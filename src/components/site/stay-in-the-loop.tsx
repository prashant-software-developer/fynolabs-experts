// "Four ways to stay in the loop" (9 Dec 2026, Prashant: the expert email of the same name, as a section
// on the homepage): the expert profile, Discord, the WhatsApp channel and LinkedIn, in the email's order,
// then one quiet line with our other channels. On the public job board (`site`) and at the bottom of the
// expert's Home (`portal`). 14 Dec 2026: one panel of four linked cells with line icons (the earlier loop
// drawing repeated the rows, so it went). No brand logos. Links live in src/lib/community.ts.
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ArrowUpRight } from "@/components/icons";
import { cn } from "@/components/ui/cn";
import { LineTile } from "@/components/ui/line-tile";
import { COMMUNITY } from "@/lib/community";
import { LOOP_ICONS, type LoopIconKey } from "./loop-icons";

type Way = { art: LoopIconKey; title: string; body: string; cta: string; href: string; external: boolean };

/** The four ways, in the email's order. `profile` is where the first one goes (sign-up for guests, Profile for experts). */
export function stayInTheLoopWays(profile: { href: string; title: string; body: string; cta: string }): Way[] {
  return [
    { art: "profile", ...profile, external: false },
    { art: "community", title: "Join our Discord", body: "Project updates, onboarding help and quick answers.", cta: "Join Discord", href: COMMUNITY.discord, external: true },
    { art: "channel", title: "Follow our WhatsApp channel", body: "New openings and short updates, straight to your phone.", cta: "Follow channel", href: COMMUNITY.whatsappChannel, external: true },
    { art: "news", title: "Follow us on LinkedIn", body: "Company news, new projects and hiring updates.", cta: "Follow on LinkedIn", href: COMMUNITY.linkedin, external: true },
  ];
}

/** A row's link: in-app for the profile, a new tab for the outside channels. `data-way` ties it to its node in the drawing. */
function WayLink({ way, n, className, children }: { way: Way; n: number; className: string; children: ReactNode }) {
  if (!way.external) {
    return (
      <Link href={way.href} className={className} data-way={n}>
        {children}
      </Link>
    );
  }
  return (
    <a href={way.href} target="_blank" rel="noopener noreferrer" className={className} data-way={n}>
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

function AlsoOn({ className }: { className?: string }) {
  return (
    <p className={cn("text-small text-muted-foreground", className)}>
      Also on{" "}
      {COMMUNITY.more.map((m, i) => (
        <span key={m.href}>
          {i ? <span aria-hidden> · </span> : null}
          <a href={m.href} target="_blank" rel="noopener noreferrer" className="text-foreground/80 underline-offset-4 hover:text-foreground hover:underline">
            {m.label}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </span>
      ))}
    </p>
  );
}

/**
 * The section. `site`: the public board's style (heading and drawing side by side like the hero, then
 * hairline rows, light type, roomy). `portal`: the drawing at the top of a card of rows, as the rest of the
 * expert's Home. The drawing hides on phones, where the rows' own line icons carry it.
 */
export function StayInTheLoop({ ways, variant = "site", className }: { ways: Way[]; variant?: "site" | "portal"; className?: string }) {
  const heading = "Four ways to stay in the loop";
  const intro = "Hear about new projects first, and reach us when you need help.";
  const site = variant === "site";

  // 14 Dec 2026, Prashant ("this can be a lot better"): the drawing and the rows said the same thing twice.
  // Now one panel of four cells (2 × 2 on tablets, one row from 1024px): each cell is its own link with its
  // line icon, number, title, one line and the action; the profile cell leads in blue. A thin blue bar
  // runs along a cell's top edge on hover, the one "loop" accent.
  return (
    <section className={cn(site ? "border-t border-border pt-10" : "mt-10", className)} aria-labelledby="stay-in-the-loop">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <div>
          <h2 id="stay-in-the-loop" className={site ? "text-[clamp(1.5rem,1.3rem+0.9vw,2rem)] leading-[1.2] font-light text-foreground" : "text-[17px] text-foreground"}>
            {heading}
          </h2>
          <p className={cn("text-muted-foreground", site ? "mt-3 text-small" : "mt-1 text-sm")}>{intro}</p>
        </div>
        <AlsoOn className="text-sm max-sm:hidden" />
      </div>
      <ol className={cn("grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4", site ? "mt-8" : "mt-4")}>
        {ways.map((w, i) => {
          const lead = i === 0;
          const Arrow = w.external ? ArrowUpRight : ArrowRight;
          return (
            <li key={w.title} className="flex">
              <WayLink
                way={w}
                n={i + 1}
                className={cn(
                  "group relative flex w-full flex-col p-5 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none sm:p-6",
                  "before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:origin-left before:scale-x-0 before:bg-primary before:transition-transform before:duration-300 hover:before:scale-x-100 motion-reduce:before:transition-none",
                  // Solid fills: the panel's hairlines are its background showing through the gaps, so a
                  // see-through tint would turn grey.
                  lead ? "bg-[hsl(222_90%_98%)] hover:bg-[hsl(222_90%_96.5%)]" : "bg-card hover:bg-canvas",
                )}
              >
                <span className="flex items-center justify-between gap-3">
                  <LineTile d={LOOP_ICONS[w.art]} className={lead ? "border-primary/30" : undefined} />
                  <span className="eyebrow text-primary tabular">{String(i + 1).padStart(2, "0")}</span>
                </span>
                <span className="mt-5 block text-[17px] leading-snug text-foreground">{w.title}</span>
                <span className="mt-1.5 block text-sm leading-relaxed text-muted-foreground">{w.body}</span>
                <span className={cn("mt-auto inline-flex items-center gap-1.5 pt-5 text-sm", lead ? "font-medium text-primary" : "text-primary")}>
                  {w.cta}
                  <Arrow className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
                </span>
              </WayLink>
            </li>
          );
        })}
      </ol>
      <AlsoOn className="mt-4 text-sm sm:hidden" />
    </section>
  );
}
