// "Four ways to stay in the loop" (9 Dec 2026, Prashant: the expert email of the same name, as a section
// on the homepage): the expert profile, Discord, the WhatsApp channel and LinkedIn, in the email's order,
// then one quiet line with our other channels. On the public job board (`site`) and at the bottom of the
// expert's Home (`portal`). Same day, Prashant: "present it in a subtle, illustrative way": a line drawing
// of the four ways around you on one loop (StayInTheLoopArt), and each row's icon drawn the same way, so
// the rows read as the drawing's nodes (hovering a row lights its node). No brand logos. Links live in
// src/lib/community.ts.
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ArrowUpRight } from "@/components/icons";
import { PortalCard } from "@/components/portal/page";
import { cn } from "@/components/ui/cn";
import { LineTile } from "@/components/ui/line-tile";
import { COMMUNITY } from "@/lib/community";
import { LOOP_ICONS, type LoopIconKey } from "./loop-icons";
import { StayInTheLoopArt } from "./stay-in-the-loop-art";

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

function CtaLabel({ way }: { way: Way }) {
  const Arrow = way.external ? ArrowUpRight : ArrowRight;
  return (
    <span className="eyebrow inline-flex shrink-0 items-center gap-1 self-start text-primary sm:self-center">
      {way.cta}
      <Arrow className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
    </span>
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
  const icons = ways.map((w) => w.art);

  if (variant === "portal") {
    return (
      <section className={cn("stl-section mt-10", className)} aria-labelledby="stay-in-the-loop">
        <div className="mb-3 space-y-1">
          <h2 id="stay-in-the-loop" className="text-[17px] text-foreground">
            {heading}
          </h2>
          <p className="text-sm text-muted-foreground">{intro}</p>
        </div>
        <PortalCard className="overflow-hidden">
          <div className="border-b border-border bg-canvas/60 px-6 py-6 max-sm:hidden">
            <StayInTheLoopArt icons={icons} className="mx-auto h-auto w-full max-w-xl" />
          </div>
          <ol className="divide-y divide-border">
            {ways.map((w, i) => (
              <li key={w.title}>
                <WayLink way={w} n={i + 1} className="group flex flex-col items-start gap-2 px-5 py-4 transition-colors hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none sm:flex-row sm:items-center sm:gap-4">
                  <LineTile d={LOOP_ICONS[w.art]} className="max-sm:hidden" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className="eyebrow text-primary tabular">{String(i + 1).padStart(2, "0")}</span>
                      <span className="text-[16px] text-foreground underline-offset-4 group-hover:underline">{w.title}</span>
                    </span>
                    <span className="mt-0.5 block text-sm text-muted-foreground">{w.body}</span>
                  </span>
                  <CtaLabel way={w} />
                </WayLink>
              </li>
            ))}
          </ol>
        </PortalCard>
        <AlsoOn className="mt-3 text-sm" />
      </section>
    );
  }

  return (
    <section className={cn("stl-section border-t border-border pt-10", className)} aria-labelledby="stay-in-the-loop">
      <div className="grid items-center gap-8 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <h2 id="stay-in-the-loop" className="text-[clamp(1.5rem,1.3rem+0.9vw,2rem)] leading-[1.2] font-light text-foreground">
            {heading}
          </h2>
          <p className="mt-3 max-w-xl text-small text-muted-foreground">{intro}</p>
        </div>
        <StayInTheLoopArt icons={icons} className="h-auto w-full max-w-2xl max-sm:hidden lg:col-span-7 lg:max-w-none" />
      </div>
      <ol className="mt-6">
        {ways.map((w, i) => (
          <li key={w.title}>
            <WayLink way={w} n={i + 1} className="group flex flex-col gap-4 border-b border-border py-6 sm:flex-row sm:items-center sm:gap-6">
              <LineTile d={LOOP_ICONS[w.art]} />
              <span className="min-w-0 flex-1">
                <span className="eyebrow block text-primary">{String(i + 1).padStart(2, "0")}</span>
                <span className="mt-1 block text-[clamp(1.125rem,1.05rem+0.35vw,1.3125rem)] leading-[1.3] font-light text-foreground underline-offset-4 group-hover:underline">{w.title}</span>
                <span className="mt-1 block text-small text-muted-foreground">{w.body}</span>
              </span>
              <CtaLabel way={w} />
            </WayLink>
          </li>
        ))}
      </ol>
      <AlsoOn className="mt-6" />
    </section>
  );
}
