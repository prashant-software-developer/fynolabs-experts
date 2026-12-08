// "Four ways to stay in the loop" (9 Dec 2026, Prashant: the expert email of the same name, as a section
// on the homepage): the expert profile, Discord, the WhatsApp channel and LinkedIn, in the email's order,
// then one quiet line with our other channels. On the public job board (`site`) and at the bottom of the
// expert's Home (`portal`). Line icons, no brand logos, as the email. Links live in src/lib/community.ts.
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ArrowUpRight, IdCard, Megaphone, MessagesSquare, Newspaper, type AppIcon } from "@/components/icons";
import { PortalCard } from "@/components/portal/page";
import { cn } from "@/components/ui/cn";
import { COMMUNITY } from "@/lib/community";

type Way = { icon: AppIcon; title: string; body: string; cta: string; href: string; external: boolean };

/** The four ways, in the email's order. `profile` is where the first one goes (sign-up for guests, Profile for experts). */
export function stayInTheLoopWays(profile: { href: string; title: string; body: string; cta: string }): Way[] {
  return [
    { icon: IdCard, ...profile, external: false },
    { icon: MessagesSquare, title: "Join our Discord", body: "Project updates, onboarding help and quick answers.", cta: "Join Discord", href: COMMUNITY.discord, external: true },
    { icon: Megaphone, title: "Follow our WhatsApp channel", body: "New openings and short updates, straight to your phone.", cta: "Follow channel", href: COMMUNITY.whatsappChannel, external: true },
    { icon: Newspaper, title: "Follow us on LinkedIn", body: "Company news, new projects and hiring updates.", cta: "Follow on LinkedIn", href: COMMUNITY.linkedin, external: true },
  ];
}

/** A row's link: in-app for the profile, a new tab for the outside channels. */
function WayLink({ way, className, children }: { way: Way; className: string; children: ReactNode }) {
  if (!way.external) {
    return (
      <Link href={way.href} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a href={way.href} target="_blank" rel="noopener noreferrer" className={className}>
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
 * The section. `site`: the public board's style (hairline rows, light type, roomy). `portal`: a card of
 * rows under a small heading, as the rest of the expert's Home.
 */
export function StayInTheLoop({ ways, variant = "site", className }: { ways: Way[]; variant?: "site" | "portal"; className?: string }) {
  const heading = "Four ways to stay in the loop";
  const intro = "Hear about new projects first, and reach us when you need help.";

  if (variant === "portal") {
    return (
      <section className={cn("mt-10", className)} aria-labelledby="stay-in-the-loop">
        <div className="mb-3 space-y-1">
          <h2 id="stay-in-the-loop" className="text-[17px] text-foreground">
            {heading}
          </h2>
          <p className="text-sm text-muted-foreground">{intro}</p>
        </div>
        <PortalCard>
          <ol className="divide-y divide-border">
            {ways.map((w) => (
              <li key={w.title}>
                <WayLink way={w} className="group flex flex-col items-start gap-2 px-5 py-4 transition-colors hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none sm:flex-row sm:items-center sm:gap-4">
                  <span className="hidden h-11 w-11 shrink-0 place-items-center rounded-lg border border-border bg-secondary text-foreground/60 transition-colors group-hover:text-primary sm:grid" aria-hidden>
                    <w.icon className="h-5 w-5" weight="light" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] text-foreground underline-offset-4 group-hover:underline">{w.title}</span>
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
    <section className={cn("border-t border-border pt-10", className)} aria-labelledby="stay-in-the-loop">
      <h2 id="stay-in-the-loop" className="text-[clamp(1.5rem,1.3rem+0.9vw,2rem)] leading-[1.2] font-light text-foreground">
        {heading}
      </h2>
      <p className="mt-3 max-w-xl text-small text-muted-foreground">{intro}</p>
      <ol className="mt-6">
        {ways.map((w, i) => (
          <li key={w.title}>
            <WayLink way={w} className="group flex flex-col gap-4 border-b border-border py-6 sm:flex-row sm:items-center sm:gap-6">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center text-muted-foreground transition-colors duration-200 group-hover:text-primary" aria-hidden>
                <w.icon className="h-8 w-8" weight="light" />
              </span>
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
