"use client";
import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Upload } from "@/components/icons";
import { bytes } from "@/lib/format";
import { tooBig } from "@/lib/upload-limit";
import { buttonClass } from "./button";
import { cn } from "./cn";
import { Spinner } from "./spinner";

/**
 * One-step upload (30 Nov 2026, Prashant: "Choose file" then a grey "Upload" button was clumsy): click
 * the box or its button, or drop a file on it, and it uploads straight away, with the spinner and the
 * file's name in the box while it goes. Lives inside a <form action={...}>; the input is named `name`.
 * A file over the upload limit is refused on the spot (with the reason) and nothing is sent. Without
 * JavaScript a plain submit button is still there for screen readers and old browsers.
 */
export function FileDrop({ name, accept, label, hint, submitLabel, pendingText = "Uploading…" }: { name: string; accept?: string; label: string; hint: string; submitLabel: string; pendingText?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const { pending } = useFormStatus();
  const take = (f: File | null) => {
    const p = f ? tooBig(f.size) : null;
    if (p && input.current) input.current.value = "";
    setProblem(p);
    setFile(p ? null : f);
    if (f && !p) input.current?.form?.requestSubmit();
  };
  return (
    <label
      aria-busy={pending || undefined}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (pending) return;
        const f = e.dataTransfer.files?.[0];
        if (!f || !input.current) return;
        if (!tooBig(f.size)) {
          const dt = new DataTransfer();
          dt.items.add(f);
          input.current.files = dt.files;
        }
        take(f);
      }}
      className={cn(
        "relative flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-md border border-dashed bg-background px-3 py-3 transition-colors hover:border-foreground/25 hover:bg-secondary/40 focus-within:border-ring",
        problem ? "border-destructive" : "border-input",
        over && "border-primary bg-primary/[0.04]",
        pending && "pointer-events-none opacity-80",
      )}
    >
      <input ref={input} type="file" name={name} accept={accept} disabled={pending} className="sr-only" onChange={(e) => take(e.target.files?.[0] ?? null)} />
      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-secondary">
        {pending ? <Spinner className="h-4 w-4 text-primary" /> : <Upload className="h-4 w-4 text-foreground/70" aria-hidden />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-foreground">{pending && file ? file.name : label}</span>
        {problem ? (
          <span role="alert" className="block text-xs text-destructive">
            {problem}
          </span>
        ) : (
          <span className="block text-xs text-muted-foreground" role={pending ? "status" : undefined}>
            {pending ? `${pendingText}${file ? ` ${bytes(file.size)}` : ""}` : `${hint} Click or drop a file here.`}
          </span>
        )}
      </span>
      {/* max-sm:hidden, not "hidden sm:inline-flex": the button's own inline-flex beat a plain "hidden"
          in Tailwind 4's order, so phones got the button and a cut-off hint (9 Dec 2026 audit). */}
      <span className={buttonClass("secondary", "sm", "max-sm:hidden")} aria-hidden>
        {pending ? pendingText : submitLabel}
      </span>
      <noscript>
        <button type="submit" className={buttonClass("secondary", "sm")}>
          {submitLabel}
        </button>
      </noscript>
    </label>
  );
}
