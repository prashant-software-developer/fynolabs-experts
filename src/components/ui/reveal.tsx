"use client";
// Brings the block it sits in into view when the page opens (9 Dec 2026 audit). After a form that
// redirects back to the same page (profile picture, sharing consent, a lesson marked done, a job's
// question saved), the address names the block (?s=… / ?lesson=… / ?field=… plus #…), but the #part
// is lost on a server-action redirect, so the page came back at the top with the answer out of
// sight. Put it inside the block, only when the address names that block. Renders nothing.
import { useEffect, useRef } from "react";

export function RevealOnMount() {
  const mark = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    mark.current?.parentElement?.scrollIntoView({ block: "start" });
  }, []);
  return <span ref={mark} hidden />;
}
