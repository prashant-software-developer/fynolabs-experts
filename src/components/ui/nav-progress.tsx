"use client";
// A thin bar along the top of the window while the next page loads (1 Dec 2026, Prashant: tab clicks
// "not smooth"). Next only shows loading.tsx when the route changes, so a tab or filter click (same
// page, new ?tab=) looked like nothing happened until the server answered. The bar starts on any
// click on a link to another page of this site (or a form submit) and finishes when the address
// changes; it gives up quietly after 12 seconds (a form that only showed an error).
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

function Bar() {
  const path = usePathname();
  const search = useSearchParams();
  const [state, setStateRaw] = useState<"idle" | "loading" | "done">("idle");
  const now = useRef(state);
  const setState = (s: "idle" | "loading" | "done") => {
    now.current = s;
    setStateRaw(s);
  };
  const timers = useRef<number[]>([]);

  const clear = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  // The address changed: the new page is in.
  useEffect(() => {
    if (now.current !== "loading") return;
    clear();
    setState("done");
    timers.current.push(window.setTimeout(() => setState("idle"), 300));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, search]);

  useEffect(() => {
    const start = () => {
      clear();
      setState("loading");
      timers.current.push(window.setTimeout(() => setState("idle"), 12000));
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || !a.href || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      // Exports and files (CSV, CV downloads) don't change the page: no bar, or it would hang.
      if (url.pathname.startsWith("/api/") || /\.[a-z0-9]{2,5}$/i.test(url.pathname) || url.searchParams.has("export")) return;
      if (url.pathname === location.pathname && url.search === location.search) return; // same page (or just a #hash)
      start();
    };
    // React takes over (preventDefault) forms that call a server action, so a cancelled event still counts.
    // Forms that answer in place (data-in-place: profile sections, the CV upload, payout method, quizzes)
    // never change the address, so the bar would hang for 12 seconds: they show their own spinner instead.
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement | null;
      if (form?.target === "_blank" || form?.closest("[data-in-place]")) return;
      start();
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit);
      clear();
    };
  }, []);

  if (state === "idle") return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5" role="progressbar" aria-label="Loading the page" aria-busy={state === "loading"}>
      <div className={state === "loading" ? "nav-progress-run h-full bg-primary" : "nav-progress-done h-full bg-primary"} />
    </div>
  );
}

export function NavProgress() {
  // useSearchParams needs a Suspense boundary so the pages around it can still be rendered statically.
  return (
    <Suspense fallback={null}>
      <Bar />
    </Suspense>
  );
}
