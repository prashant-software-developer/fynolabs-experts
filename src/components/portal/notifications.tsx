"use client";
// The portal's notification bell and panel (3 Dec 2026, Vansh). Sits in the rail on desktop and in the
// top bar on phones. Opening it marks everything read (saved on the server, so it follows the expert
// to other devices); the dots stay on this opening so they can still see what was new.
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Bell, BriefcaseBusiness, FileSignature, Mail, Send, Wallet, X, type LucideIcon } from "@/components/icons";
import { markMyNotificationsSeen } from "@/app/(portal)/me/actions";
import { cn } from "@/components/ui/cn";
import type { NotificationKind, PortalNotification } from "@/lib/server/portal-notifications";

const KIND_ICON: Record<NotificationKind, { icon: LucideIcon; tile: string }> = {
  offer: { icon: BriefcaseBusiness, tile: "bg-primary text-primary-foreground" },
  application: { icon: Send, tile: "bg-secondary text-foreground/70" },
  invite: { icon: Mail, tile: "bg-info-soft text-info" },
  document: { icon: FileSignature, tile: "bg-warning-soft text-warning" },
  payment: { icon: Wallet, tile: "bg-success-soft text-success" },
  // A new role: the briefcase, as on the job cards (9 Dec 2026, Prashant: no sparkle icons).
  job: { icon: BriefcaseBusiness, tile: "bg-secondary text-foreground/70" },
};

/** "Just now", "5m", "3h", "Yesterday", "4 days ago", then the date. */
function ago(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h ago`;
  const d = Math.floor(s / 86_400);
  if (d === 1) return "Yesterday";
  if (d < 7) return `${d} days ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}

export function NotificationBell({ items, unread, variant }: { items: PortalNotification[]; unread: number; variant: "rail" | "bar" }) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(unread);
  const [, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => setCount(unread), [unread]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && count) {
      setCount(0);
      start(() => markMyNotificationsSeen());
    }
  };
  const label = count ? `Notifications (${count} new)` : "Notifications";
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={label}
        className={cn(
          "relative transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          variant === "rail"
            ? cn("flex w-[72px] flex-col items-center gap-1.5 rounded-xl px-1 py-2.5 text-[11px] leading-none", open ? "bg-primary/[0.08] text-primary" : "text-foreground/65 hover:bg-foreground/[0.04] hover:text-foreground")
            : "grid h-9 w-9 place-items-center rounded-md text-foreground/80 hover:bg-foreground/[0.04]",
        )}
      >
        <span className="relative">
          <Bell className="h-5 w-5" weight={open ? "fill" : "regular"} aria-hidden />
          {count ? (
            <span className="absolute -top-1 -right-2 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] leading-none text-white tabular" aria-hidden>
              {count > 9 ? "9+" : count}
            </span>
          ) : null}
        </span>
        {variant === "rail" ? "Alerts" : null}
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label="Notifications"
          className={cn(
            "z-50 flex flex-col overflow-hidden rounded-xl border border-border bg-popover shadow-lg",
            variant === "rail" ? "absolute bottom-0 left-full ml-3 max-h-[min(560px,85vh)] w-[380px]" : "fixed inset-x-2 top-16 max-h-[75vh]",
          )}
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="text-[15px] text-foreground">Notifications</p>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close notifications" className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          {items.length ? (
            <ul className="divide-y divide-border overflow-y-auto">
              {items.map((n) => {
                const k = KIND_ICON[n.kind];
                return (
                  <li key={n.key}>
                    <Link href={n.href} onClick={() => setOpen(false)} className={cn("flex gap-3 px-4 py-3 transition-colors hover:bg-canvas", n.unread && "bg-primary/[0.03]")}>
                      <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg", k.tile)} aria-hidden>
                        <k.icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-[13.5px] leading-snug text-foreground">{n.title}</span>
                        {n.body ? <span className="mt-0.5 block truncate text-xs text-muted-foreground">{n.body}</span> : null}
                        <span className="mt-1 block text-[11px] text-muted-foreground">{ago(n.at)}</span>
                      </span>
                      {n.unread ? <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="New" /> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="px-6 py-10 text-center">
              <Bell className="mx-auto h-6 w-6 text-muted-foreground/60" aria-hidden />
              <p className="mt-2 text-sm text-foreground">No notifications yet</p>
              <p className="mt-1 text-xs text-muted-foreground">Updates on your applications, offers, documents and payments show here.</p>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
