"use client";
// Profile → Account → Profile picture: one step, like the CV box. Click "Upload a picture" (or
// "Change picture"), pick a file and it uploads straight away. A wrong type or a file over 2 MB is
// refused on the spot and nothing is sent; the server checks again. Lives inside the upload <form>.
import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Upload } from "@/components/icons";
import { buttonClass } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

const TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];
const MAX = 2 * 1024 * 1024;

export function AvatarPicker({ hasPicture }: { hasPicture: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { pending } = useFormStatus();
  const take = (f: File | null) => {
    if (!f) return;
    const p = !TYPES.includes(f.type) ? "Use a JPG, PNG, GIF or WebP picture." : f.size > MAX ? "Pictures can be 2 MB at most." : null;
    setProblem(p);
    if (p) {
      if (input.current) input.current.value = "";
      return;
    }
    input.current?.form?.requestSubmit();
  };
  return (
    <div className="space-y-1.5">
      <label className={buttonClass("secondary", "sm", "relative cursor-pointer focus-within:ring-2 focus-within:ring-ring")} aria-busy={pending || undefined}>
        <input ref={input} type="file" name="file" accept={TYPES.join(",")} disabled={pending} className="sr-only" onChange={(e) => take(e.target.files?.[0] ?? null)} />
        {pending ? <Spinner className="h-3.5 w-3.5" /> : <Upload className="h-3.5 w-3.5" aria-hidden />}
        {pending ? "Uploading…" : hasPicture ? "Change picture" : "Upload a picture"}
      </label>
      {problem ? (
        <p role="alert" className="text-xs text-destructive">
          {problem}
        </p>
      ) : null}
      <noscript>
        <button type="submit" className={buttonClass("secondary", "sm")}>
          Upload
        </button>
      </noscript>
    </div>
  );
}
