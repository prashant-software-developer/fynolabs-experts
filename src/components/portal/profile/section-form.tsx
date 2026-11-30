"use client";
// A Profile form that keeps what the expert typed when something is wrong (30 Nov 2026 audit: a
// plain form action reloaded the page on an error and every field went back to the saved value).
// The error shows at the top of the form; a good save goes back to the section with its message,
// as before. FormSubmit is the form's button: it shows the spinner while this form saves.
import { createContext, startTransition, useActionState, useContext, useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { saveProfileSectionKeep, type SectionFormState } from "@/app/(portal)/me/profile/actions";
import { buttonClass } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { Spinner } from "@/components/ui/spinner";

const Pending = createContext<boolean | null>(null);

export function SectionForm({ className, children }: { className?: string; children: ReactNode }) {
  const [state, dispatch, pending] = useActionState<SectionFormState, FormData>(saveProfileSectionKeep, {});
  const note = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.n) note.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [state.n]);
  return (
    <Pending.Provider value={pending}>
      <form
        action={dispatch}
        className={className}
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
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { pendingText?: string; variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" | "md"; children: ReactNode }) {
  const mine = useContext(Pending);
  const status = useFormStatus();
  const pending = mine ?? status.pending;
  return (
    <button {...props} type="submit" disabled={pending || props.disabled} className={buttonClass(variant, size, className)}>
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
