"use client";
// Sideways scrollers (wide tables, tab rows) fade out at an edge that has more behind it (9 Dec 2026
// audit: at 1280px the last columns of many admin tables, and the last tabs of a long tab row, were
// simply cut off, with nothing to say more was there). Sits inside the scroller and sets
// data-fade-left / data-fade-right on it; globals.css draws the fades. `center`: also slides the open
// tab (aria-current="page") into view on load (the portal's tab rows on phones). Renders nothing.
import { useEffect, useRef } from "react";

export function ScrollFade({ center = false }: { center?: boolean }) {
  const mark = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = mark.current?.parentElement;
    if (!el) return;
    if (center) {
      const on = el.querySelector<HTMLElement>('[aria-current="page"]');
      if (on && el.scrollWidth > el.clientWidth) el.scrollLeft = Math.max(0, on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2);
    }
    const update = () => {
      const more = el.scrollWidth - el.clientWidth;
      el.toggleAttribute("data-fade-left", more > 1 && el.scrollLeft > 1);
      el.toggleAttribute("data-fade-right", more > 1 && el.scrollLeft < more - 1);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    for (const c of Array.from(el.children)) if (c !== mark.current) ro.observe(c);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [center]);
  return <span ref={mark} hidden />;
}
