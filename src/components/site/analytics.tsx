"use client";
// Google Analytics on experts.fynolabs.si (rules and the shared consent cookie: src/lib/analytics.ts).
// A small banner asks first; nothing from Google loads until "Allow". Page views are sent by hand on
// every route change (the app is a single-page app after the first load), never on /admin.
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import {
  CONSENT_EVENT,
  GA_MEASUREMENT_ID,
  analyticsCookieRemovals,
  consentCookie,
  isLiveHost,
  isTrackedPath,
  readConsent,
  type ConsentChoice,
} from "@/lib/analytics";

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

let loaded = false;

function loadGtag() {
  const w = window as unknown as Record<string, unknown>;
  w[`ga-disable-${GA_MEASUREMENT_ID}`] = false;
  if (loaded) return;
  loaded = true;
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  // gtag.js reads `arguments` objects, not arrays.
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer.push(arguments);
  };
  window.gtag("js", new Date());
  // cookie_domain "auto" puts _ga on .fynolabs.si: the same visitor as on fynolabs.si.
  window.gtag("config", GA_MEASUREMENT_ID, { send_page_view: false, cookie_domain: "auto" });
}

/** Stores the choice (shared with fynolabs.si) and tells the other parts of the page. */
export function setConsent(choice: ConsentChoice | null) {
  const host = window.location.hostname;
  document.cookie = consentCookie(choice, host);
  if (choice !== "granted") {
    (window as unknown as Record<string, unknown>)[`ga-disable-${GA_MEASUREMENT_ID}`] = true;
    for (const c of analyticsCookieRemovals(document.cookie, host)) document.cookie = c;
  }
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: choice }));
}

function Tracker() {
  const path = usePathname();
  const search = useSearchParams();
  const [live, setLive] = useState(false);
  const [choice, setChoice] = useState<ConsentChoice | null | undefined>(undefined);

  useEffect(() => {
    setLive(isLiveHost(window.location.hostname));
    setChoice(readConsent(document.cookie));
    const onChange = (e: Event) => setChoice((e as CustomEvent<ConsentChoice | null>).detail ?? null);
    window.addEventListener(CONSENT_EVENT, onChange);
    return () => window.removeEventListener(CONSENT_EVENT, onChange);
  }, []);

  const tracked = isTrackedPath(path);
  const query = search?.toString() ?? "";

  useEffect(() => {
    if (!live || choice !== "granted" || !tracked) return;
    loadGtag();
    window.gtag?.("event", "page_view", {
      page_path: query ? `${path}?${query}` : path,
      page_location: window.location.href,
      page_title: document.title,
    });
  }, [live, choice, tracked, path, query]);

  if (!live || choice !== null || !tracked) return null;
  return (
    <div role="dialog" aria-label="Cookie choice" className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md rounded-md border border-border bg-card p-4 sm:inset-x-auto sm:left-4">
      <p className="text-sm leading-relaxed text-foreground/80">
        Can we use Google Analytics cookies to see how people use this site? Nothing else is tracked, and you can change this on the{" "}
        <Link href="/privacy" className="text-foreground underline underline-offset-4">
          privacy page
        </Link>
        .
      </p>
      <div className="mt-3 flex gap-2">
        <button type="button" className={buttonClass("primary", "sm")} onClick={() => setConsent("granted")}>
          Allow
        </button>
        <button type="button" className={buttonClass("secondary", "sm")} onClick={() => setConsent("denied")}>
          No thanks
        </button>
      </div>
    </div>
  );
}

export function GoogleAnalytics() {
  return (
    <Suspense fallback={null}>
      <Tracker />
    </Suspense>
  );
}

/** "Change cookie choice" on the privacy page: forgets the choice so the banner asks again. */
export function CookieChoiceButton() {
  const [choice, setChoice] = useState<ConsentChoice | null>(null);
  useEffect(() => {
    setChoice(readConsent(document.cookie));
    const onChange = (e: Event) => setChoice((e as CustomEvent<ConsentChoice | null>).detail ?? null);
    window.addEventListener(CONSENT_EVENT, onChange);
    return () => window.removeEventListener(CONSENT_EVENT, onChange);
  }, []);
  return (
    <span>
      {choice === "granted" ? "You allowed analytics cookies. " : choice === "denied" ? "You said no to analytics cookies. " : ""}
      {/* Kept together: the full stop wrapped onto a line of its own after the button. */}
      <span className="whitespace-nowrap">
        <button type="button" onClick={() => setConsent(null)} className="text-foreground underline underline-offset-4">
          Change your choice
        </button>
        .
      </span>
    </span>
  );
}
