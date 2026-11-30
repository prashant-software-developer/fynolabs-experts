import { getAccount } from "@/lib/auth/session";
import { SiteFooter, SiteHeader } from "@/components/site/site-chrome";

/** Public pages: job board, job pages, privacy and the team-only notice. */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const account = await getAccount();
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-background px-3 py-2 text-sm text-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:border focus:border-border"
      >
        Skip to content
      </a>
      <SiteHeader account={account} />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 outline-none sm:px-6 sm:py-14">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
