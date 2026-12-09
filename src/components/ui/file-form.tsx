"use client";
// One upload box that answers in place (9 Dec 2026 audit: uploading a new CV redirected back to the
// same page, which went blank for a moment and came back at the top with the answer out of sight).
// Pick or drop a file and it uploads straight away; the page's data refreshes where it is and the
// answer shows under the box. Used for the expert's own CV (Profile) and the team's CV upload on an
// expert's record. `action` is a server action returning { ok | error, n }.
import { useActionState, useEffect, useRef } from "react";
import { FileDrop } from "./file-drop";
import { Notice } from "./feedback";

export type FileFormState = { ok?: string; error?: string; n?: number };

export function FileForm({
  action,
  hidden,
  accept,
  label,
  hint,
  submitLabel,
  className,
}: {
  action: (prev: FileFormState, fd: FormData) => Promise<FileFormState>;
  hidden?: Record<string, string>;
  accept?: string;
  label: string;
  hint: string;
  submitLabel: string;
  className?: string;
}) {
  const [state, dispatch] = useActionState<FileFormState, FormData>(action, {});
  const note = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.n) note.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [state.n]);
  return (
    // data-in-place: the top progress bar stays off (the address doesn't change; the box shows its own spinner).
    <form action={dispatch} className={className ?? "space-y-3"} data-in-place="">
      {Object.entries(hidden ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <FileDrop name="file" accept={accept} label={label} hint={hint} submitLabel={submitLabel} />
      {state.n ? (
        <div ref={note} key={state.n} className="scroll-mt-24">
          <Notice tone={state.error ? "error" : "success"}>{state.error ?? state.ok}</Notice>
        </div>
      ) : null}
    </form>
  );
}
