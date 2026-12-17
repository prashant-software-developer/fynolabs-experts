// The expert portal frame (/me): a slim rail on the left from 1024px (the mark, the six sections,
// the notification bell and the account at the bottom) and a top bar with a menu on phones. Pages stack beside it in one
// column, never side by side.
import Link from "next/link";
import type { PortalNotifications } from "@/lib/server/portal-notifications";
import { NotificationBell } from "./notifications";
import { PortalAccountMenu, PortalMobileBar, PortalRail, type PortalAttention } from "./shell-client";

export function PortalShell({
  name,
  email,
  avatarUrl,
  attention,
  homeUrgent,
  notifications,
  children,
}: {
  name: string;
  email: string;
  avatarUrl?: string | null;
  attention?: PortalAttention;
  homeUrgent?: boolean;
  notifications?: PortalNotifications;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background lg:flex">
      {/* z-30: sticky makes its own layer, so without it the Alerts and account menus opened under the page's cards (17 Dec 2026). */}
      <aside className="sticky top-0 z-30 hidden h-screen w-[96px] shrink-0 flex-col items-center border-r border-border bg-background pt-6 pb-4 lg:flex">
        <Link href="/me" aria-label="Home" className="rounded-lg p-1.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/fynolabs-mark.svg" alt="FynoLabs" width={30} height={30} className="h-[30px] w-[30px]" />
        </Link>
        <PortalRail attention={attention} homeUrgent={homeUrgent} />
        <div className="mt-auto flex flex-col items-center gap-2">
          {notifications ? <NotificationBell items={notifications.items} unread={notifications.unread} variant="rail" /> : null}
          <PortalAccountMenu name={name} email={email} avatarUrl={avatarUrl} />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <PortalMobileBar name={name} email={email} avatarUrl={avatarUrl} attention={attention} homeUrgent={homeUrgent} notifications={notifications} />
        <main data-frame="portal" className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8 pb-16 sm:px-8 lg:px-14 lg:pt-10">{children}</main>
      </div>
    </div>
  );
}
