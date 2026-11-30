"use client";
// Phones: the portal's tab row scrolls sideways, so on load it slides the open tab into view (otherwise
// e.g. Profile → Account sat off-screen to the right). Renders nothing; sits inside the tab <nav>,
// which is `relative` so the tab's offsetLeft is measured from it.
import { useEffect, useRef } from "react";

export function TabScroller() {
  const mark = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const nav = mark.current?.parentElement;
    const on = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !on || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollLeft = Math.max(0, on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2);
  });
  return <span ref={mark} hidden />;
}
