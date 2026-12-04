import { PageLoader } from "@/components/ui/spinner";

/**
 * Shown while a sign-in page loads: one full-page loader over a plain background (4 Dec 2026, Prashant:
 * not the page's logo and then the loader's logo again), so only the loader is on screen.
 */
export default function Loading() {
  return <PageLoader subject="your account" cover />;
}
