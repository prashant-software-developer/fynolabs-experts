"use client";
// A Profile form that keeps what the expert typed when something is wrong (30 Nov 2026 audit: a
// plain form action reloaded the page on an error and every field went back to the saved value).
// It answers in place (9 Dec 2026 audit): a problem shows at the top of the form, a good save shows
// "Saved" beside the button, and the page's data refreshes without a reload, so the page no longer
// blanks out behind the loader or jumps back to the top after a save. FormSubmit is the form's
// button: it shows the spinner while this form saves.
import { createContext, startTransition, useActionState, useContext, useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { CheckCircle2 } from "@/components/icons";
import { saveProfileSectionKeep, type SectionFormState } from "@/app/(portal)/me/profile/actions";
import { buttonClass } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { Spinner } from "@/components/ui/spinner";

const Pending = createContext<boolean | null>(null);

export function SectionForm({ className, children }: { className?: string; children: ReactNode }) {
  const [state, dispatch, pending] = useActionState<SectionFormState, FormData>(saveProfileSectionKeep, {});
  const note = useRef<HTMLDivElement>(null);
  const done = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!state.n) return;
    (state.error ? note.current : done.current)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [state.n, state.error]);
  return (
    <Pending.Provider value={pending}>
      <form
        action={dispatch}
        className={className}
        data-in-place=""
        onSubmit={(ev) => {
          // Sent by hand so the fields are not reset afterwards (React resets a form after its action).
          ev.preventDefault();
          const fd = new FormData(ev.currentTarget);
          startTransition(() => dispatch(fd));
        }}
      >
        {state.error ? (
          <div ref={note} className="scroll-mt-24">
            <Notice tone="error" key={state.n}>
              {state.error}
            </Notice>
          </div>
        ) : null}
        {children}
        {state.ok && !pending ? (
          <p ref={done} key={state.n} role="status" className="mt-2 flex items-center justify-end gap-1.5 text-sm text-success">
            <CheckCircle2 className="h-4 w-4" aria-hidden /> {state.ok}
          </p>
        ) : null}
      </form>
    </Pending.Provider>
  );
}

export function FormSubmit({
  children,
  pendingText = "Saving…",
  variant = "primary",
  size = "md",
  className,
  confirm,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { pendingText?: string; variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" | "md"; confirm?: string; children: ReactNode }) {
  const mine = useContext(Pending);
  const status = useFormStatus();
  const pending = mine ?? status.pending;
  return (
    <button
      {...props}
      type="submit"
      disabled={pending || props.disabled}
      className={buttonClass(variant, size, className)}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
        props.onClick?.(e);
      }}
    >
      {pending ? (
        <>
          <Spinner className="h-3.5 w-3.5" />
          {pendingText}
        </>
      ) : (
        children
      )}
    </button>
  );
}
